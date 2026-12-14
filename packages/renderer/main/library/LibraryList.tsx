import { LibraryEntry } from '@lyricistant/common/files/LibraryEntry';
import { formatLastModified } from '@lyricistant/renderer/library/formatLastModified';
import {
  PressPosition,
  useLongPress,
} from '@lyricistant/renderer/library/useLongPress';
import {
  Add,
  Clear,
  Delete,
  Edit,
  FileDownload,
  FileUpload,
  MoreVert,
  Search,
  Settings,
} from '@mui/icons-material';
import {
  alpha,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Fab,
  IconButton,
  InputAdornment,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  TextField,
  Toolbar,
  Typography,
} from '@mui/material';
import { useSmallLayout } from '@lyricistant/renderer/app/useSmallLayout';
import React, { useMemo, useState } from 'react';

/**
 * The height of the search bar laid over the bottom of the list: the medium
 * FAB's 48px plus 16px of padding on each side.
 */
const SEARCH_BAR_HEIGHT = 80;

/** The props needed to render {@link LibraryList}. */
export interface LibraryListProps {
  /** The entries to show, in the order they should be shown. */
  entries: LibraryEntry[];
  onNewClicked: () => void;
  onOpenClicked: (id: string) => void;
  onRenameConfirmed: (id: string, name: string) => void;
  onDeleteConfirmed: (id: string) => void;
  onPreferencesClicked: () => void;
  /** Called when the user wants to import lyrics from files. Omit to hide it. */
  onImportClicked?: () => void;
  /** Called when the user wants to export every lyric to a zip. Omit to hide it. */
  onExportClicked?: () => void;
}

/**
 * Whether an entry matches what the user searched for, ignoring case. Matches
 * against the name and the first line.
 */
const matchesSearch = (entry: LibraryEntry, search: string): boolean => {
  const query = search.trim().toLowerCase();
  return (
    !query ||
    entry.name.toLowerCase().includes(query) ||
    entry.firstLine.toLowerCase().includes(query)
  );
};

interface LibraryRowProps {
  entry: LibraryEntry;
  onOpen: () => void;
  /** Called when the user long presses the row, to ask for its menu. */
  onMenu: (position: PressPosition) => void;
}

