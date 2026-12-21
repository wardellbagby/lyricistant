import { PlatformFile } from '@lyricistant/common/files/PlatformFile';
import {
  FileData,
  LYRICS_EXTENSION,
} from '@lyricistant/common-platform/files/Files';
import { FileHandler } from '@lyricistant/common-platform/files/handlers/FileHandler';
import { LyricsCodec } from '@lyricistant/common-platform/files/LyricsCodec';
import { isZip } from '@lyricistant/common-platform/files/ZipFiles';

export class LyricistantFileHandler implements FileHandler {
  public extension = 'lyrics';

  public constructor(private codec: LyricsCodec) {}

  public canHandle = (file: PlatformFile) =>
    file.type === 'application/zip' ||
    isZip(file.data) ||
    // Not every platform can give a file a path (e.g., iOS can't always make a
    // bookmark for one), but that's no reason to stop looking at the rest.
    !!file.metadata?.path?.endsWith(LYRICS_EXTENSION) ||
    !!file.metadata?.name?.endsWith(LYRICS_EXTENSION);

  public load = (file: PlatformFile): Promise<FileData> =>
    this.codec.decode(file.data);

  public create = (file: FileData): Promise<ArrayBuffer> =>
    this.codec.encode(file);
}
