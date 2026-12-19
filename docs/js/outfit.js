import { CATEGORIES } from './categories.js';
import { findAllItems, findOutfit, requestPersistence, saveOutfit } from './db.js';
import { dressGarment } from './dress.js';
import { setUpGestures } from './gestures.js';
import { itemsInCategory } from './items.js';
import { createOutfit, updateOutfit } from './outfits.js';
import { createMask } from './masks.js';
import {
  addPlacement, countBehindArms, createPlacement, moveLayer, parseDraft, pickPlacement, refreshPlacements, transformPlacement,
} from './placement.js';
import { renderOutfitImage } from './render.js';
import { confirmAction, describeItem, imageUrl, releaseImageUrl, reportError, showToast } from './ui.js';

const DRAFT_KEY = 'outfit-draft-3';
const MANNEQUIN_KEY = 'outfit-mannequin';
const ALL = 'toate';

const canvas = document.querySelector('#canvas');
const layers = document.querySelector('#canvas-layers');
const arms = document.querySelector('#mannequin-arms');
const tray = document.querySelector('#tray-items');
const filters = document.querySelector('#tray-filters');
const mannequinButton = document.querySelector('#outfit-mannequin');

let items = [];
let placements = [];
let selectedId = null;
let activeFilter = ALL;
let gestureStart = null;
// The saved outfit being edited, or null for a new one.
let editedOutfit = null;
// Garments on the canvas: item id -> { element, picture, aspect, home, isOpaque }.
const loaded = new Map();

function readSetting(key) {
  try {
    return localStorage.getItem(key);
  } catch (error) {
    console.error('Settings are unavailable', error);
    return null;
  }
}

function writeSetting(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch (error) {
    console.error('The setting could not be saved', error);
  }
}

function drawPlacement({ itemId, x, y, width }, index) {
  const { element } = loaded.get(itemId);
  const { clientWidth, clientHeight } = canvas;
  element.style.width = `${width * clientHeight}px`;
  element.style.transform =
    `translate(${clientWidth / 2 + x * clientHeight}px, ${y * clientHeight}px) translate(-50%, -50%)`;
  // Even numbers are garments; the arms take the odd number between them.
  element.style.zIndex = index * 2;
  element.classList.toggle('is-selected', itemId === selectedId);
}

function draw() {
  const placedIds = new Set(placements.map(({ itemId }) => itemId));
  for (const [id, { element }] of loaded) {
    if (placedIds.has(id)) continue;
    // Forget it, so a large wardrobe cannot use up the phone's memory.
    element.remove();
    loaded.delete(id);
  }
  placements.forEach((placement, index) => {
    const { element } = loaded.get(placement.itemId);
    if (!element.isConnected) layers.append(element);
    drawPlacement(placement, index);
  });
  arms.style.zIndex = countBehindArms(placements) * 2 - 1;
  for (const button of tray.children) {
    button.setAttribute('aria-pressed', String(placedIds.has(button.dataset.id)));
  }
  document.querySelector('#layer-tools').hidden = !selectedId;
  document.querySelector('#outfit-clear').hidden = placements.length === 0;
  document.querySelector('#outfit-save').disabled = placements.length === 0;
  document.querySelector('#canvas-hint').hidden = placements.length > 0 || items.length === 0;
}

function update(nextPlacements, nextSelectedId) {
  placements = nextPlacements;
  selectedId = nextSelectedId;
  draw();
  if (!editedOutfit) writeSetting(DRAFT_KEY, JSON.stringify(placements));
}

async function createGarment(item) {
  const image = new Image();
  image.src = imageUrl(item);
  await image.decode();
  const { canvas: picture, aspect, home } = await dressGarment(image, item.category);
  picture.setAttribute('role', 'img');
  picture.setAttribute('aria-label', describeItem(item));
  const element = document.createElement('div');
  element.className = 'garment';
  element.append(picture);
  return { element, picture, aspect, home, isOpaque: createMask(picture) };
}

const isPlaced = (id) => placements.some(({ itemId }) => itemId === id);

function remove(id) {
  update(placements.filter(({ itemId }) => itemId !== id), null);
}

async function toggleGarment(item) {
  if (isPlaced(item.id)) {
    remove(item.id);
    return;
  }
  try {
    const garment = await createGarment(item);
    // A double tap can finish loading twice.
    if (isPlaced(item.id)) return;
    loaded.set(item.id, garment);
    update(addPlacement(placements, createPlacement(item, garment.aspect, garment.home)), item.id);
  } catch (error) {
    reportError('Nu am putut pune haina pe pânză. Încearcă din nou.', error);
  }
}

function createTrayButton(item) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'tray-item';
  button.dataset.id = item.id;
  const image = document.createElement('img');
  image.src = imageUrl(item);
  image.alt = describeItem(item);
  image.draggable = false;
  button.append(image);
  button.addEventListener('click', () => toggleGarment(item));
  return button;
}

function createFilter({ id, name }) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'filter';
  button.textContent = name;
  button.setAttribute('aria-pressed', String(id === activeFilter));
  button.addEventListener('click', () => {
    activeFilter = id;
    renderTray();
    draw();
  });
  return button;
}