/** A single card-like lyrics row. Long pressing it opens its menu. */
const LibraryRow: React.FC<LibraryRowProps> = ({ entry, onOpen, onMenu }) => {
  const { handlers, consumeLongPress } = useLongPress(onMenu);

  return (
    <ListItem
      disablePadding
      sx={{
        backgroundColor: 'background.paper',
        borderRadius: 1,
        overflow: 'hidden',
        flexShrink: 0,
      }}
    >
      <ListItemButton
        {...handlers}
        onClick={() => {
          if (!consumeLongPress()) {
            onOpen();
          }
        }}
        aria-haspopup={'menu'}
        sx={(theme) => ({
          // Long pressing shouldn't select text or show iOS' callout.
          userSelect: 'none',
          WebkitTouchCallout: 'none',
          // The theme's hover color is the primary color, which is too loud for
          // a whole row. Use a subtle shade of the text color instead.
          '&:hover, &.Mui-focusVisible': {
            backgroundColor: alpha(theme.palette.text.primary, 0.06),
          },
          '&:active': {
            backgroundColor: alpha(theme.palette.text.primary, 0.1),
          },
        })}
      >
        <ListItemText
          primary={entry.name}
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
                {entry.firstLine}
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
};

/**
 * A full-height, vertical list of all of the lyrics in the library, showing
 * each one's name, when it was last updated, and its first line as rounded
 * cards. Long pressing a card opens its rename and delete menu. Has a search
 * bar and a new lyrics button along the bottom, and an overflow menu for
 * settings and importing lyrics from files.
 */
export const LibraryList: React.FC<LibraryListProps> = (props) => {
  const [renaming, setRenaming] = useState<LibraryEntry>(null);
  const [renameValue, setRenameValue] = useState('');
  const [deleting, setDeleting] = useState<LibraryEntry>(null);
  const [search, setSearch] = useState('');
  const isSmallLayout = useSmallLayout();
  const [overflowAnchor, setOverflowAnchor] = useState<HTMLElement>(null);
  const [rowMenu, setRowMenu] = useState<{
    position: PressPosition;
    entry: LibraryEntry;
  }>(null);

  const entries = useMemo(
    () => props.entries.filter((entry) => matchesSearch(entry, search)),
    [props.entries, search],
  );

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        flex: '1 1 auto',
        minHeight: 0,
        paddingX: isSmallLayout ? 1 : 6,
        // The search bar is laid over the bottom of the list.
        position: 'relative',
      }}
      role={'region'}
      aria-label={'Notebook'}
    >
      {/* The same side padding as the cards, so the edges line up. */}
      <Toolbar sx={{ paddingX: 2 }}>
        <Typography variant={'h6'} component={'h1'} sx={{ flexGrow: 1 }}>
          Notebook
        </Typography>
        <IconButton
          aria-label={'More options'}
          aria-haspopup={'menu'}
          onClick={(event) => setOverflowAnchor(event.currentTarget)}
        >
          <MoreVert />
        </IconButton>
        <Menu
          anchorEl={overflowAnchor}
          open={!!overflowAnchor}
          onClose={() => setOverflowAnchor(null)}
        >
          {props.onImportClicked && (
            <MenuItem
              onClick={() => {
                setOverflowAnchor(null);
                props.onImportClicked();
              }}
            >
              <ListItemIcon>
                <FileUpload fontSize={'small'} />
              </ListItemIcon>
              <ListItemText>Import lyrics</ListItemText>
            </MenuItem>
          )}
          {props.onExportClicked && (
            <MenuItem
              // There has to be something to export.
              disabled={props.entries.length === 0}
              onClick={() => {
                setOverflowAnchor(null);
                props.onExportClicked();
              }}
            >
              <ListItemIcon>
                <FileDownload fontSize={'small'} />
              </ListItemIcon>
              <ListItemText>Export all lyrics</ListItemText>
            </MenuItem>
          )}
          <MenuItem
            onClick={() => {
              setOverflowAnchor(null);
              props.onPreferencesClicked();
            }}
          >
            <ListItemIcon>
              <Settings fontSize={'small'} />
            </ListItemIcon>
            <ListItemText>Settings</ListItemText>
          </MenuItem>
        </Menu>
      </Toolbar>

      {entries.length === 0 ? (
        <Box sx={{ padding: 4, textAlign: 'center', flexGrow: 1 }}>
          <Typography color={'text.secondary'}>
            {props.entries.length === 0
              ? 'No lyrics yet. Tap + to write your first.'
              : `No lyrics match "${search.trim()}".`}
          </Typography>
        </Box>
      ) : (
        <List
          sx={{
            overflowY: 'auto',
            flexGrow: 1,
            paddingX: 2,
            paddingTop: 0,
            // Room to scroll the last cards out from under the search bar.
            paddingBottom: `${SEARCH_BAR_HEIGHT}px`,
            gap: 1,
            // Cards stack in one column in the small layout, and fill the
            // width with as many columns as fit in the large layout.
            ...(isSmallLayout
              ? { display: 'flex', flexDirection: 'column' }
              : {
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
                  // Cards clip their overflow, which lets auto rows shrink
                  // them to nothing when they don't all fit. Size rows to the
                  // cards so the list scrolls instead.
                  gridAutoRows: 'max-content',
                  alignContent: 'start',
                }),
          }}
        >
          {entries.map((entry) => (
            <LibraryRow
              key={entry.id}
              entry={entry}
              onOpen={() => props.onOpenClicked(entry.id)}
              onMenu={(position) => setRowMenu({ position, entry })}
            />
          ))}
        </List>
      )}

      {/* Laid over the bottom of the list, which scrolls underneath it. */}
      <Box
        sx={(theme) => ({
          display: 'flex',
          alignItems: 'center',
          gap: 2,
          padding: 2,
          height: SEARCH_BAR_HEIGHT,
          boxSizing: 'border-box',
          position: 'absolute',
          bottom: 0,
          left: theme.spacing(isSmallLayout ? 1 : 6),
          right: theme.spacing(isSmallLayout ? 1 : 6),
          // Only the field and button take the pointer, so the list can
          // still be clicked and scrolled between and around them.
          pointerEvents: 'none',
          '& > *': { pointerEvents: 'auto' },
        })}
      >
        <TextField
          type={'search'}
          size={'small'}
          fullWidth
          placeholder={'Search'}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          // Opaque, so the cards scrolling under it don't show through.
          sx={{
            '& .MuiInputBase-root': { backgroundColor: 'background.default' },
          }}
          slotProps={{
            htmlInput: { 'aria-label': 'Search lyrics' },
            input: {
              startAdornment: (
                <InputAdornment position={'start'}>
                  <Search />
                </InputAdornment>
              ),
              endAdornment: search ? (
                <InputAdornment position={'end'}>
                  <IconButton
                    size={'small'}
                    aria-label={'Clear search'}
                    onClick={() => setSearch('')}
                  >
                    <Clear fontSize={'small'} />
                  </IconButton>
                </InputAdornment>
              ) : undefined,
            },
          }}
        />
        <Fab
          color={'primary'}
          size={'medium'}
          aria-label={'New lyrics'}
          onClick={props.onNewClicked}
          // Don't let the search field squeeze the button below its width.
          sx={{ flexShrink: 0 }}
        >
          <Add />
        </Fab>
      </Box>

      <Menu
        anchorReference={'anchorPosition'}
        anchorPosition={rowMenu?.position}
        open={!!rowMenu}
        onClose={() => setRowMenu(null)}
      >
        <MenuItem
          onClick={() => {
            const entry = rowMenu.entry;
            setRowMenu(null);
            setRenameValue(entry.hasCustomName ? entry.name : '');
            setRenaming(entry);
          }}
        >
          <ListItemIcon>
            <Edit fontSize={'small'} />
          </ListItemIcon>
          <ListItemText>Rename</ListItemText>
        </MenuItem>
        <MenuItem
          onClick={() => {
            const entry = rowMenu.entry;
            setRowMenu(null);
            setDeleting(entry);
          }}
        >
          <ListItemIcon>
            <Delete fontSize={'small'} />
          </ListItemIcon>
          <ListItemText>Delete</ListItemText>
        </MenuItem>
      </Menu>

      <Dialog open={!!renaming} onClose={() => setRenaming(null)}>
        <DialogTitle>Rename lyrics</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            fullWidth
            margin={'dense'}
            label={'Name'}
            placeholder={renaming?.name}
            helperText={'Leave empty to use the first line of the lyrics.'}
            value={renameValue}
            onChange={(event) => setRenameValue(event.target.value)}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRenaming(null)}>Cancel</Button>
          <Button
            onClick={() => {
              props.onRenameConfirmed(renaming.id, renameValue);
              setRenaming(null);
            }}
          >
            Rename
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!deleting} onClose={() => setDeleting(null)}>
        <DialogTitle>Delete lyrics?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            &quot;{deleting?.name}&quot; will be permanently deleted.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleting(null)}>Cancel</Button>
          <Button
            color={'error'}
            onClick={() => {
              props.onDeleteConfirmed(deleting.id);
              setDeleting(null);
            }}
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
