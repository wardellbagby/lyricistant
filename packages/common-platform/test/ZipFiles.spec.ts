import expect from 'expect';
import JSZip from 'jszip';
import {
  isCompleteZip,
  unzipFiles,
  zipFiles,
} from '@lyricistant/common-platform/files/ZipFiles';

describe('zipFiles and unzipFiles', () => {
  const bytes = (text: string) => new TextEncoder().encode(text).buffer;

  it('gets back the files it zipped, with their modified times', async () => {
    const time = Date.UTC(2024, 5, 1, 12, 30, 10);

    const unzipped = await unzipFiles(
      await zipFiles([
        {
          metadata: { path: 'a.lyrics' },
          data: bytes('a'),
          lastModified: time,
        },
        {
          metadata: { path: 'b.lyrics' },
          data: bytes('b'),
          lastModified: time,
        },
      ]),
    );

    expect(unzipped).toEqual([
      {
        metadata: { path: 'a.lyrics', name: 'a.lyrics' },
        data: bytes('a'),
        lastModified: time,
      },
      {
        metadata: { path: 'b.lyrics', name: 'b.lyrics' },
        data: bytes('b'),
        lastModified: time,
      },
    ]);
  });

  it('names files in folders after the file, and skips what macOS adds', async () => {
    const zip = new JSZip();
    zip.file('Notebook/Song.lyrics', 'lyrics');
    zip.file('__MACOSX/Notebook/._Song.lyrics', 'metadata');

    const unzipped = await unzipFiles(
      await zip.generateAsync({ type: 'arraybuffer' }),
    );

    expect(unzipped.map(({ metadata }) => metadata)).toEqual([
      { path: 'Notebook/Song.lyrics', name: 'Song.lyrics' },
    ]);
  });

  it('finds nothing in data that is not a zip', async () => {
    expect(await unzipFiles(bytes('plain text'))).toEqual([]);
    expect(await unzipFiles(new ArrayBuffer(0))).toEqual([]);
  });
});

describe('isCompleteZip', () => {
  const makeZip = () => {
    const zip = new JSZip();
    zip.file('lyrics.txt', 'Hello world');
    return zip.generateAsync({ type: 'uint8array' });
  };

  it('accepts a whole zip', async () => {
    expect(await isCompleteZip((await makeZip()).buffer as ArrayBuffer)).toBe(
      true,
    );
  });

  it('rejects a zip cut short', async () => {
    const zip = await makeZip();

    expect(
      await isCompleteZip(zip.slice(0, zip.length - 5).buffer as ArrayBuffer),
    ).toBe(false);
    expect(await isCompleteZip(zip.slice(0, 20).buffer as ArrayBuffer)).toBe(
      false,
    );
  });

  it('rejects data that is not a zip', async () => {
    expect(await isCompleteZip(new TextEncoder().encode('text').buffer)).toBe(
      false,
    );
  });
});
