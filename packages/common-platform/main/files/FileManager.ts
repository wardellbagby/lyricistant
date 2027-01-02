import {
  CancelError,
  Cancellable,
  CancelSignal,
  makeCancellable,
} from '@lyricistant/common/Cancellable';
import { RendererDelegate } from '@lyricistant/common/Delegates';
import { getLyricsTitle } from '@lyricistant/common/files/NotebookTitles';
import { PlatformFile } from '@lyricistant/common/files/PlatformFile';
import { Logger } from '@lyricistant/common/Logger';
import { DefaultFileType } from '@lyricistant/common/preferences/PreferencesData';
import { Buffers } from '@lyricistant/common-platform/files/Buffers';
import { FileDataExtensions } from '@lyricistant/common-platform/files/extensions/FileDataExtension';
import {
  Files,
  SerializedExtensions,
} from '@lyricistant/common-platform/files/Files';
import {
  FileHandler,
  FileHandlers,
} from '@lyricistant/common-platform/files/handlers/FileHandler';
import { LyricsNotebook } from '@lyricistant/common-platform/files/LyricsNotebook';
import {
  NotebookWrites,
  NotebookWriteQueue,
} from '@lyricistant/common-platform/files/NotebookWriteQueue';
import { RecentFiles } from '@lyricistant/common-platform/files/RecentFiles';
import {
  getEditorText,
  Manager,
  showRendererDialog,
} from '@lyricistant/common-platform/Manager';
import {
  getPreferencesDataOrDefault,
  Preferences,
} from '@lyricistant/common-platform/preferences/Preferences';

/** Represents all the data that {@link FileManager} needs to store for the current file. */
interface CurrentFile {
  path: string;
  handler: FileHandler;
  /**
   * If set, this file lives in the {@link LyricsNotebook} under this id and is
   * saved there automatically instead of through {@link Files}.
   */
  notebookId?: string;
  /** The user-chosen name of a notebook file, preserved across saves. */
  notebookName?: string;
  /** The lyrics last read from or written to the notebook for this file. */
  notebookLyrics?: string;
}

export class FileManager implements Manager {
  public static SAVE_FILE_DIALOG_TAG = 'save-file';
  public static OPEN_FILE_DIALOG_TAG = 'open-file';
  public static CONFIRM_NEW_FILE_TAG = 'confirm-new-file';
  public static CONFIRM_OPEN_FILE_TAG = 'confirm-open-file';
  public static CONFIRM_DISCARD_TAG = 'confirm-discard';
  public static CHOOSE_FILE_HANDLER_TAG = 'choose-file-handler';
  public static PROMPT_FILE_NAME_TAG = 'file-name-dialog';

  public initialFile: PlatformFile | null = null;

  private currentFile: CurrentFile | null = null;
  /**
   * Whether the current notebook lyrics have been saved for the last time, and
   * only stay open until the editor can be reset without the user seeing it.
   */
  private isClosingNotebookFile = false;
  private fileChangedListeners: Array<
    (currentFilename: string | null, recentFiles: string[]) => void
  > = [];
  private initialFileLoadedListener: () => void = undefined;
  private rendererReadyListeners: (() => Promise<void> | void)[] = [];
  private isRendererReady = false;
  private isNotebookMode: () => Promise<boolean> = async () => false;
  private readonly notebookWrites: NotebookWriteQueue;

  public constructor(
    private rendererDelegate: RendererDelegate,
    private files: Files,
    private buffers: Buffers,
    private recentFiles: RecentFiles,
    private fileHandlers: FileHandlers,
    private fileDataExtensions: FileDataExtensions,
    private preferences: Preferences,
    private logger: Logger,
    private lyricsNotebook: LyricsNotebook,
  ) {
    this.notebookWrites = new NotebookWriteQueue(lyricsNotebook);
  }

  private static generateDefaultFileName = (fileHandler: FileHandler) =>
    `Lyrics.${fileHandler.extension}`;

