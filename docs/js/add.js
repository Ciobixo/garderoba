import { categoryName } from './categories.js';
import { requestPersistence, saveItem } from './db.js';
import { prepareImage } from './image.js';
import { createItem } from './items.js';
import { renderCategoryChoices, renderColorChoices, reportError, showToast } from './ui.js';

const form = document.querySelector('#add-form');
const picker = document.querySelector('#add-picker');
const preview = document.querySelector('#add-preview');
const saveButton = document.querySelector('#add-save');

let draftImage = null;
let previewUrl = null;
// Increases on every new photo or reset, so a slow older photo cannot replace a newer one.
let draftVersion = 0;

function setDraft(image) {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  draftImage = image;
  previewUrl = image ? URL.createObjectURL(image) : null;
  if (previewUrl) preview.src = previewUrl;
  else preview.removeAttribute('src');
  picker.hidden = Boolean(image);
  form.hidden = !image;
}

export function renderAdd(categoryId) {
  draftVersion += 1;
  form.reset();
  setDraft(null);
  picker.classList.remove('is-busy');
  renderCategoryChoices(document.querySelector('#add-categories'), 'category', categoryId);
  renderColorChoices(document.querySelector('#add-colors'), 'color', null);
}

async function useFile(file) {
  draftVersion += 1;
  const version = draftVersion;
  picker.classList.add('is-busy');
  try {
    const { image, hasTransparency } = await prepareImage(file);
    if (version !== draftVersion) return;
    setDraft(image);
    document.querySelector('#add-background-hint').hidden = hasTransparency;
  } catch (error) {
    if (version === draftVersion) reportError('Nu am putut deschide poza. Încearcă alta.', error);
  } finally {
    if (version === draftVersion) picker.classList.remove('is-busy');
  }
}

async function readClipboardImage() {
  for (const clipboardItem of await navigator.clipboard.read()) {
    const type = clipboardItem.types.find((name) => name.startsWith('image/'));
    if (type) return clipboardItem.getType(type);
  }
  return null;
}

async function pasteFromButton() {
  if (!navigator.clipboard?.read) {
    showToast('Lipirea nu merge aici. Alege poza din galerie.');
    return;
  }
  try {
    const image = await readClipboardImage();
    if (image) await useFile(image);
    else showToast('Nu ai nicio poză copiată. Copiaz-o întâi din Poze.');
  } catch (error) {
    reportError('Nu am putut lipi. Copiază din nou haina din Poze, apoi atinge „Lipește”.', error);
  }
}

async function save(event) {
  event.preventDefault();
  if (saveButton.disabled || !draftImage) return;
  const data = new FormData(form);
  const category = data.get('category');
  if (!category) {
    showToast('Alege o categorie.');
    return;
  }
  saveButton.disabled = true;
  try {
    const item = createItem({
      category,
      image: draftImage,
      color: data.get('color'),
      notes: data.get('notes'),
    });
    await saveItem(item);
    showToast(`Salvată în ${categoryName(category)}`);
    // Replace, so "back" does not return to an empty form.
    window.location.replace(`#/dulap/${category}`);
    requestPersistence().catch((error) => console.error('Persistence request failed', error));
  } catch (error) {
    reportError('Nu am putut salva haina. Încearcă din nou.', error);
  } finally {
    saveButton.disabled = false;
  }
}

export function setUpAdd() {
  const fileInput = document.querySelector('#add-file');
  fileInput.addEventListener('change', () => {
    const [file] = fileInput.files;
    fileInput.value = '';
    if (file) useFile(file);
  });
  document.querySelector('#add-paste').addEventListener('click', pasteFromButton);
  document.querySelector('#add-change').addEventListener('click', () => setDraft(null));
  form.addEventListener('submit', save);
  document.addEventListener('paste', (event) => {
    if (form.closest('section').hidden) return;
    const file = [...event.clipboardData.files].find(({ type }) => type.startsWith('image/'));
    if (!file) return;
    event.preventDefault();
    useFile(file);
  });
}
