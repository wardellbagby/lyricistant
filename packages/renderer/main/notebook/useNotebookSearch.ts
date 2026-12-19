import { NotebookEntry } from '@lyricistant/common/files/NotebookEntry';
import { NotebookSearchResult } from '@lyricistant/common/files/NotebookSearchResult';
import { useDelayedFlag } from '@lyricistant/renderer/notebook/useDelayedFlag';
import { useChannel } from '@lyricistant/renderer/platform/useChannel';
import { useEffect, useRef, useState } from 'react';

/**
 * How long a search has to take before the user is told it's loading. Only big
 * libraries should ever take this long.
 */
const LOADING_DELAY_MS = 250;
/** Once loading is shown, the least time it's shown for, so it never flickers. */
const LOADING_MINIMUM_MS = 500;

export interface NotebookSearch {
  /** What's being searched for. */
  query: string;
  /**
   * Searches for something new. Stable, so it can be handed to memoized
   * components. Doesn't wait for the user to stop typing: that's up to the
   * caller.
   */
  setQuery: (query: string) => void;
  /**
   * The lyrics that matched, best first, or null when nothing has been searched
   * for. Until results for a new query come back, these are the results for
   * the one before.
   */
  results: NotebookSearchResult[] | null;
  /**
   * Whether to show that the search is loading. Only true once a search has
   * gone unanswered for a little while, and then stays true for at least a
   * little while.
   */
  isLoading: boolean;
}

/**
 * Searches the notebook on the platform as the user types, which matches
 * against the full text of every lyric rather than only what's in the list.
 *
 * @param entries The notebook's entries. Whenever they change (e.g., lyrics were
 * renamed, deleted, or synced), the search is run again so the results stay
 * current.
 */
export const useNotebookSearch = (entries: NotebookEntry[]): NotebookSearch => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<NotebookSearchResult[] | null>(null);
  // Whether a search has been sent, and results for the current query haven't
  // come back yet. Stays true when a new query comes in before they do.
  const [isWaiting, setWaiting] = useState(false);
  const trimmed = query.trim();
  // Read by the channel listener, which is only registered once.
  const currentQuery = useRef(trimmed);
  currentQuery.current = trimmed;

  useChannel('notebook-searched', (searched, newResults) => {
    // Results can come back after the user has typed something else.
    if (searched === currentQuery.current) {
      setResults(newResults);
      setWaiting(false);
    }
  });

  useEffect(() => {
    if (!trimmed) {
      setResults(null);
      setWaiting(false);
      return;
    }
    setWaiting(true);
    platformDelegate.send('notebook-search-attempt', trimmed);
  }, [trimmed, entries]);

  const isLoading = useDelayedFlag(
    isWaiting,
    LOADING_DELAY_MS,
    LOADING_MINIMUM_MS,
  );

  return { query, setQuery, results: trimmed ? results : null, isLoading };
};
