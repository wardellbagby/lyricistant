import {
  ColorScheme,
  DefaultFileType,
  DetailPaneVisibility,
  Font,
  PreferencesData,
  RhymeSource,
  StorageMode,
} from '@lyricistant/common/preferences/PreferencesData';

export interface Preferences {
  getPreferences: () => Promise<Partial<PreferencesData> | void>;
  setPreferences: (data: PreferencesData) => Promise<void>;
  getDefaultPreferences?: () => Promise<Partial<PreferencesData>>;
}

export const getPreferencesDataOrDefault = async (
  preferences: Preferences,
): Promise<PreferencesData> => {
  const savedPreferencesData =
    (await preferences.getPreferences()) as Partial<PreferencesData>;
  return {
    textSize: 16,
    colorScheme: ColorScheme.System,
    rhymeSource: RhymeSource.Datamuse,
    font: Font.Roboto,
    defaultFileType: DefaultFileType.Always_Ask,
    detailPaneVisibility: DetailPaneVisibility.Always_Show,
    storageMode: StorageMode.Notebook,
    ...(await preferences.getDefaultPreferences?.()),
    ...savedPreferencesData,
  };
};
