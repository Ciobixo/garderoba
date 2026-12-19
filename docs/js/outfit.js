import { createCatalogGarment } from './catalog.js';
import { CATEGORIES } from './categories.js';
import { findAllItems, findOutfit, requestPersistence, saveOutfit } from './db.js';
import { arrangeCollage, createCollagePlacement } from './collage.js';
import { dressGarment } from './dress.js';
import { setUpGestures } from './gestures.js';
import { isIroned, itemsInCategory } from './items.js';
import { createOutfit, MODES, modeOf, updateOutfit } from './outfits.js';
import { createMask } from './masks.js';
import {
  addPlacement, countBehindArms, createPlacement, moveLayer, parseDraft, pickPlacement, refreshPlacements, transformPlacement,
} from './placement.js';
import { showPictures } from './pictures.js';
import { renderOutfitImage } from './render.js';
import { readSetting, writeSetting } from './settings.js';
import { confirmAction, describeItem, imageUrl, releaseImageUrl, reportError, showToast } from './ui.js';

const DRAFT_KEY = 'outfit-draft-3';
const MODE_KEY = 'outfit-mode';
const [MANNEQUIN, COLLAGE] = MODES;
// A finger that moved less than this, in canvas units, only tapped.
const TAP_REACH = 0.01;
const ALL = 'toate';

const canvas = document.querySelector('#canvas');
const layers = document.querySelector('#canvas-layers');
const arms = document.querySelector('#mannequin-arms');
const tray = document.querySelector('#tray-items');
const filters = document.querySelector('#tray-filters');
const modeButtons = [...document.querySelectorAll('#outfit-modes button')];

let items = [];
let placements = [];
let selectedId = null;
let activeFilter = ALL;
let gestureStart = null;
let mode = MANNEQUIN;
// Placements of the mode not shown now, so switching back keeps what was moved by hand.
let parked = [];
// The saved outfit being edited, or null for a new one.
let editedOutfit = null;
// Garments on the canvas: item id -> { element, picture, aspect, isOpaque, category } and,
// depending on the mode, "home" on the mannequin or "size" in a collage.
const loaded = new Map();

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

async function prepareWornGarment(image, category, options) {
  const { canvas: picture, aspect, home } = await dressGarment(image, category, options);
  return { picture, aspect, home };
}

async function prepareCollageGarment(image, category, options) {
  const { picture, size } = await createCatalogGarment(image, category, options);
  return { picture, aspect: picture.width / picture.height, size };
}

async function createGarment(item) {
  const image = new Image();
  image.src = imageUrl(item);
  await image.decode();
  const garment = await (mode === COLLAGE ? prepareCollageGarment : prepareWornGarment)(image, item.category, { isIroned: isIroned(item) });
  const { picture } = garment;
  picture.setAttribute('role', 'img');
  picture.setAttribute('aria-label', describeItem(item));
  const element = document.createElement('div');
  element.className = 'garment';
  element.append(picture);
  return { ...garment, element, category: item.category, isIroned: isIroned(item), isOpaque: createMask(picture) };
}

const isPlaced = (id) => placements.some(({ itemId }) => itemId === id);

/** A collage finds new places for its garments after each change; the mannequin needs none. */
function arrange(nextPlacements) {
  if (mode !== COLLAGE) return nextPlacements;
  return arrangeCollage(nextPlacements, (id) => ({ category: loaded.get(id).category, ...loaded.get(id).size }));
}

function add(item, garment) {
  loaded.set(item.id, garment);
  const placement = mode === COLLAGE
    ? createCollagePlacement(item, garment.size)
    : createPlacement(item, garment.aspect, garment.home);
  return addPlacement(placements, placement);
}

function remove(id) {
  update(arrange(placements.filter(({ itemId }) => itemId !== id)), null);
}