function renderTray() {
  const groups = CATEGORIES
    .map((category) => ({ ...category, items: itemsInCategory(items, category.id) }))
    .filter((group) => group.items.length > 0);
  if (!groups.some(({ id }) => id === activeFilter)) activeFilter = ALL;
  const shown = groups.filter(({ id }) => activeFilter === ALL || id === activeFilter);
  filters.replaceChildren(...[{ id: ALL, name: 'Toate' }, ...groups].map(createFilter));
  tray.replaceChildren(...shown.flatMap((group) => group.items).map(createTrayButton));
  tray.scrollLeft = 0;
  document.querySelector('#tray').hidden = items.length === 0;
  document.querySelector('#canvas-empty').hidden = items.length > 0;
}

function readPlacements(outfit, byId) {
  if (!outfit) return parseDraft(readSetting(DRAFT_KEY) ?? '[]', (id) => byId.has(id));
  const available = outfit.placements.filter(({ itemId }) => byId.has(itemId));
  if (available.length < outfit.placements.length) showToast('O parte din haine nu mai sunt în dulap.');
  return available;
}

export async function renderOutfit(outfitId, isCurrent) {
  const [nextItems, outfit = null] = await Promise.all([findAllItems(), outfitId ? findOutfit(outfitId) : null]);
  if (!isCurrent()) return;
  if (outfitId && !outfit) {
    showToast('Ținuta nu mai există.');
    window.location.replace('#/tinute');
    return;
  }
  const byId = new Map(nextItems.map((item) => [item.id, item]));
  const draft = readPlacements(outfit, byId);
  const missing = draft.filter(({ itemId }) => !loaded.has(itemId));
  const garments = await Promise.all(missing.map(({ itemId }) => createGarment(byId.get(itemId))));
  if (!isCurrent()) return;
  missing.forEach(({ itemId }, index) => loaded.set(itemId, garments[index]));
  items = nextItems;
  editedOutfit = outfit;
  document.querySelector('#outfit-title').textContent = outfit ? 'Editezi ținuta' : 'Ținută nouă';
  renderTray();
  update(refreshPlacements(draft, (id) => loaded.get(id).home), null);
}

async function save(name) {
  const savedPlacements = placements;
  const previous = editedOutfit;
  const isMannequinVisible = mannequinButton.getAttribute('aria-pressed') === 'true';
  const image = await renderOutfitImage(
    savedPlacements,
    loaded,
    isMannequinVisible ? { body: document.querySelector('#mannequin'), arms } : null,
  );
  const changes = { name, placements: savedPlacements, image };
  const outfit = previous ? updateOutfit(previous, changes) : createOutfit(changes);
  await saveOutfit(outfit);
  releaseImageUrl(outfit.id);
  update([], null);
  showToast('Ținuta a fost salvată');
  window.location.replace('#/tinute');
  requestPersistence().catch((error) => console.error('Persistence request failed', error));
}

function setUpSaving() {
  const dialog = document.querySelector('#save-dialog');
  const saveButton = document.querySelector('#outfit-save');
  const nameInput = document.querySelector('#save-name');
  saveButton.addEventListener('click', () => {
    nameInput.value = editedOutfit?.name ?? '';
    dialog.returnValue = '';
    dialog.showModal();
  });
  dialog.addEventListener('close', async () => {
    if (dialog.returnValue !== 'save') return;
    saveButton.disabled = true;
    try {
      await save(nameInput.value);
    } catch (error) {
      saveButton.disabled = false;
      reportError('Nu am putut salva ținuta. Încearcă din nou.', error);
    }
  });
}

function showMannequin(isVisible) {
  document.querySelector('#mannequin').hidden = !isVisible;
  arms.hidden = !isVisible;
  mannequinButton.setAttribute('aria-pressed', String(isVisible));
}

function setUpCanvasGestures() {
  const current = () => placements.find(({ itemId }) => itemId === selectedId);
  setUpGestures(canvas, {
    onStart(point) {
      const id = pickPlacement(
        placements,
        point,
        (itemId) => loaded.get(itemId).aspect,
        (itemId, u, v) => loaded.get(itemId).isOpaque(u, v),
      );
      update(placements, id);
    },
    onChange() {
      gestureStart = current();
    },
    onMove(from, to) {
      if (!gestureStart || !current()) return;
      const halfWidth = canvas.clientWidth / canvas.clientHeight / 2;
      const moved = transformPlacement(gestureStart, from, to, halfWidth);
      placements = placements.map((placement) => (placement.itemId === moved.itemId ? moved : placement));
      drawPlacement(moved, placements.indexOf(moved));
    },
    onEnd() {
      update(placements, selectedId);
    },
  });
}

export function setUpOutfit() {
  setUpCanvasGestures();
  setUpSaving();
  new ResizeObserver(() => {
    if (canvas.clientHeight > 0) placements.forEach(drawPlacement);
  }).observe(canvas);

  document.querySelector('#layer-front').addEventListener('click', () => update(moveLayer(placements, selectedId, 1), selectedId));
  document.querySelector('#layer-back').addEventListener('click', () => update(moveLayer(placements, selectedId, -1), selectedId));
  document.querySelector('#layer-remove').addEventListener('click', () => remove(selectedId));
  document.querySelector('#outfit-clear').addEventListener('click', async () => {
    const isConfirmed = await confirmAction({
      title: 'Golești pânza?',
      text: 'Hainele rămân în dulap.',
      action: 'Golește',
    });
    if (isConfirmed) update([], null);
  });

  showMannequin(readSetting(MANNEQUIN_KEY) !== 'off');
  mannequinButton.addEventListener('click', () => {
    const isVisible = mannequinButton.getAttribute('aria-pressed') !== 'true';
    showMannequin(isVisible);
    writeSetting(MANNEQUIN_KEY, isVisible ? 'on' : 'off');
  });
}
