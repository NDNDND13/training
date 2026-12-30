// „Vier Wochen Hinhören“ (Spec 7-10): Eichung des Gefühls „noch zwei“ im letzten Ziel-Satz.
// Gespeichert werden nur Eingaben (AD-3/AD-4): `set.reserveCheck` (0–5) und `data.reserveRuns`
// ([{ id, startedAt, exerciseIds: [a, b], endedAt? }]). Alles andere wird hier berechnet. Rein.
//
// Bedeutung von +X: Beim Gefühl „noch zwei“ waren noch X Wiederholungen möglich.

import { findExercise, hasWeight, exerciseSettings } from './exercises.js';
import { setsOf } from './training.js';
import { goalOf } from './entry.js';
import { localDay, dayToMs } from './dates.js';

const DAY = 86_400_000;
export const RESERVE_DAYS = 28; // Messfenster ab Start
export const RESERVE_MIN = 8; // so viele Messungen braucht ein Ergebnis
export const RESERVE_MAX = 5; // +0 … +5
export const RESERVE_FEEL = 2; // das Gefühl „noch zwei“
export const RESERVE_REPEAT_DAYS = 365; // Angebot zur Wiederholung, gezählt ab dem Start des letzten Laufs
export const RESERVE_SHOW_DAYS = 14; // so lange nach dem Ende bleibt das Ergebnis auf „Start“
export const RESERVE_RUNS_MAX = 100;
export const RESERVE_GROUPS = Object.freeze(['Maschinen', 'Kabelzug']);

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isStr = (v) => typeof v === 'string' && v.length > 0;

export const validReserveCheck = (v) => Number.isInteger(v) && v >= 0 && v <= RESERVE_MAX;

// Form der Läufe (Sicherung prüfen): fehlt das Feld, ist das gültig (ältere Sicherungen).
export function validReserveRuns(runs) {
  if (runs === undefined) return true;
  if (!Array.isArray(runs) || runs.length > RESERVE_RUNS_MAX) return false;
  const ids = new Set();
  for (const r of runs) {
    if (!isObj(r) || !isStr(r.id) || ids.has(r.id) || !isNum(r.startedAt)) return false;
    ids.add(r.id);
    if (!Array.isArray(r.exerciseIds) || r.exerciseIds.length !== 2 || !r.exerciseIds.every(isStr) || r.exerciseIds[0] === r.exerciseIds[1]) return false;
    if (r.endedAt !== undefined && r.endedAt !== null && !(isNum(r.endedAt) && r.endedAt >= r.startedAt)) return false;
  }
  return true;
}

// Alle brauchbaren Läufe, nach Start aufsteigend.
export function reserveRuns(data) {
  const runs = data && Array.isArray(data.reserveRuns) ? data.reserveRuns : [];
  return runs
    .filter((r) => isObj(r) && isStr(r.id) && isNum(r.startedAt) && Array.isArray(r.exerciseIds))
    .sort((a, b) => a.startedAt - b.startedAt);
}

// Messfenster eines Laufs: { from, to } (to ausschließlich) – 28 Tage ab Start, vorzeitig beendet früher.
export function runWindow(run) {
  const natural = run.startedAt + RESERVE_DAYS * DAY;
  const ended = isNum(run.endedAt) ? run.endedAt : Infinity;
  return { from: run.startedAt, to: Math.min(natural, ended) };
}

// Zeitpunkt, zu dem der Lauf vorbei ist bzw. war.
export const runEnd = (run) => runWindow(run).to;

// Der laufende Lauf (höchstens einer) oder null.
export function activeRun(data, now) {
  return reserveRuns(data).find((r) => now >= r.startedAt && now < runEnd(r)) ?? null;
}

// Tag N von 28 (Kalendertage, Starttag = Tag 1).
export function runDay(run, now) {
  const days = Math.round((dayToMs(localDay(now)) - dayToMs(localDay(run.startedAt))) / DAY);
  return Math.min(RESERVE_DAYS, Math.max(1, days + 1));
}

// Läuft der Lauf für dieses Training? Das Training beginnt im Messfenster, und der Lauf ist nicht
// vorzeitig beendet worden (ein Training, das am Tag 28 beginnt, darf über das Fenster hinaus dauern).
function runForTraining(data, training, now) {
  if (!training || !isNum(training.startedAt)) return null;
  return (
    reserveRuns(data).find((r) => {
      const { from, to } = runWindow(r);
      if (training.startedAt < from || training.startedAt >= to) return false;
      return !(isNum(r.endedAt) && r.endedAt <= now);
    }) ?? null
  );
}

// Messsatz? Nur der letzte Ziel-Satz (setNo === goal.sets) einer der zwei gewählten Übungen, im Modus
// Wiederholungen, mit Gewicht, in einem Training, das im Messfenster beginnt. Extra-Sätze zählen nie.
export function reserveApplies(data, training, exerciseId, setNo, catalog, now) {
  const run = runForTraining(data, training, now);
  if (!run || !run.exerciseIds.includes(exerciseId)) return false;
  const entry = findExercise(catalog, exerciseId);
  if (!entry || !hasWeight(entry)) return false;
  const goal = goalOf(data, training, exerciseId, catalog);
  return goal.mode === 'reps' && Number.isInteger(setNo) && setNo === goal.sets;
}

// Wählbare Übungen: aus den Studio-Plänen, Gruppe Maschinen oder Kabelzug, mit Gewicht, gemessen in Wdh.
// Reihenfolge wie in den Plänen, ohne Doppel.
export function candidates(data, catalog) {
  const out = [];
  for (const plan of (data && data.plans) || []) {
    if (!plan || plan.kind !== 'studio' || !Array.isArray(plan.exerciseIds)) continue;
    for (const id of plan.exerciseIds) {
      if (out.includes(id)) continue;
      const entry = findExercise(catalog, id);
      if (!entry || !RESERVE_GROUPS.includes(entry.grp) || !hasWeight(entry)) continue;
      if (exerciseSettings(data, catalog, id).mode !== 'reps') continue;
      out.push(id);
    }
  }
  return out;
}

