import { FileSystem } from '@electron-app/wrappers/FileSystem';
import { LYRICS_EXTENSION } from '@lyricistant/common-platform/files/Files';
import {
  LyricsStorage,
  StoredLyrics,
} from '@lyricistant/common-platform/files/LyricsStorage';

/** Stores lyrics as plain `.lyrics` files in `<userData>/lyrics`. */
export class ElectronLyricsStorage implements LyricsStorage {
  private readonly directory = this.fs.resolve(
    this.fs.getDataDirectory('userData'),
    'lyrics',
  );

  public constructor(private fs: FileSystem) {}

  public list = async (): Promise<StoredLyrics[]> => {
    await this.fs.mkdir(this.directory, { recursive: true });
    const names = (await this.fs.readdir(this.directory)).filter((name) =>
      name.endsWith(LYRICS_EXTENSION),
    );
    return Promise.all(
      names.map(async (id) => ({
        id,
        lastModified: (await this.fs.stat(this.pathOf(id))).mtimeMs,
      })),
    );
  };

  public read = async (id: string): Promise<ArrayBuffer> => {
    const buffer = await this.fs.readFile(this.pathOf(id));
    return buffer.buffer.slice(
      buffer.byteOffset,
      buffer.byteOffset + buffer.byteLength,
    ) as ArrayBuffer;
  };

  public write = async (
    id: string,
    data: ArrayBuffer,
    lastModified?: number,
  ): Promise<void> => {
    await this.fs.mkdir(this.directory, { recursive: true });
    // Write to a temp file first so a crash can't leave a half-written file.
    const target = this.pathOf(id);
    const temp = `${target}.tmp`;
    await this.fs.writeFile(temp, Buffer.from(data));
    if (lastModified !== undefined) {
      const time = new Date(lastModified);
      await this.fs.utimes(temp, time, time);
    }
    await this.fs.rename(temp, target);
  };

  public delete = async (id: string): Promise<void> => {
    try {
      await this.fs.unlink(this.pathOf(id));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw e;
      }
    }
  };

  private pathOf = (id: string) => {
    const resolved = this.fs.resolve(this.directory, id);
    // Guard against ids that try to escape the lyrics directory.
    if (!resolved.startsWith(this.directory)) {
      throw new Error(`Invalid lyrics id: ${id}`);
    }
    return resolved;
  };
}
