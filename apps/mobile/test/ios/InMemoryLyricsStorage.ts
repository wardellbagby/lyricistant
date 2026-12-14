import {
  LyricsStorage,
  StoredLyrics,
} from '@lyricistant/common-platform/files/LyricsStorage';

/**
 * Keeps lyrics in memory, so they're gone when the page reloads.
 *
 * Only the iOS UI tests use this: they run the app in a plain browser, where
 * the native storage doesn't exist, and a notebook that lasts one page load is
 * all they need.
 */
export class InMemoryLyricsStorage implements LyricsStorage {
  private files = new Map<
    string,
    { data: ArrayBuffer; lastModified: number }
  >();

  public list = async (): Promise<StoredLyrics[]> =>
    [...this.files.entries()].map(([id, { lastModified }]) => ({
      id,
      lastModified,
    }));

  public read = async (id: string): Promise<ArrayBuffer> => {
    const file = this.files.get(id);
    if (!file) {
      throw new Error(`There are no lyrics stored as ${id}`);
    }
    return file.data.slice(0);
  };

  public write = async (id: string, data: ArrayBuffer): Promise<void> => {
    this.files.set(id, { data: data.slice(0), lastModified: Date.now() });
  };

  public delete = async (id: string): Promise<void> => {
    this.files.delete(id);
  };
}
