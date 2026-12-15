import { EditorView } from '@codemirror/view';
import {
  findNext,
  findPrevious,
  replaceAll,
  replaceNext,
  SearchQuery,
  setSearchQuery,
} from '@codemirror/search';
import { Close, KeyboardArrowDown, KeyboardArrowUp } from '@mui/icons-material';
import {
  Box,
  Button,
  IconButton,
  Paper,
  Stack,
  TextField,
  ToggleButton,
  Tooltip,
} from '@mui/material';
import React, { useCallback, useEffect, useRef, useState } from 'react';

/** The props needed to render a {@link FindReplacePanel}. */
interface FindReplacePanelProps {
  /** The CodeMirror editor view this panel searches within. */
  view: EditorView | null;
  /** Whether the panel is currently shown. */
  open: boolean;
  /** Invoked when the user dismisses the panel. */
  onClose: () => void;
}

interface SearchOptions {
  caseSensitive: boolean;
  wholeWord: boolean;
  regexp: boolean;
}

/**
 * A small toggle used for a single search option (match case, whole word,
 * regexp), styled to sit snugly alongside the find field.
 */
const OptionToggle = ({
  label,
  tooltip,
  selected,
  onToggle,
}: {
  label: string;
  tooltip: string;
  selected: boolean;
  onToggle: () => void;
}) => (
  <Tooltip title={tooltip}>
    <ToggleButton
      value={label}
      size={'small'}
      selected={selected}
      aria-label={tooltip}
      aria-pressed={selected}
      onChange={onToggle}
      sx={{
        minWidth: '32px',
        height: '32px',
        padding: '4px',
        border: 'none',
        fontFamily: 'monospace',
        fontSize: '0.75rem',
        lineHeight: 1,
      }}
    >
      {label}
    </ToggleButton>
  </Tooltip>
);

/**
 * A find-and-replace panel built from MUI components that drives CodeMirror's
 * search commands directly, replacing CodeMirror's built-in search panel.
 *
 * It floats over the top-right of the editor and is non-modal, so the editor
 * stays usable while it's open. Typing in the find field updates CodeMirror's
 * highlighted matches live; the navigation and replace buttons delegate to the
 * matching `@codemirror/search` commands.
 *
 * @param props The props needed to render this component.
 */
