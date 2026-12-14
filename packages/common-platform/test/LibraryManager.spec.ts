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
    new LibraryManager(
      rendererDelegate,
      fileManager,
      library,
      preferences,
      files,
      [textHandler],
      () => uiConfig,
      mock(),
    ).register();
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

    expect(fileManager.closeLibraryFile).toHaveBeenCalledWith('text');
    expect(rendererDelegate.send).toHaveBeenCalledWith(
      'library-listed',
      entries,
    );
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
      files.openFiles.mockResolvedValue([file('a.txt'), file('b.txt')]);

      await rendererDelegate.invoke('library-import-attempt');

      expect(library.import).toHaveBeenCalledWith('a.txt', { lyrics: 'words' });
      expect(library.import).toHaveBeenCalledWith('b.txt', { lyrics: 'words' });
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

    it('skips files it cannot handle or read, and keeps going', async () => {
      files.openFiles.mockResolvedValue([
        file('a.png'),
        file('bad.txt'),
        file('ok.txt'),
      ]);
      textHandler.load.mockRejectedValueOnce(new Error('corrupt'));

      await rendererDelegate.invoke('library-import-attempt');

      expect(library.import).toHaveBeenCalledTimes(1);
      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'library-import-ended',
        1,
        2,
      );
    });

    it('does nothing when the user cancels', async () => {
      files.openFiles.mockResolvedValue([]);

      await rendererDelegate.invoke('library-import-attempt');

      expect(library.import).not.toHaveBeenCalled();
      expect(rendererDelegate.send).not.toHaveBeenCalledWith(
        'library-import-ended',
        expect.anything(),
        expect.anything(),
      );
    });

    it('closes its progress dialog when done', async () => {
      files.openFiles.mockResolvedValue([file('a.txt')]);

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

    it('ignores the request on platforms that cannot import', async () => {
      files.openFiles = undefined;

      await rendererDelegate.invoke('library-import-attempt');

      expect(library.import).not.toHaveBeenCalled();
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
