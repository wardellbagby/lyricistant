import { Capacitor } from '@capacitor/core';
import { PlatformDependencies } from '@lyricistant/common-platform/AppComponents';
import { Manager } from '@lyricistant/common-platform/Manager';
import {
  registerCoreDOMManagers,
  registerCoreDOMPlatform,
} from '@lyricistant/core-dom-platform/AppComponents';
import { BackButtonManager } from '@mobile-app/platform/BackButtonManager';
import { MobileFiles } from '@mobile-app/platform/MobileFiles';
import { MobilePreferences } from '@mobile-app/platform/MobilePreferences';
import { MobileSystemThemeProvider } from '@mobile-app/platform/MobileSystemThemeProvider';
import { SoftKeyboardManager } from '@mobile-app/platform/SoftKeyboardManager';
import { StatusBarManager } from '@mobile-app/platform/StatusBarManager';
import {
  formatTitle,
  provideUiConfig,
} from '@mobile-app/platform/UiConfigProvider';
import { DIContainer } from '@wessberg/di';

/**
 * Creates the DI component for the mobile app.
 *
 * In production, this always runs inside of a Capacitor native shell. The UI
 * tests also run this same bundle in a plain browser (to emulate iOS, since
 * Playwright can't drive a real iOS WebView), where none of the native Capacitor
 * plugins exist. In that case, we fall back to the DOM implementations that
 * {@link registerCoreDOMPlatform} registers by default, which is the same
 * strategy the Web app uses.
 */
const createComponent = (): DIContainer => {
  const component = new DIContainer();
  const hasNativeShell = Capacitor.isNativePlatform();

  component.registerSingleton<MobileSystemThemeProvider>();
  component.registerSingleton<MobilePreferences>();

  const platformOverrides: Partial<PlatformDependencies> = {
    systemThemeProvider: () => component.get<MobileSystemThemeProvider>(),
    uiConfigProvider: () => provideUiConfig,
    titleFormatter: () => formatTitle,
    preferences: () => component.get<MobilePreferences>(),
  };
  if (hasNativeShell) {
    component.registerSingleton<MobileFiles>();
    platformOverrides.files = () => component.get<MobileFiles>();
  }

  registerCoreDOMPlatform(platformOverrides, component);

  const nativeManagers: Manager[] = [];
  if (hasNativeShell) {
    component.registerSingleton<StatusBarManager>();
    component.registerSingleton<BackButtonManager>();
    component.registerSingleton<SoftKeyboardManager>();
    nativeManagers.push(
      component.get<StatusBarManager>(),
      component.get<BackButtonManager>(),
      component.get<SoftKeyboardManager>(),
    );
  }

  registerCoreDOMManagers(component, ...nativeManagers);
  return component;
};

export const appComponent = createComponent();
