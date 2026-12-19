import {
  formatAudioTime,
  useAudioAttachment,
  useAudioPlayback,
} from '@lyricistant/renderer/audio/AudioPlayer';
import { useReadOnlyMode } from '@lyricistant/renderer/app/useReadOnlyMode';
import { Close, DeleteOutlined, Pause, PlayArrow } from '@mui/icons-material';
import {
  Box,
  Fab,
  IconButton,
  Paper,
  Slider,
  Typography,
  useTheme,
  Zoom,
} from '@mui/material';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

const PlayPauseIcon = ({ isPlaying }: { isPlaying: boolean }) =>
  isPlaying ? <Pause /> : <PlayArrow />;

const usePlayPause = () => {
  const { play, pause } = useAudioAttachment();
  const { isPlaying } = useAudioPlayback();
  return {
    isPlaying,
    label: isPlaying ? 'Pause audio' : 'Play audio',
    toggle: isPlaying ? pause : play,
  };
};

const TimeText = ({ seconds }: { seconds: number }) => (
  <Typography
    variant={'caption'}
    color={'text.secondary'}
    sx={{ fontVariantNumeric: 'tabular-nums', flex: '0 0 auto' }}
  >
    {formatAudioTime(seconds)}
  </Typography>
);

/**
 * A slider that seeks through the audio. While it's being dragged, it follows
 * the drag rather than the playback, and only seeks once it's let go.
 */
const SeekSlider = () => {
  const { audio, seek } = useAudioAttachment();
  const { currentTime, duration } = useAudioPlayback();
  const [dragValue, setDragValue] = useState<number | null>(null);

  useEffect(() => setDragValue(null), [audio?.id]);

  return (
    <Slider
      aria-label={'Seek audio'}
      size={'small'}
      min={0}
      max={duration || 1}
      step={0.1}
      disabled={!duration}
      value={dragValue ?? currentTime}
      valueLabelDisplay={'auto'}
      valueLabelFormat={formatAudioTime}
      onChange={(_, value) => setDragValue(value as number)}
      onChangeCommitted={(_, value) => {
        seek(value as number);
        setDragValue(null);
      }}
      sx={{ flex: '1 1 0', minWidth: '64px' }}
    />
  );
};

/**
 * The large layout's audio controls: a slim bar along the bottom of the screen
 * that's shown whenever audio is attached.
 */
export const AudioBar = () => {
  const { audio, detach } = useAudioAttachment();
  const { currentTime, duration } = useAudioPlayback();
  const { isPlaying, label, toggle } = usePlayPause();
  const isReadOnly = useReadOnlyMode();

  if (!audio) {
    return null;
  }

  return (
    // Lines up with the menu on the left and the detail pane on the right.
    <Box sx={{ padding: '0 16px 8px 8px', flex: '0 0 auto' }}>
      <Paper
        role={'region'}
        aria-label={'Audio player'}
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          height: '48px',
          paddingLeft: '4px',
          paddingRight: '8px',
        }}
      >
        <IconButton aria-label={label} onClick={toggle}>
          <PlayPauseIcon isPlaying={isPlaying} />
        </IconButton>
        <Typography
          variant={'body2'}
          color={'text.secondary'}
          noWrap
          title={audio.name}
          sx={{ flex: '0 1 auto', maxWidth: '240px', minWidth: '48px' }}
        >
          {audio.name}
        </Typography>
        <TimeText seconds={currentTime} />
        <SeekSlider />
        <TimeText seconds={duration} />
        {!isReadOnly && (
          <IconButton
            aria-label={'Remove audio'}
            size={'small'}
            onClick={detach}
          >
            <Close fontSize={'small'} />
          </IconButton>
        )}
      </Paper>
    </Box>
  );
};

// The play button in the audio tab, which the floating one flies out of when
// the detail pane closes. There's only ever one audio tab.
const panelPlayButton: { current: HTMLButtonElement | null } = {
  current: null,
};

/**
 * The small layout's audio controls, shown in a tab of the detail pane. It's
 * kept short enough that the tab never has to scroll.
 */
export const AudioPanel = () => {
  const { audio, detach } = useAudioAttachment();
  const { currentTime, duration } = useAudioPlayback();
  const { isPlaying, label, toggle } = usePlayPause();

  if (!audio) {
    return null;
  }

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        height: '100%',
        padding: '0 24px',
      }}
    >
      <Typography
        variant={'h6'}
        component={'p'}
        noWrap
        title={audio.name}
        sx={{ textAlign: 'center' }}
      >
        {withoutExtension(audio.name)}
      </Typography>
      <Box sx={{ paddingTop: '4px' }}>
        <SeekSlider />
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            marginTop: '-10px',
          }}
        >
          <TimeText seconds={currentTime} />
          <TimeText seconds={duration} />
        </Box>
      </Box>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: '1fr auto 1fr',
          alignItems: 'center',
          paddingTop: '8px',
        }}
      >
        <IconButton
          aria-label={'Remove audio'}
          title={'Remove audio'}
          onClick={detach}
          sx={{
            justifySelf: 'start',
            marginLeft: '-8px',
            color: 'text.secondary',
          }}
        >
          <DeleteOutlined />
        </IconButton>
        <Fab
          ref={(button: HTMLButtonElement | null) => {
            panelPlayButton.current = button;
          }}
          color={'primary'}
          aria-label={label}
          onClick={toggle}
        >
          <PlayPauseIcon isPlaying={isPlaying} />
        </Fab>
      </Box>
    </Box>
  );
};

const withoutExtension = (name: string) => {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
};

/** How much room to leave below the lyrics so {@link AudioFab} never covers them. */
export const AUDIO_FAB_INSET = 72;

/**
 * The small layout's audio control while the detail pane is closed: a play and
 * pause button that floats over the bottom of the editor. It positions itself
 * above the bottom edge of its positioned parent. When it appears
 * because the pane is closing, it flies there from the audio tab's play button
 * while the pane slides away.
 */
export const AudioFab = () => {
  const { isPlaying, label, toggle } = usePlayPause();
  const theme = useTheme();
  const fab = useRef<HTMLButtonElement>(null);
  // Measured while rendering, before the pane starts to slide. A hidden tab's
  // button has no size, so there's nothing to fly from.
  const [origin] = useState(() => {
    const rect = panelPlayButton.current?.getBoundingClientRect();
    return rect?.width ? rect : null;
  });

  useLayoutEffect(() => {
    const element = fab.current;
    if (!origin || !element?.animate) {
      return;
    }
    const target = element.getBoundingClientRect();
    const dx =
      origin.left + origin.width / 2 - (target.left + target.width / 2);
    const dy =
      origin.top + origin.height / 2 - (target.top + target.height / 2);
    const animation = element.animate(
      [
        {
          transform: `translate(${dx}px, ${dy}px) scale(${origin.width / target.width})`,
        },
        { transform: 'none' },
      ],
      {
        // Matches the detail pane's slide, so they finish together.
        duration: theme.transitions.duration.leavingScreen,
        easing: theme.transitions.easing.easeInOut,
      },
    );
    return () => animation.cancel();
  }, []);

  return (
    <Zoom in appear={!origin}>
      <Fab
        ref={fab}
        color={'primary'}
        size={'small'}
        aria-label={label}
        onClick={toggle}
        sx={{
          position: 'absolute',
          right: 0,
          bottom: 'calc(100% + 16px)',
          zIndex: 1,
        }}
      >
        <PlayPauseIcon isPlaying={isPlaying} />
      </Fab>
    </Zoom>
  );
};
