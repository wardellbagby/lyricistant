import { NotebookEntry } from '@lyricistant/common/files/NotebookEntry';
import {
  NotebookSearchResult,
  TextRange,
} from '@lyricistant/common/files/NotebookSearchResult';
import { formatLastModified } from '@lyricistant/renderer/notebook/formatLastModified';
import {
  PressPosition,
  useLongPress,
} from '@lyricistant/renderer/notebook/useLongPress';
import {
  alpha,
  Box,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  Typography,
} from '@mui/material';
import { useVirtualizer } from '@tanstack/react-virtual';
import React, { memo, useEffect, useRef, useState } from 'react';

/** A lyric to show in the list, and where it matched a search, if it did. */
export interface NotebookListRow {
  entry: NotebookEntry;
  match?: NotebookSearchResult;
}

/** The space between cards, in px. The theme's `spacing(1)`. */
const GAP_PX = 8;
/** The narrowest a card gets in the large layout before a column is dropped. */
const MIN_COLUMN_WIDTH_PX = 320;
/** The side padding of the list, in px, so cards line up with the toolbar. */
const PADDING_X_PX = 16;
/** A guess at a card's height until it's measured. */
const ESTIMATED_ROW_HEIGHT_PX = 72;

/** Shows text with the parts that matched a search highlighted. */
const Highlighted: React.FC<{ text: string; highlights?: TextRange[] }> = ({
  text,
  highlights,
}) => {
  if (!highlights?.length) {
    return <>{text}</>;
  }
  const parts: React.ReactNode[] = [];
  let index = 0;
  highlights.forEach(({ start, end }) => {
    parts.push(text.slice(index, start));
    parts.push(
      <Box
        key={start}
        component={'mark'}
        sx={(theme) => ({
          backgroundColor: alpha(theme.palette.primary.main, 0.3),
          color: 'inherit',
          borderRadius: 0.5,
        })}
      >
        {text.slice(start, end)}
      </Box>,
    );
    index = end;
  });
  parts.push(text.slice(index));
  return <>{parts}</>;
};

interface NotebookRowProps extends NotebookListRow {
  /** The index of the row of cards this is in, for measuring. */
  index: number;
  /** Where the row of cards this is in starts, in px from the top. */
  top: number;
  column: number;
  columns: number;
  /** Measures the card's height. Only given to the first card of each row. */
  measureRef?: (element: HTMLElement | null) => void;
  onOpen: (id: string) => void;
  /** Called when the user long presses the card, to ask for its menu. */
  onMenu: (entry: NotebookEntry, position: PressPosition) => void;
}

/**
 * A single card-like lyric. Long pressing it opens its menu.
 *
 * Memoized, and only given values that stay the same between renders, so that
 * cards are only re-rendered when what they show or where they are changes.
 */
const NotebookRow = memo(
  ({
    entry,
    match,
    index,
    top,
    column,
    columns,
    measureRef,
    onOpen,
    onMenu,
  }: NotebookRowProps) => {
    const { handlers, consumeLongPress } = useLongPress((position) =>
      onMenu(entry, position),
    );
    // The width of a column, after the gaps between them are taken out.
    const columnWidth = `(100% - ${(columns - 1) * GAP_PX}px) / ${columns}`;

    return (
      <ListItem
        ref={measureRef}
        data-index={index}
        disablePadding
        // Positioned with style rather than sx: every card has a different
        // position, and sx would make a new CSS class for each one.
        style={{
          position: 'absolute',
          top,
          left: `calc(${column} * (${columnWidth} + ${GAP_PX}px))`,
          width: `calc(${columnWidth})`,
        }}
        sx={{
          backgroundColor: 'background.paper',
          borderRadius: 1,
          overflow: 'hidden',
        }}
      >
        <ListItemButton
          {...handlers}
          onClick={() => {
            if (!consumeLongPress()) {
              onOpen(entry.id);
            }
          }}
          aria-haspopup={'menu'}
          sx={(theme) => ({
            // Long pressing shouldn't select text or show iOS' callout.
            userSelect: 'none',
            WebkitTouchCallout: 'none',
            // The theme's hover color is the primary color, which is too loud
            // for a whole card. Use a subtle shade of the text color instead.
            '&:hover, &.Mui-focusVisible': {
              backgroundColor: alpha(theme.palette.text.primary, 0.06),
            },
            '&:active': {
              backgroundColor: alpha(theme.palette.text.primary, 0.1),
            },
          })}
        >
          <ListItemText
            primary={
              <Highlighted
                text={entry.name}
                highlights={match?.titleHighlights}
              />
            }
            secondary={
              <>
                <Typography
                  component={'span'}
                  variant={'caption'}
                  sx={{ marginRight: 1 }}
                >
                  {formatLastModified(entry.lastModified)}
                </Typography>
                <Typography
                  component={'span'}
                  variant={'body2'}
                  color={'text.secondary'}
                >
                  {match?.snippet ? (
                    <Highlighted {...match.snippet} />
                  ) : (
                    entry.firstLine
                  )}
                </Typography>
              </>
            }
            slotProps={{
              primary: { noWrap: true, sx: { fontWeight: 'bold' } },
              secondary: { noWrap: true },
            }}
          />
        </ListItemButton>
      </ListItem>
    );
  },
);
NotebookRow.displayName = 'NotebookRow';

