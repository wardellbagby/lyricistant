import {
  LyricsStorage,
  StoredLyrics,
} from '@lyricistant/common-platform/files/LyricsStorage';

/**
 * The storage for platforms that don't have the notebook (see
 * `UiConfig.showNotebook`), because they can't keep lyrics safe: it never holds
 * anything, and refuses to be written to.
 */
export class UnsupportedLyricsStorage implements LyricsStorage {
  public list = async (): Promise<StoredLyrics[]> => [];

  public read = async (id: string): Promise<ArrayBuffer> => {
    throw new Error(`There is no notebook to read ${id} from.`);
  };

  public write = async (id: string): Promise<void> => {
    throw new Error(`There is no notebook to write ${id} to.`);
  };

  public delete = async (): Promise<void> => undefined;
}
