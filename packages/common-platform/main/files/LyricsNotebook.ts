import { PlatformFile } from '@lyricistant/common/files/PlatformFile';
import { NotebookEntry } from '@lyricistant/common/files/NotebookEntry';
import { NotebookSearchResult } from '@lyricistant/common/files/NotebookSearchResult';
import { DEFAULT_LYRICS_TITLE } from '@lyricistant/common/files/NotebookTitles';
import {
  FileData,
  LYRICS_EXTENSION,
  LYRICS_MIME_TYPE,
} from '@lyricistant/common-platform/files/Files';
import { LyricsCodec } from '@lyricistant/common-platform/files/LyricsCodec';
import { LyricsStorage } from '@lyricistant/common-platform/files/LyricsStorage';
import {
  unzipFiles,
  zipFiles,
} from '@lyricistant/common-platform/files/ZipFiles';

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
export class LyricsNotebook {
  /**
   * Every lyric's entry. Reading and unzipping every file is the slow part of
   * listing, so this is only redone for lyrics that changed since. The text
   * ready to be searched is kept by the {@link LyricsCodec}, which may be in a
   * worker.
   */
  private entryCache = new Map<string, NotebookEntry>();
  /**
   * Lyrics changed through the notebook that the cache hasn't caught up with
   * yet: when they were modified, or null if they were deleted. The notebook
   * makes these changes itself, so it knows about them without listing the
   * storage again.
   */
  private pendingChanges = new Map<string, number | null>();
  /**
   * Whether the storage may hold changes the notebook didn't make (e.g., at
   * launch, or after a sync), so it has to be listed again.
   */
  private isStorageStale = true;
  private lastModifiedByNotebook = 0;
  private cacheUpdate: Promise<unknown> = Promise.resolve();

  public constructor(
    private storage: LyricsStorage,
    private codec: LyricsCodec,
  ) {}

  /** @returns Every entry, most recently modified first. */
  public listEntries = async (): Promise<NotebookEntry[]> =>
    (await this.updateCache()).sort((a, b) => b.lastModified - a.lastModified);

  /**
   * Searches the titles and full text of every lyric.
   *
   * Searches happen as the user types, so this searches the cache rather than
   * listing the storage again every time, which is slow with thousands of
   * lyrics.
   *
   * @see searchLyrics for how lyrics are matched and ranked.
   */
  public search = async (query: string): Promise<NotebookSearchResult[]> => {
    await this.updateCache();
    return this.codec.search(query);
  };

  /**
   * Tells the notebook that its storage was changed by something other than
   * the notebook (e.g., a sync), so that it's listed again next time.
   */
  public invalidate = (): void => {
    this.isStorageStale = true;
  };

  /**
   * Brings the cache up to date, and returns all of it. Only one update runs
   * at a time, so that one that's half done is never returned.
   */
  private updateCache = (): Promise<NotebookEntry[]> => {
    const update = this.cacheUpdate.then(async () => {
      // Anything changed while catching up is caught up with too.
      while (this.isStorageStale || this.pendingChanges.size > 0) {
        if (this.isStorageStale) {
          await this.refreshFromStorage();
        } else {
          await this.applyPendingChanges();
        }
      }
      return [...this.entryCache.values()];
    });
    this.cacheUpdate = update.catch((): void => undefined);
    return update;
  };

  private applyPendingChanges = async () => {
    const changes = [...this.pendingChanges];
    this.pendingChanges.clear();
    const deleted = changes
      .filter(([, lastModified]) => lastModified === null)
      .map(([id]) => id);
    deleted.forEach((id) => this.entryCache.delete(id));
    if (deleted.length > 0) {
      await this.codec.unindex(deleted);
    }
    await this.indexInBatches(
      changes.filter(
        (change): change is [string, number] => change[1] !== null,
      ),
    );
  };

