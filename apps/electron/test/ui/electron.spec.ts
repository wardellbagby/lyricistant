import addCommonUiTests from '@lyricistant/common-ui-tests';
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

    addCommonUiTests(test);
  });
}
