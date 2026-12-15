import expect from 'expect';
import { PlatformFile } from '@lyricistant/common/files/PlatformFile';
import { TextFileHandler } from '@lyricistant/common-platform/files/handlers/TextFileHandler';
import { LyricistantFileHandler } from '@lyricistant/common-platform/files/handlers/LyricistantFileHandler';
import { InThreadLyricsCodec } from '@lyricistant/common-platform/files/LyricsCodec';

const encoder = new TextEncoder();
const handlers = () => [
  new LyricistantFileHandler(new InThreadLyricsCodec()),
  new TextFileHandler({
    stringToBuffer: (input) => encoder.encode(input).buffer,
    bufferToString: (input) => new TextDecoder().decode(input),
  }),
];

describe('file handlers', () => {
  // iOS gives a file no path when it can't make a bookmark for it, e.g., under
  // Mac Catalyst's sandbox.
  it('still pick the text handler for a .txt file that has no path', () => {
    const file = {
      metadata: { name: 'My Song.txt' },
      data: encoder.encode('hello').buffer,
    } as PlatformFile;

    expect(handlers().find((it) => it.canHandle(file))?.extension).toBe('txt');
  });

  it('still pick the text handler for a .txt file that has no name', () => {
    const file: PlatformFile = {
      metadata: { path: '/Songs/My Song.txt' },
      data: encoder.encode('hello').buffer,
    };

    expect(handlers().find((it) => it.canHandle(file))?.extension).toBe('txt');
  });

  it('do not pick a handler for a file with neither', () => {
    const file = {
      metadata: {},
      data: encoder.encode('hello').buffer,
    } as PlatformFile;

    expect(handlers().find((it) => it.canHandle(file))).toBeUndefined();
  });
});
