import { Clear, Search } from '@mui/icons-material';
import { IconButton, InputAdornment, TextField } from '@mui/material';
import React, { memo, useEffect, useState } from 'react';

/** How long to wait after the user stops typing before searching. */
const SEARCH_DELAY_MS = 150;

interface NotebookSearchFieldProps {
  /**
   * Called with what's in the field once the user stops typing, or right away
   * when it's emptied. Must be stable, since a new one restarts the wait.
   */
  onQueryChange: (query: string) => void;
}

/**
 * The notebook's search bar.
 *
 * It keeps what's typed into it to itself, and only tells the notebook once the
 * user stops typing. Otherwise, every keystroke would re-render the whole
 * notebook, which is slow enough with thousands of lyrics that typed text lags
 * behind.
 */
export const NotebookSearchField = memo(
  ({ onQueryChange }: NotebookSearchFieldProps) => {
    const [value, setValue] = useState('');

    useEffect(() => {
      if (!value.trim()) {
        onQueryChange('');
        return;
      }
      const timeout = setTimeout(() => onQueryChange(value), SEARCH_DELAY_MS);
      return () => clearTimeout(timeout);
    }, [value, onQueryChange]);

    return (
      <TextField
        type={'search'}
        size={'small'}
        fullWidth
        placeholder={'Search'}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        // Opaque, so the cards scrolling under it don't show through.
        sx={{
          '& .MuiInputBase-root': { backgroundColor: 'background.default' },
          // Chromium and WebKit draw their own clear button in search fields,
          // which would sit next to ours.
          '& input::-webkit-search-cancel-button': {
            WebkitAppearance: 'none',
            display: 'none',
          },
        }}
        slotProps={{
          htmlInput: { 'aria-label': 'Search lyrics' },
          input: {
            startAdornment: (
              <InputAdornment position={'start'}>
                <Search />
              </InputAdornment>
            ),
            endAdornment: value ? (
              <InputAdornment position={'end'}>
                <IconButton
                  size={'small'}
                  aria-label={'Clear search'}
                  onClick={() => setValue('')}
                >
                  <Clear fontSize={'small'} />
                </IconButton>
              </InputAdornment>
            ) : undefined,
          },
        }}
      />
    );
  },
);
NotebookSearchField.displayName = 'NotebookSearchField';
