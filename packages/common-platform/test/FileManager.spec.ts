import expect from 'expect';
import { TextDecoder, TextEncoder } from 'util';
import {
  ColorScheme,
  DefaultFileType,
  DetailPaneVisibility,
  StorageMode,
  Font,
  PreferencesData,
  RhymeSource,
} from '@lyricistant/common/preferences/PreferencesData';
import { Buffers } from '@lyricistant/common-platform/files/Buffers';
import { FileDataExtension } from '@lyricistant/common-platform/files/extensions/FileDataExtension';
import { FileManager } from '@lyricistant/common-platform/files/FileManager';
import { Files } from '@lyricistant/common-platform/files/Files';
import { FileHandler } from '@lyricistant/common-platform/files/handlers/FileHandler';
import { LyricistantFileHandler } from '@lyricistant/common-platform/files/handlers/LyricistantFileHandler';
import { LyricsNotebook } from '@lyricistant/common-platform/files/LyricsNotebook';
import { RecentFiles } from '@lyricistant/common-platform/files/RecentFiles';
import { Preferences } from '@lyricistant/common-platform/preferences/Preferences';
import { MockRendererDelegate } from '@testing/utilities/MockRendererDelegate';
import { mock, MockProxy } from 'jest-mock-extended';

const encode = (text: string): ArrayBuffer =>
  new TextEncoder().encode(text).slice().buffer;
const decode = (buffer: ArrayBuffer): string =>
  new TextDecoder().decode(buffer);

