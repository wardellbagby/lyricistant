import { DetailPaneVisibility } from '@lyricistant/common/preferences/PreferencesData';
import { useReadOnlyMode } from '@lyricistant/renderer/app/useReadOnlyMode';
import { useSmallLayout } from '@lyricistant/renderer/app/useSmallLayout';
import { WordChip } from '@lyricistant/renderer/detail/WordChip';
import {
  Diagnostics,
  DiagnosticsPanelProps,
} from '@lyricistant/renderer/diagnostics/Diagnostics';
import {
  Dictionary,
  DictionaryProps,
} from '@lyricistant/renderer/dictionary/Dictionary';
import {
  useChannel,
  useChannelData,
} from '@lyricistant/renderer/platform/useChannel';
import { Rhyme } from '@lyricistant/renderer/rhymes/rhyme';
import { Rhymes, RhymesProps } from '@lyricistant/renderer/rhymes/Rhymes';
import {
  rhymesMachine,
  RhymesState,
} from '@lyricistant/renderer/rhymes/RhymesMachine';
import {
  ChevronLeft,
  ChevronRight,
  MusicNote,
  Spellcheck,
} from '@mui/icons-material';
import {
  Box,
  Button,
  ButtonBase,
  Fab,
  Fade,
  LinearProgress,
  Link,
  Paper,
  Slide,
  Tab,
  Tabs,
} from '@mui/material';
import { useMachine } from '@xstate/react';
import {
  BookAlphabet,
  ChevronDown,
  ChevronUp,
  ScriptOutline,
} from 'mdi-material-ui';
import React, {
  PropsWithChildren,
  ReactElement,
  ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useState,
} from 'react';

interface Button {
  onClick: () => void;
  icon: ReactElement;
}

interface TabChangedData {
  isQueryTab: boolean;
}

interface DetailRhymesProps extends Omit<
  Omit<RhymesProps, 'state'>,
  keyof DetailPaneChildProps
> {
  query?: string;
}

interface DetailPaneProps {
  buttons: Button[];
  rhymeProps: DetailRhymesProps;
  dictionaryProps: Omit<DictionaryProps, keyof DetailPaneChildProps>;
  diagnosticsProps: Omit<DiagnosticsPanelProps, keyof DetailPaneChildProps>;
  onTabChanged: (data: TabChangedData) => void;
  onDisableReadonlyMode: () => void;
  /** Shown in its own tab, when given. It's never scrolled. */
  audioTab?: ReactNode;
  /**
   * Shown in the small layout while the pane is closed, positioned against
   * the top of what's left of the pane, which is the bottom of the editor.
   */
  collapsedAction?: ReactNode;
  /** Invoked whenever the pane expands or collapses. */
  onExpandedChanged?: (isExpanded: boolean) => void;
}

export interface DetailPaneChildProps {
  isVisible: boolean;
  onLoadingChanged: (isLoading: boolean) => void;
}

type TabbedItemProps = PropsWithChildren<{
  index: number;
  selectedIndex: number;
  isScrollable?: boolean;
}>;
const TabbedItem = ({
  index,
  selectedIndex,
  isScrollable = true,
  children,
}: TabbedItemProps) => (
  <Box
    sx={{
      display: index === selectedIndex ? 'flex' : 'none',
      flexDirection: 'column',
      flex: '1 1 auto',
      minHeight: 0,
      overflow: isScrollable ? 'auto' : 'hidden',
    }}
  >
    <Box sx={{ flex: '0 0 8px' }} />
    <Box sx={{ flex: '1 1 auto' }}>{children}</Box>
    <Box sx={{ flex: '0 0 8px' }} />
  </Box>
);

const ToggleDetailPaneIcon = ({ isExpanded }: { isExpanded: boolean }) => {
  const isSmallLayout = useSmallLayout();
  if (isSmallLayout) {
    if (isExpanded) {
      return <ChevronDown />;
    }
    return <ChevronUp />;
  }
  if (isExpanded) {
    return <ChevronRight />;
  }
  return <ChevronLeft />;
};

