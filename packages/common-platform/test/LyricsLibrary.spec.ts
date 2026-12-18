import expect from 'expect';
import JSZip from 'jszip';
import { Buffers } from '@lyricistant/common-platform/files/Buffers';
import { TextFileHandler } from '@lyricistant/common-platform/files/handlers/TextFileHandler';
import { InThreadLyricsCodec } from '@lyricistant/common-platform/files/LyricsCodec';
import {
  generateUuid,
  LyricsLibrary,
} from '@lyricistant/common-platform/files/LyricsLibrary';
import {
  LyricsStorage,
  StoredLyrics,
} from '@lyricistant/common-platform/files/LyricsStorage';

class InMemoryStorage implements LyricsStorage {
  public files = new Map<string, { data: ArrayBuffer; lastModified: number }>();
  public clock = 1;

  public list = async (): Promise<StoredLyrics[]> =>
    [...this.files.entries()].map(([id, { lastModified }]) => ({
      id,
      lastModified,
    }));
  public read = async (id: string) => this.files.get(id).data;
  public write = async (
    id: string,
    data: ArrayBuffer,
    lastModified?: number,
  ) => {
    this.files.set(id, { data, lastModified: lastModified ?? this.clock++ });
  };
  public delete = async (id: string) => {
    this.files.delete(id);
  };
}

