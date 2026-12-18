import { StorageMode } from '@lyricistant/common/preferences/PreferencesData';
import { LibraryEntry } from '@lyricistant/common/files/LibraryEntry';
import { useNavigation } from '@lyricistant/renderer/app/Navigation';
import {
  LibraryList,
  SAFE_AREA_BOTTOM,
} from '@lyricistant/renderer/library/LibraryList';
import {
  useChannel,
  useChannelData,
} from '@lyricistant/renderer/platform/useChannel';
import {
  Box,
  CircularProgress,
  Fade,
  Slide,
  useMediaQuery,
} from '@mui/material';
import { useSnackbar } from 'notistack';
import { useDelayedFlag } from '@lyricistant/renderer/library/useDelayedFlag';
import React, { createContext, useContext, useState } from 'react';

const LeaveEditorContext = createContext<() => void>(() => undefined);

/**
 * @returns A function that tells the {@link LibraryScreen} the user is
 * leaving the editor for the library, so that it stops taking input while the
 * platform gets the library ready.
 */
export const useLeaveEditor = () => useContext(LeaveEditorContext);

interface LibraryScreenProps {
  /**
   * The editor, which is shown instead of the library whenever the library
   * isn't showing. It's kept mounted while hidden so its state is preserved.
   */
  children?: React.ReactNode;
}

const ENTER_MS = 300;
const EXIT_MS = 250;
/** How long leaving the editor can take before it says it's working on it. */
const LEAVING_PROGRESS_DELAY_MS = 400;

/**
 * Shows the notebook (the library of lyrics) as a full-screen page in place of the editor.
 *
 * It's visible at launch (when there are lyrics to list) and whenever the platform sends the library (i.e., in
 * response to the user going back to the list), and hides as soon as the
 * platform opens a file into the editor. Only the editor is ever shown when the
 * user has chosen to keep their lyrics in files instead of the notebook. Switching between the two animates:
 * the editor slides in over the library, and slides back out to reveal it.
 * Once it has, the platform is told, so that it can reset the hidden editor.
 */
