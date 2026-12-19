import { CATEGORIES } from './categories.js';
import { findAllItems } from './db.js';
import { setUpGestures } from './gestures.js';
import { itemsInCategory } from './items.js';
import { createMask } from './masks.js';
import {
  addPlacement, createPlacement, moveLayer, parseDraft, pickPlacement, transformPlacement,
} from './placement.js';
import { confirmAction, describeItem, imageUrl, reportError } from './ui.js';

const DRAFT_KEY = 'outfit-draft';
const SILHOUETTE_KEY = 'outfit-silhouette';
const ALL = 'toate';

const canvas = document.querySelector('#canvas');
const layers = document.querySelector('#canvas-layers');
const tray = document.querySelector('#tray-items');
const filters = document.querySelector('#tray-filters');
const silhouetteButton = document.querySelector('#outfit-silhouette');

let items = [];
let placements = [];
let selectedId = null;
let activeFilter = ALL;
let gestureStart = null;
// Loaded garments: item id -> { element, aspect, isOpaque }.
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
  element.style.zIndex = index;
  element.classList.toggle('is-selected', itemId === selectedId);
}

function draw() {
  const placedIds = new Set(placements.map(({ itemId }) => itemId));
  for (const [id, { element }] of loaded) {
    if (!placedIds.has(id)) element.remove();
  }
  placements.forEach((placement, index) => {
    const { element } = loaded.get(placement.itemId);
    if (!element.isConnected) layers.append(element);
    drawPlacement(placement, index);
  });
  for (const button of tray.children) {
    button.setAttribute('aria-pressed', String(placedIds.has(button.dataset.id)));
  }
  document.querySelector('#outfit-header').hidden = Boolean(selectedId);
  document.querySelector('#layer-tools').hidden = !selectedId;
  document.querySelector('#outfit-clear').disabled = placements.length === 0;
  document.querySelector('#canvas-hint').hidden = placements.length > 0 || items.length === 0;
}

function update(nextPlacements, nextSelectedId) {
  placements = nextPlacements;
  selectedId = nextSelectedId;
  draw();
  writeSetting(DRAFT_KEY, JSON.stringify(placements));
}

async function loadGarment(item) {
  if (loaded.has(item.id)) return;
  const image = new Image();
  image.src = imageUrl(item);
  image.alt = describeItem(item);
  image.draggable = false;
  await image.decode();
  const element = document.createElement('div');
  element.className = 'garment';
  element.append(image);
  loaded.set(item.id, {
    element,
    aspect: image.naturalWidth / image.naturalHeight,
    isOpaque: createMask(image),
  });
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
    await loadGarment(item);
    // A double tap can finish loading twice.
    if (isPlaced(item.id)) return;
    update(addPlacement(placements, createPlacement(item, loaded.get(item.id).aspect)), item.id);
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

export async function renderOutfit(param, isCurrent) {
  const nextItems = await findAllItems();
  const byId = new Map(nextItems.map((item) => [item.id, item]));
  const draft = parseDraft(readSetting(DRAFT_KEY) ?? '[]', (id) => byId.has(id));
  await Promise.all(draft.map(({ itemId }) => loadGarment(byId.get(itemId))));
  if (!isCurrent()) return;
  items = nextItems;
  renderTray();
  update(draft, null);
}

function showSilhouette(isVisible) {
  document.querySelector('#silhouette').hidden = !isVisible;
  silhouetteButton.setAttribute('aria-pressed', String(isVisible));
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

  showSilhouette(readSetting(SILHOUETTE_KEY) !== 'off');
  silhouetteButton.addEventListener('click', () => {
    const isVisible = silhouetteButton.getAttribute('aria-pressed') !== 'true';
    showSilhouette(isVisible);
    writeSetting(SILHOUETTE_KEY, isVisible ? 'on' : 'off');
  });
}
