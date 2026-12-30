// „Vier Wochen Hinhören“ (#/hinhoeren, Spec 7-10): zwei Übungen wählen und starten; während des Laufs
// „Tag N von 28“, Messungen und Zwischenstand; danach das Ergebnis. Läufe untereinander, der neueste zuerst.
// Kein Lob, nur Zahlen.

import { escapeHtml } from '../format.js';
import { iconCheck } from '../icons.js';
import { listPictogram } from '../pictogram.js';
import { findExercise, displayChip } from '../../domain/exercises.js';
import { DEFAULT_ROUTE, sanitizeReservePick } from '../../domain/ui-state.js';
import {
  activeRun, candidates, reserveRuns, runStats, exerciseStats, runDay, runEnd, meanText, reserveSentence, countText,
  RESERVE_DAYS, RESERVE_MIN, RESERVE_FEEL, RESERVE_MAX,
} from '../../domain/reserve.js';

const nameOf = (catalog, id) => {
  const entry = findExercise(catalog, id);
  return entry ? entry.nm : id;
};

const dateText = (ms) => {
  const d = new Date(ms);
  return `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`;
};

// Gemeinsamer Satz der Anleitungen: die Wiederholungen des Satzes bleiben wie immer (doppelte Progression).
const REPS_NOTE = 'Als Wiederholungen tragen Sie wie immer alle Wiederholungen des Satzes ein.';

// Je Übung eine Zeile, ab der ersten Messung: „Brustpresse: im Mittel 4,1 · 12 Sätze“.
function exerciseLines(view, run) {
  return exerciseStats(view.data, run)
    .filter((e) => e.n > 0)
    .map((e) => `<p class="reserve-ex">${escapeHtml(nameOf(view.catalog, e.exerciseId))}: im Mittel ${meanText(e.mean)} · ${e.n === 1 ? '1 Satz' : `${e.n} Sätze`}</p>`)
    .join('');
}

// Ergebnis bzw. Zwischenstand eines Laufs (ab 8 Messungen), sonst „Reicht (noch) nicht“; darunter je Übung.
function resultBlock(view, run, running) {
  const stats = runStats(view.data, run);
  const perExercise = exerciseLines(view, run);
  if (stats.n < RESERVE_MIN) {
    return `<p class="reserve-result__line">${running ? 'Reicht noch nicht' : 'Reicht nicht'}: ${stats.n} von ${RESERVE_MIN} Sätzen</p>${perExercise}`;
  }
  const span = stats.min === stats.max ? `Spanne: immer ${stats.min}` : `Spanne ${stats.min} bis ${stats.max}`;
  const top = Math.max(...stats.dist);
  const rows = stats.dist
    .map(
      (c, x) =>
        `<li class="reserve-dist__row"><span class="reserve-dist__label">+${x}</span>` +
        `<span class="reserve-dist__track"><span class="reserve-dist__bar" data-p="${top ? Math.round((c / top) * 1000) : 0}"></span></span>` +
        `<span class="reserve-dist__n">${c}</span></li>`
    )
    .join('');
  return (
    `<p class="reserve-result__big">Sie schätzten ${RESERVE_FEEL}. Es waren im Mittel ${meanText(stats.mean)}.</p>` +
    `<p class="reserve-result__line">${span} · aus ${stats.n} Sätzen</p>` +
    `<ol class="reserve-dist" aria-label="Verteilung">${rows}</ol>` +
    (stats.dist[RESERVE_MAX] > 0 ? `<p class="reserve-result__note">Davon ${stats.dist[RESERVE_MAX]}-mal +5 und mehr: Das Mittel kann höher liegen.</p>` : '') +
    perExercise +
    `<p class="reserve-result__sentence">${escapeHtml(reserveSentence(stats.mean))}</p>` +
    (stats.max - stats.min >= 3 ? `<p class="reserve-result__note">Die Werte streuen stark. Das Mittel ist nur ein grober Anhalt.</p>` : '')
  );
}

const exercisesLine = (catalog, run) => `<p class="reserve-card__ex">${run.exerciseIds.map((id) => escapeHtml(nameOf(catalog, id))).join(' · ')}</p>`;

