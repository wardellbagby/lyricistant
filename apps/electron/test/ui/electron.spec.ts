import fs from 'fs';
import os from 'os';
import path from 'path';
import addCommonUiTests, {
  clickMenuButton,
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

        await clickMenuButton(page, 'Back to library');
        await page.getByRole('button', { name: 'More options' }).click();
        await page.getByRole('menuitem', { name: 'Import lyrics' }).click();

        await expect(page.getByText('Imported 2 lyrics.')).toBeVisible();
        const entries = page.getByRole('listitem');
        await expect(entries).toHaveCount(2);
        // Imported lyrics are named after the files they came from.
        await expect(entries.filter({ hasText: 'first' })).toHaveCount(1);
        await expect(entries.filter({ hasText: 'second' })).toHaveCount(1);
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

    addCommonUiTests(test);
  });
}
