import expect from 'expect';
import { App } from '@capacitor/app';
import { RendererDelegate } from '@lyricistant/common/Delegates';
import { EditorManager } from '@lyricistant/common-platform/files/EditorManager';
import { NotebookManager } from '@lyricistant/common-platform/files/NotebookManager';
import { RestoredResultsManager } from '@mobile-app/platform/RestoredResultsManager';
import { mock, MockProxy } from 'jest-mock-extended';

jest.mock('@capacitor/app', () => ({ App: { addListener: jest.fn() } }));
jest.mock('@lyricistant/common-platform/Manager', () => ({
  showRendererDialog: jest.fn().mockResolvedValue({ selectedButton: 'OK' }),
}));

const { showRendererDialog } = jest.requireMock(
  '@lyricistant/common-platform/Manager',
);

describe('Restored results manager', () => {
  let editorManager: MockProxy<EditorManager>;
  let notebookManager: MockProxy<NotebookManager>;
  let rendererDelegate: MockProxy<RendererDelegate>;
  let onRestored: (event: unknown) => void;
  let onRendererReady: () => Promise<void> | void;
  const flush = () => new Promise((resolve) => setImmediate(resolve));

  const restored = (
    methodName: string,
    data: unknown,
    success = true,
    error?: unknown,
  ) => onRestored({ pluginId: 'Files', methodName, data, success, error });

  beforeEach(() => {
    jest.clearAllMocks();
    editorManager = mock();
    notebookManager = mock();
    rendererDelegate = mock();
    editorManager.addRendererReadyListener.mockImplementation((listener) => {
      onRendererReady = listener;
    });
    (App.addListener as jest.Mock).mockImplementation(
      async (_: string, listener: (event: unknown) => void) => {
        onRestored = listener;
      },
    );
    new RestoredResultsManager(
      rendererDelegate,
      editorManager,
      notebookManager,
      mock(),
    ).register();
  });

  it('opens a file that was picked before the activity was recreated', async () => {
    await onRendererReady();

    restored('openFile', {
      path: 'content://a',
      name: 'a.txt',
      data: [72, 105],
    });
    await flush();

    expect(editorManager.onOpenFile).toHaveBeenCalledWith({
      metadata: { path: 'content://a', name: 'a.txt' },
      data: new Uint8Array([72, 105]).buffer,
      lastModified: undefined,
    });
  });

  it('waits for the renderer before doing anything with a result', async () => {
    restored('openFile', { path: 'content://a', name: 'a.txt', data: [72] });
    await flush();
    expect(editorManager.onOpenFile).not.toHaveBeenCalled();

    await onRendererReady();

    expect(editorManager.onOpenFile).toHaveBeenCalledTimes(1);
  });

  it('imports files that were picked for the notebook', async () => {
    await onRendererReady();

    restored('openFiles', {
      files: [
        { path: 'content://a', name: 'a.lyrics', data: [1], lastModified: 5 },
      ],
      unreadable: 2,
    });
    await flush();

    expect(notebookManager.importFiles).toHaveBeenCalledWith({
      files: [
        {
          metadata: { path: 'content://a', name: 'a.lyrics' },
          data: new Uint8Array([1]).buffer,
          lastModified: 5,
        },
      ],
      unreadable: 2,
    });
  });

  it('opens a file that was saved after the activity was recreated', async () => {
    await onRendererReady();

    restored('saveFile', { path: 'content://a', name: 'a.txt', data: [72] });
    await flush();

    expect(editorManager.onOpenFile).toHaveBeenCalled();
    expect(rendererDelegate.send).toHaveBeenCalledWith(
      'file-save-ended',
      null,
      'a.txt',
    );
  });

  it('says so when a save did not happen', async () => {
    await onRendererReady();

    restored('saveFile', undefined, false, {
      message: 'The lyrics to save are no longer available',
    });
    await flush();

    expect(showRendererDialog).toHaveBeenCalledWith(
      rendererDelegate,
      expect.objectContaining({
        title: "Your lyrics weren't saved",
        message: expect.stringContaining('no longer available'),
      }),
    );
  });

  it('says so when a file could not be opened', async () => {
    await onRendererReady();

    restored('openFile', undefined, false, { message: 'denied' });
    await flush();

    expect(showRendererDialog).toHaveBeenCalledWith(
      rendererDelegate,
      expect.objectContaining({ title: "The file couldn't be opened" }),
    );
  });

  it('does nothing for a cancelled pick, or another plugin', async () => {
    await onRendererReady();

    restored('openFile', undefined);
    onRestored({ pluginId: 'Camera', methodName: 'getPhoto', success: true });
    await flush();

    expect(editorManager.onOpenFile).not.toHaveBeenCalled();
    expect(showRendererDialog).not.toHaveBeenCalled();
  });
});
