import { LibraryEntry } from '@lyricistant/common/files/LibraryEntry';
import { LibrarySearchResult } from '@lyricistant/common/files/LibrarySearchResult';
import {
  DEFAULT_LYRICS_TITLE,
  getLyricsPreview,
  getLyricsTitle,
} from '@lyricistant/common/files/LibraryTitles';
import {
  FileData,
  LYRICS_EXTENSION,
} from '@lyricistant/common-platform/files/Files';
import {
  SearchableLyrics,
  searchLyrics,
  toSearchableLyrics,
} from '@lyricistant/common-platform/files/LibrarySearch';
import { LyricistantFileHandler } from '@lyricistant/common-platform/files/handlers/LyricistantFileHandler';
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
   * Every lyric's entry, and its text ready to be searched. Reading and
   * unzipping every file is the slow part of listing, so this is only redone
   * for lyrics that changed since.
   */
  private entryCache = new Map<string, SearchableLyrics>();
  /**
   * Whether the library itself has changed lyrics since the cache was last
   * brought up to date, so it has to be before searching.
   */
  private isCacheStale = true;

  public constructor(
    private storage: LyricsStorage,
    private handler: LyricistantFileHandler,
  ) {}

  /** @returns Every entry, most recently modified first. */
  public listEntries = async (): Promise<LibraryEntry[]> =>
    (await this.refreshCache())
      .map(({ entry }) => entry)
      .sort((a, b) => b.lastModified - a.lastModified);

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
  public search = async (query: string): Promise<LibrarySearchResult[]> =>
    searchLyrics(
      query,
      this.isCacheStale
        ? await this.refreshCache()
        : [...this.entryCache.values()],
    );

  /** Brings the cache up to date with the storage, and returns all of it. */
  private refreshCache = async (): Promise<SearchableLyrics[]> => {
    const stored = await this.storage.list();
    const ids = new Set(stored.map(({ id }) => id));
    [...this.entryCache.keys()]
      .filter((id) => !ids.has(id))
      .forEach((id) => this.entryCache.delete(id));

    const refreshed = await Promise.all(
      stored.map(async ({ id, lastModified }) => {
        const cached = this.entryCache.get(id);
        if (cached && cached.entry.lastModified === lastModified) {
          return cached;
        }
        const searchable = await this.toSearchable(id, lastModified);
        this.entryCache.set(id, searchable);
        return searchable;
      }),
    );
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
    this.handler.load({
      metadata: { path: id, name: id },
      data: await this.storage.read(id),
      type: 'application/zip',
    });

  public save = async (id: string, data: FileData): Promise<void> => {
    await this.storage.write(id, await this.handler.create(data));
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
      await this.handler.create({ ...data, name: name || undefined }),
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

  private toSearchable = async (
    id: string,
    lastModified: number,
  ): Promise<SearchableLyrics> => {
    try {
      const data = await this.load(id);
      const hasCustomName = !!data.name?.trim();
      return toSearchableLyrics(
        {
          id,
          lastModified,
          name: getLyricsTitle(data.lyrics, data.name),
          hasCustomName,
          firstLine: getLyricsPreview(data.lyrics, hasCustomName),
        },
        data.lyrics,
      );
    } catch {
      // A corrupt file should still be listed (and deletable).
      return toSearchableLyrics(
        {
          id,
          lastModified,
          name: DEFAULT_LYRICS_TITLE,
          hasCustomName: false,
          firstLine: '',
        },
        '',
      );
    }
  };
}