  public register(): void {
    this.rendererDelegate.on('ready-for-events', this.onRendererReady);
    this.rendererDelegate.on('new-file-attempt', this.onNewFile);
    this.rendererDelegate.on('open-file-attempt', this.onOpenFile);
    this.rendererDelegate.on('save-file-attempt', this.onRendererSaveFile);
  }

  public addOnFileChangedListener = (
    listener: (currentFilename: string | null, recentFiles: string[]) => void,
  ) => {
    this.fileChangedListeners.push(listener);
  };

  /**
   * Calls the listener once the renderer is ready and any file the app was
   * launched with has been opened.
   */
  public addRendererReadyListener = (listener: () => Promise<void> | void) => {
    this.rendererReadyListeners.push(listener);
  };

  /** @returns Whether the renderer has a file open (and not a blank editor). */
  public hasCurrentFile = (): boolean => this.currentFile != null;

  public setInitialFileLoadedListener = (listener: () => void) => {
    this.initialFileLoadedListener = listener;
  };

  /**
   * Lets the notebook manager say whether the notebook is in use, which decides
   * what "New" makes: new lyrics in the notebook, or a blank file.
   */
  public setNotebookModeProvider = (provider: () => Promise<boolean>) => {
    this.isNotebookMode = provider;
  };

  public onNewFile = async () => {
    if (await this.isNotebookMode()) {
      await this.flushNotebookFile();
      if (await this.confirmDiscardUnsaved()) {
        await this.createNotebookFile();
      }
      return;
    }

    const isFileModified = async (modified: boolean) => {
      this.rendererDelegate.removeListener('is-file-modified', isFileModified);
      if (modified) {
        await this.onPromptSaveFileForNew();
      } else {
        this.createNewFile();
      }
    };

    this.rendererDelegate.on('is-file-modified', isFileModified);
    this.rendererDelegate.send('check-file-modified');
  };

  public onOpenFile = async (file?: PlatformFile) => {
    if (!this.isRendererReady && file) {
      this.logger.verbose(
        'Received a file before renderer ready; delaying open',
        file.metadata,
      );
      this.initialFile = file;
      return;
    }

    // Notebook lyrics autosave, but only a moment after the last keystroke.
    await this.flushNotebookFile();

    const isFileModified = async (modified: boolean) => {
      this.rendererDelegate.removeListener('is-file-modified', isFileModified);
      if (modified) {
        await this.onPromptSaveFileForOpen(file);
      } else {
        await this.openFile(file);
      }
    };

    this.rendererDelegate.on('is-file-modified', isFileModified);
    this.rendererDelegate.send('check-file-modified');
  };

  public onSaveFile = (forceSaveAs: boolean) => {
    this.showLoadingDialog('save');
    const onEditorText = async (text: string) => {
      this.rendererDelegate.removeListener('editor-text', onEditorText);

      let filePath = this.currentFile?.path;
      if (forceSaveAs) {
        filePath = null;
      }

      await this.saveFileActual(text, filePath);
    };

    this.rendererDelegate.on('editor-text', onEditorText);
    this.rendererDelegate.send('request-editor-text');
  };

  /** @returns The notebook id of the file being edited, if it's a notebook file. */
  public getCurrentNotebookId = (): string | null =>
    this.currentFile?.notebookId ?? null;

  /**
   * Creates new lyrics in the notebook and opens them.
   *
   * @param lyrics What's in them to begin with.
   */
  public createNotebookFile = async (lyrics = '') => {
    const id = await this.lyricsNotebook.create(lyrics);
    await this.openNotebookFile(id);
  };

  /** @returns Whether the renderer says the open file has unsaved changes. */
  public isFileModified = (): Promise<boolean> =>
    new Promise((resolve) => {
      const onModified = (modified: boolean) => {
        this.rendererDelegate.removeListener('is-file-modified', onModified);
        resolve(modified);
      };
      this.rendererDelegate.on('is-file-modified', onModified);
      this.rendererDelegate.send('check-file-modified');
    });

