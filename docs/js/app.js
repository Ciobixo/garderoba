import { renderAdd, setUpAdd } from './add.js';
import { renderDetail, setUpDetail } from './detail.js';
import { renderGallery, renderSaved, setUpGallery } from './gallery.js';
import { renderOutfit, setUpOutfit } from './outfit.js';
import { parseRoute } from './route.js';
import { reportError } from './ui.js';
import { renderCategory, renderZones } from './wardrobe.js';

const APP_NAME = 'Garderoba';
const WARDROBE_VIEWS = ['dulap', 'categorie', 'adauga', 'haina'];
const RENDERERS = {
  categorie: renderCategory,
  adauga: renderAdd,
  haina: renderDetail,
  tinuta: renderOutfit,
  tinute: renderGallery,
  'tinuta-salvata': renderSaved,
};

let routeVersion = 0;

function markActiveNav(view) {
  const navView = WARDROBE_VIEWS.includes(view) ? 'dulap' : view.replace('tinuta-salvata', 'tinute');
  for (const link of document.querySelectorAll('.nav a')) {
    if (link.dataset.nav === navView) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}

async function showRoute() {
  routeVersion += 1;
  const version = routeVersion;
  const isCurrent = () => version === routeVersion;
  const { view, param } = parseRoute(window.location.hash);

  document.querySelector('dialog[open]')?.close('');
  document.body.dataset.view = view;
  for (const section of document.querySelectorAll('[data-view].screen')) {
    section.hidden = section.dataset.view !== view;
  }
  markActiveNav(view);
  document.querySelector('#add-link').href = view === 'categorie' ? `#/adauga/${param}` : '#/adauga';
  window.scrollTo(0, 0);

  try {
    await RENDERERS[view]?.(param, isCurrent);
  } catch (error) {
    reportError('Nu am putut deschide hainele. Închide și redeschide aplicația.', error);
  }
  if (!isCurrent()) return;
  const heading = document.querySelector(`.screen[data-view="${view}"] h1`);
  document.title = `${heading.textContent} · ${APP_NAME}`;
  if (version > 1) heading.focus({ preventScroll: true });
}

function setUpIntro() {
  const intro = document.querySelector('#intro');
  const close = () => intro.remove();
  intro.addEventListener('click', close);
  intro.addEventListener('animationend', (event) => {
    if (event.target === intro) close();
  });
}

setUpIntro();
setUpAdd();
setUpDetail();
setUpOutfit();
setUpGallery();
renderZones(document.querySelector('#wardrobe'));
showRoute();
window.addEventListener('hashchange', showRoute);
// iOS Safari only applies :active styles when a touch listener exists.
document.addEventListener('touchstart', () => {}, { passive: true });
