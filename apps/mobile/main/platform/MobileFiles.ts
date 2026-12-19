import { registerPlugin } from '@capacitor/core';
import { Device } from '@capacitor/device';
import { AudioFile } from '@lyricistant/common/files/AudioAttachment';
import {
  FileMetadata,
  PlatformFile,
} from '@lyricistant/common/files/PlatformFile';
import { Logger } from '@lyricistant/common/Logger';
import {
  Files,
  FileOpenResultData,
} from '@lyricistant/common-platform/files/Files';
import { base64ToBuffer, bufferToBase64 } from '@mobile-app/platform/Base64';

// All file data crosses the bridge as base64.
interface MobileFilesPlugin {
  openFile: () => Promise<{ path: string; name?: string; data: string }>;
  openFiles: () => Promise<{
    files: {
      path: string;
      name?: string;
      data: string;
      lastModified?: number;
    }[];
    unreadable: number;
  }>;
  /** Resolves with nothing if the user cancelled. */
  openAudioFile: () => Promise<
    { name?: string; mimeType?: string; data: string } | undefined
  >;
  saveFile: (call: {
    data: string;
    defaultFileName: string;
    path?: string;
  }) => Promise<FileMetadata>;
  /** Android only: sets the modified time of a file in the lyrics folder. */
  setModified: (options: { id: string; lastModified: number }) => Promise<void>;
}

export const mobileFilesPlugin = registerPlugin<MobileFilesPlugin>('Files');

export class MobileFiles implements Files {
  public constructor(private logger: Logger) {}

  public supportsChoosingFileName = async () => {
    const platform = (await Device.getInfo()).platform;
    return platform !== 'ios';
  };

  public openFile = async (file?: PlatformFile) => {
    // Per the Files contract, a provided file was already chosen by the user
    // (e.g., dropped onto the app), so there's nothing to pick.
    if (file) {
      return file;
    }

    const result = await mobileFilesPlugin.openFile();
    if (result) {
      const { data, path, name } = result;
      return { metadata: { path, name }, data: base64ToBuffer(data) };
    } else {
      this.logger.debug('File open cancelled.');
    }
  };

  public openFiles = async (): Promise<FileOpenResultData> => {
    const result = await mobileFilesPlugin.openFiles();
    return {
      files: (result?.files ?? []).map(
        ({ data, path, name, lastModified }) => ({
          metadata: { path, name },
          data: base64ToBuffer(data),
          lastModified,
        }),
      ),
      unreadable: result?.unreadable ?? 0,
    };
  };

  public openAudioFile = async (): Promise<AudioFile | undefined> => {
    const result = await mobileFilesPlugin.openAudioFile();
    if (!result?.data) {
      this.logger.debug('Audio file open cancelled.');
      return undefined;
    }
    return {
      name: result.name ?? 'Audio',
      mimeType: result.mimeType ?? '',
      data: base64ToBuffer(result.data),
    };
  };

  public saveFile = async (
    data: ArrayBuffer,
    defaultFileName: string,
    path?: string,
  ): Promise<FileMetadata> =>
    mobileFilesPlugin.saveFile({
      data: bufferToBase64(data),
      defaultFileName,
      path,
    });
}
