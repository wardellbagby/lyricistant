import { AudioAttachment } from '@lyricistant/common/files/AudioAttachment';
import { useChannel } from '@lyricistant/renderer/platform/useChannel';
import React, {
  createContext,
  PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

/** The audio attached to the open lyrics, and what can be done with it. */
export interface AudioAttachmentData {
  /** The attached audio, or null if there isn't any. */
  audio: Pick<AudioAttachment, 'id' | 'name'> | null;
  /** Whether audio can be attached to the open lyrics. */
  isSupported: boolean;
  /**
   * Whether the user attached or removed audio since the lyrics were last
   * opened or saved, so there's something to save.
   */
  isModified: boolean;
  /** Asks the user to pick audio to attach, replacing any that's attached. */
  attach: () => void;
  /** Asks the user whether to remove the attached audio. */
  detach: () => void;
  play: () => void;
  pause: () => void;
  /** @param time Seconds since the start of the audio. */
  seek: (time: number) => void;
}

/**
 * Where the attached audio is in its playback. Kept apart from
 * {@link AudioAttachmentData} since it changes several times a second while
 * playing.
 */
export interface AudioPlaybackData {
  isPlaying: boolean;
  /** Seconds since the start of the audio. */
  currentTime: number;
  /** The length of the audio in seconds, or 0 if it isn't known yet. */
  duration: number;
}

const noop = (): void => undefined;
const AudioAttachmentContext = createContext<AudioAttachmentData>({
  audio: null,
  isSupported: false,
  isModified: false,
  attach: noop,
  detach: noop,
  play: noop,
  pause: noop,
  seek: noop,
});
const AudioPlaybackContext = createContext<AudioPlaybackData>({
  isPlaying: false,
  currentTime: 0,
  duration: 0,
});

export const useAudioAttachment = () => useContext(AudioAttachmentContext);
export const useAudioPlayback = () => useContext(AudioPlaybackContext);

const STOPPED: AudioPlaybackData = {
  isPlaying: false,
  currentTime: 0,
  duration: 0,
};

/**
 * Plays the audio attached to the open lyrics. There's only ever one player,
 * so that playback carries on wherever its controls are shown.
 */
export const AudioPlayerProvider = ({ children }: PropsWithChildren) => {
  const element = useRef<HTMLAudioElement>(null);
  const [audio, setAudio] = useState<AudioAttachment | null>(null);
  const [isSupported, setSupported] = useState(false);
  const [isModified, setModified] = useState(false);
  const [playback, setPlayback] = useState<AudioPlaybackData>(STOPPED);

  useChannel('audio-attachment-changed', (newAudio, isUserChange) => {
    setAudio((current) =>
      current?.id === newAudio?.id && current != null ? current : newAudio,
    );
    if (isUserChange) {
      setModified(true);
    }
  });
  useChannel('audio-attachment-supported', setSupported);
  useChannel('new-file-created', () => setModified(false));
  useChannel('file-opened', (error, _, clearHistory) => {
    // Sent after the lyrics are opened or saved, but also when restoring their
    // history, which doesn't save them.
    if (!error && clearHistory) {
      setModified(false);
    }
  });

  useEffect(() => {
    const player = (element.current ??= new Audio());
    const update = () =>
      setPlayback({
        isPlaying: !player.paused && !player.ended,
        currentTime: player.currentTime,
        duration: Number.isFinite(player.duration) ? player.duration : 0,
      });
    const events = [
      'play',
      'pause',
      'ended',
      'timeupdate',
      'durationchange',
      'loadedmetadata',
      'seeked',
      'emptied',
    ];
    events.forEach((event) => player.addEventListener(event, update));
    return () => {
      events.forEach((event) => player.removeEventListener(event, update));
    };
  }, []);

  useEffect(() => {
    const player = element.current;
    if (!audio) {
      if (player.hasAttribute('src')) {
        player.removeAttribute('src');
        // Without this, the audio that was removed stays loaded.
        player.load();
      }
      setPlayback(STOPPED);
      return;
    }
    const url = URL.createObjectURL(
      new Blob([audio.data], { type: audio.mimeType }),
    );
    player.src = url;
    player.load();
    setPlayback(STOPPED);
    return () => {
      player.pause();
      URL.revokeObjectURL(url);
    };
  }, [audio]);

  const play = useCallback(() => {
    element.current?.play().catch((reason: unknown) => {
      logger.warn('Unable to play the attached audio', reason);
    });
  }, []);
  const pause = useCallback(() => element.current?.pause(), []);
  const seek = useCallback((time: number) => {
    if (element.current) {
      element.current.currentTime = time;
    }
  }, []);
  const attach = useCallback(
    () => platformDelegate.send('audio-attach-attempt'),
    [],
  );
  const detach = useCallback(
    () => platformDelegate.send('audio-detach-attempt'),
    [],
  );

  const attachment = useMemo<AudioAttachmentData>(
    () => ({
      audio: audio && { id: audio.id, name: audio.name },
      isSupported,
      isModified,
      attach,
      detach,
      play,
      pause,
      seek,
    }),
    [audio, isSupported, isModified],
  );

  return (
    <AudioAttachmentContext.Provider value={attachment}>
      <AudioPlaybackContext.Provider value={playback}>
        {children}
      </AudioPlaybackContext.Provider>
    </AudioAttachmentContext.Provider>
  );
};

const twoDigits = (value: number) => (value < 10 ? `0${value}` : `${value}`);

/** @returns Seconds as minutes and seconds, e.g. "3:07". */
export const formatAudioTime = (seconds: number): string => {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const remainder = twoDigits(total % 60);
  return hours > 0
    ? `${hours}:${twoDigits(minutes)}:${remainder}`
    : `${minutes}:${remainder}`;
};
