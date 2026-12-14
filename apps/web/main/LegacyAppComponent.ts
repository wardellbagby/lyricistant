import {
  registerCoreDOMManagers,
  registerCoreDOMPlatform,
} from '@lyricistant/core-dom-platform/AppComponents';
import { UnsupportedLyricsStorage } from '@lyricistant/common-platform/files/UnsupportedLyricsStorage';
import { UnloadManager } from '@lyricistant/core-dom-platform/platform/UnloadManager';
import { DIContainer } from '@wessberg/di';

/**
 * Create an app component that can be used to run the legacy, non Web
 * Worker-based Lyricistant.
 */
export const createComponent = (): DIContainer => {
  const component = new DIContainer();

  component.registerSingleton<UnsupportedLyricsStorage>();

  registerCoreDOMPlatform(
    { lyricsStorage: () => component.get<UnsupportedLyricsStorage>() },
    component,
  );
  component.registerSingleton<UnloadManager>();

  registerCoreDOMManagers(component, component.get<UnloadManager>());
  return component;
};

export const appComponent = createComponent();
