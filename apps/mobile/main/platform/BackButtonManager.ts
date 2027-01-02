import { App } from '@capacitor/app';
import { RendererDelegate } from '@lyricistant/common/Delegates';
import { NotebookManager } from '@lyricistant/common-platform/files/NotebookManager';
import { Manager } from '@lyricistant/common-platform/Manager';

export class BackButtonManager implements Manager {
  public constructor(
    private rendererDelegate: RendererDelegate,
    private notebookManager: NotebookManager,
  ) {}

  public register = (): void => {
    App.addListener('backButton', ({ canGoBack }) => {
      if (canGoBack) {
        window.history.back();
      } else if (this.notebookManager.getCurrentNotebookId()) {
        // Like a notes app: back from the editor returns to the list. The
        // renderer leaves the editor just as it does for its own back button.
        this.rendererDelegate.send('notebook-list-requested');
      } else {
        App.exitApp();
      }
    });
  };
}