function activeBlock(view, run, now) {
  const stats = runStats(view.data, run);
  return (
    `<div class="reserve-card reserve-card--active">` +
    `<p class="reserve-card__day">Tag ${runDay(run, now)} von ${RESERVE_DAYS}</p>` +
    exercisesLine(view.catalog, run) +
    `<p class="reserve-card__count">${countText(stats.n)}</p>` +
    resultBlock(view, run, true) +
    `</div>` +
    `<p class="reserve-how">Im letzten Satz dieser zwei Übungen: Beim Gefühl ‚noch zwei‘ nicht absetzen. Neu ab eins zählen und bis zum Versagen weitermachen. Danach antippen, wie viele es noch waren. ${REPS_NOTE}</p>` +
    `<button type="button" class="button-outline reserve-end" data-action="openDialog" data-dialog="reserve-end" data-run-id="${escapeHtml(run.id)}">Messung beenden</button>`
  );
}

function pastCard(view, run) {
  const end = Math.max(run.startedAt, runEnd(run) - 1);
  return (
    `<div class="reserve-card">` +
    `<p class="reserve-card__day">${dateText(run.startedAt)} bis ${dateText(end)}</p>` +
    exercisesLine(view.catalog, run) +
    resultBlock(view, run, false) +
    `</div>`
  );
}

function pickRow(entry, on) {
  const chip = displayChip(entry.chip);
  return (
    `<li><button type="button" class="pick-row${on ? ' pick-row--in' : ''}" data-action="ui.toggleReservePick" data-exercise-id="${escapeHtml(entry.id)}" role="checkbox" aria-checked="${on}">` +
    `${listPictogram(entry)}<span class="exercise-row__text"><span class="exercise-row__name">${escapeHtml(entry.nm)}</span>` +
    (chip ? `<span class="check-row__sub"><span class="chip">${escapeHtml(chip)}</span></span>` : '') +
    `</span><span class="pick-row__state">${on ? iconCheck() : ''}</span></button></li>`
  );
}

function pickBlock(view, again) {
  const ids = candidates(view.data, view.catalog);
  const intro =
    `<p class="reserve-how">Vier Wochen lang an zwei Geräten: Im letzten Satz beim Gefühl ‚noch zwei‘ nicht absetzen, neu ab eins zählen und bis zum Versagen weitermachen. ` +
    `Danach antippen, wie viele es noch waren (+0 bis +5). ${REPS_NOTE}</p>`;
  if (ids.length < 2) {
    return `${again ? '<h2 class="section-title">Noch einmal</h2>' : ''}${intro}<p class="placeholder">Dafür braucht es zwei Maschinen- oder Kabelzug-Übungen mit Gewicht in Ihren Studio-Plänen.</p>`;
  }
  const picked = sanitizeReservePick(view.ui && view.ui.reservePick).filter((id) => ids.includes(id));
  const rows = ids.map((id) => findExercise(view.catalog, id)).filter(Boolean).map((e) => pickRow(e, picked.includes(e.id))).join('');
  const ready = picked.length === 2;
  return (
    `${again ? '<h2 class="section-title">Noch einmal</h2>' : ''}${intro}` +
    `<h2 class="section-title">Zwei Übungen wählen</h2><ul class="card-list">${rows}</ul>` +
    `<p class="reserve-pick-count">${picked.length} von 2 gewählt</p>` +
    `<button type="button" class="button-continue reserve-go" data-action="startReserveRun"${ready ? '' : ' disabled'}>Vier Wochen starten</button>`
  );
}

export function render(view) {
  const now = view.now ?? Date.now();
  const run = activeRun(view.data, now);
  const past = reserveRuns(view.data)
    .filter((r) => r !== run && r.startedAt <= now)
    .sort((a, b) => b.startedAt - a.startedAt);
  const pastHtml = past.length ? `<h2 class="section-title">${run ? 'Frühere Messungen' : 'Ergebnisse'}</h2>${past.map((r) => pastCard(view, r)).join('')}` : '';
  const body = run ? activeBlock(view, run, now) + pastHtml : pastHtml + pickBlock(view, past.length > 0);
  return (
    `<button type="button" class="back-link" data-action="ui.navigate" data-route="${DEFAULT_ROUTE}">‹ Start</button>` +
    `<section class="screen" aria-labelledby="screen-title"><h1 class="title" id="screen-title">Vier Wochen Hinhören</h1>${body}</section>`
  );
}