  /**
   * @returns The text in the editor if there's something in it that isn't saved
   * anywhere: it's in a file (or no file) rather than the notebook, and has
   * unsaved changes. Otherwise null.
   */
  public getUnsavedText = async (): Promise<string | null> => {
    if (this.currentFile?.notebookId || !(await this.isFileModified())) {
      return null;
    }
    const text = await getEditorText(this.rendererDelegate);
    return text.trim() ? text : null;
  };

  /**
   * Makes sure that leaving the editor won't lose anything: nothing to do for
   * notebook lyrics, which are autosaved. Otherwise, if there are unsaved
   * changes, asks the user first.
   *
   * @returns Whether it's okay to replace what's in the editor.
   */
  public confirmDiscardUnsaved = async (): Promise<boolean> => {
    if (this.currentFile?.notebookId || !(await this.isFileModified())) {
      return true;
    }
    const { selectedButton } = await showRendererDialog(this.rendererDelegate, {
      tag: FileManager.CONFIRM_DISCARD_TAG,
      type: 'alert',
      title: 'Discard unsaved changes?',
      message:
        "Your changes haven't been saved. Are you sure you want to leave them behind?",
      buttons: ['Cancel', 'Discard'],
    });
    return selectedButton === 'Discard';
  };

  /**
   * Saves the notebook lyrics being edited right now, rather than whenever the
   * editor next gets around to it. For before something that would lose the last
   * few keystrokes, like quitting. Does nothing for anything else.
   */
  public flushNotebookFile = async () => {
    if (!this.currentFile?.notebookId) {
      return;
    }
    await this.saveNotebookFile(await getEditorText(this.rendererDelegate));
  };

  /** Opens lyrics from the notebook, replacing whatever is in the renderer. */
  public openNotebookFile = async (id: string) => {
    try {
      const fileData = await this.lyricsNotebook.load(id);
      const handler = this.fileHandlers.find((it) => it.extension === 'lyrics');
      const name = getLyricsTitle(fileData.lyrics, fileData.name);
      this.setCurrentFile({
        path: id,
        handler,
        notebookId: id,
        notebookName: fileData.name,
        notebookLyrics: fileData.lyrics,
      });
      await this.deserializeExtensions(fileData.extensions);
      this.rendererDelegate.send(
        'file-opened',
        undefined,
        fileData.lyrics,
        true,
      );
      this.fileChangedListeners.forEach((listener) =>
        listener(name, this.recentFiles.getRecentFiles()),
      );
    } catch (e) {
      this.logger.error('Error opening notebook file', e);
      this.rendererDelegate.send('file-opened', e, undefined, true);
    }
  };

  /**
   * Saves the text into the current notebook file without any prompts. Does
   * nothing if the current file isn't a notebook file.
   */
  public saveNotebookFile = (
    lyrics: string,
    options: { isAutosave?: boolean } = {},
  ): Promise<void> =>
    this.notebookWrites.run((notebook) =>
      this.saveNotebookFileNow(notebook, lyrics, options),
    );

  private saveNotebookFileNow = async (
    notebook: NotebookWrites,
    lyrics: string,
    { isAutosave = false }: { isAutosave?: boolean } = {},
  ) => {
    const current = this.currentFile;
    if (
      !current?.notebookId ||
      this.isClosingNotebookFile ||
      current.notebookLyrics === lyrics
    ) {
      // Not a notebook file, or nothing changed. Skipping unchanged text keeps
      // merely opening lyrics from bumping their last modified date. Lyrics
      // being closed are already saved, and might have been deleted for being
      // empty, which a save would undo.
      return;
    }
    await notebook.save(current.notebookId, {
      lyrics,
      name: current.notebookName,
      extensions: await this.serializeExtensions(lyrics, { isAutosave }),
    });
    current.notebookLyrics = lyrics;
  };

