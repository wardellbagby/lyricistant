import { expect, jest } from '@jest/globals';
import { ReadOnlyModeContext } from '@lyricistant/renderer/app/useReadOnlyMode';
import { Menu as RealMenu, MenuProps } from '@lyricistant/renderer/menu/Menu';
import { configure } from '@testing-library/dom';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { MockLogger } from './MockLogger';
import { MockPlatformDelegate } from './MockPlatformDelegate';
import { render } from './Wrappers';

describe('Menu component', () => {
  let platformDelegate: MockPlatformDelegate;

  beforeEach(async () => {
    configure({
      getElementError: (message) => {
        const error = new Error(message);
        error.name = 'TestingNotebookElementError';
        return error;
      },
    });
    platformDelegate = new MockPlatformDelegate();

    window.platformDelegate = platformDelegate;
    window.logger = new MockLogger();
  });

  afterEach(() => {
    platformDelegate.clear();
    jest.resetAllMocks();
  });

  it('tells the platform when user attempts to make a new file', async () => {
    const onNewClicked = jest.fn();
    render(<Menu onNewClicked={onNewClicked} />);

    await openMenu();
    const element = screen.getByRole('menuitem', { name: 'New file' });
    await userEvent.click(element);

    expect(onNewClicked).toHaveBeenCalled();
  });

  it('tells the platform when user attempts to open a file', async () => {
    const onOpenClicked = jest.fn();
    render(<Menu onOpenClicked={onOpenClicked} />);

    await platformDelegate.invoke('ui-config', {
      showOpen: true,
      showNotebook: true,
      showImport: true,
      showDownload: false,
      showBrowserWarning: false,
      promptOnUrlChange: true,
    });

    await openMenu();
    const element = screen.getByRole('menuitem', { name: 'Open file' });
    await userEvent.click(element);

    await expect(onOpenClicked).toHaveBeenCalled();
  });

  it('tells the platform when user attempts to save a file', async () => {
    const onSaveClicked = jest.fn();
    render(<Menu onSaveClicked={onSaveClicked} />);

    await openMenu();
    const element = screen.getByRole('menuitem', { name: 'Save file' });
    await userEvent.click(element);

    await expect(onSaveClicked).toHaveBeenCalled();
  });

  it('goes to preferences when clicked', async () => {
    const onPreferencesClicked = jest.fn();

    render(<Menu onPreferencesClicked={onPreferencesClicked} />);
    await openMenu();
    const element = screen.getByRole('menuitem', { name: 'Open preferences' });
    await userEvent.click(element);

    await expect(onPreferencesClicked).toHaveBeenCalled();
  });

  it('goes to download app when clicked', async () => {
    const onDownloadClicked = jest.fn();

    render(<Menu onDownloadClicked={onDownloadClicked} />);

    await platformDelegate.invoke('ui-config', {
      showOpen: false,
      showNotebook: true,
      showImport: false,
      showDownload: true,
      showBrowserWarning: false,
      promptOnUrlChange: true,
    });

    await openMenu();
    const element = screen.getByRole('menuitem', {
      name: 'Download Lyricistant',
    });
    await userEvent.click(element);

    expect(onDownloadClicked).toHaveBeenCalled();
  });

  it('shows file history for files outside the notebook', async () => {
    render(<Menu />);
    await platformDelegate.invoke('ui-config', {
      showOpen: true,
      showNotebook: true,
      showImport: true,
      showDownload: false,
      showBrowserWarning: false,
      promptOnUrlChange: true,
    });

    await openMenu();
    expect(
      screen.getByRole('menuitem', { name: 'View file history' }),
    ).toBeTruthy();
  });

  it('goes back to the notebook with a back button', async () => {
    const onNotebookClicked = jest.fn();

    render(<Menu onNotebookClicked={onNotebookClicked} />);
    await userEvent.click(
      screen.getByRole('button', { name: 'Back to notebook' }),
    );

    expect(onNotebookClicked).toHaveBeenCalled();
  });

  it('hides the back button in readonly mode', () => {
    render(
      <ReadOnlyModeContext.Provider value={true}>
        <Menu onNotebookClicked={jest.fn()} isNotebookFile />
      </ReadOnlyModeContext.Provider>,
    );

    expect(
      screen.queryByRole('button', { name: 'Back to notebook' }),
    ).toBeNull();
  });

  it('hides new, open, and save for lyrics in the notebook', async () => {
    render(<Menu onNotebookClicked={jest.fn()} isNotebookFile />);
    await platformDelegate.invoke('ui-config', {
      showOpen: true,
      showNotebook: true,
      showImport: true,
      showDownload: false,
      showBrowserWarning: false,
      promptOnUrlChange: true,
    });

    expect(
      screen.getByRole('button', { name: 'Back to notebook' }),
    ).toBeTruthy();
    await openMenu();
    expect(screen.queryByRole('menuitem', { name: 'New file' })).toBeNull();
    expect(screen.queryByRole('menuitem', { name: 'Open file' })).toBeNull();
    expect(screen.queryByRole('menuitem', { name: 'Save file' })).toBeNull();
  });

  it('keeps file history for lyrics in the notebook in the overflow menu', async () => {
    const onFileHistoryClicked = jest.fn();
    window.matchMedia = ((query: string) => ({
      matches: true,
      media: query,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    })) as unknown as typeof window.matchMedia;

    render(<Menu isNotebookFile onFileHistoryClicked={onFileHistoryClicked} />);
    await platformDelegate.invoke('ui-config', {
      showOpen: false,
      showNotebook: true,
      showImport: true,
      showDownload: false,
      showBrowserWarning: false,
      promptOnUrlChange: true,
    });

    expect(
      screen.queryByRole('menuitem', { name: 'View file history' }),
    ).toBeNull();
    await userEvent.click(
      screen.getByRole('button', { name: 'Additional Menu Buttons' }),
    );
    await userEvent.click(
      screen.getByRole('menuitem', { name: 'View file history' }),
    );

    expect(onFileHistoryClicked).toHaveBeenCalled();
    Reflect.deleteProperty(window, 'matchMedia');
  });

  describe('link', () => {
    it('asks to add a link when the lyrics have none', async () => {
      const onInstrumentalLinkClicked = jest.fn();
      render(<Menu onInstrumentalLinkClicked={onInstrumentalLinkClicked} />);
      await openMenu();

      expect(screen.queryByRole('menuitem', { name: 'Edit link' })).toBeNull();
      await userEvent.click(screen.getByRole('menuitem', { name: 'Add link' }));

      expect(onInstrumentalLinkClicked).toHaveBeenCalled();
    });

    it('asks to edit the link when the lyrics have one', async () => {
      render(<Menu hasInstrumentalLink />);
      await openMenu();

      expect(screen.getByRole('menuitem', { name: 'Edit link' })).toBeTruthy();
      expect(screen.queryByRole('menuitem', { name: 'Add link' })).toBeNull();
    });

    it('is hidden in readonly mode', async () => {
      render(
        <ReadOnlyModeContext.Provider value={true}>
          <Menu />
        </ReadOnlyModeContext.Provider>,
      );
      await openMenu();

      expect(screen.queryByRole('menuitem', { name: 'Add link' })).toBeNull();
    });
  });

  it('has no back button without a notebook to go back to', () => {
    render(<Menu />);

    expect(
      screen.queryByRole('button', { name: 'Back to notebook' }),
    ).toBeNull();
  });

  describe('title', () => {
    afterEach(() => {
      Reflect.deleteProperty(window, 'matchMedia');
    });

    const useSmallLayout = (isSmall: boolean) => {
      window.matchMedia = ((query: string) => ({
        matches: isSmall,
        media: query,
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
        addListener: jest.fn(),
        removeListener: jest.fn(),
      })) as unknown as typeof window.matchMedia;
    };

    it('shows inline in the bar when using the small layout', () => {
      useSmallLayout(true);

      render(<Menu title={<span>My Song</span>} />);

      expect(screen.getByText('My Song')).toBeTruthy();
    });

    it('is left to the caller when using the large layout', () => {
      useSmallLayout(false);

      render(<Menu title={<span>My Song</span>} />);

      expect(screen.queryByText('My Song')).toBeNull();
    });
  });

  const openMenu = () =>
    userEvent.click(
      screen.getByRole('button', { name: 'Additional Menu Buttons' }),
    );

  const Menu = (props: Partial<MenuProps>) => (
    <RealMenu
      onNewClicked={jest.fn()}
      onOpenClicked={jest.fn()}
      onSaveClicked={jest.fn()}
      onPreferencesClicked={jest.fn()}
      onDownloadClicked={jest.fn()}
      onFileHistoryClicked={jest.fn()}
      onInstrumentalLinkClicked={jest.fn()}
      onReadOnlyToggled={jest.fn()}
      {...props}
    />
  );
});
