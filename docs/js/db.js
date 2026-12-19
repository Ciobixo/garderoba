import { packImage, unpackImage } from './records.js';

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
    // A failed request ends here too, with its reason.
    transaction.onabort = () => reject(transaction.error ?? request.error ?? new Error(`The ${storeName} request was aborted`));
  });
}

const findRecords = (storeName) => run(storeName, 'readonly', (store) => store.getAll());
const findAll = async (storeName) => (await findRecords(storeName)).map(unpackImage);
const find = async (storeName, id) => unpackImage(await run(storeName, 'readonly', (store) => store.get(id)));

async function save(storeName, record) {
  // Reading the picture takes time, and a transaction would not wait for it.
  const packed = await packImage(record);
  return run(storeName, 'readwrite', (store) => store.put(packed));
}

/** Records that still hold a Blob, see records.js. */
export async function listOldImages() {
  const [items, outfits] = await Promise.all([ITEMS, OUTFITS].map(findRecords));
  const isOld = ({ image }) => image instanceof Blob;
  return { items: items.filter(isOld), outfits: outfits.filter(isOld) };
}

export const findAllItems = () => findAll(ITEMS);
export const findItem = (id) => find(ITEMS, id);
export const saveItem = (item) => save(ITEMS, item);
export async function deleteItem(id) {
  await run(ITEMS, 'readwrite', (store) => store.delete(id));
  await run(PICTURES, 'readwrite', (store) => store.delete(id));
}

export const findPicture = (id) => find(PICTURES, id);
export const savePicture = (picture) => save(PICTURES, picture);

export const findAllOutfits = () => findAll(OUTFITS);
export const findOutfit = (id) => find(OUTFITS, id);
export const saveOutfit = (outfit) => save(OUTFITS, outfit);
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
