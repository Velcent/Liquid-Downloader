import { DB } from "./config.js";

let dbPromise = null;
let migrationPromise = null;

const asPromise = request => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

function openNamed(name, version = DB.version) {
  return new Promise((resolve, reject) => {
    const request = version == null ? indexedDB.open(name) : indexedDB.open(name, version);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(DB.store)) request.result.createObjectStore(DB.store);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

const openDb = () => (dbPromise ||= openNamed(DB.name));

async function withStore(mode, operation) {
  const db = await openDb();
  return asPromise(operation(db.transaction(DB.store, mode).objectStore(DB.store)));
}

export const kvGet = key => withStore("readonly", store => store.get(key));
export const kvPut = (key, value) => withStore("readwrite", store => store.put(value, key));
export const kvDelete = key => withStore("readwrite", store => store.delete(key));
export const kvKeys = () => withStore("readonly", store => store.getAllKeys());

/** Hapus semua key berprefix (mis. "chunk:<taskId>:") — dulu loop kvDel manual. */
export async function kvDeleteByPrefix(prefix) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const range = IDBKeyRange.bound(prefix, prefix + "\uffff");
    const request = db.transaction(DB.store, "readwrite").objectStore(DB.store).openKeyCursor(range);
    request.onsuccess = () => {
      const cursor = request.result;
      if (cursor) { cursor.delete(); cursor.continue(); } else resolve();
    };
    request.onerror = () => reject(request.error);
  });
}

/* ---------- migrasi satu kali dari DB v3 (dipanggil background saat hydrate) ---------- */

async function legacyDbExists() {
  if (indexedDB.databases) {
    return (await indexedDB.databases()).some(info => info.name === DB.legacyName);
  }
  // Fallback: deteksi lewat event upgrade (oldVersion 0 = baru dibuat, bukan DB lama)
  return new Promise(resolve => {
    const request = indexedDB.open(DB.legacyName);
    let created = false;
    request.onupgradeneeded = event => { created = event.oldVersion === 0; };
    request.onsuccess = () => {
      request.result.close();
      if (created) indexedDB.deleteDatabase(DB.legacyName);
      resolve(!created);
    };
    request.onerror = () => resolve(false);
  });
}

export function migrateLegacyKv() {
  migrationPromise ||= (async () => {
    if (!(await legacyDbExists())) return false;
    const legacy = await openNamed(DB.legacyName, null);
    if (!legacy.objectStoreNames.contains(DB.store)) { legacy.close(); return false; }
    const store = () => legacy.transaction(DB.store, "readonly").objectStore(DB.store);
    const keys = await asPromise(store().getAllKeys());
    for (const key of keys) {
      if (typeof key !== "string") continue;
      if (key.startsWith("chunk:undefined:")) continue; // sampah v3, dulu dibersihkan manual
      const value = await asPromise(store().get(key));
      if (value !== undefined) await kvPut(key, value);
    }
    legacy.close();
    await new Promise(resolve => {
      const request = indexedDB.deleteDatabase(DB.legacyName);
      request.onsuccess = request.onerror = request.onblocked = () => resolve();
    });
    return true;
  })();
  return migrationPromise;
}