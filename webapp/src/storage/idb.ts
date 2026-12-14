// Minimal IndexedDB wrapper used as the durable buffer in front of Firebase.
// Every accepted recording lands here *before* any network attempt, so a dropped
// connection or closed tab can never lose captured audio.

const DB_NAME = 'bleep';
const STORE = 'pending_uploads';
const DB_VERSION = 1;

export interface PendingUpload {
  /** Storage path, also the primary key. */
  path: string;
  blob: Blob;
  contentType: string;
  createdAt: number;
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'path' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const req = fn(t.objectStore(STORE));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
        t.oncomplete = () => db.close();
      })
  );
}

export function putPending(item: PendingUpload): Promise<IDBValidKey> {
  return tx('readwrite', (s) => s.put(item));
}

export function deletePending(path: string): Promise<undefined> {
  return tx('readwrite', (s) => s.delete(path) as IDBRequest<undefined>);
}

export function getAllPending(): Promise<PendingUpload[]> {
  return tx('readonly', (s) => s.getAll() as IDBRequest<PendingUpload[]>);
}

export function countPending(): Promise<number> {
  return tx('readonly', (s) => s.count());
}
