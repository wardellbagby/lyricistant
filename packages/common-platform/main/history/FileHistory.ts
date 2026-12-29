import {
  Chunk,
  ParsedHistoryData,
} from '@lyricistant/common/history/ParsedHistoryData';
import { Logger } from '@lyricistant/common/Logger';
import {
  Change,
  FileDataExtension,
  HistoryData,
  onVersion,
  VersionedExtensionData,
} from '@lyricistant/common-platform/files/extensions/FileDataExtension';
import {
  isHistoryData,
  isHistoryDataV1,
} from '@lyricistant/common-platform/files/extensions/FileDataExtension.guard';
import { levenshteinDistance } from '@lyricistant/common-platform/history/EditDistance';
import { createChunks } from '@lyricistant/common-platform/history/ChunkCreation';
import { diffLines } from '@lyricistant/common-platform/history/LineDiff';
import { Clock } from '@lyricistant/common-platform/time/Clock';
import { MED_WITH_SECONDS } from '@lyricistant/common-platform/time/Formats';
import type { patch_obj } from 'diff-match-patch';

const CURRENT_VERSION = 2;

/** @deprecated Used for the V1 version of File History. Use {@link HistoryData} instead. */
export interface HistoryDataV1 {
  time: string;
  patches: patch_obj[];
}
export class FileHistory implements FileDataExtension<'history'> {
  private static readonly MAX_DELTA_SIZE = 100;
  private static readonly MIN_WORDS_CHANGED_FOR_NEW_AUTOSAVE_ENTRY = 30;
  private static readonly MIN_WORDS_CHANGED_FOR_TIMED_AUTOSAVE_ENTRY = 10;
  private static readonly AUTOSAVE_ENTRY_INTERVAL_MS = 300_000;
  public key = 'history' as const;

  private delta: HistoryData[] = [];
  private lastKnownLyrics = '';
  private autosaveEntry: { startMs: number; previousLyrics: string } | null =
    null;

  public constructor(
    private clock: Clock,
    private logger: Logger,
  ) {}

  public onBeforeSerialization = (
    lyrics: string,
    { isAutosave = false }: { isAutosave?: boolean } = {},
  ) => {
    if (isAutosave) {
      this.addAutosave(lyrics);
    } else {
      this.add(lyrics);
    }
  };

  public serialize = async (): Promise<VersionedExtensionData<'history'>> => ({
    version: CURRENT_VERSION,
    data: this.delta,
  });

  public deserialize = async (extensionData: unknown) => {
    const delta = await this.loadFromSerialized(extensionData);

    this.reset();
    this.delta = delta;
    this.lastKnownLyrics = this.getParsedHistory();
  };

  public reset = () => {
    this.lastKnownLyrics = '';
    this.delta = [];
    this.autosaveEntry = null;
  };

  public isNonEmptyHistory = async (extensionData: unknown): Promise<boolean> =>
    (await this.loadFromSerialized(extensionData)).length > 0;

  public add = (lyrics: string) => {
    if (lyrics.trim() === this.lastKnownLyrics || lyrics.trim().length === 0) {
      return;
    }
    this.autosaveEntry = null;
    this.push(lyrics);
  };

  /**
   * Like {@link add}, but keeps updating the latest entry until the lyrics have
   * changed enough from the entry before it. That's a lot of words at once, or
   * a few words once the latest entry is a few minutes old.
   */
  public addAutosave = (lyrics: string) => {
    if (lyrics.trim() === this.lastKnownLyrics || lyrics.trim().length === 0) {
      return;
    }
    const nowMs = this.clock.now().toMillis();
    if (
      !this.autosaveEntry ||
      this.isMeaningfulChange(this.autosaveEntry, lyrics, nowMs)
    ) {
      const previousLyrics = this.lastKnownLyrics;
      this.push(lyrics);
      this.autosaveEntry = { startMs: nowMs, previousLyrics };
      return;
    }

    this.delta.pop();
    this.lastKnownLyrics = this.autosaveEntry.previousLyrics;
    if (lyrics.trim() === this.lastKnownLyrics) {
      this.autosaveEntry = null;
      return;
    }
    this.push(lyrics);
  };

  private isMeaningfulChange = (
    entry: { startMs: number; previousLyrics: string },
    lyrics: string,
    nowMs: number,
  ): boolean => {
    const words = (text: string) => text.split(/\s+/).filter(Boolean);
    const distance = levenshteinDistance(
      words(entry.previousLyrics),
      words(lyrics),
      FileHistory.MIN_WORDS_CHANGED_FOR_NEW_AUTOSAVE_ENTRY,
    );
    return (
      distance >= FileHistory.MIN_WORDS_CHANGED_FOR_NEW_AUTOSAVE_ENTRY ||
      (distance >= FileHistory.MIN_WORDS_CHANGED_FOR_TIMED_AUTOSAVE_ENTRY &&
        nowMs - entry.startMs >= FileHistory.AUTOSAVE_ENTRY_INTERVAL_MS)
    );
  };

  private push = (lyrics: string) => {
    this.logger.verbose('Adding file history', {
      new: lyrics,
      old: this.lastKnownLyrics,
    });

    const changes = this.createChanges(this.lastKnownLyrics, lyrics);
    this.delta.push({
      changes,
      time: this.clock.now().formatIso(),
    });

    if (this.delta.length > FileHistory.MAX_DELTA_SIZE) {
      const first = this.applyChanges('', this.delta[0].changes);
      const second = this.applyChanges(first, this.delta[1].changes);
      const newChanges = this.createChanges('', second);
      this.delta.splice(0, 2, {
        changes: newChanges,
        time: this.delta[1].time,
      });
    }
    this.lastKnownLyrics = lyrics;
  };

