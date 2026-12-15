import { App } from '@capacitor/app';
import { RendererDelegate } from '@lyricistant/common/Delegates';
import { LibrarySyncStatus } from '@lyricistant/common/files/LibrarySyncStatus';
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
 * never while lyrics are open in the editor (see {@link LyricsSync}). The user
 * can also ask for a sync themselves, and is told where syncing stands.
 */
export class CloudSyncManager implements Manager {
  private sync: LyricsSync;
  private status: LibrarySyncStatus = 'unavailable';
  /** How many syncs have been asked for and haven't finished. */
  private pending = 0;

  public constructor(
    storage: LyricsStorage,
    private fileManager: FileManager,
    private libraryManager: LibraryManager,
    private rendererDelegate: RendererDelegate,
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
    this.rendererDelegate.on('library-sync-attempt', () => this.syncIfIdle());
    // A sync at launch can start before the renderer is listening.
    this.fileManager.addRendererReadyListener(() =>
      this.rendererDelegate.send('library-sync-status', this.status),
    );
    void this.syncIfIdle();
  };

  private setStatus = (status: LibrarySyncStatus) => {
    this.status = status;
    this.rendererDelegate.send('library-sync-status', status);
  };

  private syncIfIdle = async () => {
    if (this.fileManager.getCurrentLibraryId()) {
      return;
    }
    // Syncs queue up behind each other, so it's only done once the last is.
    this.pending++;
    let outcome: LibrarySyncStatus = 'unavailable';
    try {
      // Checked first, so that no spinner flashes by for someone who isn't
      // signed in to iCloud.
      if (await this.sync.isAvailable()) {
        this.setStatus('syncing');
        if (await this.sync.sync()) {
          await this.libraryManager.refreshLibrary();
        }
        outcome = 'synced';
      }
    } catch (e) {
      this.logger.error('Failed to sync lyrics with iCloud', e);
    } finally {
      this.pending--;
      if (this.pending === 0) {
        this.setStatus(outcome);
      }
    }
  };
}