  /**
   * Saves restored lyrics into the current notebook file, giving them the
   * modified date of the version they were restored from rather than now.
   *
   * @returns Whether the current file is a notebook file, and so was saved.
   */
  public restoreNotebookFile = (
    lyrics: string,
    lastModified: number,
  ): Promise<boolean> =>
    this.notebookWrites.run(async (notebook) => {
      const current = this.currentFile;
      if (!current?.notebookId) {
        return false;
      }
      await notebook.save(
        current.notebookId,
        {
          lyrics,
          name: current.notebookName,
          extensions: await this.serializeExtensions(lyrics),
        },
        lastModified,
      );
      current.notebookLyrics = lyrics;
      return true;
    });

  /**
   * Renames the current notebook file and saves it along with its latest text.
   * An empty name clears the name, so the title is derived from the lyrics.
   * Does nothing if the current file isn't a notebook file.
   */
  public renameCurrentNotebookFile = (
    name: string,
    lyrics: string,
  ): Promise<void> =>
    this.notebookWrites.run(async (notebook) => {
      const current = this.currentFile;
      if (!current?.notebookId || this.isClosingNotebookFile) {
        return;
      }
      const newName = name.trim() || undefined;
      await notebook.save(current.notebookId, {
        lyrics,
        name: newName,
        extensions: await this.serializeExtensions(lyrics),
      });
      // Re-set the file (rather than mutating it) so the renderer hears about it.
      this.setCurrentFile({
        ...current,
        notebookName: newName,
        notebookLyrics: lyrics,
      });
      const title = getLyricsTitle(lyrics, newName);
      this.fileChangedListeners.forEach((listener) =>
        listener(title, this.recentFiles.getRecentFiles()),
      );
    });

  /**
   * Finishes editing the current notebook file: saves it (or removes it if it was
   * left completely empty and unnamed) and resets the editor to a blank state.
   * Does nothing if the current file isn't a notebook file, so that a file the
   * user opened from elsewhere isn't discarded when they look at the notebook.
   *
   * @param resetEditor Whether to reset the editor now. If not, the lyrics stay
   *   open, but are no longer saved, until {@link resetClosedNotebookFile}.
   * @returns Whether a notebook file was closed.
   */
  public closeNotebookFile = (
    lyrics?: string,
    { resetEditor = true }: { resetEditor?: boolean } = {},
  ): Promise<boolean> =>
    this.notebookWrites.run(async (notebook) => {
      const current = this.currentFile;
      if (!current?.notebookId) {
        return false;
      }
      if (lyrics === undefined) {
        // Nothing to save; leave the stored file as it is.
      } else if (lyrics.trim().length === 0 && !current.notebookName) {
        await notebook.delete(current.notebookId);
      } else {
        await this.saveNotebookFileNow(notebook, lyrics);
      }
      if (resetEditor) {
        this.createNewFile();
      } else {
        this.isClosingNotebookFile = true;
      }
      return true;
    });

  /**
   * Resets the editor after {@link closeNotebookFile} was told not to.
   *
   * @returns Whether there was a closed notebook file to reset.
   */
  public resetClosedNotebookFile = (): boolean => {
    if (!this.isClosingNotebookFile) {
      return false;
    }
    this.createNewFile();
    return true;
  };

  private openFile = async (file?: PlatformFile) => {
    const cancelSignal = this.showLoadingDialog('open', true);

    try {
      // We still pass this to the Files in-case they have state they want to set based on the PlatformFile, or if they
      // need to make any platform-specific changes before we open it.
      const platformFile = await makeCancellable(
        this.files.openFile(file),
        cancelSignal,
      );
      if (platformFile) {
        await this.openFileActual(platformFile);
      }
    } catch (e) {
      if (!(e instanceof CancelError)) {
        this.logger.error('Error opening file.', e);
      }
      this.rendererDelegate.send('file-opened', e, undefined, true);
    } finally {
      this.rendererDelegate.send(
        'close-dialog',
        FileManager.OPEN_FILE_DIALOG_TAG,
      );
    }
  };

