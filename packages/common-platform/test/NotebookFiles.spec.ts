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
import { EditorManager } from '@lyricistant/common-platform/files/EditorManager';
import { FileManager } from '@lyricistant/common-platform/files/FileManager';
import { StorageModes } from '@lyricistant/common-platform/files/StorageModes';
import { NotebookManager } from '@lyricistant/common-platform/files/NotebookManager';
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
describe('Notebook files', () => {
  let manager: EditorManager;
  let fileManager: FileManager;
  let storageModes: StorageModes;
  let notebookManager: NotebookManager;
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

    storageModes = new StorageModes(
      rendererDelegate,
      preferences,
      () => ({
        showNotebook: true,
        showImport: true,
        showOpen: true,
        showDownload: false,
        showBrowserWarning: false,
        promptOnUrlChange: false,
      }),
      mock(),
    );
    manager = new EditorManager(
      rendererDelegate,
      storageModes,
      buffers,
      [mockExtension],
      mock(),
    );
    fileManager = new FileManager(
      rendererDelegate,
      manager,
      storageModes,
      files,
      recentFiles,
      [lyricsFileHandler, textFileHandler],
      preferences,
      mock(),
    );
    storageModes.register();
    fileManager.register();
    notebookManager = new NotebookManager(
      rendererDelegate,
      manager,
      lyricsNotebook,
      storageModes,
      files,
      [lyricsFileHandler, textFileHandler],
      () => ({
        showNotebook: true,
        showImport: true,
        showOpen: true,
        showDownload: false,
        showBrowserWarning: false,
        promptOnUrlChange: false,
      }),
      mock(),
    );
  });

  afterEach(() => {
    rendererDelegate.clear();
  });

  describe('notebook files', () => {
    beforeEach(() => {
      lyricsNotebook.load.mockResolvedValue({
        lyrics: 'Hello',
        name: 'My Song',
      });
      manager.register();
      notebookManager.register();
    });

    it('adds a file dropped in the notebook to the notebook, and opens it there', async () => {
      await rendererDelegate.invoke('ready-for-events', { isDeepLink: false });
      lyricsNotebook.import.mockResolvedValue('Dropped.lyrics');
      lyricsNotebook.load.mockResolvedValue({ lyrics: 'Dropped text' });

      await manager.onOpenFile({
        metadata: { path: '/Desktop/Dropped.txt', name: 'Dropped.txt' },
        data: encode('Dropped text'),
        type: 'text/plain',
      });

      expect(lyricsNotebook.import).toHaveBeenCalledWith(
        'Dropped.txt',
        expect.objectContaining({ lyrics: 'Dropped text' }),
        undefined,
      );
      expect(notebookManager.getCurrentNotebookId()).toBe('Dropped.lyrics');
      expect(files.openFile).not.toHaveBeenCalled();
      expect(recentFiles.setRecentFiles).not.toHaveBeenCalled();
    });

    it('never saves when asked, since notebook lyrics save on their own', async () => {
      await rendererDelegate.invoke('save-file-attempt', 'Nothing open');
      await notebookManager.openNotebookFile('Song.lyrics');
      await rendererDelegate.invoke('save-file-attempt', 'Edited');

      expect(lyricsNotebook.create).not.toHaveBeenCalled();
      expect(lyricsNotebook.save).not.toHaveBeenCalled();
      expect(files.saveFile).not.toHaveBeenCalled();
      expect(rendererDelegate.send).not.toHaveBeenCalledWith(
        'file-save-ended',
        expect.anything(),
        expect.anything(),
      );
    });

    it('saves lyrics restored from their history with the date they had', async () => {
      await notebookManager.openNotebookFile('Song.lyrics');

      await manager.restore('Older lyrics', 1234);

      expect(lyricsNotebook.save).toHaveBeenCalledWith(
        'Song.lyrics',
        expect.objectContaining({ lyrics: 'Older lyrics' }),
        1234,
      );
    });

    it('saves the open lyrics right away when the editor is flushed', async () => {
      await notebookManager.openNotebookFile('Song.lyrics');

      rendererDelegate.invokeOnSet('editor-text', 'Last keystrokes');
      await manager.flush();

      expect(lyricsNotebook.save).toHaveBeenCalledWith(
        'Song.lyrics',
        expect.objectContaining({ lyrics: 'Last keystrokes' }),
      );
    });

    it('forgets the open lyrics when the editor is cleared', async () => {
      await notebookManager.openNotebookFile('Song.lyrics');

      manager.clear();

      expect(notebookManager.getCurrentNotebookId()).toBeNull();
      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'notebook-file-changed',
        null,
      );
    });

    it('forgets the open file once the notebook takes over', async () => {
      preferences.getPreferences.mockResolvedValue({
        ...defaultPreferences,
        storageMode: StorageMode.Files,
      });
      await rendererDelegate.invoke('ready-for-events', { isDeepLink: false });
      await manager.onOpenFile();
      await rendererDelegate.invoke('is-file-modified', false);
      rendererDelegate.invokeOnSet('is-file-modified', false);

      await rendererDelegate.invoke('save-prefs', {
        ...defaultPreferences,
        storageMode: StorageMode.Notebook,
      });
      await rendererDelegate.invoke('save-prefs', {
        ...defaultPreferences,
        storageMode: StorageMode.Files,
      });
      await rendererDelegate.invoke('save-file-attempt', 'Back in files');

      expect(files.saveFile).toHaveBeenCalledWith(
        encode('Back in files'),
        'Lyrics.lyrics',
        undefined,
      );
    });

    it('opens notebook files without touching recents', async () => {
      const listener = jest.fn();
      manager.addOnTitleChangedListener(listener);

      await notebookManager.openNotebookFile('Song.lyrics');

      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'file-opened',
        undefined,
        'Hello',
        true,
      );
      expect(listener).toHaveBeenCalledWith('My Song');
      expect(recentFiles.setRecentFiles).not.toHaveBeenCalled();
      expect(notebookManager.getCurrentNotebookId()).toBe('Song.lyrics');
    });

    it('opens the lyrics and drops extension data that is not valid JSON', async () => {
      lyricsNotebook.load.mockResolvedValue({
        lyrics: 'x',
        extensions: { hello: encode('{bad') },
      });

      await notebookManager.openNotebookFile('abc.lyrics');

      expect(mockExtension.reset).toHaveBeenCalled();
      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'file-opened',
        undefined,
        'x',
        true,
      );
    });

    it('has nothing current to autosave or delete when loading fails', async () => {
      lyricsNotebook.load.mockRejectedValue(new Error('corrupt'));

      await notebookManager.openNotebookFile('abc.lyrics');
      await notebookManager.saveNotebookFile('', { isAutosave: true });
      const closed = await notebookManager.closeNotebookFile('');

      expect(notebookManager.getCurrentNotebookId()).toBeNull();
      expect(closed).toBe(false);
      expect(lyricsNotebook.save).not.toHaveBeenCalled();
      expect(lyricsNotebook.delete).not.toHaveBeenCalled();
    });

    it('leaves nothing current when the editor fails to show the lyrics', async () => {
      lyricsNotebook.load.mockResolvedValue({ lyrics: 'x' });
      mockExtension.reset.mockImplementation(() => {
        throw new Error('broken');
      });

      await notebookManager.openNotebookFile('abc.lyrics');
      await notebookManager.saveNotebookFile('', { isAutosave: true });

      expect(notebookManager.getCurrentNotebookId()).toBeNull();
      expect(lyricsNotebook.save).not.toHaveBeenCalled();
    });

    it('titles unnamed lyrics by their first line', async () => {
      lyricsNotebook.load.mockResolvedValue({ lyrics: '\nHello\nthere' });
      const listener = jest.fn();
      manager.addOnTitleChangedListener(listener);

      await notebookManager.openNotebookFile('Song.lyrics');

      expect(listener).toHaveBeenCalledWith('Hello');
    });

    it('titles empty, unnamed lyrics Untitled, whatever the id is', async () => {
      lyricsNotebook.load.mockResolvedValue({ lyrics: '' });
      const listener = jest.fn();
      manager.addOnTitleChangedListener(listener);

      await notebookManager.openNotebookFile('Song.lyrics');

      expect(listener).toHaveBeenCalledWith('Untitled');
    });

    it('counts lyrics as in use while they open, and once they have', async () => {
      let finishHook: () => void;
      notebookManager.setBeforeNotebookOpen(
        () => new Promise<void>((resolve) => (finishHook = resolve)),
      );

      const opening = notebookManager.openNotebookFile('Song.lyrics');
      expect(notebookManager.isNotebookFileInUse('Song.lyrics')).toBe(true);
      expect(lyricsNotebook.load).not.toHaveBeenCalled();

      finishHook!();
      await opening;
      expect(notebookManager.isNotebookFileInUse('Song.lyrics')).toBe(true);
      expect(notebookManager.isNotebookFileInUse('Other.lyrics')).toBe(false);
    });

    it('stops counting lyrics as in use when they fail to open', async () => {
      lyricsNotebook.load.mockRejectedValue(new Error('corrupt'));

      await notebookManager.openNotebookFile('Song.lyrics');

      expect(notebookManager.isNotebookFileInUse('Song.lyrics')).toBe(false);
    });

    it('tells the renderer which notebook file is open', async () => {
      await notebookManager.openNotebookFile('Song.lyrics');
      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'notebook-file-changed',
        { id: 'Song.lyrics', name: 'My Song' },
      );

      await notebookManager.closeNotebookFile('Hello');
      expect(rendererDelegate.send).toHaveBeenCalledWith(
        'notebook-file-changed',
        null,
      );
    });

    it('restores lyrics with the modified date of the restored version', async () => {
      await notebookManager.openNotebookFile('Song.lyrics');

      const restored = await notebookManager.restoreNotebookFile('Older', 1234);

      expect(restored).toBe(true);
      expect(lyricsNotebook.save).toHaveBeenCalledWith(
        'Song.lyrics',
        expect.objectContaining({ lyrics: 'Older', name: 'My Song' }),
        1234,
      );
      // The restored text is now what's saved, so autosaving it again doesn't
      // bump the modified date back to now.
      lyricsNotebook.save.mockClear();
      await notebookManager.saveNotebookFile('Older');
      expect(lyricsNotebook.save).not.toHaveBeenCalled();
    });

    it('does not restore into files outside of the notebook', async () => {
      expect(await notebookManager.restoreNotebookFile('Older', 1234)).toBe(
        false,
      );
      expect(lyricsNotebook.save).not.toHaveBeenCalled();
    });

    it('renames the open notebook file and saves its latest text', async () => {
      const listener = jest.fn();
      manager.addOnTitleChangedListener(listener);
      await notebookManager.openNotebookFile('Song.lyrics');

      await notebookManager.renameCurrentNotebookFile('  New Name ', 'Edited');

      expect(lyricsNotebook.save).toHaveBeenCalledWith(
        'Song.lyrics',
        expect.objectContaining({ lyrics: 'Edited', name: 'New Name' }),
      );
      expect(rendererDelegate.send).toHaveBeenLastCalledWith(
        'notebook-file-changed',
        { id: 'Song.lyrics', name: 'New Name' },
      );
      expect(listener).toHaveBeenLastCalledWith('New Name');
      // Later saves keep the new name.
      await notebookManager.saveNotebookFile('Edited more');
      expect(lyricsNotebook.save).toHaveBeenLastCalledWith(
        'Song.lyrics',
        expect.objectContaining({ lyrics: 'Edited more', name: 'New Name' }),
      );
    });

    it('derives the title again when renamed to empty', async () => {
      const listener = jest.fn();
      manager.addOnTitleChangedListener(listener);
      await notebookManager.openNotebookFile('Song.lyrics');

      await notebookManager.renameCurrentNotebookFile(
        '  ',
        'First line\nSecond',
      );

      expect(lyricsNotebook.save).toHaveBeenCalledWith(
        'Song.lyrics',
        expect.objectContaining({ name: undefined }),
      );
      expect(rendererDelegate.send).toHaveBeenLastCalledWith(
        'notebook-file-changed',
        { id: 'Song.lyrics', name: undefined },
      );
      expect(listener).toHaveBeenLastCalledWith('First line');
    });

    it('does not rename files that are not in the notebook', async () => {
      await notebookManager.renameCurrentNotebookFile('Name', 'Text');

      expect(lyricsNotebook.save).not.toHaveBeenCalled();
    });

    it('creates and opens new notebook files', async () => {
      lyricsNotebook.create.mockResolvedValue('Untitled.lyrics');

      await notebookManager.createNotebookFile();

      expect(lyricsNotebook.load).toHaveBeenCalledWith('Untitled.lyrics');
      expect(notebookManager.getCurrentNotebookId()).toBe('Untitled.lyrics');
    });

    it('saves the open notebook lyrics right away when asked to flush', async () => {
      await notebookManager.openNotebookFile('Song.lyrics');

      const flushed = notebookManager.flushNotebookFile();
      await rendererDelegate.invoke('editor-text', 'Typed just now');
      await flushed;

      expect(lyricsNotebook.save).toHaveBeenCalledWith(
        'Song.lyrics',
        expect.objectContaining({ lyrics: 'Typed just now' }),
      );
    });

    it('does not ask the renderer for anything to flush when nothing is open', async () => {
      await notebookManager.flushNotebookFile();

      expect(rendererDelegate.send).not.toHaveBeenCalledWith(
        'request-editor-text',
      );
    });

    it('makes new notebook lyrics from "New" in the notebook, after saving the open ones', async () => {
      lyricsNotebook.create.mockResolvedValue('Next.lyrics');
      await notebookManager.openNotebookFile('Song.lyrics');

      const created = manager.onNewFile();
      // Let it get as far as asking the renderer for the text.
      await new Promise((resolve) => setTimeout(resolve, 0));
      await rendererDelegate.invoke('editor-text', 'Last words');
      await created;

      expect(lyricsNotebook.save).toHaveBeenCalledWith(
        'Song.lyrics',
        expect.objectContaining({ lyrics: 'Last words' }),
      );
      expect(notebookManager.getCurrentNotebookId()).toBe('Next.lyrics');
    });

    it('can start new lyrics with some text in them', async () => {
      lyricsNotebook.create.mockResolvedValue('Next.lyrics');

      await notebookManager.createNotebookFile('Already written');

      expect(lyricsNotebook.create).toHaveBeenCalledWith('Already written');
    });

    it('skips saving text that has not changed', async () => {
      await notebookManager.openNotebookFile('Song.lyrics');

      await notebookManager.saveNotebookFile('Hello');
      expect(lyricsNotebook.save).not.toHaveBeenCalled();

      await notebookManager.saveNotebookFile('Hello again');
      await notebookManager.saveNotebookFile('Hello again');
      expect(lyricsNotebook.save).toHaveBeenCalledTimes(1);
    });

    it('does nothing when saving a non-notebook file to the notebook', async () => {
      await notebookManager.saveNotebookFile('Edited');

      expect(lyricsNotebook.save).not.toHaveBeenCalled();
    });

    it('saves then resets when closing a notebook file', async () => {
      await notebookManager.openNotebookFile('Song.lyrics');

      await notebookManager.closeNotebookFile('Edited');

      expect(lyricsNotebook.save).toHaveBeenCalled();
      expect(notebookManager.getCurrentNotebookId()).toBeNull();
      expect(rendererDelegate.send).toHaveBeenCalledWith('new-file-created');
    });

    it('keeps closed lyrics open, unsaved, until the editor is reset', async () => {
      await notebookManager.openNotebookFile('Song.lyrics');

      expect(
        await notebookManager.closeNotebookFile('Edited', {
          resetEditor: false,
        }),
      ).toBe(true);
      expect(lyricsNotebook.save).toHaveBeenCalledTimes(1);
      expect(rendererDelegate.send).not.toHaveBeenCalledWith(
        'new-file-created',
      );
      expect(notebookManager.getCurrentNotebookId()).toBe('Song.lyrics');

      // E.g., an autosave from the last keystrokes, arriving late.
      await notebookManager.saveNotebookFile('Edited again');
      await notebookManager.renameCurrentNotebookFile(
        'Renamed',
        'Edited again',
      );
      expect(lyricsNotebook.save).toHaveBeenCalledTimes(1);

      expect(notebookManager.resetClosedNotebookFile()).toBe(true);
      expect(rendererDelegate.send).toHaveBeenCalledWith('new-file-created');
      expect(notebookManager.getCurrentNotebookId()).toBeNull();
      expect(notebookManager.resetClosedNotebookFile()).toBe(false);
    });

    it('does not reset the editor for lyrics opened since closing', async () => {
      await notebookManager.openNotebookFile('Song.lyrics');
      await notebookManager.closeNotebookFile('Edited', { resetEditor: false });

      await notebookManager.openNotebookFile('Other.lyrics');

      expect(notebookManager.resetClosedNotebookFile()).toBe(false);
      expect(notebookManager.getCurrentNotebookId()).toBe('Other.lyrics');
      await notebookManager.saveNotebookFile('Typed in the other lyrics');
      expect(lyricsNotebook.save).toHaveBeenCalledTimes(2);
    });

    it('leaves non-notebook files alone when closing', async () => {
      await notebookManager.closeNotebookFile('Edited');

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
        await notebookManager.openNotebookFile('Song.lyrics');
        const first = deferred();
        const second = deferred();
        lyricsNotebook.save
          .mockReturnValueOnce(first.promise)
          .mockReturnValueOnce(second.promise);

        const saves = [
          notebookManager.saveNotebookFile('a'),
          notebookManager.saveNotebookFile('ab'),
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
        await notebookManager.openNotebookFile('Song.lyrics');
        const first = deferred();
        lyricsNotebook.save.mockReturnValueOnce(first.promise);

        const saves = [
          notebookManager.saveNotebookFile('a'),
          notebookManager.saveNotebookFile('a'),
        ];
        first.resolve();
        await Promise.all(saves);

        expect(lyricsNotebook.save).toHaveBeenCalledTimes(1);
      });

      it("doesn't save lyrics that were closed while it waited", async () => {
        await notebookManager.openNotebookFile('Song.lyrics');
        const first = deferred();
        lyricsNotebook.save.mockReturnValueOnce(first.promise);

        const pending = [
          notebookManager.saveNotebookFile('a'),
          notebookManager.closeNotebookFile(undefined),
          notebookManager.saveNotebookFile('late'),
        ];
        first.resolve();
        await Promise.all(pending);

        expect(lyricsNotebook.save).toHaveBeenCalledTimes(1);
      });

      it('keeps going after a write fails', async () => {
        await notebookManager.openNotebookFile('Song.lyrics');
        lyricsNotebook.save.mockRejectedValueOnce(new Error('disk full'));

        const failed = notebookManager.saveNotebookFile('a');
        const next = notebookManager.saveNotebookFile('ab');

        await expect(failed).rejects.toThrow('disk full');
        await next;
        expect(lyricsNotebook.save).toHaveBeenCalledTimes(2);
      });
    });

    it('deletes blank unnamed notebook files when closing', async () => {
      lyricsNotebook.load.mockResolvedValue({ lyrics: '' });
      await notebookManager.openNotebookFile('Untitled.lyrics');

      await notebookManager.closeNotebookFile('  \n');

      expect(lyricsNotebook.delete).toHaveBeenCalledWith('Untitled.lyrics');
      expect(lyricsNotebook.save).not.toHaveBeenCalled();
    });
  });
});
