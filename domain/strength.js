// Kraft-Entwicklung (FR-23, EXPERIENCE.md „Trend-Block“) und Leistungskarte – nur berechnet (AD-4).
// Je Übung mit Gewicht und mindestens 2 Trainings: aktuelles Ø-Gewicht ÷ Ø-Gewicht des ersten Trainings − 1;
// davon der Mittelwert über alle diese Übungen.

import { exerciseHistory, averageWeight, compareExercise, trainingExerciseIds } from './progress.js';
import { setsOf, previousTrainingFor } from './training.js';
import { weekStart, localDay } from './dates.js';

const DAY = 86_400_000;
export const TREND_WINDOW_MS = 28 * DAY;
export const SAME_BAND = 0.01;

function exerciseIdsWithSets(data) {
  const ids = new Set();
  for (const t of data.trainings || []) if (t && t.endedAt !== null) for (const s of t.sets || []) ids.add(s.exerciseId);
  return [...ids];
}

// Beiträge der Übungen bis einschließlich Zeitpunkt `asOf`: [{ exerciseId, first, current, change }].
export function strengthParts(data, asOf = Infinity) {
  const parts = [];
  for (const id of exerciseIdsWithSets(data)) {
    const hist = exerciseHistory(data, id)
      .filter((h) => h.training.startedAt <= asOf)
      .map((h) => averageWeight(h.sets))
      .filter((w) => w !== null && w > 0);
    if (hist.length < 2) continue;
    const first = hist[0];
    const current = hist[hist.length - 1];
    parts.push({ exerciseId: id, first, current, change: current / first - 1 });
  }
  return parts.sort((a, b) => b.change - a.change);
}

// Gesamtwert bis `asOf` oder null, solange keine Übung 2 Trainings hat.
export function strengthValue(data, asOf = Infinity) {
  const parts = strengthParts(data, asOf);
  if (!parts.length) return null;
  return parts.reduce((s, p) => s + p.change, 0) / parts.length;
}

// Ein Punkt pro Woche (Ende der Woche, höchstens bis `now`), sobald ein Wert existiert.
export function strengthSeries(data, now) {
  const ended = (data.trainings || []).filter((t) => t && t.endedAt !== null);
  if (!ended.length) return [];
  const first = Math.min(...ended.map((t) => t.startedAt));
  const points = [];
  for (let w = weekStart(first); w <= now; ) {
    const d = new Date(w);
    const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7).getTime(); // Kalenderwoche, auch bei Zeitumstellung
    const end = Math.min(next - 1, now);
    const v = strengthValue(data, end);
    if (v !== null) points.push({ x: end, y: v });
    w = next;
  }
  return points;
}

// Pfeil gegenüber vor 4 Wochen (bzw. dem ersten verfügbaren Wert): ±1 Prozentpunkt → gleich.
export function changeArrow(now, before) {
  if (now === null || before === null) return null;
  const d = now - before;
  return d > SAME_BAND ? 'up' : d < -SAME_BAND ? 'down' : 'same';
}

export function strengthSummary(data, now) {
  const value = strengthValue(data, now);
  if (value === null) return null;
  const series = strengthSeries(data, now);
  const earlier = strengthValue(data, now - TREND_WINDOW_MS) ?? (series.length ? series[0].y : value);
  return { value, arrow: changeArrow(value, earlier), series, parts: strengthParts(data, now) };
}

// Leistungskarte (Start): Übungen besser in den letzten 30 Tagen und Zahl der Trainings.
// Besser: jüngstes Training der Übung im Zeitraum gegenüber ihrem Training davor (Pfeilregel) ist ↑.
export function last30(data, now) {
  const from = now - 30 * DAY;
  const studio = (data.trainings || []).filter((t) => t && t.endedAt !== null && t.startedAt >= from && t.startedAt <= now);
  const latest = new Map();
  for (const t of studio) {
    for (const id of trainingExerciseIds(t)) {
      if (!setsOf(t, id).length) continue;
      const cur = latest.get(id);
      if (!cur || t.startedAt > cur.startedAt) latest.set(id, t);
    }
  }
  let better = 0;
  for (const [id, t] of latest) {
    const prev = previousTrainingFor(data, id, t.startedAt);
    if (prev && compareExercise(setsOf(prev, id), setsOf(t, id)) === 'up') better += 1;
  }
  const fromKey = localDay(from);
  const toKey = localDay(now);
  const home = (data.homeChecks || []).filter((h) => h && typeof h.day === 'string' && h.day >= fromKey && h.day <= toKey).length;
  return { better, studio: studio.length, home };
}