  /** Lists the storage, and re-reads every lyric that changed since. */
  private refreshFromStorage = async () => {
    // Listing the storage takes in whatever the notebook changed before now.
    this.isStorageStale = false;
    this.pendingChanges.clear();
    const stored = await this.storage.list();
    const ids = new Set(stored.map(({ id }) => id));
    const removed = [...this.entryCache.keys()].filter((id) => !ids.has(id));
    removed.forEach((id) => this.entryCache.delete(id));
    if (removed.length > 0) {
      await this.codec.unindex(removed);
    }
    await this.indexInBatches(
      stored
        .filter(
          ({ id, lastModified }) =>
            this.entryCache.get(id)?.lastModified !== lastModified,
        )
        .map(({ id, lastModified }) => [id, lastModified]),
    );
  };

  private indexInBatches = async (lyrics: [string, number][]) => {
    // Unzipping and indexing is CPU-heavy, so with a big notebook, do it in
    // batches and let the event loop breathe in between, rather than hogging
    // the thread until every lyric is done.
    for (let i = 0; i < lyrics.length; i += REFRESH_BATCH_SIZE) {
      await Promise.all(
        lyrics
          .slice(i, i + REFRESH_BATCH_SIZE)
          .map(async ([id, lastModified]) => {
            this.entryCache.set(id, await this.toEntry(id, lastModified));
          }),
      );
      await yieldToEventLoop();
    }
  };

  private onWritten = (id: string, lastModified?: number) => {
    // The storage can't say what modified time it gave the file without being
    // listed again, so use the clock. Saves in the same millisecond still
    // need to sort in the order they happened.
    const time =
      lastModified ?? Math.max(Date.now(), this.lastModifiedByNotebook + 1);
    this.lastModifiedByNotebook = Math.max(this.lastModifiedByNotebook, time);
    this.pendingChanges.set(id, time);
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
    this.onWritten(id, lastModified);
  };

  /**
   * Adds lyrics that came from a file, e.g., a `.txt` or `.lyrics` file the user
   * picked, to the notebook.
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
    this.onWritten(id, lastModified);
    return id;
  };

  /**
   * Bundles every lyrics file in the notebook into a single zip, each named after
   * its lyrics (made unique if two share a name). They're already `.lyrics`
   * files, so they can be imported again as they are.
   *
   * @returns The zip, and how many lyrics are in it.
   */
  public archiveAll = async (): Promise<{
    data: ArrayBuffer;
    count: number;
  }> => {
    // Every file is read anyway, so make sure that what's exported is exactly
    // what's stored.
    this.invalidate();
    const entries = await this.listEntries();
    const files: PlatformFile[] = [];
    const taken = new Set<string>();
    for (const { id, name, lastModified } of entries) {
      const base = this.toFileName(name);
      let fileName = `${base}${LYRICS_EXTENSION}`;
      for (let i = 2; taken.has(fileName.toLowerCase()); i++) {
        fileName = `${base} ${i}${LYRICS_EXTENSION}`;
      }
      taken.add(fileName.toLowerCase());
      files.push({
        metadata: { path: fileName },
        data: await this.storage.read(id),
        lastModified,
      });
    }
    return {
      data: await zipFiles(files),
      count: entries.length,
    };
  };

  /**
   * Extracts the lyrics files from a zip made by {@link archiveAll}.
   *
   * @returns The `.lyrics` files in it, or none if the data isn't such a zip
   * (e.g., it's a single `.lyrics` file, which is also a zip).
   */
  public extractAll = async (data: ArrayBuffer): Promise<PlatformFile[]> =>
    (await unzipFiles(data))
      .filter(({ metadata }) =>
        metadata.path.toLowerCase().endsWith(LYRICS_EXTENSION),
      )
      .map((file) => ({
        ...file,
        // Unnamed lyrics were exported under their title, which the user never
        // chose, so the lyrics aren't named after the file.
        metadata: { ...file.metadata, name: '' },
        type: LYRICS_MIME_TYPE,
      }));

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
    this.pendingChanges.set(id, null);
  };

  /**
   * Deletes every lyric in the notebook.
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
  ): Promise<NotebookEntry> => {
    let data: ArrayBuffer | undefined;
    try {
      data = await this.storage.read(id);
    } catch {
      // Indexed as corrupt, so it's still listed (and deletable).
    }
    return this.codec.index(id, lastModified, data);
  };
}
