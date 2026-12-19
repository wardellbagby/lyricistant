import { NotebookEntry } from '@lyricistant/common/files/NotebookEntry';
import { NotebookSyncStatus } from '@lyricistant/common/files/NotebookSyncStatus';
import { NotebookSearchField } from '@lyricistant/renderer/notebook/NotebookSearchField';
import { useNotebookSearch } from '@lyricistant/renderer/notebook/useNotebookSearch';
import { PressPosition } from '@lyricistant/renderer/notebook/useLongPress';
import {
  NotebookListRow,
  VirtualNotebookList,
} from '@lyricistant/renderer/notebook/VirtualNotebookList';
import {
  Add,
  CheckCircle,
  Delete,
  DeleteForever,
  Edit,
  EditNote,
  FileDownload,
  FileUpload,
  MoreVert,
  Settings,
} from '@mui/icons-material';
import {
  alpha,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Fab,
  Fade,
  IconButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  TextField,
  Toolbar,
  Typography,
  useMediaQuery,
} from '@mui/material';
import { useSmallLayout } from '@lyricistant/renderer/app/useSmallLayout';
import React, { useCallback, useMemo, useRef, useState } from 'react';

/**
 * The height of the search bar laid over the bottom of the list: the small
 * FAB's 40px plus 24px of padding above it.
 */
const SEARCH_BAR_HEIGHT = 64;

/**
 * The space the system UI (e.g., the iPhone's home indicator) takes at the
 * bottom of the screen. The notebook reaches under it, so the list scrolls
 * beneath it, but nothing that can be pressed goes there.
 */
export const SAFE_AREA_BOTTOM = 'env(safe-area-inset-bottom, 0px)';

/**
 * How far the search bar sits from the bottom: right on top of the safe area,
 * so it sits as low as it can, but never closer than 12px to the edge of the
 * screen when there's no safe area.
 */
const SEARCH_BAR_BOTTOM = `max(${SAFE_AREA_BOTTOM}, 12px)`;

/** The props needed to render {@link NotebookList}. */
export interface NotebookListProps {
  /** The entries to show, in the order they should be shown. */
  entries: NotebookEntry[];
  onNewClicked: () => void;
  onOpenClicked: (id: string) => void;
  onRenameConfirmed: (id: string, name: string) => void;
  onDeleteConfirmed: (id: string) => void;
  onPreferencesClicked: () => void;
  /** Called when the user wants to import lyrics from files. Omit to hide it. */
  onImportClicked?: () => void;
  /** Called when the user wants to export every lyric to a zip. Omit to hide it. */
  onExportClicked?: () => void;
  /** Called when the user wants to delete every lyric. The platform confirms first. */
  onDeleteAllClicked: () => void;
  /**
   * Where syncing the notebook stands. A spinner is shown while it's syncing, and
   * a checkmark once it's synced. Nothing is shown if it's omitted, or if the
   * notebook isn't synced.
   */
  syncStatus?: NotebookSyncStatus;
  /** Called when the user presses the checkmark to sync again right now. */
  onSyncClicked?: () => void;
}

/**
 * @returns A function that always calls the latest `callback`, but is itself
 * the same between renders, so it can be handed to memoized components.
 */
const useStableCallback = <Args extends unknown[]>(
  callback: (...args: Args) => void,
): ((...args: Args) => void) => {
  const latest = useRef(callback);
  latest.current = callback;
  return useCallback((...args: Args) => latest.current(...args), []);
};

/**
 * A full-height, vertical list of all of the lyrics in the notebook, showing
 * each one's name, when it was last updated, and its first line as rounded
 * cards. Long pressing a card opens its rename and delete menu. Has a search
 * bar (which searches the full text of the lyrics, showing where each matched)
 * and a new lyrics button along the bottom, and an overflow menu for settings
 * and importing lyrics from files. With no lyrics at all, the list, search bar
 * and new lyrics button give way to one large button to start writing. Only the
 * cards on screen are rendered, so it stays fast with thousands of lyrics.
 */