const DetailButton = (props: Button) => (
  <Fab size={'small'} onClick={() => props.onClick()} color={'primary'}>
    {props.icon}
  </Fab>
);

interface ToggleDetailPaneBarProps {
  isExpanded: boolean;
  isSmallLayout: boolean;
  onClick: () => void;
}

/**
 * A minimal bar along the edge of the screen (the bottom on the small layout,
 * the right side otherwise) that toggles the detail pane. It never moves; only
 * its chevron flips to show which way the pane will go.
 */
const ToggleDetailPaneBar = ({
  isExpanded,
  isSmallLayout,
  onClick,
}: ToggleDetailPaneBarProps) => (
  <ButtonBase
    aria-label={isExpanded ? 'Hide detail pane' : 'Show detail pane'}
    onClick={onClick}
    sx={{
      flex: '0 0 auto',
      width: isSmallLayout ? '100%' : '24px',
      height: isSmallLayout ? '24px' : '100%',
      color: 'text.secondary',
      opacity: 0.4,
      transition: (theme) => theme.transitions.create('opacity'),
      '&:hover, &.Mui-focusVisible': {
        opacity: 0.8,
      },
    }}
  >
    <ToggleDetailPaneIcon isExpanded={isExpanded} />
  </ButtonBase>
);

/**
 * Renders the Rhymes and Dictionary components inside a floating pane that can
 * optionally be toggled so that it disappears and reappears depending on the
 * user's preferences.
 */
export const DetailPane: React.FC<DetailPaneProps> = (props) => {
  const [isLoading, setLoading] = useState(false);
  const [isExpandedState, setExpanded] = useState(true);
  const isSmallLayout = useSmallLayout();
  const [preferencesData] = useChannelData('prefs-updated');
  const [isExpandedPaneShowingRhymes, setIsExpandedPaneIsShowingRhymes] =
    // Cheating here 'cause we know the expanded pane always starts by showing the rhymes tab...
    useState(true);
  const [rhymesState, sendRhymesEvent] = useMachine(rhymesMachine);
  const isReadOnly = useReadOnlyMode();
  // The detail pane is disabled in readonly mode: it stays closed and can't be
  // opened until readonly mode is turned off.
  const isExpanded = isExpandedState && !isReadOnly;
  const isRhymesVisible = isExpanded ? isExpandedPaneShowingRhymes : true;

  useEffect(() => {
    setExpanded(!isReadOnly);
  }, [isReadOnly]);

  useEffect(() => {
    props.onExpandedChanged?.(isExpanded);
  }, [isExpanded]);

  useLayoutEffect(() => {
    if (!isRhymesVisible || !props.rhymeProps || !preferencesData) {
      return;
    }
    sendRhymesEvent({
      type: 'INPUT',
      input: props.rhymeProps.query,
      rhymeSource: preferencesData.rhymeSource,
    });
  }, [props.rhymeProps.query, isRhymesVisible, preferencesData]);

  const isToggleable =
    preferencesData == null ||
    preferencesData.detailPaneVisibility === DetailPaneVisibility.Toggleable;
  const showToggleButton = isToggleable && !isReadOnly;

  useChannel(
    'show-detail-pane',
    () => {
      if (showToggleButton) {
        setExpanded(true);
      }
    },
    [showToggleButton],
  );

  useChannel(
    'close-detail-pane',
    () => {
      if (showToggleButton) {
        setExpanded(false);
      }
    },
    [showToggleButton],
  );

  useEffect(() => {
    if (!isSmallLayout && !isReadOnly) {
      setExpanded(true);
    }
  }, [isSmallLayout]);

  useEffect(() => {
    if (
      preferencesData?.detailPaneVisibility === DetailPaneVisibility.Always_Show
    ) {
      setExpanded(true);
    }
  }, [preferencesData?.detailPaneVisibility]);

  // Only show the small rhymes when we're not expanded on the small layout.
  // The large layout doesn't need them.
  const showSmallRhymes = isSmallLayout ? !isExpanded && !isReadOnly : false;

  const hasBottomRowContent =
    showSmallRhymes || isReadOnly || props.buttons.length > 0;

  return (
    <Box
      sx={{
        width: isSmallLayout ? undefined : '400px',
        flex: isSmallLayout ? '0 1' : undefined,
        display: 'flex',
        flexDirection: isSmallLayout ? 'column' : 'row',
      }}
    >
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'end',
          paddingTop: isSmallLayout ? undefined : '16px',
          paddingLeft: isSmallLayout ? '16px' : undefined,
          paddingRight: showToggleButton && !isSmallLayout ? undefined : '16px',
          paddingBottom: showToggleButton && isSmallLayout ? undefined : '16px',
          flex: '1 1 auto',
          minWidth: 0,
          minHeight: 0,
          gap: '8px',
        }}
      >
        <ExpandedDetailPane
          isExpanded={isExpanded}
          isSmallLayout={isSmallLayout}
          isLoading={isLoading}
          setLoading={setLoading}
          onTabChanged={(data) => {
            props.onTabChanged(data);
            setIsExpandedPaneIsShowingRhymes(data.isRhymesTab);
          }}
          rhymesProps={{
            ...props.rhymeProps,
            state: rhymesState,
          }}
          dictionaryProps={props.dictionaryProps}
          diagnosticsProps={props.diagnosticsProps}
          audioTab={props.audioTab}
        />
        <Box
          sx={{
            display: hasBottomRowContent ? 'flex' : 'none',
            position: 'relative',
            justifyContent: 'end',
            alignItems: 'center',
            flex: '0 0 auto',
            gap: '20px',
          }}
        >
          {showSmallRhymes && (
            <ClosedPaneRhymes
              isLoading={isLoading}
              rhymesState={rhymesState}
              onRhymeClicked={props.rhymeProps.onRhymeClicked}
            />
          )}
          {isReadOnly && (
            <Link variant={'subtitle2'} onClick={props.onDisableReadonlyMode}>
              Readonly mode
            </Link>
          )}
          {props.buttons.map((button, index) => (
            <DetailButton key={index} {...button} />
          ))}
          {isSmallLayout && !isExpanded && props.collapsedAction}
        </Box>
      </Box>
      {showToggleButton && (
        <ToggleDetailPaneBar
          isExpanded={isExpanded}
          isSmallLayout={isSmallLayout}
          onClick={() => setExpanded(!isExpanded)}
        />
      )}
    </Box>
  );
};

