import path from 'path';
import { jest } from '@tooling/common-tasks.gulp';
import { series } from 'gulp';
import { buildTestAndroid, buildTestIOS } from '../mobile.gulp';

const runIOSUiTests = () => jest(path.resolve(__dirname, 'ios'));
const runAndroidUiTests = () => jest(path.resolve(__dirname, 'android'));

/** Emulates an iPhone with WebKit; needs no simulator. */
export const uiTestIOS = series(buildTestIOS, runIOSUiTests);
/** Needs a running Android emulator or device that `adb` can see. */
export const uiTestAndroid = series(buildTestAndroid, runAndroidUiTests);
