import expect from 'expect';
import { createChunks } from '@lyricistant/common-platform/history/ChunkCreation';

const render = (source: string, result: string) =>
  createChunks(source, result).map((chunk) =>
    chunk.lines.map((line) => `${line.type} ${line.line}`),
  );

describe('Chunk creation', () => {
  it('shows an inserted line without touching the lines around it', () => {
    expect(render('a\nb\nc\nd\ne', 'a\nX\nb\nc\nd\ne')).toEqual([
      ['context a', 'new X', 'context b', 'context c'],
    ]);
  });

  it('shows a removed line without re-adding the rest of the file', () => {
    expect(render('a\nb\nc\nd\ne\nf\ng', 'a\nc\nd\ne\nf\ng')).toEqual([
      ['context a', 'old b', 'context c', 'context d'],
    ]);
  });

  it('shows a modified line as old then new', () => {
    expect(render('a\nb\nc\nd\ne', 'a\nb\nX\nd\ne')).toEqual([
      [
        'context a',
        'context b',
        'old c',
        'new X',
        'context d',
        'context e',
        'context End of lyrics',
      ],
    ]);
  });

  it('keeps the context of later chunks aligned after an insertion', () => {
    expect(
      render('a\nb\nc\nd\ne\nf\ng\nh\ni', 'a\nX\nb\nc\nd\ne\nf\nY\ng\nh\ni'),
    ).toEqual([
      ['context a', 'new X', 'context b', 'context c'],
      ['context e', 'context f', 'new Y', 'context g', 'context h'],
    ]);
  });

  it('shows lines added at the end of the file', () => {
    expect(render('a\nb', 'a\nb\n\nc')).toEqual([
      [
        'context a',
        'context b',
        'new Empty line',
        'new c',
        'context End of lyrics',
      ],
    ]);
  });

  it('shows when nothing changed', () => {
    expect(render('a\nb', 'a\nb')).toEqual([
      ['context Same as your current lyrics'],
    ]);
  });
});
