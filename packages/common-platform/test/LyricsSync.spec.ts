import expect from 'expect';
import {
  LyricsRemote,
  LyricsSync,
  RemoteChanges,
  SyncState,
} from '@lyricistant/common-platform/files/LyricsSync';
import { LyricsStorage } from '@lyricistant/common-platform/files/LyricsStorage';

const bytes = (value: string): ArrayBuffer =>
  new TextEncoder().encode(value).buffer as ArrayBuffer;
const text = (buffer: ArrayBuffer): string => new TextDecoder().decode(buffer);

class FakeStorage implements LyricsStorage {
  public files = new Map<string, { data: ArrayBuffer; modified: number }>();
  public clock = 1000;

  public list = async () =>
    [...this.files].map(([id, { modified }]) => ({
      id,
      lastModified: modified,
    }));
  public read = async (id: string) => this.files.get(id)!.data;
  public write = async (id: string, data: ArrayBuffer) => {
    this.files.set(id, { data, modified: ++this.clock });
  };
  public delete = async (id: string) => {
    this.files.delete(id);
  };
  public text = (id: string) => text(this.files.get(id)!.data);
}

class FakeRemote implements LyricsRemote {
  public available = true;
  public files = new Map<string, { data: ArrayBuffer; modified: number }>();
  public pending: RemoteChanges = { changed: [], deleted: [], token: 't1' };
  public fetchedWith: (string | null)[] = [];

  public isAvailable = async () => this.available;
  public fetchChanges = async (token: string | null) => {
    this.fetchedWith.push(token);
    return this.pending;
  };
  public push = async (
    lyrics: { id: string; data: ArrayBuffer; lastModified: number }[],
  ) => {
    lyrics.forEach(({ id, data, lastModified }) =>
      this.files.set(id, { data, modified: lastModified }),
    );
  };
  public remove = async (ids: string[]) => {
    ids.forEach((id) => this.files.delete(id));
  };
}

describe('Lyrics sync', () => {
  let storage: FakeStorage;
  let remote: FakeRemote;
  let state: SyncState;
  let sync: LyricsSync;

  beforeEach(() => {
    storage = new FakeStorage();
    remote = new FakeRemote();
    state = { token: null, synced: {} };
    sync = new LyricsSync(storage, remote, {
      load: async () => JSON.parse(JSON.stringify(state)),
      save: async (newState) => {
        state = JSON.parse(JSON.stringify(newState));
      },
    });
  });

  it('does nothing when the remote is unavailable', async () => {
    remote.available = false;
    await storage.write('a.lyrics', bytes('a'));

    expect(await sync.sync()).toBe(false);
    expect(remote.files.size).toBe(0);
  });

  it('pushes new local lyrics once', async () => {
    await storage.write('a.lyrics', bytes('a'));

    expect(await sync.sync()).toBe(false);
    expect(text(remote.files.get('a.lyrics')!.data)).toBe('a');

    remote.files.clear();
    await sync.sync();
    expect(remote.files.size).toBe(0);
  });

  it('pushes local edits', async () => {
    await storage.write('a.lyrics', bytes('a'));
    await sync.sync();
    await storage.write('a.lyrics', bytes('a2'));
    await sync.sync();

    expect(text(remote.files.get('a.lyrics')!.data)).toBe('a2');
  });

  it('pulls new remote lyrics and remembers the token', async () => {
    remote.pending = {
      changed: [{ id: 'r.lyrics', data: bytes('r'), lastModified: 5 }],
      deleted: [],
      token: 't2',
    };

    expect(await sync.sync()).toBe(true);
    expect(storage.text('r.lyrics')).toBe('r');
    expect(state.token).toBe('t2');
    // The pulled file isn't pushed straight back.
    expect(remote.files.size).toBe(0);

    remote.pending = { changed: [], deleted: [], token: 't3' };
    await sync.sync();
    expect(remote.fetchedWith).toEqual([null, 't2']);
  });

  it('overwrites unchanged local lyrics with remote edits', async () => {
    await storage.write('a.lyrics', bytes('a'));
    await sync.sync();
    remote.pending = {
      changed: [{ id: 'a.lyrics', data: bytes('remote'), lastModified: 9999 }],
      deleted: [],
      token: 't2',
    };

    expect(await sync.sync()).toBe(true);
    expect(storage.text('a.lyrics')).toBe('remote');
  });

  it('keeps the newer side and a copy of the loser on conflict', async () => {
    await storage.write('a.lyrics', bytes('a'));
    await sync.sync();
    await storage.write('a.lyrics', bytes('local edit'));
    remote.pending = {
      changed: [
        { id: 'a.lyrics', data: bytes('remote edit'), lastModified: 99999 },
      ],
      deleted: [],
      token: 't2',
    };

    await sync.sync();

    expect(storage.text('a.lyrics')).toBe('remote edit');
    expect(storage.text('a (conflict).lyrics')).toBe('local edit');
    // The copy is shared so it's never lost, too.
    expect(text(remote.files.get('a (conflict).lyrics')!.data)).toBe(
      'local edit',
    );
  });

  it('keeps local edits that are newer than the remote ones', async () => {
    await storage.write('a.lyrics', bytes('a'));
    await sync.sync();
    await storage.write('a.lyrics', bytes('local edit'));
    remote.pending = {
      changed: [{ id: 'a.lyrics', data: bytes('old remote'), lastModified: 1 }],
      deleted: [],
      token: 't2',
    };

    await sync.sync();

    expect(storage.text('a.lyrics')).toBe('local edit');
    expect(storage.files.size).toBe(1);
    expect(text(remote.files.get('a.lyrics')!.data)).toBe('local edit');
  });

  it('deletes remotely when deleted locally', async () => {
    await storage.write('a.lyrics', bytes('a'));
    await sync.sync();
    await storage.delete('a.lyrics');
    await sync.sync();

    expect(remote.files.has('a.lyrics')).toBe(false);
    expect(state.synced).toEqual({});
  });

  it('deletes locally when deleted remotely', async () => {
    await storage.write('a.lyrics', bytes('a'));
    await sync.sync();
    remote.pending = { changed: [], deleted: ['a.lyrics'], token: 't2' };

    expect(await sync.sync()).toBe(true);
    expect(storage.files.has('a.lyrics')).toBe(false);
  });

  it('restores lyrics that were edited locally but deleted remotely', async () => {
    await storage.write('a.lyrics', bytes('a'));
    await sync.sync();
    await storage.write('a.lyrics', bytes('edited'));
    remote.pending = { changed: [], deleted: ['a.lyrics'], token: 't2' };

    await sync.sync();

    expect(storage.text('a.lyrics')).toBe('edited');
    expect(text(remote.files.get('a.lyrics')!.data)).toBe('edited');
  });

  it('runs syncs one after another', async () => {
    const order: string[] = [];
    remote.fetchChanges = async () => {
      order.push('start');
      await Promise.resolve();
      order.push('end');
      return { changed: [], deleted: [], token: null };
    };

    await Promise.all([sync.sync(), sync.sync()]);

    expect(order).toEqual(['start', 'end', 'start', 'end']);
  });
});
