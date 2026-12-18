import expect from 'expect';
import { FileManager } from '@lyricistant/common-platform/files/FileManager';
import { LibraryManager } from '@lyricistant/common-platform/files/LibraryManager';
import { LyricsLibrary } from '@lyricistant/common-platform/files/LyricsLibrary';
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
import { LibrarySearchResult } from '@lyricistant/common/files/LibrarySearchResult';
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

describe('Library Manager', () => {
  let rendererDelegate: MockRendererDelegate;
  let fileManager: MockProxy<FileManager>;
  let library: MockProxy<LyricsLibrary>;
  let preferences: MockProxy<Preferences>;
  let files: MockProxy<Files>;
  let textHandler: MockProxy<FileHandler>;
  let libraryManager: LibraryManager;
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
    library = mock();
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
    library.listEntries.mockResolvedValue(entries);
    fileManager.addRendererReadyListener.mockImplementation((listener) => {
      onLaunch = listener;
    });
    libraryManager = new LibraryManager(
      rendererDelegate,
      fileManager,
      library,
      preferences,
      files,
      [textHandler],
      () => uiConfig,
      mock(),
    );
    libraryManager.register();
  });

  it('holds the library until the app has launched', async () => {
    await rendererDelegate.invokeRendererListenerSetListener('library-listed');

    expect(rendererDelegate.send).not.toHaveBeenCalled();

    await onLaunch();

    expect(rendererDelegate.send).toHaveBeenCalledWith(
      'library-listed',
      entries,
    );
  });

  it('starts new lyrics on launch when the notebook is empty', async () => {
    library.listEntries.mockResolvedValue([]);

    await onLaunch();

    expect(fileManager.createLibraryFile).toHaveBeenCalled();
  });

  it('shows the notebook on launch when it has lyrics', async () => {
    await onLaunch();

    expect(fileManager.createLibraryFile).not.toHaveBeenCalled();
  });

  it('keeps a file the app was launched with', async () => {
    library.listEntries.mockResolvedValue([]);
    fileManager.hasCurrentFile.mockReturnValue(true);

    await onLaunch();

    expect(fileManager.createLibraryFile).not.toHaveBeenCalled();
  });

  it('never uses the notebook on platforms that cannot store lyrics', async () => {
    uiConfig.showNotebook = false;
    library.listEntries.mockResolvedValue([]);

    await onLaunch();
    await rendererDelegate.invoke('save-prefs', {
      ...fullPreferences,
      storageMode: StorageMode.Files,
    });
    await rendererDelegate.invoke('save-prefs', {
      ...fullPreferences,
      storageMode: StorageMode.Notebook,
    });

    expect(fileManager.createLibraryFile).not.toHaveBeenCalled();
    expect(fileManager.closeLibraryFile).not.toHaveBeenCalled();
  });

  it('opens on a blank file instead of the notebook in files mode', async () => {
    preferences.getPreferences.mockResolvedValue({
      storageMode: StorageMode.Files,
    });
    library.listEntries.mockResolvedValue([]);

    await onLaunch();

    expect(fileManager.createLibraryFile).not.toHaveBeenCalled();
  });

  it('keeps unsaved text as new lyrics when switched to the notebook', async () => {
    preferences.getPreferences.mockResolvedValue({
      storageMode: StorageMode.Files,
    });
    library.listEntries.mockResolvedValue([]);
    await onLaunch();
    fileManager.getUnsavedText.mockResolvedValue('Written in files mode');

    await rendererDelegate.invoke('save-prefs', {
      ...fullPreferences,
      storageMode: StorageMode.Notebook,
    });

    expect(fileManager.createLibraryFile).toHaveBeenCalledWith(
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

    expect(fileManager.createLibraryFile).toHaveBeenCalledWith(
      'Written in files mode',
    );
    expect(fileManager.closeLibraryFile).toHaveBeenCalledWith(
      'Written in files mode',
      { resetEditor: false },
    );
  });

  it('does not open new or existing lyrics over unsaved changes the user keeps', async () => {
    fileManager.confirmDiscardUnsaved.mockResolvedValue(false);

    await rendererDelegate.invoke('library-new-attempt');
    await rendererDelegate.invoke('library-open-attempt', 'a.lyrics');

    expect(fileManager.createLibraryFile).not.toHaveBeenCalled();
    expect(fileManager.openLibraryFile).not.toHaveBeenCalled();
  });

  it('does not bring the notebook over lyrics being written when it refreshes', async () => {
    await onLaunch();
    rendererDelegate.send.mockClear();
    fileManager.hasCurrentFile.mockReturnValue(true);

    await libraryManager.refreshLibrary();

    expect(rendererDelegate.send).not.toHaveBeenCalled();
    // Still listed again next time, since a sync changed the storage.
    expect(library.invalidate).toHaveBeenCalled();
  });

  it('lists the storage again when it refreshes', async () => {
    await onLaunch();

    await libraryManager.refreshLibrary();

    const [listed] = library.listEntries.mock.invocationCallOrder.slice(-1);
    expect(library.invalidate.mock.invocationCallOrder[0]).toBeLessThan(listed);
  });

  it('does not refresh before the app has launched', async () => {
    await libraryManager.refreshLibrary();

    expect(rendererDelegate.send).not.toHaveBeenCalled();
  });

  it('tells listeners when the user switches between the notebook and files', async () => {
    const listener = jest.fn();
    libraryManager.addStorageModeListener(listener);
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
    libraryManager.addStorageModeListener(listener);
    await onLaunch();

    await rendererDelegate.invoke('save-prefs', {
      ...fullPreferences,
      storageMode: StorageMode.Notebook,
    });

    expect(listener).not.toHaveBeenCalled();
  });

  it('says whether lyrics are kept in the notebook', async () => {
    expect(await libraryManager.isNotebook()).toBe(true);

    uiConfig.showNotebook = false;
    expect(await libraryManager.isNotebook()).toBe(false);
  });

  it('leaves the notebook when switched to files mode', async () => {
    await onLaunch();
    fileManager.getCurrentLibraryId.mockReturnValue(null);

    await rendererDelegate.invoke('save-prefs', {
      ...fullPreferences,
      storageMode: StorageMode.Files,
    });

    expect(fileManager.closeLibraryFile).toHaveBeenCalled();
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
      'library-listed',
      entries,
    );
  });

  it('sends the library when the renderer starts listening after launch', async () => {
    await onLaunch();
    rendererDelegate.send.mockClear();
    await rendererDelegate.invokeRendererListenerSetListener('library-listed');

    expect(rendererDelegate.send).toHaveBeenCalledWith(
      'library-listed',
      entries,
    );
  });

  it('closes the current file then lists when asked to list', async () => {
    await rendererDelegate.invoke('library-list-attempt', 'text');

    expect(fileManager.closeLibraryFile).toHaveBeenCalledWith('text', {
      resetEditor: false,
    });
    expect(rendererDelegate.send).toHaveBeenCalledWith(
      'library-listed',
      entries,
    );
  });

  it('resets the editor only once the renderer has shown the list', async () => {
    const shown = jest.fn();
    libraryManager.addLibraryShownListener(shown);
    fileManager.closeLibraryFile.mockResolvedValue(true);

    await rendererDelegate.invoke('library-list-attempt', 'text');

    expect(rendererDelegate.send).toHaveBeenCalledWith(
      'library-listed',
      entries,
    );
    expect(fileManager.resetClosedLibraryFile).not.toHaveBeenCalled();
    expect(shown).not.toHaveBeenCalled();

    fileManager.resetClosedLibraryFile.mockReturnValue(true);
    await rendererDelegate.invoke('library-shown');

    expect(fileManager.resetClosedLibraryFile).toHaveBeenCalled();
    expect(shown).toHaveBeenCalledTimes(1);
  });

  it('says the list was shown right away when no lyrics were open', async () => {
    const shown = jest.fn();
    libraryManager.addLibraryShownListener(shown);
    fileManager.closeLibraryFile.mockResolvedValue(false);

    await rendererDelegate.invoke('library-list-attempt');
    expect(shown).toHaveBeenCalledTimes(1);

    // The renderer still says so once it's done animating; that's not twice.
    await rendererDelegate.invoke('library-shown');
    expect(shown).toHaveBeenCalledTimes(1);
  });

  it('creates and opens library files', async () => {
    await rendererDelegate.invoke('library-new-attempt');
    await rendererDelegate.invoke('library-open-attempt', 'a.lyrics');

    expect(fileManager.createLibraryFile).toHaveBeenCalled();
    expect(fileManager.openLibraryFile).toHaveBeenCalledWith('a.lyrics');
  });

  it('renames and re-lists', async () => {
    await rendererDelegate.invoke('library-rename-attempt', 'a.lyrics', 'New');

    expect(library.rename).toHaveBeenCalledWith('a.lyrics', 'New');
    expect(rendererDelegate.send).toHaveBeenCalledWith(
      'library-listed',
      entries,
    );
  });

  it('deletes and re-lists', async () => {
    await rendererDelegate.invoke('library-delete-attempt', 'a.lyrics');

    expect(library.delete).toHaveBeenCalledWith('a.lyrics');
    expect(rendererDelegate.send).toHaveBeenCalledWith(
      'library-listed',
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
      library.deleteAll.mockResolvedValue(1);

      await rendererDelegate.invoke('library-delete-all-attempt');

      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'show-dialog',
        expect.objectContaining({
          tag: 'delete-all-lyrics',
          title: 'Delete all lyrics?',
          message: expect.stringContaining('The 1 lyric in your notebook'),
          checkbox: { label: understood, required: true },
        }),
      );
      expect(library.deleteAll).toHaveBeenCalled();
      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'library-delete-all-ended',
        1,
      );
    });

    it('deletes nothing when the user cancels', async () => {
      answer('Cancel');

      await rendererDelegate.invoke('library-delete-all-attempt');

      expect(library.deleteAll).not.toHaveBeenCalled();
      expect(fileManager.closeLibraryFile).not.toHaveBeenCalled();
      expect(rendererDelegate.send).not.toHaveBeenCalledWith(
        'library-delete-all-ended',
        expect.anything(),
      );
    });

    it('deletes nothing unless the user checked that they understand', async () => {
      answer('Delete all', false);

      await rendererDelegate.invoke('library-delete-all-attempt');

      expect(library.deleteAll).not.toHaveBeenCalled();
      expect(fileManager.closeLibraryFile).not.toHaveBeenCalled();
    });

    it('does not ask when the notebook is already empty', async () => {
      library.listEntries.mockResolvedValue([]);

      await rendererDelegate.invoke('library-delete-all-attempt');

      expect(rendererDelegate.send).not.toHaveBeenCalledWith(
        'show-dialog',
        expect.anything(),
      );
      expect(library.deleteAll).not.toHaveBeenCalled();
      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'library-delete-all-ended',
        0,
      );
    });

    it('suggests exporting first only when the platform can', async () => {
      uiConfig.showOpen = false;
      answer('Cancel');

      await rendererDelegate.invoke('library-delete-all-attempt');

      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'show-dialog',
        expect.objectContaining({
          message: expect.not.stringContaining('Export'),
        }),
      );
    });

    it('closes the lyrics being edited without saving, then starts new ones', async () => {
      answer('Delete all');
      fileManager.getCurrentLibraryId.mockReturnValue('a.lyrics');
      const order: string[] = [];
      fileManager.closeLibraryFile.mockImplementation(async (text) => {
        expect(text).toBeUndefined();
        order.push('close');
        return true;
      });
      library.deleteAll.mockImplementation(async () => {
        order.push('delete');
        return 1;
      });

      await rendererDelegate.invoke('library-delete-all-attempt');

      expect(order).toEqual(['close', 'delete']);
      expect(fileManager.createLibraryFile).toHaveBeenCalled();
    });

    it('says when deleting failed', async () => {
      answer('Delete all');
      library.deleteAll.mockRejectedValue(new Error('nope'));

      await rendererDelegate.invoke('library-delete-all-attempt');

      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'library-delete-all-ended',
        null,
      );
    });
  });

  it('autosaves on editor idle', async () => {
    await rendererDelegate.invoke('editor-idle', 'text');

    expect(fileManager.saveLibraryFile).toHaveBeenCalledWith('text');
  });

  it('renames the open file without showing the library', async () => {
    await rendererDelegate.invoke(
      'library-rename-current-attempt',
      'N',
      'text',
    );

    expect(fileManager.renameCurrentLibraryFile).toHaveBeenCalledWith(
      'N',
      'text',
    );
    expect(rendererDelegate.send).not.toHaveBeenCalledWith(
      'library-listed',
      expect.anything(),
    );
  });

  it('saves promptly when the renderer asks', async () => {
    await rendererDelegate.invoke('library-save-attempt', 'text');

    expect(fileManager.saveLibraryFile).toHaveBeenCalledWith('text');
  });

  describe('importing', () => {
    const file = (path: string) => ({
      metadata: { path },
      data: new ArrayBuffer(0),
    });

    beforeEach(() => {
      textHandler.load.mockResolvedValue({ lyrics: 'words' });
    });

    it('adds every picked file to the library and reports it', async () => {
      files.openFiles.mockResolvedValue({
        files: [file('a.txt'), file('b.txt')],
        unreadable: 0,
      });

      await rendererDelegate.invoke('library-import-attempt');

      expect(library.import).toHaveBeenCalledWith(
        'a.txt',
        { lyrics: 'words' },
        undefined,
      );
      expect(library.import).toHaveBeenCalledWith(
        'b.txt',
        { lyrics: 'words' },
        undefined,
      );
      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'library-listed',
        entries,
      );
      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'library-import-ended',
        2,
        0,
      );
    });

    it('keeps the modified time of each picked file', async () => {
      files.openFiles.mockResolvedValue({
        files: [{ ...file('a.txt'), lastModified: 1234 }],
        unreadable: 0,
      });

      await rendererDelegate.invoke('library-import-attempt');

      expect(library.import).toHaveBeenCalledWith(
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

      await rendererDelegate.invoke('library-import-attempt');

      expect(library.import).toHaveBeenCalledTimes(1);
      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'library-import-ended',
        1,
        2,
      );
    });

    it('counts files that could not be read, and imports the rest', async () => {
      files.openFiles.mockResolvedValue({
        files: [file('ok.txt')],
        unreadable: 2,
      });

      await rendererDelegate.invoke('library-import-attempt');

      expect(library.import).toHaveBeenCalledTimes(1);
      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'library-import-ended',
        1,
        2,
      );
    });

    it('reports it when every file was unreadable', async () => {
      files.openFiles.mockResolvedValue({ files: [], unreadable: 3 });

      await rendererDelegate.invoke('library-import-attempt');

      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'library-import-ended',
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

      await rendererDelegate.invoke('library-import-attempt');

      expect(library.import).toHaveBeenCalledWith(
        'My Song.txt',
        { lyrics: 'words' },
        undefined,
      );
      expect(library.import).toHaveBeenCalledWith(
        'Other.txt',
        { lyrics: 'words' },
        undefined,
      );
    });

    it('does nothing when the user cancels', async () => {
      files.openFiles.mockResolvedValue({ files: [], unreadable: 0 });

      await rendererDelegate.invoke('library-import-attempt');

      expect(library.import).not.toHaveBeenCalled();
      expect(rendererDelegate.send).not.toHaveBeenCalledWith(
        'library-import-ended',
        expect.anything(),
        expect.anything(),
      );
    });

    it('closes its progress dialog when done', async () => {
      files.openFiles.mockResolvedValue({
        files: [file('a.txt')],
        unreadable: 0,
      });

      await rendererDelegate.invoke('library-import-attempt');

      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'show-dialog',
        expect.objectContaining({ tag: 'import-lyrics' }),
      );
      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'close-dialog',
        'import-lyrics',
      );
    });

    it('keeps its progress dialog up until the library is listed', async () => {
      files.openFiles.mockResolvedValue({
        files: [file('a.txt')],
        unreadable: 0,
      });
      const order: string[] = [];
      library.listEntries.mockImplementation(async () => {
        order.push('list');
        return [];
      });
      rendererDelegate.send.mockImplementation((channel: string) => {
        order.push(channel);
      });

      await rendererDelegate.invoke('library-import-attempt');

      expect(order.indexOf('close-dialog')).toBeGreaterThan(
        order.indexOf('list'),
      );
    });

    it('ignores the request on platforms that cannot import', async () => {
      files.openFiles = undefined;

      await rendererDelegate.invoke('library-import-attempt');

      expect(library.import).not.toHaveBeenCalled();
    });
  });

  describe('searching', () => {
    it('sends back the results along with the query', async () => {
      const results: LibrarySearchResult[] = [
        {
          entry: entries[0],
          titleHighlights: [{ start: 0, end: 1 }],
          snippet: null,
        },
      ];
      library.search.mockResolvedValue(results);

      await rendererDelegate.invoke('library-search-attempt', 'a');

      expect(library.search).toHaveBeenCalledWith('a');
      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'library-searched',
        'a',
        results,
      );
    });

    it('sends back no results when searching fails', async () => {
      library.search.mockRejectedValue(new Error('unreadable'));

      await rendererDelegate.invoke('library-search-attempt', 'a');

      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'library-searched',
        'a',
        [],
      );
    });
  });

  describe('exporting', () => {
    const zip = new ArrayBuffer(4);

    beforeEach(() => {
      library.exportAll.mockResolvedValue({ data: zip, count: 3 });
    });

    it('saves the zip and reports how many lyrics are in it', async () => {
      files.saveFile.mockResolvedValue({ path: 'Notebook.zip' });

      await rendererDelegate.invoke('library-export-attempt');

      expect(files.saveFile).toHaveBeenCalledWith(
        zip,
        'Lyricistant Notebook.zip',
      );
      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'library-export-ended',
        3,
      );
      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'close-dialog',
        'export-lyrics',
      );
    });

    it('says nothing when the user cancels saving', async () => {
      files.saveFile.mockResolvedValue(null);

      await rendererDelegate.invoke('library-export-attempt');

      expect(rendererDelegate.send).not.toHaveBeenCalledWith(
        'library-export-ended',
        expect.anything(),
      );
      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'close-dialog',
        'export-lyrics',
      );
    });

    it('reports a failure to save', async () => {
      files.saveFile.mockRejectedValue(new Error('disk full'));

      await rendererDelegate.invoke('library-export-attempt');

      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'library-export-ended',
        null,
      );
    });

    it('has nothing to save from an empty library', async () => {
      library.exportAll.mockResolvedValue({ data: zip, count: 0 });

      await rendererDelegate.invoke('library-export-attempt');

      expect(files.saveFile).not.toHaveBeenCalled();
    });
  });
});
