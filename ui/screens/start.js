// Bildschirm „Start“: läuft ein Training, oben die Karte „Training läuft“ (Plan-Karten ausgeblendet);
// sonst Plan-Karten, die per Tipp ein Training starten. Ohne Studio-Plan „Noch kein Plan.“ + „Plan anlegen“.

import { iconDumbbell, iconHouseOutline, iconCheck, iconEar } from '../icons.js';
import { escapeHtml, exerciseCount, formatClock, doneText } from '../format.js';
import { runningTraining, doneCount, plannedExerciseIds } from '../../domain/training.js';
import { planRoute, TRAINING_ROUTE, RESERVE_ROUTE } from '../../domain/ui-state.js';
import { startRowState, runStats, runDay, meanText, countText, RESERVE_DAYS, RESERVE_MIN, RESERVE_FEEL } from '../../domain/reserve.js';
import { planCard } from './plan-card.js';
import { weekRows, hasHistory } from '../../domain/history.js';
import { last30 } from '../../domain/strength.js';
import { isoWeek, localDay, weekdayShort, WEEKDAYS_LONG, MONTHS } from '../../domain/dates.js';
import { dayRow } from './history.js';

// „Samstag, 14. November · KW 46“
function dateLine(now) {
  const d = new Date(now);
  return `${WEEKDAYS_LONG[d.getDay()]}, ${d.getDate()}. ${MONTHS[d.getMonth()]} · KW ${isoWeek(now).week}`;
}

// Leistungskarte (DESIGN.md): „Diese Woche“ mit Tageszeilen, „Letzte 30 Tage“, „Trainiert (30 Tage)“.
function performanceCard(data, now) {
  if (!hasHistory(data)) return '';
  const rows = weekRows(data, now);
  const l = last30(data, now);
  const week = rows.length
    ? `<ul class="week-card__rows">${rows.map(dayRow).join('')}</ul>`
    : `<p class="perf__value perf__value--muted">Noch kein Training</p>`;
  return (
    `<section class="perf" aria-label="Leistung">` +
    `<div class="perf__line"><span class="perf__label">Diese Woche</span>${week}</div>` +
    `<div class="perf__line"><span class="perf__label">Letzte 30 Tage</span><span class="perf__value">${l.better === 1 ? '1 Übung' : `${l.better} Übungen`} besser${l.better ? ' <span class="arrow arrow--up">↑</span>' : ''}</span></div>` +
    `<div class="perf__line"><span class="perf__label">Trainiert (30 Tage)</span><span class="perf__value">${l.studio}× Studio · ${l.home}× Heim</span></div></section>`
  );
}

// Wieder geöffnetes Training eines früheren Tages (FR-30): „vom Di 5.12.“ statt „seit 18:05“.
export function runningSince(training, now) {
  if (localDay(training.startedAt) !== localDay(now)) {
    const d = new Date(training.startedAt);
    return `vom ${weekdayShort(training.startedAt)} ${d.getDate()}.${d.getMonth() + 1}.`;
  }
  return `seit ${formatClock(training.startedAt)}`;
}

function runningCard(training, now) {
  const done = doneCount(training);
  return (
    `<section class="run-card" aria-label="Training läuft">` +
    `<p class="run-card__label">Training läuft</p>` +
    `<p class="run-card__name">${escapeHtml(training.planName)}</p>` +
    `<p class="run-card__meta">${doneText(done, plannedExerciseIds(training).length)} · ${runningSince(training, now)}</p>` +
    `<button type="button" class="button-continue run-card__go" data-action="ui.navigate" data-route="${TRAINING_ROUTE}">Weiter ›</button>` +
    `<button type="button" class="button-outline run-card__end" data-action="openDialog" data-dialog="end-training">Training beenden</button>` +
    `</section>`
  );
}

function card(plan) {
  if (!plan.exerciseIds.length) {
    return planCard({
      icon: iconDumbbell(),
      name: plan.name,
      sub: exerciseCount(0),
      right: 'Noch keine Übungen',
      rightMuted: true,
      action: { action: 'ui.navigate', route: planRoute(plan.id) },
    });
  }
  return planCard({
    icon: iconDumbbell(),
    name: plan.name,
    sub: exerciseCount(plan.exerciseIds.length),
    right: 'Start ›',
    action: { action: 'startTraining', planId: plan.id },
  });
}

