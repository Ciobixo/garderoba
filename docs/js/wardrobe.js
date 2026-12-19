import { CATEGORIES, categoryName } from './categories.js';
import { findAllItems } from './db.js';
import { itemsInCategory } from './items.js';
import { showPictures } from './pictures.js';
import { describeItem } from './ui.js';

const SHELF_CATEGORIES = ['incaltaminte', 'accesorii'];

function createLink(category, className) {
  const link = document.createElement('a');
  link.href = `#/dulap/${category.id}`;
  link.className = className;
  return link;
}

/** Places one tappable link over each zone of the wardrobe image. */
export function renderZones(container) {
  const links = CATEGORIES.map((category) => {
    const link = createLink(category, 'zone');
    for (const [side, percent] of Object.entries(category.zone)) {
      link.style[side] = `${percent}%`;
    }
    const label = document.createElement('span');
    label.className = 'zone-label';
    label.textContent = category.name;
    link.append(label);
    return link;
  });
  container.append(...links);
}

function renderTabs(activeId) {
  const tabs = CATEGORIES.map((category) => {
    const tab = createLink(category, 'tab');
    tab.textContent = category.name;
    if (category.id === activeId) tab.setAttribute('aria-current', 'page');
    return tab;
  });
  const tabBar = document.querySelector('#category-tabs');
  tabBar.replaceChildren(...tabs);
  const activeTab = tabs.find((tab) => tab.hasAttribute('aria-current'));
  tabBar.scrollLeft = activeTab.offsetLeft - (tabBar.clientWidth - activeTab.offsetWidth) / 2;
}

function createItemCard(item) {
  const card = document.createElement('a');
  card.href = `#/haina/${item.id}`;
  card.className = 'hanging';
  const image = document.createElement('img');
  image.alt = describeItem(item);
  // The garment swings into place once its picture is ready.
  image.addEventListener('load', () => card.classList.add('is-ready'), { once: true });
  card.append(image);
  if (item.favorite) card.append(document.querySelector('#favorite-mark').content.cloneNode(true));
  return card;
}

/** "isCurrent" guards against showing a category the user has already left. */
export async function renderCategory(categoryId, isCurrent) {
  document.querySelector('#category-title').textContent = categoryName(categoryId);
  renderTabs(categoryId);
  const grid = document.querySelector('#category-items');
  const empty = document.querySelector('#category-empty');
  grid.replaceChildren();
  empty.hidden = true;

  const items = itemsInCategory(await findAllItems(), categoryId);
  if (!isCurrent()) return;
  const cards = items.map(createItemCard);
  grid.dataset.category = categoryId;
  grid.classList.toggle('is-shelf', SHELF_CATEGORIES.includes(categoryId));
  grid.replaceChildren(...cards);
  empty.hidden = items.length > 0;
  showPictures(items.map((item, index) => [item, cards[index].querySelector('img')]), isCurrent);
}