interface ClosedPaneRhymesProps {
  isLoading: boolean;
  rhymesState: RhymesState;
  onRhymeClicked: (rhyme: Rhyme) => void;
}
const ClosedPaneRhymes = (props: ClosedPaneRhymesProps) => (
  <Fade in={!props.isLoading}>
    <Box sx={{ display: 'flex', flex: '1 1', alignItems: 'center' }}>
      <Box sx={{ height: '32px', overflow: 'hidden', flex: '1 1 auto' }}>
        <SingleLineRhymeList
          state={props.rhymesState}
          onClick={props.onRhymeClicked}
        />
      </Box>
    </Box>
  </Fade>
);

const SingleLineRhymeList = ({
  state,
  onClick,
}: {
  state: RhymesState;
  onClick: (rhyme: Rhyme) => void;
}) => {
  const rhymes = state.context.rhymes?.slice(0, 8) ?? [];

  return (
    <Box
      sx={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: '8px',
        alignContent: 'start',
        flexDirection: 'row',
      }}
    >
      {rhymes.map((rhyme) => (
        <WordChip
          word={rhyme.word}
          key={rhyme.word}
          onClick={() => onClick(rhyme)}
        />
      ))}
    </Box>
  );
};

interface ExpandedDetailPaneTabChangedData extends TabChangedData {
  isRhymesTab: boolean;
}
interface ExpandedDetailPaneProps {
  isExpanded: boolean;
  isSmallLayout: boolean;
  isLoading: boolean;
  setLoading: (value: boolean) => void;
  onTabChanged: (data: ExpandedDetailPaneTabChangedData) => void;
  rhymesProps: Omit<RhymesProps, keyof DetailPaneChildProps>;
  dictionaryProps: DetailPaneProps['dictionaryProps'];
  diagnosticsProps: DetailPaneProps['diagnosticsProps'];
  audioTab?: ReactNode;
}
const AUDIO_TAB_INDEX = 3;
const ExpandedDetailPane = ({
  isExpanded,
  isSmallLayout,
  isLoading,
  setLoading,
  onTabChanged,
  rhymesProps,
  dictionaryProps,
  diagnosticsProps,
  audioTab,
}: ExpandedDetailPaneProps) => {
  const [isAnimating, setIsAnimating] = useState(false);
  const [tabIndex, setTabIndex] = useState(0);

  const changeTab = useCallback(
    (index: number) => {
      setTabIndex(index);
      onTabChanged({
        // Rhymes and Dictionary both use a query to show data.
        isQueryTab: index === 0 || index === 1,
        isRhymesTab: index === 0,
      });
    },
    [setTabIndex, onTabChanged],
  );

  useEffect(() => {
    setLoading(false);
  }, [tabIndex]);

  const hasAudioTab = audioTab != null && audioTab !== false;
  useEffect(() => {
    if (!hasAudioTab && tabIndex === AUDIO_TAB_INDEX) {
      changeTab(0);
    }
  }, [hasAudioTab]);

  // When we're closed and not animating, position as absolute so that only the
  // button is actually taking up space in the layout. Use position instead of
  // display so that the animation can finish properly.
  const paperDisplay = !isExpanded && !isAnimating ? 'none' : 'unset';

  return (
    <Slide
      in={isExpanded}
      direction={isSmallLayout ? 'up' : 'left'}
      onEnter={() => setIsAnimating(true)}
      onExited={() => setIsAnimating(false)}
    >
      <Paper
        elevation={1}
        sx={{
          minHeight: isSmallLayout ? '250px' : undefined,
          maxHeight: isSmallLayout ? '600px' : undefined,
          flex: '1 1 0',
          display: paperDisplay,
          overflow: 'auto',
        }}
      >
        <Box
          sx={{
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
            width: '100%',
          }}
        >
          <Tabs
            value={isExpanded ? tabIndex : false}
            onChange={(_, newTabIndex) => changeTab(newTabIndex)}
            variant={'fullWidth'}
            sx={{
              flex: '0 0 auto',
              boxShadow: 1,
            }}
            slotProps={{
              indicator: {
                children: isLoading ? (
                  <LinearProgress variant={'indeterminate'} />
                ) : undefined,
              },
            }}
          >
            <Tab aria-label={'Rhymes Tab'} icon={<ScriptOutline />} />
            <Tab aria-label={'Dictionary Tab'} icon={<BookAlphabet />} />
            <Tab aria-label={'Diagnostics Tab'} icon={<Spellcheck />} />
            {hasAudioTab && (
              <Tab aria-label={'Audio Tab'} icon={<MusicNote />} />
            )}
          </Tabs>
          <TabbedItem index={0} selectedIndex={tabIndex}>
            <Rhymes
              {...rhymesProps}
              isVisible={tabIndex === 0}
              onLoadingChanged={setLoading}
            />
          </TabbedItem>
          <TabbedItem index={1} selectedIndex={tabIndex}>
            <Dictionary
              {...dictionaryProps}
              isVisible={tabIndex === 1 && isExpanded}
              onLoadingChanged={setLoading}
            />
          </TabbedItem>
          <TabbedItem index={2} selectedIndex={tabIndex}>
            <Diagnostics
              {...diagnosticsProps}
              isVisible={tabIndex === 2 && isExpanded}
              onLoadingChanged={setLoading}
            />
          </TabbedItem>
          {hasAudioTab && (
            <TabbedItem
              index={AUDIO_TAB_INDEX}
              selectedIndex={tabIndex}
              isScrollable={false}
            >
              {audioTab}
            </TabbedItem>
          )}
        </Box>
      </Paper>
    </Slide>
  );
};
