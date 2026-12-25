// Lebenszyklus eines Trainings (AD-3, AD-4, AD-11, AD-12). Reine Funktionen, Zeit kommt als `now`.

import { trainingsByExercise } from './memo.js';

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
// Über einen Index je Übung und binäre Suche (statt alle Trainings je Aufruf zu durchsuchen).
export function previousTrainingFor(data, exerciseId, beforeStartedAt) {
  const list = trainingsByExercise(data).get(exerciseId);
  if (!list || !list.length) return null;
  let lo = 0;
  let hi = list.length; // erstes Training mit startedAt >= beforeStartedAt
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid].startedAt < beforeStartedAt) lo = mid + 1;
    else hi = mid;
  }
  return lo > 0 ? list[lo - 1] : null;
}

// Zeitpunkt der letzten Aktivität: letzter Satz, ohne Satz der Start.
function lastActivity(training) {
  const sets = setList(training);
  if (!sets.length) return training.startedAt;
  return sets.reduce((max, s) => (s.at > max ? s.at : max), sets[0].at);
}

// Bezugszeit für das automatische Ende (AD-12): letzter Satz bzw. Wiederöffnen, was später war.
function referenceTime(training) {
  const last = lastActivity(training);
  return Number.isFinite(training.reopenedAt) ? Math.max(last, training.reopenedAt) : last;
}

// Dauer eines Trainings in ms (AD-3) – die einzige Dauerberechnung: endedAt − startedAt − pausedMs.
// Für ein laufendes Training zählt `now` als Ende.
export function trainingDuration(training, now = null) {
  if (!training) return 0;
  const end = training.endedAt ?? now ?? training.startedAt;
  const paused = Number.isFinite(training.pausedMs) ? training.pausedMs : 0;
  return Math.max(0, end - training.startedAt - paused);
}

// AD-12: beendet ein laufendes Training, dessen Bezugszeit (letzter Satz bzw. Wiederöffnen) mehr als 3 h
// zurückliegt. Gibt dasselbe Objekt zurück, wenn nichts zu tun ist.
export function reconcile(data, now) {
  const trainings = trainingsOf(data);
  let changed = false;
  const next = trainings.map((t) => {
    if (!t || t.endedAt !== null) return t;
    const last = referenceTime(t);
    if (!(now - last > AUTO_END_MS)) return t;
    changed = true;
    return dropEmptyExtras({ ...t, endedAt: last, autoEnded: true });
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

// Spontane Übungen (FR-6a): beim Beenden verschwinden Übungen aus `extraExerciseIds`, die keinen Satz haben;
// sie zählen dann nicht als ausgelassen. Gibt dasselbe Objekt zurück, wenn nichts zu tun ist.
export function dropEmptyExtras(training) {
  const extras = Array.isArray(training.extraExerciseIds) ? training.extraExerciseIds : [];
  const empty = extras.filter((id) => !isDone(training, id));
  if (!empty.length) return training;
  const goals = { ...(training.goals || {}) };
  for (const id of empty) delete goals[id];
  return {
    ...training,
    exerciseIds: (training.exerciseIds || []).filter((id) => !empty.includes(id)),
    extraExerciseIds: extras.filter((id) => !empty.includes(id)),
    goals,
  };
}

// Übungen, die nur in diesem Training dazukamen und noch keinen Satz haben, zählen nicht als offen/ausgelassen.
export function plannedExerciseIds(training) {
  const extras = Array.isArray(training && training.extraExerciseIds) ? training.extraExerciseIds : [];
  const ids = training && Array.isArray(training.exerciseIds) ? training.exerciseIds : [];
  return ids.filter((id) => !extras.includes(id) || isDone(training, id));
}

// Ein Training ohne einen einzigen Satz (leer).
export function isEmptyTraining(training) {
  return Boolean(training) && setList(training).length === 0;
}

// Beim Öffnen (reconcile): das laufende Training von vorher, das gerade ohne Satz automatisch beendet wurde,
// oder null. Die App fragt dann einmal, ob es gelöscht werden soll.
export function autoEndedEmpty(before, after) {
  const was = runningTraining(before);
  if (!was || !isEmptyTraining(was)) return null;
  const now = trainingsOf(after).find((t) => t && t.id === was.id);
  return now && now.endedAt !== null && now.autoEnded === true && isEmptyTraining(now) ? now : null;
}
