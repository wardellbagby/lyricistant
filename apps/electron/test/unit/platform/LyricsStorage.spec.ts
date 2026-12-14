import expect from 'expect';
import { ElectronLyricsStorage } from '@electron-app/platform/ElectronLyricsStorage';
import { FileSystem } from '@electron-app/wrappers/FileSystem';
import { mockDeep } from 'jest-mock-extended';

describe('Electron lyrics storage', () => {
  const fs = mockDeep<FileSystem>();
  let storage: ElectronLyricsStorage;

  beforeEach(() => {
    jest.resetAllMocks();
    fs.getDataDirectory.mockReturnValue('/user');
    fs.resolve.mockImplementation((...args: string[]) => args.join('/'));
    storage = new ElectronLyricsStorage(fs);
  });

  it('lists only .lyrics files with their modified times', async () => {
    fs.readdir.mockResolvedValue(['a.lyrics', 'notes.txt'] as never);
    fs.stat.mockResolvedValue({ mtimeMs: 42 } as never);

    expect(await storage.list()).toEqual([
      { id: 'a.lyrics', lastModified: 42 },
    ]);
    expect<unknown>(fs.mkdir).toHaveBeenCalledWith('/user/lyrics', {
      recursive: true,
    });
  });

  it('writes atomically via a temp file', async () => {
    await storage.write('a.lyrics', new ArrayBuffer(2));

    expect<unknown>(fs.writeFile).toHaveBeenCalledWith(
      '/user/lyrics/a.lyrics.tmp',
      expect.anything(),
    );
    expect<unknown>(fs.rename).toHaveBeenCalledWith(
      '/user/lyrics/a.lyrics.tmp',
      '/user/lyrics/a.lyrics',
    );
  });

  it('sets the modified time when given one', async () => {
    await storage.write('a.lyrics', new ArrayBuffer(2), 1234);

    expect<unknown>(fs.utimes).toHaveBeenCalledWith(
      '/user/lyrics/a.lyrics.tmp',
      new Date(1234),
      new Date(1234),
    );
  });

  it('leaves the modified time alone when not given one', async () => {
    await storage.write('a.lyrics', new ArrayBuffer(2));

    expect<unknown>(fs.utimes).not.toHaveBeenCalled();
  });

  it('ignores deleting a file that does not exist', async () => {
    fs.unlink.mockRejectedValue({ code: 'ENOENT' });

    await expect(storage.delete('a.lyrics')).resolves.toBeUndefined();
  });

  it('rethrows other delete errors', async () => {
    fs.unlink.mockRejectedValue({ code: 'EPERM' });

    await expect(storage.delete('a.lyrics')).rejects.toBeDefined();
  });
});
