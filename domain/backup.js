// Datensicherung (AD-9, FR-26–FR-28): Format prüfen, migrieren, Umfang und Alter berechnen.
// Rein – Datei lesen/schreiben und Teilen liegen in der Schale.

import { SCHEMA_VERSION } from './data.js';
import { migrate } from './migrate.js';
import { localDay, dayToMs } from './dates.js';
import { validCorePlan } from './core-plan.js';
import { validReserveRuns, validReserveCheck } from './reserve.js';

export const BACKUP_FORMAT = 'trainings-app-sicherung';
export const REMIND_DAYS = 7;
const DAY = 86_400_000;

export function makeBackup(data, now) {
  return { format: BACKUP_FORMAT, schemaVersion: SCHEMA_VERSION, exportedAt: now, data };
}

export function backupFileName(now) {
  return `training-sicherung-${localDay(now)}.json`;
}

// Umfang für Anzeige und Rückfrage: beendete Trainings und Pläne.
export function backupSummary(data) {
  const trainings = (data.trainings || []).filter((t) => t && t.endedAt !== null).length;
  const plans = (data.plans || []).length;
  return { trainings, plans };
}

// Ganze Kalendertage zwischen zwei Zeitpunkten (lokal).
export function daysBetween(from, to) {
  return Math.round((dayToMs(localDay(to)) - dayToMs(localDay(from))) / DAY);
}

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isStr = (v) => typeof v === 'string' && v.length > 0;
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const numOrNull = (v) => v === null || isNum(v);

// Form der Daten prüfen (AD-3), bevor sie alles ersetzen: Pläne und Trainings müssen da sein,
// jeder Eintrag die Felder haben, die die App liest. Sonst gilt die Datei als ungültig.
export function validShape(d) {
  if (!isObj(d) || !Array.isArray(d.plans) || !Array.isArray(d.trainings)) return false;
  if (d.homeChecks !== undefined && !Array.isArray(d.homeChecks)) return false;
  const plansOk = d.plans.every(
    (p) => isObj(p) && isStr(p.id) && (p.kind === 'studio' || p.kind === 'home') && typeof p.name === 'string' && Array.isArray(p.exerciseIds)
  );
  const setOk = (s) => isObj(s) && isStr(s.id) && isStr(s.exerciseId) && numOrNull(s.weight) && numOrNull(s.reps) && numOrNull(s.secs) && isNum(s.at) &&
    (s.reserveCheck === undefined || validReserveCheck(s.reserveCheck)); // Vier Wochen Hinhören: +0 … +5
  const trainingsOk = d.trainings.every(
    (t) =>
      isObj(t) && isStr(t.id) && typeof t.planName === 'string' && Array.isArray(t.exerciseIds) &&
      isNum(t.startedAt) && numOrNull(t.endedAt) && Array.isArray(t.sets) && t.sets.every(setOk)
  );
  const checksOk = (d.homeChecks || []).every((h) => isObj(h) && isStr(h.planId) && typeof h.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(h.day));
  // Ziele und Übungs-Einstellungen: nur die erwarteten Typen (Zahlen werden in Texte eingesetzt).
  // Bereiche wie GOAL_LIMITS (sets 1–5, Ziel 1–600 für Wdh. oder Sekunden), Leiter-Stufen 0–999 kg.
  const intOpt = (v, lo, hi) => v === undefined || (Number.isInteger(v) && v >= lo && v <= hi);
  const goalOk = (g) => isObj(g) && intOpt(g.sets, 1, 5) && intOpt(g.target, 1, 600) && (g.mode === undefined || g.mode === 'reps' || g.mode === 'secs');
  const goalsOk = d.trainings.every((t) => !isObj(t) || t.goals === undefined || (isObj(t.goals) && Object.values(t.goals).every(goalOk)));
  const exOk = (e) =>
    goalOk(e) &&
    (e.ladder === undefined || (Array.isArray(e.ladder) && e.ladder.length <= 60 && e.ladder.every((w) => isNum(w) && w > 0 && w <= 999))) &&
    (e.note === undefined || typeof e.note === 'string') &&
    (e.step === undefined || e.step === 'ladder' || e.step === 'kg1') &&
    (e.extraWeight === undefined || typeof e.extraWeight === 'boolean');
  const exercisesOk = d.exercises === undefined || (isObj(d.exercises) && Object.values(d.exercises).every(exOk));
  const settingsOk = d.settings === undefined || (isObj(d.settings) && (d.settings.wakeMode === undefined || d.settings.wakeMode === 'auto' || d.settings.wakeMode === 'on') &&
      (d.settings.lastBackupAt === undefined || d.settings.lastBackupAt === null || isNum(d.settings.lastBackupAt)));
  // Fortschritt im 4-Wochen-Core-Plan (seit 0.41.1, wahlweise): Stufe, Woche, Einheiten, Verlauf mit Bereichen.
  const corePlanOk = validCorePlan(d.corePlan);
  // Läufe von „Vier Wochen Hinhören“ (seit 0.46.0, wahlweise).
  const reserveOk = validReserveRuns(d.reserveRuns);
  return plansOk && trainingsOk && checksOk && goalsOk && exercisesOk && settingsOk && corePlanOk && reserveOk;
}

// Liest den Text einer Datei: { ok: true, exportedAt, data, summary } oder { ok: false, reason: 'invalid'|'newer' }.
export function parseBackup(text) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'invalid' };
  }
  if (!raw || typeof raw !== 'object' || raw.format !== BACKUP_FORMAT) return { ok: false, reason: 'invalid' };
  if (!Number.isInteger(raw.schemaVersion) || typeof raw.exportedAt !== 'number') return { ok: false, reason: 'invalid' };
  if (raw.schemaVersion > SCHEMA_VERSION) return { ok: false, reason: 'newer' };
  if (!validShape(raw.data)) return { ok: false, reason: 'invalid' };
  let data;
  try {
    data = migrate(raw.data);
  } catch (err) {
    return { ok: false, reason: err && err.code === 'newer-version' ? 'newer' : 'invalid' };
  }
  return { ok: true, exportedAt: raw.exportedAt, data, summary: backupSummary(data) };
}

// Ersetzen nach dem Laden: Daten der Sicherung, lastBackupAt = exportedAt (AD-9).
// Ein Zeitpunkt in der Zukunft (falsche Uhr) wird auf `now` begrenzt, sonst käme die Erinnerung nie.
export function restoredData(parsed, now = Infinity) {
  return { ...parsed.data, settings: { ...parsed.data.settings, lastBackupAt: Math.min(parsed.exportedAt, now) } };
}

// FR-28: Erinnerung in der Bilanz, wenn die letzte Sicherung ≥ 7 Tage alt (oder nie) ist und
// „Später“ nicht für genau dieses Training gewählt wurde.
export function backupDue(data, trainingId, now) {
  const s = data.settings || {};
  if (s.backupPostponedTrainingId === trainingId) return false;
  if (typeof s.lastBackupAt !== 'number') return true;
  return daysBetween(s.lastBackupAt, now) >= REMIND_DAYS;
}
