export const KINDS = Object.freeze({ idee: 'Am o idee', problema: 'Ceva nu merge' });
export const MAX_TEXT_LENGTH = 1000;

export function validateNote(note) {
  const text = note.text.trim().slice(0, MAX_TEXT_LENGTH);
  if (!text) throw new Error('A note needs text');
  if (!Object.hasOwn(KINDS, note.kind)) throw new Error(`Unknown note kind: ${note.kind}`);
  return Object.freeze({ ...note, text });
}

/** "screen" is the title of the screen she was on, which helps to find a problem later. */
export function createNote({ kind, text, screen }) {
  return validateNote({ id: crypto.randomUUID(), kind, text, screen, createdAt: new Date().toISOString() });
}