// Alle Messungen eines Laufs: Sätze der Übungen `ids` (Standard: die zwei des Laufs) mit Angabe,
// aus Trainings im Messfenster.
export function runChecks(data, run, ids = run.exerciseIds) {
  const { from, to } = runWindow(run);
  const out = [];
  for (const t of (data && data.trainings) || []) {
    if (!t || !isNum(t.startedAt) || t.startedAt < from || t.startedAt >= to) continue;
    for (const id of ids) {
      for (const s of setsOf(t, id)) if (s && validReserveCheck(s.reserveCheck)) out.push(s.reserveCheck);
    }
  }
  return out;
}

function statsOf(checks) {
  const dist = Array(RESERVE_MAX + 1).fill(0);
  for (const x of checks) dist[x] += 1;
  const n = checks.length;
  if (!n) return { n, mean: null, min: null, max: null, dist };
  return { n, mean: checks.reduce((a, b) => a + b, 0) / n, min: Math.min(...checks), max: Math.max(...checks), dist };
}

// { n, mean, min, max, dist } – dist[x] = Zahl der Sätze mit +x (0–5); ohne Messung mean/min/max null.
export function runStats(data, run) {
  return statsOf(runChecks(data, run));
}

// Je Übung des Laufs: [{ exerciseId, n, mean, min, max, dist }] (Reihenfolge wie im Lauf).
export function exerciseStats(data, run) {
  return run.exerciseIds.map((exerciseId) => ({ exerciseId, ...statsOf(runChecks(data, run, [exerciseId])) }));
}

// Mittel auf eine Nachkommastelle (so wird es angezeigt und so geht es in den Reserve-Satz ein).
export const meanRounded = (mean) => Math.round(mean * 10) / 10;

// Mittel mit einer Nachkommastelle und Komma: 3.25 → „3,3“, 4 → „4,0“.
export const meanText = (mean) => meanRounded(mean).toFixed(1).replace('.', ',');

export const countText = (n) => (n === 1 ? '1 Messung' : `${n} Messungen`);

// Was 2 Wiederholungen Reserve bei Nik heißen: d = gerundetes angezeigtes Mittel − 2 Wiederholungen nach dem Gefühl
// („im Mittel 2,5“ → 3 − 2 = 1).
export function reserveSentence(mean) {
  const d = Math.round(meanRounded(mean)) - RESERVE_FEEL;
  const head = 'Mit 2 Wiederholungen Reserve zu trainieren hieße bei Ihnen:';
  if (d > 0) return `${head} nach dem Gefühl ‚noch zwei‘ noch ${d} weitere ${d === 1 ? 'Wiederholung' : 'Wiederholungen'} machen.`;
  if (d === 0) return `${head} genau beim Gefühl ‚noch zwei‘ aufhören.`;
  return `${head} schon aufhören, wenn es sich nach ‚noch ${RESERVE_FEEL - d}‘ anfühlt.`;
}

// Was nach „Satz fertig“ erscheint: am Messsatz die Abfrage (mit der Kennung des gespeicherten Satzes),
// sonst die Bestätigung. → { action: 'ui.showReserve' | 'ui.showToast', args }.
export function afterSetOverlay({ data, trainingId, exerciseId, setNo, setId, set, hint = null, catalog, now }) {
  const training = ((data && data.trainings) || []).find((t) => t && t.id === trainingId) ?? null;
  const saved = training && Array.isArray(training.sets) && training.sets.some((x) => x && x.id === setId);
  if (saved && reserveApplies(data, training, exerciseId, setNo, catalog, now)) {
    return { action: 'ui.showReserve', args: { setNo, ...set, trainingId, setId, suggestion: hint } };
  }
  return { action: 'ui.showToast', args: { setNo, ...set, suggestion: hint } };
}

// Knopf der Abfrage (data-training-id, data-set-id, data-plus) → Argumente für recordReserve.
export function reserveArgsFromDataset(dataset = {}) {
  const raw = dataset.plus;
  const plus = typeof raw === 'string' && /^\d+$/.test(raw.trim()) ? Number(raw) : Number.NaN;
  return { trainingId: String(dataset.trainingId ?? ''), setId: String(dataset.setId ?? ''), plus };
}

// Zeile auf „Start“: { kind: 'offer' | 'repeat' | 'active' | 'result', run? } oder null.
// - kein Lauf: Angebot (Angebote mit `catalog` nur, wenn es zwei wählbare Übungen gibt);
// - ein Lauf läuft: Tag N von 28;
// - letzter Lauf vor ≥ 365 Tagen gestartet: Angebot zur Wiederholung;
// - letzter Lauf vor weniger als 14 Tagen zu Ende: Ergebnis; sonst keine Zeile.
export function startRowState(data, now, catalog = null) {
  const runs = reserveRuns(data);
  const startable = () => !Array.isArray(catalog) || candidates(data, catalog).length >= 2;
  if (!runs.length) return startable() ? { kind: 'offer' } : null;
  const active = activeRun(data, now);
  if (active) return { kind: 'active', run: active };
  const last = runs[runs.length - 1];
  if (now - last.startedAt >= RESERVE_REPEAT_DAYS * DAY) return startable() ? { kind: 'repeat', run: last } : null;
  if (now - runEnd(last) < RESERVE_SHOW_DAYS * DAY) return { kind: 'result', run: last };
  return null;
}
