const DB_NAME = 'garderoba';
const DB_VERSION = 4;
const ITEMS = 'items';
const OUTFITS = 'outfits';
const NOTES = 'notes';
// One record per day the app was opened: { id: '2026-12-20' }.
const DAYS = 'days';
// Wardrobe pictures made from the photos; they can always be made again.
const PICTURES = 'pictures';

let connection = null;

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      // Only ever add stores here: existing clothes must survive every update.
      for (const name of [ITEMS, OUTFITS, NOTES, DAYS, PICTURES]) {
        if (!request.result.objectStoreNames.contains(name)) {
          request.result.createObjectStore(name, { keyPath: 'id' });
        }
      }
    };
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

async function run(storeName, mode, action) {
  const db = await getConnection();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, mode);
    const request = action(transaction.objectStore(storeName));
    // Resolve on commit, not on request success: only then is the data really saved.
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error);
    transaction.onerror = () => reject(transaction.error);
  });
}

export const findAllItems = () => run(ITEMS, 'readonly', (store) => store.getAll());
export const findItem = (id) => run(ITEMS, 'readonly', (store) => store.get(id));
export const saveItem = (item) => run(ITEMS, 'readwrite', (store) => store.put(item));
export async function deleteItem(id) {
  await run(ITEMS, 'readwrite', (store) => store.delete(id));
  await run(PICTURES, 'readwrite', (store) => store.delete(id));
}

export const findPicture = (id) => run(PICTURES, 'readonly', (store) => store.get(id));
export const savePicture = (picture) => run(PICTURES, 'readwrite', (store) => store.put(picture));

export const findAllOutfits = () => run(OUTFITS, 'readonly', (store) => store.getAll());
export const findOutfit = (id) => run(OUTFITS, 'readonly', (store) => store.get(id));
export const saveOutfit = (outfit) => run(OUTFITS, 'readwrite', (store) => store.put(outfit));
export const deleteOutfit = (id) => run(OUTFITS, 'readwrite', (store) => store.delete(id));

export const findAllNotes = () => run(NOTES, 'readonly', (store) => store.getAll());
export const saveNote = (note) => run(NOTES, 'readwrite', (store) => store.put(note));

export const findAllDays = () => run(DAYS, 'readonly', (store) => store.getAllKeys());
export const saveDay = (day) => run(DAYS, 'readwrite', (store) => store.put({ id: day }));

/** Asks the browser not to clear the data on its own. Returns whether it agreed. */
export async function requestPersistence() {
  if (!navigator.storage?.persist) return false;
  return (await navigator.storage.persisted()) || navigator.storage.persist();
}
