// Erfassung einer Übung (AD-4, AD-5, AD-11): Vorbelegung, Vergleichswerte und Kachel-Daten.
// Reine Funktionen über `data`; nichts davon wird gespeichert.

import { exerciseSettings, weightMode } from './exercises.js';
import { runningTraining, setsOf, previousTrainingFor } from './training.js';
// Gegenseitiger Import mit progress.js: nur Funktionen, die erst beim Aufruf gebraucht werden.
import { suggestion, stalledWeight, goalSuggestion, countedSetsIn } from './progress.js';

const trainingById = (data, trainingId) =>
  (data && Array.isArray(data.trainings) ? data.trainings : []).find((t) => t && t.id === trainingId) ?? null;

// Ziel und Modus einer Übung in einem Training: Kopie im Training, sonst Einstellung der Übung (AD-3).
export function goalOf(data, training, exerciseId, catalog) {
  const own = training && training.goals ? training.goals[exerciseId] : undefined;
  if (own && typeof own === 'object') return { sets: own.sets, target: own.target, mode: own.mode === 'secs' ? 'secs' : 'reps' };
  const { sets, target, mode } = exerciseSettings(data, catalog, exerciseId);
  return { sets, target, mode };
}

// Nummer des nächsten Satzes dieser Übung im laufenden Training (ab 1).
export function nextSetNo(data, exerciseId) {
  return setsOf(runningTraining(data), exerciseId).length + 1;
}

// Satz n (ab 1) dieser Übung im letzten Training vor `trainingId` (AD-11) – der Vergleichswert „zuletzt“.
export function lastTimeSet(data, trainingId, exerciseId, n) {
  const training = trainingById(data, trainingId);
  const before = training ? training.startedAt : Infinity;
  const prev = previousTrainingFor(data, exerciseId, before);
  if (!prev) return null;
  return setsOf(prev, exerciseId)[n - 1] ?? null;
}

const numOrNull = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

// Schrittweite außerhalb der Gewichtsleiter (AD-13).
export const WEIGHT_STEP = 2.5;
const roundQuarter = (n) => Math.round(n * 4) / 4;

// AD-13: nächster Wert für +/−, Erhöhung und Rückstufung. `dir` +1 oder −1.
// step 'ladder' (Standard): nächste Stufe der aufsteigenden Leiter in Richtung `dir`, die echt größer bzw.
// kleiner ist; sonst ±2,5 kg. step 'kg1': nächstes volles Kilogramm in Richtung `dir` (41 → 42, 41,5 → 42,
// 40 → 39). Nie unter 0. Ohne Gewicht: +1 → kleinste Stufe bzw. 2,5 (1 kg bei 'kg1'), −1 → null.
export const STEP_MODES = Object.freeze(['ladder', 'kg1']);
export function stepWeight(ladder, weight, dir, step = 'ladder') {
  const steps = (Array.isArray(ladder) ? ladder : [])
    .filter((w) => typeof w === 'number' && Number.isFinite(w) && w > 0)
    .sort((a, b) => a - b);
  const d = dir < 0 ? -1 : 1;
  if (weight === null || weight === undefined || !Number.isFinite(weight)) {
    if (d < 0) return null;
    return roundQuarter(steps.length ? steps[0] : step === 'kg1' ? 1 : WEIGHT_STEP);
  }
  if (step === 'kg1') return Math.max(0, d > 0 ? Math.floor(weight + 1e-9) + 1 : Math.ceil(weight - 1e-9) - 1);
  const next = d > 0 ? steps.find((w) => w > weight) : [...steps].reverse().find((w) => w < weight);
  const value = next !== undefined ? next : weight + d * WEIGHT_STEP;
  return Math.max(0, roundQuarter(value));
}

const maxOrNull = (a, b) => (a === null ? b : b === null ? a : Math.max(a, b));

// Vorbelegungsregel der Folgesätze (EXPERIENCE.md): ein Folgesatz ist nie mit weniger belegt als der Vorgänger.
// Ohne Plan: Werte des Vorgängers. Geplantes Gewicht niedriger → Vorgänger übernehmen;
// gleiches Gewicht → Wdh./Sek. mindestens wie Vorgänger; höheres Gewicht → bleibt.
export function followRule(planned, pred) {
  const p = pred ? { weight: numOrNull(pred.weight), reps: numOrNull(pred.reps), secs: numOrNull(pred.secs) } : null;
  if (!planned) return p ? { ...p } : null;
  const own = { weight: numOrNull(planned.weight), reps: numOrNull(planned.reps), secs: numOrNull(planned.secs) };
  if (!p) return own;
  if (own.weight !== null && p.weight !== null && own.weight < p.weight) return { ...p };
  if (own.weight === p.weight) return { ...own, reps: maxOrNull(own.reps, p.reps), secs: maxOrNull(own.secs, p.secs) };
  return own;
}

