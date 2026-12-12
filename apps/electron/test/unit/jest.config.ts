/** @jest-config-loader ts-node */
require('tsconfig-paths/register');

import type { Config } from '@jest/types';
import { getBaseJestConfig } from '@tooling/common-tasks.gulp';

const config: Config.InitialProjectOptions = {
  ...getBaseJestConfig({
    name: 'Electron - Platform',
    type: 'node',
  }),
};

export default config;
