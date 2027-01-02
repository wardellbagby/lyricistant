import expect from 'expect';
import { AppData } from '@lyricistant/common-platform/appdata/AppData';
import { EditorManager } from '@lyricistant/common-platform/files/EditorManager';
import { StorageModes } from '@lyricistant/common-platform/files/StorageModes';
import { UnsavedDataManager } from '@lyricistant/common-platform/files/UnsavedDataManager';
import { FileHistory } from '@lyricistant/common-platform/history/FileHistory';
import { Times } from '@lyricistant/common-platform/time/Times';
import { MockRendererDelegate } from '@testing/utilities/MockRendererDelegate';
import { mock, MockProxy } from 'jest-mock-extended';

describe('Unsaved Data Manager', () => {
  let manager: UnsavedDataManager;
  let editorManager: MockProxy<EditorManager>;
  let storageModes: MockProxy<StorageModes>;
  let appData: MockProxy<AppData>;
  let fileHistory: MockProxy<FileHistory>;
  let times: MockProxy<Times>;
  let rendererDelegate: MockRendererDelegate;

  let fileChangedListener: (...args: unknown[]) => void;
  let initialFileLoadedListener: (...args: unknown[]) => void;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.resetAllMocks();

    rendererDelegate = new MockRendererDelegate();
    appData = mock<AppData>();
    appData.get.mockResolvedValue('{}');

    fileHistory = mock<FileHistory>();
    fileHistory.getParsedHistory.mockReturnValue('Unsaved data');
    fileHistory.isNonEmptyHistory.mockResolvedValue(true);

    times = mock<Times>();

    editorManager = mock<EditorManager>();
    storageModes = mock<StorageModes>();
    storageModes.isNotebook.mockResolvedValue(false);
    editorManager.addOnTitleChangedListener.mockImplementation((listener) => {
      fileChangedListener = listener;
    });
    editorManager.setInitialFileLoadedListener.mockImplementation(
      (listener) => {
        initialFileLoadedListener = listener;
      },
    );

    manager = new UnsavedDataManager(
      rendererDelegate,
      editorManager,
      storageModes,
      appData,
      fileHistory,
      times,
      mock(),
    );
  });

  afterEach(() => {
    rendererDelegate.clear();
  });

  it('sets the initial file loaded listener on the EditorManager', async () => {
    manager.register();

    expect(initialFileLoadedListener).not.toBeNull();
  });

  it('prompts if unsaved data is found', async () => {
    appData.exists.mockResolvedValue(true);
    fileHistory.isNonEmptyHistory.mockResolvedValue(true);

    rendererDelegate.invokeOnSet(
      'dialog-interaction',
      UnsavedDataManager.RECOVER_UNSAVED_LYRICS_TAG,
      { selectedButton: 'No' },
    );
    manager.register();
    await initialFileLoadedListener();

    expect(rendererDelegate.send).toHaveBeenCalledWith(
      'show-dialog',
      expect.objectContaining({
        tag: UnsavedDataManager.RECOVER_UNSAVED_LYRICS_TAG,
        title: 'Recover unsaved lyrics',
      }),
    );
  });

  it('does not prompt if unsaved data is not found', async () => {
    appData.exists.mockResolvedValue(false);
    fileHistory.isNonEmptyHistory.mockResolvedValue(false);

    manager.register();
    await initialFileLoadedListener();

    expect(rendererDelegate.send).not.toHaveBeenCalled();
  });

  it('does not prompt if unsaved data is found but is not valid', async () => {
    appData.exists.mockResolvedValue(true);
    fileHistory.isNonEmptyHistory.mockResolvedValue(false);

    manager.register();
    await initialFileLoadedListener();

    expect(rendererDelegate.send).not.toHaveBeenCalled();
  });

  it('loads the unsaved data if user selects to', async () => {
    appData.exists.mockResolvedValue(true);

    manager.register();
    rendererDelegate.invokeOnSet(
      'dialog-interaction',
      UnsavedDataManager.RECOVER_UNSAVED_LYRICS_TAG,
      { selectedButton: 'Yes' },
    );
    await initialFileLoadedListener();

    expect(rendererDelegate.send).toHaveBeenCalledWith(
      'file-opened',
      undefined,
      'Unsaved data',
      false,
    );
  });

  it('does not load the unsaved data if user selects to', async () => {
    appData.exists.mockResolvedValue(true);

    manager.register();
    rendererDelegate.invokeOnSet(
      'dialog-interaction',
      UnsavedDataManager.RECOVER_UNSAVED_LYRICS_TAG,
      { selectedButton: 'No' },
    );
    await initialFileLoadedListener();

    expect(rendererDelegate.send).not.toHaveBeenCalledWith(
      'file-opened',
      undefined,
      'Unsaved data',
      false,
    );
  });

  it('deletes the unsaved data on file change', async () => {
    appData.exists.mockResolvedValue(false);

    manager.register();
    await initialFileLoadedListener();
    fileChangedListener();

    expect(appData.delete).toHaveBeenCalled();
  });

  it('deletes the unsaved data on file change after user did not load unsaved data', async () => {
    appData.exists.mockResolvedValue(true);

    manager.register();
    rendererDelegate.invokeOnSet(
      'dialog-interaction',
      UnsavedDataManager.RECOVER_UNSAVED_LYRICS_TAG,
      { selectedButton: 'No' },
    );
    await initialFileLoadedListener();

    fileChangedListener();

    expect(appData.delete).toHaveBeenCalled();
  });

  describe('notebook lyrics', () => {
    it('keeps no copy of lyrics that save themselves', async () => {
      storageModes.isNotebook.mockResolvedValue(true);
      times.elapsed.mockReturnValue(100_000);
      manager.register();

      await rendererDelegate.invoke('editor-idle', 'Some lyrics');

      expect(fileHistory.addAutosave).not.toHaveBeenCalled();
      expect(appData.set).not.toHaveBeenCalled();
    });

    it('still keeps a copy of lyrics from anywhere else', async () => {
      storageModes.isNotebook.mockResolvedValue(false);
      times.elapsed.mockReturnValue(100_000);
      manager.register();

      await rendererDelegate.invoke('editor-idle', 'Some lyrics');

      expect(fileHistory.addAutosave).toHaveBeenCalledWith('Some lyrics');
      expect(appData.set).toHaveBeenCalled();
    });
  });
});