// Werte der offenen Kacheln nach dem aktuellen Satz (AD-5: nur aus ui.entry):
// { [setNo]: { weight, reps, secs } } für setNo = entry.setNo + 1 … lastNo.
export function projectedSets(entry, lastNo) {
  const out = {};
  if (!entry) return out;
  let pred = { weight: entry.weight, reps: entry.reps, secs: entry.secs };
  const planned = entry.planned && typeof entry.planned === 'object' ? entry.planned : {};
  for (let n = entry.setNo + 1; n <= lastNo; n++) {
    pred = followRule(planned[n] ?? null, pred);
    out[n] = pred;
  }
  return out;
}

export const LONG_BREAK_MS = 21 * 86_400_000;

// Eine Stufe leichter als `weight` laut Übungs-Einstellungen; null, wenn es keine kleinere (über 0) gibt.
function stepDown(data, catalog, exerciseId, weight) {
  const { ladder, step } = exerciseSettings(data, catalog, exerciseId);
  const down = stepWeight(ladder, weight, -1, step);
  return typeof down === 'number' && down > 0 && down < weight ? down : null;
}

// Stillstand: etwa 5–10 % leichter (Forschung: eine Stufe zurück und neu aufbauen). Leiter: nächste Stufe, die
// mindestens 5 % leichter ist; im 1-kg-Modus bzw. ohne passende Stufe: 7 % weniger, gerundet (1 kg bzw. 2,5 kg).
function stallDown(data, catalog, exerciseId, weight) {
  const { ladder, step } = exerciseSettings(data, catalog, exerciseId);
  const steps = (Array.isArray(ladder) ? ladder : []).filter((w) => typeof w === 'number' && w > 0 && w <= weight * 0.95 + 1e-9).sort((a, b) => a - b);
  let down = step !== 'kg1' && steps.length ? steps[steps.length - 1] : null;
  if (down === null) {
    const unit = step === 'kg1' ? 1 : WEIGHT_STEP;
    down = Math.min(weight - unit, Math.round((weight * 0.93) / unit) * unit);
  }
  return down > 0 && down < weight ? down : null;
}

// Einzige Vorbelegungs-Funktion (AD-5): { weight, reps, secs } für Satz `setNo`, dazu ggf. `hint`
// ('up' | 'down' | 'pause' | 'stall' | 'goal'), das vorgeschlagene Gewicht `hintWeight` bzw. Ziel `hintTarget`.
// Satz 1: erster Satz des letzten Trainings; Satz n > 1: gespeicherter Satz n − 1 dieses Trainings,
// mit einem geplanten Wert aus ui.entry.planned nach der Vorbelegungsregel.
// Ohne Vorgeschichte: Gewicht leer, Wdh. bzw. Sek. = Ziel.
export function prefill(data, ui, exerciseId, setNo, catalog = null) {
  const training = runningTraining(data);
  const goal = goalOf(data, training, exerciseId, catalog);
  const saved = setsOf(training, exerciseId);
  const entry = ui && ui.entry && ui.entry.exerciseId === exerciseId ? ui.entry : null;
  const planned = entry && entry.planned ? entry.planned[setNo] ?? null : null;
  let source = null;
  if (setNo > 1) source = saved[setNo - 2] ?? saved[saved.length - 1] ?? null;
  if (source && planned) source = followRule(planned, source);
  let hint = null;
  let hintWeight = null;
  let hintTarget = null;
  if (!source) {
    const before = training ? training.startedAt : Infinity;
    const prev = previousTrainingFor(data, exerciseId, before);
    source = prev ? setsOf(prev, exerciseId)[0] ?? null : null;
    // Vorschlag des letzten Trainings (AD-14, geändert 2026-12-12): Satz 1 behält das Gewicht vom letzten Mal;
    // Erhöhung bzw. Rückstufung erscheint nur als Hinweis ('up' | 'down', danach 'pause', 'stall', 'goal'), Nik entscheidet.
    const sg = prev && source ? suggestion(data, prev.id, exerciseId, catalog) : null;
    if (sg) {
      hint = sg.kind;
      hintWeight = sg.weight;
    }
    // Lange Pause (≥ 3 Wochen seit dem letzten Training dieser Übung): Hinweis „leichter anfangen“,
    // schont Sehnen und Gelenke; das Gewicht bleibt, Nik entscheidet (wie bei ↑/↓).
    if (prev && training && training.startedAt - prev.startedAt >= LONG_BREAK_MS && source && numOrNull(source.weight) !== null) {
      hint = 'pause';
      // Eine Stufe leichter als Vorschlag zum Antippen (ohne kleinere Stufe: nur der Hinweis)
      hintWeight = stepDown(data, catalog, exerciseId, source.weight);
    }
    // Stillstand (nur ohne anderen Hinweis): eine Stufe zurück und neu aufbauen.
    const counted = prev ? countedSetsIn(data, prev, exerciseId)[0] : null;
    const weight = numOrNull((counted ?? source)?.weight);
    if (!hint && goal.mode === 'reps' && weight !== null && weightMode(data, catalog, exerciseId) !== 'none' && stalledWeight(data, exerciseId, before, catalog) === weight) {
      hint = 'stall';
      hintWeight = stallDown(data, catalog, exerciseId, weight);
    }
    // Ohne Gewicht bzw. Halten: höheres Ziel vorschlagen, solange das Ziel noch darunter liegt.
    // Nach langer Pause (≥ 3 Wochen) kein höheres Ziel vorschlagen – erst wieder einsteigen.
    const longBreak = prev && training && training.startedAt - prev.startedAt >= LONG_BREAK_MS;
    const raise = !hint && prev && !longBreak ? goalSuggestion(data, prev.id, exerciseId, catalog) : null;
    // nur, solange das Ziel seitdem nicht geändert wurde (sonst passt der Vorschlag nicht mehr)
    const prevGoal = raise ? goalOf(data, prev, exerciseId, catalog) : null;
    if (raise && prevGoal.mode === goal.mode && prevGoal.target === goal.target) {
      hint = 'goal';
      hintTarget = raise.target;
    }
  }
  const weight = source ? numOrNull(source.weight) : null;
  const extra = { ...(hint ? { hint } : {}), ...(hintWeight !== null ? { hintWeight } : {}), ...(hintTarget !== null ? { hintTarget } : {}) };
  if (goal.mode === 'secs') return { weight, reps: null, secs: (source && numOrNull(source.secs)) ?? goal.target, ...extra };
  return { weight, reps: (source && numOrNull(source.reps)) ?? goal.target, secs: null, ...extra };
}


