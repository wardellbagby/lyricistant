import { expect } from '@jest/globals';
import {
  PreferencesData,
  StorageMode,
} from '@lyricistant/common/preferences/PreferencesData';
import { UiConfig } from '@lyricistant/common/ui/UiConfig';
import { formatLastModified } from '@lyricistant/renderer/library/formatLastModified';
import { LibraryScreen } from '@lyricistant/renderer/library/LibraryScreen';
import { configure, screen, within } from '@testing-library/dom';
import { act, fireEvent, waitFor } from '@testing-library/react';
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

describe('Library screen', () => {
  let platformDelegate: MockPlatformDelegate;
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

    await act(() => render(<LibraryScreen />));
    await platformDelegate.invoke('library-listed', entries);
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

      expect(sent()).toHaveBeenCalledWith('library-export-attempt');
    });

    it('cannot export when there is nothing to export', async () => {
      await showOpen(true);
      await platformDelegate.invoke('library-listed', []);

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
      await platformDelegate.invoke('library-export-ended', 1);

      expect(await screen.findByText('Exported 1 lyric.')).toBeTruthy();
    });

    it('says when exporting failed', async () => {
      await platformDelegate.invoke('library-export-ended', null);

      expect(
        await screen.findByText("Couldn't export your lyrics."),
      ).toBeTruthy();
    });
  });

  describe('deleting everything', () => {
    it('says how many lyrics were deleted', async () => {
      await platformDelegate.invoke('library-delete-all-ended', 2);

      expect(await screen.findByText('Deleted 2 lyrics.')).toBeTruthy();
    });

    it('says when there was nothing to delete', async () => {
      await platformDelegate.invoke('library-delete-all-ended', 0);

      expect(
        await screen.findByText(
          'There are no lyrics in the notebook to delete.',
        ),
      ).toBeTruthy();
    });

    it('says when deleting failed', async () => {
      await platformDelegate.invoke('library-delete-all-ended', null);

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

      expect(sent()).toHaveBeenCalledWith('library-import-attempt');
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
      await platformDelegate.invoke('library-import-ended', 3, 0);

      expect(await screen.findByText('Imported 3 lyrics.')).toBeTruthy();
    });

    it('says when some lyrics could not be imported', async () => {
      await platformDelegate.invoke('library-import-ended', 1, 2);

      expect(
        await screen.findByText("Imported 1 lyric. 2 couldn't be imported."),
      ).toBeTruthy();
    });

    it('says when nothing could be imported', async () => {
      await platformDelegate.invoke('library-import-ended', 0, 2);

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
    await platformDelegate.invoke('library-listed', entries);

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
    await platformDelegate.invoke('library-listed', entries);

    await waitFor(() => expect(screen.queryByText('Notebook')).toBeNull());
  });

  it('shows an empty state', async () => {
    await platformDelegate.invoke('library-listed', []);

    expect(screen.getByText(/No lyrics yet/)).toBeTruthy();
  });

  it('asks the platform to open and create lyrics', async () => {
    await userEvent.click(screen.getByText('First'));
    await userEvent.click(screen.getByLabelText('New lyrics'));

    expect(sent()).toHaveBeenCalledWith('library-open-attempt', 'a.lyrics');
    expect(sent()).toHaveBeenCalledWith('library-new-attempt');
  });

  it('renames after confirmation', async () => {
    await longPress('First');
    await userEvent.click(screen.getByRole('menuitem', { name: 'Rename' }));
    const field = screen.getByLabelText('Name');
    await userEvent.clear(field);
    await userEvent.type(field, 'Renamed');
    await userEvent.click(screen.getByText('Rename'));

    expect(sent()).toHaveBeenCalledWith(
      'library-rename-attempt',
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
    expect(sent()).toHaveBeenCalledWith('library-open-attempt', 'a.lyrics');
  });

  it('does not open the lyrics when a long press ends', async () => {
    await longPress('First');
    await userEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));

    expect(sent()).not.toHaveBeenCalledWith(
      'library-open-attempt',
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
      'library-delete-attempt',
      expect.anything(),
    );

    await userEvent.click(screen.getByText('Delete'));

    expect(sent()).toHaveBeenCalledWith('library-delete-attempt', 'a.lyrics');
  });

  it('filters by name and first line when searching', async () => {
    const search = screen.getByLabelText('Search lyrics');

    await userEvent.type(search, 'darkness');
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByText('First')).toBeTruthy();

    await userEvent.clear(search);
    await userEvent.type(search, 'SECOND');
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByText('Second')).toBeTruthy();

    await userEvent.clear(search);
    await userEvent.type(search, 'nothing like this');
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
    expect(screen.getByText(/No lyrics match/)).toBeTruthy();

    await userEvent.click(screen.getByLabelText('Clear search'));
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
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

    await platformDelegate.invoke('library-listed', entries);

    expect(screen.getByLabelText('New lyrics')).toBeTruthy();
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
  expect(screen.queryByLabelText('New lyrics')).toBeNull();
};
