import { RendererDelegate } from '@lyricistant/common/Delegates';
import { StorageMode } from '@lyricistant/common/preferences/PreferencesData';
import { getLyricsTitle } from '@lyricistant/common/files/NotebookTitles';
import { PlatformFile } from '@lyricistant/common/files/PlatformFile';
import { Logger } from '@lyricistant/common/Logger';
import { EditorManager } from '@lyricistant/common-platform/files/EditorManager';
import {
  Files,
  LYRICS_EXTENSION,
} from '@lyricistant/common-platform/files/Files';
import { FileHandlers } from '@lyricistant/common-platform/files/handlers/FileHandler';
import { LyricsNotebook } from '@lyricistant/common-platform/files/LyricsNotebook';
import {
  NotebookMutator,
  NotebookWriter,
} from '@lyricistant/common-platform/files/NotebookWriter';
import {
  getEditorText,
  Manager,
  showRendererDialog,
} from '@lyricistant/common-platform/Manager';
import { StorageModes } from '@lyricistant/common-platform/files/StorageModes';
import { UiConfigProvider } from '@lyricistant/common-platform/ui/UiConfigProviders';

/** The notebook lyrics being edited in the editor. */
interface NotebookFile {
  id: string;
  /** The user-chosen name, preserved across saves. */
  name?: string;
  /** The lyrics last read from or written to the notebook for this file. */
  lyrics: string;
}

/**
 * Everything about the lyrics notebook: connects the renderer's notebook list to
 * the {@link LyricsNotebook}, and opens, autosaves, renames and closes the
 * notebook file that's being edited.
 *
 * Anything else that needs the notebook goes through this. Changes to what's
 * stored only ever go through its {@link NotebookWriter}, which runs them one at
 * a time.
 */
export class NotebookManager implements Manager {
  private static readonly IMPORT_DIALOG_TAG = 'import-lyrics';
  private static readonly EXPORT_DIALOG_TAG = 'export-lyrics';
  private static readonly EXPORT_FILE_NAME = 'Lyricistant Notebook.zip';
  private static readonly DELETE_ALL_DIALOG_TAG = 'delete-all-lyrics';
  private static readonly DELETE_ALL_BUTTON = 'Delete all';
  private static readonly DELETE_ALL_CHECKBOX =
    "I understand my lyrics can't be recovered";

  public constructor(
    private rendererDelegate: RendererDelegate,
    private editorManager: EditorManager,
    private lyricsNotebook: LyricsNotebook,
    private storageModes: StorageModes,
    private files: Files,
    private fileHandlers: FileHandlers,
    private provideUiConfig: UiConfigProvider,
    private logger: Logger,
  ) {
    this.writer = new NotebookWriter(lyricsNotebook);
  }

  private readonly writer: NotebookWriter;
  private current: NotebookFile | null = null;
  /**
   * Whether the current notebook file has been saved for the last time, and only
   * stays open until the editor can be reset without the user seeing it.
   */
  private isClosing = false;
  /**
   * The id of the notebook lyrics that are loading but aren't {@link current}
   * yet. They count as in use so that a sync doesn't replace them between being
   * read and being shown.
   */
  private openingNotebookId: string | null = null;
  /**
   * Called, and waited on, before any notebook lyrics are loaded. See
   * {@link setBeforeNotebookOpen}.
   */
  private beforeNotebookOpen: () => Promise<void> = async () => undefined;

  /**
   * Whether the app has finished launching, i.e., decided between showing the
   * notebook and going straight into new lyrics. Until then, the renderer isn't
   * sent the list so that it doesn't flash the notebook before the editor.
   */
  private hasLaunched = false;

