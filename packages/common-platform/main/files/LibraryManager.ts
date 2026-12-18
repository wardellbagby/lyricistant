import { RendererDelegate } from '@lyricistant/common/Delegates';
import {
  PreferencesData,
  StorageMode,
} from '@lyricistant/common/preferences/PreferencesData';
import { Logger } from '@lyricistant/common/Logger';
import { FileManager } from '@lyricistant/common-platform/files/FileManager';
import { Files } from '@lyricistant/common-platform/files/Files';
import { FileHandlers } from '@lyricistant/common-platform/files/handlers/FileHandler';
import { LyricsLibrary } from '@lyricistant/common-platform/files/LyricsLibrary';
import {
  getEditorText,
  Manager,
  showRendererDialog,
} from '@lyricistant/common-platform/Manager';
import {
  getPreferencesDataOrDefault,
  Preferences,
} from '@lyricistant/common-platform/preferences/Preferences';
import { UiConfigProvider } from '@lyricistant/common-platform/ui/UiConfigProviders';

/**
 * Connects the renderer's library list to the {@link LyricsLibrary}, and
 * autosaves the library file that's currently being edited.
 */
export class LibraryManager implements Manager {
  private static readonly IMPORT_DIALOG_TAG = 'import-lyrics';
  private static readonly EXPORT_DIALOG_TAG = 'export-lyrics';
  private static readonly EXPORT_FILE_NAME = 'Lyricistant Notebook.zip';
  private static readonly DELETE_ALL_DIALOG_TAG = 'delete-all-lyrics';
  private static readonly DELETE_ALL_BUTTON = 'Delete all';
  private static readonly DELETE_ALL_CHECKBOX =
    "I understand my lyrics can't be recovered";

  public constructor(
    private rendererDelegate: RendererDelegate,
    private fileManager: FileManager,
    private lyricsLibrary: LyricsLibrary,
    private preferences: Preferences,
    private files: Files,
    private fileHandlers: FileHandlers,
    private provideUiConfig: UiConfigProvider,
    private logger: Logger,
  ) {}

  /**
   * Whether the app has finished launching, i.e., decided between showing the
   * notebook and going straight into new lyrics. Until then, the renderer isn't
   * sent the list so that it doesn't flash the notebook before the editor.
   */
  private hasLaunched = false;
  private storageMode: StorageMode = undefined;

  public register(): void {
    this.rendererDelegate.addRendererListenerSetListener(
      'library-listed',
      () => (this.hasLaunched ? this.sendLibrary() : undefined),
    );
    this.fileManager.addRendererReadyListener(this.onLaunch);
    this.fileManager.setNotebookModeProvider(this.isNotebook);
    this.rendererDelegate.on('save-prefs', this.onPreferencesSaved);
    this.rendererDelegate.on('library-list-attempt', this.showLibrary);
    this.rendererDelegate.on('library-shown', this.onLibraryShown);
    this.rendererDelegate.on('library-new-attempt', this.onNew);
    this.rendererDelegate.on('library-import-attempt', this.onImport);
    this.rendererDelegate.on('library-export-attempt', this.onExport);
    this.rendererDelegate.on('library-open-attempt', this.onOpen);
    this.rendererDelegate.on('library-rename-attempt', this.onRename);
    this.rendererDelegate.on('library-delete-attempt', this.onDelete);
    this.rendererDelegate.on('library-delete-all-attempt', this.onDeleteAll);
    this.rendererDelegate.on('library-search-attempt', this.onSearch);
    this.rendererDelegate.on(
      'library-rename-current-attempt',
      this.onRenameCurrent,
    );
    this.rendererDelegate.on('library-save-attempt', this.onSave);
    this.rendererDelegate.on('editor-idle', this.onSave);
  }

  /** @returns Whether lyrics are being kept in the notebook right now. */
  public isNotebook = async (): Promise<boolean> => {
    if (this.storageMode === undefined) {
      this.storageMode = (
        await getPreferencesDataOrDefault(this.preferences)
      ).storageMode;
    }
    // Platforms that can't store lyrics durably never use the notebook.
    return (
      this.provideUiConfig().showNotebook &&
      this.storageMode === StorageMode.Notebook
    );
  };

  /**
   * Decides what the user sees on launch. In the notebook, that's the list of
   * lyrics, or, when there are none yet, brand new lyrics to start writing in.
   */
  private onLaunch = async () => {
    // A file the app was launched with is already in the editor.
    let isInEditor = this.fileManager.hasCurrentFile();
    try {
      if (
        !isInEditor &&
        (await this.isNotebook()) &&
        (await this.lyricsLibrary.listEntries()).length === 0
      ) {
        await this.fileManager.createLibraryFile();
        isInEditor = true;
      }
    } catch (e) {
      this.logger.error('Failed to start new lyrics on launch', e);
    }
    this.hasLaunched = true;
    if (!isInEditor) {
      // Sending the library would bring the notebook over the new lyrics.
      await this.sendLibrary();
    }
  };

