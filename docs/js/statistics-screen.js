import { findAllDays, findAllItems, findAllNotes, findAllOutfits, saveDay } from './db.js';
import { KINDS } from './notes.js';
import { newestFirst } from './outfits.js';
import { describeUsage, formatMoment, groupDays, toDay } from './statistics.js';
import { reportError, showToast } from './ui.js';

const copyButton = document.querySelector('#statistics-copy');

let report = '';

function createElement(tag, className, text) {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

function createTile([count, one, many]) {
  const tile = createElement('div', 'tile', '');
  tile.append(createElement('strong', 'tile-number', count), createElement('span', 'tile-label', count === 1 ? one : many));
  return tile;
}

function createMonth({ month, days }) {
  const row = createElement('p', 'month', '');
  row.append(createElement('strong', '', month), ` ${days.join(', ')}`);
  return row;
}

function createNoteCard({ kind, text, screen, createdAt }) {
  const card = createElement('li', 'note', '');
  card.append(
    createElement('strong', '', KINDS[kind]),
    createElement('p', 'note-text', text),
    createElement('p', 'note-meta', [formatMoment(createdAt), screen].filter(Boolean).join(' · ')),
  );
  return card;
}

export async function renderStatistics(param, isCurrent) {
  const [items, outfits, days, allNotes] = await Promise.all([
    findAllItems(), findAllOutfits(), findAllDays(), findAllNotes(),
  ]);
  if (!isCurrent()) return;
  const notes = newestFirst(allNotes);
  report = describeUsage({ items: items.length, outfits: outfits.length, days, notes }, new Date());
  document.querySelector('#statistics-tiles').replaceChildren(...[
    [items.length, 'haină', 'haine'],
    [outfits.length, 'ținută', 'ținute'],
    [days.length, 'zi', 'zile'],
  ].map(createTile));
  document.querySelector('#statistics-days').replaceChildren(...groupDays(days).map(createMonth));
  document.querySelector('#statistics-notes').replaceChildren(...notes.map(createNoteCard));
  document.querySelector('#statistics-empty').hidden = notes.length > 0;
}

async function copyReport() {
  try {
    await navigator.clipboard.writeText(report);
    showToast('Copiat. Lipește textul într-un mesaj.');
  } catch (error) {
    reportError('Nu am putut copia textul. Încearcă din nou.', error);
  }
}

function recordToday() {
  if (document.visibilityState !== 'visible') return;
  saveDay(toDay(new Date())).catch((error) => console.error('The day could not be recorded', error));
}

export function setUpStatistics() {
  copyButton.addEventListener('click', copyReport);
  recordToday();
  // The phone often keeps the app open overnight, without loading it again.
  document.addEventListener('visibilitychange', recordToday);
}
