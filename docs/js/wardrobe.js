import { CATEGORIES } from './categories.js';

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

export function renderCategory(activeId) {
  const active = CATEGORIES.find(({ id }) => id === activeId);
  const tabs = CATEGORIES.map((category) => {
    const tab = createLink(category, 'tab');
    tab.textContent = category.name;
    if (category.id === activeId) tab.setAttribute('aria-current', 'page');
    return tab;
  });
  const tabBar = document.querySelector('#category-tabs');
  tabBar.replaceChildren(...tabs);
  document.querySelector('#category-title').textContent = active.name;

  const activeTab = tabs.find((tab) => tab.hasAttribute('aria-current'));
  tabBar.scrollLeft = activeTab.offsetLeft - (tabBar.clientWidth - activeTab.offsetWidth) / 2;
}