  /** Switches between the notebook and plain files when the user changes it. */
  private onPreferencesSaved = async (data: PreferencesData) => {
    if (
      !data ||
      data.storageMode === undefined ||
      !this.provideUiConfig().showNotebook
    ) {
      return;
    }
    const previous = this.storageMode;
    this.storageMode = data.storageMode;
    if (previous === undefined || previous === data.storageMode) {
      return;
    }
    this.storageModeListeners.forEach((listener) =>
      listener(data.storageMode === StorageMode.Notebook),
    );

    try {
      if (data.storageMode === StorageMode.Files) {
        // Leave the notebook: save what's being written, and start fresh.
        await this.fileManager.closeLibraryFile(
          this.fileManager.getCurrentLibraryId()
            ? await getEditorText(this.rendererDelegate)
            : undefined,
        );
      } else {
        const unsaved = await this.fileManager.getUnsavedText();
        const wasEmpty = (await this.lyricsLibrary.listEntries()).length === 0;
        if (unsaved !== null) {
          // Whatever's being written isn't saved anywhere yet, so it'd be lost
          // when the editor changes over. Keep it as new lyrics in the notebook.
          await this.fileManager.createLibraryFile(unsaved);
          if (!wasEmpty) {
            await this.showLibrary(unsaved);
          }
        } else if (wasEmpty) {
          await this.fileManager.createLibraryFile();
        } else {
          await this.showLibrary();
        }
      }
    } catch (e) {
      this.logger.error('Failed to switch storage modes', e);
    }
  };

  private storageModeListeners: ((isNotebook: boolean) => void)[] = [];

  /** Calls the listener when the user switches between the notebook and files. */
  public addStorageModeListener = (listener: (isNotebook: boolean) => void) => {
    this.storageModeListeners.push(listener);
  };

  private shownListeners: (() => void)[] = [];

  /** Calls the listener each time the library has been shown to the user. */
  public addLibraryShownListener = (listener: () => void) => {
    this.shownListeners.push(listener);
  };

  /**
   * Sends the current list of lyrics to the renderer, for when it changed
   * without the user doing anything (e.g., a sync). The renderer shows the
   * notebook whenever it gets the list, so this doesn't send it while the app
   * is still launching or anything is open in the editor: it'd come over the
   * lyrics being written. The list is sent next time the notebook is shown.
   *
   * The library only lists its storage again when told to, since it otherwise
   * knows about every change made through it. Anything that changes the
   * storage some other way has to call this.
   */
  public refreshLibrary = async () => {
    this.lyricsLibrary.invalidate();
    if (!this.hasLaunched || this.fileManager.hasCurrentFile()) {
      return;
    }
    await this.sendLibrary();
  };

  private sendLibrary = async () => {
    try {
      this.rendererDelegate.send(
        'library-listed',
        await this.lyricsLibrary.listEntries(),
      );
    } catch (e) {
      this.logger.error('Failed to list the library', e);
      this.rendererDelegate.send('library-listed', []);
    }
  };

  /**
   * Saves and closes the current library file (if any), then tells the renderer
   * to show the library.
   *
   * @param editorText The current editor text, if known.
   */
  public showLibrary = async (editorText?: string) => {
    let isClosing = false;
    try {
      // The editor is reset once it's out of sight, rather than while it's
      // still animating away.
      isClosing = await this.fileManager.closeLibraryFile(editorText, {
        resetEditor: false,
      });
    } catch (e) {
      this.logger.error('Failed to close the current library file', e);
    }
    await this.sendLibrary();
    if (!isClosing) {
      this.notifyLibraryShown();
    }
  };

  private onLibraryShown = () => {
    if (this.fileManager.resetClosedLibraryFile()) {
      this.notifyLibraryShown();
    }
  };

  private notifyLibraryShown = () => {
    this.shownListeners.forEach((listener) => listener());
  };

  private onNew = async () => {
    if (!(await this.fileManager.confirmDiscardUnsaved())) {
      return;
    }
    try {
      await this.fileManager.createLibraryFile();
    } catch (e) {
      this.logger.error('Failed to create library file', e);
      this.rendererDelegate.send('file-opened', e, undefined, true);
    }
  };

