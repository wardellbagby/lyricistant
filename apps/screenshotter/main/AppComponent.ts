import { EditorManager } from '@lyricistant/common-platform/files/EditorManager';
import { NotebookManager } from '@lyricistant/common-platform/files/NotebookManager';
import { FileManager } from '@lyricistant/common-platform/files/FileManager';
import { StorageModes } from '@lyricistant/common-platform/files/StorageModes';
import { UnsavedDataManager } from '@lyricistant/common-platform/files/UnsavedDataManager';
import { FileHistoryManager } from '@lyricistant/common-platform/history/FileHistoryManager';
import { LogManager } from '@lyricistant/common-platform/logging/LogManager';
import { Managers } from '@lyricistant/common-platform/Managers';
import { PreferenceManager } from '@lyricistant/common-platform/preferences/PreferenceManager';
import { UiConfigManager } from '@lyricistant/common-platform/ui/UiConfigManager';
import { registerCoreDOMPlatform } from '@lyricistant/core-dom-platform/AppComponents';
import { ScreenshotterLyricsStorage } from '@screenshotter-app/platform/ScreenshotterLyricsStorage';
import { ScreenshotterPreferences } from '@screenshotter-app/platform/Preferences';
import { provideUiConfig } from '@screenshotter-app/platform/UiConfigProvider';
import { DIContainer } from '@wessberg/di';

const createComponent = (): DIContainer => {
  const component = new DIContainer();

  component.registerSingleton<ScreenshotterPreferences>();
  component.registerSingleton<ScreenshotterLyricsStorage>();

  registerCoreDOMPlatform(
    {
      lyricsStorage: () => component.get<ScreenshotterLyricsStorage>(),
      preferences: () => component.get<ScreenshotterPreferences>(),
      uiConfigProvider: () => provideUiConfig,
    },
    component,
  );

  // Purposefully doesn't use getCoreDOMManagers, so it doesn't include the FirstLaunchManager.
  component.registerSingleton<Managers>(() => [
    component.get<StorageModes>(),
    component.get<EditorManager>(),
    component.get<FileManager>(),
    component.get<NotebookManager>(),
    component.get<PreferenceManager>(),
    component.get<UiConfigManager>(),
    component.get<UnsavedDataManager>(),
    component.get<LogManager>(),
    component.get<FileHistoryManager>(),
  ]);
  return component;
};

export const appComponent = createComponent();