  public register(): void {
    this.rendererDelegate.addRendererListenerSetListener(
      'notebook-listed',
      () => (this.hasLaunched ? this.sendNotebook() : undefined),
    );
    this.editorManager.addRendererReadyListener(this.onLaunch);
    this.editorManager.registerSource(StorageMode.Notebook, {
      startNew: this.startNew,
      open: this.openFromPlatform,
      // Notebook lyrics save on their own, so nothing offers saving them.
      save: async () => ({ status: 'cancelled' }),
      restore: async (lyrics, lastModified) => {
        await this.restoreNotebookFile(lyrics, lastModified);
      },
      flush: this.flushNotebookFile,
      reset: this.reset,
    });
    this.storageModes.addStorageModeListener(this.onStorageModeChanged);
    this.rendererDelegate.on('notebook-list-attempt', this.showNotebook);
    this.rendererDelegate.on('notebook-shown', this.onNotebookShown);
    this.rendererDelegate.on('notebook-new-attempt', this.onNew);
    this.rendererDelegate.on('notebook-import-attempt', this.onImport);
    this.rendererDelegate.on('notebook-export-attempt', this.onExport);
    this.rendererDelegate.on('notebook-open-attempt', this.onOpen);
    this.rendererDelegate.on('notebook-rename-attempt', this.onRename);
    this.rendererDelegate.on('notebook-delete-attempt', this.onDelete);
    this.rendererDelegate.on('notebook-delete-all-attempt', this.onDeleteAll);
    this.rendererDelegate.on('notebook-search-attempt', this.onSearch);
    this.rendererDelegate.on(
      'notebook-rename-current-attempt',
      this.onRenameCurrent,
    );
    this.rendererDelegate.on('notebook-save-attempt', this.onSave);
    this.rendererDelegate.on('editor-idle', this.onSave);
  }

  /**
   * Decides what the user sees on launch. In the notebook, that's the list of
   * lyrics, or, when there are none yet, brand new lyrics to start writing in.
   */
  private onLaunch = async () => {
    // A file the app was launched with is already in the editor.
    let isInEditor = this.editorManager.hasLyrics();
    try {
      if (
        !isInEditor &&
        (await this.storageModes.isNotebook()) &&
        (await this.lyricsNotebook.listEntries()).length === 0
      ) {
        await this.createNotebookFile();
        isInEditor = true;
      }
    } catch (e) {
      this.logger.error('Failed to start new lyrics on launch', e);
    }
    this.hasLaunched = true;
    if (!isInEditor) {
      // Sending the notebook would bring the notebook over the new lyrics.
      await this.sendNotebook();
    }
  };

  /** Switches between the notebook and plain files when the user changes it. */
  private onStorageModeChanged = async (isNotebook: boolean) => {
    try {
      if (!isNotebook) {
        // Leave the notebook: save what's being written, and start fresh.
        await this.closeNotebookFile(
          this.getCurrentNotebookId()
            ? await getEditorText(this.rendererDelegate)
            : undefined,
        );
      } else {
        const unsaved = await this.getUnsavedText();
        const wasEmpty = (await this.lyricsNotebook.listEntries()).length === 0;
        if (unsaved !== null) {
          // Whatever's being written isn't saved anywhere yet, so it'd be lost
          // when the editor changes over. Keep it as new lyrics in the notebook.
          await this.createNotebookFile(unsaved);
          if (!wasEmpty) {
            await this.showNotebook(unsaved);
          }
        } else if (wasEmpty) {
          await this.createNotebookFile();
        } else {
          await this.showNotebook();
        }
      }
    } catch (e) {
      this.logger.error('Failed to switch storage modes', e);
    }
  };

  private shownListeners: (() => void)[] = [];

  /** Calls the listener each time the notebook has been shown to the user. */
  public addNotebookShownListener = (listener: () => void) => {
    this.shownListeners.push(listener);
  };

  /**
   * Sends the current list of lyrics to the renderer, for when it changed
   * without the user doing anything (e.g., a sync). The renderer shows the
   * notebook whenever it gets the list, so this doesn't send it while the app
   * is still launching or anything is open in the editor: it'd come over the
   * lyrics being written. The list is sent next time the notebook is shown.
   *
   * The notebook only lists its storage again when told to, since it otherwise
   * knows about every change made through it. Anything that changes the
   * storage some other way has to call this.
   */
  public refreshNotebook = async () => {
    this.lyricsNotebook.invalidate();
    if (!this.hasLaunched || this.editorManager.hasLyrics()) {
      return;
    }
    await this.sendNotebook();
  };

  private sendNotebook = async () => {
    try {
      this.rendererDelegate.send(
        'notebook-listed',
        await this.lyricsNotebook.listEntries(),
      );
    } catch (e) {
      this.logger.error('Failed to list the notebook', e);
      this.rendererDelegate.send('notebook-listed', []);
    }
  };

