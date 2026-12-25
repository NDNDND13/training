// Kraft-Entwicklung (FR-23, EXPERIENCE.md „Trend-Block“) und Leistungskarte – nur berechnet (AD-4).
// Je Übung mit Gewicht und mindestens 2 Trainings (Fehleingaben zählen nicht, FR-31): Start = Mittel der
// Ø-Gewichte der ersten k Trainings, Jetzt = der letzten k, k = min(3, ⌊n/2⌋), mindestens 1;
// Veränderung = Jetzt ÷ Start − 1; davon der Mittelwert über alle diese Übungen.

import { exerciseHistory, averageWeight, exerciseArrow, trainingExerciseIds } from './progress.js';
import { exerciseSettings } from './exercises.js';
import { setsOf } from './training.js';
import { weekStart, localDay } from './dates.js';
import { memo } from './memo.js';

const DAY = 86_400_000;
export const TREND_WINDOW_MS = 28 * DAY;
export const SAME_BAND = 0.01;

function exerciseIdsWithSets(data) {
  const ids = new Set();
  for (const t of data.trainings || []) if (t && t.endedAt !== null) for (const s of t.sets || []) ids.add(s.exerciseId);
  return [...ids];
}

export const STRENGTH_MAX_K = 3;
// Wahlweises Zusatzgewicht (z. B. Hyperextension) zählt erst ab so vielen Trainings mit Gewicht.
export const OPTIONAL_MIN_TRAININGS = 3;

// Körpergewicht-Übung mit (früher) wahlweisem Zusatzgewicht: nur diese haben die Einstellung extraWeight.
const optionalWeight = (data, id) => exerciseSettings(data, null, id).extraWeight || typeof data.exercises?.[id]?.extraWeight === 'boolean';
const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;

// Start und Jetzt aus den Ø-Gewichten einer Übung (zeitlich aufsteigend), oder null unter 2 Trainings.
export function strengthWindow(averages) {
  const n = averages.length;
  if (n < 2) return null;
  const k = Math.max(1, Math.min(STRENGTH_MAX_K, Math.floor(n / 2)));
  return { first: mean(averages.slice(0, k)), current: mean(averages.slice(n - k)) };
}

// Beiträge der Übungen bis einschließlich Zeitpunkt `asOf`: [{ exerciseId, first, current, change }].
// Ø-Gewichte je Übung (zeitlich aufsteigend, mit Startzeit) – einmal je Datenstand berechnet.
function averagesByExercise(data) {
  return memo(data, 'strengthAverages', () => {
    const map = new Map();
    for (const id of exerciseIdsWithSets(data)) {
      map.set(
        id,
        exerciseHistory(data, id)
          .map((h) => ({ at: h.training.startedAt, w: averageWeight(h.counted) }))
          .filter((x) => x.w !== null && x.w > 0)
      );
    }
    return map;
  });
}

export function strengthParts(data, asOf = Infinity) {
  const parts = [];
  for (const [id, list] of averagesByExercise(data)) {
    // Sätze ohne Gewicht fließen nicht in den Schnitt ein, Trainings ganz ohne Gewicht zählen nicht.
    const hist = list.filter((x) => x.at <= asOf).map((x) => x.w);
    if (optionalWeight(data, id) && hist.length < OPTIONAL_MIN_TRAININGS) continue;
    const win = strengthWindow(hist);
    if (!win) continue;
    parts.push({ exerciseId: id, first: win.first, current: win.current, change: win.current / win.first - 1 });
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
  return memo(data, `strengthSummary|${Math.floor(now / 60000)}`, () => strengthSummaryRaw(data, now));
}

function strengthSummaryRaw(data, now) {
  const value = strengthValue(data, now);
  if (value === null) return null;
  const series = strengthSeries(data, now);
  const earlier = strengthValue(data, now - TREND_WINDOW_MS) ?? (series.length ? series[0].y : value);
  // „letzte 4 Wochen“: Veränderung des Werts gegenüber vor 4 Wochen (Prozentpunkte).
  return { value, arrow: changeArrow(value, earlier), recent: value - earlier, series, parts: strengthParts(data, now) };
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
    if (exerciseArrow(data, t, id) === 'up') better += 1;
  }
  const fromKey = localDay(from);
  const toKey = localDay(now);
  const home = (data.homeChecks || []).filter((h) => h && typeof h.day === 'string' && h.day >= fromKey && h.day <= toKey).length;
  return { better, studio: studio.length, home };
}
