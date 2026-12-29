import expect from 'expect';
import { FileManager } from '@lyricistant/common-platform/files/FileManager';
import { NotebookManager } from '@lyricistant/common-platform/files/NotebookManager';
import { LyricsNotebook } from '@lyricistant/common-platform/files/LyricsNotebook';
import {
  ColorScheme,
  DefaultFileType,
  DetailPaneVisibility,
  Font,
  PreferencesData,
  RhymeSource,
  StorageMode,
} from '@lyricistant/common/preferences/PreferencesData';
import { UiConfig } from '@lyricistant/common/ui/UiConfig';
import { NotebookSearchResult } from '@lyricistant/common/files/NotebookSearchResult';
import { Files } from '@lyricistant/common-platform/files/Files';
import { FileHandler } from '@lyricistant/common-platform/files/handlers/FileHandler';
import { Preferences } from '@lyricistant/common-platform/preferences/Preferences';
import { MockRendererDelegate } from '@testing/utilities/MockRendererDelegate';
import { mock, MockProxy } from 'jest-mock-extended';

const fullPreferences: PreferencesData = {
  colorScheme: ColorScheme.Dark,
  textSize: 16,
  font: Font.Roboto,
  rhymeSource: RhymeSource.Offline,
  defaultFileType: DefaultFileType.Always_Ask,
  detailPaneVisibility: DetailPaneVisibility.Always_Show,
  storageMode: StorageMode.Notebook,
};

