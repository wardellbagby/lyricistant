import expect from 'expect';
import { NotebookEntry } from '@lyricistant/common/files/NotebookEntry';
import {
  HighlightedText,
  TextRange,
} from '@lyricistant/common/files/NotebookSearchResult';
import {
  searchLyrics,
  toSearchableLyrics,
  toSearchTerms,
} from '@lyricistant/common-platform/files/NotebookSearch';

const lyric = (
  id: string,
  name: string,
  lyrics: string,
  options: { hasCustomName?: boolean; lastModified?: number } = {},
) => {
  const entry: NotebookEntry = {
    id,
    name,
    hasCustomName: options.hasCustomName ?? true,
    lastModified: options.lastModified ?? 0,
    firstLine: '',
  };
  return toSearchableLyrics(entry, lyrics);
};

/** @returns The highlighted parts of the text, to make assertions readable. */
const marked = (text: string, highlights: TextRange[]) =>
  highlights.map(({ start, end }) => text.slice(start, end));
const markedSnippet = (snippet: HighlightedText) =>
  marked(snippet.text, snippet.highlights);

describe('Notebook search', () => {
  it('splits queries into distinct, folded words', () => {
    expect(toSearchTerms('  Rock-N-Roll  rock ')).toEqual([
      'rock',
      'n',
      'roll',
    ]);
    expect(toSearchTerms(" ' - ")).toEqual([]);
  });

  it('finds nothing for an empty query', () => {
    expect(searchLyrics('  ', [lyric('a', 'Song', 'words')])).toEqual([]);
  });

  it('matches the full text of the lyrics, not only the first lines', () => {
    const results = searchLyrics('verse', [
      lyric('a', 'Song', 'Intro\nChorus\n\nSecond verse here'),
      lyric('b', 'Other', 'Nothing to see'),
    ]);

    expect(results.map(({ entry }) => entry.id)).toEqual(['a']);
    expect(results[0].snippet.text).toBe('Second verse here');
    expect(markedSnippet(results[0].snippet)).toEqual(['verse']);
  });

  it('ignores case, accents and apostrophes', () => {
    const lyrics = [lyric('a', 'Song', "Don't stop at the CAFÉ")];

    expect(searchLyrics('dont', lyrics)).toHaveLength(1);
    expect(searchLyrics("don't", lyrics)).toHaveLength(1);
    expect(searchLyrics('cafe', lyrics)).toHaveLength(1);
    expect(markedSnippet(searchLyrics('dont cafe', lyrics)[0].snippet)).toEqual(
      ["Don't", 'CAFÉ'],
    );
  });

  it('treats other punctuation as spaces', () => {
    const lyrics = [lyric('a', 'Song', 'rock n roll all night')];

    expect(searchLyrics('rock-n-roll', lyrics)).toHaveLength(1);
  });

  it('needs every word, but in any order and anywhere', () => {
    const lyrics = [lyric('a', 'Midnight', 'the city sleeps\nthe rain falls')];

    expect(searchLyrics('rain midnight', lyrics)).toHaveLength(1);
    expect(searchLyrics('rain snow', lyrics)).toHaveLength(0);
  });

  it('ranks title matches first, then partial title matches, then recency', () => {
    const results = searchLyrics('rain city', [
      lyric('lyrics-only-new', 'Song', 'rain in the city', { lastModified: 4 }),
      lyric('partial-title', 'Rain', 'the city', { lastModified: 1 }),
      lyric('lyrics-only-old', 'Tune', 'city rain', { lastModified: 2 }),
      lyric('full-title', 'City of Rain', 'words', { lastModified: 0 }),
    ]);

    expect(results.map(({ entry }) => entry.id)).toEqual([
      'full-title',
      'partial-title',
      'lyrics-only-new',
      'lyrics-only-old',
    ]);
  });

  it('highlights the title', () => {
    const [result] = searchLyrics('rain', [lyric('a', 'Purple Rain', '')]);

    expect(marked('Purple Rain', result.titleHighlights)).toEqual(['Rain']);
    expect(result.snippet).toBeNull();
  });

  it('picks the line with the most of the words as the snippet', () => {
    const [result] = searchLyrics('rain city', [
      lyric('a', 'Song', 'rain\nthe city\nrain on the city\ncity'),
    ]);

    expect(result.snippet.text).toBe('rain on the city');
  });

  it('does not repeat a title that comes from the first line as the snippet', () => {
    const [result] = searchLyrics('hello', [
      lyric('a', 'Hello there', 'Hello there\nsecond line', {
        hasCustomName: false,
      }),
    ]);

    expect(marked('Hello there', result.titleHighlights)).toEqual(['Hello']);
    expect(result.snippet).toBeNull();
  });

  it('merges overlapping matches into one highlight', () => {
    const [result] = searchLyrics('love lovely', [
      lyric('a', 'Song', 'so lovely'),
    ]);

    expect(markedSnippet(result.snippet)).toEqual(['lovely']);
  });

  it('cuts long lines so that the match is visible', () => {
    const line = `${'word '.repeat(30)}needle at the end`;
    const [result] = searchLyrics('needle', [lyric('a', 'Song', line)]);

    expect(result.snippet.text.startsWith('…')).toBe(true);
    expect(result.snippet.text.length).toBeLessThan(line.length);
    expect(markedSnippet(result.snippet)).toEqual(['needle']);
  });

  it('highlights correctly around characters made of two units', () => {
    const [result] = searchLyrics('fire', [lyric('a', 'Song', '🔥 fire 🔥')]);

    expect(markedSnippet(result.snippet)).toEqual(['fire']);
  });
});