  private onRendererReady = async () => {
    this.isRendererReady = true;
    this.createNewFile();

    if (this.initialFile) {
      this.logger.verbose(
        'Renderer ready; opening delayed file',
        this.initialFile.metadata,
      );
      await this.onOpenFile(this.initialFile);
      this.initialFile = null;
    }

    for (const listener of this.rendererReadyListeners) {
      await listener();
    }

    this.initialFileLoadedListener?.();
  };

  private onRendererSaveFile = async (text: string) => {
    this.showLoadingDialog('save');
    await this.saveFileActual(text, this.currentFile?.path);
  };

  private getUserSelectedFileName = async (
    fileHandler: FileHandler,
  ): Promise<string | null> => {
    const defaultFileName = FileManager.generateDefaultFileName(fileHandler);
    const interactionData = await showRendererDialog(this.rendererDelegate, {
      tag: FileManager.PROMPT_FILE_NAME_TAG,
      type: 'alert',
      title: 'Enter a file name',
      textField: {
        label: 'File name',
        defaultValue: defaultFileName,
        validationRegex: /^[\w.()_\-+]+$/.source,
      },
      buttons: ['Cancel', 'Save'],
    });

    if (interactionData.selectedButton === 'Cancel') {
      return null;
    }

    const selectedFileName = interactionData.textField ?? defaultFileName;
    if (selectedFileName.endsWith(`.${fileHandler.extension}`)) {
      return selectedFileName;
    } else {
      return `${selectedFileName}.${fileHandler.extension}`;
    }
  };

  private saveFileActual = async (lyrics: string, path: string) => {
    try {
      this.logger.debug('Saving file with lyrics', { path, lyrics });

      if (this.currentFile?.notebookId && path === this.currentFile.path) {
        // Notebook files are saved straight into the notebook, no dialogs.
        await this.saveNotebookFile(lyrics);
        const title = getLyricsTitle(lyrics, this.currentFile.notebookName);
        this.rendererDelegate.send('file-save-ended', null, title);
        return;
      }

      const extensions = await this.serializeExtensions(lyrics);

      // We check based off the path instead of the current file handler being null
      // for the case where we're doing a "Save As", so the current file handler is
      // set but the user still wants to save a new file.
      // If there's a path, then a file should be opened so there should be a
      // current file handler.
      const fileHandler = !path
        ? await this.getDefaultFileHandler()
        : this.currentFile?.handler;

      let defaultFileName = FileManager.generateDefaultFileName(fileHandler);

      if (
        (this.currentFile == null || this.currentFile?.path == null) &&
        !(await this.files.supportsChoosingFileName())
      ) {
        // In the case where the platform won't give the user the ability to select a file name, and the file we're
        // trying to save won't be able to overwrite an existing file (i.e., we have no path or no current file at all),
        // prompt for a file name that we can pass into the platform.
        defaultFileName = await this.getUserSelectedFileName(fileHandler);
        // Cancel out if the user didn't pick a filename
        if (defaultFileName == null) {
          return;
        }
      }

      const serializedFileData = await fileHandler.create({
        extensions,
        lyrics,
      });

      const cancelSignal = this.showLoadingDialog('save', true);
      const newFileMetadata = await makeCancellable(
        this.files.saveFile(serializedFileData, defaultFileName, path),
        cancelSignal,
      );
      if (newFileMetadata && newFileMetadata.path) {
        this.showLoadingDialog('save');
        const fileTitle = newFileMetadata.name ?? newFileMetadata.path;
        this.setCurrentFile({
          path: newFileMetadata.path,
          handler: fileHandler,
        });
        this.rendererDelegate.send('file-opened', undefined, lyrics, true);
        this.addRecentFile(newFileMetadata.path);
        this.fileChangedListeners.forEach((listener) =>
          listener(fileTitle, this.recentFiles.getRecentFiles()),
        );
        this.rendererDelegate.send('file-save-ended', null, fileTitle);
      } else {
        this.rendererDelegate.send('file-save-ended', null, null);
      }
    } catch (e) {
      this.logger.error('Error saving file', e);
    } finally {
      this.rendererDelegate.send(
        'close-dialog',
        FileManager.SAVE_FILE_DIALOG_TAG,
      );
    }
  };

