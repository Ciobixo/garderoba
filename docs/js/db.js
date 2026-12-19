const DB_NAME = 'garderoba';
const DB_VERSION = 1;
const ITEMS = 'items';

let connection = null;

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => request.result.createObjectStore(ITEMS, { keyPath: 'id' });
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      // Safari can drop the connection in the background; reopen it on next use.
      db.onclose = () => { connection = null; };
      db.onversionchange = () => { db.close(); connection = null; };
      resolve(db);
    };
  });
}

function getConnection() {
  connection ??= openDb().catch((error) => {
    connection = null;
    throw error;
  });
  return connection;
}

async function run(mode, action) {
  const db = await getConnection();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(ITEMS, mode);
    const request = action(transaction.objectStore(ITEMS));
    // Resolve on commit, not on request success: only then is the data really saved.
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error);
    transaction.onerror = () => reject(transaction.error);
  });
}

export const findAllItems = () => run('readonly', (store) => store.getAll());
export const findItem = (id) => run('readonly', (store) => store.get(id));
export const saveItem = (item) => run('readwrite', (store) => store.put(item));
export const deleteItem = (id) => run('readwrite', (store) => store.delete(id));

/** Asks the browser not to clear the data on its own. Returns whether it agreed. */
export async function requestPersistence() {
  if (!navigator.storage?.persist) return false;
  return (await navigator.storage.persisted()) || navigator.storage.persist();
}
