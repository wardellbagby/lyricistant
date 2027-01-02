import { RendererDelegate } from '@lyricistant/common/Delegates';
import { EditorManager } from '@lyricistant/common-platform/files/EditorManager';
import { Manager } from '@lyricistant/common-platform/Manager';
import {
  TitleFormatter,
  UiConfigProvider,
} from '@lyricistant/common-platform/ui/UiConfigProviders';

export class UiConfigManager implements Manager {
  public constructor(
    private rendererDelegate: RendererDelegate,
    private provideUiConfig: UiConfigProvider,
    private formatTitle: TitleFormatter,
    private editorManager: EditorManager,
  ) {}

  public register(): void {
    this.rendererDelegate.addRendererListenerSetListener('ui-config', () => {
      this.rendererDelegate.send('ui-config', this.provideUiConfig());
    });

    this.editorManager.addOnTitleChangedListener((filename) => {
      this.rendererDelegate.send(
        'app-title-changed',
        this.formatTitle(filename),
      );
    });
  }
}