  private openFileActual = async (platformFile: PlatformFile) => {
    this.showLoadingDialog('open');
    const { handler, fileData } = await this.createFileData(platformFile);

    this.setCurrentFile({
      path: platformFile.metadata.path,
      handler,
    });

    await this.deserializeExtensions(fileData.extensions);
    this.rendererDelegate.send(
      'file-opened',
      undefined,
      fileData?.lyrics ?? '',
      true,
    );
    this.addRecentFile(this.currentFile.path);
    const updatedRecentFiles = this.recentFiles.getRecentFiles();
    this.fileChangedListeners.forEach((listener) =>
      listener(
        platformFile.metadata.name ?? platformFile.metadata.path,
        updatedRecentFiles,
      ),
    );
  };

  private serializeExtensions = async (
    lyrics: string,
    { isAutosave = false }: { isAutosave?: boolean } = {},
  ): Promise<SerializedExtensions> => {
    this.fileDataExtensions.forEach((extension) =>
      extension.onBeforeSerialization?.(lyrics, { isAutosave }),
    );
    const extensions: SerializedExtensions = {};
    for (const extension of this.fileDataExtensions) {
      extensions[extension.key] = this.buffers.stringToBuffer(
        JSON.stringify(await extension.serialize()),
      );
    }
    return extensions;
  };

  private deserializeExtensions = async (extensions?: SerializedExtensions) => {
    for (const extension of this.fileDataExtensions) {
      const data = this.buffers.bufferToString(extensions?.[extension.key]);
      if (data?.length > 0) {
        await extension.deserialize(JSON.parse(data));
      } else {
        extension.reset();
      }
    }
  };

  /**
   * Changes the current file, telling the renderer whether it's in the notebook
   * so it can show (and rename) its title.
   */
  private setCurrentFile = (file: CurrentFile | null) => {
    this.currentFile = file;
    this.isClosingNotebookFile = false;
    this.rendererDelegate.send(
      'notebook-file-changed',
      file?.notebookId
        ? { id: file.notebookId, name: file.notebookName?.trim() || undefined }
        : null,
    );
  };

  /** Replaces whatever's in the renderer with a blank, unsaved file. */
  public createNewFile = () => {
    this.setCurrentFile(null);
    this.rendererDelegate.send('new-file-created');
    this.fileDataExtensions.forEach((extension) => extension.reset());
    this.fileChangedListeners.forEach((listener) =>
      listener(null, this.recentFiles.getRecentFiles()),
    );
  };

  private onPromptSaveFileForNew = async () => {
    const { selectedButton } = await showRendererDialog(this.rendererDelegate, {
      tag: FileManager.CONFIRM_NEW_FILE_TAG,
      type: 'alert',
      title: 'Discard unsaved changes?',
      message:
        "Your changes haven't been saved. Are you sure you want to create a new file?",
      buttons: ['Cancel', 'Create new file'],
    });

    if (selectedButton === 'Create new file') {
      this.createNewFile();
    } else {
      this.logger.debug('User selected to not create a new file.');
    }
  };

  private onPromptSaveFileForOpen = async (file?: PlatformFile) => {
    const { selectedButton } = await showRendererDialog(this.rendererDelegate, {
      tag: FileManager.CONFIRM_OPEN_FILE_TAG,
      type: 'alert',
      title: 'Discard unsaved changes?',
      message:
        "Your changes haven't been saved. Are you sure you want to open a different file?",
      buttons: ['Cancel', 'Open file'],
    });

    if (selectedButton === 'Open file') {
      await this.openFile(file);
    } else {
      this.logger.debug('User selected to not open file', file?.metadata);
    }
  };

