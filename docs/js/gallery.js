import { deleteOutfit, findAllOutfits, findOutfit, saveOutfit } from './db.js';
import { newestFirst, outfitFileName, updateOutfit } from './outfits.js';
import { shareFile } from './share.js';
import { confirmAction, imageUrl, releaseImageUrl, reportError, showToast } from './ui.js';

const UNNAMED = 'Ținută fără nume';
const nameInput = document.querySelector('#saved-name');

let current = null;

function createOutfitCard(outfit) {
  const card = document.createElement('a');
  card.href = `#/tinute/${outfit.id}`;
  card.className = 'outfit-card';
  const image = document.createElement('img');
  image.src = imageUrl(outfit);
  image.alt = outfit.name || UNNAMED;
  image.decoding = 'async';
  card.append(image);
  if (outfit.name) {
    const name = document.createElement('span');
    name.textContent = outfit.name;
    card.append(name);
  }
  return card;
}

export async function renderGallery(param, isCurrent) {
  const outfits = newestFirst(await findAllOutfits());
  if (!isCurrent()) return;
  document.querySelector('#gallery').replaceChildren(...outfits.map(createOutfitCard));
  document.querySelector('#gallery-empty').hidden = outfits.length > 0;
}

export async function renderSaved(id, isCurrent) {
  current = null;
  const content = document.querySelector('#saved');
  content.hidden = true;
  const outfit = await findOutfit(id);
  if (!isCurrent()) return;
  if (!outfit) {
    showToast('Ținuta nu mai există.');
    window.location.replace('#/tinute');
    return;
  }
  current = outfit;
  document.querySelector('#saved-image').src = imageUrl(outfit);
  document.querySelector('#saved-edit').href = `#/tinuta/${outfit.id}`;
  nameInput.value = outfit.name;
  content.hidden = false;
}

async function rename() {
  if (!current) return;
  try {
    current = updateOutfit(current, { name: nameInput.value });
    nameInput.value = current.name;
    await saveOutfit(current);
  } catch (error) {
    reportError('Nu am putut salva numele. Încearcă din nou.', error);
  }
}

async function share() {
  try {
    await shareFile(new File([current.image], outfitFileName(current), { type: current.image.type }));
  } catch (error) {
    reportError('Nu am putut partaja ținuta. Încearcă din nou.', error);
  }
}

async function askAndDelete() {
  const { id } = current;
  const isConfirmed = await confirmAction({
    title: 'Ștergi ținuta?',
    text: 'Hainele rămân în dulap.',
    action: 'Șterge',
  });
  if (!isConfirmed) return;
  try {
    await deleteOutfit(id);
    releaseImageUrl(id);
    current = null;
    showToast('Ținuta a fost ștearsă');
    window.location.replace('#/tinute');
  } catch (error) {
    reportError('Nu am putut șterge ținuta. Încearcă din nou.', error);
  }
}

export function setUpGallery() {
  nameInput.addEventListener('change', rename);
  nameInput.addEventListener('keydown', ({ key }) => {
    if (key === 'Enter') nameInput.blur();
  });
  document.querySelector('#saved-share').addEventListener('click', share);
  document.querySelector('#saved-delete').addEventListener('click', askAndDelete);
}
