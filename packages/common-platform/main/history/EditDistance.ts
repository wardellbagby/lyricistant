/**
 * The Levenshtein distance between two lists: the fewest insertions, deletions
 * and substitutions of a single item needed to turn {@link source} into
 * {@link result}.
 *
 * @param maxDistance Distances of at least this much are all reported as this
 *   much. Callers that only need to know whether the lists are far apart get a
 *   cost that grows linearly with their length, instead of quadratically.
 */
export const levenshteinDistance = <T>(
  source: T[],
  result: T[],
  maxDistance = Infinity,
): number => {
  // Items shared at either end never need an edit, so skip them. Most edits are
  // local, which keeps the table below small even for long lyrics.
  let prefix = 0;
  while (
    prefix < source.length &&
    prefix < result.length &&
    source[prefix] === result[prefix]
  ) {
    prefix++;
  }

  let suffix = 0;
  while (
    suffix < source.length - prefix &&
    suffix < result.length - prefix &&
    source[source.length - 1 - suffix] === result[result.length - 1 - suffix]
  ) {
    suffix++;
  }

  const a = source.slice(prefix, source.length - suffix);
  const b = result.slice(prefix, result.length - suffix);
  // Nothing to compare against, or lengths so different that the distance is
  // already at the cap: every remaining item is an insertion or deletion.
  if (
    a.length === 0 ||
    b.length === 0 ||
    Math.abs(a.length - b.length) >= maxDistance
  ) {
    return Math.min(Math.max(a.length, b.length), maxDistance);
  }

  // Any path that costs less than maxDistance strays less than maxDistance
  // columns from the diagonal, so cells farther out are never computed and
  // count as maxDistance.
  const band = Number.isFinite(maxDistance) ? maxDistance - 1 : b.length;

  // Only the previous row of the usual full table is ever read, so keep just
  // that. previous[j] is the distance between the first i - 1 items of a and
  // the first j items of b.
  let previous = Array.from({ length: b.length + 1 }, (_, j) =>
    Math.min(j, maxDistance),
  );
  let current = new Array<number>(b.length + 1).fill(maxDistance);
  for (let i = 1; i <= a.length; i++) {
    const from = Math.max(1, i - band);
    const to = Math.min(b.length, i + band);
    current[from - 1] = from === 1 ? Math.min(i, maxDistance) : maxDistance;
    for (let j = from; j <= to; j++) {
      // Deleting a[i - 1], inserting b[j - 1], or substituting one for the other
      // (free when they already match).
      current[j] = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
        maxDistance,
      );
    }
    [previous, current] = [current, previous];
  }
  return previous[b.length];
};
