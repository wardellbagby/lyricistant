export interface UiConfig {
  showDownload: boolean;
  showOpen: boolean;
  /**
   * Whether the platform can keep lyrics in the notebook. Only platforms that
   * can store them durably should, since the notebook doesn't ask the user to
   * save them anywhere else.
   */
  showNotebook: boolean;
  showBrowserWarning: boolean;
  promptOnUrlChange: boolean;
}
