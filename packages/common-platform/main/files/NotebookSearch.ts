import { NotebookEntry } from '@lyricistant/common/files/NotebookEntry';
import {
  HighlightedText,
  NotebookSearchResult,
  TextRange,
} from '@lyricistant/common/files/NotebookSearchResult';

/**
 * Text folded into the form that searches match against, along with where each
 * folded character came from in the original, so that matches can be
 * highlighted in what the user actually sees.
 */
export interface FoldedText {
  original: string;
  folded: string;
  /** For each UTF-16 unit of `folded`, where its character starts in `original`. */
  starts: number[];
  /** For each UTF-16 unit of `folded`, where its character ends in `original`. */
  ends: number[];
}

/** Lyrics prepared ahead of time so that searching them is quick. */
export interface SearchableLyrics {
  entry: NotebookEntry;
  title: FoldedText;
  /** Every non-empty line of the lyrics, trimmed. */
  lines: FoldedText[];
}

// Dropped entirely, so that "dont" finds "don't" and "rock n roll" finds
// "rock 'n' roll".
const APOSTROPHE = /['`‘’ʼ]/u;
const WORD_CHARACTER = /[\p{L}\p{N}]/u;
const MARKS = /\p{M}/gu;

/** How many characters of context to keep before a match in a snippet. */
const SNIPPET_LEAD = 30;
/** The longest a snippet can be, like a preview line. */
const MAX_SNIPPET_LENGTH = 200;

/**
 * Folds text so that searches are forgiving: ignores case and accents (so
 * "cafe" finds "Café"), drops apostrophes, and turns any other punctuation into
 * spaces (so "rock-n-roll" finds "rock n roll").
 */
export const foldText = (original: string): FoldedText => {
  let folded = '';
  const starts: number[] = [];
  const ends: number[] = [];
  for (let i = 0; i < original.length;) {
    const character = String.fromCodePoint(original.codePointAt(i));
    const end = i + character.length;
    if (!APOSTROPHE.test(character)) {
      // Lowercase first: some characters only decompose into a letter and a
      // mark once lowercased (e.g., "İ").
      const pieces = character
        .toLowerCase()
        .normalize('NFKD')
        .replace(MARKS, '');
      for (const piece of pieces) {
        const out = WORD_CHARACTER.test(piece) ? piece : ' ';
        for (let unit = 0; unit < out.length; unit++) {
          folded += out[unit];
          starts.push(i);
          ends.push(end);
        }
      }
    }
    i = end;
  }
  return { original, folded, starts, ends };
};

/** @returns The distinct words in a query, folded the same way as the lyrics. */
export const toSearchTerms = (query: string): string[] => [
  ...new Set(foldText(query).folded.split(' ').filter(Boolean)),
];

/** Prepares lyrics to be searched with {@link searchLyrics}. */
export const toSearchableLyrics = (
  entry: NotebookEntry,
  lyrics: string,
): SearchableLyrics => ({
  entry,
  title: foldText(entry.name),
  lines: lyrics
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map(foldText),
});

/** @returns Where the terms appear in the original text, merged and in order. */
const findHighlights = (text: FoldedText, terms: string[]): TextRange[] => {
  const ranges: TextRange[] = [];
  for (const term of terms) {
    for (
      let index = text.folded.indexOf(term);
      index !== -1;
      index = text.folded.indexOf(term, index + term.length)
    ) {
      ranges.push({
        start: text.starts[index],
        end: text.ends[index + term.length - 1],
      });
    }
  }
  ranges.sort((a, b) => a.start - b.start || a.end - b.end);

  const merged: TextRange[] = [];
  for (const range of ranges) {
    const last = merged[merged.length - 1];
    if (last && range.start <= last.end) {
      last.end = Math.max(last.end, range.end);
    } else {
      merged.push({ ...range });
    }
  }
  return merged;
};

/**
 * Highlights the terms in a line. A long line is cut to start a little before
 * the first match, so the match is visible even though the end of the line is
 * cut off when it's shown.
 */
const toSnippet = (line: FoldedText, terms: string[]): HighlightedText => {
  const highlights = findHighlights(line, terms);
  let text = line.original;
  // How far the original text has moved to the left in the snippet.
  let shift = 0;

  const firstMatch = highlights[0]?.start ?? 0;
  if (firstMatch > SNIPPET_LEAD + 10) {
    let cut = firstMatch - SNIPPET_LEAD;
    // Start at the beginning of a word, rather than halfway through one.
    const space = text.indexOf(' ', cut);
    if (space !== -1 && space < firstMatch) {
      cut = space + 1;
    } else if (/[\udc00-\udfff]/.test(text[cut])) {
      // Never split an emoji or other character made of two units.
      cut++;
    }
    text = `…${text.slice(cut)}`;
    shift = cut - 1;
  }
  text = text.slice(0, MAX_SNIPPET_LENGTH);

  return {
    text,
    highlights: highlights
      .map(({ start, end }) => ({
        start: start - shift,
        end: Math.min(end - shift, text.length),
      }))
      .filter(({ start, end }) => start < end),
  };
};

/**
 * Searches lyrics for every word in a query, in any order, in the title or
 * anywhere in the lyrics.
 *
 * Results are ranked by where they matched: lyrics whose title has every word
 * first, then those whose title has some of them, then those that only matched
 * in the lyrics. Within each of those, the most recently modified come first,
 * just like the notebook.
 *
 * @returns The lyrics that matched, best first. Nothing if the query has no
 * words in it.
 */
export const searchLyrics = (
  query: string,
  lyrics: SearchableLyrics[],
): NotebookSearchResult[] => {
  const terms = toSearchTerms(query);
  if (terms.length === 0) {
    return [];
  }

  const ranked: Array<{ result: NotebookSearchResult; rank: number }> = [];
  for (const { entry, title, lines } of lyrics) {
    const termsInTitle = terms.filter((term) => title.folded.includes(term));
    const isEveryTermFound = terms.every(
      (term) =>
        termsInTitle.includes(term) ||
        lines.some((line) => line.folded.includes(term)),
    );
    if (!isEveryTermFound) {
      continue;
    }

    // When the title is derived from the first line, showing that line again
    // as the snippet would only repeat the title.
    const firstSnippetLine = entry.hasCustomName ? 0 : 1;
    let bestLine: FoldedText = null;
    let bestLineTerms = 0;
    lines.slice(firstSnippetLine).forEach((line) => {
      const lineTerms = terms.filter((term) =>
        line.folded.includes(term),
      ).length;
      if (lineTerms > bestLineTerms) {
        bestLine = line;
        bestLineTerms = lineTerms;
      }
    });

    ranked.push({
      result: {
        entry,
        titleHighlights: findHighlights(title, terms),
        snippet: bestLine ? toSnippet(bestLine, terms) : null,
      },
      rank:
        termsInTitle.length === terms.length
          ? 0
          : termsInTitle.length > 0
            ? 1
            : 2,
    });
  }

  return ranked
    .sort(
      (a, b) =>
        a.rank - b.rank ||
        b.result.entry.lastModified - a.result.entry.lastModified,
    )
    .map(({ result }) => result);
};
