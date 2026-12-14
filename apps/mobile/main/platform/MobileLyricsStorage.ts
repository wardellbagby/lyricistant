import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { LYRICS_EXTENSION } from '@lyricistant/common-platform/files/Files';
import {
  LyricsStorage,
  StoredLyrics,
} from '@lyricistant/common-platform/files/LyricsStorage';
import { CloudSync } from '@mobile-app/platform/CloudKitLyricsRemote';
import { mobileFilesPlugin } from '@mobile-app/platform/MobileFiles';

/**
 * Where lyrics live. `Directory.Data` is deliberately used: it maps to the
 * app's `Documents` directory on iOS and `getFilesDir()` on Android, both of
 * which the OS includes in its app data backups (iCloud/device backup on iOS,
 * Auto Backup on Android) and restores on new installs. Never switch this to
 * a cache or "no backup" directory.
 *
 * Android's Auto Backup includes everything in `files/` by default, so
 * {@link LYRICS_FOLDER} needs no backup rules. Adding some would be a mistake: a
 * rules file that only includes the lyrics would leave out everything else the
 * app keeps (preferences, recent files, and so on).
 */
const DIRECTORY = Directory.Data;
export const LYRICS_FOLDER = 'lyrics';

export class MobileLyricsStorage implements LyricsStorage {
  public list = async (): Promise<StoredLyrics[]> => {
    await this.ensureFolder();
    const { files } = await Filesystem.readdir({
      path: LYRICS_FOLDER,
      directory: DIRECTORY,
    });
    return files
      .filter((file) => file.name.endsWith(LYRICS_EXTENSION))
      .map((file) => ({
        id: file.name,
        // Capacitor reports `mtime` in ms on both platforms.
        lastModified: file.mtime ?? 0,
      }));
  };

  public read = async (id: string): Promise<ArrayBuffer> => {
    const { data } = await Filesystem.readFile({
      path: this.pathOf(id),
      directory: DIRECTORY,
    });
    return base64ToBuffer(data as string);
  };

  public write = async (
    id: string,
    data: ArrayBuffer,
    lastModified?: number,
  ): Promise<void> => {
    await this.ensureFolder();
    // Capacitor's native writes are not atomic, so write a temp file and swap.
    const target = this.pathOf(id);
    const temp = `${target}.tmp`;
    await Filesystem.writeFile({
      path: temp,
      directory: DIRECTORY,
      data: bufferToBase64(data),
    });
    await this.deleteIfExists(target);
    await Filesystem.rename({
      from: temp,
      to: target,
      directory: DIRECTORY,
      toDirectory: DIRECTORY,
    });
    if (lastModified !== undefined) {
      // Capacitor can't set modified times, so the native side does it.
      const plugin =
        Capacitor.getPlatform() === 'ios' ? CloudSync : mobileFilesPlugin;
      await plugin
        .setModified({ id, lastModified })
        .catch((): void => undefined);
    }
  };

  public delete = async (id: string): Promise<void> => {
    await this.deleteIfExists(this.pathOf(id));
  };

  private ensureFolder = async () => {
    try {
      await Filesystem.mkdir({
        path: LYRICS_FOLDER,
        directory: DIRECTORY,
        recursive: true,
      });
    } catch {
      // Already exists.
    }
  };

  private deleteIfExists = async (path: string) => {
    try {
      await Filesystem.deleteFile({ path, directory: DIRECTORY });
    } catch {
      // Didn't exist.
    }
  };

  private pathOf = (id: string) => {
    if (id.includes('/') || id.includes('\\') || id.includes('..')) {
      throw new Error(`Invalid lyrics id: ${id}`);
    }
    return `${LYRICS_FOLDER}/${id}`;
  };
}

const bufferToBase64 = (buffer: ArrayBuffer): string => {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
};

const base64ToBuffer = (base64: string): ArrayBuffer => {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
};
