// Bildschirm „Plan bearbeiten“ (#/plan/<id>): Umbenennen, je Übung „Ziel 3 × 12 ✎“ und Kreuz,
// „+ Übung hinzufügen“, „Plan löschen“ (Umriss, Bestätigungsdialog).

import { exerciseSettings, findExercise, displayChip, isPerSide } from '../../domain/exercises.js';
import { PLANS_ROUTE, pickerRoute } from '../../domain/ui-state.js';
import { escapeHtml, goalText } from '../format.js';
import { listPictogram } from '../pictogram.js';
import { iconPlus, iconPen, iconCross, iconTrash } from '../icons.js';

function row(view, plan, id) {
  const entry = findExercise(view.catalog, id);
  if (!entry) return '';
  const settings = exerciseSettings(view.data, view.catalog, id);
  const chip = displayChip(entry.chip);
  const goal = goalText(settings, isPerSide(id));
  return (
    `<li class="exercise-row">${listPictogram(entry)}<span class="exercise-row__text">` +
    `<span class="exercise-row__name">${escapeHtml(entry.nm)}</span>` +
    (chip ? `<span class="chip">${escapeHtml(chip)}</span>` : '') +
    `<button type="button" class="goal-link" data-action="openGoal" data-exercise-id="${escapeHtml(id)}" aria-label="${escapeHtml(`${entry.nm}: ${goal} ändern`)}">${goal} ${iconPen(20)}</button></span>` +
    `<button type="button" class="icon-button" data-action="openDialog" data-dialog="remove-exercise" data-plan-id="${escapeHtml(plan.id)}" data-exercise-id="${escapeHtml(id)}" aria-label="${escapeHtml(entry.nm)} aus dem Plan entfernen">${iconCross()}</button></li>`
  );
}

export function render(view, { plan }) {
  const rows = plan.exerciseIds.map((id) => row(view, plan, id)).join('');
  const list = rows
    ? `<ul class="card-list exercise-list">${rows}</ul>`
    : '<p class="placeholder">Noch keine Übungen. Fügen Sie Übungen hinzu.</p>';
  return (
    `<button type="button" class="back-link" data-action="ui.navigate" data-route="${PLANS_ROUTE}">‹ Pläne</button>` +
    `<section class="screen" aria-labelledby="screen-title"><div class="title-row"><h1 class="title" id="screen-title">${escapeHtml(plan.name)}</h1>` +
    `<button type="button" class="button-outline title-row__btn" data-action="ui.openSheet" data-sheet="rename" data-plan-id="${escapeHtml(plan.id)}">${iconPen(20)}<span>Umbenennen</span></button></div>` +
    `${list}<button type="button" class="add-button" data-action="ui.navigate" data-route="${escapeHtml(pickerRoute(plan.id))}">${iconPlus()}<span>Übung hinzufügen</span></button>` +
    `<button type="button" class="button-outline danger-button" data-action="openDialog" data-dialog="delete-plan" data-plan-id="${escapeHtml(plan.id)}">${iconTrash()}<span>Plan löschen</span></button></section>`
  );
}
