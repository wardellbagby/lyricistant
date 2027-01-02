import { LYRICS_EXTENSION } from '@lyricistant/common-platform/files/Files';
import { LyricsStorage } from '@lyricistant/common-platform/files/LyricsStorage';

/** A lyrics file as it exists in the remote copy of the notebook. */
export interface RemoteLyrics {
  id: string;
  data: ArrayBuffer;
  /** When this was last written, in ms since the epoch. */
  lastModified: number;
}

/** Everything that changed remotely since a given token. */
export interface RemoteChanges {
  changed: RemoteLyrics[];
  /** The ids of lyrics that were deleted remotely. */
  deleted: string[];
  /** Pass this to the next {@link LyricsRemote.fetchChanges}. */
  token: string | null;
  /**
   * Whether the remote copy started over since last time (e.g., the user reset
   * their iCloud data), so nothing local is in it any more. Everything local
   * is uploaded again.
   */
  reset?: boolean;
}

/**
 * A remote copy of the lyrics notebook, such as an iCloud (CloudKit) database.
 * Implementations hide paging; each call returns the whole result.
 */
export interface LyricsRemote {
  /** Whether syncing can happen right now (e.g., the user is signed in). */
  isAvailable: () => Promise<boolean>;
  /** @param token What the previous call returned, or null to get everything. */
  fetchChanges: (token: string | null) => Promise<RemoteChanges>;
  /**
   * Create or overwrite remote lyrics.
   *
   * @returns The ids that couldn't be saved (e.g., the remote is out of space).
   *   They're tried again next time.
   */
  push: (lyrics: RemoteLyrics[]) => Promise<string[]>;
  /**
   * Delete remote lyrics. Ids that don't exist are ignored.
   *
   * @returns The ids that couldn't be deleted. They're tried again next time.
   */
  remove: (ids: string[]) => Promise<string[]>;
}

/** What {@link LyricsSync} needs to remember between syncs. */
export interface SyncState {
  token: string | null;
  /**
   * For each id, the local `lastModified` the file had when it was last in
   * sync. A file whose current `lastModified` differs has local changes.
   */
  synced: Record<string, number>;
}

export interface SyncStateStore {
  load: () => Promise<SyncState>;
  save: (state: SyncState) => Promise<void>;
}

/**
 * Two-way syncs a {@link LyricsStorage} with a {@link LyricsRemote}.
 *
 * Local changes are found by comparing each file's `lastModified` with what was
 * recorded at the last sync, and local deletions by ids that were synced but
 * are now missing, so nothing needs to hook into the notebook's writes.
 *
 * When both sides changed the same lyrics, the most recently modified wins. The
 * local version is never discarded, though: if it loses, it's kept as a
 * separate "(conflict)" copy.
 *
 * Lyrics that are being edited are left alone ("locked"): a sync that would
 * change one stops, and a later sync finds the same changes again. Otherwise the
 * editor's autosave would overwrite whatever was pulled, and the pull would
 * overwrite what was just typed.
 */
export class LyricsSync {
  private queue: Promise<unknown> = Promise.resolve();
  private storageWrite: Promise<void> = Promise.resolve();

  public constructor(
    private storage: LyricsStorage,
    private remote: LyricsRemote,
    private stateStore: SyncStateStore,
    /** Whether the lyrics with this id are open, and so must not change. */
    private isLocked: (id: string) => boolean = () => false,
  ) {}

  /** @returns Whether syncing can happen right now. */
  public isAvailable = (): Promise<boolean> => this.remote.isAvailable();

  /**
   * @returns A promise that settles once the storage write or delete that's in
   *   progress, if any, is done. Lets something that's about to lock lyrics wait
   *   out a change that was already started on them.
   */
  public whenStorageSettled = (): Promise<void> => this.storageWrite;

  /**
   * Syncs now, after any sync already in progress.
   *
   * @returns Whether anything in local storage changed.
   */
  public sync = (): Promise<boolean> => {
    const result = this.queue.then(this.doSync);
    this.queue = result.catch((): void => undefined);
    return result;
  };

