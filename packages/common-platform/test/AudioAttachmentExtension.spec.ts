import expect from 'expect';
import {
  AudioAttachmentExtension,
  decodeAudioAttachment,
  encodeAudioAttachment,
} from '@lyricistant/common-platform/audio/AudioAttachmentExtension';
import { mock } from 'jest-mock-extended';

const bytes = (...values: number[]) => new Uint8Array(values).buffer;

describe('Audio attachment extension', () => {
  const song = {
    name: 'Démo — take 2.wav',
    mimeType: 'audio/wav',
    data: bytes(0, 1, 2, 250, 251, 255),
  };
  let extension: AudioAttachmentExtension;

  beforeEach(() => {
    extension = new AudioAttachmentExtension(mock());
  });

  it('encodes audio so that it decodes back to the same audio', () => {
    expect(decodeAudioAttachment(encodeAudioAttachment(song))).toEqual(song);
  });

  it('keeps the audio bytes untouched after its header', () => {
    const encoded = new Uint8Array(encodeAudioAttachment(song));
    const headerLength = new DataView(encoded.buffer).getUint32(0);

    expect(Array.from(encoded.slice(4 + headerLength))).toEqual([
      0, 1, 2, 250, 251, 255,
    ]);
    expect(
      JSON.parse(new TextDecoder().decode(encoded.slice(4, 4 + headerLength))),
    ).toEqual({ version: 1, name: song.name, mimeType: song.mimeType });
  });

  it('refuses data that is not audio', () => {
    expect(() => decodeAudioAttachment(bytes(1, 2))).toThrow();
    expect(() => decodeAudioAttachment(bytes(0, 0, 0, 200, 1))).toThrow();
    const notAHeader = new TextEncoder().encode('{"version":1}');
    const data = new Uint8Array(4 + notAHeader.length);
    new DataView(data.buffer).setUint32(0, notAHeader.length);
    data.set(notAHeader, 4);
    expect(() => decodeAudioAttachment(data.buffer)).toThrow();
  });

  it('saves nothing when no audio is attached', async () => {
    expect(await extension.serialize()).toBeNull();

    extension.attach(song);
    extension.detach();

    expect(await extension.serialize()).toBeNull();
  });

  it('saves the attached audio', async () => {
    extension.attach(song);

    expect(decodeAudioAttachment(await extension.serialize())).toEqual(song);
  });

  it('restores audio that it saved', async () => {
    extension.attach(song);
    const saved = await extension.serialize();
    extension.reset();

    await extension.deserialize(saved);

    expect(extension.get()).toEqual({ ...song, id: expect.any(String) });
  });

  it('restores to no audio when the saved audio is unreadable', async () => {
    extension.attach(song);

    await extension.deserialize(bytes(9, 9, 9, 9, 9));

    expect(extension.get()).toBeNull();
  });

  it('gives each attached audio a different id', () => {
    extension.attach(song);
    const first = extension.get().id;
    extension.attach(song);

    expect(extension.get().id).not.toEqual(first);
  });

  it('says whether the user changed the audio', async () => {
    const listener = jest.fn();
    extension.addChangeListener(listener);

    extension.attach(song);
    expect(listener).toHaveBeenLastCalledWith(extension.get(), true);

    extension.detach();
    expect(listener).toHaveBeenLastCalledWith(null, true);

    await extension.deserialize(encodeAudioAttachment(song));
    expect(listener).toHaveBeenLastCalledWith(extension.get(), false);

    extension.reset();
    expect(listener).toHaveBeenLastCalledWith(null, false);
  });

  it('does not report a change when there was and is no audio', () => {
    const listener = jest.fn();
    extension.addChangeListener(listener);

    extension.reset();
    extension.detach();

    expect(listener).not.toHaveBeenCalled();
  });
});
