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

const mainFile = path.resolve(__dirname, '../../dist/test/main.js');

const CLOSE_TIMEOUT_MS = 5_000;

// app.close() occasionally never resolves on CI, which fails the test (and
// the whole worker) at teardown, so fall back to killing the process.
const closeOrKill = async (app: ElectronApplication) => {
  const child = app.process();
  let timer: NodeJS.Timeout | undefined;
  const timedOut = await Promise.race([
    app.close().then(
      () => false,
      () => false,
    ),
    new Promise<boolean>((resolve) => {
      timer = setTimeout(() => resolve(true), CLOSE_TIMEOUT_MS);
    }),
  ]);
  clearTimeout(timer);
  if (timedOut && child.exitCode === null && child.signalCode === null) {
    child.kill('SIGKILL');
  }
};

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
    const app = await electron.launch({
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

    await closeOrKill(app);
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

    // The app launches into the lyrics notebook; the shared tests need the editor.
    await enterEditor(appWindow);

    await use(appWindow);
  },
});

export { expect } from '@playwright/test';
