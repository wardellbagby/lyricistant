import path from 'path';
import { playwright } from '@tooling/common-tasks.gulp';
import { series } from 'gulp';
import { buildTestAndroid, buildTestIOS } from '../mobile.gulp';

const runIOSUiTests = () =>
  playwright(path.resolve(__dirname, 'ios', 'playwright.config.ts'));
const runAndroidUiTests = () =>
  playwright(path.resolve(__dirname, 'android', 'playwright.config.ts'));

/** Emulates an iPhone with WebKit; needs no simulator. */
export const uiTestIOS = series(buildTestIOS, runIOSUiTests);
/** Needs a running Android emulator or device that `adb` can see. */
export const uiTestAndroid = series(buildTestAndroid, runAndroidUiTests);
