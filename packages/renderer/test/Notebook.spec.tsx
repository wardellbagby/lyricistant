import { expect } from '@jest/globals';
import {
  PreferencesData,
  StorageMode,
} from '@lyricistant/common/preferences/PreferencesData';
import { UiConfig } from '@lyricistant/common/ui/UiConfig';
import { formatLastModified } from '@lyricistant/renderer/notebook/formatLastModified';
import {
  NotebookScreen,
  useLeaveEditor,
} from '@lyricistant/renderer/notebook/NotebookScreen';
import { configure, screen, within } from '@testing-library/dom';
import { act, cleanup, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { MockLogger } from './MockLogger';
import { MockPlatformDelegate } from './MockPlatformDelegate';
import { render } from './Wrappers';

describe('formatLastModified', () => {
  const now = new Date(2026, 5, 15, 14, 30).getTime();

  it('shows the time for today', () => {
    const earlier = new Date(2026, 5, 15, 9, 5).getTime();

    expect(formatLastModified(earlier, now, 'en-US')).toBe('9:05 AM');
  });

  it('shows the date for other days', () => {
    const earlier = new Date(2026, 4, 2, 9, 5).getTime();

    expect(formatLastModified(earlier, now, 'en-US')).toBe('May 2, 2026');
  });
});

/**
 * jsdom doesn't lay anything out, so every element is 0px by 0px, and the
 * notebook's list would think there's no room to show any lyrics. Gives every
 * element a size instead.
 */
const fakeLayout = (
  sizes: Partial<
    Record<'clientWidth' | 'clientHeight' | 'offsetHeight', number>
  >,
) => {
  const originals = Object.keys(sizes).map(
    (key) =>
      [
        key,
        Object.getOwnPropertyDescriptor(HTMLElement.prototype, key),
      ] as const,
  );
  Object.entries(sizes).forEach(([key, value]) =>
    Object.defineProperty(HTMLElement.prototype, key, {
      configurable: true,
      get: () => value,
    }),
  );
  return () =>
    originals.forEach(([key, descriptor]) => {
      if (descriptor) {
        Object.defineProperty(HTMLElement.prototype, key, descriptor);
      } else {
        // It came from further up the prototype chain (e.g., Element).
        delete HTMLElement.prototype[key as keyof HTMLElement];
      }
    });
};

describe('Notebook screen', () => {
  let platformDelegate: MockPlatformDelegate;
  let restoreLayout: () => void;

  beforeAll(() => {
    restoreLayout = fakeLayout({ clientWidth: 1000, clientHeight: 800 });
  });

  afterAll(() => {
    restoreLayout();
  });

  // MockPlatformDelegate.send is loosely typed, so assert through a plain mock.
  const sent = () => platformDelegate.send as unknown as jest.Mock;
  const entries = [
    {
      id: 'b.lyrics',
      name: 'Second',
      hasCustomName: true,
      lastModified: new Date(2026, 4, 2).getTime(),
      firstLine: 'Another line',
    },
    {
      id: 'a.lyrics',
      name: 'First',
      hasCustomName: false,
      lastModified: new Date(2026, 3, 1).getTime(),
      firstLine: 'Hello darkness',
    },
  ];

  beforeEach(async () => {
    configure({ asyncUtilTimeout: process.env.CI ? 3_000 : 1_000 });
    platformDelegate = new MockPlatformDelegate();
    window.platformDelegate = platformDelegate;
    window.logger = new MockLogger();

    await act(() => render(<NotebookScreen />));
    await platformDelegate.invoke('notebook-listed', entries);
  });

  afterEach(() => {
    platformDelegate.clear();
  });

  it('shows the name, date and first line of each lyric', () => {
    const items = screen.getAllByRole('listitem');

    expect(items).toHaveLength(2);
    expect(within(items[0]).getByText('Second')).toBeTruthy();
    expect(within(items[0]).getByText('Another line')).toBeTruthy();
    expect(within(items[0]).getByText(/2026/)).toBeTruthy();
    expect(within(items[1]).getByText('First')).toBeTruthy();
  });

  describe('syncing', () => {
    it('shows nothing until the platform says it is syncing', () => {
      expect(screen.queryByLabelText('Syncing')).toBeNull();
      expect(screen.queryByLabelText('Synced. Sync again')).toBeNull();
    });

    it('shows a spinner while syncing', async () => {
      await platformDelegate.invoke('notebook-sync-status', 'syncing');

      expect(screen.getByLabelText('Syncing')).toBeTruthy();
      expect(screen.queryByLabelText('Synced. Sync again')).toBeNull();
    });

    it('shows a checkmark once synced', async () => {
      await platformDelegate.invoke('notebook-sync-status', 'syncing');
      await platformDelegate.invoke('notebook-sync-status', 'synced');

      expect(screen.getByLabelText('Synced. Sync again')).toBeTruthy();
      expect(screen.queryByLabelText('Syncing')).toBeNull();
    });

    it('shows nothing when syncing is unavailable', async () => {
      await platformDelegate.invoke('notebook-sync-status', 'synced');
      await platformDelegate.invoke('notebook-sync-status', 'unavailable');

      expect(screen.queryByLabelText('Syncing')).toBeNull();
      expect(screen.queryByLabelText('Synced. Sync again')).toBeNull();
    });

    it('asks the platform to sync when the checkmark is pressed', async () => {
      await platformDelegate.invoke('notebook-sync-status', 'synced');

      await userEvent.click(screen.getByLabelText('Synced. Sync again'));

      expect(sent()).toHaveBeenCalledWith('notebook-sync-attempt');
    });
  });

  describe('exporting', () => {
    const showOpen = (value: boolean) =>
      platformDelegate.invoke('ui-config', {
        showOpen: value,
        showNotebook: true,
        showImport: false,
        showDownload: false,
        showBrowserWarning: false,
        promptOnUrlChange: false,
      } as UiConfig);

    it('asks the platform to export everything', async () => {
      await showOpen(true);

      await userEvent.click(screen.getByLabelText('More options'));
      await userEvent.click(
        screen.getByRole('menuitem', { name: 'Export all lyrics' }),
      );

      expect(sent()).toHaveBeenCalledWith('notebook-export-attempt');
    });

    it('cannot export when there is nothing to export', async () => {
      await showOpen(true);
      await platformDelegate.invoke('notebook-listed', []);

      await userEvent.click(screen.getByLabelText('More options'));

      expect(
        screen
          .getByRole('menuitem', { name: 'Export all lyrics' })
          .getAttribute('aria-disabled'),
      ).toBe('true');
    });

    it('does not offer to export without file support', async () => {
      await showOpen(false);

      await userEvent.click(screen.getByLabelText('More options'));

      expect(
        screen.queryByRole('menuitem', { name: 'Export all lyrics' }),
      ).toBeNull();
    });

    it('says how many lyrics were exported', async () => {
      await platformDelegate.invoke('notebook-export-ended', 1);

      expect(await screen.findByText('Exported 1 lyric.')).toBeTruthy();
    });

    it('says when exporting failed', async () => {
      await platformDelegate.invoke('notebook-export-ended', null);

      expect(
        await screen.findByText("Couldn't export your lyrics."),
      ).toBeTruthy();
    });
  });

  describe('deleting everything', () => {
    it('asks the platform to delete everything from the overflow menu', async () => {
      await userEvent.click(screen.getByLabelText('More options'));
      await userEvent.click(
        screen.getByRole('menuitem', { name: 'Delete all lyrics' }),
      );

      expect(sent()).toHaveBeenCalledWith('notebook-delete-all-attempt');
    });

    it('cannot delete everything when there is nothing to delete', async () => {
      await platformDelegate.invoke('notebook-listed', []);

      await userEvent.click(screen.getByLabelText('More options'));

      expect(
        screen
          .getByRole('menuitem', { name: 'Delete all lyrics' })
          .getAttribute('aria-disabled'),
      ).toBe('true');
    });

    it('says how many lyrics were deleted', async () => {
      await platformDelegate.invoke('notebook-delete-all-ended', 2);

      expect(await screen.findByText('Deleted 2 lyrics.')).toBeTruthy();
    });

    it('says when there was nothing to delete', async () => {
      await platformDelegate.invoke('notebook-delete-all-ended', 0);

      expect(
        await screen.findByText(
          'There are no lyrics in the notebook to delete.',
        ),
      ).toBeTruthy();
    });

    it('says when deleting failed', async () => {
      await platformDelegate.invoke('notebook-delete-all-ended', null);

      expect(
        await screen.findByText("Couldn't delete all of your lyrics."),
      ).toBeTruthy();
    });
  });

  describe('importing', () => {
    const uiConfig = (showImport: boolean) =>
      ({
        showImport,
        showNotebook: true,
        showOpen: true,
        showDownload: false,
        showBrowserWarning: false,
        promptOnUrlChange: false,
      }) as UiConfig;

    it('offers to import when the platform can', async () => {
      await platformDelegate.invoke('ui-config', uiConfig(true));

      await userEvent.click(screen.getByLabelText('More options'));
      await userEvent.click(
        screen.getByRole('menuitem', { name: 'Import lyrics' }),
      );

      expect(sent()).toHaveBeenCalledWith('notebook-import-attempt');
    });

    it('does not offer to import when the platform cannot', async () => {
      await platformDelegate.invoke('ui-config', uiConfig(false));

      await userEvent.click(screen.getByLabelText('More options'));

      expect(screen.getByRole('menuitem', { name: 'Settings' })).toBeTruthy();
      expect(
        screen.queryByRole('menuitem', { name: 'Import lyrics' }),
      ).toBeNull();
    });

    it('says how many lyrics were imported', async () => {
      await platformDelegate.invoke('notebook-import-ended', 3, 0);

      expect(await screen.findByText('Imported 3 lyrics.')).toBeTruthy();
    });

    it('says when some lyrics could not be imported', async () => {
      await platformDelegate.invoke('notebook-import-ended', 1, 2);

      expect(
        await screen.findByText("Imported 1 lyric. 2 couldn't be imported."),
      ).toBeTruthy();
    });

    it('says when nothing could be imported', async () => {
      await platformDelegate.invoke('notebook-import-ended', 0, 2);

      expect(
        await screen.findByText("Couldn't import any lyrics."),
      ).toBeTruthy();
    });
  });

  it('is titled Notebook', () => {
    expect(screen.getByRole('heading', { name: 'Notebook' })).toBeTruthy();
  });

  it('never shows the notebook when lyrics are kept in files', async () => {
    await platformDelegate.invoke('prefs-updated', {
      storageMode: StorageMode.Files,
    } as PreferencesData);
    await platformDelegate.invoke('notebook-listed', entries);

    await waitFor(() => expect(screen.queryByText('Notebook')).toBeNull());
  });

  it('never shows the notebook when the platform cannot keep lyrics', async () => {
    await platformDelegate.invoke('ui-config', {
      showNotebook: false,
      showImport: false,
      showOpen: true,
      showDownload: false,
      showBrowserWarning: false,
      promptOnUrlChange: false,
    } as UiConfig);
    await platformDelegate.invoke('notebook-listed', entries);

    await waitFor(() => expect(screen.queryByText('Notebook')).toBeNull());
  });

  it('shows an empty state', async () => {
    await platformDelegate.invoke('notebook-listed', []);

    expect(screen.getByText(/No lyrics yet/)).toBeTruthy();
    expect(screen.queryByPlaceholderText('Search')).toBeNull();
    expect(screen.queryByLabelText('New lyrics')).toBeNull();
  });

  it('creates lyrics from the empty state', async () => {
    await platformDelegate.invoke('notebook-listed', []);
    await userEvent.click(
      screen.getByRole('button', { name: 'Start writing' }),
    );

    expect(sent()).toHaveBeenCalledWith('notebook-new-attempt');
  });

  it('asks the platform to open and create lyrics', async () => {
    await userEvent.click(screen.getByText('First'));
    await userEvent.click(screen.getByLabelText('New lyrics'));

    expect(sent()).toHaveBeenCalledWith('notebook-open-attempt', 'a.lyrics');
    expect(sent()).toHaveBeenCalledWith('notebook-new-attempt');
  });

  it('scrolls the list to the top when making new lyrics, so they are seen', async () => {
    const scrollTo = jest.fn();
    const original = HTMLElement.prototype.scrollTo;
    HTMLElement.prototype.scrollTo = scrollTo;
    try {
      await userEvent.click(screen.getByText('First'));
      scrollTo.mockClear();

      await userEvent.click(screen.getByLabelText('New lyrics'));

      expect(scrollTo).toHaveBeenCalledWith(
        expect.objectContaining({ top: 0 }),
      );
    } finally {
      HTMLElement.prototype.scrollTo = original;
    }
  });

  it('leaves the scroll position alone when opening lyrics', async () => {
    const scrollTo = jest.fn();
    const original = HTMLElement.prototype.scrollTo;
    HTMLElement.prototype.scrollTo = scrollTo;
    try {
      scrollTo.mockClear();

      await userEvent.click(screen.getByText('First'));

      expect(scrollTo).not.toHaveBeenCalled();
    } finally {
      HTMLElement.prototype.scrollTo = original;
    }
  });

  it('renames after confirmation', async () => {
    await longPress('First');
    await userEvent.click(screen.getByRole('menuitem', { name: 'Rename' }));
    const field = screen.getByLabelText('Name');
    await userEvent.clear(field);
    await userEvent.type(field, 'Renamed');
    await userEvent.click(screen.getByRole('button', { name: 'Rename' }));

    expect(sent()).toHaveBeenCalledWith(
      'notebook-rename-attempt',
      'a.lyrics',
      'Renamed',
    );
  });

  it('hides renaming and deleting behind a long press on the row', async () => {
    expect(screen.queryByLabelText('More options for First')).toBeNull();
    expect(screen.queryByRole('menuitem', { name: 'Rename' })).toBeNull();

    await longPress('First');

    expect(screen.getByRole('menuitem', { name: 'Rename' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Delete' })).toBeTruthy();
  });

  it('opens the row menu from the context menu gesture too', async () => {
    fireEvent.contextMenu(screen.getByText('First'));

    expect(screen.getByRole('menuitem', { name: 'Rename' })).toBeTruthy();
  });

  it('does not open the row menu on a short press, and opens the lyrics', async () => {
    await userEvent.click(screen.getByText('First'));

    expect(screen.queryByRole('menuitem', { name: 'Rename' })).toBeNull();
    expect(sent()).toHaveBeenCalledWith('notebook-open-attempt', 'a.lyrics');
  });

  it('does not open the lyrics when a long press ends', async () => {
    await longPress('First');
    await userEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));

    expect(sent()).not.toHaveBeenCalledWith(
      'notebook-open-attempt',
      expect.anything(),
    );
  });

  it('does not open the row menu when the press moves, like when scrolling', async () => {
    const row = screen.getByText('First');
    await userEvent.pointer([
      { keys: '[MouseLeft>]', target: row, coords: { clientX: 0, clientY: 0 } },
      { target: row, coords: { clientX: 80, clientY: 80 } },
    ]);
    await wait(600);
    await userEvent.pointer({ keys: '[/MouseLeft]' });

    expect(screen.queryByRole('menuitem', { name: 'Rename' })).toBeNull();
  });

  it('only prefills the rename field with names the user chose', async () => {
    await longPress('First');
    await userEvent.click(screen.getByRole('menuitem', { name: 'Rename' }));
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('');

    await userEvent.click(screen.getByText('Cancel'));
    await longPress('Second');
    await userEvent.click(screen.getByRole('menuitem', { name: 'Rename' }));
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe(
      'Second',
    );
  });

  it('deletes only after confirmation', async () => {
    await longPress('First');
    await userEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
    expect(sent()).not.toHaveBeenCalledWith(
      'notebook-delete-attempt',
      expect.anything(),
    );

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));

    expect(sent()).toHaveBeenCalledWith('notebook-delete-attempt', 'a.lyrics');
  });

  describe('searching', () => {
    const typeSearch = async (text: string) => {
      const search = screen.getByLabelText('Search lyrics');
      await userEvent.clear(search);
      await userEvent.type(search, text);
    };
    const waitForSearch = (query: string) =>
      waitFor(() =>
        expect(sent()).toHaveBeenLastCalledWith(
          'notebook-search-attempt',
          query,
        ),
      );
    const darknessResult = {
      entry: entries[1],
      titleHighlights: [] as Array<{ start: number; end: number }>,
      snippet: {
        text: 'old friend in the darkness',
        highlights: [{ start: 18, end: 26 }],
      },
    };

    it('asks the platform to search, once the user stops typing', async () => {
      await typeSearch('  darkness ');

      await waitForSearch('darkness');
      expect(
        sent().mock.calls.filter(
          ([channel]) => channel === 'notebook-search-attempt',
        ),
      ).toHaveLength(1);
    });

    it('shows the results, with where they matched', async () => {
      await typeSearch('darkness');
      await waitForSearch('darkness');

      await platformDelegate.invoke('notebook-searched', 'darkness', [
        darknessResult,
      ]);

      const items = screen.getAllByRole('listitem');
      expect(items).toHaveLength(1);
      expect(within(items[0]).getByText('First')).toBeTruthy();
      expect(items[0].querySelector('mark').textContent).toBe('darkness');
      expect(items[0].textContent).toContain('old friend in the darkness');
      expect(items[0].textContent).not.toContain('Hello darkness');
    });

    it('highlights matches in the title', async () => {
      await typeSearch('sec');
      await waitForSearch('sec');

      await platformDelegate.invoke('notebook-searched', 'sec', [
        {
          entry: entries[0],
          titleHighlights: [{ start: 0, end: 3 }],
          snippet: null,
        },
      ]);

      const item = screen.getByRole('listitem');
      expect(item.querySelector('mark').textContent).toBe('Sec');
      expect(within(item).getByText('Another line')).toBeTruthy();
    });

    it('ignores results for anything other than the current search', async () => {
      await typeSearch('darkness');
      await waitForSearch('darkness');

      await platformDelegate.invoke('notebook-searched', 'dark', []);

      expect(screen.getAllByRole('listitem')).toHaveLength(2);
    });

    it('says when nothing matched', async () => {
      await typeSearch('nothing like this');
      await waitForSearch('nothing like this');

      await platformDelegate.invoke(
        'notebook-searched',
        'nothing like this',
        [],
      );

      expect(screen.queryAllByRole('listitem')).toHaveLength(0);
      expect(screen.getByText(/No lyrics match/)).toBeTruthy();
    });

    it('searches again when the notebook changes', async () => {
      await typeSearch('darkness');
      await waitForSearch('darkness');
      sent().mockClear();

      await platformDelegate.invoke('notebook-listed', [entries[1]]);

      await waitForSearch('darkness');
    });

    it('shows a loading screen while a slow search is running', async () => {
      await typeSearch('darkness');
      await waitForSearch('darkness');

      await waitFor(() =>
        expect(screen.getByText('Searching your lyrics…')).toBeTruthy(),
      );
      expect(screen.getByRole('status')).toBeTruthy();

      await platformDelegate.invoke('notebook-searched', 'darkness', [
        darknessResult,
      ]);
      // It stays up for a little while, so it doesn't flicker.
      expect(screen.getByText('Searching your lyrics…')).toBeTruthy();

      await waitFor(() =>
        expect(screen.queryByText('Searching your lyrics…')).toBeNull(),
      );
      expect(screen.getAllByRole('listitem')).toHaveLength(1);
    });

    it('does not show a loading screen for a quick search', async () => {
      await typeSearch('darkness');
      await waitForSearch('darkness');
      await platformDelegate.invoke('notebook-searched', 'darkness', [
        darknessResult,
      ]);

      await new Promise((resolve) => setTimeout(resolve, 400));

      expect(screen.queryByText('Searching your lyrics…')).toBeNull();
    });

    it('shows everything again when the search is cleared', async () => {
      await typeSearch('darkness');
      await waitForSearch('darkness');
      await platformDelegate.invoke('notebook-searched', 'darkness', [
        darknessResult,
      ]);

      await userEvent.click(screen.getByLabelText('Clear search'));

      expect(screen.getAllByRole('listitem')).toHaveLength(2);
      expect(screen.getByText('Hello darkness')).toBeTruthy();
    });
  });

  it('only renders the lyrics that fit on screen', async () => {
    const many = Array.from({ length: 500 }, (_, index) => ({
      id: `${index}.lyrics`,
      name: `Lyrics ${index}`,
      hasCustomName: true,
      lastModified: 500 - index,
      firstLine: '',
    }));
    // Every card is 72px tall, so only about a dozen rows fit in the 800px list.
    const restoreCardLayout = fakeLayout({ offsetHeight: 72 });
    try {
      await platformDelegate.invoke('notebook-listed', many);

      const items = screen.getAllByRole('listitem');
      expect(items.length).toBeGreaterThan(0);
      expect(items.length).toBeLessThan(50);
      expect(screen.getByText('Lyrics 0')).toBeTruthy();
      expect(screen.queryByText('Lyrics 499')).toBeNull();
    } finally {
      restoreCardLayout();
    }
  });

  it('does not offer importing files', () => {
    expect(screen.queryByLabelText('Open file')).toBeNull();
  });

  it('shows settings in an overflow menu', async () => {
    expect(screen.queryByText('Settings')).toBeNull();

    await userEvent.click(screen.getByLabelText('More options'));

    expect(screen.getByRole('menuitem', { name: 'Settings' })).toBeTruthy();
  });

  it('is not a modal dialog', () => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('hides when a file is opened and shows again when listed', async () => {
    await platformDelegate.invoke('file-opened', undefined, 'text', true);
    await waitForHidden();

    await platformDelegate.invoke('notebook-listed', entries);

    expect(screen.getByLabelText('New lyrics')).toBeTruthy();
  });

  it('keeps its scroll position while the editor is showing', async () => {
    const list = () => screen.getByRole('list').parentElement as HTMLElement;
    const before = list();
    before.scrollTop = 40;

    await platformDelegate.invoke('file-opened', undefined, 'text', true);
    await waitForHidden();
    await platformDelegate.invoke('notebook-listed', entries);

    expect(list()).toBe(before);
    expect(list().scrollTop).toBe(40);
  });

  it('tells the platform once the editor has slid away', async () => {
    await platformDelegate.invoke('file-opened', undefined, 'text', true);
    await waitForHidden();
    await platformDelegate.invoke('notebook-listed', entries);

    // Not while it's still on its way out, or its reset would show.
    expect(sent()).not.toHaveBeenCalledWith('notebook-shown');
    await waitFor(() => expect(sent()).toHaveBeenCalledWith('notebook-shown'));
  });

  it('keeps the hidden editor from taking focus while the notebook shows', async () => {
    cleanup();
    await act(() =>
      render(
        <NotebookScreen>
          <button>Editor button</button>
        </NotebookScreen>,
      ),
    );
    const editorLayer = () =>
      screen.getByText('Editor button').parentElement as HTMLElement;

    await platformDelegate.invoke('notebook-listed', entries);
    // Focus left in the editor can scroll the notebook out of view.
    expect(editorLayer().hasAttribute('inert')).toBe(true);

    await platformDelegate.invoke('file-opened', undefined, 'text', true);
    await waitForHidden();
    expect(editorLayer().hasAttribute('inert')).toBe(false);
  });

  describe('leaving the editor', () => {
    const BackButton = () => {
      const leaveEditor = useLeaveEditor();
      return <button onClick={leaveEditor}>Back</button>;
    };
    const editorLayer = () =>
      screen.getByText('Back').parentElement as HTMLElement;
    const progress = () => screen.queryByLabelText('Opening the notebook');

    beforeEach(async () => {
      cleanup();
      await act(() =>
        render(
          <NotebookScreen>
            <BackButton />
          </NotebookScreen>,
        ),
      );
      await platformDelegate.invoke('file-opened', undefined, 'text', true);
      await waitForHidden();
    });

    it('stops taking input as soon as the user asks for the notebook', async () => {
      fireEvent.click(screen.getByText('Back'));

      // Anything typed now would never be saved.
      expect(editorLayer().hasAttribute('inert')).toBe(true);
    });

    it('only says it is working on it once it is taking a while', async () => {
      fireEvent.click(screen.getByText('Back'));

      await wait(100);
      expect(progress()).toBeNull();
      await waitFor(() => expect(progress()).not.toBeNull());

      await platformDelegate.invoke('notebook-listed', entries);
      await waitFor(() => expect(progress()).toBeNull());
    });

    it('takes input again if lyrics are opened instead', async () => {
      fireEvent.click(screen.getByText('Back'));

      await platformDelegate.invoke('file-opened', undefined, 'text', true);

      expect(editorLayer().hasAttribute('inert')).toBe(false);
    });
  });

  it('stays visible when opening a file fails', async () => {
    await platformDelegate.invoke('file-opened', new Error('no'), '', true);

    expect(screen.getByLabelText('New lyrics')).toBeTruthy();
  });
});

const wait = (ms: number) =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });

/** Presses and holds the row with the given text until its menu opens. */
const longPress = async (text: string) => {
  await userEvent.pointer({
    keys: '[MouseLeft>]',
    target: screen.getByText(text),
  });
  await wait(600);
  await userEvent.pointer({ keys: '[/MouseLeft]' });
};

const waitForHidden = async () => {
  await wait(600);
  expect(screen.queryByRole('button', { name: 'New lyrics' })).toBeNull();
};