// Höchstzahl der Satz-Kacheln (inkl. „+ Satz“).
export const MAX_TILES = 5;

// Zahl der Sätze, die in diesem Training dran sind: Ziel-Sätze, gespeicherte, ggf. ein angefangener Extra-Satz.
function targetSets(goal, savedCount, entry, exerciseId) {
  const extra = entry && entry.exerciseId === exerciseId && Number.isInteger(entry.extraSetNo) ? entry.extraSetNo : 0;
  return Math.max(goal.sets, savedCount, extra === savedCount + 1 ? extra : 0);
}

// Daten der Satz-Kacheln: Anzahl = Ziel-Sätze bzw. gespeicherte Sätze, wenn mehr, ggf. Extra-Satz.
// state: 'saved' (gespeichert), 'current' (jetzt dran), 'planning' (wird gerade vorgeplant) oder 'open'.
// `next` sind die Werte, mit denen eine offene Kachel startet (Vorbelegungsregel).
export function setTiles(data, training, exerciseId, catalog, entry = null) {
  const goal = goalOf(data, training, exerciseId, catalog);
  const saved = setsOf(training, exerciseId);
  const total = targetSets(goal, saved.length, entry, exerciseId);
  const own = entry && entry.exerciseId === exerciseId && entry.setNo === saved.length + 1 ? entry : null;
  const projection = projectedSets(own, total);
  const tiles = [];
  for (let n = 1; n <= total; n++) {
    const today = saved[n - 1] ?? null;
    let state = today ? 'saved' : n === saved.length + 1 ? 'current' : 'open';
    if (state === 'open' && own && own.editingSetNo === n) state = 'planning';
    tiles.push({
      setNo: n,
      state,
      today,
      next: projection[n] ?? null,
      extra: n > goal.sets,
      last: training ? lastTimeSet(data, training.id, exerciseId, n) : null,
    });
  }
  return tiles;
}

// Überblick für den Erfassungsbildschirm; `entry` (ui.entry) zählt einen angefangenen Extra-Satz mit.
export function entryState(data, exerciseId, catalog, entry = null) {
  const training = runningTraining(data);
  const goal = goalOf(data, training, exerciseId, catalog);
  const savedCount = setsOf(training, exerciseId).length;
  const target = targetSets(goal, savedCount, entry, exerciseId);
  return { training, goal, savedCount, setNo: savedCount + 1, allDone: savedCount >= target, extra: savedCount + 1 > goal.sets };
}
