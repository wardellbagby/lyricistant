export interface DiffLine {
  type: 'same' | 'removed' | 'added';
  line: string;
}

/**
 * Diff two lists of lines by their longest common subsequence. Within each run
 * of changes, removed lines come before added lines.
 */
export const diffLines = (source: string[], result: string[]): DiffLine[] => {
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

  const oldLines = source.slice(prefix, source.length - suffix);
  const newLines = result.slice(prefix, result.length - suffix);

  // lcs[i][j] is the length of the longest common subsequence of
  // oldLines[i..] and newLines[j..].
  const lcs: number[][] = Array.from({ length: oldLines.length + 1 }, () =>
    new Array<number>(newLines.length + 1).fill(0),
  );
  for (let i = oldLines.length - 1; i >= 0; i--) {
    for (let j = newLines.length - 1; j >= 0; j--) {
      lcs[i][j] =
        oldLines[i] === newLines[j]
          ? lcs[i + 1][j + 1] + 1
          : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }

  const lines: DiffLine[] = source
    .slice(0, prefix)
    .map((line) => ({ type: 'same', line }));

  let removed: DiffLine[] = [];
  let added: DiffLine[] = [];
  const flushChanges = () => {
    lines.push(...removed, ...added);
    removed = [];
    added = [];
  };

  let i = 0;
  let j = 0;
  while (i < oldLines.length || j < newLines.length) {
    if (
      i < oldLines.length &&
      j < newLines.length &&
      oldLines[i] === newLines[j]
    ) {
      flushChanges();
      lines.push({ type: 'same', line: oldLines[i] });
      i++;
      j++;
    } else if (
      j >= newLines.length ||
      (i < oldLines.length && lcs[i + 1][j] >= lcs[i][j + 1])
    ) {
      removed.push({ type: 'removed', line: oldLines[i] });
      i++;
    } else {
      added.push({ type: 'added', line: newLines[j] });
      j++;
    }
  }
  flushChanges();

  lines.push(
    ...source
      .slice(source.length - suffix)
      .map((line): DiffLine => ({ type: 'same', line })),
  );

  return lines;
};
