import expect from 'expect';
import { toLoggableArguments } from '@lyricistant/common/LogArguments';

describe('toLoggableArguments', () => {
  it('summarizes long arrays', () => {
    const entries = Array.from({ length: 3000 }, (_, index) => ({ index }));

    expect(toLoggableArguments(['query', entries])).toEqual([
      'query',
      '[3000 items]',
    ]);
  });

  it('summarizes binary data, even inside of an object', () => {
    const audio = { name: 'Demo.mp3', data: new ArrayBuffer(2048) };

    expect(
      toLoggableArguments([new Uint8Array(16), audio, new ArrayBuffer(8)]),
    ).toEqual([
      '[16 bytes]',
      { name: 'Demo.mp3', data: '[2048 bytes]' },
      '[8 bytes]',
    ]);
  });

  it('keeps everything else as it is', () => {
    const short = [1, 2, 3];
    const object = { a: 1 };

    expect(toLoggableArguments([short, object, 'text', 4, null])).toEqual([
      short,
      object,
      'text',
      4,
      null,
    ]);
  });
});
