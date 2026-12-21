import {
  ButtonBase,
  TextField,
  Typography,
  TypographyProps,
  useTheme,
} from '@mui/material';
import React, { useState } from 'react';

/** The props needed to render {@link LyricsTitle}. */
export interface LyricsTitleProps {
  /** The title to show. */
  title: string;
  /** Whether the title can't be changed. */
  isReadOnly?: boolean;
  /**
   * Whether to show the title as a heading above the editor, in a bold, larger
   * version of the editor's text, rather than inline in a bar.
   */
  isHeading?: boolean;
  /**
   * Called with the new name when the user renames the lyrics. An empty name
   * means the user wants the title derived from the lyrics again.
   */
  onRename: (name: string) => void;
}

/**
 * The title of the lyrics being edited. Clicking it turns it into a text field
 * for renaming.
 */
export const LyricsTitle: React.FC<LyricsTitleProps> = ({
  title,
  isReadOnly,
  isHeading,
  onRename,
}) => {
  const theme = useTheme();
  const headingStyle: TypographyProps['style'] = isHeading
    ? {
        // Sized from the same value as the editor, so it follows the text size
        // preference.
        fontSize: `${theme.typography.fontSize * 1.5}px`,
        fontWeight: 700,
        lineHeight: 1.4,
      }
    : undefined;
  const [isEditing, setEditing] = useState(false);
  const [value, setValue] = useState(title);

  const commit = () => {
    setEditing(false);
    if (value.trim() !== title) {
      onRename(value.trim());
    }
  };

  if (isEditing) {
    return (
      <TextField
        autoFocus
        fullWidth
        size={'small'}
        variant={'standard'}
        value={value}
        placeholder={title}
        onChange={(event) => setValue(event.target.value)}
        onBlur={commit}
        onFocus={(event) => event.target.select()}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            commit();
          } else if (event.key === 'Escape') {
            event.preventDefault();
            setEditing(false);
          }
        }}
        slotProps={{
          htmlInput: { 'aria-label': 'Lyrics title', style: headingStyle },
        }}
      />
    );
  }

  return (
    <ButtonBase
      disabled={isReadOnly}
      aria-label={`Rename ${title}`}
      onClick={() => {
        setValue(title);
        setEditing(true);
      }}
      sx={{
        display: 'block',
        minWidth: 0,
        maxWidth: '100%',
        textAlign: 'left',
        padding: '4px 0',
      }}
    >
      <Typography
        variant={'subtitle1'}
        component={'h1'}
        noWrap
        style={headingStyle}
      >
        {title}
      </Typography>
    </ButtonBase>
  );
};
