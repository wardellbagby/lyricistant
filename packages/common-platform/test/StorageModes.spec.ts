import expect from 'expect';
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
import { StorageModes } from '@lyricistant/common-platform/files/StorageModes';
import { Preferences } from '@lyricistant/common-platform/preferences/Preferences';
import { MockRendererDelegate } from '@testing/utilities/MockRendererDelegate';
import { mock, MockProxy } from 'jest-mock-extended';

const fullPreferences: PreferencesData = {
  colorScheme: ColorScheme.Dark,
  textSize: 16,
  font: Font.Roboto,
  rhymeSource: RhymeSource.Offline,
  defaultFileType: DefaultFileType.Always_Ask,
  detailPaneVisibility: DetailPaneVisibility.Always_Show,
  storageMode: StorageMode.Notebook,
};

describe('Storage modes', () => {
  let rendererDelegate: MockRendererDelegate;
  let preferences: MockProxy<Preferences>;
  let uiConfig: UiConfig;
  let storageModes: StorageModes;

  beforeEach(() => {
    jest.resetAllMocks();
    rendererDelegate = new MockRendererDelegate();
    preferences = mock();
    preferences.getPreferences.mockResolvedValue({});
    uiConfig = {
      showNotebook: true,
      showImport: true,
      showOpen: true,
      showDownload: false,
      showBrowserWarning: false,
      promptOnUrlChange: false,
    };
    storageModes = new StorageModes(
      rendererDelegate,
      preferences,
      () => uiConfig,
      mock(),
    );
    storageModes.register();
  });

  it('says whether lyrics are kept in the notebook', async () => {
    expect(await storageModes.isNotebook()).toBe(true);

    uiConfig.showNotebook = false;
    expect(await storageModes.isNotebook()).toBe(false);
  });

  it('tells listeners when the user switches between the notebook and files', async () => {
    const listener = jest.fn();
    storageModes.addStorageModeListener(listener);
    await storageModes.isNotebook();

    await rendererDelegate.invoke('save-prefs', {
      ...fullPreferences,
      storageMode: StorageMode.Files,
    });
    expect(await storageModes.isNotebook()).toBe(false);
    await rendererDelegate.invoke('save-prefs', {
      ...fullPreferences,
      storageMode: StorageMode.Notebook,
    });

    expect(listener).toHaveBeenNthCalledWith(1, false);
    expect(listener).toHaveBeenNthCalledWith(2, true);
  });

  it('does not tell listeners when the mode did not change', async () => {
    const listener = jest.fn();
    storageModes.addStorageModeListener(listener);
    await storageModes.isNotebook();

    await rendererDelegate.invoke('save-prefs', {
      ...fullPreferences,
      storageMode: StorageMode.Notebook,
    });

    expect(listener).not.toHaveBeenCalled();
  });

  it('keeps telling listeners after one of them fails', async () => {
    const failing = jest.fn().mockRejectedValue(new Error('oops'));
    const listener = jest.fn();
    storageModes.addStorageModeListener(failing);
    storageModes.addStorageModeListener(listener);
    await storageModes.isNotebook();

    await rendererDelegate.invoke('save-prefs', {
      ...fullPreferences,
      storageMode: StorageMode.Files,
    });

    expect(listener).toHaveBeenCalledWith(false);
  });
});