export const LibraryScreen: React.FC<LibraryScreenProps> = ({ children }) => {
  const [entries, setEntries] = useState<LibraryEntry[]>([]);
  const [isShowing, setShowing] = useState<boolean | null>(null);
  // From when the user asks for the library until it's shown. Anything typed in
  // the meantime would come after the lyrics were saved for the last time.
  const [isLeaving, setLeaving] = useState(false);
  // It slides away with the editor, so it needn't stay up for any minimum.
  const isLeavingSlowly = useDelayedFlag(
    isLeaving,
    LEAVING_PROGRESS_DELAY_MS,
    0,
  );
  const navigate = useNavigation();
  const [preferences] = useChannelData('prefs-updated');
  const [uiConfig] = useChannelData('ui-config');
  const [syncStatus] = useChannelData('library-sync-status');
  const { enqueueSnackbar } = useSnackbar();
  // Until the preferences arrive, assume the default.
  const isNotebook =
    uiConfig?.showNotebook !== false &&
    preferences?.storageMode !== StorageMode.Files;
  const isLibraryShowing = isShowing === true && isNotebook;
  // Until the platform says which to show, show neither, so that the notebook
  // doesn't flash by when the app launches straight into new lyrics.
  const isEditorShowing = isShowing === false || !isNotebook;
  const prefersReducedMotion = useMediaQuery(
    '(prefers-reduced-motion: reduce)',
  );
  const timeout = prefersReducedMotion ? 0 : { enter: ENTER_MS, exit: EXIT_MS };

  useChannel('library-listed', (newEntries) => {
    setEntries(newEntries);
    setShowing(true);
    setLeaving(false);
  });
  useChannel('library-import-ended', (imported, failed) => {
    const lyrics = (count: number) =>
      `${count} ${count === 1 ? 'lyric' : 'lyrics'}`;
    if (imported === 0) {
      enqueueSnackbar("Couldn't import any lyrics.", { variant: 'error' });
    } else if (failed > 0) {
      enqueueSnackbar(
        `Imported ${lyrics(imported)}. ${failed} couldn't be imported.`,
        { variant: 'warning' },
      );
    } else {
      enqueueSnackbar(`Imported ${lyrics(imported)}.`, { variant: 'success' });
    }
  });
  useChannel('library-export-ended', (exported) => {
    if (exported == null) {
      enqueueSnackbar("Couldn't export your lyrics.", { variant: 'error' });
    } else {
      enqueueSnackbar(
        `Exported ${exported} ${exported === 1 ? 'lyric' : 'lyrics'}.`,
        { variant: 'success' },
      );
    }
  });
  useChannel('library-delete-all-ended', (deleted) => {
    if (deleted == null) {
      enqueueSnackbar("Couldn't delete all of your lyrics.", {
        variant: 'error',
      });
    } else if (deleted === 0) {
      enqueueSnackbar('There are no lyrics in the notebook to delete.');
    } else {
      enqueueSnackbar(
        `Deleted ${deleted} ${deleted === 1 ? 'lyric' : 'lyrics'}.`,
        { variant: 'success' },
      );
    }
  });
  useChannel('file-opened', (error) => {
    setLeaving(false);
    if (!error) {
      setShowing(false);
    }
  });

  const layer = {
    position: 'absolute',
    inset: 0,
    display: 'flex',
    flexDirection: 'column',
    backgroundColor: 'background.default',
  } as const;

  return (
    <Box
      sx={{
        position: 'relative',
        flex: '1 1 auto',
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        // Reach down past the app's bottom safe area padding, so the notebook
        // scrolls under the home indicator. The editor keeps clear of it.
        marginBottom: `calc(-1 * ${SAFE_AREA_BOTTOM})`,
        // The hidden editor is moved off to the side rather than unmounted.
        // Clip it instead of hiding the overflow: an overflow: hidden box can
        // still be scrolled, and the browser scrolls it to bring something
        // focused in the editor back into view, sliding the notebook away.
        overflow: 'hidden',
        '@supports (overflow: clip)': { overflow: 'clip' },
      }}
    >
      <Fade
        in={isLibraryShowing}
        appear={false}
        timeout={timeout}
        unmountOnExit
      >
        <Box sx={layer}>
          <LibraryList
            entries={entries}
            onNewClicked={() => platformDelegate.send('library-new-attempt')}
            onOpenClicked={(id) =>
              platformDelegate.send('library-open-attempt', id)
            }
            onRenameConfirmed={(id, name) =>
              platformDelegate.send('library-rename-attempt', id, name)
            }
            onDeleteConfirmed={(id) =>
              platformDelegate.send('library-delete-attempt', id)
            }
            onPreferencesClicked={() => navigate('/preferences')}
            onExportClicked={
              // Saving needs file support, just like opening does.
              uiConfig?.showOpen
                ? () => platformDelegate.send('library-export-attempt')
                : undefined
            }
            onDeleteAllClicked={() =>
              platformDelegate.send('library-delete-all-attempt')
            }
            syncStatus={syncStatus}
            onSyncClicked={() => platformDelegate.send('library-sync-attempt')}
            onImportClicked={
              uiConfig?.showImport
                ? () => platformDelegate.send('library-import-attempt')
                : undefined
            }
          />
        </Box>
      </Fade>
      <Slide
        in={isEditorShowing}
        direction={'left'}
        appear={false}
        timeout={timeout}
        // The platform resets the editor once it's out of sight, rather than
        // while it's still sliding away.
        onExited={() => platformDelegate.send('library-shown')}
      >
        {/* While hidden, nothing in the editor can be focused or clicked. */}
        <Box sx={{ ...layer, paddingBottom: SAFE_AREA_BOTTOM }}>
          <Box
            sx={{ ...layer, paddingBottom: 'inherit' }}
            inert={!isEditorShowing || isLeaving}
          >
            <LeaveEditorContext.Provider value={() => setLeaving(true)}>
              {children}
            </LeaveEditorContext.Provider>
          </Box>
          <Fade in={isLeavingSlowly} unmountOnExit>
            <Box
              sx={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                pointerEvents: 'none',
              }}
            >
              <CircularProgress aria-label={'Opening the notebook'} />
            </Box>
          </Fade>
        </Box>
      </Slide>
    </Box>
  );
};