type Writable<T> = {
  -readonly [P in keyof T]: T[P];
};
describe('File Manager', () => {
  let manager: FileManager;
  let files: MockProxy<Files>;
  let recentFiles: MockProxy<RecentFiles>;
  let lyricsFileHandler: MockProxy<FileHandler>;
  let textFileHandler: MockProxy<FileHandler>;
  let preferences: MockProxy<Preferences>;
  let lyricsNotebook: MockProxy<LyricsNotebook>;
  let buffers: MockProxy<Buffers>;
  let mockExtension: MockProxy<Writable<FileDataExtension>>;
  let rendererDelegate: MockRendererDelegate;
  const defaultPreferences: PreferencesData = {
    defaultFileType: DefaultFileType.Lyricistant_Lyrics,
    font: Font.Roboto_Mono,
    colorScheme: ColorScheme.Dark,
    textSize: 16,
    rhymeSource: RhymeSource.Offline,
    detailPaneVisibility: DetailPaneVisibility.Always_Show,
    storageMode: StorageMode.Notebook,
  };

  beforeEach(() => {
    jest.resetAllMocks();

    rendererDelegate = new MockRendererDelegate();

    files = mock();
    files.openFile.mockImplementation(() =>
      Promise.resolve({
        metadata: {
          path: '/path/test',
          name: 'test',
        },
        data: encode(''),
        type: 'text/plain',
      }),
    );
    files.saveFile.mockImplementation(() =>
      Promise.resolve({ path: '/path/test2' }),
    );
    files.supportsChoosingFileName.mockImplementation(() =>
      Promise.resolve(true),
    );

    recentFiles = mock();
    recentFiles.getRecentFiles.mockReturnValue(['1', '2', '3']);

    lyricsFileHandler = mock<FileHandler>();
    lyricsFileHandler.canHandle.mockReturnValue(true);

    textFileHandler = mock<LyricistantFileHandler>();
    textFileHandler.canHandle.mockReturnValue(true);

    preferences = mock();
    preferences.getPreferences.mockResolvedValue({
      ...defaultPreferences,
      defaultFileType: DefaultFileType.Lyricistant_Lyrics,
    });

    lyricsNotebook = mock();
    buffers = mock();
    buffers.stringToBuffer.mockImplementation(encode);
    buffers.bufferToString.mockImplementation(decode);

    lyricsFileHandler.extension = 'lyrics';
    lyricsFileHandler.load.mockImplementation(async (file) => ({
      lyrics: decode(file.data),
    }));
    lyricsFileHandler.create.mockImplementation(async (file) =>
      encode(file.lyrics),
    );

    textFileHandler.extension = 'txt';
    textFileHandler.create.mockImplementation(async (file) =>
      encode(file.lyrics),
    );

    mockExtension = mock<FileDataExtension>();
    mockExtension.key = 'hello';
    mockExtension.serialize.mockResolvedValue({ version: 1, data: 'world' });

    manager = new FileManager(
      rendererDelegate,
      files,
      buffers,
      recentFiles,
      [lyricsFileHandler, textFileHandler],
      [mockExtension],
      preferences,
      mock(),
      lyricsNotebook,
    );
  });

  afterEach(() => {
    rendererDelegate.clear();
  });

  it("doesn't save duplicates to recent files", async () => {
    recentFiles.getRecentFiles.mockReturnValue(['1', '2', '3', '/path/test']);
    manager.register();

    await manager.onOpenFile();
    await rendererDelegate.invoke('is-file-modified', false);

    expect(recentFiles.setRecentFiles).toHaveBeenCalledWith([
      '/path/test',
      '1',
      '2',
      '3',
    ]);
  });

  it('caps the max recents to 10', async () => {
    recentFiles.getRecentFiles.mockReturnValue([
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
      '7',
      '8',
      '9',
      '10',
    ]);
    manager.register();

    await manager.onOpenFile();
    await rendererDelegate.invoke('is-file-modified', false);

    expect(recentFiles.setRecentFiles).toHaveBeenCalled();
    expect(recentFiles.setRecentFiles).toHaveBeenCalledWith([
      '/path/test',
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
      '7',
      '8',
      '9',
    ]);
  });

  it("doesn't add to recent files when a file is not opened", async () => {
    recentFiles.getRecentFiles.mockReturnValue(['1', '2', '3', 'test']);
    files.openFile.mockResolvedValue(undefined);

    manager.register();

    await manager.onOpenFile();
    await rendererDelegate.invoke('is-file-modified', false);

    expect(recentFiles.setRecentFiles).not.toHaveBeenCalled();
  });

  it('asks the renderer if its okay for a new file when asked by platform', async () => {
    manager.register();

    await manager.onNewFile();

    expect(rendererDelegate.send).toHaveBeenCalledWith('check-file-modified');
  });

  it('asks the renderer if its okay for a new file when asked by renderer', async () => {
    manager.register();

    await rendererDelegate.invoke('new-file-attempt');

    expect(rendererDelegate.send).toHaveBeenCalledWith('check-file-modified');
  });

  it('shows a prompt when creating a new file and the renderer says current file has modifications', async () => {
    rendererDelegate.invokeOnSet(
      'dialog-interaction',
      FileManager.CONFIRM_NEW_FILE_TAG,
      { selectedButton: 'Cancel' },
    );

    manager.register();

    await manager.onNewFile();

    await rendererDelegate.invoke('is-file-modified', true);

    expect(rendererDelegate.send).toHaveBeenCalledWith(
      'show-dialog',
      expect.objectContaining({
        tag: FileManager.CONFIRM_NEW_FILE_TAG,
      }),
    );
  });

  it('shows a prompt when opening a file and the renderer says current file has modifications', async () => {
    rendererDelegate.invokeOnSet(
      'dialog-interaction',
      FileManager.CONFIRM_OPEN_FILE_TAG,
      { selectedButton: 'Cancel' },
    );

    manager.register();

    await rendererDelegate.invoke('ready-for-events', { isDeepLink: false });

    await manager.onOpenFile();

    await rendererDelegate.invoke('is-file-modified', true);

    expect(rendererDelegate.send).toHaveBeenCalledWith(
      'show-dialog',
      expect.objectContaining({
        tag: FileManager.CONFIRM_OPEN_FILE_TAG,
      }),
    );
  });

  it('creates a new file when prompt dialog says yes was chosen', async () => {
    rendererDelegate.invokeOnSet(
      'dialog-interaction',
      FileManager.CONFIRM_NEW_FILE_TAG,
      { selectedButton: 'Create new file' },
    );

    manager.register();
    await manager.onNewFile();
    await rendererDelegate.invoke('is-file-modified', true);

    expect(rendererDelegate.send).toHaveBeenCalledWith('new-file-created');
    expect(mockExtension.reset).toHaveBeenCalled();
  });

  it("does nothing when prompt dialog doesn't say yes was chosen", async () => {
    rendererDelegate.invokeOnSet(
      'dialog-interaction',
      FileManager.CONFIRM_NEW_FILE_TAG,
      { selectedButton: 'Cancel' },
    );

    manager.register();
    await manager.onNewFile();
    await rendererDelegate.invoke('is-file-modified', true);

    expect(files.openFile).not.toHaveBeenCalled();
    expect(rendererDelegate.send).not.toHaveBeenCalledWith('file-opened');
  });

  it('creates a new file when the renderer says new file is okay', async () => {
    manager.register();
    await manager.onNewFile();
    await rendererDelegate.invoke('is-file-modified', false);

    expect(rendererDelegate.send).not.toHaveBeenCalledWith('show-dialog');
    expect(rendererDelegate.send).toHaveBeenCalledWith('new-file-created');
  });

  it('opens the file when prompt dialog says yes was chosen', async () => {
    files.openFile.mockImplementation((file) => Promise.resolve(file));
    rendererDelegate.invokeOnSet(
      'dialog-interaction',
      FileManager.CONFIRM_OPEN_FILE_TAG,
      { selectedButton: 'Open file' },
    );

    manager.register();
    await rendererDelegate.invoke('ready-for-events', { isDeepLink: false });
    await manager.onOpenFile({
      metadata: {
        path: 'whitetuxedo.txt',
      },
      type: 'text/plain',
      data: encode('This water'),
    });
    await rendererDelegate.invoke('is-file-modified', true);

    expect(rendererDelegate.send).toHaveBeenCalledWith(
      'file-opened',
      undefined,
      'This water',
      true,
    );
    expect(recentFiles.setRecentFiles).toHaveBeenCalledWith([
      'whitetuxedo.txt',
      '1',
      '2',
      '3',
    ]);
  });

  it('asks for renderer text when platform requests a file save', async () => {
    manager.register();

    manager.onSaveFile(false);

    expect(rendererDelegate.send).toHaveBeenCalledWith('request-editor-text');
  });

  it('saves the file when the renderer mockReturnValue the editor text', async () => {
    const fileChangeListener: (currentFile: string, recents: string[]) => void =
      jest.fn();
    manager.addOnFileChangedListener(fileChangeListener);
    manager.register();

    manager.onSaveFile(false);

    await rendererDelegate.invoke('editor-text', 'Reeboks on; just do it!');

    expect(files.saveFile).toHaveBeenCalledWith(
      encode('Reeboks on; just do it!'),
      'Lyrics.lyrics',
      undefined,
    );
    expect(fileChangeListener).toHaveBeenCalled();
    expect(recentFiles.setRecentFiles).toHaveBeenCalledWith([
      '/path/test2',
      '1',
      '2',
      '3',
    ]);
  });

  it('saves as the file when the renderer mockReturnValue the editor text', async () => {
    const fileChangeListener: (currentFile: string, recents: string[]) => void =
      jest.fn();
    manager.addOnFileChangedListener(fileChangeListener);
    manager.register();

    manager.onSaveFile(true);

    await rendererDelegate.invoke('editor-text', 'Reeboks on; just do it!');

    expect(files.saveFile).toHaveBeenCalledWith(
      encode('Reeboks on; just do it!'),
      'Lyrics.lyrics',
      null,
    );
    expect(fileChangeListener).toHaveBeenCalled();
    expect(recentFiles.setRecentFiles).toHaveBeenCalledWith([
      '/path/test2',
      '1',
      '2',
      '3',
    ]);
  });

  it('saves a new file when the renderer says to save with no file loaded', async () => {
    const fileChangeListener: (currentFile: string, recents: string[]) => void =
      jest.fn();
    manager.addOnFileChangedListener(fileChangeListener);
    manager.register();

    await rendererDelegate.invoke('save-file-attempt', 'Blessings, blessings.');

    expect(files.saveFile).toHaveBeenCalledWith(
      encode('Blessings, blessings.'),
      'Lyrics.lyrics',
      undefined,
    );
    expect(fileChangeListener).toHaveBeenCalled();
    expect(recentFiles.setRecentFiles).toHaveBeenCalledWith([
      '/path/test2',
      '1',
      '2',
      '3',
    ]);
  });

  it('saves the current file when the renderer says to save with a file loaded', async () => {
    const fileChangeListener: (currentFile: string, recents: string[]) => void =
      jest.fn();
    manager.addOnFileChangedListener(fileChangeListener);
    files.openFile.mockReturnValue(
      Promise.resolve({
        metadata: { name: 'whitetuxedo.txt', path: '/Desktop/whitetuxedo.txt' },
        data: encode('This water'),
        type: '',
      }),
    );
    manager.register();

    await manager.onOpenFile();
    await rendererDelegate.invoke('is-file-modified', false);
    await rendererDelegate.invoke('save-file-attempt', 'Blessings, blessings.');

    expect(files.saveFile).toHaveBeenCalledWith(
      encode('Blessings, blessings.'),
      'Lyrics.lyrics',
      '/Desktop/whitetuxedo.txt',
    );
    expect(fileChangeListener).toHaveBeenCalled();
    expect(recentFiles.setRecentFiles).toHaveBeenCalledWith([
      '/Desktop/whitetuxedo.txt',
      '1',
      '2',
      '3',
    ]);
  });

  it('updates the current file when the platform mockReturnValue a new file path', async () => {
    const fileChangeListener: (currentFile: string, recents: string[]) => void =
      jest.fn();
    manager.addOnFileChangedListener(fileChangeListener);
    files.openFile.mockReturnValue(
      Promise.resolve({
        metadata: { name: 'whitetuxedo.txt', path: '/Desktop/whitetuxedo.txt' },
        data: encode('This water'),
        type: '',
      }),
    );
    files.saveFile.mockReturnValue(
      Promise.resolve({
        name: 'whitetuxedo.txt',
        path: '/Desktop/whitetuxedo2.txt',
      }),
    );
    manager.register();

    await manager.onOpenFile();
    await rendererDelegate.invoke('is-file-modified', false);
    await rendererDelegate.invoke('save-file-attempt', 'Blessings, blessings.');
    await rendererDelegate.invoke('save-file-attempt', 'Blessings, blessings.');

    expect(files.saveFile).toHaveBeenCalledWith(
      encode('Blessings, blessings.'),
      'Lyrics.lyrics',
      '/Desktop/whitetuxedo2.txt',
    );
    expect(fileChangeListener).toHaveBeenCalledTimes(3);
    expect(recentFiles.setRecentFiles).toHaveBeenCalledWith([
      '/Desktop/whitetuxedo2.txt',
      '/Desktop/whitetuxedo.txt',
      '1',
      '2',
      '3',
    ]);
  });

  it('updates the renderer when a file is opened by the platform', async () => {
    files.openFile.mockReturnValue(
      Promise.resolve({
        metadata: { name: 'whitetuxedo.txt', path: '/Desktop/whitetuxedo.txt' },
        data: encode('This water'),
        type: '',
      }),
    );
    const fileChangeListener: (currentFile: string, recents: string[]) => void =
      jest.fn();
    manager.addOnFileChangedListener(fileChangeListener);

    manager.register();

    await manager.onOpenFile();
    await rendererDelegate.invoke('is-file-modified', false);

    expect(rendererDelegate.send).toHaveBeenCalledWith(
      'file-opened',
      undefined,
      'This water',
      true,
    );
    expect(recentFiles.setRecentFiles).toHaveBeenCalledWith([
      '/Desktop/whitetuxedo.txt',
      '1',
      '2',
      '3',
    ]);
    expect(fileChangeListener).toHaveBeenCalled();
  });

  it('updates the renderer when a file is opened by the platform directly', async () => {
    files.openFile.mockImplementation((file) => Promise.resolve(file));
    const fileChangeListener: (currentFile: string, recents: string[]) => void =
      jest.fn();
    manager.addOnFileChangedListener(fileChangeListener);

    manager.register();

    await rendererDelegate.invoke('ready-for-events', { isDeepLink: false });
    await manager.onOpenFile({
      metadata: { name: 'whitetuxedo.txt', path: '/Desktop/whitetuxedo.txt' },
      data: encode('This water'),
      type: '',
    });
    await rendererDelegate.invoke('is-file-modified', false);

    expect(rendererDelegate.send).toHaveBeenCalledWith(
      'file-opened',
      undefined,
      'This water',
      true,
    );
    expect(recentFiles.setRecentFiles).toHaveBeenCalledWith([
      '/Desktop/whitetuxedo.txt',
      '1',
      '2',
      '3',
    ]);
    expect(fileChangeListener).toHaveBeenCalled();
  });

  it('updates the renderer when a file is opened by the renderer', async () => {
    files.openFile.mockImplementation((file) => Promise.resolve(file));
    const fileChangeListener: (currentFile: string, recents: string[]) => void =
      jest.fn();
    manager.addOnFileChangedListener(fileChangeListener);

    manager.register();

    await rendererDelegate.invoke('ready-for-events', { isDeepLink: false });
    await rendererDelegate.invoke('open-file-attempt', {
      metadata: { name: 'whitetuxedo.txt', path: '/Desktop/whitetuxedo.txt' },
      data: encode('This water'),
      type: '',
    });
    await rendererDelegate.invoke('is-file-modified', false);

    expect(rendererDelegate.send).toHaveBeenCalledWith(
      'file-opened',
      undefined,
      'This water',
      true,
    );
    expect(recentFiles.setRecentFiles).toHaveBeenCalledWith([
      '/Desktop/whitetuxedo.txt',
      '1',
      '2',
      '3',
    ]);
    expect(fileChangeListener).toHaveBeenCalled();
  });

  it('saves opened files with the same file handler that opened them', async () => {
    lyricsFileHandler.canHandle.mockImplementation(
      (file) => file.type === 'mytype',
    );
    textFileHandler.canHandle.mockReturnValue(false);
    files.openFile.mockReturnValue(
      Promise.resolve({
        metadata: { name: 'anewdress.txt', path: '121' },
        data: encode('Double headed monster with a mind of its own.'),
        type: 'mytype',
      }),
    );

    manager.register();
    await rendererDelegate.invoke('open-file-attempt');
    await rendererDelegate.invoke('is-file-modified', false);

    expect(rendererDelegate.send).toHaveBeenCalledWith(
      'file-opened',
      undefined,
      'Double headed monster with a mind of its own.',
      true,
    );

    await rendererDelegate.invoke('save-file-attempt', 'Cherry Red Chariot');

    expect(mockExtension.onBeforeSerialization).toHaveBeenCalledWith(
      'Cherry Red Chariot',
      {
        isAutosave: false,
      },
    );
    expect(lyricsFileHandler.create).toHaveBeenCalledWith({
      lyrics: 'Cherry Red Chariot',
      extensions: {
        hello: encode(JSON.stringify(await mockExtension.serialize())),
      },
    });
  });

  it('saves saved files with the same file handler that saved them', async () => {
    lyricsFileHandler.canHandle.mockImplementation(
      (file) => file.type === 'mytype',
    );
    textFileHandler.canHandle.mockReturnValue(false);
    lyricsFileHandler.create.mockResolvedValue(encode('Hello'));
    files.saveFile.mockResolvedValue({ path: 'a/path.lyrics' });

    manager.register();

    await rendererDelegate.invoke('save-file-attempt', 'Hello');
    expect(files.saveFile).toHaveBeenCalledWith(
      encode('Hello'),
      'Lyrics.lyrics',
      undefined,
    );
    await rendererDelegate.invoke('save-file-attempt', 'Hello');
    expect(files.saveFile).toHaveBeenCalledWith(
      encode('Hello'),
      'Lyrics.lyrics',
      'a/path.lyrics',
    );

    expect(mockExtension.onBeforeSerialization).toHaveBeenCalledWith('Hello', {
      isAutosave: false,
    });
    expect(lyricsFileHandler.create).toHaveBeenCalledWith({
      lyrics: 'Hello',
      extensions: {
        hello: encode(JSON.stringify(await mockExtension.serialize())),
      },
    });
  });

  it('prompts the user for their chosen file handler - lyrics', async () => {
    preferences.getPreferences.mockResolvedValue({
      ...defaultPreferences,
      defaultFileType: DefaultFileType.Always_Ask,
    });
    rendererDelegate.invokeOnSet(
      'dialog-interaction',
      FileManager.CHOOSE_FILE_HANDLER_TAG,
      { selectedButton: 'Lyricistant file (.lyrics)' },
    );

    manager.register();
    await rendererDelegate.invoke('save-file-attempt', 'Hiiipower');

    expect(mockExtension.onBeforeSerialization).toHaveBeenCalledWith(
      'Hiiipower',
      {
        isAutosave: false,
      },
    );
    expect(lyricsFileHandler.create).toHaveBeenCalledWith({
      lyrics: 'Hiiipower',
      extensions: {
        hello: encode(JSON.stringify(await mockExtension.serialize())),
      },
    });
  });
  it('prompts the user for their chosen file handler - text', async () => {
    preferences.getPreferences.mockResolvedValue({
      ...defaultPreferences,
      defaultFileType: DefaultFileType.Always_Ask,
    });
    rendererDelegate.invokeOnSet(
      'dialog-interaction',
      FileManager.CHOOSE_FILE_HANDLER_TAG,
      { selectedButton: 'Confirm', selectedOption: 'Plain text (.txt)' },
    );

    manager.register();
    await rendererDelegate.invoke('save-file-attempt', 'Hiiipower');

    expect(mockExtension.onBeforeSerialization).toHaveBeenCalledWith(
      'Hiiipower',
      {
        isAutosave: false,
      },
    );
    expect(textFileHandler.create).toHaveBeenCalledWith({
      lyrics: 'Hiiipower',
      extensions: {
        hello: encode(JSON.stringify(await mockExtension.serialize())),
      },
    });
  });

  it.each([DefaultFileType.Always_Ask, DefaultFileType.Plain_Text])(
    'always saves as lyrics in the notebook, even when the default is %s',
    async (defaultFileType) => {
      preferences.getPreferences.mockResolvedValue({
        ...defaultPreferences,
        defaultFileType,
      });
      manager.setNotebookModeProvider(async () => true);

      manager.register();
      await rendererDelegate.invoke('save-file-attempt', 'Hiiipower');

      expect(lyricsFileHandler.create).toHaveBeenCalled();
      expect(textFileHandler.create).not.toHaveBeenCalled();
      expect(rendererDelegate.send).not.toHaveBeenCalledWith(
        'show-dialog',
        expect.objectContaining({ tag: FileManager.CHOOSE_FILE_HANDLER_TAG }),
      );
    },
  );

  it('saves the default file handler', async () => {
    preferences.getPreferences.mockResolvedValue({
      ...defaultPreferences,
      defaultFileType: DefaultFileType.Always_Ask,
    });
    rendererDelegate.invokeOnSet(
      'dialog-interaction',
      FileManager.CHOOSE_FILE_HANDLER_TAG,
      {
        selectedButton: 'Confirm',
        selectedOption: 'Plain text (.txt)',
        checkboxes: {
          'Never ask again': true,
        },
      },
    );

    manager.register();
    await rendererDelegate.invoke('save-file-attempt', 'Hiiipower');

    expect(preferences.setPreferences).toHaveBeenCalledWith({
      ...defaultPreferences,
      defaultFileType: DefaultFileType.Plain_Text,
    });
  });

  it('prompts the user for the file name', async () => {
    rendererDelegate.invokeOnSet(
      'dialog-interaction',
      FileManager.PROMPT_FILE_NAME_TAG,
      {
        selectedButton: 'Save',
        textField: 'gnx.lyrics',
      },
    );
    files.supportsChoosingFileName.mockImplementation(() =>
      Promise.resolve(false),
    );

    manager.register();

    await rendererDelegate.invoke('save-file-attempt', 'Peekaboo');

    expect(files.saveFile).toHaveBeenCalledWith(
      encode('Peekaboo'),
      'gnx.lyrics',
      undefined,
    );
  });

  it('prompts the user for the file name - cancelling does nothing', async () => {
    rendererDelegate.invokeOnSet(
      'dialog-interaction',
      FileManager.PROMPT_FILE_NAME_TAG,
      {
        selectedButton: 'Cancel',
      },
    );
    files.supportsChoosingFileName.mockImplementation(() =>
      Promise.resolve(false),
    );

    manager.register();

    await rendererDelegate.invoke('save-file-attempt', 'Peekaboo');

    expect(files.saveFile).not.toHaveBeenCalled();
  });

  describe('notebook files', () => {
    beforeEach(() => {
      lyricsNotebook.load.mockResolvedValue({
        lyrics: 'Hello',
        name: 'My Song',
      });
      manager.register();
    });

    it('opens notebook files without touching recents', async () => {
      const listener = jest.fn();
      manager.addOnFileChangedListener(listener);

      await manager.openNotebookFile('Song.lyrics');

      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'file-opened',
        undefined,
        'Hello',
        true,
      );
      expect(listener).toHaveBeenCalledWith('My Song', ['1', '2', '3']);
      expect(recentFiles.setRecentFiles).not.toHaveBeenCalled();
      expect(manager.getCurrentNotebookId()).toBe('Song.lyrics');
    });

    it('titles unnamed lyrics by their first line', async () => {
      lyricsNotebook.load.mockResolvedValue({ lyrics: '\nHello\nthere' });
      const listener = jest.fn();
      manager.addOnFileChangedListener(listener);

      await manager.openNotebookFile('Song.lyrics');

      expect(listener).toHaveBeenCalledWith('Hello', expect.anything());
    });

    it('titles empty, unnamed lyrics Untitled, whatever the id is', async () => {
      lyricsNotebook.load.mockResolvedValue({ lyrics: '' });
      const listener = jest.fn();
      manager.addOnFileChangedListener(listener);

      await manager.openNotebookFile('Song.lyrics');

      expect(listener).toHaveBeenCalledWith('Untitled', expect.anything());
    });

    it('tells the renderer which notebook file is open', async () => {
      await manager.openNotebookFile('Song.lyrics');
      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'notebook-file-changed',
        { id: 'Song.lyrics', name: 'My Song' },
      );

      await manager.closeNotebookFile('Hello');
      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'notebook-file-changed',
        null,
      );
    });

    it('restores lyrics with the modified date of the restored version', async () => {
      await manager.openNotebookFile('Song.lyrics');

      const restored = await manager.restoreNotebookFile('Older', 1234);

      expect(restored).toBe(true);
      expect(lyricsNotebook.save).toHaveBeenCalledWith(
        'Song.lyrics',
        expect.objectContaining({ lyrics: 'Older', name: 'My Song' }),
        1234,
      );
      // The restored text is now what's saved, so autosaving it again doesn't
      // bump the modified date back to now.
      lyricsNotebook.save.mockClear();
      await manager.saveNotebookFile('Older');
      expect(lyricsNotebook.save).not.toHaveBeenCalled();
    });

    it('does not restore into files outside of the notebook', async () => {
      expect(await manager.restoreNotebookFile('Older', 1234)).toBe(false);
      expect(lyricsNotebook.save).not.toHaveBeenCalled();
    });

    it('renames the open notebook file and saves its latest text', async () => {
      const listener = jest.fn();
      manager.addOnFileChangedListener(listener);
      await manager.openNotebookFile('Song.lyrics');

      await manager.renameCurrentNotebookFile('  New Name ', 'Edited');

      expect(lyricsNotebook.save).toHaveBeenCalledWith(
        'Song.lyrics',
        expect.objectContaining({ lyrics: 'Edited', name: 'New Name' }),
      );
      expect(rendererDelegate.send).toHaveBeenLastCalledWith(
        'notebook-file-changed',
        { id: 'Song.lyrics', name: 'New Name' },
      );
      expect(listener).toHaveBeenLastCalledWith('New Name', expect.anything());
      // Later saves keep the new name.
      await manager.saveNotebookFile('Edited more');
      expect(lyricsNotebook.save).toHaveBeenLastCalledWith(
        'Song.lyrics',
        expect.objectContaining({ lyrics: 'Edited more', name: 'New Name' }),
      );
    });

    it('derives the title again when renamed to empty', async () => {
      const listener = jest.fn();
      manager.addOnFileChangedListener(listener);
      await manager.openNotebookFile('Song.lyrics');

      await manager.renameCurrentNotebookFile('  ', 'First line\nSecond');

      expect(lyricsNotebook.save).toHaveBeenCalledWith(
        'Song.lyrics',
        expect.objectContaining({ name: undefined }),
      );
      expect(rendererDelegate.send).toHaveBeenLastCalledWith(
        'notebook-file-changed',
        { id: 'Song.lyrics', name: undefined },
      );
      expect(listener).toHaveBeenLastCalledWith(
        'First line',
        expect.anything(),
      );
    });

    it('does not rename files that are not in the notebook', async () => {
      await manager.renameCurrentNotebookFile('Name', 'Text');

      expect(lyricsNotebook.save).not.toHaveBeenCalled();
    });

    it('creates and opens new notebook files', async () => {
      lyricsNotebook.create.mockResolvedValue('Untitled.lyrics');

      await manager.createNotebookFile();

      expect(lyricsNotebook.load).toHaveBeenCalledWith('Untitled.lyrics');
      expect(manager.getCurrentNotebookId()).toBe('Untitled.lyrics');
    });

    it('saves into the notebook, preserving the name, when saving', async () => {
      await manager.openNotebookFile('Song.lyrics');

      await rendererDelegate.invoke('save-file-attempt', 'Edited');

      expect(lyricsNotebook.save).toHaveBeenCalledWith(
        'Song.lyrics',
        expect.objectContaining({ lyrics: 'Edited', name: 'My Song' }),
      );
      expect(files.saveFile).not.toHaveBeenCalled();
      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'file-save-ended',
        null,
        'My Song',
      );
    });

    describe('unsaved changes', () => {
      it('has none to ask about for notebook lyrics, which autosave', async () => {
        await manager.openNotebookFile('Song.lyrics');
        rendererDelegate.send.mockClear();

        expect(await manager.confirmDiscardUnsaved()).toBe(true);
        expect(await manager.getUnsavedText()).toBeNull();
        expect(rendererDelegate.send).not.toHaveBeenCalledWith(
          'check-file-modified',
        );
      });

      it('has none when the renderer says nothing changed', async () => {
        const confirmed = manager.confirmDiscardUnsaved();
        await rendererDelegate.invoke('is-file-modified', false);

        expect(await confirmed).toBe(true);
      });

      it('asks before leaving unsaved changes behind', async () => {
        rendererDelegate.invokeOnSet(
          'dialog-interaction',
          FileManager.CONFIRM_DISCARD_TAG,
          { selectedButton: 'Cancel' },
        );
        const confirmed = manager.confirmDiscardUnsaved();
        await rendererDelegate.invoke('is-file-modified', true);

        expect(await confirmed).toBe(false);
      });

      it('goes ahead when the user says to discard', async () => {
        rendererDelegate.invokeOnSet(
          'dialog-interaction',
          FileManager.CONFIRM_DISCARD_TAG,
          { selectedButton: 'Discard' },
        );
        const confirmed = manager.confirmDiscardUnsaved();
        await rendererDelegate.invoke('is-file-modified', true);

        expect(await confirmed).toBe(true);
      });

      it('finds the text that is not saved anywhere', async () => {
        const text = manager.getUnsavedText();
        await rendererDelegate.invoke('is-file-modified', true);
        await rendererDelegate.invoke('editor-text', 'Words');

        expect(await text).toBe('Words');
      });

      it('ignores unsaved changes that are only blank', async () => {
        const text = manager.getUnsavedText();
        await rendererDelegate.invoke('is-file-modified', true);
        await rendererDelegate.invoke('editor-text', '  \n');

        expect(await text).toBeNull();
      });
    });

    it('saves the open notebook lyrics right away when asked to flush', async () => {
      await manager.openNotebookFile('Song.lyrics');

      const flushed = manager.flushNotebookFile();
      await rendererDelegate.invoke('editor-text', 'Typed just now');
      await flushed;

      expect(lyricsNotebook.save).toHaveBeenCalledWith(
        'Song.lyrics',
        expect.objectContaining({ lyrics: 'Typed just now' }),
      );
    });

    it('does not ask the renderer for anything to flush when nothing is open', async () => {
      await manager.flushNotebookFile();

      expect(rendererDelegate.send).not.toHaveBeenCalledWith(
        'request-editor-text',
      );
    });

    it('makes new notebook lyrics from "New" in the notebook, after saving the open ones', async () => {
      manager.setNotebookModeProvider(async () => true);
      lyricsNotebook.create.mockResolvedValue('Next.lyrics');
      await manager.openNotebookFile('Song.lyrics');

      const created = manager.onNewFile();
      // Let it get as far as asking the renderer for the text.
      await new Promise((resolve) => setTimeout(resolve, 0));
      await rendererDelegate.invoke('editor-text', 'Last words');
      await created;

      expect(lyricsNotebook.save).toHaveBeenCalledWith(
        'Song.lyrics',
        expect.objectContaining({ lyrics: 'Last words' }),
      );
      expect(manager.getCurrentNotebookId()).toBe('Next.lyrics');
    });

    it('can start new lyrics with some text in them', async () => {
      lyricsNotebook.create.mockResolvedValue('Next.lyrics');

      await manager.createNotebookFile('Already written');

      expect(lyricsNotebook.create).toHaveBeenCalledWith('Already written');
    });

    it('skips saving text that has not changed', async () => {
      await manager.openNotebookFile('Song.lyrics');

      await manager.saveNotebookFile('Hello');
      expect(lyricsNotebook.save).not.toHaveBeenCalled();

      await manager.saveNotebookFile('Hello again');
      await manager.saveNotebookFile('Hello again');
      expect(lyricsNotebook.save).toHaveBeenCalledTimes(1);
    });

    it('does nothing when saving a non-notebook file to the notebook', async () => {
      await manager.saveNotebookFile('Edited');

      expect(lyricsNotebook.save).not.toHaveBeenCalled();
    });

    it('saves then resets when closing a notebook file', async () => {
      await manager.openNotebookFile('Song.lyrics');

      await manager.closeNotebookFile('Edited');

      expect(lyricsNotebook.save).toHaveBeenCalled();
      expect(manager.getCurrentNotebookId()).toBeNull();
      expect(rendererDelegate.send).toHaveBeenCalledWith('new-file-created');
    });

    it('keeps closed lyrics open, unsaved, until the editor is reset', async () => {
      await manager.openNotebookFile('Song.lyrics');

      expect(
        await manager.closeNotebookFile('Edited', { resetEditor: false }),
      ).toBe(true);
      expect(lyricsNotebook.save).toHaveBeenCalledTimes(1);
      expect(rendererDelegate.send).not.toHaveBeenCalledWith(
        'new-file-created',
      );
      expect(manager.getCurrentNotebookId()).toBe('Song.lyrics');

      // E.g., an autosave from the last keystrokes, arriving late.
      await manager.saveNotebookFile('Edited again');
      await manager.renameCurrentNotebookFile('Renamed', 'Edited again');
      expect(lyricsNotebook.save).toHaveBeenCalledTimes(1);

      expect(manager.resetClosedNotebookFile()).toBe(true);
      expect(rendererDelegate.send).toHaveBeenCalledWith('new-file-created');
      expect(manager.getCurrentNotebookId()).toBeNull();
      expect(manager.resetClosedNotebookFile()).toBe(false);
    });

    it('does not reset the editor for lyrics opened since closing', async () => {
      await manager.openNotebookFile('Song.lyrics');
      await manager.closeNotebookFile('Edited', { resetEditor: false });

      await manager.openNotebookFile('Other.lyrics');

      expect(manager.resetClosedNotebookFile()).toBe(false);
      expect(manager.getCurrentNotebookId()).toBe('Other.lyrics');
      await manager.saveNotebookFile('Typed in the other lyrics');
      expect(lyricsNotebook.save).toHaveBeenCalledTimes(2);
    });

    it('leaves non-notebook files alone when closing', async () => {
      await manager.closeNotebookFile('Edited');

      expect(rendererDelegate.send).not.toHaveBeenCalledWith(
        'new-file-created',
      );
      expect(lyricsNotebook.save).not.toHaveBeenCalled();
    });

    describe('overlapping writes', () => {
      const deferred = () => {
        let resolve: () => void;
        const promise = new Promise<void>((r) => (resolve = r));
        return { promise, resolve };
      };
      const flush = () => new Promise((r) => setImmediate(r));

      it('writes one at a time, in the order they were asked for', async () => {
        await manager.openNotebookFile('Song.lyrics');
        const first = deferred();
        const second = deferred();
        lyricsNotebook.save
          .mockReturnValueOnce(first.promise)
          .mockReturnValueOnce(second.promise);

        const saves = [
          manager.saveNotebookFile('a'),
          manager.saveNotebookFile('ab'),
        ];
        await flush();
        expect(lyricsNotebook.save).toHaveBeenCalledTimes(1);

        first.resolve();
        await flush();
        expect(lyricsNotebook.save).toHaveBeenCalledTimes(2);
        second.resolve();
        await Promise.all(saves);

        expect(
          lyricsNotebook.save.mock.calls.map(([, data]) => data.lyrics),
        ).toEqual(['a', 'ab']);
      });

      it('skips a write that is no longer a change once its turn comes', async () => {
        await manager.openNotebookFile('Song.lyrics');
        const first = deferred();
        lyricsNotebook.save.mockReturnValueOnce(first.promise);

        const saves = [
          manager.saveNotebookFile('a'),
          manager.saveNotebookFile('a'),
        ];
        first.resolve();
        await Promise.all(saves);

        expect(lyricsNotebook.save).toHaveBeenCalledTimes(1);
      });

      it("doesn't save lyrics that were closed while it waited", async () => {
        await manager.openNotebookFile('Song.lyrics');
        const first = deferred();
        lyricsNotebook.save.mockReturnValueOnce(first.promise);

        const pending = [
          manager.saveNotebookFile('a'),
          manager.closeNotebookFile(undefined),
          manager.saveNotebookFile('late'),
        ];
        first.resolve();
        await Promise.all(pending);

        expect(lyricsNotebook.save).toHaveBeenCalledTimes(1);
      });

      it('keeps going after a write fails', async () => {
        await manager.openNotebookFile('Song.lyrics');
        lyricsNotebook.save.mockRejectedValueOnce(new Error('disk full'));

        const failed = manager.saveNotebookFile('a');
        const next = manager.saveNotebookFile('ab');

        await expect(failed).rejects.toThrow('disk full');
        await next;
        expect(lyricsNotebook.save).toHaveBeenCalledTimes(2);
      });
    });

    it('deletes blank unnamed notebook files when closing', async () => {
      lyricsNotebook.load.mockResolvedValue({ lyrics: '' });
      await manager.openNotebookFile('Untitled.lyrics');

      await manager.closeNotebookFile('  \n');

      expect(lyricsNotebook.delete).toHaveBeenCalledWith('Untitled.lyrics');
      expect(lyricsNotebook.save).not.toHaveBeenCalled();
    });
  });
});
