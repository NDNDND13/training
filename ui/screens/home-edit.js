// „Heim-Einheit bearbeiten“ (#/heim/<id>): Hinweis, Umbenennen, „Heim-Einheit löschen“ (Dialog;
// abgehakte Tage bleiben im Verlauf).

import { PLANS_ROUTE } from '../../domain/ui-state.js';
import { escapeHtml } from '../format.js';
import { iconPen, iconTrash } from '../icons.js';

export function render(view, { plan }) {
  return (
    `<button type="button" class="back-link" data-action="ui.navigate" data-route="${PLANS_ROUTE}">‹ Pläne</button>` +
    `<section class="screen" aria-labelledby="screen-title"><div class="title-row"><h1 class="title" id="screen-title">${escapeHtml(plan.name)}</h1>` +
    `<button type="button" class="button-outline title-row__btn" data-action="ui.openSheet" data-sheet="rename" data-plan-id="${escapeHtml(plan.id)}">${iconPen(20)}<span>Umbenennen</span></button></div>` +
    `<p class="placeholder">Heim-Einheiten haben keine Übungen. Sie haken sie auf der Startseite mit einem Tipp für den Tag ab.</p>` +
    `<button type="button" class="button-outline danger-button" data-action="openDialog" data-dialog="delete-plan" data-plan-id="${escapeHtml(plan.id)}">${iconTrash()}<span>Heim-Einheit löschen</span></button></section>`
  );
}
