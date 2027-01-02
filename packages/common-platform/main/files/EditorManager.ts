import { RendererDelegate } from '@lyricistant/common/Delegates';
import { PlatformFile } from '@lyricistant/common/files/PlatformFile';
import { Logger } from '@lyricistant/common/Logger';
import { StorageMode } from '@lyricistant/common/preferences/PreferencesData';
import { Buffers } from '@lyricistant/common-platform/files/Buffers';
import { FileDataExtensions } from '@lyricistant/common-platform/files/extensions/FileDataExtension';
import { SerializedExtensions } from '@lyricistant/common-platform/files/Files';
import { StorageModes } from '@lyricistant/common-platform/files/StorageModes';
import { getEditorText, Manager } from '@lyricistant/common-platform/Manager';

/** Lyrics that have been read from somewhere, ready to be shown in the editor. */
export interface OpenedLyrics {
  lyrics: string;
  extensions?: SerializedExtensions;
  /** What to call them, e.g., the file's name. */
  title: string;
}

/** What came of saving the editor's lyrics. */
export type SaveResult =
  | { status: 'saved'; title: string }
  /** Nothing was saved, e.g., the user closed the platform's picker. */
  | { status: 'not-saved' }
  /** The user backed out before anything was saved, so there's nothing to say. */
  | { status: 'cancelled' };

/**
 * Where the editor's lyrics are kept in one storage mode. Each mode's manager
 * registers one with {@link EditorManager.registerSource}, and the editor sends
 * the renderer's requests to whichever mode is in use.
 */
export interface EditorSource {
  /** Replaces the editor's lyrics with new, empty ones. */
  startNew: () => Promise<void>;
  /**
   * Opens lyrics into the editor.
   *
   * @param file What to open, when the platform already has it (e.g., a file
   *   that was dropped onto the app). If not given, the user picks something.
   */
  open: (file?: PlatformFile) => Promise<void>;
  /** Saves the editor's lyrics. */
  save: (lyrics: string) => Promise<SaveResult>;
  /**
   * Saves lyrics restored from their history, keeping the date of the version
   * they came from, if this mode saves on its own. Otherwise they're left for
   * the user to save.
   */
  restore: (lyrics: string, lastModified: number) => Promise<void>;
  /**
   * Saves the editor's lyrics right now if this mode saves on its own, rather
   * than whenever it next would, before something loses the last keystrokes.
   */
  flush: () => Promise<void>;
  /** Forgets the lyrics it had in the editor, since the editor was cleared. */
  reset: () => void;
}

/**
 * Owns the renderer's editor, whichever storage mode is in use: shows lyrics
 * in it (or clears it), reads what's in it, keeps the lyrics' extensions (e.g.,
 * their history) in step with what's shown, and tells the renderer how saving
 * went. The renderer's new, open and save requests go to the {@link EditorSource}
 * of the storage mode in use.
 */
export class EditorManager implements Manager {
  /** A file that was opened before the renderer was ready, opened once it is. */
  public initialFile: PlatformFile | null = null;

  private sources = new Map<StorageMode, EditorSource>();
  private isShowingLyrics = false;
  private titleListeners: Array<(title: string | null) => void> = [];
  private initialFileLoadedListener: () => void = undefined;
  private rendererReadyListeners: (() => Promise<void> | void)[] = [];
  private isRendererReady = false;

  public constructor(
    private rendererDelegate: RendererDelegate,
    private storageModes: StorageModes,
    private buffers: Buffers,
    private fileDataExtensions: FileDataExtensions,
    private logger: Logger,
  ) {}

  public register(): void {
    this.rendererDelegate.on('ready-for-events', this.onRendererReady);
    this.rendererDelegate.on('new-file-attempt', this.onNewFile);
    this.rendererDelegate.on('open-file-attempt', this.onOpenFile);
    this.rendererDelegate.on('save-file-attempt', this.save);
  }

  /** Sets where the editor's lyrics are kept in the given storage mode. */
  public registerSource = (mode: StorageMode, source: EditorSource) => {
    this.sources.set(mode, source);
  };

  /** Calls the listener with the title of what's being edited whenever it changes. */
  public addOnTitleChangedListener = (
    listener: (title: string | null) => void,
  ) => {
    this.titleListeners.push(listener);
  };

  /**
   * Calls the listener once the renderer is ready and any file the app was
   * launched with has been opened.
   */
  public addRendererReadyListener = (listener: () => Promise<void> | void) => {
    this.rendererReadyListeners.push(listener);
  };

  public setInitialFileLoadedListener = (listener: () => void) => {
    this.initialFileLoadedListener = listener;
  };

  /** @returns Whether the editor has lyrics in it (and isn't blank). */
  public hasLyrics = (): boolean => this.isShowingLyrics;

  /** Replaces the editor's lyrics with new ones, however the storage mode does. */
  public onNewFile = async () => {
    await (await this.getSource()).startNew();
  };

