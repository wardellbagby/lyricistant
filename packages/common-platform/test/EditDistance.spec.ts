import { levenshteinDistance } from '@lyricistant/common-platform/history/EditDistance';

describe('levenshteinDistance', () => {
  const split = (text: string) => text.split(' ').filter(Boolean);

  it.each([
    ['', '', 0],
    ['a b c', 'a b c', 0],
    ['', 'a b', 2],
    ['a b c', '', 3],
    ['a b c', 'a x c', 1],
    ['a b c', 'a c', 1],
    ['kitten sitting on', 'sitting kitten on', 2],
    ['a b c d e', 'x b c d y', 2],
  ])('measures %j -> %j as %i', (source, result, expected) => {
    expect(levenshteinDistance(split(source), split(result))).toBe(expected);
  });

  describe('with a maximum distance', () => {
    const reference = (a: string[], b: string[]): number => {
      let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
      for (let i = 1; i <= a.length; i++) {
        const current = [i];
        for (let j = 1; j <= b.length; j++) {
          current[j] = Math.min(
            previous[j] + 1,
            current[j - 1] + 1,
            previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
          );
        }
        previous = current;
      }
      return previous[b.length];
    };

    it('reports distances at or past the maximum as the maximum', () => {
      expect(levenshteinDistance(split('a b c d'), split('w x y z'), 3)).toBe(
        3,
      );
      expect(levenshteinDistance(split(''), split('a b c d e'), 3)).toBe(3);
    });

    it('is exact below the maximum', () => {
      expect(levenshteinDistance(split('a b c d'), split('a x c y'), 3)).toBe(
        2,
      );
    });

    it('matches the full calculation on random lists', () => {
      let seed = 42;
      const random = (n: number) => {
        seed = (seed * 1664525 + 1013904223) % 4294967296;
        return seed % n;
      };
      const list = () =>
        Array.from({ length: random(25) }, () => `${random(4)}`);

      for (let run = 0; run < 500; run++) {
        const a = list();
        const b = list();
        const max = 1 + random(12);

        expect(levenshteinDistance(a, b, max)).toBe(
          Math.min(reference(a, b), max),
        );
      }
    });
  });
});
