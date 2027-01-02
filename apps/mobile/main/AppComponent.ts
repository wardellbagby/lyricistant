import { Capacitor } from '@capacitor/core';
import { PlatformDependencies } from '@lyricistant/common-platform/AppComponents';
import { UnsupportedLyricsStorage } from '@lyricistant/common-platform/files/UnsupportedLyricsStorage';
import { Manager } from '@lyricistant/common-platform/Manager';
import {
  registerCoreDOMManagers,
  registerCoreDOMPlatform,
} from '@lyricistant/core-dom-platform/AppComponents';
import { BackButtonManager } from '@mobile-app/platform/BackButtonManager';
import { CloudSyncManager } from '@mobile-app/platform/CloudSyncManager';
import { MobileFiles } from '@mobile-app/platform/MobileFiles';
import { MobileLyricsStorage } from '@mobile-app/platform/MobileLyricsStorage';
import { MobilePreferences } from '@mobile-app/platform/MobilePreferences';
import { MobileSystemThemeProvider } from '@mobile-app/platform/MobileSystemThemeProvider';
import { RestoredResultsManager } from '@mobile-app/platform/RestoredResultsManager';
import { SoftKeyboardManager } from '@mobile-app/platform/SoftKeyboardManager';
import { StatusBarManager } from '@mobile-app/platform/StatusBarManager';
import {
  formatTitle,
  provideUiConfig,
} from '@mobile-app/platform/UiConfigProvider';
import { createWorkerLyricsCodec } from '@lyricistant/core-dom-platform/platform/createWorkerLyricsCodec';
import { DIContainer } from '@wessberg/di';

/**
 * Creates the DI component for the mobile app.
 *
 * In production, this always runs inside of a Capacitor native shell. The iOS UI
 * tests also run this same code in a plain browser (to emulate iOS, since
 * Playwright can't drive a real iOS WebView), where none of the native Capacitor
 * plugins exist. In that case, we fall back to the DOM implementations that
 * {@link registerCoreDOMPlatform} registers by default. There's no storage for
 * lyrics outside of a native shell, so anything running there has to bring its
 * own, which is what the `getOverrides` parameter is for.
 *
 * @param getOverrides Provides platform dependencies to use instead of the ones
 *   this picks.
 */
export const createComponent = (
  getOverrides: (
    component: DIContainer,
  ) => Partial<PlatformDependencies> = () => ({}),
): DIContainer => {
  const component = new DIContainer();
  const hasNativeShell = Capacitor.isNativePlatform();

  component.registerSingleton<MobileSystemThemeProvider>();
  component.registerSingleton<MobilePreferences>();
  component.registerSingleton<UnsupportedLyricsStorage>();

  const platformOverrides: Partial<PlatformDependencies> &
    Pick<PlatformDependencies, 'lyricsStorage'> = {
    lyricsStorage: () => component.get<UnsupportedLyricsStorage>(),
    systemThemeProvider: () => component.get<MobileSystemThemeProvider>(),
    lyricsCodec: createWorkerLyricsCodec,
    uiConfigProvider: () => provideUiConfig,
    titleFormatter: () => formatTitle,
    preferences: () => component.get<MobilePreferences>(),
  };
  if (hasNativeShell) {
    component.registerSingleton<MobileFiles>();
    component.registerSingleton<MobileLyricsStorage>();
    platformOverrides.files = () => component.get<MobileFiles>();
    platformOverrides.lyricsStorage = () =>
      component.get<MobileLyricsStorage>();
  }

  registerCoreDOMPlatform(
    { ...platformOverrides, ...getOverrides(component) },
    component,
  );

  const nativeManagers: Manager[] = [];
  if (hasNativeShell) {
    if (Capacitor.getPlatform() === 'android') {
      component.registerSingleton<RestoredResultsManager>();
      nativeManagers.push(component.get<RestoredResultsManager>());
    }
    component.registerSingleton<StatusBarManager>();
    component.registerSingleton<BackButtonManager>();
    component.registerSingleton<SoftKeyboardManager>();
    nativeManagers.push(
      component.get<StatusBarManager>(),
      component.get<BackButtonManager>(),
      component.get<SoftKeyboardManager>(),
    );
    if (Capacitor.getPlatform() === 'ios') {
      component.registerSingleton<CloudSyncManager>();
      nativeManagers.push(component.get<CloudSyncManager>());
    }
  }

  registerCoreDOMManagers(component, ...nativeManagers);
  return component;
};
