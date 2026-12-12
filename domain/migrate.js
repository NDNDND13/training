// Bringt ein gespeichertes Datendokument auf die aktuelle Form (AD-3).
// Ältere oder lückenhafte Dokumente werden ergänzt; neuere werden abgelehnt,
// damit nichts überschrieben wird, was diese Version nicht versteht.

import { SCHEMA_VERSION, createEmptyData } from './data.js';

export class NewerVersionError extends Error {
  constructor(found) {
    super(`schemaVersion ${found} ist neuer als ${SCHEMA_VERSION}`);
    this.name = 'NewerVersionError';
    this.code = 'newer-version';
    this.found = found;
  }
}

export class InvalidDataError extends Error {
  constructor(message) {
    super(message);
    this.name = 'InvalidDataError';
    this.code = 'invalid-data';
  }
}

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

export function migrate(raw) {
  if (!isPlainObject(raw)) throw new InvalidDataError('Datendokument ist kein Objekt');

  const version = raw.schemaVersion;
  if (version !== undefined && !(Number.isInteger(version) && version >= 0)) {
    throw new InvalidDataError('schemaVersion ist keine nicht-negative ganze Zahl');
  }
  if (version !== undefined && version > SCHEMA_VERSION) throw new NewerVersionError(version);

  const empty = createEmptyData();
  const trainings = Array.isArray(raw.trainings) ? raw.trainings.map(upgradeTraining) : empty.trainings;
  return {
    ...raw,
    schemaVersion: SCHEMA_VERSION,
    settings: { ...empty.settings, ...(isPlainObject(raw.settings) ? raw.settings : {}) },
    exercises: isPlainObject(raw.exercises) ? { ...raw.exercises } : empty.exercises,
    plans: Array.isArray(raw.plans) ? [...raw.plans] : empty.plans,
    trainings,
    homeChecks: Array.isArray(raw.homeChecks) ? [...raw.homeChecks] : empty.homeChecks,
  };
}

// Version 1 → 2 (Epic 6): Standardwerte für Wiederöffnen und spontane Übungen; Vorhandenes bleibt.
function upgradeTraining(t) {
  if (!isPlainObject(t)) return t;
  return {
    ...t,
    pausedMs: Number.isFinite(t.pausedMs) && t.pausedMs >= 0 ? t.pausedMs : 0,
    reopenedAt: Number.isFinite(t.reopenedAt) ? t.reopenedAt : null,
    extraExerciseIds: Array.isArray(t.extraExerciseIds) ? t.extraExerciseIds.filter((id) => typeof id === 'string') : [],
  };
}
