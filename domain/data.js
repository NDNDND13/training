// Form des Datendokuments (AD-3). Felder werden nur ergänzt, nie umgedeutet.

export const SCHEMA_VERSION = 1;

export function createEmptySettings() {
  return { wakeMode: 'auto', lastBackupAt: null, backupPostponedTrainingId: null };
}

export function createEmptyData() {
  return {
    schemaVersion: SCHEMA_VERSION,
    settings: createEmptySettings(),
    exercises: {},
    plans: [],
    trainings: [],
    homeChecks: [],
  };
}
