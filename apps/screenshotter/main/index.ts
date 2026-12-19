import { RendererDelegate } from '@lyricistant/common/Delegates';
import { Logger } from '@lyricistant/common/Logger';
import { LyricsNotebook } from '@lyricistant/common-platform/files/LyricsNotebook';
import { FileHistory } from '@lyricistant/common-platform/history/FileHistory';
import { Managers } from '@lyricistant/common-platform/Managers';
import { platformDelegate } from '@lyricistant/core-dom-platform/Delegates';
import { appComponent } from '@screenshotter-app/AppComponent';
import { ScreenshotterPreferences } from '@screenshotter-app/platform/Preferences';
import { fillSampleNotebook } from '@screenshotter-app/platform/SampleNotebook';

if (module.hot) {
  module.hot.accept();
}

const logger = appComponent.get<Logger>();

window.logger = logger;
window.platformDelegate = platformDelegate;
window.rendererDelegate = appComponent.get<RendererDelegate>();
window.fileHistory = appComponent.get<FileHistory>();
window.preferences = appComponent.get<ScreenshotterPreferences>();

// The notebook has to be filled before the app launches, since that's when it
// decides whether to show the notebook or go straight to new lyrics.
fillSampleNotebook(appComponent.get<LyricsNotebook>())
  .then(() => {
    appComponent.get<Managers>().forEach((manager) => manager.register());
  })
  .then(async () => {
    logger.info('Platform information', {
      appPlatform: 'Screenshotter',
      version:
        (await import('@lyricistant/renderer/globals')).APP_VERSION ?? 'Error',
      userAgent: navigator.userAgent,
    });
  })
  .then(() => import('@lyricistant/renderer/index'))
  .catch((reason) => {
    throw Error(`Could not load the renderer page: ${reason}`);
  });
