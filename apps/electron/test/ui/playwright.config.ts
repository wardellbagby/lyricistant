import path from 'path';
import { defineConfig } from '@playwright/test';

const rootDirectory = path.resolve(__dirname, '..', '..', '..', '..');

export default defineConfig({
  testDir: __dirname,
  testMatch: '*.spec.ts',
  globalSetup: require.resolve('./global-setup'),
  outputDir: path.resolve(rootDirectory, 'apps/electron/dist/test-results'),
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // Nothing should need a retry. Tests that only pass on retry are flaky, and
  // Playwright reports them as such instead of hiding them.
  retries: 0,
  // Each test launches a whole Electron app, so don't overwhelm small machines.
  workers: process.env.CI ? 2 : 4,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  timeout: 30_000,
  expect: { timeout: 10_000 },
  use: { trace: 'retain-on-failure' },
});
