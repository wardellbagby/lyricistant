import {
  TitleFormatter,
  UiConfigProvider,
} from '@lyricistant/common-platform/ui/UiConfigProviders';

export const provideUiConfig: UiConfigProvider = () => ({
  showDownload: true,
  showOpen: !!Blob && !!File,
  // Browsers can clear a site's storage whenever they like, so lyrics in the
  // notebook wouldn't be safe. Web keeps using files.
  showNotebook: false,
  showImport: false,
  showBrowserWarning: true,
  promptOnUrlChange: true,
});

export const formatTitle: TitleFormatter = (filename: string) => {
  if (filename && filename.trim().length > 0) {
    return `Lyricistant - ${filename}`;
  }
  return 'Lyricistant';
};
