import expect from 'expect';
import { AudioAttachmentExtension } from '@lyricistant/common-platform/audio/AudioAttachmentExtension';
import { AudioAttachmentManager } from '@lyricistant/common-platform/audio/AudioAttachmentManager';
import { FileManager } from '@lyricistant/common-platform/files/FileManager';
import { Files } from '@lyricistant/common-platform/files/Files';
import { MockRendererDelegate } from '@testing/utilities/MockRendererDelegate';
import { mock, MockProxy } from 'jest-mock-extended';

describe('Audio attachment manager', () => {
  const song = {
    name: 'Demo.MP3',
    mimeType: '',
    data: new Uint8Array([1, 2, 3]).buffer,
  };
  let rendererDelegate: MockRendererDelegate;
  let files: MockProxy<Files>;
  let fileManager: MockProxy<FileManager>;
  let audio: AudioAttachmentExtension;
  let manager: AudioAttachmentManager;
  let onCurrentFileSet: () => void;

  beforeEach(() => {
    jest.resetAllMocks();
    rendererDelegate = new MockRendererDelegate();
    files = mock();
    files.openAudioFile.mockResolvedValue(song);
    fileManager = mock();
    fileManager.getCurrentFileExtension.mockReturnValue('lyrics');
    fileManager.getCurrentLibraryId.mockReturnValue(null);
    fileManager.addOnCurrentFileSetListener.mockImplementation((listener) => {
      onCurrentFileSet = listener;
    });
    audio = new AudioAttachmentExtension(mock());
    manager = new AudioAttachmentManager(
      rendererDelegate,
      files,
      audio,
      fileManager,
      mock(),
    );
    manager.register();
  });

  afterEach(() => {
    rendererDelegate.clear();
  });

  it('attaches the audio the user picks, as a user change', async () => {
    await rendererDelegate.invoke('audio-attach-attempt');

    expect(audio.get()).toEqual({
      ...song,
      mimeType: 'audio/mpeg',
      id: expect.any(String),
    });
    expect(rendererDelegate.send).toHaveBeenCalledWith(
      'audio-attachment-changed',
      audio.get(),
      true,
    );
    expect(fileManager.saveLibraryFile).not.toHaveBeenCalled();
  });

  it('does nothing when the user cancels picking audio', async () => {
    files.openAudioFile.mockResolvedValue(undefined);

    await rendererDelegate.invoke('audio-attach-attempt');

    expect(audio.get()).toBeNull();
    expect(rendererDelegate.send).not.toHaveBeenCalledWith(
      'show-dialog',
      expect.anything(),
    );
  });

  it('refuses audio that is not an MP3 or WAV', async () => {
    rendererDelegate.invokeOnSet(
      'dialog-interaction',
      AudioAttachmentManager.ATTACH_FAILED_TAG,
      { selectedButton: 'OK' },
    );
    files.openAudioFile.mockResolvedValue({
      ...song,
      name: 'Demo.flac',
      mimeType: 'audio/flac',
    });

    await rendererDelegate.invoke('audio-attach-attempt');

    expect(audio.get()).toBeNull();
    expect(rendererDelegate.send).toHaveBeenCalledWith(
      'show-dialog',
      expect.objectContaining({
        tag: AudioAttachmentManager.ATTACH_FAILED_TAG,
      }),
    );
  });

  it('tells the user when the audio cannot be read', async () => {
    rendererDelegate.invokeOnSet(
      'dialog-interaction',
      AudioAttachmentManager.ATTACH_FAILED_TAG,
      { selectedButton: 'OK' },
    );
    files.openAudioFile.mockRejectedValue(new Error('Nope'));

    await rendererDelegate.invoke('audio-attach-attempt');

    expect(audio.get()).toBeNull();
    expect(rendererDelegate.send).toHaveBeenCalledWith(
      'show-dialog',
      expect.objectContaining({
        tag: AudioAttachmentManager.ATTACH_FAILED_TAG,
      }),
    );
  });

  it('does not attach audio to plain text files', async () => {
    fileManager.getCurrentFileExtension.mockReturnValue('txt');

    await rendererDelegate.invoke('audio-attach-attempt');

    expect(files.openAudioFile).not.toHaveBeenCalled();
    expect(audio.get()).toBeNull();
  });

  it('says whether audio can be attached whenever the open file changes', () => {
    fileManager.getCurrentFileExtension.mockReturnValue('txt');
    onCurrentFileSet();
    expect(rendererDelegate.send).toHaveBeenLastCalledWith(
      'audio-attachment-supported',
      false,
    );

    fileManager.getCurrentFileExtension.mockReturnValue(null);
    onCurrentFileSet();
    expect(rendererDelegate.send).toHaveBeenLastCalledWith(
      'audio-attachment-supported',
      true,
    );
  });

  it('sends the attached audio when the renderer starts listening', async () => {
    audio.attach(song);
    rendererDelegate.send.mockClear();

    await rendererDelegate.invokeRendererListenerSetListener(
      'audio-attachment-changed',
    );

    expect(rendererDelegate.send).toHaveBeenCalledWith(
      'audio-attachment-changed',
      audio.get(),
      false,
    );
  });

  it('saves notebook lyrics right away when audio is attached', async () => {
    fileManager.getCurrentLibraryId.mockReturnValue('Song.lyrics');
    rendererDelegate.invokeOnSet('editor-text', 'Lyrics');

    await rendererDelegate.invoke('audio-attach-attempt');

    expect(fileManager.saveLibraryFile).toHaveBeenCalledWith('Lyrics', {
      force: true,
    });
  });

  it('removes the audio once the user confirms', async () => {
    audio.attach(song);
    rendererDelegate.invokeOnSet(
      'dialog-interaction',
      AudioAttachmentManager.CONFIRM_DETACH_TAG,
      { selectedButton: 'Remove' },
    );

    await rendererDelegate.invoke('audio-detach-attempt');

    expect(audio.get()).toBeNull();
    expect(rendererDelegate.send).toHaveBeenLastCalledWith(
      'audio-attachment-changed',
      null,
      true,
    );
  });

  it('keeps the audio when the user cancels removing it', async () => {
    audio.attach(song);
    rendererDelegate.invokeOnSet(
      'dialog-interaction',
      AudioAttachmentManager.CONFIRM_DETACH_TAG,
      { selectedButton: 'Cancel' },
    );

    await rendererDelegate.invoke('audio-detach-attempt');

    expect(audio.get()).not.toBeNull();
  });

  it('saves notebook lyrics right away when audio is removed', async () => {
    audio.attach(song);
    fileManager.getCurrentLibraryId.mockReturnValue('Song.lyrics');
    rendererDelegate.invokeOnSet('editor-text', 'Lyrics');
    rendererDelegate.invokeOnSet(
      'dialog-interaction',
      AudioAttachmentManager.CONFIRM_DETACH_TAG,
      { selectedButton: 'Remove' },
    );

    await rendererDelegate.invoke('audio-detach-attempt');

    expect(fileManager.saveLibraryFile).toHaveBeenCalledWith('Lyrics', {
      force: true,
    });
  });
});
