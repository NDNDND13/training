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
  return {
    ...raw,
    schemaVersion: SCHEMA_VERSION,
    settings: { ...empty.settings, ...(isPlainObject(raw.settings) ? raw.settings : {}) },
    exercises: isPlainObject(raw.exercises) ? { ...raw.exercises } : empty.exercises,
    plans: Array.isArray(raw.plans) ? [...raw.plans] : empty.plans,
    trainings: Array.isArray(raw.trainings) ? [...raw.trainings] : empty.trainings,
    homeChecks: Array.isArray(raw.homeChecks) ? [...raw.homeChecks] : empty.homeChecks,
  };
}
