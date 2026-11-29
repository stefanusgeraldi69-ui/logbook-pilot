// IndexedDB storage: store "entries" (keyPath id, index date) and key-value store "kv".

const reqToPromise = (req) => new Promise((resolve, reject) => {
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

const txDone = (tx) => new Promise((resolve, reject) => {
  tx.oncomplete = () => resolve();
  tx.onerror = () => reject(tx.error);
  tx.onabort = () => reject(tx.error || new Error('Transaksi dibatalkan'));
});

export function openDb(name = 'logbook') {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('entries')) {
        db.createObjectStore('entries', { keyPath: 'id' }).createIndex('date', 'date');
      }
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function listEntries(db) {
  return reqToPromise(db.transaction('entries').objectStore('entries').getAll());
}

export async function putEntry(db, entry) {
  const now = new Date().toISOString();
  const record = { ...entry, createdAt: entry.createdAt || now, updatedAt: now };
  const tx = db.transaction('entries', 'readwrite');
  tx.objectStore('entries').put(record);
  await txDone(tx);
  return record;
}

export async function deleteEntry(db, id) {
  const tx = db.transaction('entries', 'readwrite');
  tx.objectStore('entries').delete(id);
  await txDone(tx);
}

/** Replace every entry in one transaction (used by restore). */
export async function replaceAllEntries(db, entries) {
  const tx = db.transaction('entries', 'readwrite');
  const done = txDone(tx);
  const store = tx.objectStore('entries');
  try {
    store.clear();
    for (const e of entries) store.put(e);
  } catch (err) {
    // All or nothing: a bad record must not leave the store cleared.
    done.catch(() => {});
    try { tx.abort(); } catch { /* already aborted */ }
    throw err;
  }
  await done;
}

const RECONNECT = new Set(['InvalidStateError', 'UnknownError', 'TransactionInactiveError']);

/** Run fn; if the IndexedDB connection was lost (iOS after backgrounding), reopen once and retry. */
export async function retryOnce(fn, reopen) {
  try {
    return await fn();
  } catch (err) {
    if (!RECONNECT.has(err?.name)) throw err;
    await reopen();
    return fn();
  }
}

export function getKv(db, key) {
  return reqToPromise(db.transaction('kv').objectStore('kv').get(key));
}

export async function setKv(db, key, value) {
  const tx = db.transaction('kv', 'readwrite');
  tx.objectStore('kv').put(value, key);
  await txDone(tx);
}
