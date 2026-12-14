import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import {
  SyncState,
  SyncStateStore,
} from '@lyricistant/common-platform/files/LyricsSync';

const STATE_FILE = 'lyrics-sync.json';

/**
 * Remembers sync progress in `Directory.Data`, next to (but not inside) the
 * lyrics folder.
 */
export class MobileSyncStateStore implements SyncStateStore {
  public load = async (): Promise<SyncState> => {
    try {
      const { data } = await Filesystem.readFile({
        path: STATE_FILE,
        directory: Directory.Data,
        encoding: Encoding.UTF8,
      });
      const parsed = JSON.parse(data as string) as Partial<SyncState>;
      return { token: parsed.token ?? null, synced: parsed.synced ?? {} };
    } catch {
      return { token: null, synced: {} };
    }
  };

  public save = async (state: SyncState): Promise<void> => {
    await Filesystem.writeFile({
      path: STATE_FILE,
      directory: Directory.Data,
      encoding: Encoding.UTF8,
      data: JSON.stringify(state),
    });
  };
}
