import expect from 'expect';
import JSZip from 'jszip';
import { Buffers } from '@lyricistant/common-platform/files/Buffers';
import { TextFileHandler } from '@lyricistant/common-platform/files/handlers/TextFileHandler';
import { LyricistantFileHandler } from '@lyricistant/common-platform/files/handlers/LyricistantFileHandler';
import { InThreadLyricsCodec } from '@lyricistant/common-platform/files/LyricsCodec';
import {
  generateUuid,
  LyricsNotebook,
} from '@lyricistant/common-platform/files/LyricsNotebook';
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

describe('LyricsNotebook', () => {
  let storage: InMemoryStorage;
  let notebook: LyricsNotebook;

  beforeEach(() => {
    process.env.APP_VERSION = '0.0.0';
    storage = new InMemoryStorage();
    notebook = new LyricsNotebook(storage, new InThreadLyricsCodec());
  });

  it('stores lyrics under random ids, not names', async () => {
    const first = await notebook.create();
    const second = await notebook.create();

    expect(first).toMatch(/^[0-9a-f-]{36}\.lyrics$/);
    expect(second).not.toBe(first);
    expect(await notebook.listEntries()).toHaveLength(2);
  });

  it('titles new, empty lyrics Untitled, even when there are several', async () => {
    await notebook.create();
    await notebook.create();

    expect((await notebook.listEntries()).map((it) => it.name)).toEqual([
      'Untitled',
      'Untitled',
    ]);
  });

  it('names imported lyrics after their file, without its extension', async () => {
    const id = await notebook.import('My Song.txt', { lyrics: 'hello' });

    expect(id).not.toContain('My Song');
    expect(await notebook.load(id)).toMatchObject({
      lyrics: 'hello',
      name: 'My Song',
    });
  });

  it('keeps the modified time of an imported file', async () => {
    const id = await notebook.import('My Song.txt', { lyrics: 'hello' }, 1234);

    expect(storage.files.get(id).lastModified).toBe(1234);
    expect((await notebook.listEntries())[0]).toMatchObject({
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

    const id = await notebook.import(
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
    expect((await notebook.listEntries())[0]).toMatchObject({
      id,
      name: 'My Song',
      lastModified: 1234,
    });
  });

  it('searches the full text of the lyrics', async () => {
    notebook.save('a.lyrics', {
      lyrics: 'First line\nsecond line\nthe needle is here',
    });
    await notebook.save('b.lyrics', { lyrics: 'nothing to see' });

    const results = await notebook.search('needle');

    expect(results.map(({ entry }) => entry.id)).toEqual(['a.lyrics']);
    expect(results[0].snippet.text).toBe('the needle is here');
  });

  it('searches the latest version of lyrics that were changed', async () => {
    await notebook.save('a.lyrics', { lyrics: 'old words' });
    expect(await notebook.search('new')).toHaveLength(0);

    await notebook.save('a.lyrics', { lyrics: 'new words' });

    expect(await notebook.search('new')).toHaveLength(1);
    expect(await notebook.search('old')).toHaveLength(0);
  });

  it('lists a big notebook without reading everything at once', async () => {
    for (let i = 0; i < 60; i++) {
      await notebook.save(`${i}.lyrics`, { lyrics: `words ${i}` });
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

    expect(await notebook.listEntries()).toHaveLength(60);
    expect(mostReading).toBeLessThan(60);
  });

  it('does not search lyrics that were deleted', async () => {
    await notebook.save('a.lyrics', { lyrics: 'words' });
    await notebook.listEntries();
    await notebook.delete('a.lyrics');

    expect(await notebook.search('words')).toEqual([]);
  });

  it('searches what was last listed, without listing the storage again', async () => {
    await notebook.save('a.lyrics', { lyrics: 'words' });
    await notebook.listEntries();
    const list = jest.spyOn(storage, 'list');

    expect(await notebook.search('words')).toHaveLength(1);
    expect(await notebook.search('other')).toHaveLength(0);
    expect(list).not.toHaveBeenCalled();
  });

  it('keeps up with its own changes without listing the storage again', async () => {
    await notebook.save('a.lyrics', { lyrics: 'words' });
    await notebook.save('b.lyrics', { lyrics: 'old' });
    await notebook.listEntries();
    const list = jest.spyOn(storage, 'list');

    await notebook.save('b.lyrics', { lyrics: 'more words' });
    await notebook.import('c.txt', { lyrics: 'imported words' });
    await notebook.delete('a.lyrics');

    expect(await notebook.search('words')).toHaveLength(2);
    expect((await notebook.listEntries()).map(({ name }) => name)).toEqual([
      'c',
      'more words',
    ]);
    expect(list).not.toHaveBeenCalled();
  });

  it('lists the storage again once told it changed', async () => {
    await notebook.save('a.lyrics', { lyrics: 'words' });
    await notebook.listEntries();
    // Like a sync, which writes to the storage directly.
    await storage.write(
      'b.lyrics',
      await new InThreadLyricsCodec().encode({ lyrics: 'synced words' }),
    );
    await storage.delete('a.lyrics');

    notebook.invalidate();

    expect((await notebook.listEntries()).map(({ id }) => id)).toEqual([
      'b.lyrics',
    ]);
    expect(
      (await notebook.search('words')).map(({ entry }) => entry.id),
    ).toEqual(['b.lyrics']);
  });

  it('does not bring back lyrics deleted while listing', async () => {
    await notebook.save('a.lyrics', { lyrics: 'words' });
    await notebook.listEntries();
    await notebook.save('a.lyrics', { lyrics: 'new words' });

    const listing = notebook.listEntries();
    await notebook.delete('a.lyrics');

    await listing;
    expect(await notebook.listEntries()).toEqual([]);
    expect(await notebook.search('words')).toEqual([]);
  });

  it('deletes every lyric', async () => {
    await notebook.create('one');
    await notebook.create('two');

    expect(await notebook.deleteAll()).toBe(2);
    expect(await notebook.listEntries()).toEqual([]);
  });

  it('keeps the name an imported file already has', async () => {
    const id = await notebook.import('Downloads copy.lyrics', {
      lyrics: 'hello',
      name: 'Real Name',
    });

    expect((await notebook.load(id)).name).toBe('Real Name');
  });

  it('lets imports with the same name coexist', async () => {
    await notebook.import('Song.lyrics', { lyrics: 'a' });
    await notebook.import('Song.TXT', { lyrics: 'b' });

    const entries = await notebook.listEntries();
    expect(entries.map((it) => it.name)).toEqual(['Song', 'Song']);
    expect(new Set(entries.map((it) => it.id)).size).toBe(2);
  });

  it('archives every lyric into one zip, named after its lyrics', async () => {
    const one = await notebook.import('One.txt', { lyrics: 'first' });
    await notebook.save('x.lyrics', { lyrics: 'second line' });

    const { data, count } = await notebook.archiveAll();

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

  it('gives archived lyrics with the same name different file names', async () => {
    await notebook.import('Song.txt', { lyrics: 'a' });
    await notebook.import('Song.txt', { lyrics: 'b' });

    const { data } = await notebook.archiveAll();

    expect(Object.keys((await JSZip.loadAsync(data)).files).sort()).toEqual([
      'Song 2.lyrics',
      'Song.lyrics',
    ]);
  });

  it('makes archived file names safe, whatever the name', async () => {
    await notebook.save('a.lyrics', { lyrics: '', name: 'a/b:c?' });
    await notebook.save('b.lyrics', { lyrics: '', name: '///' });

    const { data } = await notebook.archiveAll();

    expect(Object.keys((await JSZip.loadAsync(data)).files).sort()).toEqual([
      'Untitled.lyrics',
      'abc.lyrics',
    ]);
  });

  it('archives an empty notebook as an empty zip', async () => {
    const { data, count } = await notebook.archiveAll();

    expect(count).toBe(0);
    expect(Object.keys((await JSZip.loadAsync(data)).files)).toEqual([]);
  });

  describe('extracting an archive', () => {
    const handler = new LyricistantFileHandler(new InThreadLyricsCodec());

    it('gives back every lyric, with its modified time', async () => {
      const time = Date.UTC(2024, 5, 1, 12, 30, 10);
      await notebook.save('a.lyrics', { lyrics: 'a', name: 'Song' }, time);
      await notebook.save('b.lyrics', { lyrics: 'first line' }, time);
      const { data } = await notebook.archiveAll();

      const unpacked = await notebook.extractAll(data);

      const loaded = await Promise.all(
        unpacked.map((file) => handler.load(file)),
      );
      expect(loaded).toHaveLength(2);
      expect(loaded).toContainEqual(
        expect.objectContaining({ lyrics: 'a', name: 'Song' }),
      );
      expect(
        loaded.find((it) => it.lyrics === 'first line'),
      ).not.toHaveProperty('name');
      expect(unpacked.map((file) => file.lastModified)).toEqual([time, time]);
      // Otherwise, unnamed lyrics would be named after their title.
      expect(unpacked.map((file) => file.metadata.name)).toEqual(['', '']);
    });

    it('finds lyrics in a zip that was unpacked and zipped again', async () => {
      const zip = new JSZip();
      zip.file('Notebook/Song.lyrics', 'lyrics');
      zip.file('Notebook/notes.txt', 'notes');
      zip.file('__MACOSX/Notebook/._Song.lyrics', 'metadata');

      const unpacked = await notebook.extractAll(
        await zip.generateAsync({ type: 'arraybuffer' }),
      );

      expect(unpacked.map((file) => file.metadata.path)).toEqual([
        'Notebook/Song.lyrics',
      ]);
    });

    it('finds nothing in anything else', async () => {
      const lyricsFile = await new InThreadLyricsCodec().encode({
        lyrics: 'hello',
      });

      expect(await notebook.extractAll(lyricsFile)).toEqual([]);
      expect(await notebook.extractAll(new ArrayBuffer(0))).toEqual([]);
    });
  });

  it('round-trips lyrics and name', async () => {
    await notebook.save('Song.lyrics', { lyrics: 'hello', name: 'My Song' });

    expect(await notebook.load('Song.lyrics')).toMatchObject({
      lyrics: 'hello',
      name: 'My Song',
    });
  });

  it('titles lyrics by their first line when there is no name', async () => {
    await notebook.save('Song.lyrics', {
      lyrics: '\n\n  first line \n\nsecond line\nthird',
    });

    expect(await notebook.listEntries()).toEqual([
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
    await notebook.save('Song.lyrics', {
      lyrics: 'first line\nsecond line',
      name: 'Mine',
    });

    expect(await notebook.listEntries()).toEqual([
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
    await notebook.save('Song.lyrics', { lyrics: '  \n' });

    expect((await notebook.listEntries())[0].name).toBe('Untitled');
  });

  it('derives the title again when renamed to empty', async () => {
    await notebook.save('Song.lyrics', { lyrics: 'a line', name: 'Named' });
    await notebook.rename('Song.lyrics', '   ');

    const [entry] = await notebook.listEntries();
    expect(entry.name).toBe('a line');
    expect(entry.hasCustomName).toBe(false);
  });

  it('sorts most recently modified first and refreshes after saves', async () => {
    await notebook.save('a.lyrics', { lyrics: 'a' });
    await notebook.save('b.lyrics', { lyrics: 'b' });
    expect((await notebook.listEntries()).map((e) => e.id)).toEqual([
      'b.lyrics',
      'a.lyrics',
    ]);

    await notebook.save('a.lyrics', { lyrics: 'a2' });
    const entries = await notebook.listEntries();
    expect(entries.map((e) => e.id)).toEqual(['a.lyrics', 'b.lyrics']);
    expect(entries[0].name).toBe('a2');
  });

  it('still lists corrupt files so they can be deleted', async () => {
    storage.files.set('bad.lyrics', {
      data: new ArrayBuffer(3),
      lastModified: 5,
    });

    expect(await notebook.listEntries()).toEqual([
      {
        id: 'bad.lyrics',
        name: 'Untitled',
        hasCustomName: false,
        lastModified: 5,
        firstLine: '',
      },
    ]);
    await notebook.delete('bad.lyrics');
    expect(await notebook.listEntries()).toEqual([]);
  });
});
