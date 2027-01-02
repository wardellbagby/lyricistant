import expect from 'expect';
import { Filesystem } from '@capacitor/filesystem';
import { MobileLyricsStorage } from '@mobile-app/platform/MobileLyricsStorage';
import JSZip from 'jszip';

jest.mock('@capacitor/filesystem', () => ({
  Directory: { Data: 'DATA' },
  Filesystem: {
    mkdir: jest.fn(),
    readdir: jest.fn(),
    readFile: jest.fn(),
    writeFile: jest.fn(),
    deleteFile: jest.fn(),
    rename: jest.fn(),
  },
}));
jest.mock('@mobile-app/platform/MobileFiles', () => ({
  mobileFilesPlugin: { setModified: jest.fn().mockResolvedValue(undefined) },
}));
jest.mock('@mobile-app/platform/CloudKitLyricsRemote', () => ({
  CloudSync: { setModified: jest.fn().mockResolvedValue(undefined) },
}));

const makeZip = async (text: string): Promise<ArrayBuffer> => {
  const zip = new JSZip();
  zip.file('lyrics.txt', text);
  return zip.generateAsync({ type: 'arraybuffer' });
};
const toBase64 = (buffer: ArrayBuffer) =>
  Buffer.from(buffer).toString('base64');
const fromBase64 = (base64: string) =>
  new Uint8Array(Buffer.from(base64, 'base64')).buffer;

describe('Mobile lyrics storage', () => {
  let disk: Map<string, string>;
  let failRenames = false;

  const name = (path: string) => path.replace('lyrics/', '');

  beforeEach(() => {
    jest.resetAllMocks();
    disk = new Map();
    failRenames = false;
    (Filesystem.mkdir as jest.Mock).mockResolvedValue(undefined);
    (Filesystem.readdir as jest.Mock).mockImplementation(async () => ({
      files: [...disk.keys()].map((path) => ({
        name: name(path),
        mtime: 1,
      })),
    }));
    (Filesystem.readFile as jest.Mock).mockImplementation(
      async ({ path }: { path: string }) => {
        if (!disk.has(path)) {
          throw new Error('missing');
        }
        return { data: disk.get(path) };
      },
    );
    (Filesystem.writeFile as jest.Mock).mockImplementation(
      async ({ path, data }: { path: string; data: string }) => {
        disk.set(path, data);
      },
    );
    (Filesystem.deleteFile as jest.Mock).mockImplementation(
      async ({ path }: { path: string }) => {
        if (!disk.delete(path)) {
          throw new Error('missing');
        }
      },
    );
    (Filesystem.rename as jest.Mock).mockImplementation(
      async ({ from, to }: { from: string; to: string }) => {
        if (failRenames) {
          throw new Error('killed');
        }
        disk.set(to, disk.get(from));
        disk.delete(from);
      },
    );
  });

  it('finishes a write that was interrupted between the delete and the rename', async () => {
    const lyrics = toBase64(await makeZip('Hello'));
    disk.set('lyrics/a.lyrics', toBase64(await makeZip('Old')));
    failRenames = true;
    await expect(
      new MobileLyricsStorage().write('a.lyrics', fromBase64(lyrics)),
    ).rejects.toThrow();
    expect([...disk.keys()]).toEqual(['lyrics/a.lyrics.tmp']);
    failRenames = false;

    const listed = await new MobileLyricsStorage().list();

    expect(listed.map(({ id }) => id)).toEqual(['a.lyrics']);
    expect(disk.get('lyrics/a.lyrics')).toEqual(lyrics);
    expect(disk.has('lyrics/a.lyrics.tmp')).toBe(false);
  });

  it('discards a temp file that sits beside its lyrics', async () => {
    disk.set('lyrics/a.lyrics', toBase64(await makeZip('Kept')));
    disk.set('lyrics/a.lyrics.tmp', toBase64(await makeZip('Leftover')));

    const listed = await new MobileLyricsStorage().list();

    expect(listed.map(({ id }) => id)).toEqual(['a.lyrics']);
    expect(disk.get('lyrics/a.lyrics')).toEqual(
      toBase64(await makeZip('Kept')),
    );
    expect(disk.has('lyrics/a.lyrics.tmp')).toBe(false);
  });

  it('discards a temp file that was only partly written', async () => {
    const whole = new Uint8Array(await makeZip('Hello world'));
    disk.set(
      'lyrics/a.lyrics.tmp',
      toBase64(whole.slice(0, whole.length - 10).buffer),
    );

    const listed = await new MobileLyricsStorage().list();

    expect(listed).toEqual([]);
    expect(disk.size).toBe(0);
  });

  it('does not touch a temp file that a write in this launch is making', async () => {
    const storage = new MobileLyricsStorage();
    await storage.list();
    (Filesystem.readdir as jest.Mock).mockClear();

    await storage.write('a.lyrics', await makeZip('Hello'));

    expect(disk.has('lyrics/a.lyrics')).toBe(true);
    expect(disk.has('lyrics/a.lyrics.tmp')).toBe(false);
    expect(Filesystem.readdir).not.toHaveBeenCalled();
  });
});
