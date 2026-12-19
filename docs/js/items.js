import { isCategory } from './categories.js';

export const COLORS = Object.freeze([
  { id: 'alb', name: 'Alb', value: '#FFFFFF' },
  { id: 'bej', name: 'Bej', value: '#DCC7AA' },
  { id: 'maro', name: 'Maro', value: '#7A5238' },
  { id: 'gri', name: 'Gri', value: '#9A9A9D' },
  { id: 'negru', name: 'Negru', value: '#222222' },
  { id: 'roz', name: 'Roz', value: '#E8A5B5' },
  { id: 'rosu', name: 'Roșu', value: '#B92B35' },
  { id: 'galben', name: 'Galben', value: '#E9C34A' },
  { id: 'verde', name: 'Verde', value: '#5E8560' },
  { id: 'albastru', name: 'Albastru', value: '#3F6BA8' },
  { id: 'mov', name: 'Mov', value: '#8562A5' },
  { id: 'colorat', name: 'Colorat', value: 'conic-gradient(#E8A5B5, #E9C34A, #5E8560, #3F6BA8, #E8A5B5)' },
]);

export const MAX_NOTES_LENGTH = 500;

export function validateItem(item) {
  if (!isCategory(item.category)) throw new Error(`Unknown category: ${item.category}`);
  if (item.color !== null && !COLORS.some(({ id }) => id === item.color)) {
    throw new Error(`Unknown color: ${item.color}`);
  }
  if (!(item.image instanceof Blob)) throw new Error('A garment needs an image');
  return Object.freeze({ ...item, notes: item.notes.trim().slice(0, MAX_NOTES_LENGTH) });
}

/** Garments saved before ironing existed are ironed too. */
export const isIroned = (item) => item.isIroned !== false;

export function createItem({ category, image, color = null, notes = '' }) {
  return validateItem({
    id: crypto.randomUUID(),
    category,
    image,
    color,
    notes,
    favorite: false,
    isIroned: true,
    createdAt: new Date().toISOString(),
  });
}

export function updateItem(item, changes) {
  return validateItem({ ...item, ...changes });
}

export function itemsInCategory(items, category) {
  return items
    .filter((item) => item.category === category)
    .toSorted((a, b) => b.createdAt.localeCompare(a.createdAt));
}
