import {
  LyricsStorage,
  StoredLyrics,
} from '@lyricistant/common-platform/files/LyricsStorage';

export class ScreenshotterLyricsStorage implements LyricsStorage {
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

  public write = async (
    id: string,
    data: ArrayBuffer,
    lastModified?: number,
  ): Promise<void> => {
    this.files.set(id, {
      data: data.slice(0),
      lastModified: lastModified ?? Date.now(),
    });
  };

  public delete = async (id: string): Promise<void> => {
    this.files.delete(id);
  };
}