export const FindReplacePanel = ({
  view,
  open,
  onClose,
}: FindReplacePanelProps) => {
  const [find, setFind] = useState('');
  const [replace, setReplace] = useState('');
  const [options, setOptions] = useState<SearchOptions>({
    caseSensitive: false,
    wholeWord: false,
    regexp: false,
  });
  const findInput = useRef<HTMLInputElement>(null);

  const applyQuery = useCallback(
    (search: string, replaceWith: string, opts: SearchOptions): SearchQuery => {
      const query = new SearchQuery({
        search,
        replace: replaceWith,
        caseSensitive: opts.caseSensitive,
        wholeWord: opts.wholeWord,
        regexp: opts.regexp,
      });
      view?.dispatch({ effects: setSearchQuery.of(query) });
      return query;
    },
    [view],
  );

  // Keep CodeMirror's highlighted matches in sync with the field and options.
  useEffect(() => {
    if (!view || !open) {
      return;
    }
    applyQuery(find, replace, options);
  }, [view, open, find, replace, options, applyQuery]);

  // When opened, seed the find field from the current selection and focus it.
  useEffect(() => {
    if (!view || !open) {
      return;
    }

    const selection = view.state.selection.main;
    if (!selection.empty) {
      const selected = view.state.sliceDoc(selection.from, selection.to);
      if (!selected.includes('\n')) {
        setFind(selected);
      }
    }

    const input = findInput.current;
    input?.focus();
    input?.select();
  }, [view, open]);

  const close = useCallback(() => {
    // Clear highlighted matches and hand focus back to the editor.
    view?.dispatch({
      effects: setSearchQuery.of(new SearchQuery({ search: '' })),
    });
    view?.focus();
    onClose();
  }, [view, onClose]);

  const runCommand = useCallback(
    (command: (view: EditorView) => boolean) => {
      if (!view) {
        return;
      }
      applyQuery(find, replace, options);
      command(view);
    },
    [view, find, replace, options, applyQuery],
  );

  const onFindKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      runCommand(event.shiftKey ? findPrevious : findNext);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      close();
    }
  };

  if (!open) {
    return null;
  }

  const hasQuery = find.length > 0;

  return (
    <Paper
      elevation={6}
      role={'search'}
      aria-label={'Find and replace'}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          close();
        }
      }}
      sx={{
        position: 'absolute',
        top: '8px',
        right: '16px',
        zIndex: 2,
        padding: '8px',
        maxWidth: 'calc(100% - 32px)',
        borderRadius: '8px',
      }}
    >
      <Stack spacing={1}>
        <Stack direction={'row'} spacing={1} sx={{ alignItems: 'center' }}>
          <TextField
            inputRef={findInput}
            size={'small'}
            placeholder={'Find'}
            value={find}
            onChange={(event) => setFind(event.target.value)}
            onKeyDown={onFindKeyDown}
            slotProps={{ htmlInput: { 'aria-label': 'Find' } }}
            sx={{ width: '180px' }}
          />
          <Box sx={{ display: 'flex' }}>
            <OptionToggle
              label={'Aa'}
              tooltip={'Match case'}
              selected={options.caseSensitive}
              onToggle={() =>
                setOptions((o) => ({ ...o, caseSensitive: !o.caseSensitive }))
              }
            />
            <OptionToggle
              label={'ab'}
              tooltip={'Match whole word'}
              selected={options.wholeWord}
              onToggle={() =>
                setOptions((o) => ({ ...o, wholeWord: !o.wholeWord }))
              }
            />
            <OptionToggle
              label={'.*'}
              tooltip={'Use regular expression'}
              selected={options.regexp}
              onToggle={() => setOptions((o) => ({ ...o, regexp: !o.regexp }))}
            />
          </Box>
          <Tooltip title={'Previous match'}>
            <span>
              <IconButton
                size={'small'}
                aria-label={'Previous match'}
                disabled={!hasQuery}
                onClick={() => runCommand(findPrevious)}
              >
                <KeyboardArrowUp fontSize={'small'} />
              </IconButton>
            </span>
          </Tooltip>
          <Tooltip title={'Next match'}>
            <span>
              <IconButton
                size={'small'}
                aria-label={'Next match'}
                disabled={!hasQuery}
                onClick={() => runCommand(findNext)}
              >
                <KeyboardArrowDown fontSize={'small'} />
              </IconButton>
            </span>
          </Tooltip>
          <Tooltip title={'Close'}>
            <IconButton
              size={'small'}
              aria-label={'Close find and replace'}
              onClick={close}
            >
              <Close fontSize={'small'} />
            </IconButton>
          </Tooltip>
        </Stack>
        <Stack direction={'row'} spacing={1} sx={{ alignItems: 'center' }}>
          <TextField
            size={'small'}
            placeholder={'Replace'}
            value={replace}
            onChange={(event) => setReplace(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                runCommand(replaceNext);
              } else if (event.key === 'Escape') {
                event.preventDefault();
                close();
              }
            }}
            slotProps={{ htmlInput: { 'aria-label': 'Replace' } }}
            sx={{ width: '180px' }}
          />
          <Button
            size={'small'}
            variant={'outlined'}
            disabled={!hasQuery}
            onClick={() => runCommand(replaceNext)}
          >
            Replace
          </Button>
          <Button
            size={'small'}
            variant={'contained'}
            disabled={!hasQuery}
            onClick={() => runCommand(replaceAll)}
          >
            Replace all
          </Button>
        </Stack>
      </Stack>
    </Paper>
  );
};
