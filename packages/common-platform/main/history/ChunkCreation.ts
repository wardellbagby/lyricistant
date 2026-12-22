import {
  Chunk,
  ChunkLine,
} from '@lyricistant/common/history/ParsedHistoryData';

const CONTEXT_SIZE = 2;

/**
 * Create "chunks" of changed lines and context (non-changed lines that are near
 * changed lines) that show how to get from source to result.
 *
 * @param source The text being compared against; its lines are shown as "old".
 * @param result The changed text; its lines are shown as "new".
 * @see Chunk
 */
export const createChunks = (source: string, result: string): Chunk[] => {
  const lines = diffLines(source.split('\n'), result.split('\n'));
  const changedIndices = lines
    .map((line, index) => (line.type === 'context' ? -1 : index))
    .filter((index) => index >= 0);

  if (changedIndices.length === 0) {
    return [
      {
        lines: [{ type: 'context', line: '<< No changes >>', control: true }],
      },
    ];
  }

  const ranges: Array<[number, number]> = [];
  for (const index of changedIndices) {
    const start = Math.max(index - CONTEXT_SIZE, 0);
    const end = Math.min(index + CONTEXT_SIZE, lines.length - 1);
    const last = ranges[ranges.length - 1];
    if (last && start <= last[1] + 1) {
      last[1] = end;
    } else {
      ranges.push([start, end]);
    }
  }

  return ranges.map(([start, end]) => {
    const chunkLines = lines.slice(start, end + 1);
    if (end === lines.length - 1) {
      chunkLines.push({
        type: 'context',
        line: '<< End of file >>',
        control: true,
      });
    }
    return { lines: chunkLines };
  });
};

const diffLines = (source: string[], result: string[]): ChunkLine[] => {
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

  const lines: ChunkLine[] = source
    .slice(0, prefix)
    .map((line) => chunkLine('context', line));

  let removed: ChunkLine[] = [];
  let added: ChunkLine[] = [];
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
      lines.push(chunkLine('context', oldLines[i]));
      i++;
      j++;
    } else if (
      j >= newLines.length ||
      (i < oldLines.length && lcs[i + 1][j] >= lcs[i][j + 1])
    ) {
      removed.push(chunkLine('old', oldLines[i]));
      i++;
    } else {
      added.push(chunkLine('new', newLines[j]));
      j++;
    }
  }
  flushChanges();

  lines.push(
    ...source
      .slice(source.length - suffix)
      .map((line) => chunkLine('context', line)),
  );

  return lines;
};

const chunkLine = (type: ChunkLine['type'], line: string): ChunkLine =>
  line.length === 0
    ? { type, line: '<< Empty line >>', control: true }
    : { type, line, control: false };
