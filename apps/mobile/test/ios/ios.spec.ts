import addCommonUiTests from '@lyricistant/common-ui-tests';
import { test } from './fixtures';

test.describe('iOS (emulated WebKit)', () => {
  addCommonUiTests(test);
});
