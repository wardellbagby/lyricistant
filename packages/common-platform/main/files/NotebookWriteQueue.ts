import { LyricsNotebook } from '@lyricistant/common-platform/files/LyricsNotebook';

/** The parts of a {@link LyricsNotebook} that change what's stored in it. */
export interface NotebookWrites {
  save: LyricsNotebook['save'];
  delete: LyricsNotebook['delete'];
}

/**
 * Runs changes to the notebook's stored lyrics one at a time, in the order they
 * were asked for.
 *
 * Encoding and writing lyrics is asynchronous, so two autosaves that overlap
 * could finish out of order and leave an older version on disk. The only way to
 * get at {@link NotebookWrites} is through {@link run}, so nothing can write
 * outside of the queue.
 */
export class NotebookWriteQueue {
  private readonly pending: Array<() => Promise<void>> = [];
  private isDraining = false;
  private readonly writes: NotebookWrites;

  public constructor(lyricsNotebook: LyricsNotebook) {
    this.writes = {
      save: (...args) => lyricsNotebook.save(...args),
      delete: (...args) => lyricsNotebook.delete(...args),
    };
  }

  /**
   * Waits for every write asked for before this one, then runs it.
   *
   * @param write Reads whatever state it depends on when it runs, rather than
   *   when it was asked for, since that may be a lot later.
   * @returns What {@link write} returned, or rejects with what it threw. A write
   *   that fails doesn't stop the ones behind it.
   */
  public run = <T>(
    write: (notebook: NotebookWrites) => Promise<T>,
  ): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      this.pending.push(async () => {
        try {
          resolve(await write(this.writes));
        } catch (e) {
          reject(e);
        }
      });
      void this.drain();
    });

  private drain = async () => {
    if (this.isDraining) {
      return;
    }
    this.isDraining = true;
    while (this.pending.length > 0) {
      await this.pending.shift()();
    }
    this.isDraining = false;
  };
}
