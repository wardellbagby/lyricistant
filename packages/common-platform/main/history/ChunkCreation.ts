import {
  Chunk,
  ChunkLine,
} from '@lyricistant/common/history/ParsedHistoryData';
import { diffLines } from '@lyricistant/common-platform/history/LineDiff';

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
  const lines = diffLines(source.split('\n'), result.split('\n')).map(
    ({ type, line }) =>
      chunkLine(
        type === 'same' ? 'context' : type === 'removed' ? 'old' : 'new',
        line,
      ),
  );
  const changedIndices = lines
    .map((line, index) => (line.type === 'context' ? -1 : index))
    .filter((index) => index >= 0);

  if (changedIndices.length === 0) {
    return [
      {
        lines: [
          {
            type: 'context',
            line: 'Same as your current lyrics',
            control: true,
          },
        ],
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
        line: 'End of lyrics',
        control: true,
      });
    }
    return { lines: chunkLines };
  });
};

const chunkLine = (type: ChunkLine['type'], line: string): ChunkLine =>
  line.length === 0
    ? { type, line: 'Empty line', control: true }
    : { type, line, control: false };
