import { categoryName } from './categories.js';
import { deleteItem, findItem, saveItem } from './db.js';
import { isIroned, updateItem } from './items.js';
import { releasePicture, showPictures } from './pictures.js';
import {
  confirmAction, releaseImageUrl, renderCategoryChoices, renderColorChoices, reportError, showToast,
} from './ui.js';

const form = document.querySelector('#detail-form');
const image = document.querySelector('#detail-image');
const favoriteButton = document.querySelector('#detail-favorite');
const ironButton = document.querySelector('#detail-iron');
// There is nothing to iron on these.
const SOLID_CATEGORIES = ['incaltaminte', 'accesorii'];

let current = null;

function showItem(item) {
  current = item;
  document.querySelector('#detail-title').textContent = categoryName(item.category);
  document.querySelector('#detail-back-label').textContent = categoryName(item.category);
  document.querySelector('#detail-back').href = `#/dulap/${item.category}`;
  favoriteButton.setAttribute('aria-pressed', String(item.favorite));
  ironButton.setAttribute('aria-pressed', String(isIroned(item)));
  ironButton.hidden = SOLID_CATEGORIES.includes(item.category);
  showPictures([[item, image]], () => current === item);
}

export async function renderDetail(id, isCurrent) {
  current = null;
  form.hidden = true;
  const item = await findItem(id);
  if (!isCurrent()) return;
  if (!item) {
    showToast('Haina nu mai există.');
    window.location.replace('#/dulap');
    return;
  }
  image.removeAttribute('src');
  renderCategoryChoices(document.querySelector('#detail-categories'), 'category', item.category);
  renderColorChoices(document.querySelector('#detail-colors'), 'color', item.color);
  form.elements.notes.value = item.notes;
  showItem(item);
  form.hidden = false;
}

async function change(changes) {
  if (!current) return;
  const previous = current;
  // Show the change at once and chain later changes on top of it.
  showItem(updateItem(previous, changes));
  try {
    await saveItem(current);
  } catch (error) {
    if (current?.id === previous.id) showItem(previous);
    reportError('Nu am putut salva modificarea. Încearcă din nou.', error);
  }
}

async function askAndDelete() {
  const { id, category } = current;
  const isConfirmed = await confirmAction({
    title: 'Ștergi haina?',
    text: 'Nu o vei mai putea recupera.',
    action: 'Șterge',
  });
  if (!isConfirmed) return;
  try {
    await deleteItem(id);
    releaseImageUrl(id);
    releasePicture(id);
    current = null;
    showToast('Haina a fost ștearsă');
    window.location.replace(`#/dulap/${category}`);
  } catch (error) {
    reportError('Nu am putut șterge haina. Încearcă din nou.', error);
  }
}

export function setUpDetail() {
  form.addEventListener('submit', (event) => event.preventDefault());
  form.addEventListener('change', ({ target }) => {
    const isCleared = target.type === 'radio' && !target.checked;
    change({ [target.name]: isCleared ? null : target.value });
  });
  favoriteButton.addEventListener('click', () => change({ favorite: !current.favorite }));
  ironButton.addEventListener('click', () => change({ isIroned: !isIroned(current) }));
  document.querySelector('#detail-delete').addEventListener('click', askAndDelete);
}
