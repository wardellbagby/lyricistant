import { execFileSync } from 'child_process';
import path from 'path';
import addCommonUiTests, {
  useMockDefinitions,
  useMockRhymes,
} from '@lyricistant/common-ui-tests';
import { _android as android, AndroidDevice, Page } from 'playwright';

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
  'apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk',
);

describe('Android', () => {
  let device: AndroidDevice;
  let page: Page;

  const adb = (...args: string[]) =>
    execFileSync('adb', ['-s', device.serial(), ...args], {
      stdio: 'pipe',
    }).toString();

  beforeAll(async () => {
    const devices = await android.devices();
    if (devices.length === 0) {
      throw new Error(
        'No Android device found. Start an emulator and check `adb devices`.',
      );
    }
    device = devices[0];
    adb('install', '-r', apk);
    // The shared tests assert on formatted timestamps, which depend on the
    // device's time zone and locale, so pin them (best effort; this needs an
    // emulator image that allows it).
    try {
      adb('shell', 'service', 'call', 'alarm', '3', 's16', 'UTC');
    } catch {
      console.warn('Could not set the device time zone to UTC.');
    }
  });

  beforeEach(async () => {
    // Start from a clean slate; there's no equivalent of clearing localStorage
    // that covers everything the app persists.
    adb('shell', 'pm', 'clear', appId);
    await device.shell(`am force-stop ${appId}`);
    await device.shell(
      `monkey -p ${appId} -c android.intent.category.LAUNCHER 1`,
    );

    const webView = await device.webView({ pkg: appId });
    page = await webView.page();
    await useMockRhymes(page.context());
    await useMockDefinitions(page.context());

    // Mocks apply to new requests only, so reload with them in place.
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('#preload-overlay', { state: 'hidden' });
  });

  afterEach(async () => {
    await device.shell(`am force-stop ${appId}`);
  });

  afterAll(async () => {
    await device?.close();
  });

  addCommonUiTests(async () => ({ page }));
});
