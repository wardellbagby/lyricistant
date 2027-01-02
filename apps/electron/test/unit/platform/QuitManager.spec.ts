import expect from 'expect';
import { QuitManager } from '@electron-app/platform/QuitManager';
import { AppData } from '@lyricistant/common-platform/appdata/AppData';
import { NotebookManager } from '@lyricistant/common-platform/files/NotebookManager';
import { MockRendererDelegate } from '@testing/utilities/MockRendererDelegate';
import { BrowserWindow } from 'electron';
import { mock, MockProxy } from 'jest-mock-extended';

// Quitting is skipped entirely when under test, which is what's being tested.
jest.mock('@lyricistant/common/BuildModes', () => ({ isUnderTest: false }));

// QuitManager takes its timers from Node, which Jest's fake timers don't cover.
jest.mock('timers', () => ({
  setTimeout: (...args: Parameters<typeof setTimeout>) =>
    globalThis.setTimeout(...args),
}));

/** Lets promise callbacks that are already waiting run. */
const flushPromises = async () => {
  for (let i = 0; i < 10; i++) {
    await Promise.resolve();
  }
};

describe('Quit manager', () => {
  let rendererDelegate: MockRendererDelegate;
  let appData: MockProxy<AppData>;
  let notebookManager: MockProxy<NotebookManager>;
  let window: MockProxy<BrowserWindow>;
  let manager: QuitManager;
  let order: string[];

  beforeEach(() => {
    jest.useFakeTimers();
    order = [];
    rendererDelegate = new MockRendererDelegate();
    appData = mock();
    notebookManager = mock();
    notebookManager.flushNotebookFile.mockImplementation(async () => {
      order.push('flushed');
    });
    window = mock();
    window.destroy.mockImplementation(() => {
      order.push('destroyed');
    });
    rendererDelegate.send.mockImplementation((channel: string) => {
      if (channel === 'check-file-modified') {
        order.push('asked');
      }
    });
    manager = new QuitManager(
      rendererDelegate,
      appData,
      notebookManager,
      mock(),
      window,
    );
  });

  afterEach(() => {
    jest.useRealTimers();
    rendererDelegate.clear();
  });

  it('saves the notebook lyrics being edited before closing', async () => {
    manager.attemptQuit();
    await flushPromises();
    await rendererDelegate.invoke('is-file-modified', false);

    expect(order).toEqual(['flushed', 'asked', 'destroyed']);
  });

  it('still asks about unsaved changes after saving', async () => {
    manager.attemptQuit();
    await flushPromises();
    // The prompt waits for an answer that never comes, so don't wait for it.
    void rendererDelegate.invoke('is-file-modified', true);
    await flushPromises();

    expect(rendererDelegate.send).toHaveBeenCalledWith(
      'show-dialog',
      expect.objectContaining({ tag: 'prompt-quit' }),
    );
    expect(window.destroy).not.toHaveBeenCalled();
  });

  it('closes anyway if saving fails', async () => {
    notebookManager.flushNotebookFile.mockRejectedValue(new Error('disk full'));

    manager.attemptQuit();
    await flushPromises();
    await rendererDelegate.invoke('is-file-modified', false);

    expect(window.destroy).toHaveBeenCalled();
  });

  it('closes anyway if the renderer never answers', async () => {
    notebookManager.flushNotebookFile.mockReturnValue(
      new Promise(() => undefined),
    );

    manager.attemptQuit();
    jest.advanceTimersByTime(2500);

    expect(window.destroy).toHaveBeenCalled();
  });
});
