// „Übungen“ (#/uebungen, FR-1): alle Übungen nach 5 Gruppen mit Startbild, Name, Gerät, „›“.

import { groupCatalog, displayChip } from '../../domain/exercises.js';
import { PLANS_ROUTE, exerciseSettingsRoute } from '../../domain/ui-state.js';
import { escapeHtml } from '../format.js';
import { listPictogram } from '../pictogram.js';

function row(entry) {
  const chip = displayChip(entry.chip);
  return (
    `<li><button type="button" class="check-row" data-action="ui.navigate" data-route="${escapeHtml(exerciseSettingsRoute(entry.id))}">` +
    `${listPictogram(entry)}<span class="exercise-row__text"><span class="exercise-row__name">${escapeHtml(entry.nm)}</span>` +
    (chip ? `<span class="chip">${escapeHtml(chip)}</span>` : '') +
    `</span><span class="check-row__state" aria-hidden="true"><span class="check-row__chev">›</span></span></button></li>`
  );
}

export function render(view) {
  const groups = groupCatalog(view.catalog)
    .filter((g) => g.entries.length)
    .map((g) => `<h2 class="section-title">${escapeHtml(g.group)}</h2><ul class="card-list">${g.entries.map(row).join('')}</ul>`)
    .join('');
  return (
    `<button type="button" class="back-link" data-action="ui.navigate" data-route="${PLANS_ROUTE}">‹ Pläne</button>` +
    `<section class="screen" aria-labelledby="screen-title"><h1 class="title" id="screen-title">Übungen</h1>` +
    `<p class="meta">Antippen: Ziel, Gewichtsleiter, Notiz</p>${groups}</section>`
  );
}
