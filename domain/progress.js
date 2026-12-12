// Fortschritt (AD-4, AD-14): alles berechnet, nichts gespeichert.

import { setsOf, previousTrainingFor, trainingDuration } from './training.js';
import { goalOf, stepWeight } from './entry.js';
import { exerciseSettings } from './exercises.js';

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

// Geschätztes Maximum nach Epley: w × (1 + r/30).
export function epley(weight, reps) {
  const w = num(weight);
  const r = num(reps);
  if (w === null || r === null) return null;
  return w * (1 + r / 30);
}

// Höchstes Gewicht der Sätze (null ohne Gewicht).
export function maxWeight(sets) {
  const ws = sets.map((s) => num(s.weight)).filter((w) => w !== null);
  return ws.length ? Math.max(...ws) : null;
}

// Volumenlast: Summe Gewicht × Wdh.; ohne Gewicht Summe Wdh.; Halten: Summe Sekunden.
export function volume(sets) {
  return sets.reduce((sum, s) => {
    if (num(s.secs) !== null) return sum + s.secs;
    const r = num(s.reps) ?? 0;
    const w = num(s.weight);
    return sum + (w === null ? r : w * r);
  }, 0);
}

// Bester Satz nach Epley (höchster Wert).
export function bestEpley(sets) {
  const values = sets.map((s) => epley(s.weight, s.reps)).filter((v) => v !== null);
  return values.length ? Math.max(...values) : null;
}

// Durchschnittsgewicht der Sätze mit Gewicht.
export function averageWeight(sets) {
  const ws = sets.map((s) => num(s.weight)).filter((w) => w !== null);
  return ws.length ? ws.reduce((a, b) => a + b, 0) / ws.length : null;
}

// Fehleingaben (FR-31, AD-4): Ein Satz zählt nicht, wenn sein Gewicht unter OUTLIER_LOW oder über OUTLIER_HIGH ×
// Vergleichswert liegt. Gespeichert bleibt er unverändert.
export const OUTLIER_LOW = 0.5;
export const OUTLIER_HIGH = 2;

