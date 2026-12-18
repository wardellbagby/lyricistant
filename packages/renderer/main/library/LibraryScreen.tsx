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
import { Box, Fade, Slide, useMediaQuery } from '@mui/material';
import { useSnackbar } from 'notistack';
import React, { useState } from 'react';

interface LibraryScreenProps {
  /**
   * The editor, which is shown instead of the library whenever the library
   * isn't showing. It's kept mounted while hidden so its state is preserved.
   */
  children?: React.ReactNode;
}

const ENTER_MS = 300;
const EXIT_MS = 250;

/**
 * Shows the notebook (the library of lyrics) as a full-screen page in place of the editor.
 *
 * It's visible at launch (when there are lyrics to list) and whenever the platform sends the library (i.e., in
 * response to the user going back to the list), and hides as soon as the
 * platform opens a file into the editor. Only the editor is ever shown when the
 * user has chosen to keep their lyrics in files instead of the notebook. Switching between the two animates:
 * the editor slides in over the library, and slides back out to reveal it.
 */
export const LibraryScreen: React.FC<LibraryScreenProps> = ({ children }) => {
  const [entries, setEntries] = useState<LibraryEntry[]>([]);
  const [isShowing, setShowing] = useState<boolean | null>(null);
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
      >
        {/* While hidden, nothing in the editor can be focused or clicked. */}
        <Box
          sx={{ ...layer, paddingBottom: SAFE_AREA_BOTTOM }}
          inert={!isEditorShowing}
        >
          {children}
        </Box>
      </Slide>
    </Box>
  );
};
