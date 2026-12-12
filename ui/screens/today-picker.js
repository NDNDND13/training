// Auswahl „+ Übung für heute“ (#/training/heute, FR-6a): oben „Passt zu heute“ und „Zuletzt gemacht“ (je bis 5),
// darunter alle Übungen nach Gruppen, ohne Suchfeld. Ein Tipp holt die Übung nur in dieses Training (der Plan
// bleibt) und öffnet direkt die Erfassung.

import { findExercise, groupCatalog, displayChip, pickerSuggestions } from '../../domain/exercises.js';
import { TRAINING_ROUTE } from '../../domain/ui-state.js';
import { escapeHtml } from '../format.js';
import { listPictogram } from '../pictogram.js';
import { iconPlus } from '../icons.js';
import { lastText } from './checklist.js';

function row(view, training, entry) {
  const chip = displayChip(entry.chip);
  const last = lastText(view.data, entry, entry.id, training.startedAt);
  return (
    `<li><button type="button" class="pick-row" data-action="addTodayExercise" data-exercise-id="${escapeHtml(entry.id)}">` +
    `${listPictogram(entry)}<span class="exercise-row__text"><span class="exercise-row__name">${escapeHtml(entry.nm)}</span>` +
    (chip || last
      ? `<span class="check-row__sub">${chip ? `<span class="chip">${escapeHtml(chip)}</span>` : ''}${last ? `<span class="check-row__last">${escapeHtml(last)}</span>` : ''}</span>`
      : '') +
    `</span><span class="pick-row__state">${iconPlus()}</span></button></li>`
  );
}

function section(view, training, title, ids) {
  const entries = ids.map((id) => findExercise(view.catalog, id)).filter(Boolean);
  if (!entries.length) return '';
  return `<h2 class="section-title">${title}</h2><ul class="card-list">${entries.map((e) => row(view, training, e)).join('')}</ul>`;
}

export function render(view, { training }) {
  const { fits, recent } = pickerSuggestions(view.data, view.catalog, training);
  // Darunter alle Übungen des Katalogs; eine, die schon im Training ist, öffnet einfach ihre Erfassung.
  const groups = groupCatalog(view.catalog)
    .filter((g) => g.entries.length)
    .map((g) => section(view, training, escapeHtml(g.group), g.entries.map((e) => e.id)))
    .join('');
  return (
    `<button type="button" class="back-link" data-action="ui.navigate" data-route="${TRAINING_ROUTE}">‹ Zurück</button>` +
    `<section class="screen" aria-labelledby="screen-title"><h1 class="title" id="screen-title">Übung für heute</h1>` +
    `<p class="meta">Nur in diesem Training – Ihr Plan bleibt, wie er ist.</p>` +
    section(view, training, 'Passt zu heute', fits) +
    section(view, training, 'Zuletzt gemacht', recent) +
    `${groups}</section>`
  );
}
