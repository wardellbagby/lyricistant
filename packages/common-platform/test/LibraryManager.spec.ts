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
});
