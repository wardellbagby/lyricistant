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
  public write = async (
    id: string,
    data: ArrayBuffer,
    lastModified?: number,
  ) => {
    this.files.set(id, { data, modified: lastModified ?? ++this.clock });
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
  /** Ids that the remote will refuse to save or delete. */
  public refuses = new Set<string>();

  public isAvailable = async () => this.available;
  public fetchChanges = async (token: string | null) => {
    this.fetchedWith.push(token);
    return this.pending;
  };
  public push = async (
    lyrics: { id: string; data: ArrayBuffer; lastModified: number }[],
  ) => {
    lyrics
      .filter(({ id }) => !this.refuses.has(id))
      .forEach(({ id, data, lastModified }) =>
        this.files.set(id, { data, modified: lastModified }),
      );
    return lyrics.map(({ id }) => id).filter((id) => this.refuses.has(id));
  };
  public remove = async (ids: string[]) => {
    ids
      .filter((id) => !this.refuses.has(id))
      .forEach((id) => this.files.delete(id));
    return ids.filter((id) => this.refuses.has(id));
  };
}

describe('Lyrics sync', () => {
  let storage: FakeStorage;
  let remote: FakeRemote;
  let state: SyncState;
  let sync: LyricsSync;
  let locked: Set<string>;

  beforeEach(() => {
    storage = new FakeStorage();
    remote = new FakeRemote();
    state = { token: null, synced: {} };
    locked = new Set();
    sync = new LyricsSync(
      storage,
      remote,
      {
        load: async () => JSON.parse(JSON.stringify(state)),
        save: async (newState) => {
          state = JSON.parse(JSON.stringify(newState));
        },
      },
      (id) => locked.has(id),
    );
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

  describe('when something goes wrong or changes underneath it', () => {
    it('keeps the modified time that pulled lyrics really had', async () => {
      remote.pending = {
        changed: [{ id: 'a.lyrics', data: bytes('a'), lastModified: 42 }],
        deleted: [],
        token: 't1',
      };

      await sync.sync();

      expect(storage.files.get('a.lyrics')!.modified).toBe(42);
      expect(state.synced['a.lyrics']).toBe(42);
    });

    it('does not rewrite what the remote hands back from this device', async () => {
      await storage.write('a.lyrics', bytes('a'));
      await sync.sync();
      const modified = storage.files.get('a.lyrics')!.modified;
      // Next time, the remote reports the upload as a change.
      remote.pending = {
        changed: [{ id: 'a.lyrics', data: bytes('a'), lastModified: modified }],
        deleted: [],
        token: 't2',
      };

      const changed = await sync.sync();

      expect(changed).toBe(false);
      expect(storage.files.get('a.lyrics')!.modified).toBe(modified);
    });

    it('retries lyrics that the remote would not save', async () => {
      await storage.write('a.lyrics', bytes('a'));
      await storage.write('b.lyrics', bytes('b'));
      remote.refuses.add('b.lyrics');

      await sync.sync();

      expect([...remote.files.keys()]).toEqual(['a.lyrics']);
      expect(state.synced['b.lyrics']).toBeUndefined();

      remote.refuses.clear();
      await sync.sync();
      expect(remote.files.has('b.lyrics')).toBe(true);
    });

    it('retries deleting what the remote would not delete', async () => {
      await storage.write('a.lyrics', bytes('a'));
      await sync.sync();
      await storage.delete('a.lyrics');
      remote.refuses.add('a.lyrics');

      await sync.sync();
      expect(remote.files.has('a.lyrics')).toBe(true);

      remote.refuses.clear();
      await sync.sync();
      expect(remote.files.has('a.lyrics')).toBe(false);
    });

    it('uploads everything again when the remote started over', async () => {
      await storage.write('a.lyrics', bytes('a'));
      await sync.sync();
      remote.files.clear();
      remote.pending = { changed: [], deleted: [], token: 't2', reset: true };

      await sync.sync();

      expect(remote.files.has('a.lyrics')).toBe(true);
    });

    it('leaves lyrics that are open alone, and picks the change up later', async () => {
      await storage.write('a.lyrics', bytes('mine'));
      await sync.sync();
      remote.pending = {
        changed: [
          {
            id: 'a.lyrics',
            data: bytes('from another device'),
            lastModified: 9999,
          },
        ],
        deleted: [],
        token: 't2',
      };
      locked.add('a.lyrics');

      expect(await sync.sync()).toBe(false);
      expect(storage.text('a.lyrics')).toBe('mine');
      // The token wasn't saved, so the change is fetched again.
      expect(state.token).toBe('t1');

      locked.clear();
      expect(await sync.sync()).toBe(true);
      expect(storage.text('a.lyrics')).toBe('from another device');
    });

    it('leaves lyrics alone that are opened while the pull is underway', async () => {
      await storage.write('a.lyrics', bytes('a'));
      await storage.write('b.lyrics', bytes('b'));
      await sync.sync();
      remote.pending = {
        changed: [
          { id: 'a.lyrics', data: bytes('a remote'), lastModified: 9000 },
          { id: 'b.lyrics', data: bytes('b remote'), lastModified: 9001 },
        ],
        deleted: [],
        token: 't2',
      };
      const write = storage.write;
      storage.write = async (id, data, lastModified) => {
        await write(id, data, lastModified);
        locked.add('b.lyrics');
      };

      await sync.sync();

      expect(storage.text('a.lyrics')).toBe('a remote');
      expect(storage.text('b.lyrics')).toBe('b');
      expect(state.token).toBe('t1');

      storage.write = write;
      locked.clear();
      await sync.sync();
      expect(storage.text('b.lyrics')).toBe('b remote');
      expect(state.token).toBe('t2');
    });

    it('does not delete lyrics that are opened while the pull is underway', async () => {
      await storage.write('a.lyrics', bytes('a'));
      await storage.write('b.lyrics', bytes('b'));
      await sync.sync();
      remote.pending = {
        changed: [
          { id: 'a.lyrics', data: bytes('a remote'), lastModified: 9000 },
        ],
        deleted: ['b.lyrics'],
        token: 't2',
      };
      const write = storage.write;
      storage.write = async (id, data, lastModified) => {
        await write(id, data, lastModified);
        locked.add('b.lyrics');
      };

      await sync.sync();

      expect(storage.files.has('b.lyrics')).toBe(true);
      expect(state.token).toBe('t1');
    });

    it('lets something about to lock lyrics wait for a write in progress', async () => {
      await storage.write('a.lyrics', bytes('a'));
      await sync.sync();
      remote.pending = {
        changed: [
          { id: 'a.lyrics', data: bytes('a remote'), lastModified: 9000 },
        ],
        deleted: [],
        token: 't2',
      };
      let finishWrite: () => void;
      const write = storage.write;
      storage.write = (id, data, lastModified) =>
        new Promise<void>((resolve) => {
          finishWrite = () => write(id, data, lastModified).then(resolve);
        });

      const syncing = sync.sync();
      await new Promise((resolve) => setImmediate(resolve));
      let settled = false;
      void sync.whenStorageSettled().then(() => (settled = true));
      await new Promise((resolve) => setImmediate(resolve));
      expect(settled).toBe(false);

      finishWrite!();
      await syncing;
      await sync.whenStorageSettled();
      expect(settled).toBe(true);
    });

    it('does not upload lyrics that are open', async () => {
      await storage.write('a.lyrics', bytes('half written'));
      locked.add('a.lyrics');

      await sync.sync();

      expect(remote.files.size).toBe(0);
      expect(state.synced['a.lyrics']).toBeUndefined();
    });
  });
});
