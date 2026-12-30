// Hilfen rund um den Übungs-Katalog (AD-7). Der Katalog (Inhalt von catalog.json)
// wird immer als Argument hereingereicht; der Kern liest nie selbst Dateien.

// Anzeigereihenfolge der Gruppen. „Heimgeräte“ (0.41.0): Klimmzugstange, Widerstandsband, Kettlebell.
// „Bauch & Rumpf“ (0.43.1) steht nicht im Katalog, sondern wird abgeleitet (displayGroup).
export const CORE_GROUP = 'Bauch & Rumpf';
export const GROUPS = Object.freeze(['Maschinen', 'Kabelzug', 'Bank & Rack', 'Körpergewicht', CORE_GROUP, 'Kurzhantel', 'Heimgeräte']);

const BODYWEIGHT = 'Körpergewicht';

const musclesOf = (entry) =>
  String((entry && entry.mu) || '')
    .split(',')
    .map((m) => m.trim().toLowerCase())
    .filter(Boolean);

// Hauptmuskeln einer Rumpf-Übung (erster Eintrag in `mu`, klein geschrieben).
export const CORE_MUSCLES = Object.freeze(['bauch', 'unterer bauch', 'seitliche bauchmuskeln', 'rumpf', 'rumpfstabilität', 'unterer rücken']);

// Gruppe in den Übungslisten: Katalog-Gruppe „Körpergewicht“ mit Hauptmuskel am Rumpf → „Bauch & Rumpf“
// (Crunch, Plank, Seitstütz, Dead Bug, Superman …). Kniebeuge, Liegestütz, Hüftheben bleiben bei „Körpergewicht“;
// Übungen an Geräten (Bauchmaschine, Sit-up-Bank, Power Tower, Klimmzugstange) bleiben bei ihrem Gerät.
// Der Katalog selbst bleibt unverändert (AD-7).
export function displayGroup(entry) {
  if (!entry) return undefined;
  if (entry.grp === BODYWEIGHT && CORE_MUSCLES.includes(musclesOf(entry)[0])) return CORE_GROUP;
  return entry.grp;
}

// Einseitige Übungen (0.43.1): Wiederholungen bzw. Sekunden zählen je Seite.
// - eine Seite arbeitet, dann die andere: Einarmiges Rudern, Rotary Torso, Multi-Hip, Seitstütz (beide);
// - langsam im Wechsel, jede Seite eine ganze Wiederholung (Standard-Ziel 10–12): Ausfallschritt, Bird Dog,
//   Dead Bug, Hüftheben im Marsch, Plank mit Beinheben.
// Nicht je Seite: zügige Wechsel-Übungen mit Standard-Ziel 20 (Bergsteiger, Fahrrad-Crunch, Beinschere,
// Fersen-Tippen, Schulter-Tippen, Knie zum Ellbogen, Russian Twist) – dort zählt jede Berührung.
export const PER_SIDE = Object.freeze([
  'rudern-einarmig', 'S55', 'S76', 'seitstuetz', 'seitstuetz-knie',
  'ausfallschritt', 'bird-dog', 'dead-bug', 'hueftheben-marsch', 'plank-beinheben',
]);

export const isPerSide = (id) => PER_SIDE.includes(id);
// Geräte ohne Gewicht in kg: am Klimmzug zählt das Körpergewicht, beim Band die Bandstärke.
const NO_WEIGHT_CHIPS = Object.freeze([BODYWEIGHT, 'Klimmzugstange', 'Widerstandsband']);

export function findExercise(catalog, id) {
  if (!Array.isArray(catalog)) return undefined;
  return catalog.find((entry) => entry && entry.id === id);
}

// Übungen ohne Gewicht: Gruppe „Körpergewicht“ sowie Einträge mit Chip „Körpergewicht“,
// „Klimmzugstange“ oder „Widerstandsband“ (Zusatzgewicht wahlweise, siehe weightMode).
export function hasWeight(entry) {
  if (!entry) return true;
  return !(entry.grp === BODYWEIGHT || NO_WEIGHT_CHIPS.includes(entry.chip));
}

// Körpergewicht-Übungen, die man wahlweise mit Zusatzgewicht macht (z. B. Scheibe vor der Brust),
// mit den üblichen Einstiegsstufen der Gewichtsleiter.
export const OPTIONAL_WEIGHT_DEFAULTS = Object.freeze({ hyper: Object.freeze([10, 15]), 'russian-twist': Object.freeze([4, 6, 8]) });

// Halteübungen (Modus Sekunden) und ihr Standard-Ziel.
export const HOLD_DEFAULTS = Object.freeze({
  plank: 60, seitstuetz: 30, 'hollow-hold': 30, baerenstand: 20, 'seitstuetz-knie': 30,
  // 0.47.0 (Nik, 30.12.2026): Dehnungen hält man, schnelle Boden-Übungen zählt man schlecht – beide auf Zeit.
  'beinrueckseite-dehnung': 30, 'hueftbeuger-dehnung': 30, sphinx: 30, kindhaltung: 30, 'knie-zur-brust': 30, 'katze-kuh': 30,
  crunch: 30, 'reverse-crunch': 30, 'fahrrad-crunch': 30, bergsteiger: 30, beinschere: 30, 'fersen-tippen': 30,
});

