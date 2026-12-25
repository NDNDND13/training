// Trend-Block „Kraft-Entwicklung“ (oben im Verlauf) und Detailseite (#/kraft).

import { strengthSummary, changeArrow } from '../../domain/strength.js';
import { findExercise } from '../../domain/exercises.js';
import { MONTHS } from '../../domain/dates.js';
import { HISTORY_ROUTE, STRENGTH_ROUTE, progressRoute } from '../../domain/ui-state.js';
import { escapeHtml, formatKg, shortDate } from '../format.js';
import { arrowHtml } from '../arrows.js';
import { lineChart } from '../chart.js';

// „+12 %“, „−3 %“, „0 %“
export function percentText(v) {
  const p = Math.round(v * 100);
  if (p > 0) return `+${p} %`;
  if (p < 0) return `−${Math.abs(p)} %`;
  return '0 %';
}

const kg1 = (v) => formatKg(Math.round(v * 10) / 10);

export function trendBlock(view) {
  const now = view.now ?? Date.now();
  const s = strengthSummary(view.data, now);
  if (!s) return `<div class="trend trend--empty"><span class="trend__title">Kraft-Entwicklung · ab dem 2. Training sichtbar</span></div>`;
  const startMonth = s.series.length ? MONTHS[new Date(s.series[0].x).getMonth()].slice(0, 3) : '';
  return (
    `<button type="button" class="trend" data-action="ui.navigate" data-route="${STRENGTH_ROUTE}">` +
    `<span class="trend__head"><span class="trend__title">Kraft-Entwicklung</span><span class="trend__chev" aria-hidden="true">›</span></span>` +
    `<span class="trend__value">${percentText(s.value)} ${arrowHtml(s.arrow)} <span class="trend__since">seit Beginn</span></span>` +
    `<span class="trend__recent">letzte 4 Wochen ${percentText(s.recent)}</span>` +
    lineChart(s.series, { compact: true, label: 'Verlauf der Kraft-Entwicklung' }) +
    `<span class="trend__foot"><span>${startMonth}</span><span>seit Beginn</span><span>heute</span></span></button>`
  );
}

const TREND_WORD = { up: 'gestiegen ↑', same: 'gleich →', down: 'gesunken ↓' };

export function render(view) {
  const now = view.now ?? Date.now();
  const s = strengthSummary(view.data, now);
  const back = `<button type="button" class="back-link" data-action="ui.navigate" data-route="${HISTORY_ROUTE}">‹ Verlauf</button>`;
  const head = `<h1 class="title" id="screen-title">Kraft-Entwicklung</h1>`;
  if (!s) return `${back}<section class="screen" aria-labelledby="screen-title">${head}<p class="placeholder">Ab dem 2. Training sichtbar.</p></section>`;
  const chart = lineChart(s.series, { fmtY: (y) => percentText(y), fmtX: (x) => shortDate(x), label: 'Kraft-Entwicklung in Prozent' });
  const rows = s.parts
    .map((p) => {
      const entry = findExercise(view.catalog, p.exerciseId);
      return (
        `<li><button type="button" class="strength-row" data-action="ui.navigate" data-route="${escapeHtml(progressRoute(p.exerciseId, STRENGTH_ROUTE))}">` +
        `<span class="strength-row__text"><span class="strength-row__name">${escapeHtml(entry ? entry.nm : p.exerciseId)}</span>` +
        `<span class="strength-row__from">von ${kg1(p.first)} auf ${kg1(p.current)} kg</span></span>` +
        `<span class="strength-row__pct">${percentText(p.change)} ${arrowHtml(changeArrow(p.change, 0))}</span></button></li>`
      );
    })
    .join('');
  return (
    `${back}<section class="screen" aria-labelledby="screen-title">${head}` +
    `<p class="strength-big">${percentText(s.value)} ${arrowHtml(s.arrow)}</p>` +
    `<p class="meta strength-trend">seit Beginn · letzte 4 Wochen ${percentText(s.recent)} (${TREND_WORD[s.arrow] ?? '–'})</p>` +
    (chart ? `<div class="chart-card">${chart}</div>` : '') +
    `<div class="explain"><h2 class="explain__title">So wird gerechnet</h2><ol class="explain__list">` +
    `<li>Für jede Übung mit Gewicht nimmt die App das Durchschnittsgewicht Ihrer Sätze je Training.</li>` +
    `<li>Start ist der Mittelwert der ersten 3 Trainings, Jetzt der Mittelwert der letzten 3 (bei weniger als 6 Trainings je die Hälfte, mindestens 1).</li>` +
    `<li>Daraus wird berechnet, um wie viel Prozent es gestiegen ist. Der Gesamtwert ist der Mittelwert über alle Übungen mit mindestens 2 Trainings. Übungen mit wahlweisem Zusatzgewicht zählen erst ab 3 Trainings mit Gewicht.</li>` +
    `<li>Ein Satz, dessen Gewicht weniger als die Hälfte oder mehr als das Doppelte der anderen Sätze beträgt, gilt als Tippfehler und zählt nicht. Er ist mit „? zählt nicht“ markiert; im Trainingstag können Sie ihn unter „Bearbeiten“ korrigieren.</li></ol></div>` +
    `<h2 class="section-title">Die einzelnen Übungen</h2><ul class="card-list">${rows}</ul>` +
    `<p class="meta strength-mean">Mittelwert der ${s.parts.length === 1 ? 'einen Übung' : `${s.parts.length} Übungen`}</p></section>`
  );
}