  private addRecentFile = (filePath: string) => {
    this.logger.debug('Attempting to add recent file', filePath);
    let recentlyOpenedFiles = this.recentFiles.getRecentFiles();
    recentlyOpenedFiles.unshift(filePath);
    recentlyOpenedFiles = Array.from(new Set(recentlyOpenedFiles));
    if (recentlyOpenedFiles.length > 10) {
      recentlyOpenedFiles.pop();
    }
    this.recentFiles.setRecentFiles(recentlyOpenedFiles);
  };

  private createFileData = async (file: PlatformFile) => {
    const handler = this.fileHandlers.find((it) => it.canHandle(file));
    return {
      handler,
      fileData: await handler?.load(file),
    };
  };

  /**
   * Shows a full screen dialog over the renderer to denote that the FileManager
   * is doing potentially long running work.
   *
   * @param type Whether the long running work is for opening or saving files.
   * @param cancelable Whether the dialog can be cancelled by the user.
   */
  private showLoadingDialog = (
    type: 'open' | 'save',
    cancelable = false,
  ): CancelSignal | null => {
    this.logger.debug(`Showing ${type} dialog`);
    const tag =
      type === 'open'
        ? FileManager.OPEN_FILE_DIALOG_TAG
        : FileManager.SAVE_FILE_DIALOG_TAG;
    this.rendererDelegate.send('show-dialog', {
      tag,
      type: 'fullscreen',
      message: `${type === 'open' ? 'Opening' : 'Saving'} file`,
      progress: 'indeterminate',
      cancelable,
    });
    if (cancelable === true) {
      const cancellable = new Cancellable();
      const onDialogClosed = (closedTag: string) => {
        if (closedTag === tag) {
          this.logger.debug(`Stopping ${type} dialog`);
          this.rendererDelegate.removeListener('dialog-closed', onDialogClosed);
          cancellable.cancel();
        }
      };
      this.rendererDelegate.on('dialog-closed', onDialogClosed);
      return cancellable.signal;
    }
  };

  private promptFileHandlerSelection = async (): Promise<FileHandler> => {
    const lyricsHandler = this.fileHandlers.find(
      (handler) => handler.extension === 'lyrics',
    );
    const textHandler = this.fileHandlers.find(
      (handler) => handler.extension === 'txt',
    );

    const lyricsOption = 'Lyricistant file (.lyrics)';
    const textOption = 'Plain text (.txt)';
    const neverAskAgainLabel = 'Never ask again';

    const interactionData = await showRendererDialog(this.rendererDelegate, {
      tag: FileManager.CHOOSE_FILE_HANDLER_TAG,
      type: 'selection',
      title: 'Select file type',
      checkbox: {
        label: neverAskAgainLabel,
      },
      message:
        'What file type to save as? Text files have wide compatibility, but Lyrics files support all Lyricistant features.',
      options: [lyricsOption, textOption],
    });

    if (interactionData.checkboxes?.[neverAskAgainLabel]) {
      const preferencesData = await getPreferencesDataOrDefault(
        this.preferences,
      );
      await this.preferences.setPreferences({
        ...preferencesData,
        defaultFileType:
          interactionData.selectedOption === textOption
            ? DefaultFileType.Plain_Text
            : DefaultFileType.Lyricistant_Lyrics,
      });
    }
    if (interactionData.selectedOption === textOption) {
      return textHandler;
    }
    return lyricsHandler;
  };

  private getDefaultFileHandler = async (): Promise<FileHandler> => {
    const preferencesData = await getPreferencesDataOrDefault(this.preferences);
    const textFileHandler = this.fileHandlers.find(
      (handler) => handler.extension === 'txt',
    );
    const lyricsFileHandler = this.fileHandlers.find(
      (handler) => handler.extension === 'lyrics',
    );

    if (await this.isNotebookMode()) {
      return lyricsFileHandler;
    }

    switch (preferencesData.defaultFileType) {
      case DefaultFileType.Always_Ask:
        return await this.promptFileHandlerSelection();
      case DefaultFileType.Plain_Text:
        return textFileHandler;
      default:
        return lyricsFileHandler;
    }
  };
}
