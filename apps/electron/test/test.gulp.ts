import path from 'path';
import { jest, playwright } from '@tooling/common-tasks.gulp';
import { series } from 'gulp';
import { buildTestElectron } from '../electron.gulp';

const runElectronUiTests = () =>
  playwright(path.resolve(__dirname, 'ui', 'playwright.config.ts'));

export const uiTestElectron = series(buildTestElectron, runElectronUiTests);
export const unitTestElectron = () => jest(path.resolve(__dirname, 'unit'));
export const testElectron = series(unitTestElectron, uiTestElectron);
