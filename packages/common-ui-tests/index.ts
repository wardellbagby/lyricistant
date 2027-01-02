import { expect, Locator, Page, TestType } from '@playwright/test';
import {
  clickMenuButton,
  DECENT_FILE_HISTORY,
  DECENT_LYRICS,
  dropFile,
  getEditor,
  getNewLyricsButton,
  HELLO_WORLD_LYRICS_V1_FILE,
  HELLO_WORLD_PLAIN_TEXT_FILE,
  longPress,
  setStorageMode,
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
  const supportsNotebook = options.supportsNotebook !== false;

  /**
   * Lyrics in the notebook save on their own and have no new file button, and
   * files dropped in the notebook join it, so file tests need files mode.
   */
  const useFiles = async (page: Page) => {
    if (supportsNotebook) {
      await setStorageMode(page, 'Files (saved on device)');
      await expect(
        page.getByRole('button', { name: 'Back to notebook' }),
      ).toBeHidden();
    }
  };

  test('shows a prompt when creating a new file with changes', async ({
    page,
  }) => {
    const text = 'The Soul';
    await useFiles(page);
    await dropFile(page, HELLO_WORLD_PLAIN_TEXT_FILE);
    await expect(page.getByText('Hello World!')).toBeVisible();

    const editor = getEditor(page);

    await editor.click();
    await editor.pressSequentially(text);
    await expect(editor).toContainText(text);

    await clickMenuButton(page, 'New file');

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

      await useFiles(page);
      await dropFile(page, file);
      await expect(editor.getByText('Hello World!')).toBeVisible();

      await clickMenuButton(page, 'New file');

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

  test('scrolls every line of the editor into view', async ({ page }) => {
    const lineCount = 200;
    const lines = Array.from(
      { length: lineCount },
      (_, index) => `Line number ${index + 1}`,
    );
    const editor = getEditor(page);
    const firstLine = editor.getByText(lines[0], { exact: true });
    const lastLine = editor.getByText(lines[lineCount - 1], { exact: true });
    const scroller = page.locator('.cm-scroller');

    await dropFile(page, {
      metadata: { path: 'long.txt' },
      data: lines.join('\n'),
    });
    await expect(firstLine).toBeVisible();

    const { scrollHeight, clientHeight } = await scroller.evaluate(
      (element) => ({
        scrollHeight: element.scrollHeight,
        clientHeight: element.clientHeight,
      }),
    );
    expect(scrollHeight).toBeGreaterThan(clientHeight);

    // Mobile WebKit has no mouse wheel, and CodeMirror only renders lines near
    // the viewport, so keep scrolling to the furthest rendered line instead.
    const scrollUntilVisible = async (
      furthestRenderedLine: Locator,
      target: Locator,
    ) => {
      await expect(async () => {
        await furthestRenderedLine.scrollIntoViewIfNeeded();
        await expect(target).toBeInViewport({ timeout: 500 });
      }).toPass({ timeout: 15_000 });
    };
    const renderedLines = editor.locator('.cm-line');

    // A trial click fails if anything, like the detail pane, covers the line.
    const expectUncovered = (line: Locator) =>
      line.click({ trial: true, timeout: 5_000 });

    await scrollUntilVisible(renderedLines.last(), lastLine);
    await expectUncovered(lastLine);
    await expect(firstLine).not.toBeInViewport();

    await scrollUntilVisible(renderedLines.first(), firstLine);
    await expectUncovered(firstLine);
    await expect(lastLine).not.toBeInViewport();
  });

  // Platforms that can't store lyrics durably (e.g., the web) don't have a
  // notebook, so none of its tests apply to them.
  if (supportsNotebook) {
    test('shows saved lyrics in the notebook and reopens them', async ({
      page,
    }) => {
      const text = `Hello darkness ${Date.now()}`;

      const editor = getEditor(page);
      await editor.click();
      await editor.pressSequentially(text);
      await expect(editor).toHaveText(text);

      await clickMenuButton(page, 'Back to notebook');
      await expect(getNewLyricsButton(page)).toBeVisible();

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
      const name = `Song ${Date.now()}`;

      await page.getByRole('button', { name: /^Rename / }).click();
      await page.getByLabel('Lyrics title').fill(name);
      await page.keyboard.press('Enter');
      await expect(
        page.getByRole('button', { name: `Rename ${name}` }),
      ).toBeVisible();

      await clickMenuButton(page, 'Back to notebook');
      await expect(getNewLyricsButton(page)).toBeVisible();

      await expect(
        page.getByRole('listitem').filter({ hasText: name }),
      ).toHaveCount(1);
    });

    /** Writes new lyrics with the given first line, then goes back to the list. */
    const writeLyricsAndReturnToNotebook = async (page: Page, text: string) => {
      const editor = getEditor(page);
      await editor.click();
      await editor.pressSequentially(text);
      await expect(editor).toHaveText(text);

      await clickMenuButton(page, 'Back to notebook');
      await expect(getNewLyricsButton(page)).toBeVisible();
      // The editor slides out over the notebook; let it finish so that it isn't
      // in the way of what the test does next (e.g., a long press).
      await expect(editor).toBeHidden();
    };

    test('renames lyrics from the notebook with a long press', async ({
      page,
    }) => {
      const text = `Long press rename ${Date.now()}`;
      const name = `Renamed ${Date.now()}`;
      await writeLyricsAndReturnToNotebook(page, text);

      // Rename and delete aren't available until the row is long pressed.
      const rename = page.getByRole('menuitem', { name: 'Rename' });
      await expect(rename).toBeHidden();
      await longPress(
        page.getByRole('listitem').filter({ hasText: text }),
        rename,
      );
      await rename.click();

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

    test('deletes lyrics from the notebook with a long press', async ({
      page,
    }) => {
      const text = `Long press delete ${Date.now()}`;
      await writeLyricsAndReturnToNotebook(page, text);

      const entry = page.getByRole('listitem').filter({ hasText: text });
      const deleteItem = page.getByRole('menuitem', { name: 'Delete' });
      await longPress(entry, deleteItem);
      await deleteItem.click();
      await page
        .getByRole('dialog')
        .getByRole('button', { name: 'Delete' })
        .click();

      await expect(entry).toHaveCount(0);
    });

    test('adds a file dropped in the notebook to the notebook', async ({
      page,
    }) => {
      await dropFile(page, HELLO_WORLD_PLAIN_TEXT_FILE);
      await expect(getEditor(page).getByText('Hello World!')).toBeVisible();

      await clickMenuButton(page, 'Back to notebook');
      await expect(getNewLyricsButton(page)).toBeVisible();
      await expect(
        page.getByRole('listitem').filter({ hasText: 'Hello World!' }),
      ).toHaveCount(1);
    });

    test('switches from the notebook to files and back', async ({ page }) => {
      // Lyrics in the notebook have a way back to it; plain files don't.
      const backButton = page.getByRole('button', { name: 'Back to notebook' });
      await expect(backButton).toBeVisible();
      await setStorageMode(page, 'Files (saved on device)');
      await expect(backButton).toBeHidden();

      // With nothing saved, the notebook opens straight into new lyrics.
      await setStorageMode(page, 'Notebook (saved in the app)');
      await expect(backButton).toBeVisible();
      await clickMenuButton(page, 'Back to notebook');
      await expect(getNewLyricsButton(page)).toBeVisible();
    });
  }
};
