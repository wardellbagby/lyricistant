
import {
  LyricsStorage,
  StoredLyrics,
} from '@lyricistant/common-platform/files/LyricsStorage';

interface IndexedDbLyricsRecord extends StoredLyrics {
  data: ArrayBuffer;
}

const DATABASE_NAME = 'lyricistant-web';
const DATABASE_VERSION = 1;
const STORE_NAME = 'lyrics';

/**
 * Almacena los archivos .lyrics en IndexedDB.
 * Conserva los bytes originales y el contrato LyricsStorage.
 *
 * IndexedDB persiste entre sesiones normales del navegador, pero
 * el navegador todavía puede eliminar los datos del sitio.
 */
export class IndexedDbLyricsStorage implements LyricsStorage {
  private databasePromise?: Promise<IDBDatabase>;

  public list = async (): Promise<StoredLyrics[]> => {
    const database = await this.openDatabase();
    const transaction = database.transaction(STORE_NAME, 'readonly');
    const completed = transactionDone(transaction);
    const request = transaction.objectStore(STORE_NAME).getAll();

    const records = await requestResult<IndexedDbLyricsRecord[]>(request);
    await completed;

    return records.map(({ id, lastModified }) => ({
      id,
      lastModified,
    }));
  };

  public read = async (id: string): Promise<ArrayBuffer> => {
    const database = await this.openDatabase();
    const transaction = database.transaction(STORE_NAME, 'readonly');
    const completed = transactionDone(transaction);
    const request = transaction.objectStore(STORE_NAME).get(id);

    const record = await requestResult<
      IndexedDbLyricsRecord | undefined
    >(request);

    await completed;

    if (!record) {
      throw new Error(\`Lyrics file not found: \${id}\`);
    }

    return record.data;
  };

  public write = async (
    id: string,
    data: ArrayBuffer,
    lastModified?: number,
  ): Promise<void> => {
    if (
      !id ||
      id.includes('/') ||
      id.includes('\\\\') ||
      id.includes('..')
    ) {
      throw new Error(\`Invalid lyrics id: \${id}\`);
    }

    const database = await this.openDatabase();
    const transaction = database.transaction(STORE_NAME, 'readwrite');

    const record: IndexedDbLyricsRecord = {
      id,
      lastModified: lastModified ?? Date.now(),
      data,
    };

    transaction.objectStore(STORE_NAME).put(record);
    await transactionDone(transaction);
  };

  public delete = async (id: string): Promise<void> => {
    const database = await this.openDatabase();
    const transaction = database.transaction(STORE_NAME, 'readwrite');

    transaction.objectStore(STORE_NAME).delete(id);
    await transactionDone(transaction);
  };

  private openDatabase = (): Promise<IDBDatabase> => {
    if (this.databasePromise) {
      return this.databasePromise;
    }

    this.databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(
        DATABASE_NAME,
        DATABASE_VERSION,
      );

      let wasBlocked = false;

      request.onupgradeneeded = () => {
        const database = request.result;

        if (!database.objectStoreNames.contains(STORE_NAME)) {
          database.createObjectStore(STORE_NAME, {
            keyPath: 'id',
          });
        }
      };

      request.onsuccess = () => {
        const database = request.result;

        if (wasBlocked) {
          database.close();
          return;
        }

        database.onversionchange = () => {
          database.close();
          this.databasePromise = undefined;
        };

        resolve(database);
      };

      request.onerror = () => {
        this.databasePromise = undefined;

        reject(
          request.error ??
            new Error('Unable to open lyrics database'),
        );
      };

      request.onblocked = () => {
        wasBlocked = true;
        this.databasePromise = undefined;

        reject(
          new Error('Opening the lyrics database was blocked'),
        );
      };
    });

    return this.databasePromise;
  };
}

const requestResult = <T>(
  request: IDBRequest<T>,
): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);

    request.onerror = () => {
      reject(
        request.error ??
          new Error('IndexedDB request failed'),
      );
    };
  });

const transactionDone = (
  transaction: IDBTransaction,
): Promise<void> =>
  new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();

    transaction.onabort = () => {
      reject(
        transaction.error ??
          new Error('IndexedDB transaction aborted'),
      );
    };

    transaction.onerror = () => {
      reject(
        transaction.error ??
          new Error('IndexedDB transaction failed'),
      );
    };
  });