describe('Notebook Manager', () => {
  let rendererDelegate: MockRendererDelegate;
  let fileManager: MockProxy<FileManager>;
  let notebook: MockProxy<LyricsNotebook>;
  let preferences: MockProxy<Preferences>;
  let files: MockProxy<Files>;
  let textHandler: MockProxy<FileHandler>;
  let notebookManager: NotebookManager;
  let onLaunch: () => Promise<void> | void;
  let uiConfig: UiConfig;
  const entries = [
    {
      id: 'a.lyrics',
      name: 'a',
      hasCustomName: false,
      lastModified: 1,
      firstLine: 'hi',
    },
  ];

  beforeEach(() => {
    jest.resetAllMocks();
    rendererDelegate = new MockRendererDelegate();
    fileManager = mock();
    fileManager.confirmDiscardUnsaved.mockResolvedValue(true);
    fileManager.getUnsavedText.mockResolvedValue(null);
    notebook = mock();
    preferences = mock();
    uiConfig = {
      showNotebook: true,
      showImport: true,
      showOpen: true,
      showDownload: false,
      showBrowserWarning: false,
      promptOnUrlChange: false,
    };
    files = mock();
    textHandler = mock();
    textHandler.canHandle.mockImplementation((file) =>
      file.metadata.path.endsWith('.txt'),
    );
    preferences.getPreferences.mockResolvedValue({});
    notebook.listEntries.mockResolvedValue(entries);
    fileManager.addRendererReadyListener.mockImplementation((listener) => {
      onLaunch = listener;
    });
    notebookManager = new NotebookManager(
      rendererDelegate,
      fileManager,
      notebook,
      preferences,
      files,
      [textHandler],
      () => uiConfig,
      mock(),
    );
    notebookManager.register();
  });

  it('holds the notebook until the app has launched', async () => {
    await rendererDelegate.invokeRendererListenerSetListener('notebook-listed');

    expect(rendererDelegate.send).not.toHaveBeenCalled();

    await onLaunch();

    expect(rendererDelegate.send).toHaveBeenCalledWith(
      'notebook-listed',
      entries,
    );
  });

  it('starts new lyrics on launch when the notebook is empty', async () => {
    notebook.listEntries.mockResolvedValue([]);

    await onLaunch();

    expect(fileManager.createNotebookFile).toHaveBeenCalled();
  });

  it('shows the notebook on launch when it has lyrics', async () => {
    await onLaunch();

    expect(fileManager.createNotebookFile).not.toHaveBeenCalled();
  });

  it('keeps a file the app was launched with', async () => {
    notebook.listEntries.mockResolvedValue([]);
    fileManager.hasCurrentFile.mockReturnValue(true);

    await onLaunch();

    expect(fileManager.createNotebookFile).not.toHaveBeenCalled();
  });

  it('never uses the notebook on platforms that cannot store lyrics', async () => {
    uiConfig.showNotebook = false;
    notebook.listEntries.mockResolvedValue([]);

    await onLaunch();
    await rendererDelegate.invoke('save-prefs', {
      ...fullPreferences,
      storageMode: StorageMode.Files,
    });
    await rendererDelegate.invoke('save-prefs', {
      ...fullPreferences,
      storageMode: StorageMode.Notebook,
    });

    expect(fileManager.createNotebookFile).not.toHaveBeenCalled();
    expect(fileManager.closeNotebookFile).not.toHaveBeenCalled();
  });

  it('opens on a blank file instead of the notebook in files mode', async () => {
    preferences.getPreferences.mockResolvedValue({
      storageMode: StorageMode.Files,
    });
    notebook.listEntries.mockResolvedValue([]);

    await onLaunch();

    expect(fileManager.createNotebookFile).not.toHaveBeenCalled();
  });

  it('keeps unsaved text as new lyrics when switched to the notebook', async () => {
    preferences.getPreferences.mockResolvedValue({
      storageMode: StorageMode.Files,
    });
    notebook.listEntries.mockResolvedValue([]);
    await onLaunch();
    fileManager.getUnsavedText.mockResolvedValue('Written in files mode');

    await rendererDelegate.invoke('save-prefs', {
      ...fullPreferences,
      storageMode: StorageMode.Notebook,
    });

    expect(fileManager.createNotebookFile).toHaveBeenCalledWith(
      'Written in files mode',
    );
  });

  it('shows the list too when unsaved text joins a notebook that has lyrics', async () => {
    preferences.getPreferences.mockResolvedValue({
      storageMode: StorageMode.Files,
    });
    await onLaunch();
    fileManager.getUnsavedText.mockResolvedValue('Written in files mode');

    await rendererDelegate.invoke('save-prefs', {
      ...fullPreferences,
      storageMode: StorageMode.Notebook,
    });

    expect(fileManager.createNotebookFile).toHaveBeenCalledWith(
      'Written in files mode',
    );
    expect(fileManager.closeNotebookFile).toHaveBeenCalledWith(
      'Written in files mode',
      { resetEditor: false },
    );
  });

  it('does not open new or existing lyrics over unsaved changes the user keeps', async () => {
    fileManager.confirmDiscardUnsaved.mockResolvedValue(false);

    await rendererDelegate.invoke('notebook-new-attempt');
    await rendererDelegate.invoke('notebook-open-attempt', 'a.lyrics');

    expect(fileManager.createNotebookFile).not.toHaveBeenCalled();
    expect(fileManager.openNotebookFile).not.toHaveBeenCalled();
  });

  it('does not bring the notebook over lyrics being written when it refreshes', async () => {
    await onLaunch();
    rendererDelegate.send.mockClear();
    fileManager.hasCurrentFile.mockReturnValue(true);

    await notebookManager.refreshNotebook();

    expect(rendererDelegate.send).not.toHaveBeenCalled();
    // Still listed again next time, since a sync changed the storage.
    expect(notebook.invalidate).toHaveBeenCalled();
  });

  it('lists the storage again when it refreshes', async () => {
    await onLaunch();

    await notebookManager.refreshNotebook();

    const [listed] = notebook.listEntries.mock.invocationCallOrder.slice(-1);
    expect(notebook.invalidate.mock.invocationCallOrder[0]).toBeLessThan(
      listed,
    );
  });

  it('does not refresh before the app has launched', async () => {
    await notebookManager.refreshNotebook();

    expect(rendererDelegate.send).not.toHaveBeenCalled();
  });

  it('tells listeners when the user switches between the notebook and files', async () => {
    const listener = jest.fn();
    notebookManager.addStorageModeListener(listener);
    await onLaunch();

    await rendererDelegate.invoke('save-prefs', {
      ...fullPreferences,
      storageMode: StorageMode.Files,
    });
    await rendererDelegate.invoke('save-prefs', {
      ...fullPreferences,
      storageMode: StorageMode.Notebook,
    });

    expect(listener).toHaveBeenNthCalledWith(1, false);
    expect(listener).toHaveBeenNthCalledWith(2, true);
  });

  it('does not tell listeners when the mode did not change', async () => {
    const listener = jest.fn();
    notebookManager.addStorageModeListener(listener);
    await onLaunch();

    await rendererDelegate.invoke('save-prefs', {
      ...fullPreferences,
      storageMode: StorageMode.Notebook,
    });

    expect(listener).not.toHaveBeenCalled();
  });

  it('says whether lyrics are kept in the notebook', async () => {
    expect(await notebookManager.isNotebook()).toBe(true);

    uiConfig.showNotebook = false;
    expect(await notebookManager.isNotebook()).toBe(false);
  });

  it('leaves the notebook when switched to files mode', async () => {
    await onLaunch();
    fileManager.getCurrentNotebookId.mockReturnValue(null);

    await rendererDelegate.invoke('save-prefs', {
      ...fullPreferences,
      storageMode: StorageMode.Files,
    });

    expect(fileManager.closeNotebookFile).toHaveBeenCalled();
  });

  it('shows the notebook when switched back from files mode', async () => {
    preferences.getPreferences.mockResolvedValue({
      storageMode: StorageMode.Files,
    });
    await onLaunch();

    await rendererDelegate.invoke('save-prefs', {
      ...fullPreferences,
      storageMode: StorageMode.Notebook,
    });

    expect(rendererDelegate.send).toHaveBeenLastCalledWith(
      'notebook-listed',
      entries,
    );
  });

  it('sends the notebook when the renderer starts listening after launch', async () => {
    await onLaunch();
    rendererDelegate.send.mockClear();
    await rendererDelegate.invokeRendererListenerSetListener('notebook-listed');

    expect(rendererDelegate.send).toHaveBeenCalledWith(
      'notebook-listed',
      entries,
    );
  });

  it('closes the current file then lists when asked to list', async () => {
    await rendererDelegate.invoke('notebook-list-attempt', 'text');

    expect(fileManager.closeNotebookFile).toHaveBeenCalledWith('text', {
      resetEditor: false,
    });
    expect(rendererDelegate.send).toHaveBeenCalledWith(
      'notebook-listed',
      entries,
    );
  });

  it('resets the editor only once the renderer has shown the list', async () => {
    const shown = jest.fn();
    notebookManager.addNotebookShownListener(shown);
    fileManager.closeNotebookFile.mockResolvedValue(true);

    await rendererDelegate.invoke('notebook-list-attempt', 'text');

    expect(rendererDelegate.send).toHaveBeenCalledWith(
      'notebook-listed',
      entries,
    );
    expect(fileManager.resetClosedNotebookFile).not.toHaveBeenCalled();
    expect(shown).not.toHaveBeenCalled();

    fileManager.resetClosedNotebookFile.mockReturnValue(true);
    await rendererDelegate.invoke('notebook-shown');

    expect(fileManager.resetClosedNotebookFile).toHaveBeenCalled();
    expect(shown).toHaveBeenCalledTimes(1);
  });

  it('says the list was shown right away when no lyrics were open', async () => {
    const shown = jest.fn();
    notebookManager.addNotebookShownListener(shown);
    fileManager.closeNotebookFile.mockResolvedValue(false);

    await rendererDelegate.invoke('notebook-list-attempt');
    expect(shown).toHaveBeenCalledTimes(1);

    // The renderer still says so once it's done animating; that's not twice.
    await rendererDelegate.invoke('notebook-shown');
    expect(shown).toHaveBeenCalledTimes(1);
  });

  it('creates and opens notebook files', async () => {
    await rendererDelegate.invoke('notebook-new-attempt');
    await rendererDelegate.invoke('notebook-open-attempt', 'a.lyrics');

    expect(fileManager.createNotebookFile).toHaveBeenCalled();
    expect(fileManager.openNotebookFile).toHaveBeenCalledWith('a.lyrics');
  });

  it('renames and re-lists', async () => {
    await rendererDelegate.invoke('notebook-rename-attempt', 'a.lyrics', 'New');

    expect(notebook.rename).toHaveBeenCalledWith('a.lyrics', 'New');
    expect(rendererDelegate.send).toHaveBeenCalledWith(
      'notebook-listed',
      entries,
    );
  });

  it('deletes and re-lists', async () => {
    await rendererDelegate.invoke('notebook-delete-attempt', 'a.lyrics');

    expect(notebook.delete).toHaveBeenCalledWith('a.lyrics');
    expect(rendererDelegate.send).toHaveBeenCalledWith(
      'notebook-listed',
      entries,
    );
  });

  describe('deleting everything', () => {
    const understood = "I understand my lyrics can't be recovered";
    const answer = (selectedButton: string, checked = true) =>
      rendererDelegate.invokeOnSet('dialog-interaction', 'delete-all-lyrics', {
        selectedButton,
        checkboxes: { [understood]: checked },
      });

    it('asks first, then deletes every lyric and says how many', async () => {
      answer('Delete all');
      notebook.deleteAll.mockResolvedValue(1);

      await rendererDelegate.invoke('notebook-delete-all-attempt');

      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'show-dialog',
        expect.objectContaining({
          tag: 'delete-all-lyrics',
          title: 'Delete all lyrics?',
          message: expect.stringContaining('The 1 lyric in your notebook'),
          checkbox: { label: understood, required: true },
        }),
      );
      expect(notebook.deleteAll).toHaveBeenCalled();
      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'notebook-delete-all-ended',
        1,
      );
    });

    it('deletes nothing when the user cancels', async () => {
      answer('Cancel');

      await rendererDelegate.invoke('notebook-delete-all-attempt');

      expect(notebook.deleteAll).not.toHaveBeenCalled();
      expect(fileManager.closeNotebookFile).not.toHaveBeenCalled();
      expect(rendererDelegate.send).not.toHaveBeenCalledWith(
        'notebook-delete-all-ended',
        expect.anything(),
      );
    });

    it('deletes nothing unless the user checked that they understand', async () => {
      answer('Delete all', false);

      await rendererDelegate.invoke('notebook-delete-all-attempt');

      expect(notebook.deleteAll).not.toHaveBeenCalled();
      expect(fileManager.closeNotebookFile).not.toHaveBeenCalled();
    });

    it('does not ask when the notebook is already empty', async () => {
      notebook.listEntries.mockResolvedValue([]);

      await rendererDelegate.invoke('notebook-delete-all-attempt');

      expect(rendererDelegate.send).not.toHaveBeenCalledWith(
        'show-dialog',
        expect.anything(),
      );
      expect(notebook.deleteAll).not.toHaveBeenCalled();
      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'notebook-delete-all-ended',
        0,
      );
    });

    it('suggests exporting first only when the platform can', async () => {
      uiConfig.showOpen = false;
      answer('Cancel');

      await rendererDelegate.invoke('notebook-delete-all-attempt');

      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'show-dialog',
        expect.objectContaining({
          message: expect.not.stringContaining('Export'),
        }),
      );
    });

    it('closes the lyrics being edited without saving, then starts new ones', async () => {
      answer('Delete all');
      fileManager.getCurrentNotebookId.mockReturnValue('a.lyrics');
      const order: string[] = [];
      fileManager.closeNotebookFile.mockImplementation(async (text) => {
        expect(text).toBeUndefined();
        order.push('close');
        return true;
      });
      notebook.deleteAll.mockImplementation(async () => {
        order.push('delete');
        return 1;
      });

      await rendererDelegate.invoke('notebook-delete-all-attempt');

      expect(order).toEqual(['close', 'delete']);
      expect(fileManager.createNotebookFile).toHaveBeenCalled();
    });

    it('says when deleting failed', async () => {
      answer('Delete all');
      notebook.deleteAll.mockRejectedValue(new Error('nope'));

      await rendererDelegate.invoke('notebook-delete-all-attempt');

      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'notebook-delete-all-ended',
        null,
      );
    });
  });

  it('autosaves on editor idle', async () => {
    await rendererDelegate.invoke('editor-idle', 'text');

    expect(fileManager.saveNotebookFile).toHaveBeenCalledWith('text', {
      isAutosave: true,
    });
  });

  it('renames the open file without showing the notebook', async () => {
    await rendererDelegate.invoke(
      'notebook-rename-current-attempt',
      'N',
      'text',
    );

    expect(fileManager.renameCurrentNotebookFile).toHaveBeenCalledWith(
      'N',
      'text',
    );
    expect(rendererDelegate.send).not.toHaveBeenCalledWith(
      'notebook-listed',
      expect.anything(),
    );
  });

  it('saves promptly when the renderer asks', async () => {
    await rendererDelegate.invoke('notebook-save-attempt', 'text');

    expect(fileManager.saveNotebookFile).toHaveBeenCalledWith('text', {
      isAutosave: true,
    });
  });

  describe('importing', () => {
    const file = (path: string) => ({
      metadata: { path },
      data: new ArrayBuffer(0),
    });

    beforeEach(() => {
      textHandler.load.mockResolvedValue({ lyrics: 'words' });
      notebook.extractAll.mockResolvedValue([]);
    });

    it('adds every picked file to the notebook and reports it', async () => {
      files.openFiles.mockResolvedValue({
        files: [file('a.txt'), file('b.txt')],
        unreadable: 0,
      });

      await rendererDelegate.invoke('notebook-import-attempt');

      expect(notebook.import).toHaveBeenCalledWith(
        'a.txt',
        { lyrics: 'words' },
        undefined,
      );
      expect(notebook.import).toHaveBeenCalledWith(
        'b.txt',
        { lyrics: 'words' },
        undefined,
      );
      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'notebook-listed',
        entries,
      );
      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'notebook-import-ended',
        2,
        0,
      );
    });

    it('keeps the modified time of each picked file', async () => {
      files.openFiles.mockResolvedValue({
        files: [{ ...file('a.txt'), lastModified: 1234 }],
        unreadable: 0,
      });

      await rendererDelegate.invoke('notebook-import-attempt');

      expect(notebook.import).toHaveBeenCalledWith(
        'a.txt',
        { lyrics: 'words' },
        1234,
      );
    });

    it('skips files it cannot handle or read, and keeps going', async () => {
      files.openFiles.mockResolvedValue({
        files: [file('a.png'), file('bad.txt'), file('ok.txt')],
        unreadable: 0,
      });
      textHandler.load.mockRejectedValueOnce(new Error('corrupt'));

      await rendererDelegate.invoke('notebook-import-attempt');

      expect(notebook.import).toHaveBeenCalledTimes(1);
      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'notebook-import-ended',
        1,
        2,
      );
    });

    it('imports everything in an exported zip alongside other files', async () => {
      files.openFiles.mockResolvedValue({
        files: [file('Lyricistant Notebook.zip'), file('ok.txt')],
        unreadable: 0,
      });
      notebook.extractAll.mockResolvedValueOnce([
        file('a.txt'),
        file('b.txt'),
        file('c.png'),
      ]);

      await rendererDelegate.invoke('notebook-import-attempt');

      expect(notebook.import.mock.calls.map(([name]) => name)).toEqual([
        'a.txt',
        'b.txt',
        'ok.txt',
      ]);
      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'notebook-import-ended',
        3,
        1,
      );
    });

    it('counts a zip that cannot be unpacked as one failure', async () => {
      files.openFiles.mockResolvedValue({
        files: [file('broken.zip')],
        unreadable: 0,
      });
      notebook.extractAll.mockRejectedValue(new Error('corrupt'));

      await rendererDelegate.invoke('notebook-import-attempt');

      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'notebook-import-ended',
        0,
        1,
      );
    });

    it('counts files that could not be read, and imports the rest', async () => {
      files.openFiles.mockResolvedValue({
        files: [file('ok.txt')],
        unreadable: 2,
      });

      await rendererDelegate.invoke('notebook-import-attempt');

      expect(notebook.import).toHaveBeenCalledTimes(1);
      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'notebook-import-ended',
        1,
        2,
      );
    });

    it('reports it when every file was unreadable', async () => {
      files.openFiles.mockResolvedValue({ files: [], unreadable: 3 });

      await rendererDelegate.invoke('notebook-import-attempt');

      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'notebook-import-ended',
        0,
        3,
      );
    });

    it('names lyrics after the file, not the folders it was in', async () => {
      files.openFiles.mockResolvedValue({
        files: [
          file('/Users/me/Desktop/My Song.txt'),
          file('C:\\Songs\\Other.txt'),
        ],
        unreadable: 0,
      });

      await rendererDelegate.invoke('notebook-import-attempt');

      expect(notebook.import).toHaveBeenCalledWith(
        'My Song.txt',
        { lyrics: 'words' },
        undefined,
      );
      expect(notebook.import).toHaveBeenCalledWith(
        'Other.txt',
        { lyrics: 'words' },
        undefined,
      );
    });

    it('does nothing when the user cancels', async () => {
      files.openFiles.mockResolvedValue({ files: [], unreadable: 0 });

      await rendererDelegate.invoke('notebook-import-attempt');

      expect(notebook.import).not.toHaveBeenCalled();
      expect(rendererDelegate.send).not.toHaveBeenCalledWith(
        'notebook-import-ended',
        expect.anything(),
        expect.anything(),
      );
    });

    it('closes its progress dialog when done', async () => {
      files.openFiles.mockResolvedValue({
        files: [file('a.txt')],
        unreadable: 0,
      });

      await rendererDelegate.invoke('notebook-import-attempt');

      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'show-dialog',
        expect.objectContaining({ tag: 'import-lyrics' }),
      );
      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'close-dialog',
        'import-lyrics',
      );
    });

    it('keeps its progress dialog up until the notebook is listed', async () => {
      files.openFiles.mockResolvedValue({
        files: [file('a.txt')],
        unreadable: 0,
      });
      const order: string[] = [];
      notebook.listEntries.mockImplementation(async () => {
        order.push('list');
        return [];
      });
      rendererDelegate.send.mockImplementation((channel: string) => {
        order.push(channel);
      });

      await rendererDelegate.invoke('notebook-import-attempt');

      expect(order.indexOf('close-dialog')).toBeGreaterThan(
        order.indexOf('list'),
      );
    });

    it('ignores the request on platforms that cannot import', async () => {
      files.openFiles = undefined;

      await rendererDelegate.invoke('notebook-import-attempt');

      expect(notebook.import).not.toHaveBeenCalled();
    });
  });

  describe('searching', () => {
    it('sends back the results along with the query', async () => {
      const results: NotebookSearchResult[] = [
        {
          entry: entries[0],
          titleHighlights: [{ start: 0, end: 1 }],
          snippet: null,
        },
      ];
      notebook.search.mockResolvedValue(results);

      await rendererDelegate.invoke('notebook-search-attempt', 'a');

      expect(notebook.search).toHaveBeenCalledWith('a');
      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'notebook-searched',
        'a',
        results,
      );
    });

    it('sends back no results when searching fails', async () => {
      notebook.search.mockRejectedValue(new Error('unreadable'));

      await rendererDelegate.invoke('notebook-search-attempt', 'a');

      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'notebook-searched',
        'a',
        [],
      );
    });
  });

  describe('exporting', () => {
    const zip = new ArrayBuffer(4);

    beforeEach(() => {
      notebook.archiveAll.mockResolvedValue({ data: zip, count: 3 });
    });

    it('saves the zip and reports how many lyrics are in it', async () => {
      files.saveFile.mockResolvedValue({ path: 'Notebook.zip' });

      await rendererDelegate.invoke('notebook-export-attempt');

      expect(files.saveFile).toHaveBeenCalledWith(
        zip,
        'Lyricistant Notebook.zip',
      );
      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'notebook-export-ended',
        3,
      );
      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'close-dialog',
        'export-lyrics',
      );
    });

    it('says nothing when the user cancels saving', async () => {
      files.saveFile.mockResolvedValue(null);

      await rendererDelegate.invoke('notebook-export-attempt');

      expect(rendererDelegate.send).not.toHaveBeenCalledWith(
        'notebook-export-ended',
        expect.anything(),
      );
      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'close-dialog',
        'export-lyrics',
      );
    });

    it('reports a failure to save', async () => {
      files.saveFile.mockRejectedValue(new Error('disk full'));

      await rendererDelegate.invoke('notebook-export-attempt');

      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'notebook-export-ended',
        null,
      );
    });

    it('has nothing to save from an empty notebook', async () => {
      notebook.archiveAll.mockResolvedValue({ data: zip, count: 0 });

      await rendererDelegate.invoke('notebook-export-attempt');

      expect(files.saveFile).not.toHaveBeenCalled();
    });
  });
});
