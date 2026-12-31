import { alpha, Chip } from '@mui/material';
import React from 'react';

/** Spacing for a list of {@link WordChip}s that keeps their tap targets apart. */
export const wordChipListSx = {
  columnGap: '4px',
  rowGap: '8px',
};

/** The props needed to render {@link WordChip} */
interface WordChipProps {
  /** The word to display. */
  word: string;
  /** Invoked when this button is clicked. */
  onClick: () => void;
}

/**
 * A "chip" that displays a word that can be clicked.
 *
 * @param props The props needed to render {@link WordChip}
 */
export const WordChip = ({ word, onClick }: WordChipProps) => (
  <Chip
    onClick={onClick}
    label={word}
    sx={{
      flex: '1 1 auto',
      color: 'text.secondary',
      backgroundColor: (theme) => alpha(theme.palette.text.primary, 0.06),
      position: 'relative',
      // Stretch the tap target over the gaps around the chip.
      '&::after': { content: '""', position: 'absolute', inset: '-4px -2px' },
      '&:hover, &.Mui-focusVisible': {
        color: 'text.primary',
        backgroundColor: (theme) => alpha(theme.palette.text.primary, 0.12),
      },
    }}
  />
);
