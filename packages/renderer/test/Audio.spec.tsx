import { expect } from '@jest/globals';
import { AudioAttachment } from '@lyricistant/common/files/AudioAttachment';
import { App as RealApp } from '@lyricistant/renderer/app/App';
import { formatAudioTime } from '@lyricistant/renderer/audio/AudioPlayer';
import { configure, screen } from '@testing-library/dom';
import { act, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React, { useState } from 'react';
import { BaseLocationHook, Router } from 'wouter';
import { MockLogger } from './MockLogger';
import { MockPlatformDelegate } from './MockPlatformDelegate';
import { render } from './Wrappers';

jest.mock('@lyricistant/rhyme-generator');
jest.mock('@lyricistant/diagnostics-generator');

const song: AudioAttachment = {
  id: '1',
  name: 'Demo.mp3',
  mimeType: 'audio/mpeg',
  data: new Uint8Array([1, 2, 3]).buffer,
};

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

describe('Attached audio', () => {
  let platformDelegate: MockPlatformDelegate;
  let play: jest.SpyInstance;

  beforeEach(() => {
    configure({
      asyncUtilTimeout: process.env.CI ? 3_000 : 1_000,
      getElementError: (message) => {
        const error = new Error(message);
        error.name = 'TestingLibraryElementError';
        return error;
      },
    });
    platformDelegate = new MockPlatformDelegate();
    window.platformDelegate = platformDelegate;
    window.logger = new MockLogger();

    // jsdom can't play media or make object URLs.
    URL.createObjectURL = jest.fn(() => 'blob:audio');
    URL.revokeObjectURL = jest.fn();
    play = jest
      .spyOn(window.HTMLMediaElement.prototype, 'play')
      .mockResolvedValue(undefined);
    jest
      .spyOn(window.HTMLMediaElement.prototype, 'pause')
      .mockReturnValue(undefined);
    jest
      .spyOn(window.HTMLMediaElement.prototype, 'load')
      .mockReturnValue(undefined);
  });

  afterEach(() => {
    // Unmount while media is still mocked, since unmounting pauses it.
    cleanup();
    platformDelegate.clear();
    jest.restoreAllMocks();
    Reflect.deleteProperty(window, 'matchMedia');
  });

  describe('in the large layout', () => {
    beforeEach(() => useSmallLayout(false));

    it('shows no player until audio is attached', async () => {
      await act(() => render(<App />));

      expect(screen.queryByRole('region', { name: 'Audio player' })).toBeNull();

      await platformDelegate.invoke('audio-attachment-changed', song, false);

      expect(screen.getByRole('region', { name: 'Audio player' })).toBeTruthy();
      expect(screen.getByTitle('Demo.mp3')).toBeTruthy();
      expect(URL.createObjectURL).toHaveBeenCalled();
    });

    it('plays the audio', async () => {
      await act(() => render(<App />));
      await platformDelegate.invoke('audio-attachment-changed', song, false);

      await userEvent.click(screen.getByRole('button', { name: 'Play audio' }));

      expect(play).toHaveBeenCalled();
    });

    it('asks the platform to remove the audio', async () => {
      await act(() => render(<App />));
      await platformDelegate.invoke('audio-attachment-changed', song, false);

      await userEvent.click(
        screen.getByRole('button', { name: 'Remove audio' }),
      );

      expect<unknown>(platformDelegate.send).toHaveBeenCalledWith(
        'audio-detach-attempt',
      );
    });

    it('hides the player once the audio is removed', async () => {
      await act(() => render(<App />));
      await platformDelegate.invoke('audio-attachment-changed', song, false);
      await platformDelegate.invoke('audio-attachment-changed', null, true);

      expect(screen.queryByRole('region', { name: 'Audio player' })).toBeNull();
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:audio');
    });

    it('lets audio be attached when the file can hold it and has none', async () => {
      await act(() => render(<App />));

      expect(screen.queryByRole('button', { name: 'Attach audio' })).toBeNull();

      await platformDelegate.invoke('audio-attachment-supported', true);
      await userEvent.click(
        screen.getByRole('button', { name: 'Attach audio' }),
      );
      expect<unknown>(platformDelegate.send).toHaveBeenCalledWith(
        'audio-attach-attempt',
      );

      await platformDelegate.invoke('audio-attachment-changed', song, true);
      expect(screen.queryByRole('button', { name: 'Attach audio' })).toBeNull();
    });
  });

  describe('in the small layout', () => {
    beforeEach(() => useSmallLayout(true));

    it('shows the player in its own tab of the detail pane', async () => {
      await act(() => render(<App />));
      expect(screen.queryByRole('tab', { name: 'Audio Tab' })).toBeNull();

      await platformDelegate.invoke('audio-attachment-changed', song, false);
      await userEvent.click(screen.getByRole('tab', { name: 'Audio Tab' }));

      expect(screen.getByTitle('Demo.mp3')).toBeTruthy();
      expect(screen.queryByRole('region', { name: 'Audio player' })).toBeNull();
      expect(
        screen.queryByRole('button', { name: 'Replace audio' }),
      ).toBeNull();
      await userEvent.click(screen.getByRole('button', { name: 'Play audio' }));
      await userEvent.click(
        screen.getByRole('button', { name: 'Remove audio' }),
      );
      expect<unknown>(platformDelegate.send).toHaveBeenCalledWith(
        'audio-detach-attempt',
      );
      expect(play).toHaveBeenCalled();
    });

    it('floats a play button over the lyrics while the pane is closed', async () => {
      await act(() => render(<App />));
      await platformDelegate.invoke('audio-attachment-changed', song, false);

      expect(screen.queryByRole('button', { name: 'Play audio' })).toBeNull();

      await userEvent.click(
        screen.getByRole('button', { name: 'Hide detail pane' }),
      );
      await userEvent.click(screen.getByRole('button', { name: 'Play audio' }));

      expect(play).toHaveBeenCalled();
    });
  });

  describe('unsaved changes', () => {
    it('counts attaching audio as an unsaved change', async () => {
      await act(() => render(<App />));
      await platformDelegate.invoke('audio-attachment-changed', song, true);

      await platformDelegate.invoke('check-file-modified');

      expect<unknown>(platformDelegate.send).toHaveBeenLastCalledWith(
        'is-file-modified',
        true,
      );
    });

    it('does not count opening lyrics that have audio', async () => {
      await act(() => render(<App />));
      await platformDelegate.invoke('audio-attachment-changed', song, false);

      await platformDelegate.invoke('check-file-modified');

      expect<unknown>(platformDelegate.send).toHaveBeenLastCalledWith(
        'is-file-modified',
        false,
      );
    });

    it('has nothing left to save once the lyrics are saved', async () => {
      await act(() => render(<App />));
      await platformDelegate.invoke('audio-attachment-changed', song, true);
      await platformDelegate.invoke('file-opened', undefined, '', true);

      await platformDelegate.invoke('check-file-modified');

      expect<unknown>(platformDelegate.send).toHaveBeenLastCalledWith(
        'is-file-modified',
        false,
      );
    });
  });

  it('formats times as minutes and seconds', () => {
    expect(formatAudioTime(0)).toBe('0:00');
    expect(formatAudioTime(7.9)).toBe('0:07');
    expect(formatAudioTime(187)).toBe('3:07');
    expect(formatAudioTime(3725)).toBe('1:02:05');
  });

  const useMemoryLocation: BaseLocationHook = () => {
    const [path, setPath] = useState('');
    return [path, setPath];
  };

  const App = () => (
    <Router hook={useMemoryLocation}>
      <RealApp />
    </Router>
  );
});
