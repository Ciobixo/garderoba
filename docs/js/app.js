// Step 0 page: confirms the app loads and shows what this browser supports.
const TEST_DB_NAME = 'garderoba-check';

function canUseIndexedDb() {
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(TEST_DB_NAME);
      request.onerror = () => resolve(false);
      request.onsuccess = () => {
        request.result.close();
        indexedDB.deleteDatabase(TEST_DB_NAME);
        resolve(true);
      };
    } catch (error) {
      console.error('IndexedDB is unavailable', error);
      resolve(false);
    }
  });
}

function renderCheck(label, isOk) {
  const item = document.createElement('li');
  item.textContent = `${label}: ${isOk ? 'da' : 'nu'}`;
  return item;
}

const hasIndexedDb = await canUseIndexedDb();

document.querySelector('#checks').replaceChildren(
  renderCheck('Salvare pe telefon (IndexedDB)', hasIndexedDb),
  renderCheck('Conexiune sigură (HTTPS)', window.isSecureContext),
);
document.querySelector('#status').textContent = 'Aplicația se încarcă corect.';
