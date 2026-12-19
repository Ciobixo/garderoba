// Zones are percentages of the wardrobe image, so they fit any iPhone.
// When the final wardrobe image arrives, only these numbers need to change.
export const CATEGORIES = Object.freeze([
  { id: 'topuri', name: 'Topuri', zone: { left: 4.9, top: 4.1, width: 90.2, height: 23.3 } },
  { id: 'rochii', name: 'Rochii', zone: { left: 4.9, top: 28.7, width: 44, height: 33.2 } },
  { id: 'geci', name: 'Geci', zone: { left: 51.1, top: 28.7, width: 44, height: 33.2 } },
  { id: 'pantaloni', name: 'Pantaloni și fuste', zone: { left: 4.9, top: 63.2, width: 90.2, height: 10.8 } },
  { id: 'accesorii', name: 'Accesorii', zone: { left: 4.9, top: 75, width: 90.2, height: 9.2 } },
  { id: 'incaltaminte', name: 'Încălțăminte', zone: { left: 4.9, top: 85.1, width: 90.2, height: 11.2 } },
]);

export function isCategory(id) {
  return CATEGORIES.some((category) => category.id === id);
}

export function categoryName(id) {
  return CATEGORIES.find((category) => category.id === id).name;
}
