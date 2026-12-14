import { App } from '@capacitor/app';
import { RendererDelegate } from '@lyricistant/common/Delegates';
import { FileManager } from '@lyricistant/common-platform/files/FileManager';
import { LibraryManager } from '@lyricistant/common-platform/files/LibraryManager';
import { Manager } from '@lyricistant/common-platform/Manager';

export class BackButtonManager implements Manager {
  public constructor(
    private rendererDelegate: RendererDelegate,
    private fileManager: FileManager,
    private libraryManager: LibraryManager,
  ) {}

  public register = (): void => {
    App.addListener('backButton', ({ canGoBack }) => {
      if (canGoBack) {
        window.history.back();
      } else if (this.fileManager.getCurrentLibraryId()) {
        // Like a notes app: back from the editor returns to the list.
        const onEditorText = async (text: string) => {
          this.rendererDelegate.removeListener('editor-text', onEditorText);
          await this.libraryManager.showLibrary(text);
        };
        this.rendererDelegate.on('editor-text', onEditorText);
        this.rendererDelegate.send('request-editor-text');
      } else {
        App.exitApp();
      }
    });
  };
}
