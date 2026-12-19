import { CATEGORIES } from './categories.js';

const MAIN_VIEWS = ['dulap', 'tinuta', 'tinute', 'setari'];

/** Turns a URL hash such as "#/dulap/rochii" into the screen to show. */
export function parseRoute(hash) {
  const [view, category] = hash.replace(/^#\/?/, '').split('/');
  if (view === 'dulap' && CATEGORIES.some(({ id }) => id === category)) {
    return { view: 'categorie', category };
  }
  return { view: MAIN_VIEWS.includes(view) ? view : 'dulap', category: null };
}