export const NotebookList: React.FC<NotebookListProps> = (props) => {
  const isEmpty = props.entries.length === 0;
  const [renaming, setRenaming] = useState<NotebookEntry>(null);
  const [renameValue, setRenameValue] = useState('');
  const [deleting, setDeleting] = useState<NotebookEntry>(null);
  const {
    query: search,
    setQuery: setSearch,
    results,
    isLoading,
  } = useNotebookSearch(props.entries);
  const onOpen = useStableCallback(props.onOpenClicked);
  const onMenu = useCallback(
    (entry: NotebookEntry, position: PressPosition) =>
      setRowMenu({ position, entry }),
    [],
  );
  const prefersReducedMotion = useMediaQuery(
    '(prefers-reduced-motion: reduce)',
  );
  const isSmallLayout = useSmallLayout();
  const [isListScrolled, setListScrolled] = useState(false);
  const [overflowAnchor, setOverflowAnchor] = useState<HTMLElement>(null);
  const [rowMenu, setRowMenu] = useState<{
    position: PressPosition;
    entry: NotebookEntry;
  }>(null);

  // Until the first results come back, keep showing everything.
  const rows: NotebookListRow[] = useMemo(
    () =>
      results?.map((match) => ({ entry: match.entry, match })) ??
      props.entries.map((entry) => ({ entry })),
    [results, props.entries],
  );
  const hasList = !isEmpty && rows.length > 0;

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
      {/* Reaches past the side padding so its shadow spans the whole width,
          but pads its content back in to line up with the cards' edges. Once
          the list scrolls, the shadow makes the cards seem to pass under it. */}
      <Toolbar
        sx={(theme) => ({
          marginX: isSmallLayout ? -1 : -6,
          paddingX: isSmallLayout ? 3 : 8,
          position: 'relative',
          zIndex: 1,
          backgroundColor: 'background.default',
          boxShadow: isListScrolled && hasList ? theme.shadows[4] : 'none',
          transition: theme.transitions.create('box-shadow', {
            duration: theme.transitions.duration.short,
          }),
        })}
      >
        <Typography variant={'h6'} component={'h1'} sx={{ flexGrow: 1 }}>
          Notebook
        </Typography>
        {props.syncStatus === 'syncing' && (
          <CircularProgress
            size={20}
            aria-label={'Syncing'}
            sx={{ marginX: 1.5 }}
          />
        )}
        {props.syncStatus === 'synced' && (
          <IconButton
            aria-label={'Synced. Sync again'}
            onClick={props.onSyncClicked}
          >
            <CheckCircle color={'success'} />
          </IconButton>
        )}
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
            // There has to be something to delete.
            disabled={props.entries.length === 0}
            onClick={() => {
              setOverflowAnchor(null);
              props.onDeleteAllClicked();
            }}
            sx={{ color: 'error.main' }}
          >
            <ListItemIcon sx={{ color: 'inherit' }}>
              <DeleteForever fontSize={'small'} />
            </ListItemIcon>
            <ListItemText>Delete all lyrics</ListItemText>
          </MenuItem>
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

      {/* Holds the list, so that the loading screen covers only it. */}
      <Box
        sx={{
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          flex: '1 1 auto',
          minHeight: 0,
        }}
      >
        {isEmpty ? (
          <Box
            sx={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 2,
              padding: 4,
              textAlign: 'center',
              flexGrow: 1,
            }}
          >
            <EditNote sx={{ fontSize: 96, color: 'text.disabled' }} />
            <Typography variant={'h5'} component={'h2'}>
              No lyrics yet
            </Typography>
            <Button
              variant={'contained'}
              size={'large'}
              startIcon={<Add />}
              onClick={props.onNewClicked}
              sx={{
                marginTop: 2,
                paddingX: 4,
                paddingY: 1.5,
                fontSize: '1.1rem',
                borderRadius: 999,
                textTransform: 'none',
              }}
            >
              Start writing
            </Button>
          </Box>
        ) : rows.length === 0 ? (
          <Box sx={{ padding: 4, textAlign: 'center', flexGrow: 1 }}>
            <Typography color={'text.secondary'}>
              {`No lyrics match "${search.trim()}".`}
            </Typography>
          </Box>
        ) : (
          <VirtualNotebookList
            rows={rows}
            isSingleColumn={isSmallLayout}
            scrollResetKey={search.trim()}
            // Room to scroll the last cards out from under the search bar.
            paddingBottom={SEARCH_BAR_HEIGHT}
            bottomInset={SEARCH_BAR_BOTTOM}
            onOpen={onOpen}
            onMenu={onMenu}
            onScrolledChange={setListScrolled}
          />
        )}
        <Fade
          in={isLoading}
          // Fade's default timing, unless the user wants less motion.
          {...(prefersReducedMotion ? { timeout: 0 } : {})}
          unmountOnExit
        >
          <Box
            role={'status'}
            sx={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 2,
              backgroundColor: 'background.default',
              // Centered in what the search bar leaves visible.
              paddingBottom: `calc(${SEARCH_BAR_HEIGHT}px + ${SEARCH_BAR_BOTTOM})`,
            }}
          >
            <CircularProgress aria-label={'Searching'} />
            <Typography color={'text.secondary'}>
              Searching your lyrics…
            </Typography>
          </Box>
        </Fade>
      </Box>

      {/* Laid over the bottom of the list, which scrolls underneath it. With
          nothing to search, the empty state's own button takes its place. */}
      {!isEmpty && (
        <Box
          aria-hidden
          sx={(theme) => {
            const background = theme.palette.background.default;
            return {
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              height: `calc(${SEARCH_BAR_BOTTOM} + ${SEARCH_BAR_HEIGHT}px)`,
              // Fades in toward the bottom, so the cards scrolling under the
              // search bar and the system UI are obscured, but still visible.
              background: `linear-gradient(to top, ${alpha(background, 0.9)}, ${alpha(background, 0)})`,
              pointerEvents: 'none',
            };
          }}
        />
      )}
      {!isEmpty && (
        <Box
          sx={(theme) => ({
            display: 'flex',
            alignItems: 'center',
            gap: 2,
            // More than the cards' 16px, so it's inset from their edges, but
            // none below, where SEARCH_BAR_BOTTOM sets the gap instead.
            padding: 3,
            paddingBottom: 0,
            height: SEARCH_BAR_HEIGHT,
            boxSizing: 'border-box',
            position: 'absolute',
            bottom: SEARCH_BAR_BOTTOM,
            left: theme.spacing(isSmallLayout ? 1 : 6),
            right: theme.spacing(isSmallLayout ? 1 : 6),
            // Only the field and button take the pointer, so the list can
            // still be clicked and scrolled between and around them.
            pointerEvents: 'none',
            '& > *': { pointerEvents: 'auto' },
          })}
        >
          <NotebookSearchField onQueryChange={setSearch} />
          <Fab
            color={'primary'}
            size={'small'}
            aria-label={'New lyrics'}
            onClick={props.onNewClicked}
            // Don't let the search field squeeze the button below its width.
            sx={{ flexShrink: 0 }}
          >
            <Add />
          </Fab>
        </Box>
      )}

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
