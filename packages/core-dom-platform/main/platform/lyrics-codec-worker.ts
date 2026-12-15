import { InThreadLyricsCodec } from '@lyricistant/common-platform/files/LyricsCodec';
import { expose } from 'comlink';

// Kept apart from where it's used so that this is all that gets bundled into
// the worker.
expose(new InThreadLyricsCodec());
