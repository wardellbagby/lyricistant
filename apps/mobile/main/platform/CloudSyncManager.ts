import { App } from '@capacitor/app';
import { Logger } from '@lyricistant/common/Logger';
import { FileManager } from '@lyricistant/common-platform/files/FileManager';
import { LibraryManager } from '@lyricistant/common-platform/files/LibraryManager';
import { LyricsStorage } from '@lyricistant/common-platform/files/LyricsStorage';
import { LyricsSync } from '@lyricistant/common-platform/files/LyricsSync';
import { Manager } from '@lyricistant/common-platform/Manager';
import { CloudKitLyricsRemote } from '@mobile-app/platform/CloudKitLyricsRemote';
import { MobileSyncStateStore } from '@mobile-app/platform/MobileSyncStateStore';

/**
 * Syncs the lyrics library with iCloud. It syncs at launch, when the app comes
 * back to the foreground, and whenever the user returns to the library, but
 * never while lyrics are open in the editor (see {@link LyricsSync}).
 */
export class CloudSyncManager implements Manager {
  private sync: LyricsSync;

  public constructor(
    storage: LyricsStorage,
    private fileManager: FileManager,
    private libraryManager: LibraryManager,
    private logger: Logger,
  ) {
    this.sync = new LyricsSync(
      storage,
      new CloudKitLyricsRemote(),
      new MobileSyncStateStore(),
      // Lyrics that are open must not be changed out from under the editor.
      (id) => fileManager.getCurrentLibraryId() === id,
    );
  }

  public register = (): void => {
    App.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        void this.syncIfIdle();
      }
    });
    this.libraryManager.addLibraryShownListener(() => this.syncIfIdle());
    void this.syncIfIdle();
  };

  private syncIfIdle = async () => {
    if (this.fileManager.getCurrentLibraryId()) {
      return;
    }
    try {
      if (await this.sync.sync()) {
        await this.libraryManager.refreshLibrary();
      }
    } catch (e) {
      this.logger.error('Failed to sync lyrics with iCloud', e);
    }
  };
}
