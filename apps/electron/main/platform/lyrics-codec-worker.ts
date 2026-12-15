import { parentPort } from 'worker_threads';
import { InThreadLyricsCodec } from '@lyricistant/common-platform/files/LyricsCodec';
import { expose } from 'comlink';
import nodeEndpoint from 'comlink/dist/umd/node-adapter';

// Kept apart from where it's used so that this is all that gets bundled into
// the worker.
expose(new InThreadLyricsCodec(), nodeEndpoint(parentPort));
