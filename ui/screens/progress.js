// Fortschritt pro Übung (#/fortschritt/<id>, FR-22): vier Kennzahlen mit Pfeil und „vorher …“,
// Verlaufskurve des Durchschnittsgewichts (ab 2 Trainings), letzte Trainings mit allen Sätzen.

import { findExercise, displayChip, weightMode } from '../../domain/exercises.js';
import { exerciseHistory, exerciseMetrics, averageWeight, totalAmount } from '../../domain/progress.js';
import { HISTORY_ROUTE } from '../../domain/ui-state.js';
import { escapeHtml, formatKg, setWithFlag, shortDate } from '../format.js';
import { arrowHtml } from '../arrows.js';
import { lineChart } from '../chart.js';
import { dayTitle } from './day.js';

const kg = (v) => (v === null ? '–' : `${formatKg(Math.round(v * 10) / 10)} kg`);
const plain = (v, unit) => (v === null ? '–' : `${formatKg(Math.round(v))}${unit}`);

function tile(label, metric, fmt, hasPrev) {
  const prev = hasPrev ? `vorher ${fmt(metric.prev)}` : 'vorher –';
  return (
    `<div class="metric"><span class="metric__label">${label}</span>` +
    `<span class="metric__value">${fmt(metric.value)} ${hasPrev ? arrowHtml(metric.arrow) : ''}</span>` +
    `<span class="metric__prev">${prev}</span></div>`
  );
}

export function render(view, { exerciseId, back }) {
  const entry = findExercise(view.catalog, exerciseId);
  const name = entry ? entry.nm : exerciseId;
  const chip = entry ? displayChip(entry.chip) : '';
  const weighted = weightMode(view.data, view.catalog, exerciseId) !== 'none';
  const backLink = `<button type="button" class="back-link" data-action="ui.navigate" data-route="${escapeHtml(back || HISTORY_ROUTE)}">‹ Zurück</button>`;
  const head = `<h1 class="title" id="screen-title">${escapeHtml(name)}</h1>` + (chip ? `<p class="meta"><span class="chip">${escapeHtml(chip)}</span></p>` : '');
  const m = exerciseMetrics(view.data, exerciseId);
  if (!m) return `${backLink}<section class="screen" aria-labelledby="screen-title">${head}<p class="placeholder">Noch keine Trainings mit dieser Übung.</p></section>`;
  const hasPrev = m.count > 1;
  const unit = m.amount.secs ? ' Sek.' : '';
  const tiles =
    tile('Ø-Gewicht', m.avgWeight, kg, hasPrev) +
    tile('Geschätztes Maximum', m.maxEstimate, kg, hasPrev) +
    tile('Volumenlast', m.volume, (v) => plain(v, weighted && !m.amount.secs ? ' kg' : unit), hasPrev) +
    tile(m.amount.secs ? 'Sekunden' : 'Wiederholungen', m.amount, (v) => plain(v, unit), hasPrev);

  const hist = exerciseHistory(view.data, exerciseId);
  const byWeight = weighted && hist.some((h) => averageWeight(h.counted) !== null);
  const points = hist
    .map((h) => ({ x: h.training.startedAt, y: byWeight ? averageWeight(h.counted) : totalAmount(h.counted) }))
    .filter((p) => p.y !== null);
  const chartTitle = byWeight ? 'Durchschnittsgewicht in kg' : m.amount.secs ? 'Sekunden je Training' : 'Wiederholungen je Training';
  const chart =
    points.length >= 2
      ? `<h2 class="section-title">${chartTitle}</h2><div class="chart-card">${lineChart(points, {
          fmtY: (y) => formatKg(Math.round(y * 10) / 10),
          fmtX: (x) => shortDate(x),
          label: chartTitle,
        })}</div>`
      : '';

  const recent = hist
    .slice()
    .reverse()
    .slice(0, 10)
    .map(
      (h) =>
        `<li class="recent-row"><span class="recent-row__date">${dayTitle(h.training.startedAt)}</span>` +
        `<span class="recent-row__sets">${h.sets.map((s) => setWithFlag(s, !h.counted.includes(s))).join(' · ')}</span></li>`
    )
    .join('');

  return (
    `${backLink}<section class="screen" aria-labelledby="screen-title">${head}` +
    `<div class="metrics">${tiles}</div>${chart}` +
    `<h2 class="section-title">Letzte Trainings</h2><ul class="card-list">${recent}</ul></section>`
  );
}
