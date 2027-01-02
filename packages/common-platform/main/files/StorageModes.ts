import { RendererDelegate } from '@lyricistant/common/Delegates';
import { Logger } from '@lyricistant/common/Logger';
import {
  PreferencesData,
  StorageMode,
} from '@lyricistant/common/preferences/PreferencesData';
import { Manager } from '@lyricistant/common-platform/Manager';
import {
  getPreferencesDataOrDefault,
  Preferences,
} from '@lyricistant/common-platform/preferences/Preferences';
import { UiConfigProvider } from '@lyricistant/common-platform/ui/UiConfigProviders';

/**
 * Knows where lyrics are kept right now: in files or in the notebook. Everything
 * that behaves differently between the two asks this, so the rule for which one
 * is in use lives in one place.
 */
export class StorageModes implements Manager {
  private storageMode: StorageMode | undefined = undefined;
  private listeners: ((isNotebook: boolean) => Promise<void> | void)[] = [];

  public constructor(
    private rendererDelegate: RendererDelegate,
    private preferences: Preferences,
    private provideUiConfig: UiConfigProvider,
    private logger: Logger,
  ) {}

  public register(): void {
    this.rendererDelegate.on('save-prefs', this.onPreferencesSaved);
  }

  /** @returns Whether lyrics are being kept in the notebook right now. */
  public isNotebook = async (): Promise<boolean> => {
    if (this.storageMode === undefined) {
      this.storageMode = (
        await getPreferencesDataOrDefault(this.preferences)
      ).storageMode;
    }
    // Platforms that can't store lyrics durably never use the notebook.
    return (
      this.provideUiConfig().showNotebook &&
      this.storageMode === StorageMode.Notebook
    );
  };

  /**
   * Calls the listener, and waits for it, whenever the user switches between the
   * notebook and files.
   */
  public addStorageModeListener = (
    listener: (isNotebook: boolean) => Promise<void> | void,
  ) => {
    this.listeners.push(listener);
  };

  private onPreferencesSaved = async (data: PreferencesData) => {
    if (
      !data ||
      data.storageMode === undefined ||
      !this.provideUiConfig().showNotebook
    ) {
      return;
    }
    const previous = this.storageMode;
    this.storageMode = data.storageMode;
    if (previous === undefined || previous === data.storageMode) {
      return;
    }
    const isNotebook = data.storageMode === StorageMode.Notebook;
    for (const listener of this.listeners) {
      try {
        await listener(isNotebook);
      } catch (e) {
        this.logger.error('Failed to switch storage modes', e);
      }
    }
  };
}
