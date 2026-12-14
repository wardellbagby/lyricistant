import { expect } from '@jest/globals';
import {
  ColorScheme,
  DefaultFileType,
  DetailPaneVisibility,
  Font,
  PreferencesData,
  RhymeSource,
  StorageMode,
} from '@lyricistant/common/preferences/PreferencesData';
import { UiConfig } from '@lyricistant/common/ui/UiConfig';
import { Preferences } from '@lyricistant/renderer/preferences/Preferences';
import { configure, screen } from '@testing-library/dom';
import { act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { MockLogger } from './MockLogger';
import { MockPlatformDelegate } from './MockPlatformDelegate';
import { render } from './Wrappers';

const preferences: PreferencesData = {
  colorScheme: ColorScheme.Dark,
  textSize: 16,
  font: Font.Roboto,
  rhymeSource: RhymeSource.Offline,
  defaultFileType: DefaultFileType.Always_Ask,
  detailPaneVisibility: DetailPaneVisibility.Always_Show,
  storageMode: StorageMode.Notebook,
};

const uiConfig = (showNotebook: boolean): UiConfig => ({
  showNotebook,
  showOpen: true,
  showImport: true,
  showDownload: false,
  showBrowserWarning: false,
  promptOnUrlChange: false,
});

describe('Preferences', () => {
  let platformDelegate: MockPlatformDelegate;
  // MockPlatformDelegate.send is loosely typed, so assert through a plain mock.
  const sent = () => platformDelegate.send as unknown as jest.Mock;
  const deleteAll = () =>
    screen.queryByRole('button', { name: 'Delete all lyrics in the notebook' });

  const show = async (showNotebook: boolean) => {
    await act(() =>
      render(
        <Preferences open onClose={jest.fn()} onAboutClicked={jest.fn()} />,
      ),
    );
    await platformDelegate.invoke('ui-config', uiConfig(showNotebook));
    await platformDelegate.invoke('prefs-updated', preferences);
  };

  beforeEach(() => {
    configure({ asyncUtilTimeout: process.env.CI ? 3_000 : 1_000 });
    platformDelegate = new MockPlatformDelegate();
    window.platformDelegate = platformDelegate;
    window.logger = new MockLogger();
  });

  afterEach(() => {
    platformDelegate.clear();
  });

  it('asks the platform to delete every lyric in the notebook', async () => {
    await show(true);

    await userEvent.click(deleteAll());

    expect(sent()).toHaveBeenCalledWith('library-delete-all-attempt');
  });

  it('does not offer to delete lyrics without a notebook', async () => {
    await show(false);

    expect(screen.getByText('Preferences')).toBeTruthy();
    expect(deleteAll()).toBeNull();
  });
});