  public getIncrementalParsedHistory = (options?: {
    /**
     * Whether to include chunk generation, which can be very expensive.
     * {@link base} will be used to compare all chunks against when showing changes.
     */
    includeChunks?: { base: string };
  }): ParsedHistoryData[] => {
    let last = '';

    return this.delta
      .map((data) => {
        const text = this.applyChanges(last, data.changes);
        let chunks: Chunk[];
        if (options?.includeChunks) {
          chunks = createChunks(options.includeChunks.base, text);
        } else {
          chunks = [];
        }
        last = text;

        const instant = this.clock.fromIso(data.time);
        return {
          time: instant.formatLocal(MED_WITH_SECONDS),
          timestamp: instant.toMillis(),
          text,
          chunks,
        };
      })
      .reverse();
  };

  public getParsedHistory = (): string => {
    if (this.lastKnownLyrics.length > 0) {
      return this.lastKnownLyrics;
    }

    const incrementalHistory = this.getIncrementalParsedHistory();
    this.lastKnownLyrics = incrementalHistory[0]?.text?.trim() ?? '';

    return this.lastKnownLyrics;
  };

  private loadFromSerialized = async (
    extensionData: unknown,
  ): Promise<HistoryData[]> =>
    await onVersion(extensionData, this.logger, {
      1: async (data) => this.migrateV1ToV2(await this.loadV1(data)),
      2: (data) => this.loadV2(data),
      invalid: (): HistoryData[] => [],
    });

  private loadV1 = async (data: unknown): Promise<HistoryDataV1[]> => {
    if (typeof data !== 'string') {
      this.logger.warn('Invalid history data', data);
      return [];
    }

    if (data.trim().length === 0) {
      return [];
    }

    // V1 included an extra unnecessary JSON stringify.
    const historyDataV1: unknown = JSON.parse(data);
    if (
      Array.isArray(historyDataV1) &&
      historyDataV1.every((datum) => isHistoryDataV1(datum))
    ) {
      return historyDataV1;
    } else {
      this.logger.warn('Invalid history data', historyDataV1);
      return [];
    }
  };

  private loadV2 = async (data: unknown): Promise<HistoryData[]> => {
    if (
      !Array.isArray(data) ||
      !data.every((datum) => {
        return isHistoryData(datum);
      })
    ) {
      this.logger.warn('Failed to successfully parse file history', data);
      return [];
    }

    return data;
  };

  private migrateV1ToV2 = async (
    data: HistoryDataV1[],
  ): Promise<HistoryData[]> => {
    let last = '';

    // Use an async import, so we don't have to pay the cost of loading this in
    // when people no longer have V1 File History.
    const DiffMatchPatch = (await import('diff-match-patch')).default
      .diff_match_patch;

    const differ = new DiffMatchPatch();
    return data.map((historyData) => {
      const newText = differ.patch_apply(historyData.patches, last)[0];
      const changes = this.createChanges(last, newText);

      const result = {
        time: historyData.time,
        changes,
      };
      last = newText;
      return result;
    });
  };

  /**
   * Given a source and an expected result, create a list of {@link Change}
   * objects that can be given to {@link applyChanges} along with the same source
   * to get the same result.
   *
   * @param source The starting point.
   * @param result The string that will be recreated when the returned changes
   *   are applied.
   */
  private createChanges = (source: string, result: string): Change[] => {
    const diff = diffLines(source.split('\n'), result.split('\n'));
    const changes: Change[] = [];
    // Removals leave a placeholder behind in applyChanges, so a line number
    // keeps counting removed lines and only shifts for added ones.
    let line = 0;
    let index = 0;

    while (index < diff.length) {
      if (diff[index].type === 'same') {
        line++;
        index++;
        continue;
      }

      let removedCount = 0;
      while (diff[index]?.type === 'removed') {
        removedCount++;
        index++;
      }
      const added: string[] = [];
      while (diff[index]?.type === 'added') {
        added.push(diff[index].line);
        index++;
      }

      const modifiedCount = Math.min(removedCount, added.length);
      for (let i = 0; i < modifiedCount; i++) {
        changes.push({ type: 0, line: line++, value: added[i] });
      }
      for (let i = modifiedCount; i < removedCount; i++) {
        changes.push({ type: -1, line: line++ });
      }
      for (let i = modifiedCount; i < added.length; i++) {
        changes.push({ type: 1, line: line++, value: added[i] });
      }
    }

    return changes;
  };

  private applyChanges = (source: string, changes: Change[]): string => {
    const sourceLines = source.split('\n');

    changes.forEach((change) => {
      if (change.type === 1) {
        if (
          change.line < sourceLines.length &&
          sourceLines[change.line] == null
        ) {
          // Instead of unnecessarily resizing the array, just replace any nulls
          // in the same line with the added value.
          sourceLines[change.line] = change.value;
        } else {
          // Add the line to the source by shifting the array down to make room.
          sourceLines.splice(change.line, 0, change.value);
        }
      } else {
        // For removals and modifications, we change the line directly. Removals
        // are marked as null instead of forcing an array resize; it'll be
        // removed later.
        sourceLines[change.line] = change.type === 0 ? change.value : null;
      }
    });

    return sourceLines.filter((line) => typeof line === 'string').join('\n');
  };
}
