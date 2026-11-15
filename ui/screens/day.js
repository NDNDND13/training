// Trainingstag (#/tag/<id>): jede Übung mit Pfeil und allen Sätzen; ausgelassene mit „–“ (nicht antippbar).
// Tipp auf eine Übung → Fortschritt dieser Übung, „‹ Zurück“ führt wieder hierher.

import { trainingDay } from '../../domain/history.js';
import { findExercise } from '../../domain/exercises.js';
import { WEEKDAYS_LONG, MONTHS } from '../../domain/dates.js';
import { HISTORY_ROUTE, dayRoute, progressRoute } from '../../domain/ui-state.js';
import { escapeHtml, setShort } from '../format.js';
import { arrowHtml } from '../arrows.js';
import { listPictogram } from '../pictogram.js';

export function dayTitle(ms) {
  const d = new Date(ms);
  return `${WEEKDAYS_LONG[d.getDay()]}, ${d.getDate()}. ${MONTHS[d.getMonth()]}`;
}

function row(view, trainingId, ex) {
  const entry = findExercise(view.catalog, ex.exerciseId);
  const name = entry ? entry.nm : ex.exerciseId;
  if (!ex.sets.length) {
    return `<li class="drow drow--skipped">${listPictogram(entry)}<span class="drow__text"><span class="drow__name">${escapeHtml(name)}</span><span class="drow__sets">ausgelassen</span></span><span class="drow__arrow arrow--skipped">–</span></li>`;
  }
  const sets = ex.sets.map((s) => escapeHtml(setShort(s))).join(' · ');
  return (
    `<li><button type="button" class="drow" data-action="ui.navigate" data-route="${escapeHtml(progressRoute(ex.exerciseId, dayRoute(trainingId)))}">` +
    `${listPictogram(entry)}<span class="drow__text"><span class="drow__name">${escapeHtml(name)}</span><span class="drow__sets">${sets}</span></span>` +
    `<span class="drow__arrow">${arrowHtml(ex.arrow)}</span></button></li>`
  );
}

export function render(view, { trainingId }) {
  const day = trainingDay(view.data, trainingId);
  if (!day) return '';
  const t = day.training;
  return (
    `<button type="button" class="back-link" data-action="ui.navigate" data-route="${HISTORY_ROUTE}">‹ Verlauf</button>` +
    `<section class="screen" aria-labelledby="screen-title"><h1 class="title" id="screen-title">${dayTitle(t.startedAt)}</h1>` +
    `<p class="meta">${escapeHtml(t.planName)}</p>` +
    `<ul class="card-list">${day.exercises.map((ex) => row(view, trainingId, ex)).join('')}</ul></section>`
  );
}