  /**
   * Saves and closes the current notebook file (if any), then tells the renderer
   * to show the notebook.
   *
   * @param editorText The current editor text, if known.
   */
  public showNotebook = async (editorText?: string) => {
    let isClosing = false;
    try {
      // The editor is reset once it's out of sight, rather than while it's
      // still animating away.
      isClosing = await this.closeNotebookFile(editorText, {
        resetEditor: false,
      });
    } catch (e) {
      this.logger.error('Failed to close the current notebook file', e);
    }
    await this.sendNotebook();
    if (!isClosing) {
      this.notifyNotebookShown();
    }
  };

  private onNotebookShown = () => {
    if (this.resetClosedNotebookFile()) {
      this.notifyNotebookShown();
    }
  };

  private notifyNotebookShown = () => {
    this.shownListeners.forEach((listener) => listener());
  };

  private onNew = async () => {
    try {
      await this.createNotebookFile();
    } catch (e) {
      this.logger.error('Failed to create notebook file', e);
      this.editorManager.showOpenError(e);
    }
  };

  /**
   * Lets the user pick files, and adds each of them to the notebook. A zip from
   * {@link onExport} adds every lyric that's in it.
   */
  private onImport = async () => {
    if (!this.files.openFiles) {
      this.logger.warn('Asked to import lyrics, but this platform cannot');
      return;
    }

    let imported = 0;
    let failed = 0;
    let isDialogShowing = false;
    try {
      const opened = await this.files.openFiles();
      if (!opened?.files.length && !opened?.unreadable) {
        return;
      }
      const files = opened.files;
      failed += opened.unreadable;

      this.rendererDelegate.send('show-dialog', {
        tag: NotebookManager.IMPORT_DIALOG_TAG,
        type: 'fullscreen',
        message: 'Importing lyrics',
        progress: 'indeterminate',
      });
      isDialogShowing = true;

      // One at a time, so that files with the same name get different ids.
      for (const picked of files) {
        let unpacked: PlatformFile[];
        try {
          unpacked = await this.unpack(picked);
        } catch (e) {
          this.logger.error('Failed to unpack lyrics', picked.metadata, e);
          failed++;
          continue;
        }
        for (const file of unpacked) {
          if (await this.importFile(file)) {
            imported++;
          } else {
            failed++;
          }
        }
      }

      // Listing is the slow part of a big import, since every new lyric has to
      // be read and indexed, so keep the dialog up until it's done.
      await this.sendNotebook();
    } catch (e) {
      this.logger.error('Failed to import lyrics', e);
      failed++;
    } finally {
      if (isDialogShowing) {
        this.rendererDelegate.send(
          'close-dialog',
          NotebookManager.IMPORT_DIALOG_TAG,
        );
      }
    }

    this.rendererDelegate.send('notebook-import-ended', imported, failed);
  };

  /** @returns What's in a zip from {@link onExport}, or else the file itself. */
  private unpack = async (file: PlatformFile): Promise<PlatformFile[]> => {
    // Saves unzipping every `.lyrics` file twice when importing lots of them.
    if (this.getFileName(file).endsWith(LYRICS_EXTENSION)) {
      return [file];
    }
    const unpacked = await this.lyricsNotebook.extractAll(file.data);
    return unpacked.length > 0 ? unpacked : [file];
  };

  private importFile = async (file: PlatformFile): Promise<boolean> => {
    try {
      const handler = this.fileHandlers.find((it) => it.canHandle(file));
      if (!handler) {
        return false;
      }
      await this.writer.import(
        this.getFileName(file),
        await handler.load(file),
        file.lastModified,
      );
      return true;
    } catch (e) {
      this.logger.error('Failed to import lyrics', file.metadata, e);
      return false;
    }
  };

  // Not every platform names its files, and a path would name the lyrics after
  // the folders they were in.
  private getFileName = (file: PlatformFile): string =>
    file.metadata.name ?? file.metadata.path?.split(/[\\/]/).pop() ?? '';

