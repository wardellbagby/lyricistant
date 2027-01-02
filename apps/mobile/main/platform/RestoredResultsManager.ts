import { App, RestoredListenerEvent } from '@capacitor/app';
import { RendererDelegate } from '@lyricistant/common/Delegates';
import { PlatformFile } from '@lyricistant/common/files/PlatformFile';
import { Logger } from '@lyricistant/common/Logger';
import { EditorManager } from '@lyricistant/common-platform/files/EditorManager';
import { NotebookManager } from '@lyricistant/common-platform/files/NotebookManager';
import {
  Manager,
  showRendererDialog,
} from '@lyricistant/common-platform/Manager';

interface NativeFile {
  path: string;
  name?: string;
  data: number[];
  lastModified?: number;
}

/**
 * Android can destroy the activity while a file picker is showing, and reloads
 * the app when the user comes back. Capacitor then hands the picker's result to
 * `appRestoredResult` instead of to whoever asked, so this carries on with what
 * they were doing.
 */
export class RestoredResultsManager implements Manager {
  public static readonly FAILED_DIALOG_TAG = 'restored-file-result-failed';

  private isRendererReady = false;
  private waiting: RestoredListenerEvent[] = [];

  public constructor(
    private rendererDelegate: RendererDelegate,
    private editorManager: EditorManager,
    private notebookManager: NotebookManager,
    private logger: Logger,
  ) {}

  public register = (): void => {
    this.editorManager.addRendererReadyListener(async () => {
      this.isRendererReady = true;
      const events = this.waiting;
      this.waiting = [];
      for (const event of events) {
        await this.handle(event);
      }
    });
    void App.addListener('appRestoredResult', (event) => {
      if (this.isRendererReady) {
        void this.handle(event);
      } else {
        this.waiting.push(event);
      }
    });
  };

  private handle = async (event: RestoredListenerEvent) => {
    if (event.pluginId !== 'Files') {
      return;
    }
    this.logger.debug('Restoring a file result', event.methodName);
    try {
      if (!event.success) {
        await this.showFailure(event.methodName, event.error);
      } else if (event.methodName === 'openFile' && event.data) {
        await this.editorManager.onOpenFile(toPlatformFile(event.data));
      } else if (event.methodName === 'openFiles' && event.data) {
        await this.notebookManager.importFiles({
          files: (event.data.files ?? []).map(toPlatformFile),
          unreadable: event.data.unreadable ?? 0,
        });
      } else if (event.methodName === 'saveFile' && event.data?.data) {
        // Saved natively, so open what was saved for the next save to go to it.
        const file = toPlatformFile(event.data);
        await this.editorManager.onOpenFile(file);
        this.rendererDelegate.send(
          'file-save-ended',
          null,
          file.metadata.name ?? file.metadata.path,
        );
      }
    } catch (e) {
      this.logger.error('Failed to restore a file result', e);
      await this.showFailure(event.methodName, e);
    }
  };

  private showFailure = async (methodName: string, error: unknown) => {
    const reason =
      (error as { message?: string })?.message ??
      (typeof error === 'string' ? error : undefined);
    const action =
      methodName === 'saveFile'
        ? "Your lyrics weren't saved"
        : "The file couldn't be opened";
    await showRendererDialog(this.rendererDelegate, {
      tag: RestoredResultsManager.FAILED_DIALOG_TAG,
      type: 'alert',
      title: action,
      message: `Android closed Lyricistant while you were choosing a file.${
        reason ? ` (${reason})` : ''
      } Please try again.`,
      buttons: ['OK'],
    });
  };
}

const toPlatformFile = ({
  path,
  name,
  data,
  lastModified,
}: NativeFile): PlatformFile => ({
  metadata: { path, name },
  data: new Uint8Array(data).buffer,
  lastModified,
});
