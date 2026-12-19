import { MessageChannel } from 'worker_threads';
import {
  decodeAudioAttachment,
  encodeAudioAttachment,
} from '@lyricistant/common-platform/audio/AudioAttachmentExtension';
import {
  InThreadLyricsCodec,
  LyricsCodec,
} from '@lyricistant/common-platform/files/LyricsCodec';
import { expose, wrap } from 'comlink';
import nodeEndpoint from 'comlink/dist/umd/node-adapter';

interface Created {
  codec: LyricsCodec;
  close?: () => void;
}

const contractTests = (name: string, create: () => Created) =>
  describe(name, () => {
    let codec: LyricsCodec;
    let close: Created['close'];
    beforeEach(() => {
      ({ codec, close } = create());
    });
    afterEach(() => close?.());

    it('round-trips lyrics, their name and their extensions', async () => {
      const extension = new TextEncoder().encode('ext').buffer;

      const decoded = await codec.decode(
        await codec.encode({
          lyrics: 'hello\nworld',
          name: 'My song',
          extensions: { history: extension },
        }),
      );

      expect(decoded.lyrics).toBe('hello\nworld');
      expect(decoded.name).toBe('My song');
      expect(new Uint8Array(decoded.extensions.history)).toEqual(
        new Uint8Array(extension),
      );
    });

    it('round-trips attached audio alongside the other extensions', async () => {
      const history = new TextEncoder().encode('history').buffer;
      const song = {
        name: 'Demo.mp3',
        mimeType: 'audio/mpeg',
        data: new Uint8Array([0, 255, 3, 128]).buffer,
      };

      const decoded = await codec.decode(
        await codec.encode({
          lyrics: 'hello',
          extensions: { history, audio: encodeAudioAttachment(song) },
        }),
      );

      expect(decodeAudioAttachment(decoded.extensions.audio)).toEqual(song);
      expect(new Uint8Array(decoded.extensions.history)).toEqual(
        new Uint8Array(history),
      );
    });

    it('indexes lyrics that have audio attached', async () => {
      const data = await codec.encode({
        lyrics: 'With audio',
        extensions: {
          audio: encodeAudioAttachment({
            name: 'Demo.wav',
            mimeType: 'audio/wav',
            data: new Uint8Array(1024).buffer,
          }),
        },
      });

      expect(await codec.index('b.lyrics', 1, data)).toMatchObject({
        name: 'With audio',
      });
    });

    it('rejects bytes that are not a .lyrics file', async () => {
      await expect(
        codec.decode(new TextEncoder().encode('nope').buffer),
      ).rejects.toBeDefined();
    });

    it('indexes lyrics so they can be searched, and forgets them', async () => {
      const data = await codec.encode({ lyrics: 'Title\nsome sweet words' });
      const entry = await codec.index('a.lyrics', 5, data);
      expect(entry).toMatchObject({
        id: 'a.lyrics',
        lastModified: 5,
        name: 'Title',
      });

      const results = await codec.search('sweet');
      expect(results.map((it) => it.entry.id)).toEqual(['a.lyrics']);

      await codec.unindex(['a.lyrics']);
      expect(await codec.search('sweet')).toEqual([]);
    });

    it('still indexes lyrics that are missing or corrupt', async () => {
      const corrupt = new TextEncoder().encode('nope').buffer;

      expect(await codec.index('a.lyrics', 1, corrupt)).toMatchObject({
        id: 'a.lyrics',
        firstLine: '',
      });
      expect(await codec.index('b.lyrics', 2, undefined)).toMatchObject({
        id: 'b.lyrics',
      });
    });
  });

contractTests('InThreadLyricsCodec', () => ({
  codec: new InThreadLyricsCodec(),
}));

// What a worker does, minus the worker: everything crosses a message channel,
// so anything that can't be structured-cloned would fail here.
contractTests('LyricsCodec through Comlink', () => {
  const { port1, port2 } = new MessageChannel();
  expose(new InThreadLyricsCodec(), nodeEndpoint(port1));
  return {
    codec: wrap<LyricsCodec>(nodeEndpoint(port2)),
    close: () => {
      port1.close();
      port2.close();
    },
  };
});
