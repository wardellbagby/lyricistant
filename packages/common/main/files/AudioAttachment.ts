/** An audio file attached to lyrics, so that it can be played alongside them. */
export interface AudioAttachment {
  /**
   * Changes whenever a different audio file is attached, so that the renderer
   * can tell a new file apart from the same one being sent again.
   */
  id: string;
  /** The name of the file the audio came from, e.g. "Demo.mp3". */
  name: string;
  /** The audio's mime type, e.g. "audio/mpeg". */
  mimeType: string;
  /** The audio file's bytes. */
  data: ArrayBuffer;
}

/** An audio file, as the user picked it, before it's attached to lyrics. */
export type AudioFile = Omit<AudioAttachment, 'id'>;

/** File extensions of the audio that can be attached to lyrics. */
export const SUPPORTED_AUDIO_EXTENSIONS = ['.mp3', '.wav'];

const MIME_TYPES_BY_EXTENSION: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
};

/** Mime types of the audio that can be attached to lyrics. */
export const SUPPORTED_AUDIO_MIME_TYPES = [
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/wave',
  'audio/x-wav',
];

/**
 * @returns The mime type of a supported audio file, judging by its name, or
 *   undefined if it isn't one.
 */
export const getAudioMimeType = (fileName: string): string | undefined => {
  const extension = fileName.slice(fileName.lastIndexOf('.')).toLowerCase();
  return MIME_TYPES_BY_EXTENSION[extension];
};
