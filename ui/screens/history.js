// Bildschirm „Verlauf“ (FR-24): oben Kraft-Entwicklung (Story 3.3), darunter Monate → KW → Tageszeilen.
// Studio-Tage antippbar → Trainingstag; Heim-Tage (✓) nicht.

import { historyMonths } from '../../domain/history.js';
import { monthTitle, dayMonthShort } from '../../domain/dates.js';
import { dayRoute } from '../../domain/ui-state.js';
import { escapeHtml } from '../format.js';
import { arrowHtml, arrowWord } from '../arrows.js';

export function dayRow(row) {
  const inner =
    `<span class="day-row__wd">${row.weekday}</span><span class="day-row__date">${dayMonthShort(row.at)}</span><span class="day-row__name">${escapeHtml(row.name)}</span>` +
    (row.kind === 'home' ? `<span class="day-row__mark" role="img" aria-label="erledigt">✓</span>` : `<span class="day-row__mark">${arrowHtml(row.arrow)}</span>`);
  if (row.kind === 'home') return `<li class="day-row day-row--home">${inner}</li>`;
  return `<li><button type="button" class="day-row" data-action="ui.navigate" data-route="${escapeHtml(dayRoute(row.trainingId))}">${inner}</button></li>`;
}

export function weekCard(week) {
  return `<div class="week-card"><p class="week-card__kw">KW ${week.week}</p><ul class="week-card__rows">${week.rows.map(dayRow).join('')}</ul></div>`;
}

// `trend` wird von Story 3.3 eingesetzt (Kraft-Entwicklung).
export function render(view, { trend = '' } = {}) {
  const months = historyMonths(view.data);
  const head = `<h1 class="title" id="screen-title">Verlauf</h1>`;
  if (!months.length) return `<section class="screen" aria-labelledby="screen-title">${head}<p class="placeholder">Noch keine Trainings.</p></section>`;
  const body = months
    .map(
      (m) =>
        `<div class="month-head"><h2 class="month-head__title">${monthTitle(m.key)}</h2>` +
        (m.arrow ? `<span class="month-head__rating">Monat ${arrowWord(m.arrow)}</span>` : '') +
        `</div><div class="card-list">${m.weeks.map(weekCard).join('')}</div>`
    )
    .join('');
  return `<section class="screen history" aria-labelledby="screen-title">${head}${trend}${body}</section>`;
}
