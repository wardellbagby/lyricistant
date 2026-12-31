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
  AutoAwesome,
  ChevronLeft,
  ChevronRight,
  EditOff,
  ExpandLess,
  ExpandMore,
  Spellcheck,
} from '@mui/icons-material';
import {
  alpha,
  Box,
  ButtonBase,
  Collapse,
  Fade,
  IconButton,
  LinearProgress,
  Paper,
  Slide,
  Tooltip,
} from '@mui/material';
import { useMachine } from '@xstate/react';
import { SwipeHandlers, useSwipe } from '@lyricistant/renderer/detail/useSwipe';
import { BookAlphabet, ScriptOutline } from 'mdi-material-ui';
import React, {
  PropsWithChildren,
  ReactElement,
  ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

interface TabChangedData {
  isQueryTab: boolean;
}

interface DetailRhymesProps extends Omit<
  Omit<RhymesProps, 'state'>,
  keyof DetailPaneChildProps
> {
  query?: string;
  isSurpriseButtonEnabled: boolean;
  onSurpriseMeClicked: () => void;
}

interface DetailPaneProps {
  rhymeProps: DetailRhymesProps;
  dictionaryProps: Omit<DictionaryProps, keyof DetailPaneChildProps>;
  diagnosticsProps: Omit<DiagnosticsPanelProps, keyof DetailPaneChildProps>;
  onTabChanged: (data: TabChangedData) => void;
  onDisableReadonlyMode: () => void;
}

export interface DetailPaneChildProps {
  isVisible: boolean;
  onLoadingChanged: (isLoading: boolean) => void;
}

type TabbedItemProps = PropsWithChildren<{
  index: number;
  selectedIndex: number;
  touchAction?: string;
  itemRef: (element: HTMLDivElement) => void;
  onScroll: (event: React.UIEvent<HTMLDivElement>) => void;
}>;
const TabbedItem = ({
  index,
  selectedIndex,
  touchAction,
  itemRef,
  onScroll,
  children,
}: TabbedItemProps) => (
  <Box
    ref={itemRef}
    onScroll={onScroll}
    sx={{
      display: index === selectedIndex ? 'flex' : 'none',
      flexDirection: 'column',
      flex: '1 1 auto',
      overflow: 'auto',
      paddingY: '8px',
      touchAction,
    }}
  >
    {children}
  </Box>
);

interface PaneIconButtonProps {
  label: string;
  tooltip?: string;
  icon: ReactElement;
  onClick: () => void;
  isSelected?: boolean;
  role?: string;
}

const PaneIconButton = ({
  label,
  tooltip,
  icon,
  onClick,
  isSelected,
  role,
}: PaneIconButtonProps) => (
  <Tooltip title={tooltip ?? label} enterDelay={600} disableInteractive>
    <IconButton
      aria-label={label}
      role={role}
      aria-selected={role === 'tab' ? isSelected : undefined}
      onClick={onClick}
      sx={{
        color: isSelected ? 'text.primary' : 'text.secondary',
        opacity: isSelected ? 1 : 0.6,
        backgroundColor: (theme) =>
          isSelected ? alpha(theme.palette.text.primary, 0.08) : undefined,
        transition: (theme) =>
          theme.transitions.create(['opacity', 'background-color']),
        '&:hover, &.Mui-focusVisible': {
          opacity: 1,
          backgroundColor: (theme) => alpha(theme.palette.text.primary, 0.08),
        },
      }}
    >
      {icon}
    </IconButton>
  </Tooltip>
);

const tabs = [
  {
    label: 'Rhymes Tab',
    tooltip: 'Rhymes',
    icon: <ScriptOutline />,
  },
  {
    label: 'Dictionary Tab',
    tooltip: 'Dictionary',
    icon: <BookAlphabet />,
  },
  {
    label: 'Diagnostics Tab',
    tooltip: 'Spelling and grammar',
    icon: <Spellcheck />,
  },
];

const ToggleDetailPaneIcon = ({
  isExpanded,
  isSmallLayout,
}: {
  isExpanded: boolean;
  isSmallLayout: boolean;
}) => {
  if (isSmallLayout) {
    return isExpanded ? <ExpandMore /> : <ExpandLess />;
  }
  return isExpanded ? <ChevronRight /> : <ChevronLeft />;
};

interface ToggleDetailPaneBarProps {
  isExpanded: boolean;
  isSmallLayout: boolean;
  swipeHandlers: SwipeHandlers;
  onClick: () => void;
}

/**
 * A minimal bar along the edge of the screen (the bottom on the small layout,
 * the right side otherwise) that toggles the detail pane when clicked or
 * swiped. It never moves; only its chevron flips to show which way the pane
 * will go.
 */
const ToggleDetailPaneBar = ({
  isExpanded,
  isSmallLayout,
  swipeHandlers,
  onClick,
}: ToggleDetailPaneBarProps) => (
  <ButtonBase
    {...swipeHandlers}
    aria-label={isExpanded ? 'Hide detail pane' : 'Show detail pane'}
    onClick={onClick}
    sx={{
      flex: '0 0 auto',
      width: isSmallLayout ? '100%' : '24px',
      height: isSmallLayout ? '24px' : '100%',
      color: 'text.secondary',
      opacity: 0.4,
      touchAction: 'none',
      transition: (theme) => theme.transitions.create('opacity'),
      '&:hover, &.Mui-focusVisible': {
        opacity: 0.8,
      },
    }}
  >
    <ToggleDetailPaneIcon
      isExpanded={isExpanded}
      isSmallLayout={isSmallLayout}
    />
  </ButtonBase>
);

/**
 * Renders the Rhymes, Dictionary, and Diagnostics components inside a quiet
 * pane that can optionally be hidden with a bar along the screen's edge.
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

  const toggle = () => setExpanded(!isExpanded);
  const swipeHandlers = useSwipe(isSmallLayout ? 'y' : 'x', (direction) => {
    if (showToggleButton) {
      setExpanded(direction < 0);
    }
  });
  const readOnlyButton = isReadOnly && (
    <PaneIconButton
      label={'Disable readonly mode'}
      icon={<EditOff />}
      onClick={props.onDisableReadonlyMode}
    />
  );

  const { isSurpriseButtonEnabled, onSurpriseMeClicked, ...rhymeProps } =
    props.rhymeProps;

  // Only show the small rhymes when we're not expanded on the small layout.
  // The large layout doesn't need them.
  const showClosedRhymes = isSmallLayout && !isExpanded && !isReadOnly;
  const showClosedRow = showClosedRhymes || isReadOnly;

  return (
    <Box
      sx={{
        flex: isSmallLayout ? '0 1' : '0 0 auto',
        display: 'flex',
        flexDirection: isSmallLayout ? 'column' : 'row',
        minWidth: 0,
        minHeight: 0,
        // Keep the editor's masked scroller from painting over the pane.
        position: 'relative',
        zIndex: 2,
      }}
    >
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'end',
          paddingTop: isSmallLayout ? undefined : '16px',
          paddingX: isSmallLayout ? '16px' : undefined,
          paddingRight: showToggleButton && !isSmallLayout ? 0 : '16px',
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
          swipeHandlers={showToggleButton ? swipeHandlers : undefined}
          trailingButtons={
            isSurpriseButtonEnabled &&
            isExpandedPaneShowingRhymes && (
              <PaneIconButton
                label={'Surprise me'}
                icon={<AutoAwesome />}
                onClick={onSurpriseMeClicked}
              />
            )
          }
          onTabChanged={(data) => {
            props.onTabChanged(data);
            setIsExpandedPaneIsShowingRhymes(data.isRhymesTab);
          }}
          rhymesProps={{
            ...rhymeProps,
            state: rhymesState,
          }}
          dictionaryProps={props.dictionaryProps}
          diagnosticsProps={props.diagnosticsProps}
        />
        {showClosedRow && (
          <Box
            {...(showToggleButton ? swipeHandlers : {})}
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'end',
              flex: '0 0 auto',
              gap: '8px',
              order: isSmallLayout ? undefined : -1,
              touchAction: 'pan-x',
            }}
          >
            {showClosedRhymes && (
              <ClosedPaneRhymes
                isLoading={isLoading}
                rhymesState={rhymesState}
                onRhymeClicked={props.rhymeProps.onRhymeClicked}
              />
            )}
            {readOnlyButton}
          </Box>
        )}
      </Box>
      {showToggleButton && (
        <ToggleDetailPaneBar
          isExpanded={isExpanded}
          isSmallLayout={isSmallLayout}
          swipeHandlers={swipeHandlers}
          onClick={toggle}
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
const ClosedPaneRhymes = ({
  isLoading,
  rhymesState,
  onRhymeClicked,
}: ClosedPaneRhymesProps) => {
  const rhymes = rhymesState.context.rhymes?.slice(0, 12) ?? [];
  const listRef = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState({ start: false, end: false });

  const updateOverflow = useCallback(() => {
    const list = listRef.current;
    if (!list) {
      return;
    }
    setOverflow({
      start: list.scrollLeft > 0,
      end: list.scrollLeft + list.clientWidth < list.scrollWidth - 1,
    });
  }, []);

  useLayoutEffect(updateOverflow, [rhymes.length, updateOverflow]);

  return (
    <Fade in={!isLoading}>
      <Box
        ref={listRef}
        onScroll={updateOverflow}
        sx={{
          display: 'flex',
          flex: '1 1 auto',
          minWidth: 0,
          gap: '4px',
          paddingY: '4px',
          overflowX: 'auto',
          scrollbarWidth: 'none',
          maskImage: (theme) => {
            const shown = theme.palette.text.primary;
            const hidden = alpha(shown, 0);
            return `linear-gradient(to right, ${
              overflow.start ? hidden : shown
            }, ${shown} 24px, ${shown} calc(100% - 24px), ${
              overflow.end ? hidden : shown
            })`;
          },
          '& > *': { flex: '0 0 auto' },
        }}
      >
        {rhymes.map((rhyme) => (
          <WordChip
            word={rhyme.word}
            key={rhyme.word}
            onClick={() => onRhymeClicked(rhyme)}
          />
        ))}
      </Box>
    </Fade>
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
  trailingButtons: ReactNode;
  swipeHandlers?: SwipeHandlers;
  onTabChanged: (data: ExpandedDetailPaneTabChangedData) => void;
  rhymesProps: Omit<RhymesProps, keyof DetailPaneChildProps>;
  dictionaryProps: DetailPaneProps['dictionaryProps'];
  diagnosticsProps: DetailPaneProps['diagnosticsProps'];
}
const ExpandedDetailPane = ({
  isExpanded,
  isSmallLayout,
  isLoading,
  setLoading,
  trailingButtons,
  swipeHandlers,
  onTabChanged,
  rhymesProps,
  dictionaryProps,
  diagnosticsProps,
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

  const itemRefs = useRef<HTMLDivElement[]>([]);
  const [isScrolled, setIsScrolled] = useState(false);

  useLayoutEffect(() => {
    setIsScrolled(itemRefs.current[tabIndex]?.scrollTop > 0);
  }, [tabIndex]);

  // When we're closed and not animating, hide the paper so that it doesn't take
  // up space in the layout, but only after the animation has finished.
  const paperDisplay = !isExpanded && !isAnimating ? 'none' : 'flex';

  // Scroll containers ignore their ancestors' touch-action, so the content needs
  // its own to let horizontal swipes through.
  const contentTouchAction =
    !isSmallLayout && swipeHandlers ? 'pan-y' : undefined;

  const tabbedItemProps = (index: number) => ({
    index,
    selectedIndex: tabIndex,
    touchAction: contentTouchAction,
    itemRef: (element: HTMLDivElement) => {
      itemRefs.current[index] = element;
    },
    onScroll: (event: React.UIEvent<HTMLDivElement>) => {
      if (index === tabIndex) {
        setIsScrolled(event.currentTarget.scrollTop > 0);
      }
    },
  });

  const content = (
    <>
      <Box
        sx={{
          flex: '0 0 auto',
          position: 'relative',
          zIndex: 1,
          backgroundColor: 'background.paper',
          boxShadow: isScrolled ? 1 : 0,
          transition: (theme) => theme.transitions.create('box-shadow'),
        }}
      >
        <Box
          {...(isSmallLayout ? swipeHandlers : {})}
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            padding: '8px 8px 4px',
            touchAction: isSmallLayout && swipeHandlers ? 'none' : undefined,
          }}
        >
          <Box role={'tablist'} sx={{ display: 'flex', gap: '4px' }}>
            {tabs.map((tab, index) => (
              <PaneIconButton
                key={tab.label}
                role={'tab'}
                label={tab.label}
                tooltip={tab.tooltip}
                icon={tab.icon}
                isSelected={tabIndex === index}
                onClick={() => changeTab(index)}
              />
            ))}
          </Box>
          <Box sx={{ flex: '1 1 auto' }} />
          {trailingButtons}
        </Box>
        <Box sx={{ height: '2px', paddingX: '16px' }}>
          {isLoading && (
            <LinearProgress
              variant={'indeterminate'}
              sx={{ height: '2px', opacity: 0.5, borderRadius: '1px' }}
            />
          )}
        </Box>
      </Box>
      <TabbedItem {...tabbedItemProps(0)}>
        <Rhymes
          {...rhymesProps}
          isVisible={tabIndex === 0}
          onLoadingChanged={setLoading}
        />
      </TabbedItem>
      <TabbedItem {...tabbedItemProps(1)}>
        <Dictionary
          {...dictionaryProps}
          isVisible={tabIndex === 1 && isExpanded}
          onLoadingChanged={setLoading}
        />
      </TabbedItem>
      <TabbedItem {...tabbedItemProps(2)}>
        <Diagnostics
          {...diagnosticsProps}
          isVisible={tabIndex === 2 && isExpanded}
          onLoadingChanged={setLoading}
        />
      </TabbedItem>
    </>
  );

  if (!isSmallLayout) {
    return (
      <Collapse
        in={isExpanded}
        orientation={'horizontal'}
        sx={{
          flex: '1 1 0',
          minHeight: 0,
          '& .MuiCollapse-wrapper, & .MuiCollapse-wrapperInner': {
            height: '100%',
          },
        }}
      >
        <Paper
          {...swipeHandlers}
          elevation={0}
          sx={{
            touchAction: swipeHandlers ? 'pan-y' : undefined,
            width: 320,
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          }}
        >
          {content}
        </Paper>
      </Collapse>
    );
  }

  return (
    <Slide
      in={isExpanded}
      direction={'up'}
      onEnter={() => setIsAnimating(true)}
      onExited={() => setIsAnimating(false)}
    >
      <Paper
        sx={{
          minHeight: '250px',
          maxHeight: '600px',
          flex: '1 1 0',
          display: paperDisplay,
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        {content}
      </Paper>
    </Slide>
  );
};
