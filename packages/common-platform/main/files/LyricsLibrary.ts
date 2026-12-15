import { LibraryEntry } from '@lyricistant/common/files/LibraryEntry';
import { LibrarySearchResult } from '@lyricistant/common/files/LibrarySearchResult';
import { DEFAULT_LYRICS_TITLE } from '@lyricistant/common/files/LibraryTitles';
import {
  FileData,
  LYRICS_EXTENSION,
} from '@lyricistant/common-platform/files/Files';
import { LyricsCodec } from '@lyricistant/common-platform/files/LyricsCodec';
import { LyricsStorage } from '@lyricistant/common-platform/files/LyricsStorage';
import JSZip from 'jszip';

// Characters that are illegal in file names on at least one supported OS.
// eslint-disable-next-line no-control-regex
const ILLEGAL_FILE_NAME_CHARS = /[<>:"/\\|?*\u0000-\u001f]/g;

/**
 * @returns A random (version 4) UUID.
 *
 * This isn't `crypto.randomUUID()`, because browsers only provide that to
 * secure contexts. Development builds of the mobile apps load from a plain
 * `http://` address, which isn't one, but `crypto.getRandomValues()` is there.
 */
export const generateUuid = (): string => {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  // The version (4) and the variant (RFC 4122) go in fixed places.
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0'));
  return [
    hex.slice(0, 4),
    hex.slice(4, 6),
    hex.slice(6, 8),
    hex.slice(8, 10),
    hex.slice(10),
  ]
    .map((part) => part.join(''))
    .join('-');
};

/** The longest a file name made from lyrics' name can be, sans extension. */
const MAX_FILE_NAME_LENGTH = 100;

/** How many lyrics are read and indexed at once when refreshing the cache. */
const REFRESH_BATCH_SIZE = 25;

/**
 * Lets everything else waiting to run (e.g., UI events, on platforms where this
 * shares a thread with the UI) go first.
 */
const yieldToEventLoop = (): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, 0));

/**
 * Manages the set of lyrics stored in the app-private {@link LyricsStorage},
 * reusing the existing `.lyrics` file format.
 *
 * What a user sees is the lyrics' name, never the file they're stored in. The
 * files are named with random ids, so naming and storage never get in each
 * other's way: renaming never moves a file, and two lyrics can share a name.
 */
export class LyricsLibrary {
  /**
   * Every lyric's entry. Reading and unzipping every file is the slow part of
   * listing, so this is only redone for lyrics that changed since. The text
   * ready to be searched is kept by the {@link LyricsCodec}, which may be in a
   * worker.
   */
  private entryCache = new Map<string, LibraryEntry>();
  /**
   * Whether the library itself has changed lyrics since the cache was last
   * brought up to date, so it has to be before searching.
   */
  private isCacheStale = true;

  public constructor(
    private storage: LyricsStorage,
    private codec: LyricsCodec,
  ) {}

  /** @returns Every entry, most recently modified first. */
  public listEntries = async (): Promise<LibraryEntry[]> =>
    (await this.refreshCache()).sort((a, b) => b.lastModified - a.lastModified);

  /**
   * Searches the titles and full text of every lyric.
   *
   * Searches happen as the user types, so this searches what was last listed
   * rather than listing the storage again every time, which is slow with
   * thousands of lyrics. It only lists again if lyrics were changed through the
   * library since. Changes made straight to the storage (e.g., by a sync) are
   * picked up the next time the library is listed, which also refreshes what
   * the user sees, so searches always match the list they're searching.
   *
   * @see searchLyrics for how lyrics are matched and ranked.
   */
  public search = async (query: string): Promise<LibrarySearchResult[]> => {
    if (this.isCacheStale) {
      await this.refreshCache();
    }
    return this.codec.search(query);
  };

  /** Brings the cache up to date with the storage, and returns all of it. */
  private refreshCache = async (): Promise<LibraryEntry[]> => {
    const stored = await this.storage.list();
    const ids = new Set(stored.map(({ id }) => id));
    const removed = [...this.entryCache.keys()].filter((id) => !ids.has(id));
    removed.forEach((id) => this.entryCache.delete(id));
    if (removed.length > 0) {
      await this.codec.unindex(removed);
    }

    // Unzipping and indexing is CPU-heavy, so with a big library, do it in
    // batches and let the event loop breathe in between, rather than hogging
    // the thread until every lyric is done.
    const refreshed: LibraryEntry[] = [];
    for (let i = 0; i < stored.length; i += REFRESH_BATCH_SIZE) {
      const batch = stored.slice(i, i + REFRESH_BATCH_SIZE);
      let didWork = false;
      refreshed.push(
        ...(await Promise.all(
          batch.map(async ({ id, lastModified }) => {
            const cached = this.entryCache.get(id);
            if (cached && cached.lastModified === lastModified) {
              return cached;
            }
            didWork = true;
            const entry = await this.toEntry(id, lastModified);
            this.entryCache.set(id, entry);
            return entry;
          }),
        )),
      );
      if (didWork) {
        await yieldToEventLoop();
      }
    }
    this.isCacheStale = false;
    return refreshed;
  };