  /**
   * Opens lyrics into the editor, however the storage mode does.
   *
   * @param file What to open, when the platform already has it. If not given,
   *   the user picks something.
   */
  public onOpenFile = async (file?: PlatformFile) => {
    if (!this.isRendererReady && file) {
      this.logger.verbose(
        'Received a file before renderer ready; delaying open',
        file.metadata,
      );
      this.initialFile = file;
      return;
    }
    await (await this.getSource()).open(file);
  };

  /** Saves what's in the editor, however the storage mode does. */
  public onSaveFile = () => {
    const onEditorText = async (text: string) => {
      this.rendererDelegate.removeListener('editor-text', onEditorText);
      await this.save(text);
    };

    this.rendererDelegate.on('editor-text', onEditorText);
    this.rendererDelegate.send('request-editor-text');
  };

  /** @returns What's in the editor. */
  public getText = (): Promise<string> => getEditorText(this.rendererDelegate);

  /** @returns Whether the renderer says the editor has unsaved changes. */
  public isFileModified = (): Promise<boolean> =>
    new Promise((resolve) => {
      const onModified = (modified: boolean) => {
        this.rendererDelegate.removeListener('is-file-modified', onModified);
        resolve(modified);
      };
      this.rendererDelegate.on('is-file-modified', onModified);
      this.rendererDelegate.send('check-file-modified');
    });

  /** Shows lyrics in the editor, replacing whatever was there. */
  public show = async (opened: OpenedLyrics) => {
    this.isShowingLyrics = true;
    await this.deserializeExtensions(opened.extensions);
    this.rendererDelegate.send('file-opened', undefined, opened.lyrics, true);
    this.setTitle(opened.title);
  };

  /** Tells the renderer that lyrics couldn't be opened. */
  public showOpenError = (error: Error) => {
    this.rendererDelegate.send('file-opened', error, undefined, true);
  };

  /**
   * Replaces whatever's in the editor with nothing, and has every source forget
   * the lyrics it had there.
   */
  public clear = () => {
    this.sources.forEach((source) => source.reset());
    this.isShowingLyrics = false;
    this.rendererDelegate.send('new-file-created');
    this.fileDataExtensions.forEach((extension) => extension.reset());
    this.setTitle(null);
  };

  /** Changes the title of what's being edited, e.g., after it was renamed. */
  public setTitle = (title: string | null) => {
    this.titleListeners.forEach((listener) => listener(title));
  };

  /**
   * Saves lyrics restored from their history, however the storage mode does.
   * The renderer is told about them separately.
   */
  public restore = async (lyrics: string, lastModified: number) => {
    await (await this.getSource()).restore(lyrics, lastModified);
  };

  /**
   * Saves the editor's lyrics right now, if the storage mode saves on its own.
   * For before something that would lose the last few keystrokes, like quitting.
   */
  public flush = async () => {
    await (await this.getSource()).flush();
  };

  /**
   * Tells the renderer how saving the editor's lyrics went.
   *
   * @param lyrics What was saved, so that anything typed since isn't taken as
   *   saved.
   */
  public reportSave = (result: SaveResult, lyrics: string) => {
    if (result.status === 'saved') {
      this.setTitle(result.title);
      this.rendererDelegate.send('file-save-ended', null, result.title, lyrics);
    } else if (result.status === 'not-saved') {
      this.rendererDelegate.send('file-save-ended', null, null, lyrics);
    }
  };

  /** @returns The lyrics' extensions (e.g., their history), to save alongside them. */
  public serializeExtensions = async (
    lyrics: string,
    { isAutosave = false }: { isAutosave?: boolean } = {},
  ): Promise<SerializedExtensions> => {
    this.fileDataExtensions.forEach((extension) =>
      extension.onBeforeSerialization?.(lyrics, { isAutosave }),
    );
    const extensions: SerializedExtensions = {};
    for (const extension of this.fileDataExtensions) {
      extensions[extension.key] = this.buffers.stringToBuffer(
        JSON.stringify(await extension.serialize()),
      );
    }
    return extensions;
  };

  private deserializeExtensions = async (extensions?: SerializedExtensions) => {
    for (const extension of this.fileDataExtensions) {
      try {
        const data = this.buffers.bufferToString(extensions?.[extension.key]);
        if (data?.length > 0) {
          await extension.deserialize(JSON.parse(data));
        } else {
          extension.reset();
        }
      } catch (e) {
        this.logger.warn(`Dropping unreadable ${extension.key} data`, e);
        extension.reset();
      }
    }
  };

  private getSource = async (): Promise<EditorSource> =>
    this.sources.get(
      (await this.storageModes.isNotebook())
        ? StorageMode.Notebook
        : StorageMode.Files,
    );

  private save = async (lyrics: string) => {
    try {
      this.reportSave(await (await this.getSource()).save(lyrics), lyrics);
    } catch (e) {
      this.logger.error('Error saving lyrics', e);
    }
  };

  private onRendererReady = async () => {
    this.isRendererReady = true;
    this.clear();

    if (this.initialFile) {
      this.logger.verbose(
        'Renderer ready; opening delayed file',
        this.initialFile.metadata,
      );
      await this.onOpenFile(this.initialFile);
      this.initialFile = null;
    }

    for (const listener of this.rendererReadyListeners) {
      await listener();
    }

    this.initialFileLoadedListener?.();
  };
}
