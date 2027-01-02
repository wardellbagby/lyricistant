/** @jest-config-loader ts-node */
import { InitialOptionsTsJest } from 'ts-jest';

const config = async (): Promise<InitialOptionsTsJest> => ({
  verbose: true,
  projects: [
    'packages/codemirror/test',
    'packages/core-dom-platform/test',
    'packages/common-platform/test',
    'packages/renderer/test',
    'packages/rhyme-generator/test',
    'apps/electron/test/unit',
    'apps/electron/test/ui',
    'apps/web/test/',
    'apps/mobile/test/unit',
    'apps/mobile/test/ios',
    'apps/mobile/test/android',
  ],
  rootDir: '.',
});

export default config;
