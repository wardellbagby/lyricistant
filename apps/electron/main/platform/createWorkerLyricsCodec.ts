import { Worker } from 'worker_threads';
import { LyricsCodec } from '@lyricistant/common-platform/files/LyricsCodec';
import { wrap } from 'comlink';
import nodeEndpoint from 'comlink/dist/umd/node-adapter';

/**
 * Starts a worker thread that does the CPU-heavy work of lyrics (zipping,
 * unzipping, indexing and searching), so that it doesn't block the main
 * process, which every window has to wait on.
 *
 * Comlink makes calls to it look like calls to any other {@link LyricsCodec}.
 */
export const createWorkerLyricsCodec = (): LyricsCodec => {
  const worker = new Worker(
    new URL('./lyrics-codec-worker.ts', process.env.IMPORT_META_URL),
  );
  // Don't keep the app alive just for this.
  worker.unref();
  return wrap<LyricsCodec>(nodeEndpoint(worker));
};
