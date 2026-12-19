import {
  AudioAttachment,
  AudioFile,
} from '@lyricistant/common/files/AudioAttachment';
import { Logger } from '@lyricistant/common/Logger';
import { BinaryFileDataExtension } from '@lyricistant/common-platform/files/extensions/FileDataExtension';

const CURRENT_VERSION = 1;
/** Bytes used at the start of the data to say how long the header is. */
const HEADER_LENGTH_SIZE = 4;

interface Header {
  version: number;
  name: string;
  mimeType: string;
}

const isHeader = (value: unknown): value is Header =>
  value != null &&
  typeof value === 'object' &&
  'version' in value &&
  typeof value.version === 'number' &&
  'name' in value &&
  typeof value.name === 'string' &&
  'mimeType' in value &&
  typeof value.mimeType === 'string';

/**
 * Encodes audio as it's saved in a `.lyrics` file: the length of a JSON header,
 * as a big-endian 32-bit unsigned integer, then that header (with the format's
 * version and the audio's name and mime type), then the audio file's bytes,
 * untouched.
 */
export const encodeAudioAttachment = (audio: AudioFile): ArrayBuffer => {
  const header = new TextEncoder().encode(
    JSON.stringify({
      version: CURRENT_VERSION,
      name: audio.name,
      mimeType: audio.mimeType,
    } satisfies Header),
  );
  const result = new Uint8Array(
    HEADER_LENGTH_SIZE + header.byteLength + audio.data.byteLength,
  );
  new DataView(result.buffer).setUint32(0, header.byteLength);
  result.set(header, HEADER_LENGTH_SIZE);
  result.set(
    new Uint8Array(audio.data),
    HEADER_LENGTH_SIZE + header.byteLength,
  );
  return result.buffer;
};

/**
 * Decodes what {@link encodeAudioAttachment} made.
 *
 * @throws If the data isn't audio in a version that this knows how to read.
 */
export const decodeAudioAttachment = (data: ArrayBuffer): AudioFile => {
  if (data.byteLength < HEADER_LENGTH_SIZE) {
    throw new Error('Audio data is too short to have a header');
  }
  const headerLength = new DataView(data).getUint32(0);
  const audioStart = HEADER_LENGTH_SIZE + headerLength;
  if (audioStart > data.byteLength) {
    throw new Error('Audio header is longer than the data');
  }
  const header: unknown = JSON.parse(
    new TextDecoder().decode(
      new Uint8Array(data, HEADER_LENGTH_SIZE, headerLength),
    ),
  );
  if (!isHeader(header)) {
    throw new Error('Audio header is malformed');
  }
  if (header.version !== CURRENT_VERSION) {
    throw new Error(`Unsupported audio version: ${header.version}`);
  }
  return {
    name: header.name,
    mimeType: header.mimeType,
    data: data.slice(audioStart),
  };
};

/**
 * Keeps an audio file attached to the open lyrics, and saves it in them.
 *
 * Only one can be attached at a time. When none is, nothing is saved, so that
 * removing the audio removes it from the file, too.
 */
export class AudioAttachmentExtension implements BinaryFileDataExtension<'audio'> {
  public readonly key = 'audio' as const;
  public readonly format = 'binary' as const;

  private audio: AudioAttachment | null = null;
  private counter = 0;
  private listeners: Array<
    (audio: AudioAttachment | null, isUserChange: boolean) => void
  > = [];

  public constructor(private logger: Logger) {}

  public serialize = async (): Promise<ArrayBuffer | null> =>
    this.audio ? encodeAudioAttachment(this.audio) : null;

  public deserialize = async (data: ArrayBuffer) => {
    try {
      this.update(decodeAudioAttachment(data), false);
    } catch (e) {
      // Better to open the lyrics without their audio than not at all.
      this.logger.warn('Unable to load attached audio', e);
      this.update(null, false);
    }
  };

  public reset = () => {
    this.update(null, false);
  };

  /** @returns The attached audio, or null if there isn't any. */
  public get = (): AudioAttachment | null => this.audio;

  /** Attaches audio, replacing any that's already attached. */
  public attach = (audio: AudioFile) => {
    this.update(audio, true);
  };

  /** Removes the attached audio, if there is any. */
  public detach = () => {
    this.update(null, true);
  };

  /**
   * Adds a listener that's told whenever the attached audio changes.
   *
   * @param listener Given the new audio, and whether it changed because the
   *   user attached or removed it (as opposed to different lyrics being opened).
   */
  public addChangeListener = (
    listener: (audio: AudioAttachment | null, isUserChange: boolean) => void,
  ) => {
    this.listeners.push(listener);
  };

  private update = (audio: AudioFile | null, isUserChange: boolean) => {
    if (audio == null && this.audio == null) {
      // Opening lyrics without audio, when there wasn't any, changes nothing.
      return;
    }
    this.counter += 1;
    this.audio = audio && { ...audio, id: `${Date.now()}-${this.counter}` };
    this.listeners.forEach((listener) => listener(this.audio, isUserChange));
  };
}