  /** Bundles the whole notebook into a zip, and lets the user save it. */
  private onExport = async () => {
    let exported: number | null = null;
    let isCancelled = false;
    this.rendererDelegate.send('show-dialog', {
      tag: NotebookManager.EXPORT_DIALOG_TAG,
      type: 'fullscreen',
      message: 'Exporting lyrics',
      progress: 'indeterminate',
    });
    try {
      const { data, count } = await this.lyricsNotebook.archiveAll();
      if (count > 0) {
        const saved = await this.files.saveFile(
          data,
          NotebookManager.EXPORT_FILE_NAME,
        );
        if (saved) {
          exported = count;
        } else {
          isCancelled = true;
        }
      } else {
        isCancelled = true;
      }
    } catch (e) {
      this.logger.error('Failed to export the notebook', e);
    } finally {
      this.rendererDelegate.send(
        'close-dialog',
        NotebookManager.EXPORT_DIALOG_TAG,
      );
    }

    if (!isCancelled) {
      this.rendererDelegate.send('notebook-export-ended', exported);
    }
  };

  private onOpen = (id: string) => this.openNotebookFile(id);

  private onRename = async (id: string, name: string) => {
    try {
      await this.writer.rename(id, name);
    } catch (e) {
      this.logger.error('Failed to rename notebook file', e);
    }
    await this.sendNotebook();
  };

  private onRenameCurrent = async (name: string, text: string) => {
    try {
      await this.renameCurrentNotebookFile(name, text);
    } catch (e) {
      this.logger.error('Failed to rename the current notebook file', e);
    }
  };

  private onDelete = async (id: string) => {
    try {
      await this.writer.delete(id);
    } catch (e) {
      this.logger.error('Failed to delete notebook file', e);
    }
    await this.sendNotebook();
  };

  /** Asks the user to confirm, then deletes every lyric in the notebook. */
  private onDeleteAll = async () => {
    let count: number;
    try {
      count = (await this.lyricsNotebook.listEntries()).length;
    } catch (e) {
      this.logger.error('Failed to list the notebook', e);
      this.rendererDelegate.send('notebook-delete-all-ended', null);
      return;
    }
    if (count === 0) {
      this.rendererDelegate.send('notebook-delete-all-ended', 0);
      return;
    }

    const lyrics = count === 1 ? 'The 1 lyric' : `All ${count} lyrics`;
    // Saving needs file support, just like exporting does.
    const exportHint = this.provideUiConfig().showOpen
      ? ' Export them first if you want to keep a copy.'
      : '';
    const { selectedButton, checkboxes } = await showRendererDialog(
      this.rendererDelegate,
      {
        tag: NotebookManager.DELETE_ALL_DIALOG_TAG,
        type: 'alert',
        title: 'Delete all lyrics?',
        message: `${lyrics} in your notebook will be permanently deleted. This can't be undone.${exportHint}`,
        buttons: ['Cancel', NotebookManager.DELETE_ALL_BUTTON],
        checkbox: {
          label: NotebookManager.DELETE_ALL_CHECKBOX,
          required: true,
        },
      },
    );
    if (
      selectedButton !== NotebookManager.DELETE_ALL_BUTTON ||
      !checkboxes?.[NotebookManager.DELETE_ALL_CHECKBOX]
    ) {
      return;
    }

    // Close the lyrics being edited first, without saving them, so that an
    // autosave doesn't bring them back.
    const wasEditing = this.getCurrentNotebookId() != null;
    let deleted: number | null = null;
    try {
      await this.closeNotebookFile();
      deleted = await this.writer.deleteAll();
      if (wasEditing && (await this.storageModes.isNotebook())) {
        // Like launching with an empty notebook: start on new lyrics.
        await this.createNotebookFile();
      }
    } catch (e) {
      this.logger.error('Failed to delete every notebook file', e);
    }
    await this.refreshNotebook();
    this.rendererDelegate.send('notebook-delete-all-ended', deleted);
  };

  private onSearch = async (query: string) => {
    try {
      this.rendererDelegate.send(
        'notebook-searched',
        query,
        await this.lyricsNotebook.search(query),
      );
    } catch (e) {
      this.logger.error('Failed to search the notebook', e);
      this.rendererDelegate.send('notebook-searched', query, []);
    }
  };

