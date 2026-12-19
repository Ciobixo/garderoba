import { CATEGORIES, categoryName } from './categories.js';
import { COLORS } from './items.js';

const TOAST_MS = 3500;
let toastTimer = null;

export function showToast(message) {
  const toast = document.querySelector('#toast');
  toast.textContent = message;
  toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('is-visible'), TOAST_MS);
}

/** Logs the technical error and shows a message the user can act on. */
export function reportError(message, error) {
  console.error(message, error);
  const isFull = error?.name === 'QuotaExceededError';
  showToast(isFull ? 'Telefonul nu mai are spațiu. Eliberează puțin și încearcă din nou.' : message);
}

export function describeItem(item) {
  const color = COLORS.find(({ id }) => id === item.color)?.name;
  return [categoryName(item.category), color, item.notes, item.favorite && 'favorit']
    .filter(Boolean)
    .join(', ');
}

/** Asks before something that cannot be undone. Resolves to true only on an explicit yes. */
export function confirmAction({ title, text, action }) {
  const dialog = document.querySelector('#confirm-dialog');
  document.querySelector('#confirm-title').textContent = title;
  document.querySelector('#confirm-text').textContent = text;
  document.querySelector('#confirm-yes').textContent = action;
  dialog.returnValue = '';
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'yes'), { once: true });
  });
}

const imageUrls = new Map();

export function imageUrl(item) {
  if (!imageUrls.has(item.id)) imageUrls.set(item.id, URL.createObjectURL(item.image));
  return imageUrls.get(item.id);
}

export function releaseImageUrl(id) {
  URL.revokeObjectURL(imageUrls.get(id));
  imageUrls.delete(id);
}

function createChoice({ group, id, name, checked, className }) {
  const label = document.createElement('label');
  label.className = className;
  const input = document.createElement('input');
  input.type = 'radio';
  input.name = group;
  input.value = id;
  input.checked = checked;
  label.append(input);
  return { label, input, name };
}

export function renderCategoryChoices(container, group, selectedId) {
  container.replaceChildren(...CATEGORIES.map(({ id, name }) => {
    const { label } = createChoice({ group, id, checked: id === selectedId, className: 'choice' });
    const text = document.createElement('span');
    text.textContent = name;
    label.append(text);
    return label;
  }));
}

/** Colors are optional, so tapping the chosen one again clears it. */
export function renderColorChoices(container, group, selectedId) {
  let chosenId = selectedId;
  container.replaceChildren(...COLORS.map(({ id, name, value }) => {
    const { label, input } = createChoice({ group, id, checked: id === selectedId, className: 'swatch' });
    input.setAttribute('aria-label', name);
    input.addEventListener('click', () => {
      if (chosenId !== id) {
        chosenId = id;
        return;
      }
      chosenId = null;
      input.checked = false;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const dot = document.createElement('span');
    dot.style.background = value;
    label.append(dot);
    return label;
  }));
}
