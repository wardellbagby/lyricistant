import { SystemPalette } from '@lyricistant/common/theme/SystemTheme';

export enum ColorScheme {
  Light,
  Dark,
  System,
}
export enum Font {
  Roboto_Mono,
  Roboto,
}
export enum RhymeSource {
  Offline,
  Datamuse,
}
export enum DefaultFileType {
  Always_Ask,
  Lyricistant_Lyrics,
  Plain_Text,
}
export enum DetailPaneVisibility {
  Toggleable,
  Always_Show,
}
/**
 * How the user keeps their lyrics.
 *
 * - Notebook: lyrics live in a notebook inside the app, listed on a Notebook
 *   page, and save on their own.
 * - Files: the app opens on a blank editor, and lyrics are opened from and
 *   saved to files the user chooses.
 */
export enum StorageMode {
  Notebook,
  Files,
}
export type DisplayableColorScheme = ColorScheme.Light | ColorScheme.Dark;

export interface ThemeData {
  colorScheme: DisplayableColorScheme;
  textSize: number;
  font: Font;
  systemPalette?: SystemPalette;
}
export interface PreferencesData {
  colorScheme: ColorScheme;
  textSize: number;
  font: Font;
  rhymeSource: RhymeSource;
  defaultFileType: DefaultFileType;
  detailPaneVisibility: DetailPaneVisibility;
  storageMode: StorageMode;
}
