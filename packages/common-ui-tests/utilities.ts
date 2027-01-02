import { readFileSync } from 'fs';
import path from 'path';
import { FileMetadata } from '@lyricistant/common/files/PlatformFile';
import { expect, Locator, Page } from '@playwright/test';

interface DroppableFile {
  metadata: FileMetadata;
  data: string | ArrayBuffer;
}

const bufferToArrayBuffer = (buffer: Buffer): ArrayBuffer =>
  buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength,
  ) as ArrayBuffer;

export const resourcesDir = path.resolve(__dirname, 'resources');

/** A plain text file with the text "Hello World!" */
export const HELLO_WORLD_PLAIN_TEXT_FILE: DroppableFile = {
  metadata: {
    path: 'helloworld.txt',
  },
  data: 'Hello World!',
};

/** A Lyrics file with the text "Hello World!" */
export const HELLO_WORLD_LYRICS_V1_FILE: DroppableFile = {
  metadata: {
    path: 'helloworld.lyrics',
  },
  data: bufferToArrayBuffer(
    readFileSync(path.resolve(resourcesDir, 'helloworld.lyrics')),
  ),
};

/**
 * A Lyrics file that uses the V2 File History format.
 *
 * Contains at least two file history, with the second most recent change being
 * a change that changes it such that {@link DECENT_LYRICS} is no longer in the
 * file.
 */
export const DECENT_FILE_HISTORY: DroppableFile = {
  metadata: {
    path: 'decent-filehistory.lyrics',
  },
  data: bufferToArrayBuffer(
    readFileSync(path.resolve(resourcesDir, 'decent-filehistory.lyrics')),
  ),
};

export const DECENT_LYRICS = "Maybe I'm still grieving.";

export const getEditor = (page: Page) => page.getByRole('textbox');

/**
 * The notebook's button for new lyrics: the + next to search, or the "Start
 * writing" button that replaces it when the notebook has no lyrics. Being
 * visible means the notebook is showing.
 */
export const getNewLyricsButton = (page: Page) =>
  page
    .getByRole('button', { name: 'New lyrics' })
    .or(page.getByRole('button', { name: 'Start writing' }));

/**
 * Waits until the app has finished booting: the preload overlay is gone and
 * either the editor or the notebook is interactive. Prefer this to waiting on
 * network idleness, which says nothing about whether the UI is actually ready.
 */
export const waitForAppReady = async (page: Page) => {
  await expect(page.locator('#preload-overlay')).toBeHidden();
  await expect(
    getEditor(page).or(getNewLyricsButton(page)).first(),
  ).toBeVisible();
};

/**
 * Makes sure the editor is showing. With no lyrics saved, Lyricistant launches
 * straight into new lyrics; otherwise it launches into the notebook, and this
 * creates new lyrics from there.
 */
export const enterEditor = async (page: Page) => {
  const newLyricsButton = getNewLyricsButton(page);
  // The app can start on the notebook for a moment before it opens new lyrics.
  await expect(getEditor(page).or(newLyricsButton).first()).toBeVisible();
  if (await newLyricsButton.isVisible()) {
    await newLyricsButton.click();
  }
  await expect(getEditor(page)).toBeVisible();
};

/**
 * Presses and holds the middle of the locator until the long press shows
 * {@link until}, then lets go.
 *
 * Holding for a fixed time isn't enough: when the page is busy (e.g., on a
 * loaded CI machine), the app's long press timer can be overdue when the
 * release arrives, and the browser handles the release first, cancelling the
 * long press.
 *
 * The press is retried since the machine's own cursor can cancel it: as other
 * test windows open and close over it, the page is told the pointer left.
 */
export const longPress = async (locator: Locator, until: Locator) => {
  const page = locator.page();
  await expect(async () => {
    // Hovering waits until the element is stable and actually receives pointer
    // events, e.g., after the screen transition that revealed it has finished.
    await locator.hover();
    await page.mouse.down();
    try {
      await expect(until).toBeVisible({ timeout: 2_000 });
    } catch (error) {
      // Releasing over the element would click it.
      await page.mouse.move(0, 0);
      throw error;
    } finally {
      await page.mouse.up();
    }
  }).toPass({ timeout: 15_000 });
};

/**
 * Clicks a menu button, regardless of whether the current layout shows it in
 * the menu bar or tucks it into the overflow menu.
 *
 * Only finding the button is retried, never the clicks. A click can land and
 * still time out (in WebKit, opening a dialog can block the page for longer
 * than a short click timeout), and retrying it then looks for the button
 * behind the dialog that the first click opened, which never succeeds.
 */
export const clickMenuButton = async (page: Page, name: string) => {
  const overflowButton = page.getByRole('button', {
    name: 'Additional Menu Buttons',
  });
  const menuBarButton = page.getByRole('button', { name, exact: true });
  const overflowItem = page.getByRole('menuitem', { name, exact: true });

  await expect(
    menuBarButton.or(overflowButton).first(),
    `Finding menu button "${name}"`,
  ).toBeVisible();

  if (await menuBarButton.isVisible()) {
    await menuBarButton.click();
    return;
  }
  await overflowButton.click();
  await overflowItem.click();
};

/** Where lyrics are kept, as preferences names the choices. */
export type StorageModeOption =
  'Files (saved on device)' | 'Notebook (saved in the app)';

/** Switches where lyrics are kept through preferences. */
export const setStorageMode = async (page: Page, mode: StorageModeOption) => {
  await clickMenuButton(page, 'Open preferences');
  // The selects have no accessible names, so find it by its current value.
  await page
    .getByRole('combobox')
    .filter({ hasText: /^(Notebook|Files) \(/ })
    .click();
  await page.getByRole('option', { name: mode }).click();
  await page.getByRole('button', { name: 'Save' }).click();
};

/**
 * Simulates dropping a file onto the editor. Callers are responsible for
 * asserting on whatever the drop is supposed to cause.
 */
export const dropFile = async (page: Page, droppableFile: DroppableFile) => {
  let data: string | number[];

  if (typeof droppableFile.data === 'string') {
    data = droppableFile.data;
  } else {
    data = [...new Uint8Array(droppableFile.data)];
  }

  const dataTransfer = await page.evaluateHandle(
    ([meta, fileData]: [FileMetadata, string | number[]]) => {
      const dt = new DataTransfer();

      let fileBit: BlobPart;
      if (typeof fileData === 'string') {
        fileBit = fileData;
      } else {
        fileBit = new Uint8Array(fileData);
      }

      const file = new File([fileBit], meta.name ?? meta.path);
      dt.items.add(file);
      return dt;
    },
    [droppableFile.metadata, data],
  );

  await getEditor(page).dispatchEvent('drop', { dataTransfer });
};
