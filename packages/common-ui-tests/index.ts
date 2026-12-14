import { expect, Page, TestType } from '@playwright/test';
import {
  clickMenuButton,
  DECENT_FILE_HISTORY,
  DECENT_LYRICS,
  dropFile,
  getEditor,
  HELLO_WORLD_LYRICS_V1_FILE,
  HELLO_WORLD_PLAIN_TEXT_FILE,
  longPress,
} from './utilities';

export * from './utilities';
export * from './responses';

/**
 * The only thing the shared tests need from a platform: a `page` that has
 * already booted the app. How that page is obtained (a browser, an Electron
 * window, an Android WebView, ...) is up to each platform's own fixtures.
 */
export type CommonUiTest = TestType<{ page: Page }, object>;

const discardPrompt = (page: Page) =>
  page.getByText('Discard unsaved changes?');

export interface CommonUiTestOptions {
  /** Whether the platform has the notebook. Defaults to true. */
  supportsNotebook?: boolean;
}

/**
 * Registers the UI tests that every platform must pass. Call this from within
 * a `test.describe` (or at the top level) of a platform's spec file, passing in
 * that platform's `test`.
 */
export default (test: CommonUiTest, options: CommonUiTestOptions = {}) => {
  test('shows a prompt when creating a new file with changes', async ({
    page,
  }) => {
    const text = 'The Soul';
    // Lyrics in the library save on their own and have no new file button, so
    // start from a file opened from outside the library.
    await dropFile(page, HELLO_WORLD_PLAIN_TEXT_FILE);
    await expect(page.getByText('Hello World!')).toBeVisible();

    const editor = getEditor(page);

    await editor.click();
    await editor.pressSequentially(text);
    await expect(editor).toContainText(text);

    await page.getByRole('button', { name: 'New file' }).click();

    await expect(discardPrompt(page)).toBeVisible();
  });

  for (const [description, file] of [
    ['plain text', HELLO_WORLD_PLAIN_TEXT_FILE],
    ['lyrics', HELLO_WORLD_LYRICS_V1_FILE],
  ] as const) {
    test(`does not show a prompt when creating a new file after loading a ${description} file`, async ({
      page,
    }) => {
      const editor = getEditor(page);

      await dropFile(page, file);
      await expect(editor.getByText('Hello World!')).toBeVisible();

      await page.getByRole('button', { name: 'New file' }).click();

      // Asserting that the file was replaced proves the new file was created
      // without ever asking, rather than only that the prompt isn't showing
      // yet.
      await expect(editor.getByText('Hello World!')).toBeHidden();
      await expect(discardPrompt(page)).toBeHidden();
    });
  }

  test('shows preferences', async ({ page }) => {
    await clickMenuButton(page, 'Open preferences');

    const preferencesHeader = page.getByRole('heading', {
      name: 'Preferences',
    });
    const aboutButton = page.getByText('About');

    await expect(preferencesHeader).toBeVisible();
    await expect(aboutButton).toBeVisible();

    await page.getByRole('button', { name: 'Save' }).click();

    await expect(preferencesHeader).toBeHidden();
    await expect(aboutButton).toBeHidden();
  });

  test('loads v2 file history', async ({ page }) => {
    // WebKit formats this as "Jun 29, 2025 at 7:52:03 PM" while Chromium and
    // Firefox use a comma, so accept either. The time zone is pinned to UTC by
    // each platform's setup.
    const firstLineChangeLabel = /Jun 29, 2025(,| at) 7:52:03 PM/;
    const lyrics = getEditor(page).getByText(DECENT_LYRICS);

    await dropFile(page, DECENT_FILE_HISTORY);
    await expect(lyrics).toBeVisible();

    await clickMenuButton(page, 'View file history');

    await expect(
      page.getByRole('heading', { name: 'File history' }),
    ).toBeVisible();

    await page.getByText(firstLineChangeLabel).click();
    await page.getByText('Apply').click();

    await expect(lyrics).toBeHidden();
  });

  // Platforms that can't store lyrics durably (e.g., the web) don't have a
  // notebook, so none of its tests apply to them.
  if (options.supportsNotebook !== false) {
    test('shows saved lyrics in the library and reopens them', async ({
      page,
    }) => {
      const text = `Hello darkness ${Date.now()}`;

      const editor = getEditor(page);
      await editor.click();
      await editor.pressSequentially(text);
      await expect(editor).toHaveText(text);

      await clickMenuButton(page, 'Back to library');
      await expect(
        page.getByRole('button', { name: 'New lyrics' }),
      ).toBeVisible();

      const entry = page.getByRole('listitem').filter({ hasText: text });
      await expect(entry).toHaveCount(1);
      // With no name chosen, the first line is the title.
      await expect(
        entry.getByText(text, { exact: true }).first(),
      ).toBeVisible();

      await entry.getByRole('button').first().click();

      // The platform opens the lyrics asynchronously.
      await expect(getEditor(page)).toHaveText(text);
    });

    test('renames lyrics from the editor', async ({ page }) => {
      // The title is only in the editor in the small layout (the "md" breakpoint
      // is 900px); larger layouts rename from the notebook.
      const isSmallLayout = await page.evaluate(() => window.innerWidth < 900);
      test.skip(!isSmallLayout, 'The title is only shown in the small layout');

      const name = `Song ${Date.now()}`;

      await page.getByRole('button', { name: /^Rename / }).click();
      await page.getByLabel('Lyrics title').fill(name);
      await page.keyboard.press('Enter');
      await expect(
        page.getByRole('button', { name: `Rename ${name}` }),
      ).toBeVisible();

      await clickMenuButton(page, 'Back to library');
      await expect(
        page.getByRole('button', { name: 'New lyrics' }),
      ).toBeVisible();

      await expect(
        page.getByRole('listitem').filter({ hasText: name }),
      ).toHaveCount(1);
    });

    /** Writes new lyrics with the given first line, then goes back to the list. */
    const writeLyricsAndReturnToLibrary = async (page: Page, text: string) => {
      const editor = getEditor(page);
      await editor.click();
      await editor.pressSequentially(text);
      await expect(editor).toHaveText(text);

      await clickMenuButton(page, 'Back to library');
      await expect(
        page.getByRole('button', { name: 'New lyrics' }),
      ).toBeVisible();
      // The editor slides out over the notebook; let it finish so that it isn't
      // in the way of what the test does next (e.g., a long press).
      await expect(editor).toBeHidden();
    };

    test('renames lyrics from the library with a long press', async ({
      page,
    }) => {
      const text = `Long press rename ${Date.now()}`;
      const name = `Renamed ${Date.now()}`;
      await writeLyricsAndReturnToLibrary(page, text);

      // Rename and delete aren't available until the row is long pressed.
      await expect(page.getByRole('menuitem', { name: 'Rename' })).toBeHidden();
      await longPress(page.getByRole('listitem').filter({ hasText: text }));
      await page.getByRole('menuitem', { name: 'Rename' }).click();

      await page.getByRole('textbox', { name: 'Name' }).fill(name);
      await page
        .getByRole('dialog')
        .getByRole('button', { name: 'Rename' })
        .click();

      await expect(
        page.getByRole('listitem').filter({ hasText: name }),
      ).toHaveCount(1);
      // The long press must not have opened the lyrics.
      await expect(getEditor(page)).toBeHidden();
    });

    test('deletes lyrics from the library with a long press', async ({
      page,
    }) => {
      const text = `Long press delete ${Date.now()}`;
      await writeLyricsAndReturnToLibrary(page, text);

      const entry = page.getByRole('listitem').filter({ hasText: text });
      await longPress(entry);
      await page.getByRole('menuitem', { name: 'Delete' }).click();
      await page
        .getByRole('dialog')
        .getByRole('button', { name: 'Delete' })
        .click();

      await expect(entry).toHaveCount(0);
    });

    test('switches from the notebook to files and back', async ({ page }) => {
      const setMode = async (mode: string) => {
        await clickMenuButton(page, 'Open preferences');
        // The selects have no accessible names, so find it by its current value.
        await page
          .getByRole('combobox')
          .filter({ hasText: /^(Notebook|Files) \(/ })
          .click();
        await page.getByRole('option', { name: mode }).click();
        await page.getByRole('button', { name: 'Save' }).click();
      };

      // Lyrics in the notebook have a way back to it; plain files don't.
      const backButton = page.getByRole('button', { name: 'Back to library' });
      await expect(backButton).toBeVisible();
      await setMode('Files (open and save)');
      await expect(backButton).toBeHidden();

      // With nothing saved, the notebook opens straight into new lyrics.
      await setMode('Notebook (saved in the app)');
      await expect(backButton).toBeVisible();
      await clickMenuButton(page, 'Back to library');
      await expect(
        page.getByRole('button', { name: 'New lyrics' }),
      ).toBeVisible();
    });
  }
};
