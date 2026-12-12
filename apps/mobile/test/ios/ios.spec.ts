import path from 'path';
import addCommonUiTests, {
  useMockDefinitions,
  useMockRhymes,
} from '@lyricistant/common-ui-tests';
import getPort from 'get-port';
import {
  setup as setupServer,
  teardown as stopServer,
} from 'jest-process-manager';
import { Browser, BrowserContext, devices, Page, webkit } from 'playwright';

/**
 * Playwright can't drive a real iOS WebView, so this emulates an iPhone by
 * running the Mobile test bundle in WebKit with an iPhone device profile. The
 * native Capacitor plugins don't exist in a browser, so the Mobile app falls
 * back to the DOM platform implementations, just like the Web app.
 */
const host = 'localhost';
const iPhone = devices['iPhone 15'];

describe('iOS (emulated WebKit)', () => {
  let browser: Browser;
  let context: BrowserContext;
  let page: Page;
  let port: number;

  beforeAll(async () => {
    port = await getPort();
    await setupServer({
      command: `http-server "${path.resolve(
        'apps',
        'mobile',
        'dist',
        'test',
      )}" --port ${port} -a ${host}`,
      port,
      usedPortAction: 'error',
    });
    browser = await webkit.launch({ headless: !process.env.PWDEBUG });
  });

  beforeEach(async () => {
    // The shared tests assert on formatted timestamps, which depend on the time
    // zone and locale, so pin them.
    context = await browser.newContext({
      ...iPhone,
      timezoneId: 'UTC',
      locale: 'en-US',
    });
    await useMockRhymes(context);
    await useMockDefinitions(context);

    page = await context.newPage();

    await Promise.all([
      page.goto(`http://${host}:${port}`, { waitUntil: 'networkidle' }),
      page.waitForSelector('#preload-overlay', { state: 'hidden' }),
    ]);
  });

  afterEach(async () => {
    await page?.close();
    await context?.close();
  });

  afterAll(async () => {
    await browser?.close();
    await stopServer();
  });

  addCommonUiTests(async () => ({ page }));
});
