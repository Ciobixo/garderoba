import { CATEGORIES, categoryName } from './categories.js';
import { findAllItems } from './db.js';
import { COLORS, itemsInCategory } from './items.js';
import { imageUrl } from './ui.js';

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

function describe(item) {
  const color = COLORS.find(({ id }) => id === item.color)?.name;
  return [categoryName(item.category), color, item.notes, item.favorite && 'favorit']
    .filter(Boolean)
    .join(', ');
}

function createItemCard(item) {
  const card = document.createElement('a');
  card.href = `#/haina/${item.id}`;
  card.className = 'item-card';
  card.classList.toggle('is-favorite', item.favorite);
  const image = document.createElement('img');
  image.src = imageUrl(item);
  image.alt = describe(item);
  image.decoding = 'async';
  card.append(image);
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
  grid.replaceChildren(...items.map(createItemCard));
  empty.hidden = items.length > 0;
}
