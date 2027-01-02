import { LyricsNotebook } from '@lyricistant/common-platform/files/LyricsNotebook';

/** The parts of a {@link LyricsNotebook} that change what's stored in it. */
export interface NotebookMutator {
  create: LyricsNotebook['create'];
  save: LyricsNotebook['save'];
  import: LyricsNotebook['import'];
  rename: LyricsNotebook['rename'];
  delete: LyricsNotebook['delete'];
  deleteAll: LyricsNotebook['deleteAll'];
}

/**
 * The only way to change the lyrics stored in the notebook. Changes run one at
 * a time, in the order they were asked for.
 *
 * Encoding and writing lyrics is asynchronous, so two autosaves that overlap
 * could finish out of order and leave an older version on disk. Nothing else
 * holds the notebook's {@link NotebookMutator}, so nothing can write outside of
 * the queue.
 */
export class NotebookWriter {
  private readonly pending: Array<() => Promise<void>> = [];
  private isDraining = false;
  private readonly mutator: NotebookMutator;

  public constructor(lyricsNotebook: LyricsNotebook) {
    this.mutator = {
      create: (...args) => lyricsNotebook.create(...args),
      save: (...args) => lyricsNotebook.save(...args),
      import: (...args) => lyricsNotebook.import(...args),
      rename: (...args) => lyricsNotebook.rename(...args),
      delete: (...args) => lyricsNotebook.delete(...args),
      deleteAll: (...args) => lyricsNotebook.deleteAll(...args),
    };
  }

  /**
   * Waits for every change asked for before this one, then runs it.
   *
   * @param write Reads whatever state it depends on when it runs, rather than
   *   when it was asked for, since that may be a lot later.
   * @returns What {@link write} returned, or rejects with what it threw. A change
   *   that fails doesn't stop the ones behind it.
   */
  public run = <T>(
    write: (notebook: NotebookMutator) => Promise<T>,
  ): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      this.pending.push(async () => {
        try {
          resolve(await write(this.mutator));
        } catch (e) {
          reject(e);
        }
      });
      void this.drain();
    });

  public create: NotebookMutator['create'] = (...args) =>
    this.run((notebook) => notebook.create(...args));

  public import: NotebookMutator['import'] = (...args) =>
    this.run((notebook) => notebook.import(...args));

  public rename: NotebookMutator['rename'] = (...args) =>
    this.run((notebook) => notebook.rename(...args));

  public delete: NotebookMutator['delete'] = (...args) =>
    this.run((notebook) => notebook.delete(...args));

  public deleteAll: NotebookMutator['deleteAll'] = (...args) =>
    this.run((notebook) => notebook.deleteAll(...args));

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
