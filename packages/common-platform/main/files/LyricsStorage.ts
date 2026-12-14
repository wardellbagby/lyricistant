/** Describes a single lyrics file that exists in a {@link LyricsStorage}. */
export interface StoredLyrics {
  /**
   * The unique file name of the lyrics within the storage, e.g.
   * "7a1f6c9e-2d4b-4c8a-9b3e-5f0d1a2b3c4d.lyrics". It only identifies the file; the
   * name a user sees is stored inside it.
   */
  id: string;
  /** When this file was last written to, in milliseconds since the epoch. */
  lastModified: number;
}

/**
 * A flat, app-private store of raw `.lyrics` file bytes. This is the only part
 * of the lyrics library that is platform-specific; everything else lives in
 * {@link LyricsLibrary}.
 *
 * Implementations must keep their data in a location that persists across app
 * launches and, where the OS supports it, is included in the OS's app data
 * backups.
 */
export interface LyricsStorage {
  /** List every lyrics file in the storage, in no particular order. */
  list: () => Promise<StoredLyrics[]>;
  /** Read the bytes of an existing file. Rejects if it doesn't exist. */
  read: (id: string) => Promise<ArrayBuffer>;
  /** Create or atomically replace the file with the given id. */
  write: (id: string, data: ArrayBuffer) => Promise<void>;
  /** Delete the file. Resolves if the file didn't exist. */
  delete: (id: string) => Promise<void>;
}
