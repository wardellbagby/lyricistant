import path from 'path';
import { defineConfig } from '@playwright/test';

const rootDirectory = path.resolve(__dirname, '..', '..', '..', '..');

export default defineConfig({
  testDir: __dirname,
  testMatch: '*.spec.ts',
  outputDir: path.resolve(
    rootDirectory,
    'apps/mobile/dist/test-results-android',
  ),
  forbidOnly: !!process.env.CI,
  retries: 0,
  // There's exactly one emulator, and the app under test is a singleton on it.
  workers: 1,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  projects: [{ name: 'Android' }],
});
