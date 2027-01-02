import {
  CancelError,
  Cancellable,
  CancelSignal,
  makeCancellable,
} from '@lyricistant/common/Cancellable';
import { RendererDelegate } from '@lyricistant/common/Delegates';
import { PlatformFile } from '@lyricistant/common/files/PlatformFile';
import { Logger } from '@lyricistant/common/Logger';
import {
  DefaultFileType,
  StorageMode,
} from '@lyricistant/common/preferences/PreferencesData';
import {
  EditorManager,
  SaveResult,
} from '@lyricistant/common-platform/files/EditorManager';
import { Files } from '@lyricistant/common-platform/files/Files';
import {
  FileHandler,
  FileHandlers,
} from '@lyricistant/common-platform/files/handlers/FileHandler';
import { RecentFiles } from '@lyricistant/common-platform/files/RecentFiles';
import { StorageModes } from '@lyricistant/common-platform/files/StorageModes';
import {
  Manager,
  showRendererDialog,
} from '@lyricistant/common-platform/Manager';
import {
  getPreferencesDataOrDefault,
  Preferences,
} from '@lyricistant/common-platform/preferences/Preferences';

/** The file whose lyrics are in the editor. */
interface CurrentFile {
  path: string;
  handler: FileHandler;
}

/**
 * Keeps lyrics in files, through {@link Files}, when the user has chosen files
 * over the notebook: knows which file is being edited, opens and saves files
 * (asking the user whatever that needs), and keeps the list of recent files.
 * The counterpart of {@link NotebookManager}; {@link EditorManager} sends it the
 * renderer's new, open and save requests while files are in use.
 */
export class FileManager implements Manager {
  public static SAVE_FILE_DIALOG_TAG = 'save-file';
  public static OPEN_FILE_DIALOG_TAG = 'open-file';
  public static CONFIRM_NEW_FILE_TAG = 'confirm-new-file';
  public static CONFIRM_OPEN_FILE_TAG = 'confirm-open-file';
  public static CHOOSE_FILE_HANDLER_TAG = 'choose-file-handler';
  public static PROMPT_FILE_NAME_TAG = 'file-name-dialog';

  private currentFile: CurrentFile | null = null;
  private recentFilesListeners: Array<(recentFiles: string[]) => void> = [];

  public constructor(
    private rendererDelegate: RendererDelegate,
    private editorManager: EditorManager,
    private storageModes: StorageModes,
    private files: Files,
    private recentFiles: RecentFiles,
    private fileHandlers: FileHandlers,
    private preferences: Preferences,
    private logger: Logger,
  ) {}

  private static generateDefaultFileName = (fileHandler: FileHandler) =>
    `Lyrics.${fileHandler.extension}`;

  public register(): void {
    this.editorManager.registerSource(StorageMode.Files, {
      startNew: this.startNew,
      open: this.open,
      save: (lyrics) => this.saveToFile(lyrics, { saveAs: false }),
      // Files are only saved when the user says so.
      restore: async () => undefined,
      flush: async () => undefined,
      reset: this.reset,
    });
    // Whatever file was open isn't anymore once the notebook takes over.
    this.storageModes.addStorageModeListener(this.reset);
  }

  public getRecentFiles = (): string[] => this.recentFiles.getRecentFiles();

  /** Calls the listener with the recent files whenever they change. */
  public addOnRecentFilesChangedListener = (
    listener: (recentFiles: string[]) => void,
  ) => {
    this.recentFilesListeners.push(listener);
  };

  /** Saves what's in the editor to a new file, even if it came from one. */
  public onSaveAs = async () => {
    try {
      const lyrics = await this.editorManager.getText();
      this.editorManager.reportSave(
        await this.saveToFile(lyrics, { saveAs: true }),
        lyrics,
      );
    } catch (e) {
      this.logger.error('Error saving file', e);
    }
  };

  private startNew = async () => {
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

  private open = async (file?: PlatformFile) => {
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

  private reset = () => {
    this.currentFile = null;
  };

  private createNewFile = () => {
    this.editorManager.clear();
  };

  private openFile = async (file?: PlatformFile) => {
    const cancelSignal = this.showLoadingDialog('open', true);
    try {
      // Files still gets a given file, in case it has state to set based on it
      // or platform-specific changes to make before it's opened.
      const platformFile = await makeCancellable(
        this.files.openFile(file),
        cancelSignal,
      );
      if (!platformFile) {
        return;
      }
      this.showLoadingDialog('open');
      const { handler, fileData } = await this.createFileData(platformFile);
      await this.editorManager.show({
        lyrics: fileData.lyrics ?? '',
        extensions: fileData.extensions,
        title: platformFile.metadata.name ?? platformFile.metadata.path,
      });
      // Only once it's showing, or a failure would leave Save writing the old
      // lyrics into this file.
      this.currentFile = { path: platformFile.metadata.path, handler };
      this.addRecentFile(platformFile.metadata.path);
    } catch (e) {
      if (!(e instanceof CancelError)) {
        this.logger.error('Error opening file.', e);
      }
      this.editorManager.showOpenError(e);
    } finally {
      this.rendererDelegate.send(
        'close-dialog',
        FileManager.OPEN_FILE_DIALOG_TAG,
      );
    }
  };

  /**
   * Saves lyrics to the current file, or a new one, and makes that the current
   * file.
   *
   * @param options.saveAs Whether to save to a new file, even with a current one.
   */
  private saveToFile = async (
    lyrics: string,
    { saveAs }: { saveAs: boolean },
  ): Promise<SaveResult> => {
    this.showLoadingDialog('save');
    try {
      this.logger.debug('Saving file with lyrics', { lyrics });
      const extensions = await this.editorManager.serializeExtensions(lyrics);
      const path = saveAs ? null : this.currentFile?.path;
      const fileHandler = !path
        ? await this.getDefaultFileHandler()
        : this.currentFile.handler;

      let defaultFileName = FileManager.generateDefaultFileName(fileHandler);
      if (
        this.currentFile == null &&
        !(await this.files.supportsChoosingFileName())
      ) {
        // The platform won't let the user pick a name, and there's no file to
        // overwrite, so ask for a name to hand it.
        defaultFileName = await this.getUserSelectedFileName(fileHandler);
        if (defaultFileName == null) {
          return { status: 'cancelled' };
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
      if (!newFileMetadata?.path) {
        return { status: 'not-saved' };
      }
      this.showLoadingDialog('save');
      this.currentFile = { path: newFileMetadata.path, handler: fileHandler };
      this.addRecentFile(newFileMetadata.path);
      return {
        status: 'saved',
        title: newFileMetadata.name ?? newFileMetadata.path,
      };
    } finally {
      this.rendererDelegate.send(
        'close-dialog',
        FileManager.SAVE_FILE_DIALOG_TAG,
      );
    }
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
    this.recentFilesListeners.forEach((listener) =>
      listener(this.recentFiles.getRecentFiles()),
    );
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

  private createFileData = async (file: PlatformFile) => {
    const handler = this.fileHandlers.find((it) => it.canHandle(file));
    if (!handler) {
      throw new Error(`No file handler can open ${file.metadata.path}`);
    }
    return {
      handler,
      fileData: await handler.load(file),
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
