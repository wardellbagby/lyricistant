import { NotebookEntry } from '@lyricistant/common/files/NotebookEntry';

/** A span of text, from `start` (inclusive) to `end` (exclusive). */
export interface TextRange {
  start: number;
  end: number;
}

/** A piece of text, along with the parts of it that matched a search. */
export interface HighlightedText {
  text: string;
  /** The parts that matched, in order, never overlapping. */
  highlights: TextRange[];
}

/** A set of lyrics in the notebook that matched what the user searched for. */
export interface NotebookSearchResult {
  entry: NotebookEntry;
  /** The parts of {@link NotebookEntry.name} that matched. */
  titleHighlights: TextRange[];
  /**
   * The line of the lyrics that best matched, or null if only the title did.
   * It's never the line that's already being used as the title.
   */
  snippet: HighlightedText | null;
}