// Abweichendes Standard-Ziel (Wdh.): Core-Übungen, die man üblicherweise mit mehr Wiederholungen macht;
// Heim-Übungen (0.41.0): Waden, hintere Schulter, Band und Swing mehr, Klimmzüge weniger; Core-Plan (0.41.1): Beine senken, Plank mit Beinheben;
// Heim-Übungen (0.43.0) siehe unten.
export const TARGET_DEFAULTS = Object.freeze({
  'russian-twist': 20, superman: 12, 'hueftheben-marsch': 12, 'schulter-tippen': 20, 'knie-ellbogen-stand': 20,
  'wadenheben-stehend': 15, 'reverse-flys-vorgebeugt': 12, 'trizeps-ueberkopf-kniend': 12, klimmzug: 6, 'band-rudern': 12, 'band-face-pull': 15, 'band-latzug': 12, 'kettlebell-swing': 15,
  'beine-senken': 12, 'plank-beinheben': 12,
  // Heim-Übungen (0.43.0): Band mit mehr Wiederholungen, Negativ-Klimmzug langsam mit wenigen, Langhantel-Curl und Stirndrücken 12
  'band-curl': 15, 'band-trizeps': 15, 'band-pull-apart': 15, 'negativ-klimmzug': 5, 'langhantel-curl': 12, 'langhantel-stirndruecken': 12,
});

// Standard-Ziel einer Übung: 3 × 10 Wiederholungen; Halteübungen in Sekunden.
// extraWeight: Körpergewicht-Übung mit wahlweisem Zusatzgewicht (Gewichtsfeld, leer = ohne Gewicht).
export function defaultSettings(entry) {
  const base = { sets: 3, target: 10, mode: 'reps', ladder: [], note: '', step: 'ladder', extraWeight: false };
  const id = entry && entry.id;
  if (id && Object.hasOwn(HOLD_DEFAULTS, id)) return { ...base, mode: 'secs', target: HOLD_DEFAULTS[id] };
  const withTarget = id && Object.hasOwn(TARGET_DEFAULTS, id) ? { ...base, target: TARGET_DEFAULTS[id] } : base;
  if (id && Object.hasOwn(OPTIONAL_WEIGHT_DEFAULTS, id)) return { ...withTarget, extraWeight: true, ladder: [...OPTIONAL_WEIGHT_DEFAULTS[id]] };
  return withTarget;
}

// Standard überlagert mit den gespeicherten Abweichungen in data.exercises[id].
export function exerciseSettings(data, catalog, id) {
  const base = defaultSettings(findExercise(catalog, id) ?? { id });
  const own = data && data.exercises ? data.exercises[id] : undefined;
  if (!own || typeof own !== 'object' || Array.isArray(own)) return base;
  const merged = { ...base, ...own };
  merged.ladder = Array.isArray(own.ladder) ? [...own.ladder] : base.ladder;
  merged.step = own.step === 'kg1' ? 'kg1' : 'ladder';
  merged.extraWeight = typeof own.extraWeight === 'boolean' ? own.extraWeight : base.extraWeight;
  return merged;
}

// Gewichtsfeld einer Übung: 'required' (Gerät/Hantel), 'optional' (Körpergewicht mit wahlweisem
// Zusatzgewicht – leer heißt ohne) oder 'none' (Körpergewicht).
export function weightMode(data, catalog, id) {
  const entry = findExercise(catalog, id);
  if (hasWeight(entry ?? null)) return 'required';
  return exerciseSettings(data, catalog, id).extraWeight ? 'optional' : 'none';
}

// Gerätechip ohne Fragezeichen und Leerraum am Ende („Matrix S75?“ → „Matrix S75“).
export function displayChip(chip) {
  return String(chip ?? '').replace(/[?\s]+$/u, '');
}

// Einträge mit `nurCoach` (Aufwärm- und Dehnübungen des Coachs) gehören nicht in Pläne und Übungslisten.
export const inLists = (entry) => Boolean(entry) && entry.nurCoach !== true;

// Katalog nach GROUPS geordnet (Gruppe laut displayGroup): [{ group, entries }], Reihenfolge innerhalb der
// Gruppe wie im Katalog.
export function groupCatalog(catalog) {
  const list = Array.isArray(catalog) ? catalog : [];
  return GROUPS.map((group) => ({ group, entries: list.filter((entry) => inLists(entry) && displayGroup(entry) === group) }));
}

export const PICKER_LIMIT = 5;

// Vorschläge für „+ Übung für heute“ (FR-6a): „Passt zu heute“ – Übungen mit gemeinsamen Muskeln (laut `mu`)
// mit den Übungen des Trainings, die meisten Gemeinsamkeiten zuerst; „Zuletzt gemacht“ – die zuletzt trainierten
// verschiedenen Übungen. Je höchstens PICKER_LIMIT; Übungen, die schon im Training sind, fehlen.
export function pickerSuggestions(data, catalog, training, limit = PICKER_LIMIT) {
  const list = Array.isArray(catalog) ? catalog : [];
  const inTraining = new Set((training && training.exerciseIds) || []);
  const today = new Set();
  for (const id of inTraining) for (const m of musclesOf(findExercise(list, id))) today.add(m);
  const fits = list
    .filter((e) => inLists(e) && !inTraining.has(e.id))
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
