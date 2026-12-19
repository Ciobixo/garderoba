import { isCategory } from './categories.js';

const MAIN_VIEWS = ['dulap', 'tinuta', 'tinute', 'setari'];

/** Turns a URL hash such as "#/dulap/rochii" into the screen to show. */
export function parseRoute(hash) {
  const [view, param] = hash.replace(/^#\/?/, '').split('/');
  if (view === 'dulap' && isCategory(param)) return { view: 'categorie', param };
  if (view === 'adauga') return { view, param: isCategory(param) ? param : null };
  if ((view === 'haina' || view === 'tinuta') && param) return { view, param };
  if (view === 'tinute' && param) return { view: 'tinuta-salvata', param };
  if (view === 'setari' && param === 'statistici') return { view: 'statistici', param: null };
  return { view: MAIN_VIEWS.includes(view) ? view : 'dulap', param: null };
}
