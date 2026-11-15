// Hilfen rund um den Übungs-Katalog (AD-7). Der Katalog (Inhalt von catalog.json)
// wird immer als Argument hereingereicht; der Kern liest nie selbst Dateien.

// Anzeigereihenfolge der Gruppen.
export const GROUPS = Object.freeze(['Maschinen', 'Kabelzug', 'Bank & Rack', 'Körpergewicht', 'Kurzhantel']);

const BODYWEIGHT = 'Körpergewicht';

export function findExercise(catalog, id) {
  if (!Array.isArray(catalog)) return undefined;
  return catalog.find((entry) => entry && entry.id === id);
}

// Übungen ohne Gewicht: Gruppe „Körpergewicht“ sowie Einträge mit Chip „Körpergewicht“.
export function hasWeight(entry) {
  if (!entry) return true;
  return !(entry.grp === BODYWEIGHT || entry.chip === BODYWEIGHT);
}

// Standard-Ziel einer Übung: 3 × 10 Wiederholungen; die Planke 3 × 60 Sekunden.
export function defaultSettings(entry) {
  const base = { sets: 3, target: 10, mode: 'reps', ladder: [], note: '' };
  if (entry && entry.id === 'plank') return { ...base, mode: 'secs', target: 60 };
  return base;
}

// Standard überlagert mit den gespeicherten Abweichungen in data.exercises[id].
export function exerciseSettings(data, catalog, id) {
  const base = defaultSettings(findExercise(catalog, id) ?? { id });
  const own = data && data.exercises ? data.exercises[id] : undefined;
  if (!own || typeof own !== 'object' || Array.isArray(own)) return base;
  const merged = { ...base, ...own };
  merged.ladder = Array.isArray(own.ladder) ? [...own.ladder] : base.ladder;
  return merged;
}

// Gerätechip ohne Fragezeichen und Leerraum am Ende („Matrix S75?“ → „Matrix S75“).
export function displayChip(chip) {
  return String(chip ?? '').replace(/[?\s]+$/u, '');
}

// Katalog nach GROUPS geordnet: [{ group, entries }], Reihenfolge innerhalb der Gruppe wie im Katalog.
export function groupCatalog(catalog) {
  const list = Array.isArray(catalog) ? catalog : [];
  return GROUPS.map((group) => ({ group, entries: list.filter((entry) => entry && entry.grp === group) }));
}
