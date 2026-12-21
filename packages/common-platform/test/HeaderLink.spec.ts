import { expect } from '@jest/globals';
import {
  formatHeaderLink,
  getHeaderLink,
  normalizeLinkUrl,
  parseHeaderLink,
  setHeaderLink,
  stripHeaderLink,
} from '@lyricistant/common/files/HeaderLink';

const link = { label: 'Instrumental', url: 'https://example.com/a' };

describe('Header link', () => {
  it('parses a comment that is only a markdown link', () => {
    expect(parseHeaderLink('// [Beat](https://example.com/a)')).toEqual({
      label: 'Beat',
      url: 'https://example.com/a',
    });
  });

  it('parses a bare link as a link with no title', () => {
    expect(parseHeaderLink('// https://example.com/a')).toEqual({
      label: '',
      url: 'https://example.com/a',
    });
    expect(parseHeaderLink('//https://example.com/a  ')).toEqual({
      label: '',
      url: 'https://example.com/a',
    });
    expect(parseHeaderLink('// [](https://example.com/a)')).toEqual({
      label: '',
      url: 'https://example.com/a',
    });
  });

  it('does not parse anything else', () => {
    expect(parseHeaderLink('https://example.com')).toBeUndefined();
    expect(parseHeaderLink('// see https://example.com')).toBeUndefined();
    expect(parseHeaderLink('// https://example.com is it')).toBeUndefined();
    expect(parseHeaderLink('// ftp://example.com')).toBeUndefined();
    expect(parseHeaderLink('[Beat](https://example.com)')).toBeUndefined();
    expect(
      parseHeaderLink('// see [Beat](https://example.com)'),
    ).toBeUndefined();
    expect(parseHeaderLink('// [Beat](ftp://example.com)')).toBeUndefined();
  });

  it('only finds the link on the first line', () => {
    expect(getHeaderLink('// [A](https://a.com)\nHello')).toBeDefined();
    expect(getHeaderLink('Hello\n// [A](https://a.com)')).toBeUndefined();
  });

  it('strips only a first line link', () => {
    expect(stripHeaderLink('// [A](https://a.com)\nHello')).toBe('\nHello');
    expect(stripHeaderLink('Hello\n// [A](https://a.com)')).toBe(
      'Hello\n// [A](https://a.com)',
    );
  });

  it('adds a link above lyrics without one', () => {
    expect(setHeaderLink('Hello', link)).toBe(
      '// [Instrumental](https://example.com/a)\nHello',
    );
    expect(setHeaderLink('', link)).toBe(
      '// [Instrumental](https://example.com/a)\n',
    );
  });

  it('replaces the existing link', () => {
    expect(
      setHeaderLink('// [Old](https://old.com)\nHello', {
        label: 'New',
        url: 'https://new.com',
      }),
    ).toBe('// [New](https://new.com)\nHello');
  });

  it('falls back to the default title and cleans the title up', () => {
    expect(formatHeaderLink({ label: '  ', url: 'https://a.com' })).toBe(
      '// [Instrumental](https://a.com)',
    );
    expect(formatHeaderLink({ label: 'A [B]', url: 'https://a.com' })).toBe(
      '// [A  B](https://a.com)',
    );
  });

  it('normalizes typed URLs', () => {
    expect(normalizeLinkUrl(' example.com/a ')).toBe('https://example.com/a');
    expect(normalizeLinkUrl('http://example.com')).toBe('http://example.com');
    expect(normalizeLinkUrl('localhost:3000')).toBe('https://localhost:3000');
    expect(normalizeLinkUrl('https://a.com/x_(y)')).toBe(
      'https://a.com/x_%28y%29',
    );
    expect(normalizeLinkUrl('')).toBeUndefined();
    expect(normalizeLinkUrl('ftp://example.com')).toBeUndefined();
    expect(normalizeLinkUrl('not a url')).toBeUndefined();
  });
});
