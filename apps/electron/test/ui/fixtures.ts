import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  _electron as electron,
  ElectronApplication,
  test as base,
} from '@playwright/test';
import {
  enterEditor,
  useMockDefinitions,
  useMockRhymes,
  waitForAppReady,
} from '@lyricistant/common-ui-tests';

export interface WindowSize {
  width: number;
  height: number;
}

export interface ElectronOptions {
  /** The size to resize the window to, or null to keep the default size. */
  windowSize: WindowSize | null;
}

interface ElectronFixtures {
  electronApp: ElectronApplication;
}

/**
 * On Linux, launching many Electron processes at once can fail with ETXTBSY
 * ("text file busy") when the binary is exec'd while another worker's fork
 * still holds it open. The launch never started, so it's safe to just retry it.
 */
const launchWithRetry = async (
  options: Parameters<typeof electron.launch>[0],
): Promise<ElectronApplication> => {
  for (let attempt = 1; ; attempt++) {
    try {
      return await electron.launch(options);
    } catch (e) {
      if (attempt >= 5 || !String(e).includes('ETXTBSY')) {
        throw e;
      }
      await new Promise((resolve) => setTimeout(resolve, 250 * attempt));
    }
  }
};

const mainFile = path.resolve(__dirname, '../../dist/test/main.js');

export const test = base.extend<ElectronOptions & ElectronFixtures>({
  windowSize: [null, { option: true }],

  // eslint-disable-next-line no-empty-pattern
  electronApp: async ({}, use) => {
    // A fresh profile for every launch so that no state (recent files, unsaved
    // lyrics, preferences) can leak between tests or from the developer's real
    // install.
    const userDataDir = fs.mkdtempSync(
      path.join(os.tmpdir(), 'lyricistant-electron-test-'),
    );
    const app = await launchWithRetry({
      args: [
        mainFile,
        `--user-data-dir=${userDataDir}`,
        '--no-sandbox',
        '--disable-gpu',
        '--lang=en-US',
      ],
      // The tests assert on formatted timestamps, so pin the time zone.
      env: { ...process.env, TZ: 'UTC', LANG: 'en_US.UTF-8' },
      timeout: 30_000,
    });
    await useMockRhymes(app.context());
    await useMockDefinitions(app.context());

    await use(app);

    await app.close();
    fs.rmSync(userDataDir, { recursive: true, force: true });
  },

  page: async ({ electronApp, windowSize }, use) => {
    const appWindow = await electronApp.firstWindow();
    await waitForAppReady(appWindow);

    if (windowSize) {
      const browserWindow = await electronApp.browserWindow(appWindow);
      // The window may clamp the requested size to its minimum size, so ask
      // it what size it actually ended up with.
      const [width, height] = await browserWindow.evaluate(
        (win, { width, height }) => {
          win.setContentSize(width, height);
          return win.getContentSize();
        },
        windowSize,
      );
      // Wait for the renderer to actually observe the new size rather than
      // guessing how long the resize takes.
      await appWindow.waitForFunction(
        ([w, h]) => window.innerWidth === w && window.innerHeight === h,
        [width, height],
      );
      // Layout (i.e., which menu buttons overflow) is applied a frame or two
      // after the resize event.
      await appWindow.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      );
    }

    // The app launches into the lyrics library; the shared tests need the editor.
    await enterEditor(appWindow);

    await use(appWindow);
  },
});

export { expect } from '@playwright/test';
