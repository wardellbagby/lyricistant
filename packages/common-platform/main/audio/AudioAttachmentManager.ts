import { RendererDelegate } from '@lyricistant/common/Delegates';
import {
  getAudioMimeType,
  SUPPORTED_AUDIO_MIME_TYPES,
} from '@lyricistant/common/files/AudioAttachment';
import { Logger } from '@lyricistant/common/Logger';
import { AudioAttachmentExtension } from '@lyricistant/common-platform/audio/AudioAttachmentExtension';
import { FileManager } from '@lyricistant/common-platform/files/FileManager';
import { Files } from '@lyricistant/common-platform/files/Files';
import {
  getEditorText,
  Manager,
  showRendererDialog,
} from '@lyricistant/common-platform/Manager';

/** Lets the user attach an audio file to their lyrics, replace it, and remove it. */
export class AudioAttachmentManager implements Manager {
  public static CONFIRM_DETACH_TAG = 'confirm-detach-audio';
  public static ATTACH_FAILED_TAG = 'attach-audio-failed';

  public constructor(
    private rendererDelegate: RendererDelegate,
    private files: Files,
    private audio: AudioAttachmentExtension,
    private fileManager: FileManager,
    private logger: Logger,
  ) {}

  public register(): void {
    this.rendererDelegate.on('audio-attach-attempt', this.onAttachAttempt);
    this.rendererDelegate.on('audio-detach-attempt', this.onDetachAttempt);
    this.rendererDelegate.addRendererListenerSetListener(
      'audio-attachment-changed',
      () =>
        this.rendererDelegate.send(
          'audio-attachment-changed',
          this.audio.get(),
          false,
        ),
    );
    this.rendererDelegate.addRendererListenerSetListener(
      'audio-attachment-supported',
      this.sendIsSupported,
    );
    this.audio.addChangeListener((audio, isUserChange) =>
      this.rendererDelegate.send(
        'audio-attachment-changed',
        audio,
        isUserChange,
      ),
    );
    this.fileManager.addOnCurrentFileSetListener(this.sendIsSupported);
  }

  /** Plain text files can't hold anything but the lyrics. */
  private isSupported = () =>
    this.fileManager.getCurrentFileExtension() !== 'txt';

  private sendIsSupported = () => {
    this.rendererDelegate.send(
      'audio-attachment-supported',
      this.isSupported(),
    );
  };

  private onAttachAttempt = async () => {
    if (!this.isSupported()) {
      this.logger.warn('Tried to attach audio to a file that cannot hold it.');
      return;
    }

    try {
      const file = await this.files.openAudioFile();
      if (!file) {
        this.logger.debug('Attaching audio cancelled.');
        return;
      }
      const mimeType = getAudioMimeType(file.name) ?? file.mimeType;
      if (!SUPPORTED_AUDIO_MIME_TYPES.includes(mimeType)) {
        await this.showAttachFailed('Only MP3 and WAV files can be attached.');
        return;
      }
      this.audio.attach({ ...file, mimeType });
    } catch (e) {
      this.logger.error('Failed to attach audio', e);
      await this.showAttachFailed("The audio file couldn't be read.");
      return;
    }
    try {
      await this.saveLibraryFile();
    } catch (e) {
      this.logger.error('Failed to save lyrics after attaching audio', e);
    }
  };

  private onDetachAttempt = async () => {
    if (!this.audio.get()) {
      return;
    }
    const isLibraryFile = this.fileManager.getCurrentLibraryId() != null;
    const { selectedButton } = await showRendererDialog(this.rendererDelegate, {
      tag: AudioAttachmentManager.CONFIRM_DETACH_TAG,
      type: 'alert',
      title: 'Remove audio?',
      message: isLibraryFile
        ? `"${this.audio.get().name}" will be removed from these lyrics. Your lyrics will stay as they are.`
        : `"${this.audio.get().name}" will be removed from these lyrics the next time you save them. Your lyrics will stay as they are.`,
      buttons: ['Cancel', 'Remove'],
    });
    if (selectedButton !== 'Remove') {
      return;
    }
    this.audio.detach();
    try {
      await this.saveLibraryFile();
    } catch (e) {
      this.logger.error('Failed to save lyrics after removing audio', e);
    }
  };

  /**
   * Lyrics in the notebook save on their own, but only when their text
   * changes, so they're saved now to keep the change to their audio.
   */
  private saveLibraryFile = async () => {
    if (this.fileManager.getCurrentLibraryId() == null) {
      return;
    }
    await this.fileManager.saveLibraryFile(
      await getEditorText(this.rendererDelegate),
      { force: true },
    );
  };

  private showAttachFailed = async (message: string) => {
    await showRendererDialog(this.rendererDelegate, {
      tag: AudioAttachmentManager.ATTACH_FAILED_TAG,
      type: 'alert',
      title: "Couldn't attach audio",
      message,
      buttons: ['OK'],
    });
  };
}