  /**
   * @returns Whether the notebook lyrics with this id are open, or are being
   *   opened, and so must not be changed behind the editor's back.
   */
  public isNotebookFileInUse = (id: string): boolean =>
    this.current?.id === id || this.openingNotebookId === id;

  /**
   * Gives whatever changes the stored notebook lyrics behind the editor's back
   * (e.g., a sync) the chance to finish what it's in the middle of before lyrics
   * are loaded. Otherwise lyrics could be loaded just before an in-progress write
   * replaces them, and the editor's next autosave would undo that write.
   *
   * Opening lyrics is already marked as in use by the time the hook is called, so
   * anything that checks {@link isNotebookFileInUse} before each of its writes
   * won't start a new one for them.
   *
   * @param hook Resolves once nothing is being written to the lyrics anymore.
   */
  public setBeforeNotebookOpen = (hook: () => Promise<void>) => {
    this.beforeNotebookOpen = hook;
  };

  /** @returns The notebook id of the file being edited, if there is one. */
  public getCurrentNotebookId = (): string | null => this.current?.id ?? null;

  /**
   * Creates new lyrics in the notebook and opens them.
   *
   * @param lyrics What's in them to begin with.
   */
  public createNotebookFile = async (lyrics = '') => {
    const id = await this.writer.create(lyrics);
    await this.openNotebookFile(id);
  };

  /** Opens lyrics from the notebook, replacing whatever is in the renderer. */
  public openNotebookFile = async (id: string) => {
    this.openingNotebookId = id;
    try {
      await this.beforeNotebookOpen();
      const fileData = await this.lyricsNotebook.load(id);
      await this.editorManager.show({
        lyrics: fileData.lyrics,
        extensions: fileData.extensions,
        title: getLyricsTitle(fileData.lyrics, fileData.name),
      });
      // Only once they're showing, or a failure would leave lyrics current that
      // the editor doesn't have, for an autosave to overwrite with its text.
      this.setCurrent({ id, name: fileData.name, lyrics: fileData.lyrics });
    } catch (e) {
      this.logger.error('Error opening notebook file', e);
      this.editorManager.showOpenError(e);
    } finally {
      this.openingNotebookId = null;
    }
  };

  /**
   * Saves the text into the current notebook file without any prompts. Does
   * nothing if there isn't one.
   */
  public saveNotebookFile = (
    lyrics: string,
    options: { isAutosave?: boolean } = {},
  ): Promise<void> =>
    this.writer.run((notebook) => this.saveNow(notebook, lyrics, options));

  private saveNow = async (
    notebook: NotebookMutator,
    lyrics: string,
    { isAutosave = false }: { isAutosave?: boolean } = {},
  ) => {
    const current = this.current;
    if (!current || this.isClosing || current.lyrics === lyrics) {
      // Nothing is open, or nothing changed. Skipping unchanged text keeps
      // merely opening lyrics from bumping their last modified date. Lyrics
      // being closed are already saved, and might have been deleted for being
      // empty, which a save would undo.
      return;
    }
    await notebook.save(current.id, {
      lyrics,
      name: current.name,
      extensions: await this.editorManager.serializeExtensions(lyrics, {
        isAutosave,
      }),
    });
    current.lyrics = lyrics;
  };

  /**
   * Saves the notebook lyrics being edited right now, rather than whenever the
   * editor next gets around to it. For before something that would lose the last
   * few keystrokes, like quitting. Does nothing if there aren't any.
   */
  public flushNotebookFile = async () => {
    if (!this.current) {
      return;
    }
    await this.saveNotebookFile(await getEditorText(this.rendererDelegate));
  };

  /**
   * Saves restored lyrics into the current notebook file, giving them the
   * modified date of the version they were restored from rather than now.
   *
   * @returns Whether there was a notebook file to save them into.
   */
  public restoreNotebookFile = (
    lyrics: string,
    lastModified: number,
  ): Promise<boolean> =>
    this.writer.run(async (notebook) => {
      const current = this.current;
      if (!current) {
        return false;
      }
      await notebook.save(
        current.id,
        {
          lyrics,
          name: current.name,
          extensions: await this.editorManager.serializeExtensions(lyrics),
        },
        lastModified,
      );
      current.lyrics = lyrics;
      return true;
    });

