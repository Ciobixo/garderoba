import { saveNote } from './db.js';
import { createNote } from './notes.js';
import { reportError, showToast } from './ui.js';

const dialog = document.querySelector('#feedback-dialog');
const form = dialog.querySelector('form');

function currentScreen() {
  return document.querySelector('.screen:not([hidden]) h1')?.textContent ?? '';
}

async function save() {
  const { kind, text } = form.elements;
  try {
    await saveNote(createNote({ kind: kind.value, text: text.value, screen: currentScreen() }));
    // Cleared only once it is safe, so a closed window or an error never loses the text.
    form.reset();
    showToast('Mulțumesc! Am notat.');
  } catch (error) {
    reportError('Nu am putut salva notița. Încearcă din nou.', error);
  }
}

export function setUpFeedback() {
  for (const button of document.querySelectorAll('[data-feedback]')) {
    button.addEventListener('click', () => {
      dialog.returnValue = '';
      dialog.showModal();
    });
  }
  dialog.addEventListener('close', () => {
    if (dialog.returnValue === 'save') save();
  });
}
