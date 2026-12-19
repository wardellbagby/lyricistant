import { LibraryEntry } from '@lyricistant/common/files/LibraryEntry';
import { LibrarySearchResult } from '@lyricistant/common/files/LibrarySearchResult';
import {
  DEFAULT_LYRICS_TITLE,
  getLyricsPreview,
  getLyricsTitle,
} from '@lyricistant/common/files/LibraryTitles';
import { ExtensionData } from '@lyricistant/common-platform/files/extensions/FileDataExtension';
import {
  FileData,
  SerializedExtensions,
} from '@lyricistant/common-platform/files/Files';
import {
  SearchableLyrics,
  searchLyrics,
  toSearchableLyrics,
} from '@lyricistant/common-platform/files/LibrarySearch';
import JSZip from 'jszip';

/**
 * The version number of .lyrics files. Increment on incompatible changes to the
 * file schema.
 */
const LYRICISTANT_FILE_VERSION = 1;
const LYRICS_V1_FILE = 'lyrics.txt';
const EXTENSIONS_FOLDER = 'extensions';
const VERSION_FILE = 'version.json';
const NAME_FILE = 'name.txt';

interface VersioningData {
  version: number;
  createdWith: string;
}

/**
 * Does the CPU-heavy work of lyrics: zipping and unzipping `.lyrics` files, and
 * indexing and searching what's in them.
 *
 * Everything in it takes and returns plain data, so that an implementation can
 * live behind a worker (see {@link InThreadLyricsCodec}) without anything else
 * knowing the difference. That's what keeps the UI responsive when thousands of
 * lyrics are imported on platforms where the rest of the platform shares a
 * thread with the UI.
 */
export interface LyricsCodec {
  /** @returns The lyrics in the bytes of a `.lyrics` file. */
  decode(data: ArrayBuffer): Promise<FileData>;

  /** @returns The bytes of a `.lyrics` file containing the lyrics. */
  encode(data: FileData): Promise<ArrayBuffer>;

  /**
   * Prepares lyrics to be found by {@link search}, replacing any that were
   * indexed under the same id.
   *
   * @param data The bytes of the lyrics' file. If they're missing or corrupt,
   * the lyrics are still indexed (so they can be seen and deleted), as empty.
   * @returns What to list for the lyrics.
   */
  index(
    id: string,
    lastModified: number,
    data: ArrayBuffer | undefined,
  ): Promise<LibraryEntry>;

  /** Forgets lyrics that were indexed, so that they're no longer found. */
  unindex(ids: string[]): Promise<void>;

  /**
   * Searches everything that was indexed.
   *
   * @see searchLyrics for how lyrics are matched and ranked.
   */
  search(query: string): Promise<LibrarySearchResult[]>;
}

/**
 * A {@link LyricsCodec} that does its work on whichever thread it's called
 * from. It's what runs inside of a worker, and anywhere that's already in one.
 */
export class InThreadLyricsCodec implements LyricsCodec {
  private indexed = new Map<string, SearchableLyrics>();

  public decode = (data: ArrayBuffer): Promise<FileData> =>
    this.decodeArchive(data, true);

  /**
   * @param withExtensions Whether to read extensions too. They're skipped when
   *   only the lyrics are needed, since some (like attached audio) can be big.
   */
  private decodeArchive = async (
    data: ArrayBuffer,
    withExtensions: boolean,
  ): Promise<FileData> => {
    const archive = await new JSZip().loadAsync(data);

    const { version, createdWith }: VersioningData = JSON.parse(
      await archive.file(VERSION_FILE).async('string'),
    );

    if (!version || version <= 0) {
      throw new Error('This file is incompatible with Lyricistant.');
    }

    if (version === 1) {
      return loadV1(archive, withExtensions);
    }

    throw new Error(
      `This file is not compatible with this version of Lyricistant. Try using version ${createdWith}`,
    );
  };

  public encode = async (file: FileData): Promise<ArrayBuffer> => {
    const version: VersioningData = {
      version: LYRICISTANT_FILE_VERSION,
      createdWith: process.env.APP_VERSION,
    };
    const archive = new JSZip();

    archive
      .file(LYRICS_V1_FILE, file.lyrics)
      .file(VERSION_FILE, JSON.stringify(version));

    if (file.name) {
      archive.file(NAME_FILE, file.name);
    }

    const extensions = archive.folder(EXTENSIONS_FOLDER);
    Object.keys(file.extensions ?? {})
      .filter((value) => value !== 'lyrics')
      .forEach((key: keyof ExtensionData) => {
        extensions.file(`${key}.dat`, file.extensions?.[key]);
      });

    return archive.generateAsync({ type: 'arraybuffer' });
  };

  public index = async (
    id: string,
    lastModified: number,
    data: ArrayBuffer | undefined,
  ): Promise<LibraryEntry> => {
    let searchable: SearchableLyrics;
    try {
      const { lyrics, name } = await this.decodeArchive(data, false);
      const hasCustomName = !!name?.trim();
      searchable = toSearchableLyrics(
        {
          id,
          lastModified,
          name: getLyricsTitle(lyrics, name),
          hasCustomName,
          firstLine: getLyricsPreview(lyrics, hasCustomName),
        },
        lyrics,
      );
    } catch {
      // A corrupt file should still be listed (and deletable).
      searchable = toSearchableLyrics(
        {
          id,
          lastModified,
          name: DEFAULT_LYRICS_TITLE,
          hasCustomName: false,
          firstLine: '',
        },
        '',
      );
    }
    this.indexed.set(id, searchable);
    return searchable.entry;
  };

  public unindex = async (ids: string[]): Promise<void> => {
    ids.forEach((id) => this.indexed.delete(id));
  };

  public search = async (query: string): Promise<LibrarySearchResult[]> =>
    searchLyrics(query, [...this.indexed.values()]);
}

const loadV1 = async (
  archive: JSZip,
  withExtensions: boolean,
): Promise<FileData> => {
  const fileData: FileData = {
    lyrics: (await archive.file(LYRICS_V1_FILE).async('string')) ?? '',
  };

  const extensions: SerializedExtensions = {};
  const extensionDataFiles = withExtensions
    ? archive.folder(EXTENSIONS_FOLDER).filter(() => true)
    : [];
  for (const file of extensionDataFiles) {
    const name = file.name
      .replace(`${EXTENSIONS_FOLDER}/`, '')
      .replace('.dat', '');
    extensions[name] = await file.async('arraybuffer');
  }

  const name = (await archive.file(NAME_FILE)?.async('string'))?.trim();

  return {
    extensions,
    ...(name ? { name } : {}),
    ...fileData,
  };
};
