import path from 'path';
import { defineConfig, devices } from '@playwright/test';

const port = 8766;
const rootDirectory = path.resolve(__dirname, '..', '..', '..', '..');

/**
 * Playwright can't drive a real iOS WebView, so this emulates an iPhone by
 * running the Mobile test bundle in WebKit with an iPhone device profile. The
 * native Capacitor plugins don't exist in a browser, so the Mobile app falls
 * back to the DOM platform implementations, just like the Web app, and keeps its
 * lyrics in memory (see `entry.ts`).
 */
export default defineConfig({
  testDir: __dirname,
  testMatch: '*.spec.ts',
  outputDir: path.resolve(rootDirectory, 'apps/mobile/dist/test-results-ios'),
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  timeout: 30_000,
  expect: { timeout: 10_000 },
  use: {
    ...devices['iPhone 15'],
    baseURL: `http://localhost:${port}`,
    // The tests assert on formatted timestamps, so pin the time zone & locale.
    timezoneId: 'UTC',
    locale: 'en-US',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'iOS (emulated WebKit)' }],
  webServer: {
    command: `npx http-server "${path.resolve(
      rootDirectory,
      'apps/mobile/dist/test',
    )}" --port ${port} -a localhost -c-1 --silent`,
    cwd: rootDirectory,
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
  },
});
