import { App } from '@capacitor/app';
import { RendererDelegate } from '@lyricistant/common/Delegates';
import { NotebookSyncStatus } from '@lyricistant/common/files/NotebookSyncStatus';
import { Logger } from '@lyricistant/common/Logger';
import { EditorManager } from '@lyricistant/common-platform/files/EditorManager';
import { NotebookManager } from '@lyricistant/common-platform/files/NotebookManager';
import { LyricsStorage } from '@lyricistant/common-platform/files/LyricsStorage';
import { LyricsSync } from '@lyricistant/common-platform/files/LyricsSync';
import { Manager } from '@lyricistant/common-platform/Manager';
import { CloudKitLyricsRemote } from '@mobile-app/platform/CloudKitLyricsRemote';
import { MobileSyncStateStore } from '@mobile-app/platform/MobileSyncStateStore';

/**
 * Syncs the lyrics notebook with iCloud. It syncs at launch, when the app comes
 * back to the foreground, and whenever the user returns to the notebook, but
 * never while lyrics are open in the editor (see {@link LyricsSync}). The user
 * can also ask for a sync themselves, and is told where syncing stands.
 */
export class CloudSyncManager implements Manager {
  private sync: LyricsSync;
  private status: NotebookSyncStatus = 'unavailable';
  /** How many syncs have been asked for and haven't finished. */
  private pending = 0;

  public constructor(
    storage: LyricsStorage,
    private editorManager: EditorManager,
    private notebookManager: NotebookManager,
    private rendererDelegate: RendererDelegate,
    private logger: Logger,
  ) {
    this.sync = new LyricsSync(
      storage,
      new CloudKitLyricsRemote(),
      new MobileSyncStateStore(),
      // Lyrics that are open must not be changed out from under the editor.
      (id) => notebookManager.getCurrentNotebookId() === id,
    );
  }

  public register = (): void => {
    App.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        void this.syncIfIdle();
      }
    });
    this.notebookManager.addNotebookShownListener(() => this.syncIfIdle());
    this.rendererDelegate.on('notebook-sync-attempt', () => this.syncIfIdle());
    // A sync at launch can start before the renderer is listening.
    this.editorManager.addRendererReadyListener(() =>
      this.rendererDelegate.send('notebook-sync-status', this.status),
    );
    void this.syncIfIdle();
  };

  private setStatus = (status: NotebookSyncStatus) => {
    this.status = status;
    this.rendererDelegate.send('notebook-sync-status', status);
  };

  private syncIfIdle = async () => {
    if (this.notebookManager.getCurrentNotebookId()) {
      return;
    }
    // Syncs queue up behind each other, so it's only done once the last is.
    this.pending++;
    let outcome: NotebookSyncStatus = 'unavailable';
    try {
      // Checked first, so that no spinner flashes by for someone who isn't
      // signed in to iCloud.
      if (await this.sync.isAvailable()) {
        this.setStatus('syncing');
        if (await this.sync.sync()) {
          await this.notebookManager.refreshNotebook();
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
