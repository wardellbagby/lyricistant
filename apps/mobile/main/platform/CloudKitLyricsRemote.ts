import { registerPlugin } from '@capacitor/core';
import {
  LyricsRemote,
  RemoteChanges,
  RemoteLyrics,
} from '@lyricistant/common-platform/files/LyricsSync';

/** The native side of the plugin: ios/App/App/CloudSyncPlugin.swift. */
interface CloudSyncPlugin {
  isAvailable: () => Promise<{ available: boolean }>;
  fetchChanges: (options: { token: string | null }) => Promise<{
    changed: { id: string; data: string; lastModified: number }[];
    deleted: string[];
    token: string | null;
  }>;
  push: (options: {
    lyrics: { id: string; data: string; lastModified: number }[];
  }) => Promise<void>;
  remove: (options: { ids: string[] }) => Promise<void>;
}

const CloudSync = registerPlugin<CloudSyncPlugin>('CloudSync');

/** Keeps lyrics in the user's private iCloud (CloudKit) database. */
export class CloudKitLyricsRemote implements LyricsRemote {
  public isAvailable = async (): Promise<boolean> =>
    (await CloudSync.isAvailable()).available;

  public fetchChanges = async (
    token: string | null,
  ): Promise<RemoteChanges> => {
    const result = await CloudSync.fetchChanges({ token });
    return {
      ...result,
      changed: result.changed.map((lyrics): RemoteLyrics => ({
        ...lyrics,
        data: base64ToBuffer(lyrics.data),
      })),
    };
  };

  public push = async (lyrics: RemoteLyrics[]): Promise<void> =>
    CloudSync.push({
      lyrics: lyrics.map((item) => ({
        ...item,
        data: bufferToBase64(item.data),
      })),
    });

  public remove = async (ids: string[]): Promise<void> =>
    CloudSync.remove({ ids });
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
