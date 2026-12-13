import path from 'path';
import { playwright } from '@tooling/common-tasks.gulp';
import { series } from 'gulp';
import { buildTestWeb } from '../web.gulp';

const runWebUiTests = () =>
  playwright(path.resolve(__dirname, 'ui', 'playwright.config.ts'));

export const uiTestWeb = series(buildTestWeb, runWebUiTests);
export const testWeb = uiTestWeb;
