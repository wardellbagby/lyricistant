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
});
