import { RendererDelegate } from '@lyricistant/common/Delegates';
import {
  PreferencesData,
  StorageMode,
} from '@lyricistant/common/preferences/PreferencesData';
import { PlatformFile } from '@lyricistant/common/files/PlatformFile';
import { Logger } from '@lyricistant/common/Logger';
import { FileManager } from '@lyricistant/common-platform/files/FileManager';
import {
  Files,
  LYRICS_EXTENSION,
} from '@lyricistant/common-platform/files/Files';
import { FileHandlers } from '@lyricistant/common-platform/files/handlers/FileHandler';
import { LyricsNotebook } from '@lyricistant/common-platform/files/LyricsNotebook';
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
 * Connects the renderer's notebook list to the {@link LyricsNotebook}, and
 * autosaves the notebook file that's currently being edited.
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
    private fileManager: FileManager,
    private lyricsNotebook: LyricsNotebook,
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
      'notebook-listed',
      () => (this.hasLaunched ? this.sendNotebook() : undefined),
    );
    this.fileManager.addRendererReadyListener(this.onLaunch);
    this.fileManager.setNotebookModeProvider(this.isNotebook);
    this.rendererDelegate.on('save-prefs', this.onPreferencesSaved);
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
        (await this.lyricsNotebook.listEntries()).length === 0
      ) {
        await this.fileManager.createNotebookFile();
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
        await this.fileManager.closeNotebookFile(
          this.fileManager.getCurrentNotebookId()
            ? await getEditorText(this.rendererDelegate)
            : undefined,
        );
      } else {
        const unsaved = await this.fileManager.getUnsavedText();
        const wasEmpty = (await this.lyricsNotebook.listEntries()).length === 0;
        if (unsaved !== null) {
          // Whatever's being written isn't saved anywhere yet, so it'd be lost
          // when the editor changes over. Keep it as new lyrics in the notebook.
          await this.fileManager.createNotebookFile(unsaved);
          if (!wasEmpty) {
            await this.showNotebook(unsaved);
          }
        } else if (wasEmpty) {
          await this.fileManager.createNotebookFile();
        } else {
          await this.showNotebook();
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
    if (!this.hasLaunched || this.fileManager.hasCurrentFile()) {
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
      isClosing = await this.fileManager.closeNotebookFile(editorText, {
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
    if (this.fileManager.resetClosedNotebookFile()) {
      this.notifyNotebookShown();
    }
  };

  private notifyNotebookShown = () => {
    this.shownListeners.forEach((listener) => listener());
  };

  private onNew = async () => {
    if (!(await this.fileManager.confirmDiscardUnsaved())) {
      return;
    }
    try {
      await this.fileManager.createNotebookFile();
    } catch (e) {
      this.logger.error('Failed to create notebook file', e);
      this.rendererDelegate.send('file-opened', e, undefined, true);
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
      await this.lyricsNotebook.import(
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

  private onOpen = async (id: string) => {
    if (!(await this.fileManager.confirmDiscardUnsaved())) {
      return;
    }
    await this.fileManager.openNotebookFile(id);
  };

  private onRename = async (id: string, name: string) => {
    try {
      await this.lyricsNotebook.rename(id, name);
    } catch (e) {
      this.logger.error('Failed to rename notebook file', e);
    }
    await this.sendNotebook();
  };

  private onRenameCurrent = async (name: string, text: string) => {
    try {
      await this.fileManager.renameCurrentNotebookFile(name, text);
    } catch (e) {
      this.logger.error('Failed to rename the current notebook file', e);
    }
  };

  private onDelete = async (id: string) => {
    try {
      await this.lyricsNotebook.delete(id);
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
    const wasEditing = this.fileManager.getCurrentNotebookId() != null;
    let deleted: number | null = null;
    try {
      await this.fileManager.closeNotebookFile();
      deleted = await this.lyricsNotebook.deleteAll();
      if (wasEditing && (await this.isNotebook())) {
        // Like launching with an empty notebook: start on new lyrics.
        await this.fileManager.createNotebookFile();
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

  private onSave = async (text: string) => {
    try {
      await this.fileManager.saveNotebookFile(text, { isAutosave: true });
    } catch (e) {
      this.logger.error('Failed to autosave notebook file', e);
    }
  };
}
