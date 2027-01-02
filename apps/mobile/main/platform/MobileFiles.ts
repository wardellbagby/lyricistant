import { Capacitor, registerPlugin } from '@capacitor/core';
import { Device } from '@capacitor/device';
import {
  FileMetadata,
  PlatformFile,
} from '@lyricistant/common/files/PlatformFile';
import { Logger } from '@lyricistant/common/Logger';
import {
  Files,
  FileOpenResultData,
} from '@lyricistant/common-platform/files/Files';

interface MobileFilesPlugin {
  openFile: () => Promise<{ path: string; name?: string; data: number[] }>;
  openFiles: () => Promise<{
    files: {
      path: string;
      name?: string;
      data: number[];
      lastModified?: number;
    }[];
    unreadable: number;
  }>;
  saveFile: (call: {
    /** Android saves what was given to `stageSave` instead. */
    data?: number[];
    defaultFileName: string;
    path?: string;
  }) => Promise<FileMetadata>;
  /** Android only: holds the bytes for the next `saveFile`. */
  stageSave: (call: { data: number[] }) => Promise<void>;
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
      return { metadata: { path, name }, data: new Uint8Array(data).buffer };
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
          data: new Uint8Array(data).buffer,
          lastModified,
        }),
      ),
      unreadable: result?.unreadable ?? 0,
    };
  };

  public saveFile = async (
    data: ArrayBuffer,
    defaultFileName: string,
    path?: string,
  ): Promise<FileMetadata> => {
    const bytes = Array.from(new Uint8Array(data));
    if (Capacitor.getPlatform() === 'android') {
      // Android may replay the call after recreating the activity, and can't
      // carry a whole file across that.
      await mobileFilesPlugin.stageSave({ data: bytes });
      return mobileFilesPlugin.saveFile({ defaultFileName, path });
    }
    return mobileFilesPlugin.saveFile({ data: bytes, defaultFileName, path });
  };
}
