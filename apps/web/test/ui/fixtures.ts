import { test as base } from '@playwright/test';
import {
  useMockDefinitions,
  useMockRhymes,
  waitForAppReady,
} from '@lyricistant/common-ui-tests';

export interface WebOptions {
  /** Pretend to be a browser that lacks the modern web APIs. */
  forceLegacyWeb: boolean;
}

export const test = base.extend<WebOptions>({
  forceLegacyWeb: [false, { option: true }],
  page: async ({ page, context, forceLegacyWeb }, use) => {
    await useMockRhymes(context);
    await useMockDefinitions(context);

    // The app only checks for the presence of this param, not its value.
    await page.goto(forceLegacyWeb ? '/?forceLegacy=true' : '/');
    await waitForAppReady(page);

    await use(page);
  },
});

export { expect } from '@playwright/test';
