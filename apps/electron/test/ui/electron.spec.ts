import fs from 'fs';
import os from 'os';
import path from 'path';
import addCommonUiTests, {
  clickMenuButton,
  getEditor,
  waitForAppReady,
} from '@lyricistant/common-ui-tests';
import { expect, test, WindowSize } from './fixtures';

const windowSizes: { label: string; size: WindowSize | null }[] = [
  { label: 'default', size: null },
  { label: '500 x 500', size: { width: 500, height: 500 } },
  { label: '1200 x 1200', size: { width: 1200, height: 1200 } },
];

for (const { label, size } of windowSizes) {
  test.describe(`Electron launch - ${label}`, () => {
    test.use({ windowSize: size });

    test('shows a single window', async ({ electronApp, page }) => {
      expect(page).toBeDefined();
      expect(electronApp.windows()).toHaveLength(1);
    });

    test('has a title of untitled', async ({ page }) => {
      await expect(page).toHaveTitle('Untitled');
    });

    test('has no Open, Open recent, Save or Save as in the File menu', async ({
      electronApp,
    }) => {
      // Closing the app before it's ready hangs.
      await waitForAppReady(await electronApp.firstWindow());
      const fileMenuLabels = () =>
        electronApp.evaluate(({ Menu }) =>
          Menu.getApplicationMenu()
            .items.find((item) => item.label === 'File')
            .submenu.items.map((item) => item.label),
        );
      // The menu is built just after the app starts.
      await expect.poll(fileMenuLabels).toContain('New');
      // Lyrics are opened from the notebook, and save themselves.
      expect(await fileMenuLabels()).not.toContain('Open...');
      expect(await fileMenuLabels()).not.toContain('Open recent');
      expect(await fileMenuLabels()).not.toContain('Save');
      expect(await fileMenuLabels()).not.toContain('Save as...');
    });

    test('imports lyrics from several files', async ({ electronApp, page }) => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lyricistant-import-'));
      const files = [
        ['first.txt', 'Imported first line'],
        ['second.txt', 'Imported second line'],
      ].map(([name, text]) => {
        const file = path.join(dir, name);
        fs.writeFileSync(file, text);
        return file;
      });
      try {
        // The native file dialog can't be driven, so answer it directly.
        await electronApp.evaluate(({ dialog }, filePaths) => {
          dialog.showOpenDialog = async () => ({ canceled: false, filePaths });
        }, files);

        await clickMenuButton(page, 'Back to notebook');
        await page.getByRole('button', { name: 'More options' }).click();
        await page.getByRole('menuitem', { name: 'Import lyrics' }).click();

        await expect(page.getByText('Imported 2 lyrics.')).toBeVisible();
        const entries = page.getByRole('listitem');
        await expect(entries).toHaveCount(2);
        // Imported lyrics are named after the files they came from.
        await expect(entries.getByText('first', { exact: true })).toHaveCount(
          1,
        );
        await expect(entries.getByText('second', { exact: true })).toHaveCount(
          1,
        );
        await expect(
          entries.filter({ hasText: 'Imported first line' }),
        ).toHaveCount(1);
        await expect(
          entries.filter({ hasText: 'Imported second line' }),
        ).toHaveCount(1);
      } finally {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    });

    test('exports all lyrics as a zip, and imports them again', async ({
      electronApp,
      page,
    }) => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lyricistant-export-'));
      const zipPath = path.join(dir, 'notebook.zip');
      try {
        const editor = getEditor(page);
        await editor.click();
        await editor.pressSequentially('Exported line');
        await expect(editor).toHaveText('Exported line');

        // The native save dialog can't be driven, so answer it directly.
        await electronApp.evaluate(({ dialog }, filePath) => {
          dialog.showSaveDialog = async () => ({ canceled: false, filePath });
        }, zipPath);

        await clickMenuButton(page, 'Back to notebook');
        await page.getByRole('button', { name: 'More options' }).click();
        await page.getByRole('menuitem', { name: 'Export all lyrics' }).click();

        await expect(page.getByText('Exported 1 lyric.')).toBeVisible();
        // A zip of .lyrics files, which are zips themselves.
        const bytes = fs.readFileSync(zipPath);
        expect([...bytes.subarray(0, 4)]).toEqual([80, 75, 3, 4]);
        // Named after the lyrics, not the file they're stored in.
        expect(bytes.includes(Buffer.from('Exported line.lyrics'))).toBe(true);

        await electronApp.evaluate(({ dialog }, filePath) => {
          dialog.showOpenDialog = async () => ({
            canceled: false,
            filePaths: [filePath],
          });
        }, zipPath);
        await page.getByRole('button', { name: 'More options' }).click();
        await page.getByRole('menuitem', { name: 'Import lyrics' }).click();

        await expect(page.getByText('Imported 1 lyric.')).toBeVisible();
      } finally {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    });

    addCommonUiTests(test);
  });
}
