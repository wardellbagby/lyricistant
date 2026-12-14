import addCommonUiTests, {
  clickMenuButton,
} from '@lyricistant/common-ui-tests';
import { expect, test } from './fixtures';

test.describe('Web', () => {
  test('has a title of Lyricistant', async ({ page }) => {
    await expect(page).toHaveTitle('Lyricistant');
  });

  test('shows downloads', async ({ page }) => {
    const downloadText = page.getByText('Download Lyricistant');
    await expect(downloadText).toHaveCount(0);

    await clickMenuButton(page, 'Download Lyricistant');
    await expect(downloadText.first()).toBeVisible();

    await page.getByRole('button', { name: 'Close' }).click();
    await expect(downloadText).toHaveCount(0);
  });

  addCommonUiTests(test, { supportsNotebook: false });
});
