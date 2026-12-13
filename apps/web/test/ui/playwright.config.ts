import path from 'path';
import {
  defineConfig,
  devices,
  PlaywrightTestOptions,
  Project,
} from '@playwright/test';
import type { WebOptions } from './fixtures';

const port = 8765;
const rootDirectory = path.resolve(__dirname, '..', '..', '..', '..');

const viewports = {
  narrow: { width: 360, height: 780 },
  wide: { width: 1200, height: 1200 },
};

const browsers = {
  Chromium: {
    ...devices['Desktop Chrome'],
    launchOptions: { args: ['--allow-file-access-from-files'] },
  },
  Firefox: devices['Desktop Firefox'],
  WebKit: devices['Desktop Safari'],
};

const projects: Project<PlaywrightTestOptions & WebOptions>[] = [];
for (const [browserName, browser] of Object.entries(browsers)) {
  for (const [viewportName, viewport] of Object.entries(viewports)) {
    for (const forceLegacyWeb of [false, true]) {
      projects.push({
        name: `${browserName} - ${viewportName} - ${
          forceLegacyWeb ? 'legacy' : 'modern'
        }`,
        use: { ...browser, viewport, forceLegacyWeb },
      });
    }
  }
}

export default defineConfig<PlaywrightTestOptions & WebOptions>({
  testDir: __dirname,
  testMatch: '*.spec.ts',
  outputDir: path.resolve(rootDirectory, 'apps/web/dist/test-results'),
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // Nothing should need a retry. Tests that only pass on retry are flaky, and
  // Playwright reports them as such instead of hiding them.
  retries: 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  timeout: 30_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: `http://localhost:${port}`,
    // The tests assert on formatted timestamps, so pin the time zone & locale.
    timezoneId: 'UTC',
    locale: 'en-US',
    trace: 'retain-on-failure',
  },
  projects,
  webServer: {
    command: `npx http-server "${path.resolve(
      rootDirectory,
      'apps/web/dist/test',
    )}" --port ${port} -a localhost -c-1 --silent`,
    cwd: rootDirectory,
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
  },
});