  /**
   * Creates new lyrics, and returns their id.
   *
   * @param lyrics What's in them to begin with. Empty by default.
   */
  public create = async (lyrics = ''): Promise<string> => {
    const id = this.generateId();
    await this.save(id, { lyrics });
    return id;
  };

  public load = async (id: string): Promise<FileData> =>
    this.codec.decode(await this.storage.read(id));

  /**
   * @param lastModified If given, the lyrics' modified time is set to this (in
   *   ms since the epoch) instead of now, e.g., when restoring an older version.
   */
  public save = async (
    id: string,
    data: FileData,
    lastModified?: number,
  ): Promise<void> => {
    await this.storage.write(id, await this.codec.encode(data), lastModified);
    this.entryCache.delete(id);
    this.isCacheStale = true;
  };

  /**
   * Adds lyrics that came from a file, e.g., a `.txt` or `.lyrics` file the user
   * picked, to the library.
   *
   * @param fileName The name of the file the lyrics came from. It becomes the
   * name of the lyrics, unless they already have one.
   * @param lastModified When the file was last modified, in ms since the epoch,
   * so that the lyrics keep it rather than looking like they were just written.
   * @returns The id of the new lyrics.
   */
  public import = async (
    fileName: string,
    data: FileData,
    lastModified?: number,
  ): Promise<string> => {
    const id = this.generateId();
    const name =
      data.name?.trim() || fileName.replace(/\.(lyrics|txt)$/i, '').trim();
    await this.storage.write(
      id,
      await this.codec.encode({ ...data, name: name || undefined }),
      lastModified,
    );
    this.entryCache.delete(id);
    this.isCacheStale = true;
    return id;
  };

  /**
   * Bundles every lyrics file in the library into a single zip, each named after
   * its lyrics (made unique if two share a name). They're already `.lyrics`
   * files, so they can be imported again as they are.
   *
   * @returns The zip, and how many lyrics are in it.
   */
  public exportAll = async (): Promise<{
    data: ArrayBuffer;
    count: number;
  }> => {
    const entries = await this.listEntries();
    const zip = new JSZip();
    const taken = new Set<string>();
    for (const { id, name, lastModified } of entries) {
      const base = this.toFileName(name);
      let fileName = `${base}${LYRICS_EXTENSION}`;
      for (let i = 2; taken.has(fileName.toLowerCase()); i++) {
        fileName = `${base} ${i}${LYRICS_EXTENSION}`;
      }
      taken.add(fileName.toLowerCase());
      zip.file(fileName, await this.storage.read(id), {
        date: new Date(lastModified),
      });
    }
    return {
      data: await zip.generateAsync({
        type: 'arraybuffer',
        // `.lyrics` files are zips already, so there's nothing left to squeeze.
        compression: 'STORE',
      }),
      count: entries.length,
    };
  };

  /**
   * Sets the name. An empty name clears it, so the title is derived from the
   * lyrics again.
   */
  public rename = async (id: string, name: string): Promise<void> => {
    const data = await this.load(id);
    await this.save(id, { ...data, name: name.trim() || undefined });
  };

  public delete = async (id: string): Promise<void> => {
    await this.storage.delete(id);
    this.entryCache.delete(id);
    await this.codec.unindex([id]);
    this.isCacheStale = true;
  };

  /**
   * Deletes every lyric in the library.
   *
   * @returns How many were deleted.
   */
  public deleteAll = async (): Promise<number> => {
    const stored = await this.storage.list();
    for (const { id } of stored) {
      await this.delete(id);
    }
    return stored.length;
  };

  /** @returns A new, random id. */
  public generateId = (): string => `${generateUuid()}${LYRICS_EXTENSION}`;

  /** Makes a name safe to use as a file name on any supported OS. */
  private toFileName = (name: string): string =>
    name
      .replace(ILLEGAL_FILE_NAME_CHARS, '')
      .trim()
      .slice(0, MAX_FILE_NAME_LENGTH)
      .trim() || DEFAULT_LYRICS_TITLE;

  private toEntry = async (
    id: string,
    lastModified: number,
  ): Promise<LibraryEntry> => {
    let data: ArrayBuffer | undefined;
    try {
      data = await this.storage.read(id);
    } catch {
      // Indexed as corrupt, so it's still listed (and deletable).
    }
    return this.codec.index(id, lastModified, data);
  };
}
