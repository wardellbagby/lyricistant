import { readFileSync } from 'fs';
import path from 'path';
import { FileMetadata } from '@lyricistant/common/files/PlatformFile';
import { expect, Page } from '@playwright/test';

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
 * Waits until the app has finished booting: the preload overlay is gone and the
 * editor is interactive. Prefer this to waiting on network idleness, which says
 * nothing about whether the UI is actually ready.
 */
export const waitForAppReady = async (page: Page) => {
  await expect(page.locator('#preload-overlay')).toBeHidden();
  await expect(getEditor(page)).toBeVisible();
};

/**
 * Clicks a menu button, regardless of whether the current layout shows it in
 * the menu bar or tucks it into the overflow menu.
 *
 * The whole decision is retried, since the layout can change underneath us
 * (e.g., a window resize that hasn't finished settling).
 */
export const clickMenuButton = async (page: Page, name: string) => {
  const overflowButton = page.getByRole('button', {
    name: 'Additional Menu Buttons',
  });
  const menuBarButton = page.getByRole('button', { name, exact: true });
  const overflowItem = page.getByRole('menuitem', { name, exact: true });

  await expect(async () => {
    if (await menuBarButton.isVisible()) {
      await menuBarButton.click({ timeout: 2_000 });
      return;
    }
    if (!(await overflowItem.isVisible())) {
      await overflowButton.click({ timeout: 2_000 });
    }
    await overflowItem.click({ timeout: 2_000 });
  }, `Clicking menu button "${name}"`).toPass();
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
