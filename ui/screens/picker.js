// Bildschirm „Übung hinzufügen“ (#/plan/<id>/hinzufuegen): alle Katalog-Übungen nach Gruppen.
// Tipp nimmt die Übung auf bzw. wieder heraus; die Scrollposition hält app.js (AD-15).

import { groupCatalog, displayChip } from '../../domain/exercises.js';
import { planRoute } from '../../domain/ui-state.js';
import { escapeHtml } from '../format.js';
import { listPictogram } from '../pictogram.js';
import { iconPlus, iconCheck } from '../icons.js';

function row(entry, plan) {
  const inPlan = plan.exerciseIds.includes(entry.id);
  const chip = displayChip(entry.chip);
  return (
    `<li><button type="button" class="pick-row${inPlan ? ' pick-row--in' : ''}" aria-pressed="${inPlan}" data-action="togglePlanExercise" data-plan-id="${escapeHtml(plan.id)}" data-exercise-id="${escapeHtml(entry.id)}">` +
    `${listPictogram(entry)}<span class="exercise-row__text"><span class="exercise-row__name">${escapeHtml(entry.nm)}</span>` +
    (chip ? `<span class="chip">${escapeHtml(chip)}</span>` : '') +
    `</span><span class="pick-row__state">${inPlan ? iconCheck() : iconPlus()}</span></button></li>`
  );
}

export function render(view, { plan }) {
  const groups = groupCatalog(view.catalog)
    .filter((g) => g.entries.length)
    .map((g) => `<h2 class="section-title">${escapeHtml(g.group)}</h2><ul class="card-list">${g.entries.map((e) => row(e, plan)).join('')}</ul>`)
    .join('');
  return (
    `<button type="button" class="back-link" data-action="ui.navigate" data-route="${escapeHtml(planRoute(plan.id))}">‹ Fertig</button>` +
    `<section class="screen" aria-labelledby="screen-title"><h1 class="title" id="screen-title">Übung hinzufügen</h1>` +
    `<p class="meta">${escapeHtml(plan.name)}</p>${groups}</section>`
  );
}
