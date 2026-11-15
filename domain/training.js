// Lebenszyklus eines Trainings (AD-3, AD-4, AD-11, AD-12). Reine Funktionen, Zeit kommt als `now`.

// Nach so langer Ruhe (seit dem letzten Satz, ohne Satz seit dem Start) endet ein Training von selbst.
export const AUTO_END_MS = 3 * 60 * 60 * 1000; // 10 800 000 ms

const trainingsOf = (data) => (data && Array.isArray(data.trainings) ? data.trainings : []);
const setList = (training) => (training && Array.isArray(training.sets) ? training.sets : []);

// Das eine laufende Training (`endedAt === null`) oder null.
export function runningTraining(data) {
  return trainingsOf(data).find((t) => t && t.endedAt === null) ?? null;
}

// Sätze einer Übung in Speicher-Reihenfolge (Satznummer = Position + 1).
export function setsOf(training, exerciseId) {
  return setList(training).filter((s) => s.exerciseId === exerciseId);
}

// Erledigt ab dem ersten Satz (nie gespeichert, AD-4).
export function isDone(training, exerciseId) {
  return setList(training).some((s) => s.exerciseId === exerciseId);
}

// Zahl der erledigten Übungen des Trainings.
export function doneCount(training) {
  const ids = training && Array.isArray(training.exerciseIds) ? training.exerciseIds : [];
  return ids.filter((id) => isDone(training, id)).length;
}

// AD-11: jüngstes andere Training (beliebiger Plan, laufendes ausgenommen) mit
// startedAt < beforeStartedAt und mindestens einem Satz dieser Übung; sonst null.
export function previousTrainingFor(data, exerciseId, beforeStartedAt) {
  let best = null;
  for (const t of trainingsOf(data)) {
    if (!t || t.endedAt === null) continue;
    if (!(t.startedAt < beforeStartedAt)) continue;
    if (!isDone(t, exerciseId)) continue;
    if (!best || t.startedAt > best.startedAt) best = t;
  }
  return best;
}

// Zeitpunkt der letzten Aktivität: letzter Satz, ohne Satz der Start.
function lastActivity(training) {
  const sets = setList(training);
  if (!sets.length) return training.startedAt;
  return sets.reduce((max, s) => (s.at > max ? s.at : max), sets[0].at);
}

// AD-12: beendet ein laufendes Training, dessen letzte Aktivität mehr als 3 h zurückliegt.
// Gibt dasselbe Objekt zurück, wenn nichts zu tun ist.
export function reconcile(data, now) {
  const trainings = trainingsOf(data);
  let changed = false;
  const next = trainings.map((t) => {
    if (!t || t.endedAt !== null) return t;
    const last = lastActivity(t);
    if (!(now - last > AUTO_END_MS)) return t;
    changed = true;
    return { ...t, endedAt: last, autoEnded: true };
  });
  return changed ? { ...data, trainings: next } : data;
}

// FR-8: Übung in den letzten 3 beendeten Trainings desselben Plans (vor `beforeStartedAt`)
// jeweils im Plan und ohne Satz → true. Weniger als 3 solche Trainings → false.
export const SKIP_STREAK = 3;
export function skippedStreak(data, planId, exerciseId, beforeStartedAt) {
  const last = trainingsOf(data)
    .filter((t) => t && t.planId === planId && t.endedAt !== null && t.startedAt < beforeStartedAt)
    .sort((a, b) => b.startedAt - a.startedAt)
    .slice(0, SKIP_STREAK);
  if (last.length < SKIP_STREAK) return false;
  return last.every((t) => Array.isArray(t.exerciseIds) && t.exerciseIds.includes(exerciseId) && !isDone(t, exerciseId));
}
