const MARKDOWN_LINK_PATTERN =
  /^[ \t]*\/\/[ \t]*\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)[ \t]*\r?$/;
const BARE_LINK_PATTERN = /^[ \t]*\/\/[ \t]*(https?:\/\/\S+)[ \t]*\r?$/;

/** The title given to a header link when the user doesn't choose one. */
export const DEFAULT_HEADER_LINK_LABEL = 'Instrumental';

export interface HeaderLink {
  /** The link text, which may be empty. */
  label: string;
  url: string;
}

/**
 * @param line The first line of some lyrics.
 * @returns The link if the line is a comment containing nothing but a link,
 * either a markdown one, like `// [Instrumental](https://example.com)`, or a
 * bare one, like `// https://example.com`. A bare link has no title, the same
 * as a markdown link with empty text.
 */
export const parseHeaderLink = (line: string): HeaderLink | undefined => {
  const markdown = MARKDOWN_LINK_PATTERN.exec(line);
  if (markdown) {
    return { label: markdown[1], url: markdown[2] };
  }
  const bare = BARE_LINK_PATTERN.exec(line);
  return bare ? { label: '', url: bare[1] } : undefined;
};

const firstLineOf = (lyrics: string) => {
  const newline = lyrics.indexOf('\n');
  return newline === -1 ? lyrics : lyrics.slice(0, newline);
};

/** The header link on the first line of the lyrics, if there is one. */
export const getHeaderLink = (lyrics: string): HeaderLink | undefined =>
  parseHeaderLink(firstLineOf(lyrics));

/** Lyrics with the header link comment (only ever the first line) removed. */
export const stripHeaderLink = (lyrics: string): string => {
  const first = firstLineOf(lyrics);
  return parseHeaderLink(first) ? lyrics.slice(first.length) : lyrics;
};

/**
 * @param input A URL typed by a user. A missing scheme is assumed to be https.
 * @returns A URL that is safe to put in a header link, or undefined if the
 * input isn't an http(s) URL.
 */
export const normalizeLinkUrl = (input: string): string | undefined => {
  const trimmed = input.trim();
  if (!trimmed) {
    return undefined;
  }
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  return /^https?:\/\/[^\s/?#]+\S*$/i.test(withScheme)
    ? withScheme.replace(/\(/g, '%28').replace(/\)/g, '%29')
    : undefined;
};

/** Writes a header link as the comment that holds it in the lyrics. */
export const formatHeaderLink = ({ label, url }: HeaderLink): string => {
  const safeLabel = label.replace(/[[\]\r\n]/g, ' ').trim();
  return `// [${safeLabel || DEFAULT_HEADER_LINK_LABEL}](${url})`;
};

/**
 * @returns The lyrics with the link as their first line, replacing the lyrics'
 * existing header link if they have one.
 */
export const setHeaderLink = (lyrics: string, link: HeaderLink): string =>
  `${formatHeaderLink(link)}${
    getHeaderLink(lyrics)
      ? lyrics.slice(firstLineOf(lyrics).length)
      : `\n${lyrics}`
  }`;
