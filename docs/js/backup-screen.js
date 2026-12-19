import { backupFileName, BackupFormatError, createBackup, openBackup } from './backup.js';
import {
  findAllDays, findAllItems, findAllNotes, findAllOutfits, requestPersistence, saveDay, saveItem, saveNote, saveOutfit,
} from './db.js';
import { readSetting, writeSetting } from './settings.js';
import { shareFile } from './share.js';
import { formatCount, formatMoment } from './statistics.js';
import { confirmAction, reportError, showToast } from './ui.js';

const LAST_BACKUP_KEY = 'last-backup';
const MEGABYTE = 1_000_000;

const panel = document.querySelector('#backup');
const status = document.querySelector('#backup-status');

const describeWardrobe = (items, outfits) =>
  `${formatCount(items, 'haină', 'haine')} și ${formatCount(outfits, 'ținută', 'ținute')}`;

export function renderSettings() {
  const last = readSetting(LAST_BACKUP_KEY);
  status.textContent = `Ultima copie: ${last ? formatMoment(last) : 'niciuna încă'}`;
}

/** Blocks the buttons while working, so a second tap cannot start the same thing twice. */
async function runBusy(message, errorMessage, action) {
  panel.inert = true;
  panel.classList.add('is-busy');
  status.textContent = message;
  try {
    await action();
  } catch (error) {
    reportError(error instanceof BackupFormatError ? 'Fișierul ales nu e o copie Garderoba.' : errorMessage, error);
  } finally {
    panel.inert = false;
    panel.classList.remove('is-busy');
    renderSettings();
  }
}

async function readEverything() {
  const [items, outfits, notes, days] = await Promise.all([
    findAllItems(), findAllOutfits(), findAllNotes(), findAllDays(),
  ]);
  return { items, outfits, notes, days };
}

async function exportAll() {
  const now = new Date();
  const wardrobe = await readEverything();
  const zip = await createBackup(wardrobe, now);
  // iPhones open the share sheet only right after a tap, and packing may take longer than that.
  const isConfirmed = await confirmAction({
    title: 'Copia e gata',
    text: `${describeWardrobe(wardrobe.items.length, wardrobe.outfits.length)}, ${Math.ceil(zip.size / MEGABYTE)} MB. Alege „Salvează în Fișiere”.`,
    action: 'Salvează copia',
  });
  if (!isConfirmed) return;
  const isSaved = await shareFile(new File([zip], backupFileName(now), { type: zip.type }));
  if (isSaved) writeSetting(LAST_BACKUP_KEY, now.toISOString());
}

/** Saves the records one by one. Unreadable photos are skipped, so one bad file cannot block the rest. */
async function restore(records, load, save, onSaved) {
  let failed = 0;
  for (const record of records) {
    let loaded = null;
    try {
      loaded = await load(record);
    } catch (error) {
      console.error('A record could not be restored', record.id, error);
      failed += 1;
    }
    if (loaded) await save(loaded);
    onSaved();
  }
  return { restored: records.length - failed, failed };
}

async function importFile(file) {
  const backup = await openBackup(file);
  const current = await readEverything();
  const missingFrom = (records, saved) => {
    const ids = new Set(saved.map(({ id }) => id));
    return records.filter(({ id }) => !ids.has(id));
  };
  const items = missingFrom(backup.items, current.items);
  const outfits = missingFrom(backup.outfits, current.outfits);
  const total = items.length + outfits.length;
  const isConfirmed = total === 0 || await confirmAction({
    title: 'Aduci copia înapoi?',
    text: `Se adaugă ${describeWardrobe(items.length, outfits.length)}. Ce ai acum în aplicație rămâne neschimbat.`,
    action: 'Importă',
  });
  if (!isConfirmed) return;

  let done = 0;
  const showProgress = () => {
    done += 1;
    status.textContent = `Se importă: ${done} din ${total}`;
  };
  const itemResult = await restore(items, backup.loadItem, saveItem, showProgress);
  const outfitResult = await restore(outfits, backup.loadOutfit, saveOutfit, showProgress);
  for (const note of missingFrom(backup.notes, current.notes)) await saveNote(note);
  for (const day of backup.days) await saveDay(day);
  requestPersistence().catch((error) => console.error('Persistence request failed', error));

  if (total === 0) {
    showToast('Ai deja toate hainele și ținutele din copie.');
    return;
  }
  const failed = itemResult.failed + outfitResult.failed;
  showToast(`Am adus înapoi ${describeWardrobe(itemResult.restored, outfitResult.restored)}.${
    failed > 0 ? ` ${failed} nu s-au putut citi.` : ''}`);
}

export function setUpBackup() {
  document.querySelector('#backup-export').addEventListener('click', () => {
    runBusy('Se pregătește copia…', 'Nu am putut face copia. Încearcă din nou.', exportAll);
  });
  const input = document.querySelector('#backup-import');
  input.addEventListener('change', () => {
    const [file] = input.files;
    if (file) {
      runBusy('Se citește copia…', 'Importul s-a oprit. Încearcă din nou cu același fișier.', async () => {
        try {
          await importFile(file);
        } finally {
          // Lets the same file be chosen again.
          input.value = '';
        }
      });
    }
  });
}