// Heim-Einheiten auf Start (FR-9): 48-px-Kästchen, ein Tipp hakt für heute ab bzw. nimmt zurück.
// Bleiben sichtbar, während ein Training läuft.
function homeSection(view, now) {
  const homes = (view.data.plans || []).filter((p) => p.kind === 'home');
  if (!homes.length) return '';
  const today = localDay(now);
  const cards = homes.map((p) => {
    const done = (view.data.homeChecks || []).some((h) => h.planId === p.id && h.day === today);
    return (
      `<button type="button" class="plan-card plan-card--button home-card${done ? ' home-card--done' : ''}" data-action="toggleHomeCheck" data-plan-id="${escapeHtml(p.id)}" role="checkbox" aria-checked="${done}" aria-label="${escapeHtml(p.name)} heute erledigt">` +
      `<span class="plan-card__icon">${iconHouseOutline()}</span>` +
      `<span class="plan-card__text"><span class="plan-card__name">${escapeHtml(p.name)}</span><span class="plan-card__sub">Heim-Einheit</span></span>` +
      `<span class="checkbox" aria-hidden="true">${done ? iconCheck(30) : ''}</span></button>`
    );
  });
  return `<h2 class="section-title">Zu Hause</h2><div class="card-list">${cards.join('')}</div>`;
}

// Zeile „Vier Wochen Hinhören“ (Spec 7-10): Angebot, Tag N von 28, Ergebnis bis 14 Tage nach dem Ende,
// nach einem Jahr wieder ein Angebot; dazwischen keine Zeile. Während eines Trainings keine Zeile
// (wie die Plan-Karten; ein Lauf zählt ohnehin erst ab dem nächsten Training).
function reserveRow(view, now) {
  if (runningTraining(view.data)) return '';
  const st = startRowState(view.data, now, view.catalog);
  if (!st) return '';
  let sub = 'Zwei Geräte, vier Wochen';
  if (st.kind === 'repeat') sub = 'Ein Jahr her · noch einmal?';
  if (st.kind === 'active' || st.kind === 'result') {
    const stats = runStats(view.data, st.run);
    if (st.kind === 'active') sub = `Tag ${runDay(st.run, now)} von ${RESERVE_DAYS} · ${countText(stats.n)}`;
    else sub = stats.n >= RESERVE_MIN ? `Geschätzt ${RESERVE_FEEL}, im Mittel ${meanText(stats.mean)}` : `Reicht nicht: ${stats.n} von ${RESERVE_MIN} Sätzen`;
  }
  const row = planCard({ icon: iconEar(), name: 'Vier Wochen Hinhören', sub, right: '›', action: { action: 'ui.navigate', route: RESERVE_ROUTE } });
  return `<div class="card-list card-list--spaced reserve-row">${row}</div>`;
}

// Reihenfolge (geändert 2026-12-12): erst „Training starten“ bzw. „Training läuft“, dann „Zu Hause“,
// zuletzt die Leistungskarte – man öffnet die App, um zu trainieren.
export function render(view) {
  const data = view.data;
  const training = runningTraining(data);
  const plans = (data && data.plans) || [];
  const studio = plans.filter((p) => p.kind === 'studio');
  const now = view.now ?? Date.now();
  let top;
  if (training) top = runningCard(training, now);
  else if (studio.length) top = `<h2 class="section-title">Training starten</h2><div class="card-list">${studio.map(card).join('')}</div>`;
  else top = `<p class="placeholder">Noch kein Plan.</p><button type="button" class="button-continue button-block start-create" data-action="ui.openSheet" data-sheet="plan-name" data-plan-kind="studio">Plan anlegen</button>`;
  return `<section class="screen" aria-labelledby="screen-title"><p class="date-line">${dateLine(now)}</p><h1 class="title" id="screen-title">Start</h1>${top}${homeSection(view, now)}${reserveRow(view, now)}${performanceCard(data, now)}</section>`;
}