interface VirtualNotebookListProps {
  rows: NotebookListRow[];
  /** Stack the cards in one column, rather than as many as fit. */
  isSingleColumn: boolean;
  /** Scrolls back to the top whenever this changes, e.g., a new search. */
  scrollResetKey: string;
  /** Extra room after the last cards, in px, e.g., for something laid over them. */
  paddingBottom?: number;
  /**
   * More room after the last cards, as CSS, for what can't be known in px
   * ahead of time (e.g., `env(safe-area-inset-bottom)`).
   */
  bottomInset?: string;
  /** Must be stable, or every card re-renders. */
  onOpen: (id: string) => void;
  /** Must be stable, or every card re-renders. */
  onMenu: (entry: NotebookEntry, position: PressPosition) => void;
  /** Called with whether the list is scrolled away from its top. */
  onScrolledChange?: (isScrolled: boolean) => void;
}

/**
 * A scrolling list of lyric cards that only renders the cards that are on
 * screen, so that it stays fast with thousands of lyrics. The cards stack in
 * one column, or fill the width with as many columns as fit.
 */
export const VirtualNotebookList: React.FC<VirtualNotebookListProps> = ({
  rows,
  isSingleColumn,
  scrollResetKey,
  paddingBottom = 0,
  bottomInset,
  onOpen,
  onMenu,
  onScrolledChange,
}) => {
  const scrollElement = useRef<HTMLDivElement>(null);
  // The width the virtualizer measured, which decides how many columns fit.
  const [width, setWidth] = useState(0);
  const columns = isSingleColumn
    ? 1
    : Math.max(
        1,
        Math.floor(
          (width - PADDING_X_PX * 2 + GAP_PX) / (MIN_COLUMN_WIDTH_PX + GAP_PX),
        ),
      );
  const virtualizer = useVirtualizer({
    count: Math.ceil(rows.length / columns),
    getScrollElement: () => scrollElement.current,
    estimateSize: () => ESTIMATED_ROW_HEIGHT_PX,
    gap: GAP_PX,
    paddingEnd: paddingBottom,
    overscan: 4,
    // Setting the same width again doesn't re-render, so scrolling doesn't.
    onChange: (instance) => setWidth(instance.scrollRect?.width ?? 0),
  });

  useEffect(() => {
    virtualizer.scrollToOffset(0);
  }, [scrollResetKey]);

  return (
    <Box
      ref={scrollElement}
      onScroll={(event) =>
        onScrolledChange?.(event.currentTarget.scrollTop > 0)
      }
      sx={{
        overflowY: 'auto',
        flexGrow: 1,
        minHeight: 0,
        paddingX: `${PADDING_X_PX}px`,
        paddingBottom: bottomInset,
      }}
    >
      <List
        disablePadding
        style={{ position: 'relative', height: virtualizer.getTotalSize() }}
      >
        {virtualizer
          .getVirtualItems()
          .map((virtualRow) =>
            rows
              .slice(
                virtualRow.index * columns,
                (virtualRow.index + 1) * columns,
              )
              .map(({ entry, match }, column) => (
                <NotebookRow
                  key={entry.id}
                  entry={entry}
                  match={match}
                  index={virtualRow.index}
                  top={virtualRow.start}
                  column={column}
                  columns={columns}
                  measureRef={
                    column === 0 ? virtualizer.measureElement : undefined
                  }
                  onOpen={onOpen}
                  onMenu={onMenu}
                />
              )),
          )}
      </List>
    </Box>
  );
};