describe('generateUuid', () => {
  it('makes version 4 UUIDs', () => {
    expect(generateUuid()).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  it('makes a different one each time', () => {
    expect(new Set(Array.from({ length: 100 }, generateUuid)).size).toBe(100);
  });

  it('does not need crypto.randomUUID, which insecure contexts lack', () => {
    const original = crypto.randomUUID;
    // Simulates a browser on a plain http:// page.
    crypto.randomUUID = undefined;
    try {
      expect(generateUuid()).toHaveLength(36);
    } finally {
      crypto.randomUUID = original;
    }
  });
});

describe('LyricsLibrary', () => {
  let storage: InMemoryStorage;
  let library: LyricsLibrary;

  beforeEach(() => {
    process.env.APP_VERSION = '0.0.0';
    storage = new InMemoryStorage();
    library = new LyricsLibrary(storage, new InThreadLyricsCodec());
  });

  it('stores lyrics under random ids, not names', async () => {
    const first = await library.create();
    const second = await library.create();

    expect(first).toMatch(/^[0-9a-f-]{36}\.lyrics$/);
    expect(second).not.toBe(first);
    expect(await library.listEntries()).toHaveLength(2);
  });

  it('titles new, empty lyrics Untitled, even when there are several', async () => {
    await library.create();
    await library.create();

    expect((await library.listEntries()).map((it) => it.name)).toEqual([
      'Untitled',
      'Untitled',
    ]);
  });

  it('names imported lyrics after their file, without its extension', async () => {
    const id = await library.import('My Song.txt', { lyrics: 'hello' });

    expect(id).not.toContain('My Song');
    expect(await library.load(id)).toMatchObject({
      lyrics: 'hello',
      name: 'My Song',
    });
  });

  it('keeps the modified time of an imported file', async () => {
    const id = await library.import('My Song.txt', { lyrics: 'hello' }, 1234);

    expect(storage.files.get(id).lastModified).toBe(1234);
    expect((await library.listEntries())[0]).toMatchObject({
      id,
      lastModified: 1234,
    });
  });

  it('imports a plain .txt file as a .lyrics file with the same modified time', async () => {
    const buffers: Buffers = {
      stringToBuffer: (input) => new TextEncoder().encode(input).buffer,
      bufferToString: (input) => new TextDecoder().decode(input),
    };
    const handler = new TextFileHandler(buffers);
    const file = {
      metadata: { path: '/Songs/My Song.txt', name: 'My Song.txt' },
      data: buffers.stringToBuffer('First line\nsecond line'),
      type: 'text/plain',
      lastModified: 1234,
    };
    expect(handler.canHandle(file)).toBe(true);

    const id = await library.import(
      file.metadata.name,
      await handler.load(file),
      file.lastModified,
    );

    expect(id.endsWith('.lyrics')).toBe(true);
    const stored = storage.files.get(id);
    expect(stored.lastModified).toBe(1234);
    // It's a real .lyrics file, not the text it came from.
    const zip = await JSZip.loadAsync(stored.data);
    expect(await zip.file('lyrics.txt').async('string')).toBe(
      'First line\nsecond line',
    );
    expect((await library.listEntries())[0]).toMatchObject({
      id,
      name: 'My Song',
      lastModified: 1234,
    });
  });

  it('searches the full text of the lyrics', async () => {
    library.save('a.lyrics', {
      lyrics: 'First line\nsecond line\nthe needle is here',
    });
    await library.save('b.lyrics', { lyrics: 'nothing to see' });

    const results = await library.search('needle');

    expect(results.map(({ entry }) => entry.id)).toEqual(['a.lyrics']);
    expect(results[0].snippet.text).toBe('the needle is here');
  });

  it('searches the latest version of lyrics that were changed', async () => {
    await library.save('a.lyrics', { lyrics: 'old words' });
    expect(await library.search('new')).toHaveLength(0);

    await library.save('a.lyrics', { lyrics: 'new words' });

    expect(await library.search('new')).toHaveLength(1);
    expect(await library.search('old')).toHaveLength(0);
  });

  it('lists a big library without reading everything at once', async () => {
    for (let i = 0; i < 60; i++) {
      await library.save(`${i}.lyrics`, { lyrics: `words ${i}` });
    }
    let reading = 0;
    let mostReading = 0;
    const read = storage.read.bind(storage);
    jest.spyOn(storage, 'read').mockImplementation(async (id) => {
      mostReading = Math.max(mostReading, ++reading);
      await new Promise((resolve) => setTimeout(resolve, 0));
      reading--;
      return read(id);
    });

    expect(await library.listEntries()).toHaveLength(60);
    expect(mostReading).toBeLessThan(60);
  });

  it('does not search lyrics that were deleted', async () => {
    await library.save('a.lyrics', { lyrics: 'words' });
    await library.listEntries();
    await library.delete('a.lyrics');

    expect(await library.search('words')).toEqual([]);
  });

  it('searches what was last listed, without listing the storage again', async () => {
    await library.save('a.lyrics', { lyrics: 'words' });
    await library.listEntries();
    const list = jest.spyOn(storage, 'list');

    expect(await library.search('words')).toHaveLength(1);
    expect(await library.search('other')).toHaveLength(0);
    expect(list).not.toHaveBeenCalled();
  });

  it('keeps up with its own changes without listing the storage again', async () => {
    await library.save('a.lyrics', { lyrics: 'words' });
    await library.save('b.lyrics', { lyrics: 'old' });
    await library.listEntries();
    const list = jest.spyOn(storage, 'list');

    await library.save('b.lyrics', { lyrics: 'more words' });
    await library.import('c.txt', { lyrics: 'imported words' });
    await library.delete('a.lyrics');

    expect(await library.search('words')).toHaveLength(2);
    expect((await library.listEntries()).map(({ name }) => name)).toEqual([
      'c',
      'more words',
    ]);
    expect(list).not.toHaveBeenCalled();
  });

  it('lists the storage again once told it changed', async () => {
    await library.save('a.lyrics', { lyrics: 'words' });
    await library.listEntries();
    // Like a sync, which writes to the storage directly.
    await storage.write(
      'b.lyrics',
      await new InThreadLyricsCodec().encode({ lyrics: 'synced words' }),
    );
    await storage.delete('a.lyrics');

    library.invalidate();

    expect((await library.listEntries()).map(({ id }) => id)).toEqual([
      'b.lyrics',
    ]);
    expect(
      (await library.search('words')).map(({ entry }) => entry.id),
    ).toEqual(['b.lyrics']);
  });

  it('does not bring back lyrics deleted while listing', async () => {
    await library.save('a.lyrics', { lyrics: 'words' });
    await library.listEntries();
    await library.save('a.lyrics', { lyrics: 'new words' });

    const listing = library.listEntries();
    await library.delete('a.lyrics');

    await listing;
    expect(await library.listEntries()).toEqual([]);
    expect(await library.search('words')).toEqual([]);
  });

  it('deletes every lyric', async () => {
    await library.create('one');
    await library.create('two');

    expect(await library.deleteAll()).toBe(2);
    expect(await library.listEntries()).toEqual([]);
  });

  it('keeps the name an imported file already has', async () => {
    const id = await library.import('Downloads copy.lyrics', {
      lyrics: 'hello',
      name: 'Real Name',
    });

    expect((await library.load(id)).name).toBe('Real Name');
  });

  it('lets imports with the same name coexist', async () => {
    await library.import('Song.lyrics', { lyrics: 'a' });
    await library.import('Song.TXT', { lyrics: 'b' });

    const entries = await library.listEntries();
    expect(entries.map((it) => it.name)).toEqual(['Song', 'Song']);
    expect(new Set(entries.map((it) => it.id)).size).toBe(2);
  });

  it('exports every lyric into one zip, named after its lyrics', async () => {
    const one = await library.import('One.txt', { lyrics: 'first' });
    await library.save('x.lyrics', { lyrics: 'second line' });

    const { data, count } = await library.exportAll();

    expect(count).toBe(2);
    const zip = await JSZip.loadAsync(data);
    expect(Object.keys(zip.files).sort()).toEqual([
      'One.lyrics',
      'second line.lyrics',
    ]);
    // What's in the zip is a normal .lyrics file, so it imports as it is.
    expect(await zip.file('One.lyrics').async('arraybuffer')).toEqual(
      await storage.read(one),
    );
  });

  it('gives exported lyrics with the same name different file names', async () => {
    await library.import('Song.txt', { lyrics: 'a' });
    await library.import('Song.txt', { lyrics: 'b' });

    const { data } = await library.exportAll();

    expect(Object.keys((await JSZip.loadAsync(data)).files).sort()).toEqual([
      'Song 2.lyrics',
      'Song.lyrics',
    ]);
  });

  it('makes exported file names safe, whatever the name', async () => {
    await library.save('a.lyrics', { lyrics: '', name: 'a/b:c?' });
    await library.save('b.lyrics', { lyrics: '', name: '///' });

    const { data } = await library.exportAll();

    expect(Object.keys((await JSZip.loadAsync(data)).files).sort()).toEqual([
      'Untitled.lyrics',
      'abc.lyrics',
    ]);
  });

  it('exports an empty library as an empty zip', async () => {
    const { data, count } = await library.exportAll();

    expect(count).toBe(0);
    expect(Object.keys((await JSZip.loadAsync(data)).files)).toEqual([]);
  });

  it('round-trips lyrics and name', async () => {
    await library.save('Song.lyrics', { lyrics: 'hello', name: 'My Song' });

    expect(await library.load('Song.lyrics')).toMatchObject({
      lyrics: 'hello',
      name: 'My Song',
    });
  });

  it('titles lyrics by their first line when there is no name', async () => {
    await library.save('Song.lyrics', {
      lyrics: '\n\n  first line \n\nsecond line\nthird',
    });

    expect(await library.listEntries()).toEqual([
      {
        id: 'Song.lyrics',
        name: 'first line',
        hasCustomName: false,
        lastModified: 1,
        // The first line is the title, so the preview moves on to the next.
        firstLine: 'second line',
      },
    ]);
  });

  it('previews the first line when the user chose the name', async () => {
    await library.save('Song.lyrics', {
      lyrics: 'first line\nsecond line',
      name: 'Mine',
    });

    expect(await library.listEntries()).toEqual([
      {
        id: 'Song.lyrics',
        name: 'Mine',
        hasCustomName: true,
        lastModified: 1,
        firstLine: 'first line',
      },
    ]);
  });

  it('titles empty, unnamed lyrics Untitled, whatever their id is', async () => {
    await library.save('Song.lyrics', { lyrics: '  \n' });

    expect((await library.listEntries())[0].name).toBe('Untitled');
  });

  it('derives the title again when renamed to empty', async () => {
    await library.save('Song.lyrics', { lyrics: 'a line', name: 'Named' });
    await library.rename('Song.lyrics', '   ');

    const [entry] = await library.listEntries();
    expect(entry.name).toBe('a line');
    expect(entry.hasCustomName).toBe(false);
  });

  it('sorts most recently modified first and refreshes after saves', async () => {
    await library.save('a.lyrics', { lyrics: 'a' });
    await library.save('b.lyrics', { lyrics: 'b' });
    expect((await library.listEntries()).map((e) => e.id)).toEqual([
      'b.lyrics',
      'a.lyrics',
    ]);

    await library.save('a.lyrics', { lyrics: 'a2' });
    const entries = await library.listEntries();
    expect(entries.map((e) => e.id)).toEqual(['a.lyrics', 'b.lyrics']);
    expect(entries[0].name).toBe('a2');
  });

  it('still lists corrupt files so they can be deleted', async () => {
    storage.files.set('bad.lyrics', {
      data: new ArrayBuffer(3),
      lastModified: 5,
    });

    expect(await library.listEntries()).toEqual([
      {
        id: 'bad.lyrics',
        name: 'Untitled',
        hasCustomName: false,
        lastModified: 5,
        firstLine: '',
      },
    ]);
    await library.delete('bad.lyrics');
    expect(await library.listEntries()).toEqual([]);
  });
});