  /**
   * Renames the current notebook file and saves it along with its latest text.
   * An empty name clears the name, so the title is derived from the lyrics.
   * Does nothing if there isn't one.
   */
  public renameCurrentNotebookFile = (
    name: string,
    lyrics: string,
  ): Promise<void> =>
    this.writer.run(async (notebook) => {
      const current = this.current;
      if (!current || this.isClosing) {
        return;
      }
      const newName = name.trim() || undefined;
      await notebook.save(current.id, {
        lyrics,
        name: newName,
        extensions: await this.editorManager.serializeExtensions(lyrics),
      });
      this.setCurrent({ id: current.id, name: newName, lyrics });
      this.editorManager.setTitle(getLyricsTitle(lyrics, newName));
    });

  /**
   * Finishes editing the current notebook file: saves it (or removes it if it was
   * left completely empty and unnamed) and resets the editor to a blank state.
   * Does nothing if the file in the editor isn't a notebook file, so that a file
   * the user opened from elsewhere isn't discarded when they look at the notebook.
   *
   * @param resetEditor Whether to reset the editor now. If not, the lyrics stay
   *   open, but are no longer saved, until {@link resetClosedNotebookFile}.
   * @returns Whether a notebook file was closed.
   */
  public closeNotebookFile = (
    lyrics?: string,
    { resetEditor = true }: { resetEditor?: boolean } = {},
  ): Promise<boolean> =>
    this.writer.run(async (notebook) => {
      const current = this.current;
      if (!current) {
        return false;
      }
      if (lyrics === undefined) {
        // Nothing to save; leave the stored file as it is.
      } else if (lyrics.trim().length === 0 && !current.name) {
        await notebook.delete(current.id);
      } else {
        await this.saveNow(notebook, lyrics);
      }
      if (resetEditor) {
        this.clearEditor();
      } else {
        this.isClosing = true;
      }
      return true;
    });

  /**
   * Resets the editor after {@link closeNotebookFile} was told not to.
   *
   * @returns Whether there was a closed notebook file to reset.
   */
  public resetClosedNotebookFile = (): boolean => {
    if (!this.isClosing) {
      return false;
    }
    this.clearEditor();
    return true;
  };

  /** Changes the file being edited, telling the renderer so it can show its title. */
  private setCurrent = (file: NotebookFile) => {
    this.current = file;
    this.isClosing = false;
    this.rendererDelegate.send('notebook-file-changed', {
      id: file.id,
      name: file.name?.trim() || undefined,
    });
  };

  /** Closes the current notebook file, if any, and leaves the editor blank. */
  private clearEditor = () => {
    this.editorManager.clear();
  };

  private reset = () => {
    this.current = null;
    this.isClosing = false;
    this.rendererDelegate.send('notebook-file-changed', null);
  };

  /** @returns Text left in the editor from files that isn't saved anywhere. */
  private getUnsavedText = async (): Promise<string | null> => {
    if (this.current || !(await this.editorManager.isFileModified())) {
      return null;
    }
    const text = await this.editorManager.getText();
    return text.trim() ? text : null;
  };

  private startNew = async () => {
    await this.flushNotebookFile();
    await this.createNotebookFile();
  };

  /**
   * Adds a file the platform handed over (e.g., one dropped onto the app) to the
   * notebook and opens it, since the notebook only edits its own lyrics.
   */
  private openFromPlatform = async (file?: PlatformFile) => {
    if (!file) {
      // Picking files in the notebook is importing them.
      await this.onImport();
      return;
    }
    try {
      await this.flushNotebookFile();
      const handler = this.fileHandlers.find((it) => it.canHandle(file));
      if (!handler) {
        throw new Error(`No file handler can open ${this.getFileName(file)}`);
      }
      const id = await this.writer.import(
        this.getFileName(file),
        await handler.load(file),
        file.lastModified,
      );
      await this.openNotebookFile(id);
    } catch (e) {
      this.logger.error('Failed to add a file to the notebook', e);
      this.editorManager.showOpenError(e);
    }
  };

  private onSave = async (text: string) => {
    try {
      await this.saveNotebookFile(text, { isAutosave: true });
    } catch (e) {
      this.logger.error('Failed to autosave notebook file', e);
    }
  };
}