async function toggleGarment(item) {
  if (isPlaced(item.id)) {
    remove(item.id);
    return;
  }
  try {
    const usedMode = mode;
    const garment = await createGarment(item);
    // A double tap can finish loading twice, and the mode can change meanwhile.
    if (isPlaced(item.id) || usedMode !== mode) return;
    // In a collage the layer buttons would cover other garments, so they wait for a tap.
    update(arrange(add(item, garment)), mode === COLLAGE ? null : item.id);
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
  const shownItems = shown.flatMap((group) => group.items);
  const buttons = shownItems.map(createTrayButton);
  tray.replaceChildren(...buttons);
  const [first] = buttons;
  showPictures(
    shownItems.map((item, index) => [item, buttons[index].querySelector('img')]),
    () => first.isConnected && !first.closest('.screen').hidden,
  );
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

/** Forgets garments whose category or ironing was changed on their own screen meanwhile. */
function dropChanged(byId) {
  for (const [id, garment] of loaded) {
    const item = byId.get(id);
    if (item && item.category === garment.category && isIroned(item) === garment.isIroned) continue;
    garment.element.remove();
    loaded.delete(id);
    placements = placements.filter(({ itemId }) => itemId !== id);
  }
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
  showMode(outfit ? modeOf(outfit) : readMode());
  parked = [];
  const draft = readPlacements(outfit, byId);
  dropChanged(byId);
  const missing = draft.filter(({ itemId }) => !loaded.has(itemId));
  const garments = await Promise.all(missing.map(({ itemId }) => createGarment(byId.get(itemId))));
  if (!isCurrent()) return;
  missing.forEach(({ itemId }, index) => loaded.set(itemId, garments[index]));
  items = nextItems;
  editedOutfit = outfit;
  document.querySelector('#outfit-title').textContent = outfit ? 'Editezi ținuta' : 'Ținută nouă';
  renderTray();
  update(mode === COLLAGE ? draft : refreshPlacements(draft, (id) => loaded.get(id).home), null);
}

async function save(name) {
  const savedPlacements = placements;
  const previous = editedOutfit;
  const image = await renderOutfitImage(
    savedPlacements,
    loaded,
    mode === MANNEQUIN ? { body: document.querySelector('#mannequin'), arms } : null,
  );
  const changes = { name, placements: savedPlacements, image, mode };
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

const readMode = () => modeOf({ mode: readSetting(MODE_KEY) });

/** Shows or hides the mannequin. Garments look different in each mode, so loaded ones are dropped. */
function showMode(nextMode) {
  if (nextMode !== mode) {
    for (const { element } of loaded.values()) element.remove();
    loaded.clear();
    // Never keep a placement whose garment is gone, even for a tap while the new ones load.
    placements = [];
  }
  mode = nextMode;
  document.querySelector('#mannequin').hidden = mode !== MANNEQUIN;
  arms.hidden = mode !== MANNEQUIN;
  for (const button of modeButtons) button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
}

/** Keeps the same garments; those placed before in the new mode return to where they were. */
async function switchMode(nextMode) {
  if (nextMode === mode) return;
  const screen = canvas.closest('.screen');
  const previous = { mode, placements };
  const known = new Map(parked.map((placement) => [placement.itemId, placement]));
  const placedItems = placements.map(({ itemId }) => items.find(({ id }) => id === itemId));
  screen.inert = true;
  try {
    showMode(nextMode);
    const garments = await Promise.all(placedItems.map(createGarment));
    placements = [];
    placedItems.forEach((item, index) => {
      const added = add(item, garments[index]);
      placements = added.map((placement) => (placement.itemId === item.id && known.get(item.id)) || placement);
    });
    parked = previous.placements;
    update(arrange(placements), null);
    if (!editedOutfit) writeSetting(MODE_KEY, mode);
  } catch (error) {
    showMode(previous.mode);
    update([], null);
    reportError('Nu am putut schimba ținuta. Pune hainele din nou.', error);
  } finally {
    screen.inert = false;
  }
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
      const changed = transformPlacement(gestureStart, from, to, halfWidth);
      const isTap = Math.hypot(to.x - from.x, to.y - from.y) < TAP_REACH && to.distance === from.distance;
      const moved = { ...changed, isMoved: Boolean(gestureStart.isMoved) || !isTap };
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

  for (const button of modeButtons) button.addEventListener('click', () => switchMode(button.dataset.mode));
}
