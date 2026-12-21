import { stripHeaderLink } from './HeaderLink';

/** The longest a title or preview line can be before being truncated. */
const MAX_LINE_LENGTH = 200;

/**
 * @param lyrics The lyrics text.
 * @param count The maximum number of lines to return.
 * @returns The first `count` non-empty lines, trimmed and truncated.
 */
export const firstNonEmptyLines = (lyrics: string, count: number): string[] =>
  stripHeaderLink(lyrics)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .slice(0, count)
    .map((line) => line.slice(0, MAX_LINE_LENGTH));

/** The title of lyrics that have no name and nothing written in them yet. */
export const DEFAULT_LYRICS_TITLE = 'Untitled';

/**
 * The title shown for lyrics in the notebook and the editor, in order of
 * preference:
 *
 * 1. The name the user chose (or, for imported lyrics, the name of the file they
 *    came from). A notebook file's own file name is only an id, so it's never
 *    shown.
 * 2. The first non-empty line of the lyrics, like a notes app.
 * 3. "Untitled", for lyrics that are still empty.
 *
 * @param lyrics The lyrics text.
 * @param customName The name of the lyrics, if any.
 */
export const getLyricsTitle = (lyrics: string, customName?: string): string =>
  customName?.trim() ||
  firstNonEmptyLines(lyrics, 1)[0] ||
  DEFAULT_LYRICS_TITLE;

/**
 * The line shown under a title in the notebook. When the title is already the
 * first line, this is the next line, so that the two never repeat each other.
 *
 * @param lyrics The lyrics text.
 * @param hasCustomName Whether the user chose the title.
 */
export const getLyricsPreview = (
  lyrics: string,
  hasCustomName: boolean,
): string => firstNonEmptyLines(lyrics, 2)[hasCustomName ? 0 : 1] ?? '';
