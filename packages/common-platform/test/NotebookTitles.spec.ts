import { expect } from '@jest/globals';
import {
  firstNonEmptyLines,
  getLyricsPreview,
  getLyricsTitle,
} from '@lyricistant/common/files/NotebookTitles';

describe('Notebook titles', () => {
  it('finds the first non-empty lines, trimmed', () => {
    expect(firstNonEmptyLines('\n  one  \r\n\n two\nthree', 2)).toEqual([
      'one',
      'two',
    ]);
    expect(firstNonEmptyLines('  \n', 2)).toEqual([]);
  });

  describe('title', () => {
    it('prefers the name', () => {
      expect(getLyricsTitle('Some line', '  Mine ')).toBe('Mine');
    });

    it('uses the first line when there is no name', () => {
      expect(getLyricsTitle('\nSome line\nOther')).toBe('Some line');
      expect(getLyricsTitle('Some line', '   ')).toBe('Some line');
    });

    it('is Untitled for empty lyrics with no name', () => {
      expect(getLyricsTitle(' \n')).toBe('Untitled');
    });
  });

  describe('preview', () => {
    it('shows the first line when the user chose the title', () => {
      expect(getLyricsPreview('One\nTwo', true)).toBe('One');
    });

    it('shows the second line when the first line is the title', () => {
      expect(getLyricsPreview('One\n\nTwo\nThree', false)).toBe('Two');
    });

    it('is empty when there is nothing to show', () => {
      expect(getLyricsPreview('One', false)).toBe('');
      expect(getLyricsPreview('', true)).toBe('');
    });
  });

  describe('header link', () => {
    it('ignores a link-only comment on the first line', () => {
      const lyrics = '// [Song](https://example.com/song)\nTitle\nNext';
      expect(getLyricsTitle(lyrics)).toBe('Title');
      expect(getLyricsPreview(lyrics, false)).toBe('Next');
    });

    it('keeps link comments that are not on the first line', () => {
      const lyrics = 'Title\n// [Song](https://example.com/song)';
      expect(getLyricsPreview(lyrics, false)).toBe(
        '// [Song](https://example.com/song)',
      );
    });

    it('ignores a bare url comment on the first line', () => {
      expect(getLyricsTitle('// https://example.com\nTitle')).toBe('Title');
    });

    it('keeps first line comments that have more than a link', () => {
      expect(getLyricsTitle('// see https://example.com')).toBe(
        '// see https://example.com',
      );
    });
  });
});