  /** Lets the user pick files, and adds each of them to the library. */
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
        tag: LibraryManager.IMPORT_DIALOG_TAG,
        type: 'fullscreen',
        message: 'Importing lyrics',
        progress: 'indeterminate',
      });
      isDialogShowing = true;

      // One at a time, so that files with the same name get different ids.
      for (const file of files) {
        try {
          const handler = this.fileHandlers.find((it) => it.canHandle(file));
          if (!handler) {
            failed++;
            continue;
          }
          const data = await handler.load(file);
          await this.lyricsLibrary.import(
            // Not every platform names its files, and a path would name the
            // lyrics after the folders they were in.
            file.metadata.name ??
              file.metadata.path?.split(/[\\/]/).pop() ??
              '',
            data,
            file.lastModified,
          );
          imported++;
        } catch (e) {
          this.logger.error('Failed to import lyrics', file.metadata, e);
          failed++;
        }
      }

      // Listing is the slow part of a big import, since every new lyric has to
      // be read and indexed, so keep the dialog up until it's done.
      await this.sendLibrary();
    } catch (e) {
      this.logger.error('Failed to import lyrics', e);
      failed++;
    } finally {
      if (isDialogShowing) {
        this.rendererDelegate.send(
          'close-dialog',
          LibraryManager.IMPORT_DIALOG_TAG,
        );
      }
    }

    this.rendererDelegate.send('library-import-ended', imported, failed);
  };

  /** Bundles the whole library into a zip, and lets the user save it. */
  private onExport = async () => {
    let exported: number | null = null;
    let isCancelled = false;
    this.rendererDelegate.send('show-dialog', {
      tag: LibraryManager.EXPORT_DIALOG_TAG,
      type: 'fullscreen',
      message: 'Exporting lyrics',
      progress: 'indeterminate',
    });
    try {
      const { data, count } = await this.lyricsLibrary.exportAll();
      if (count > 0) {
        const saved = await this.files.saveFile(
          data,
          LibraryManager.EXPORT_FILE_NAME,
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
      this.logger.error('Failed to export the library', e);
    } finally {
      this.rendererDelegate.send(
        'close-dialog',
        LibraryManager.EXPORT_DIALOG_TAG,
      );
    }

    if (!isCancelled) {
      this.rendererDelegate.send('library-export-ended', exported);
    }
  };

  private onOpen = async (id: string) => {
    if (!(await this.fileManager.confirmDiscardUnsaved())) {
      return;
    }
    await this.fileManager.openLibraryFile(id);
  };

  private onRename = async (id: string, name: string) => {
    try {
      await this.lyricsLibrary.rename(id, name);
    } catch (e) {
      this.logger.error('Failed to rename library file', e);
    }
    await this.sendLibrary();
  };

  private onRenameCurrent = async (name: string, text: string) => {
    try {
      await this.fileManager.renameCurrentLibraryFile(name, text);
    } catch (e) {
      this.logger.error('Failed to rename the current library file', e);
    }
  };

  private onDelete = async (id: string) => {
    try {
      await this.lyricsLibrary.delete(id);
    } catch (e) {
      this.logger.error('Failed to delete library file', e);
    }
    await this.sendLibrary();
  };

  /** Asks the user to confirm, then deletes every lyric in the library. */
  private onDeleteAll = async () => {
    let count: number;
    try {
      count = (await this.lyricsLibrary.listEntries()).length;
    } catch (e) {
      this.logger.error('Failed to list the library', e);
      this.rendererDelegate.send('library-delete-all-ended', null);
      return;
    }
    if (count === 0) {
      this.rendererDelegate.send('library-delete-all-ended', 0);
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
        tag: LibraryManager.DELETE_ALL_DIALOG_TAG,
        type: 'alert',
        title: 'Delete all lyrics?',
        message: `${lyrics} in your notebook will be permanently deleted. This can't be undone.${exportHint}`,
        buttons: ['Cancel', LibraryManager.DELETE_ALL_BUTTON],
        checkbox: { label: LibraryManager.DELETE_ALL_CHECKBOX, required: true },
      },
    );
    if (
      selectedButton !== LibraryManager.DELETE_ALL_BUTTON ||
      !checkboxes?.[LibraryManager.DELETE_ALL_CHECKBOX]
    ) {
      return;
    }

    // Close the lyrics being edited first, without saving them, so that an
    // autosave doesn't bring them back.
    const wasEditing = this.fileManager.getCurrentLibraryId() != null;
    let deleted: number | null = null;
    try {
      await this.fileManager.closeLibraryFile();
      deleted = await this.lyricsLibrary.deleteAll();
      if (wasEditing && (await this.isNotebook())) {
        // Like launching with an empty notebook: start on new lyrics.
        await this.fileManager.createLibraryFile();
      }
    } catch (e) {
      this.logger.error('Failed to delete every library file', e);
    }
    await this.refreshLibrary();
    this.rendererDelegate.send('library-delete-all-ended', deleted);
  };

  private onSearch = async (query: string) => {
    try {
      this.rendererDelegate.send(
        'library-searched',
        query,
        await this.lyricsLibrary.search(query),
      );
    } catch (e) {
      this.logger.error('Failed to search the library', e);
      this.rendererDelegate.send('library-searched', query, []);
    }
  };

  private onSave = async (text: string) => {
    try {
      await this.fileManager.saveLibraryFile(text);
    } catch (e) {
      this.logger.error('Failed to autosave library file', e);
    }
  };
}
