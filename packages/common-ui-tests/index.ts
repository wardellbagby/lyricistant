import { expect, Page, TestType } from '@playwright/test';
import {
  clickMenuButton,
  DECENT_FILE_HISTORY,
  DECENT_LYRICS,
  dropFile,
  getEditor,
  HELLO_WORLD_LYRICS_V1_FILE,
  HELLO_WORLD_PLAIN_TEXT_FILE,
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

/**
 * Registers the UI tests that every platform must pass. Call this from within
 * a `test.describe` (or at the top level) of a platform's spec file, passing in
 * that platform's `test`.
 */
export default (test: CommonUiTest) => {
  test('shows a prompt when creating a new file with changes', async ({
    page,
  }) => {
    const text = 'The Soul';
    const editor = getEditor(page);

    await editor.click();
    await editor.pressSequentially(text);
    await expect(editor).toHaveText(text);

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
};
