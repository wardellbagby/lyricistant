import { basename } from 'path';
import { FileSystem } from '@electron-app/wrappers/FileSystem';
import {
  AudioFile,
  getAudioMimeType,
  SUPPORTED_AUDIO_EXTENSIONS,
} from '@lyricistant/common/files/AudioAttachment';
import {
  FileMetadata,
  PlatformFile,
} from '@lyricistant/common/files/PlatformFile';
import {
  Files,
  LYRICS_EXTENSION,
  FileOpenResultData,
} from '@lyricistant/common-platform/files/Files';
import { BrowserWindow, Dialog as ElectronDialog } from 'electron';

const DOTLESS_LYRICS_EXTENSIONS = LYRICS_EXTENSION.substring(1);
export class ElectronFiles implements Files {
  public constructor(
    private dialog: ElectronDialog,
    private fs: FileSystem,
    private window: BrowserWindow,
  ) {}

  public supportsChoosingFileName = () => true;

  public openFile = async (file?: PlatformFile): Promise<PlatformFile> => {
    if (file) {
      return file;
    }

    const result = await this.dialog.showOpenDialog(this.window, {
      title: 'Choose lyrics',
      properties: ['openFile'],
      filters: [
        { extensions: [DOTLESS_LYRICS_EXTENSIONS], name: 'Lyrics' },
        { extensions: ['txt'], name: 'Text files' },
        { extensions: ['*'], name: 'All files' },
      ],
    });

    if (result.filePaths.length > 0) {
      const filePath = result.filePaths[0];
      return await this.readFile(filePath);
    }
  };

  public openAudioFile = async (): Promise<AudioFile | undefined> => {
    const result = await this.dialog.showOpenDialog(this.window, {
      title: 'Choose audio',
      properties: ['openFile'],
      filters: [
        {
          extensions: SUPPORTED_AUDIO_EXTENSIONS.map((it) => it.substring(1)),
          name: 'Audio',
        },
      ],
    });

    if (result.filePaths.length === 0) {
      return undefined;
    }
    const filePath = result.filePaths[0];
    const { data } = await this.readFile(filePath);
    const name = basename(filePath);
    return { name, mimeType: getAudioMimeType(name) ?? '', data };
  };

  public openFiles = async (): Promise<FileOpenResultData> => {
    const result = await this.dialog.showOpenDialog(this.window, {
      title: 'Import lyrics',
      properties: ['openFile', 'multiSelections'],
      filters: [
        { extensions: [DOTLESS_LYRICS_EXTENSIONS, 'txt'], name: 'Lyrics' },
        { extensions: ['*'], name: 'All files' },
      ],
    });

    const read = await Promise.allSettled(
      result.filePaths.map(async (filePath) => ({
        ...(await this.readFile(filePath)),
        // Without it, the lyrics would be named after their whole path.
        metadata: { path: filePath, name: basename(filePath) },
        // Not knowing it is no reason to leave the file out.
        lastModified: await this.fs.stat(filePath).then(
          (stats) => stats.mtimeMs,
          (): undefined => undefined,
        ),
      })),
    );
    return {
      files: read.flatMap((it) =>
        it.status === 'fulfilled' ? [it.value] : [],
      ),
      unreadable: read.filter((it) => it.status === 'rejected').length,
    };
  };

  public saveFile = async (
    data: ArrayBuffer,
    defaultFileName: string,
    path?: string,
  ): Promise<FileMetadata> => {
    const buffer = Buffer.from(data);
    if (path) {
      await this.fs.writeFile(path, buffer);
      return { path };
    } else {
      const result = await this.dialog.showSaveDialog(this.window, {
        defaultPath: defaultFileName,
      });

      if (result.filePath) {
        await this.fs.writeFile(result.filePath, buffer);
        return { path: result.filePath };
      }
    }
  };

  public readFile = async (path: string): Promise<PlatformFile> => {
    const data = await this.fs.readFile(path);
    return {
      metadata: { path },
      data: data.buffer.slice(
        data.byteOffset,
        data.byteOffset + data.byteLength,
      ) as ArrayBuffer,
      type: '',
    };
  };
}
