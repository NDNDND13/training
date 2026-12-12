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
  const base = { sets: 3, target: 10, mode: 'reps', ladder: [], note: '', step: 'ladder' };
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
  merged.step = own.step === 'kg1' ? 'kg1' : 'ladder';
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

export const PICKER_LIMIT = 5;

const musclesOf = (entry) =>
  String((entry && entry.mu) || '')
    .split(',')
    .map((m) => m.trim().toLowerCase())
    .filter(Boolean);

// Vorschläge für „+ Übung für heute“ (FR-6a): „Passt zu heute“ – Übungen mit gemeinsamen Muskeln (laut `mu`)
// mit den Übungen des Trainings, die meisten Gemeinsamkeiten zuerst; „Zuletzt gemacht“ – die zuletzt trainierten
// verschiedenen Übungen. Je höchstens PICKER_LIMIT; Übungen, die schon im Training sind, fehlen.
export function pickerSuggestions(data, catalog, training, limit = PICKER_LIMIT) {
  const list = Array.isArray(catalog) ? catalog : [];
  const inTraining = new Set((training && training.exerciseIds) || []);
  const today = new Set();
  for (const id of inTraining) for (const m of musclesOf(findExercise(list, id))) today.add(m);
  const fits = list
    .filter((e) => e && !inTraining.has(e.id))
    .map((e, i) => ({ id: e.id, i, shared: musclesOf(e).filter((m) => today.has(m)).length }))
    .filter((x) => x.shared > 0)
    .sort((a, b) => b.shared - a.shared || a.i - b.i)
    .slice(0, limit)
    .map((x) => x.id);
  const recent = [];
  const past = ((data && data.trainings) || [])
    .filter((t) => t && t.endedAt !== null && Array.isArray(t.sets))
    .sort((a, b) => b.startedAt - a.startedAt);
  for (const t of past) {
    for (const s of [...t.sets].reverse()) {
      if (recent.length >= limit) break;
      if (!inTraining.has(s.exerciseId) && !recent.includes(s.exerciseId) && findExercise(list, s.exerciseId)) recent.push(s.exerciseId);
    }
    if (recent.length >= limit) break;
  }
  return { fits, recent };
}
