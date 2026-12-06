const DB = 'pepperandski-private-map';
function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore('maps');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function access(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest): Promise<unknown> {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('maps', mode);
      const req = action(tx.objectStore('maps'));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}
export async function readPrivateMap(): Promise<Blob | null> {
  const value = await access('readonly', store => store.get('three-valleys'));
  return value instanceof Blob ? value : null;
}
export async function savePrivateMap(file: Blob): Promise<void> {
  await access('readwrite', store => store.put(file, 'three-valleys'));
}
export async function removePrivateMap(): Promise<void> {
  await access('readwrite', store => store.delete('three-valleys'));
}
