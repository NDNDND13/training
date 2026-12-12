// Trainingstag (#/tag/<id>): jede Übung mit Pfeil und allen Sätzen; ausgelassene mit „–“ (nicht antippbar).
// Tipp auf eine Übung → Fortschritt dieser Übung, „‹ Zurück“ führt wieder hierher.
// Bearbeiten (#/tag/<id>/bearbeiten, FR-15, FR-29): jeder Satz wird zur Kachel (grauer Rand, ✎) → Blatt
// „Satz x ändern“; oben „Fertig“ (an der Stelle von „Bearbeiten“) und rechts daneben, gleich groß, „Training löschen“ –
// nie dort, wo vorher „Bearbeiten“ stand, damit ein zweiter Tipp nichts löscht.

import { trainingDay } from '../../domain/history.js';
import { runningTraining } from '../../domain/training.js';
import { findExercise } from '../../domain/exercises.js';
import { WEEKDAYS_LONG, MONTHS } from '../../domain/dates.js';
import { HISTORY_ROUTE, dayRoute, progressRoute } from '../../domain/ui-state.js';
import { escapeHtml, setShort, setWithFlag } from '../format.js';
import { arrowHtml } from '../arrows.js';
import { listPictogram } from '../pictogram.js';
import { iconPen, iconTrash } from '../icons.js';

export function dayTitle(ms) {
  const d = new Date(ms);
  return `${WEEKDAYS_LONG[d.getDay()]}, ${d.getDate()}. ${MONTHS[d.getMonth()]}`;
}

function skippedRow(entry, name) {
  return `<li class="drow drow--skipped">${listPictogram(entry)}<span class="drow__text"><span class="drow__name">${escapeHtml(name)}</span><span class="drow__sets">ausgelassen</span></span><span class="drow__arrow arrow--skipped">–</span></li>`;
}

function row(view, trainingId, ex) {
  const entry = findExercise(view.catalog, ex.exerciseId);
  const name = entry ? entry.nm : ex.exerciseId;
  if (!ex.sets.length) return skippedRow(entry, name);
  const sets = ex.sets.map((s) => setWithFlag(s, (ex.excluded || []).includes(s.id))).join(' · ');
  return (
    `<li><button type="button" class="drow" data-action="ui.navigate" data-route="${escapeHtml(progressRoute(ex.exerciseId, dayRoute(trainingId)))}">` +
    `${listPictogram(entry)}<span class="drow__text"><span class="drow__name">${escapeHtml(name)}</span><span class="drow__sets">${sets}</span></span>` +
    `<span class="drow__arrow">${arrowHtml(ex.arrow)}</span></button></li>`
  );
}

// Bearbeiten-Modus: Satz-Kacheln statt Tipp auf die Übung.
function editRow(view, trainingId, ex) {
  const entry = findExercise(view.catalog, ex.exerciseId);
  const name = entry ? entry.nm : ex.exerciseId;
  if (!ex.sets.length) return skippedRow(entry, name);
  const tiles = ex.sets
    .map(
      (s, i) =>
        `<button type="button" class="dtile" data-action="openEditSet" data-training-id="${escapeHtml(trainingId)}" data-exercise-id="${escapeHtml(ex.exerciseId)}" data-set-id="${escapeHtml(s.id)}" data-set-no="${i + 1}" aria-label="${escapeHtml(`${name}, Satz ${i + 1} ändern`)}">` +
        `<span class="dtile__value">${escapeHtml(setShort(s))}</span><span class="dtile__pen">${iconPen(20)}</span></button>`
    )
    .join('');
  return (
    `<li class="dedit">${listPictogram(entry)}<span class="drow__text"><span class="drow__name">${escapeHtml(name)}</span>` +
    `<span class="dtiles">${tiles}</span></span></li>`
  );
}

export function render(view, { trainingId, edit = false }) {
  const day = trainingDay(view.data, trainingId);
  if (!day) return '';
  const t = day.training;
  // Weitertrainieren (FR-30) nur, wenn kein anderes Training läuft; sonst ein Hinweis.
  const running = runningTraining(view.data);
  const reopen = running
    ? ''
    : `<button type="button" class="button-outline title-row__btn" data-action="reopenTraining" data-training-id="${escapeHtml(trainingId)}">Weitertrainieren</button>`;
  const button = edit
    ? `<span class="day-actions day-actions--edit"><button type="button" class="button-continue title-row__btn day-done" data-action="ui.navigate" data-route="${escapeHtml(dayRoute(trainingId))}">Fertig</button>` +
      `<button type="button" class="button-outline title-row__btn day-delete" data-action="openDialog" data-dialog="delete-training" data-training-id="${escapeHtml(trainingId)}" aria-label="Training löschen">${iconTrash(20)}<span>Löschen</span></button></span>`
    : `<span class="day-actions"><button type="button" class="button-outline title-row__btn" data-action="ui.navigate" data-route="${escapeHtml(dayRoute(trainingId, true))}">${iconPen(20)}<span>Bearbeiten</span></button>${reopen}</span>`;
  const hint = !edit && running ? '<p class="placeholder day-hint">Erst das laufende Training beenden.</p>' : '';
  const rows = day.exercises.map((ex) => (edit ? editRow(view, trainingId, ex) : row(view, trainingId, ex))).join('');
  return (
    `<button type="button" class="back-link" data-action="ui.navigate" data-route="${HISTORY_ROUTE}">‹ Verlauf</button>` +
    `<section class="screen" aria-labelledby="screen-title"><div class="title-row"><h1 class="title" id="screen-title">${dayTitle(t.startedAt)}</h1>${button}</div>` +
    `<p class="meta">${escapeHtml(t.planName)}</p>${hint}` +
    `<ul class="card-list">${rows}</ul></section>`
  );
}
