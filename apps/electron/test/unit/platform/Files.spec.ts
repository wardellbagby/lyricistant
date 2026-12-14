import expect from 'expect';
import { TextEncoder } from 'util';
import { ElectronFiles } from '@electron-app/platform/ElectronFiles';
import { FileSystem } from '@electron-app/wrappers/FileSystem';
import { PlatformFile } from '@lyricistant/common/files/PlatformFile';
import { Files } from '@lyricistant/common-platform/files/Files';
import { BrowserWindow, Dialog } from 'electron';
import { mockDeep } from 'jest-mock-extended';
import { Buffer } from 'buffer';

const encode = (text: string): ArrayBuffer =>
  new TextEncoder().encode(text).slice().buffer;

declare module 'expect' {
  // Annoying bug in the typing for objectContaining which fails for interfaces,
  // which don't have an index type and so can't be used for Record<string, *>
  // types.
  interface AsymmetricMatchers {
    objectContaining<T extends object>(sample: T): T;
  }
}

describe('Files', () => {
  const dialogs = mockDeep<Dialog>();
  const fs = mockDeep<FileSystem>();
  const window = mockDeep<BrowserWindow>();
  let files: Files;

  beforeEach(() => {
    jest.resetAllMocks();
    fs.stat.mockResolvedValue({ mtimeMs: 1234 } as never);
    files = new ElectronFiles(dialogs, fs, window);
  });

  it('shows a dialog to choose a file', async () => {
    const expected: PlatformFile = {
      metadata: { path: 'mycoollyrics.txt' },
      data: encode('Here are lyrics!'),
      type: '',
    };
    dialogs.showOpenDialog.mockResolvedValue({
      canceled: false,
      filePaths: [expected.metadata.path],
    });
    fs.readFile.mockResolvedValue(Buffer.from(expected.data));
    fs.isText.mockReturnValue(true);

    const actual = await files.openFile();

    expect(actual).toEqual(expected);
    expect<unknown>(dialogs.showOpenDialog).toHaveBeenCalledWith(
      window,
      expect.objectContaining({
        properties: ['openFile'],
        filters: [
          { extensions: ['lyrics'], name: 'Lyrics' },
          { extensions: ['txt'], name: 'Text files' },
          { extensions: ['*'], name: 'All files' },
        ],
      }),
    );
    expect<unknown>(fs.readFile).toHaveBeenCalledWith('mycoollyrics.txt');
  });

  it('shows a dialog to choose several files to import', async () => {
    dialogs.showOpenDialog.mockResolvedValue({
      canceled: false,
      filePaths: ['a.txt', 'b.lyrics'],
    });
    fs.readFile.mockResolvedValue(Buffer.from(encode('Here are lyrics!')));

    const actual = await files.openFiles();

    expect(actual.files.map((it) => it.metadata.path)).toEqual([
      'a.txt',
      'b.lyrics',
    ]);
    expect(actual.files.map((it) => it.lastModified)).toEqual([1234, 1234]);
    expect(actual.unreadable).toBe(0);
    expect<unknown>(dialogs.showOpenDialog).toHaveBeenCalledWith(
      window,
      expect.objectContaining({
        properties: ['openFile', 'multiSelections'],
      }),
    );
  });

  it('names imported files after the file, not its whole path', async () => {
    dialogs.showOpenDialog.mockResolvedValue({
      canceled: false,
      filePaths: ['/Users/me/Desktop/My Song.txt'],
    });
    fs.readFile.mockResolvedValue(Buffer.from(encode('Here are lyrics!')));

    const { files: opened } = await files.openFiles();

    expect(opened[0].metadata).toEqual({
      path: '/Users/me/Desktop/My Song.txt',
      name: 'My Song.txt',
    });
  });

  it('skips a file that cannot be read, and carries on with the rest', async () => {
    dialogs.showOpenDialog.mockResolvedValue({
      canceled: false,
      filePaths: ['good.txt', 'locked.txt', 'also-good.txt'],
    });
    fs.readFile.mockImplementation(async (path: string) => {
      if (path === 'locked.txt') {
        throw new Error('EACCES');
      }
      return Buffer.from(encode('Here are lyrics!'));
    });

    const actual = await files.openFiles();

    expect(actual.files.map((it) => it.metadata.name)).toEqual([
      'good.txt',
      'also-good.txt',
    ]);
    expect(actual.unreadable).toBe(1);
  });

  it('still imports a file whose modified time is unknown', async () => {
    dialogs.showOpenDialog.mockResolvedValue({
      canceled: false,
      filePaths: ['a.txt'],
    });
    fs.readFile.mockResolvedValue(Buffer.from(encode('Here are lyrics!')));
    fs.stat.mockRejectedValue(new Error('EACCES'));

    const actual = await files.openFiles();

    expect(actual.files).toHaveLength(1);
    expect(actual.files[0].lastModified).toBeUndefined();
    expect(actual.unreadable).toBe(0);
  });

  it('imports nothing when the file dialog is cancelled', async () => {
    dialogs.showOpenDialog.mockResolvedValue({
      canceled: true,
      filePaths: [],
    });

    expect(await files.openFiles()).toEqual({ files: [], unreadable: 0 });
  });

  it('loads a droppable file', async () => {
    const expected: PlatformFile = {
      metadata: { path: 'mycoollyrics.txt' },
      data: encode('Here are lyrics!'),
    };
    fs.isText.mockReturnValue(true);

    const actual = await files.openFile(expected);

    expect(actual).toEqual(expect.objectContaining(actual));
    expect(dialogs.showOpenDialog).not.toHaveBeenCalled();
    expect(fs.readFile).not.toHaveBeenCalled();
  });

  it('shows a file picker when saving a file with no file path', async () => {
    const expected = { path: 'mycoollyrics.txt' };
    dialogs.showSaveDialog.mockResolvedValue({
      canceled: false,
      filePath: expected.path,
    });
    fs.writeFile.mockResolvedValue();

    const actual = await files.saveFile(encode('oh wow!'), 'defaultname.txt');

    expect(expected).toEqual(actual);
    expect<unknown>(dialogs.showSaveDialog).toHaveBeenCalledWith(window, {
      defaultPath: 'defaultname.txt',
    });
    expect(fs.writeFile).toHaveBeenCalledWith(
      expected.path,
      Buffer.from(encode('oh wow!')),
    );
  });

  it('saves the file when saving a file with a file path', async () => {
    const expected = { path: 'mycoollyrics.txt' };
    fs.writeFile.mockResolvedValue();

    const actual = await files.saveFile(
      encode('oh wow!'),
      'lyrics.txt',
      'mycoollyrics.txt',
    );

    expect(expected).toEqual(actual);
    expect(dialogs.showSaveDialog).not.toHaveBeenCalled();
    expect(fs.writeFile).toHaveBeenCalledWith(
      'mycoollyrics.txt',
      Buffer.from(encode('oh wow!')),
    );
  });

  it('reads files when given a valid text file', async () => {
    const expected: PlatformFile = {
      metadata: { path: 'moarlife.txt' },
      data: encode('moar tests'),
    };
    fs.readFile.mockResolvedValue(Buffer.from(expected.data));

    const actual = await files.readFile(expected.metadata.path);

    expect(actual).toEqual(expect.objectContaining(expected));
    expect(fs.readFile).toHaveBeenCalled();
  });
});
