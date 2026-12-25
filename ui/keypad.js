// Zifferntastatur als Blatt von unten (DESIGN.md „Zifferntastatur“): Anzeige 56 px, 3 × 4 Tasten à 68 px,
// darunter „Abbrechen“ (Bediengrau) und gelbes „OK“. Eigene Tasten, keine iOS-Systemtastatur.

import { iconBackspace } from './icons.js';
import { escapeHtml } from './format.js';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ','];

function key(k) {
  return `<button type="button" class="keypad__key" data-action="ui.keypadKey" data-key="${k}">${k}</button>`;
}

// `optional`: wahlweises Zusatzgewicht – Knopf „Ohne Gewicht“ und Hinweis, wenn „OK“ ohne Wert gedrückt wurde.
export function renderKeypad(overlay, title = 'Gewicht eingeben', { optional = false } = {}) {
  const empty = !(Number(overlay.buffer.replace(',', '.')) >= 0.125); // leer, nur Komma oder rundet auf 0 kg
  const shown = overlay.buffer ? escapeHtml(overlay.buffer) : '–';
  const keys =
    KEYS.slice(0, 9).map(key).join('') +
    key(',') +
    key('0') +
    `<button type="button" class="keypad__key" data-action="ui.keypadDelete" aria-label="Löschen">${iconBackspace()}</button>`;
  return (
    `<div class="scrim scrim--keypad" data-action="ui.closeOverlay"></div>` +
    `<div class="sheet keypad" role="dialog" aria-modal="true" aria-labelledby="keypad-title">` +
    `<p class="keypad__title" id="keypad-title">${escapeHtml(title)}</p>` +
    `<p class="keypad__show${overlay.error ? ' keypad__show--error' : ''}" role="status"><span class="keypad__num">${shown}</span><span class="keypad__unit">kg</span></p>` +
    (overlay.error && empty ? '<p class="keypad__hint" role="alert">Bitte mehr als 0 kg eingeben</p>' : '') +
    `<div class="keypad__keys">${keys}</div>` +
    (optional ? '<button type="button" class="button-outline keypad__none" data-action="ui.noWeight">Ohne Gewicht</button>' : '') +
    `<div class="keypad__buttons"><button type="button" class="button-cancel" data-action="ui.closeOverlay">Abbrechen</button>` +
    `<button type="button" class="button-continue" data-action="keypadOk">OK</button></div></div>`
  );
}
