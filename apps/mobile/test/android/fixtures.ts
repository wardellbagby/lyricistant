import { execFileSync } from 'child_process';
import path from 'path';
import {
  _android as android,
  AndroidDevice,
  test as base,
} from '@playwright/test';
import {
  enterEditor,
  useMockDefinitions,
  useMockRhymes,
  waitForAppReady,
} from '@lyricistant/common-ui-tests';

/**
 * Runs the shared UI tests against the real Capacitor app, in an Android
 * emulator or on a connected device. Playwright attaches to the app's WebView
 * (the debug APK is debuggable) and hands back a normal `Page`.
 *
 * Requires `adb` on the PATH and exactly one running device, and a debug APK
 * built by `gulp buildTestAndroid`.
 */
const appId = 'com.wardellbagby.lyricistant';
const apk = path.resolve(
  __dirname,
  '../../android/app/build/outputs/apk/debug/app-debug.apk',
);

const adb = (device: AndroidDevice, ...args: string[]) =>
  execFileSync('adb', ['-s', device.serial(), ...args], {
    stdio: 'pipe',
  }).toString();

export const test = base.extend<object, { device: AndroidDevice }>({
  device: [
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      const devices = await android.devices();
      if (devices.length === 0) {
        throw new Error(
          'No Android device found. Start an emulator and check `adb devices`.',
        );
      }
      const device = devices[0];
      adb(device, 'install', '-r', apk);
      // The shared tests assert on formatted timestamps, which depend on the
      // device's time zone and locale, so pin them (best effort; this needs an
      // emulator image that allows it).
      try {
        adb(device, 'shell', 'service', 'call', 'alarm', '3', 's16', 'UTC');
      } catch {
        console.warn('Could not set the device time zone to UTC.');
      }

      await use(device);
      await device.close();
    },
    { scope: 'worker' },
  ],

  page: async ({ device }, use) => {
    // Start from a clean slate; there's no equivalent of clearing localStorage
    // that covers everything the app persists.
    adb(device, 'shell', 'pm', 'clear', appId);
    await device.shell(`am force-stop ${appId}`);
    await device.shell(
      `monkey -p ${appId} -c android.intent.category.LAUNCHER 1`,
    );

    const webView = await device.webView({ pkg: appId });
    const page = await webView.page();
    await useMockRhymes(page.context());
    await useMockDefinitions(page.context());

    // Mocks apply to new requests only, so reload with them in place.
    await page.reload();
    await waitForAppReady(page);
    // The app launches into the lyrics notebook; the shared tests need the editor.
    await enterEditor(page);

    await use(page);

    await device.shell(`am force-stop ${appId}`);
  },
});

export { expect } from '@playwright/test';