function median(values) {
  const v = [...values].sort((a, b) => a - b);
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

// Die einzige Filterfunktion für Fehleingaben. Vergleichswert: ab 3 Sätzen mit Gewicht der Median dieser Sätze im
// Training (robust: ein Ausreißer verschiebt ihn nicht), sonst `reference` (Ø-Gewicht im letzten Training laut AD-11),
// sonst der andere Satz. Sätze ohne Gewicht zählen immer. Würde der Filter alle Sätze mit Gewicht verwerfen, zählen
// alle (ohne klaren Vergleich wird nichts verworfen).
export function countedSets(sets, reference = null) {
  const list = Array.isArray(sets) ? sets : [];
  const weights = list.map((s) => num(s.weight));
  const present = weights.filter((w) => w !== null);
  const ref0 = num(reference) !== null && reference > 0 ? reference : null;
  const inTraining = present.length >= 3 ? median(present) : null;
  const keep = list.map((s, i) => {
    const w = weights[i];
    if (w === null) return true;
    const others = weights.filter((x, j) => j !== i && x !== null);
    const ref = inTraining ?? ref0 ?? (others.length ? others[0] : null);
    if (ref === null || ref <= 0) return true;
    return w >= OUTLIER_LOW * ref && w <= OUTLIER_HIGH * ref;
  });
  const keptWeighted = list.filter((s, i) => keep[i] && weights[i] !== null).length;
  if (present.length > 0 && keptWeighted === 0) return [...list];
  return list.filter((_, i) => keep[i]);
}

// Gezählte Sätze einer Übung in einem Training; Vergleichswert ist das Ø-Gewicht im letzten Training (AD-11).
export function countedSetsIn(data, training, exerciseId) {
  const sets = setsOf(training, exerciseId);
  if (!sets.some((s) => num(s.weight) !== null)) return sets;
  const prev = training ? previousTrainingFor(data, exerciseId, training.startedAt) : null;
  return countedSets(sets, prev ? averageWeight(setsOf(prev, exerciseId)) : null);
}

const EPS = 1e-9;
const cmp = (a, b) => (a > b + EPS ? 'up' : a < b - EPS ? 'down' : 'same');

// Pfeilregel (AD-4, FR-21) – die eine austauschbare Funktion: gleiches Höchstgewicht → Volumenlast
// (bzw. Summe Sekunden); sonst Epley des besten Satzes.
export function compareExercise(prevSets, curSets) {
  const prevMax = maxWeight(prevSets);
  const curMax = maxWeight(curSets);
  if (prevMax === curMax) return cmp(volume(curSets), volume(prevSets));
  const a = bestEpley(curSets);
  const b = bestEpley(prevSets);
  if (a === null || b === null) return cmp(curMax ?? 0, prevMax ?? 0);
  return cmp(a, b);
}

// Pfeil einer Übung in einem Training gegenüber dem letzten Training dieser Übung (AD-11).
// null: ausgelassen oder ohne Vergleich.
export function exerciseArrow(data, training, exerciseId) {
  const cur = countedSetsIn(data, training, exerciseId);
  if (!cur.length) return null;
  const prev = previousTrainingFor(data, exerciseId, training.startedAt);
  if (!prev) return null;
  return compareExercise(countedSetsIn(data, prev, exerciseId), cur);
}

// Übungen eines Trainings: Plan-Kopie plus Übungen mit Sätzen, die nicht im Plan standen.
export function trainingExerciseIds(training) {
  const ids = [...(training.exerciseIds || [])];
  for (const s of training.sets || []) if (!ids.includes(s.exerciseId)) ids.push(s.exerciseId);
  return ids;
}

// Bilanz (FR-7): Anzahl ↑ → ↓ –, Übungen ohne Vergleich (neu) und Dauer in Minuten.
export function balance(data, trainingId) {
  const training = (data.trainings || []).find((t) => t.id === trainingId);
  if (!training) return null;
  const out = { up: 0, same: 0, down: 0, skipped: 0, fresh: 0, minutes: 0 };
  for (const id of trainingExerciseIds(training)) {
    if (!setsOf(training, id).length) {
      out.skipped += 1;
      continue;
    }
    const arrow = exerciseArrow(data, training, id);
    if (arrow === null) out.fresh += 1;
    else out[arrow] += 1;
  }
  out.minutes = Math.round(trainingDuration(training) / 60000);
  return out;
}

// Erhöhung erst, wenn der letzte Ziel-Satz das Ziel deutlich übertrifft (AD-14, B7).
export const UP_MARGIN_REPS = 2;
export const UP_MARGIN_SECS = 10;

// Doppelte Progression (AD-14): wertet die Ziel-Sätze 1…goals[id].sets des Trainings aus (Extra-Sätze zählen nicht).
// Erreicht jeder das Ziel und übertrifft der letzte Ziel-Satz es um UP_MARGIN_REPS (Sekunden: UP_MARGIN_SECS)
// → { kind: 'up', weight: stepWeight(+1) }. Erstes Training nach einer Erhöhung (Satz-1-Gewicht höher als
// im vorigen Training laut AD-11) und letzter Ziel-Satz ≥ 3 unter Ziel → { kind: 'down', … }.
// Ohne Gewicht oder wenn ein Ziel-Satz fehlt: null.
export function suggestion(data, trainingId, exerciseId, catalog = null) {
  const training = (data.trainings || []).find((t) => t.id === trainingId);
  if (!training) return null;
  const goal = goalOf(data, training, exerciseId, catalog);
  const sets = setsOf(training, exerciseId);
  const judged = sets[goal.sets - 1];
  if (!judged || num(judged.weight) === null) return null;
  if (!countedSetsIn(data, training, exerciseId).includes(judged)) return null; // Fehleingabe (AD-14)
  const amountOf = (s) => (goal.mode === 'secs' ? num(s.secs) : num(s.reps));
  const amount = amountOf(judged);
  if (amount === null) return null;
  const { ladder, step } = exerciseSettings(data, catalog, exerciseId);
  const margin = goal.mode === 'secs' ? UP_MARGIN_SECS : UP_MARGIN_REPS;
  const allReached = sets.slice(0, goal.sets).every((s) => (amountOf(s) ?? -Infinity) >= goal.target);
  if (allReached && amount >= goal.target + margin) return { kind: 'up', weight: stepWeight(ladder, judged.weight, 1, step) };
  const prev = previousTrainingFor(data, exerciseId, training.startedAt);
  const prevFirst = prev ? setsOf(prev, exerciseId)[0] : null;
  const raised = prevFirst && num(prevFirst.weight) !== null && num(sets[0].weight) !== null && sets[0].weight > prevFirst.weight;
  if (raised && amount <= goal.target - 3) {
    const weight = stepWeight(ladder, judged.weight, -1, step);
    if (weight !== null && weight < judged.weight) return { kind: 'down', weight };
  }
  return null;
}

// Beendete Trainings mit Sätzen dieser Übung, zeitlich aufsteigend: [{ training, sets, counted }].
// `sets` sind alle gespeicherten Sätze, `counted` die für Auswertungen (ohne Fehleingaben).
export function exerciseHistory(data, exerciseId) {
  return (data.trainings || [])
    .filter((t) => t && t.endedAt !== null && setsOf(t, exerciseId).length)
    .sort((a, b) => a.startedAt - b.startedAt)
    .map((training) => ({ training, sets: setsOf(training, exerciseId), counted: countedSetsIn(data, training, exerciseId) }));
}

// Letzter gespeicherter Satz einer Übung aus dem jüngsten beendeten Training oder null (Übungsliste).
export function lastSetOf(data, exerciseId) {
  const hist = exerciseHistory(data, exerciseId);
  if (!hist.length) return null;
  const sets = hist[hist.length - 1].sets;
  return sets[sets.length - 1] ?? null;
}

// Wdh. bzw. Sekunden gesamt.
export function totalAmount(sets) {
  return sets.reduce((sum, s) => sum + (num(s.secs) ?? num(s.reps) ?? 0), 0);
}

const metricArrow = (cur, prev) => (cur === null || prev === null ? null : cmp(cur, prev));

// Vier Kennzahlen (FR-22) des letzten Trainings mit Pfeil gegenüber dem davor.
export function exerciseMetrics(data, exerciseId) {
  const hist = exerciseHistory(data, exerciseId);
  if (!hist.length) return null;
  const cur = hist[hist.length - 1].counted;
  const prev = hist.length > 1 ? hist[hist.length - 2].counted : null;
  const pick = (fn) => {
    const c = fn(cur);
    const p = prev ? fn(prev) : null;
    return { value: c, prev: p, arrow: metricArrow(c, p) };
  };
  const secs = cur.some((s) => num(s.secs) !== null);
  return {
    avgWeight: pick(averageWeight),
    maxEstimate: pick(bestEpley),
    volume: pick(volume),
    amount: { ...pick(totalAmount), secs },
    count: hist.length,
  };
}
