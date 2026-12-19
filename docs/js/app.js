import { parseRoute } from './route.js';
import { renderCategory, renderZones } from './wardrobe.js';

const APP_NAME = 'Garderoba';

function showRoute() {
  const { view, category } = parseRoute(window.location.hash);
  for (const section of document.querySelectorAll('[data-view]')) {
    section.hidden = section.dataset.view !== view;
  }
  if (category) renderCategory(category);

  const navView = view === 'categorie' ? 'dulap' : view;
  for (const link of document.querySelectorAll('.nav a')) {
    if (link.dataset.nav === navView) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }

  const heading = document.querySelector(`[data-view="${view}"] h1`);
  document.title = `${heading.textContent} · ${APP_NAME}`;
  window.scrollTo(0, 0);
  return heading;
}

function changeRoute() {
  showRoute().focus({ preventScroll: true });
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
renderZones(document.querySelector('#wardrobe'));
showRoute();
window.addEventListener('hashchange', changeRoute);
// iOS Safari only applies :active styles when a touch listener exists.
document.addEventListener('touchstart', () => {}, { passive: true });