  private doSync = async (): Promise<boolean> => {
    if (!(await this.remote.isAvailable())) {
      return false;
    }
    const state = await this.stateStore.load();
    let changedLocally = false;

    // Pull.
    const localLastModifiedTimes = await this.listById();
    const changes = await this.remote.fetchChanges(state.token);
    const applied: string[] = [];
    let deferredLocked = false;

    const changedIds = [
      ...changes.changed.map(({ id }) => id),
      ...changes.deleted,
    ];
    const isAnyChangeToLockedLyrics = changedIds.some(this.isLocked);
    if (isAnyChangeToLockedLyrics) {
      // Don't save the token, so that these changes are fetched again.
      return false;
    }
    if (changes.reset) {
      state.synced = {};
    }

    for (const remote of changes.changed) {
      const localLastModified = localLastModifiedTimes.get(remote.id);
      const hasLocalChanges =
        localLastModified !== undefined &&
        localLastModified !== state.synced[remote.id];

      if (localLastModified === remote.lastModified) {
        // This is what's already here, e.g., the remote handing back what this
        // device just uploaded. Writing it again would only bump its time.
        continue;
      }
      if (hasLocalChanges && remote.lastModified <= localLastModified) {
        continue; // Local is newer, so it gets pushed below.
      }
      const localData = hasLocalChanges
        ? await this.storage.read(remote.id)
        : undefined;
      // Lyrics can be opened while the pull is underway, so check again. Nothing
      // is awaited between this and starting the writes.
      if (this.isLocked(remote.id)) {
        deferredLocked = true;
        continue;
      }
      const writes = [
        this.storage.write(remote.id, remote.data, remote.lastModified),
      ];
      if (hasLocalChanges) {
        const copyId = conflictId(remote.id, localLastModifiedTimes);
        writes.push(this.storage.write(copyId, localData, localLastModified));
        localLastModifiedTimes.set(copyId, localLastModified);
        applied.push(copyId);
      }
      await this.track(Promise.all(writes));
      applied.push(remote.id);
      changedLocally = true;
    }

    for (const id of changes.deleted) {
      if (this.isLocked(id)) {
        deferredLocked = true;
        continue;
      }
      const localLastModified = localLastModifiedTimes.get(id);
      if (
        localLastModified !== undefined &&
        localLastModified === state.synced[id]
      ) {
        await this.track(this.storage.delete(id));
        localLastModifiedTimes.delete(id);
        changedLocally = true;
      }
      // If it has local changes, forget it was synced so it's pushed again.
      delete state.synced[id];
    }

    // Written files have new modified times; record them as in sync. A
    // conflict copy is deliberately left out so that it's pushed.
    const afterPull = await this.listById();
    applied
      .filter((id) => !id.includes(CONFLICT_MARKER))
      .forEach((id) => {
        const modified = afterPull.get(id);
        if (modified !== undefined) {
          state.synced[id] = modified;
        }
      });
    if (!deferredLocked) {
      // Otherwise the token isn't saved, so that what was skipped is fetched again.
      state.token = changes.token;
    }
    await this.stateStore.save(state);

    // Push.
    const toPush = [...afterPull.entries()].filter(
      ([id, modified]) => state.synced[id] !== modified && !this.isLocked(id),
    );
    if (toPush.length > 0) {
      const failed = new Set(
        await this.remote.push(
          await Promise.all(
            toPush.map(async ([id, lastModified]) => ({
              id,
              lastModified,
              data: await this.storage.read(id),
            })),
          ),
        ),
      );
      toPush
        .filter(([id]) => !failed.has(id))
        .forEach(([id, modified]) => (state.synced[id] = modified));
    }
    const removed = Object.keys(state.synced).filter(
      (id) => !afterPull.has(id),
    );
    if (removed.length > 0) {
      const failed = new Set(await this.remote.remove(removed));
      removed
        .filter((id) => !failed.has(id))
        .forEach((id) => delete state.synced[id]);
    }
    await this.stateStore.save(state);

    return changedLocally;
  };

  private track = <T>(write: Promise<T>): Promise<T> => {
    this.storageWrite = write.then(
      (): void => undefined,
      (): void => undefined,
    );
    return write;
  };

  private listById = async (): Promise<Map<string, number>> =>
    new Map(
      (await this.storage.list()).map(({ id, lastModified }) => [
        id,
        lastModified,
      ]),
    );
}

const CONFLICT_MARKER = ' (conflict';

const conflictId = (id: string, taken: Map<string, number>): string => {
  const base = id.endsWith(LYRICS_EXTENSION)
    ? id.slice(0, -LYRICS_EXTENSION.length)
    : id;
  let candidate = `${base}${CONFLICT_MARKER})${LYRICS_EXTENSION}`;
  for (let n = 2; taken.has(candidate); n++) {
    candidate = `${base}${CONFLICT_MARKER} ${n})${LYRICS_EXTENSION}`;
  }
  return candidate;
};
