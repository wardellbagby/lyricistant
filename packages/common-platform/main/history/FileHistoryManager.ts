import { RendererDelegate } from '@lyricistant/common/Delegates';
import { Logger } from '@lyricistant/common/Logger';
import { FileHistory } from '@lyricistant/common-platform/history/FileHistory';
import { NotebookManager } from '@lyricistant/common-platform/files/NotebookManager';
import { getEditorText, Manager } from '@lyricistant/common-platform/Manager';

export class FileHistoryManager implements Manager {
  public constructor(
    private rendererDelegate: RendererDelegate,
    private fileHistory: FileHistory,
    private notebookManager: NotebookManager,
    private logger: Logger,
  ) {}
  public register() {
    this.rendererDelegate.on('apply-file-history', async (history) => {
      this.fileHistory.add(history.text);
      try {
        // Lyrics in the notebook are already saved, so they're saved again here
        // to keep the date of the version that was restored.
        await this.notebookManager.restoreNotebookFile(
          history.text,
          history.timestamp,
        );
      } catch (e) {
        this.logger.error('Failed to save restored lyrics', e);
      }
      this.rendererDelegate.send('file-opened', undefined, history.text, false);
    });
    this.rendererDelegate.addRendererListenerSetListener(
      'file-history',
      async () => {
        this.rendererDelegate.send(
          'file-history',
          await this.getIncrementalHistory(),
        );
      },
    );
  }

  private getIncrementalHistory = async () =>
    this.fileHistory.getIncrementalParsedHistory({
      includeChunks: { base: await getEditorText(this.rendererDelegate) },
    }) ?? [];
}
