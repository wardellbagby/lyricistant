export interface ChunkLine {
  type: 'old' | 'new' | 'context';
  line: string;
  /** Whether this line represents a "control character", like end of file. */
  control?: boolean;
}

/** A visual representation of a group of line-based changes to a file. */
export interface Chunk {
  lines: ChunkLine[];
}
export interface ParsedHistoryData {
  time: string;
  /** When this version was saved, in milliseconds since the epoch. */
  timestamp: number;
  text: string;
  chunks: Chunk[];
}
