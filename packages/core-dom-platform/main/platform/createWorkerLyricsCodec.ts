import { LyricsCodec } from '@lyricistant/common-platform/files/LyricsCodec';
import { wrap } from 'comlink';

/**
 * Starts a Web Worker that does the CPU-heavy work of lyrics (zipping,
 * unzipping, indexing and searching), so that it doesn't take time away from
 * the UI on platforms where the rest of the platform shares its thread.
 *
 * Comlink makes calls to it look like calls to any other {@link LyricsCodec}.
 */
export const createWorkerLyricsCodec = (): LyricsCodec =>
  wrap<LyricsCodec>(
    new Worker(
      // See the explanation for this in the rhyme-generator package.
      new URL(
        './lyrics-codec-worker.ts',
        process.env.IMPORT_META_URL || 'file:///fake/location',
      ),
      { name: 'lyrics-codec' },
    ),
  );
