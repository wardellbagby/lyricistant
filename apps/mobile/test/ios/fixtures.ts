import { test as base } from '@playwright/test';
import {
  enterEditor,
  useMockDefinitions,
  useMockRhymes,
  waitForAppReady,
} from '@lyricistant/common-ui-tests';

export const test = base.extend({
  page: async ({ page, context }, use) => {
    await useMockRhymes(context);
    await useMockDefinitions(context);

    await page.goto('/');
    await waitForAppReady(page);
    // The app launches into the lyrics notebook; the shared tests need the editor.
    await enterEditor(page);

    await use(page);
  },
});

export { expect } from '@playwright/test';
