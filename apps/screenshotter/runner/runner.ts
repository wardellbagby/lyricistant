import expect from 'expect';
import path from 'path';
import { pathToFileURL } from 'url';
import { RendererDelegate } from '@lyricistant/common/Delegates';
import {
  ColorScheme,
  DisplayableColorScheme,
  Font,
  ThemeData,
} from '@lyricistant/common/preferences/PreferencesData';
import {
  useMockDefinitions,
  useMockRhymes,
} from '@lyricistant/common-ui-tests';
import { FileHistory } from '@lyricistant/common-platform/history/FileHistory';
import { ScreenshotterPreferences } from '@screenshotter-app/platform/Preferences';
import { SCREENSHOT_LYRICS_NAME } from '@screenshotter-app/platform/SampleNotebook';
import { DateTime } from 'luxon';
import { BrowserContext, chromium, JSHandle, Page } from 'playwright';

interface Device {
  name: string;
  viewport: {
    width: number;
    height: number;
  };
  deviceScaleFactor: number;
  isMobile?: boolean;
}

const devices: Device[] = [
  {
    name: 'electron',
    viewport: {
      width: 1000,
      height: 720,
    },
    deviceScaleFactor: 2.75,
  },
  {
    name: 'ipadPro129',
    viewport: {
      width: 1366,
      height: 1024,
    },
    deviceScaleFactor: 2,
    isMobile: true,
  },
  {
    name: 'ipadPro',
    viewport: {
      width: 1366,
      height: 1024,
    },
    deviceScaleFactor: 2,
    isMobile: true,
  },
  {
    name: 'iPhone13ProMax',
    viewport: {
      width: 428,
      height: 926,
    },
    deviceScaleFactor: 3,
    isMobile: true,
  },
  {
    name: 'iPhone8Plus',
    viewport: {
      width: 414,
      height: 736,
    },
    deviceScaleFactor: 3,
    isMobile: true,
  },
  {
    name: 'androidPhone',
    viewport: {
      width: 393,
      height: 851,
    },
    deviceScaleFactor: 2.75,
    isMobile: true,
  },
  {
    name: 'androidTablet',
    viewport: {
      width: 1138,
      height: 712,
    },
    deviceScaleFactor: 2.25,
    isMobile: true,
  },
];

const lastLine = 'Before I knew, I knew.';
const expectedLyrics = [
  "I've been helpless to your loving.",
  'Got me restless for your touch.',
  "And it's been you since",
  lastLine,
].join('');

const screenshotDate = DateTime.local(2019, 7, 22, 9, 0, 0, 0);

devices.forEach((device) => {
  describe(`Screenshot ${device.name}`, function () {
    let browser: BrowserContext;
    let page: Page;
    let rendererDelegate: JSHandle<RendererDelegate>;
    let fileHistory: JSHandle<FileHistory>;

    this.timeout('120s');

    const screenshot = async (index: number) => {
      await page.screenshot({
        path: path.resolve(__dirname, 'dist', `${index}-${device.name}.png`),
      });
    };

    const setTheme = async (colorScheme: DisplayableColorScheme) => {
      await rendererDelegate.evaluate(
        (delegate, themeData) => {
          delegate.send('theme-updated', themeData);
        },
        {
          colorScheme,
          font: Font.Roboto,
          textSize: 16,
        } as ThemeData,
      );
    };

    const writeLyrics = async () => {
      await page
        .getByRole('region', { name: 'Notebook' })
        .getByRole('button', { name: SCREENSHOT_LYRICS_NAME, exact: false })
        .first()
        .click();

      const editorTextArea = page.locator('.cm-content');
      await editorTextArea.click();
      await page.keyboard.press('ControlOrMeta+End');
      await page.keyboard.press('Enter');
      await page.keyboard.type(lastLine, { delay: 10 });
      await page.waitForTimeout(2000);

      expect(await editorTextArea.textContent()).toBe(expectedLyrics);
    };

    before(async () => {
      browser = await chromium.launchPersistentContext('', {
        ...device,
        args: [
          '--no-sandbox',
          '--disable-gpu',
          '--enable-logging',
          '--allow-file-access-from-files',
        ],
      });

      // The notebook shows when lyrics were modified, so keep that the same in
      // every screenshot.
      await browser.clock.setFixedTime(screenshotDate.toJSDate());

      await useMockRhymes(browser);
      await useMockDefinitions(browser);
    });

    beforeEach(async () => {
      page = await browser.newPage();
      await page.goto(
        pathToFileURL(
          path.resolve('apps/screenshotter/dist/development/index.html'),
        ).toString(),
        {
          waitUntil: 'networkidle',
        },
      );
      rendererDelegate = (await page.evaluateHandle(
        () => window.rendererDelegate,
      )) as JSHandle<RendererDelegate>;
      fileHistory = (await page.evaluateHandle(
        () => window.fileHistory,
      )) as JSHandle<FileHistory>;
      await page.evaluate((mobile) => {
        const prefs: ScreenshotterPreferences = window.preferences;
        prefs.showToggleButton(!!mobile);
      }, device.isMobile);
    });

    afterEach(async () => {
      await page.evaluate(() => window.localStorage.clear());
      await page.evaluate(() => window.sessionStorage.clear());
      await page.close();
    });

    after(async () => {
      await browser.close();
    });

    it('screenshots the notebook', async () => {
      await setTheme(ColorScheme.Dark);
      await page.getByRole('region', { name: 'Notebook' }).waitFor();
      await page.waitForTimeout(2000);

      await screenshot(1);
    });

    it('screenshots searching the notebook', async () => {
      await setTheme(ColorScheme.Dark);
      await page.getByLabel('Search lyrics').fill('you');
      await page.waitForTimeout(2000);

      await screenshot(2);
    });

    it('screenshots dark mode with lyrics!', async () => {
      await setTheme(ColorScheme.Dark);
      await writeLyrics();

      await screenshot(3);
    });

    it('screenshots light mode with lyrics', async () => {
      await setTheme(ColorScheme.Light);
      await writeLyrics();

      await screenshot(4);
    });

    it('screenshots showing dictionary', async () => {
      await writeLyrics();

      await page.click("[aria-label='Dictionary Tab']");
      await page.waitForTimeout(2000);

      await screenshot(5);
    });

    it('screenshots file history', async () => {
      await writeLyrics();

      await fileHistory.evaluate(
        (history, data) => {
          history.deserialize({
            version: 1,
            data,
          });
        },
        JSON.stringify(
          [10, 8, 5, 2, 0].map((days) => ({
            time: screenshotDate.minus({ days }),
            patches: [],
          })),
        ),
      );

      const overflowMenuButton = page.locator(
        "[aria-label='Additional Menu Buttons']",
      );
      if (await overflowMenuButton.isVisible()) {
        await overflowMenuButton.click();
      }

      await page.click("[aria-label='View file history']");
      await page.waitForTimeout(2000);

      await screenshot(6);
    });

    it('screenshots preferences', async () => {
      await page
        .getByRole('region', { name: 'Notebook' })
        .getByRole('button', { name: 'More options' })
        .click();
      await page.getByRole('menuitem', { name: 'Settings' }).click();
      await page.waitForTimeout(2000);

      await screenshot(7);
    });
  });
});
