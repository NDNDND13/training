// Plan-Assistent (2026-12-25): erstellt aus Zielen, Tagen pro Woche, Dauer und Ort vollständige Trainingspläne.
// Regeln nach Recherche (_bmad-output/planning-artifacts/research-trainingsplan-2026-12-25.md):
// jede große Muskelgruppe ≥ 2× pro Woche, Wochenvolumen je Muskel zwischen Unter- und Obergrenze,
// höchstens 2 Ziele mit Priorität, Zeitmodell je Einheit. Rein und deterministisch (AD-2/AD-4).

import { hasWeight, isPerSide } from './exercises.js';

export const GOALS = Object.freeze([
  { key: 'breiter', label: 'Breiter werden', p1: ['lat', 'schulter_s'], p2: ['ruecken_o', 'schulter_h'] },
  { key: 'arme', label: 'Dickere Arme (Bizeps, Trizeps)', p1: ['bizeps', 'trizeps'], p2: [] },
  { key: 'brust', label: 'Mehr Brust', p1: ['brust'], p2: ['trizeps'] },
  { key: 'schultern', label: 'Breite Schultern', p1: ['schulter_s'], p2: ['schulter_h', 'schulter_v'] },
  { key: 'beine', label: 'Starke Beine und Po', p1: ['quads', 'gluteus'], p2: ['hams', 'waden'] },
  { key: 'ruecken', label: 'Gesunder Rücken, gute Haltung', p1: ['ruecken_o', 'schulter_h', 'unt_ruecken', 'rumpf'], p2: ['gluteus', 'hams'] },
  { key: 'core', label: 'Bauch und Rumpf', p1: ['bauch', 'rumpf'], p2: ['unt_ruecken'] },
  { key: 'fit', label: 'Allgemein fit und kräftig', p1: [], p2: [] },
]);

export const DAYS = Object.freeze([2, 3, 4, 5]);
export const MINUTES = Object.freeze([45, 60, 75]);
// Gemischte Woche (0.50.0): eigene Dauer für die Tage zu Hause, auch kurz (z. B. morgens vor der Arbeit).
export const HOME_MINUTES = Object.freeze([30, 45, 60, 75]);
export const LOCATIONS = Object.freeze([
  { key: 'studio', label: 'Studio' },
  { key: 'home', label: 'Zu Hause' },
  // 0.48.0: gemischte Woche – homeDays Tage zu Hause, die übrigen im Studio (siehe MIXED_PATTERNS).
  { key: 'mixed', label: 'Beides' },
]);

// Gemischte Woche (0.48.0): Ort je Tag (S = Studio, H = zu Hause) nach Tagen und Heim-Tagen. Studio und zu Hause
// sind möglichst abwechselnd verteilt; Tag i bekommt die Vorlage i aus SPLITS_FULL (Ganzkörper an jedem Tag).
export const MIXED_PATTERNS = Object.freeze({
  2: Object.freeze({ 1: 'SH' }),
  3: Object.freeze({ 1: 'SHS', 2: 'HSH' }),
  4: Object.freeze({ 1: 'SHSS', 2: 'SHSH', 3: 'HSHH' }),
  5: Object.freeze({ 1: 'SSHSS', 2: 'SHSHS', 3: 'HSHSH', 4: 'HHSHH' }),
});

// Heim-Tage einer gemischten Woche: ganze Zahl von 1 bis Tage−1; ohne gültige Zahl 1.
export function clampHomeDays(value, days) {
  const n = Math.round(Number(value));
  const max = Math.max(1, days - 1);
  if (value === null || value === '' || !Number.isFinite(n)) return 1;
  return Math.min(max, Math.max(1, n));
}

// Ausstattung zu Hause (0.39.0): nur Geräte, für die es im Katalog mindestens eine Übung gibt
// (siehe availableEquipment). Körpergewicht und eine Matte gehen immer. label = Auswahl,
// name = im Satz („Für Ihre Ausstattung: …“), dat = nach „Mit …“ (Hinweise).
// implies: eine verstellbare Bank lässt sich auch flach stellen.
export const EQUIPMENT = Object.freeze([
  Object.freeze({ key: 'kurzhanteln', label: 'Kurzhanteln', name: 'Kurzhanteln', dat: 'Kurzhanteln', implies: [] }),
  Object.freeze({ key: 'flachbank', label: 'Flache Hantelbank', name: 'flache Hantelbank', dat: 'einer flachen Hantelbank', implies: [] }),
  Object.freeze({ key: 'schraegbank', label: 'Verstellbare Hantelbank (Lehne schräg und aufrecht)', name: 'verstellbare Hantelbank', dat: 'einer verstellbaren Hantelbank', implies: ['flachbank'] }),
  Object.freeze({ key: 'langhantel', label: 'Langhantel mit Ständer für Kniebeugen', name: 'Langhantel mit Ständer', dat: 'einer Langhantel mit Ständer', implies: [] }),
  // 0.41.0: Heimgeräte mit eigenen Katalog-Übungen
  Object.freeze({ key: 'klimmzugstange', label: 'Klimmzugstange (z. B. im Türrahmen)', name: 'Klimmzugstange', dat: 'einer Klimmzugstange', implies: [] }),
  Object.freeze({ key: 'band', label: 'Widerstandsband mit Tür-Anker', name: 'Widerstandsband mit Tür-Anker', dat: 'einem Widerstandsband mit Tür-Anker', implies: [] }),
  Object.freeze({ key: 'kettlebell', label: 'Kettlebell', name: 'Kettlebell', dat: 'einer Kettlebell', implies: [] }),
]);
const EQUIPMENT_KEYS = EQUIPMENT.map((e) => e.key);

// Gewählte Ausstattung: nur bekannte Geräte, jedes einmal, in fester Reihenfolge.
export function normalizeEquipment(list) {
  const set = new Set(Array.isArray(list) ? list : []);
  return EQUIPMENT_KEYS.filter((k) => set.has(k));
}

// Frühere Orte (bis 0.38): „zu Hause mit Kurzhanteln und Bank“ erlaubte alle Kurzhantel-Übungen
// (auch Schrägbank und Schulterdrücken mit Lehne), „ohne Geräte“ nur Körpergewicht.
export const LEGACY_LOCATIONS = Object.freeze({
  'home-db': Object.freeze(['kurzhanteln', 'flachbank', 'schraegbank']),
  'home-bw': Object.freeze([]),
});

// Ort und Ausstattung aus einer Eingabe (auch alte Werte); unbekannter Ort = Studio.
export function resolveLocation(location, equipment) {
  if (Object.hasOwn(LEGACY_LOCATIONS, location)) return { location: 'home', equipment: [...LEGACY_LOCATIONS[location]] };
  return { location: location === 'home' || location === 'mixed' ? location : 'studio', equipment: normalizeEquipment(equipment) };
}

// Matte (0.49.0): kein Gerät der Liste, sondern standardmäßig vorhanden; nur `noMat` (im Assistenten abgewählt)
// nimmt die Übungen am Boden heraus. So bleiben alle Eingaben ohne noMat unverändert.
export const MAT_ITEM = Object.freeze({ key: 'matte', label: 'Matte (für Übungen am Boden)', name: 'Matte', dat: 'einer Matte', implies: [] });

// Geräte samt allem, was sie mit abdecken (verstellbare Bank = auch flache Bank); die Matte, außer bei noMat.
export function effectiveEquipment(equipment, noMat = false) {
  const set = new Set(equipment);
  if (!noMat) set.add('matte');
  for (const e of EQUIPMENT) if (set.has(e.key)) for (const k of e.implies) set.add(k);
  return set;
}

// Passt die Übung zur Ausstattung? Studio-Geräte ('studio') nie zu Hause.
export function fitsEquipment(id, equipment, noMat = false) {
  const ex = EXERCISES[id];
  if (!ex) return false;
  return fitsHave(ex, effectiveEquipment(equipment, noMat));
}
const fitsHave = (ex, have) => ex.needs.every((k) => have.has(k));

export const MUSCLES = Object.freeze({
  brust: 'Brust',
  lat: 'breiter Rückenmuskel',
  ruecken_o: 'oberer Rücken',
  schulter_v: 'vordere Schulter',
  schulter_s: 'seitliche Schulter',
  schulter_h: 'hintere Schulter',
  bizeps: 'Bizeps',
  trizeps: 'Trizeps',
  quads: 'vorderer Oberschenkel',
  hams: 'hinterer Oberschenkel',
  gluteus: 'Gesäß',
  waden: 'Waden',
  bauch: 'Bauch',
  rumpf: 'Rumpf',
  unt_ruecken: 'unterer Rücken',
});

const BIG = ['brust', 'lat', 'ruecken_o', 'quads', 'hams', 'gluteus'];
const SMALL = ['schulter_s', 'schulter_h', 'bizeps', 'trizeps'];
const LOWER = ['quads', 'hams', 'gluteus', 'waden'];
const CORE_KEYS = ['bauch', 'rumpf', 'unt_ruecken'];

// Bauch und Rumpf zählen gemeinsam als 'core' (Grenzen, Priorität, Sätze je Einheit).
export const volumeKey = (m) => (m === 'bauch' || m === 'rumpf' ? 'core' : m);

// Profil (0.45.0, Recherche _bmad-output/planning-artifacts/research/recherche-trainingsplaene.md, Abschnitt 6):
// Trainingserfahrung, Altersgruppe und Ergebnis des Gesundheits-Checks. Ohne Angabe gilt „etwas Erfahrung“.
export const LEVELS = Object.freeze([
  Object.freeze({ key: 'neu', label: 'Noch nicht oder weniger als 3 Monate (auch nach über 6 Monaten Pause)', name: 'Einsteiger' }),
  Object.freeze({ key: 'mittel', label: '3 Monate bis 1 Jahr', name: 'etwas Erfahrung' }),
  Object.freeze({ key: 'erfahren', label: 'Mehr als 1 Jahr', name: 'Erfahren' }),
]);
// 0.45.1: „unter 18“ (Einsteiger-Stufe und Hinweis für Jugendliche); „unter 50“ heißt jetzt „18–49“ (Schlüssel bleibt).
export const AGE_GROUPS = Object.freeze([
  Object.freeze({ key: 'u18', label: 'unter 18' }),
  Object.freeze({ key: 'u50', label: '18–49' }),
  Object.freeze({ key: '50-64', label: '50–64' }),
  Object.freeze({ key: '65-74', label: '65–74' }),
  Object.freeze({ key: '75+', label: 'ab 75' }),
]);
export const DEFAULT_LEVEL = 'mittel';

// Gesundheits-Check (0.45.1): eigene, einfache Ja/Nein-Fragen zu den Themen des PAR-Q+ (nicht dessen Wortlaut).
// Jede Frage wird einzeln beantwortet; die Antworten stehen nur im offenen Blatt und werden nie gespeichert,
// nur das Ergebnis mit Datum (ui.wizard.profile.check). Frage 6 („nur unter Aufsicht“) gibt nie frei.
export const HEALTH_QUESTIONS = Object.freeze([
  'Hat eine Ärztin oder ein Arzt bei Ihnen eine Herzkrankheit oder zu hohen Blutdruck festgestellt – oder nehmen Sie deswegen dauerhaft Medikamente?',
  'Spüren Sie Schmerzen oder Druck in der Brust – in Ruhe, im Alltag oder bei Anstrengung?',
  'Haben Sie im letzten Jahr wegen Schwindel das Gleichgewicht oder das Bewusstsein verloren?',
  'Haben Sie eine andere dauerhafte Krankheit, zum Beispiel Diabetes oder eine Nieren- oder Lungenkrankheit?',
  'Haben Sie Beschwerden an Knochen, Gelenken oder Rücken, die durch mehr Bewegung schlimmer werden könnten?',
  'Sollen Sie laut ärztlichem Rat nur unter Aufsicht Sport treiben?',
]);
export const SUPERVISION_QUESTION = 5;

// Ergebnis aus den Antworten (true = Ja): alles Nein → 'clear'; ein Ja mit ärztlicher Freigabe (nicht bei Frage 6)
// → 'doctor'; sonst 'see'. null, solange eine Frage offen ist.
export function healthResult(answers, cleared = false) {
  if (!Array.isArray(answers) || answers.length !== HEALTH_QUESTIONS.length || answers.some((a) => typeof a !== 'boolean')) return null;
  if (!answers.includes(true)) return 'clear';
  return cleared && !answers[SUPERVISION_QUESTION] ? 'doctor' : 'see';
}

// Stellgrößen je Stufe (Tabelle 6.3): direkte Sätze je Muskel und Einheit (Remmert 2025), höchstens Sätze je
// Übung, Sätze der Vorlage (Einsteiger: 2 je Übung, Fragala 2019: Einstieg mit wenigen Sätzen; „mittel“ und
// „erfahren“: wie die Vorlage), Ziel-Reserve je Übungstyp (Wiederholungen, die noch gingen; Robinson 2024,
// Halperin 2022) und höchstens Übungen je Einheit (Einsteiger 7, eigene Ableitung, 0.45.1). Die genauen Zahlen
// sind eine eigene Ableitung aus den Spannen der Recherche, keine Werte aus einer einzelnen Quelle.
const LEVEL_PARAMS = Object.freeze({
  neu: Object.freeze({ cap: Object.freeze({ normal: 5, prio: 6 }), maxSets: 3, maxItems: 7, templateSets: Object.freeze({ C: 2, I: 2, K: 2 }), rir: Object.freeze({ C: 3, I: 2, K: 3 }) }),
  mittel: Object.freeze({ cap: Object.freeze({ normal: 6, prio: 8 }), maxSets: 5, maxItems: Infinity, templateSets: null, rir: Object.freeze({ C: 2, I: 1, K: 2 }) }),
  erfahren: Object.freeze({ cap: Object.freeze({ normal: 8, prio: 10 }), maxSets: 5, maxItems: Infinity, templateSets: null, rir: Object.freeze({ C: 1, I: 1, K: 2 }) }),
});
const OLDER = ['65-74', '75+'];

// Profil → Stufe, mit der der Generator rechnet (use), Grund einer vorsichtigeren Stufe und Ziel-Reserve.
// Gesundheits-Check mit „Ja“ (ohne ärztliche Freigabe): wie Einsteiger, überall 3 Wdh. Reserve.
// Ab 75 nur ohne Angabe zur Erfahrung Einsteiger-Stufe (Fragala 2019) – eine gewählte Erfahrung gilt (0.45.1).
// Unter 18 immer Einsteiger-Stufe (Technik vor Gewicht). Ab 65: mindestens 2 Wdh. Reserve.
export function resolveProfile(profile) {
  const p = profile && typeof profile === 'object' && !Array.isArray(profile) ? profile : {};
  const level = LEVELS.some((l) => l.key === p.level) ? p.level : null;
  const age = AGE_GROUPS.some((a) => a.key === p.age) ? p.age : null;
  const c = p.check && typeof p.check === 'object' && typeof p.check.clear === 'boolean' ? p.check : null;
  const check = c ? (c.clear ? (c.doctor === true ? 'doctor' : 'clear') : 'see') : null;
  const base = level ?? DEFAULT_LEVEL;
  const cautious = check === 'see';
  const youth = age === 'u18';
  const use = cautious || youth || (age === '75+' && !level) ? 'neu' : base;
  const reason = cautious ? 'check' : use === base ? null : youth ? 'youth' : 'age';
  const older = OLDER.includes(age);
  const rir = {};
  for (const [t, r] of Object.entries(LEVEL_PARAMS[use].rir)) rir[t] = cautious ? 3 : older ? Math.max(r, 2) : r;
  return { level, age, check, use, reason, cautious, older, rir };
}

// Höchstens so viele direkte Sätze je Muskel und Einheit (Remmert 2025); Prioritätsmuskeln etwas mehr.
// SESSION_CAP = Stufe „etwas Erfahrung“ (ohne Profil); je Stufe siehe sessionCap.
export const SESSION_CAP = LEVEL_PARAMS.mittel.cap;
export const sessionCap = (level = DEFAULT_LEVEL) => (LEVEL_PARAMS[level] ?? LEVEL_PARAMS[DEFAULT_LEVEL]).cap;

// Direkte Sätze (nur Hauptmuskel) einer Einheit für einen Muskel bzw. 'core'.
export function directSets(items, key) {
  return items.reduce((s, it) => s + (EXERCISES[it.id].h.some((m) => volumeKey(m) === key) ? it.sets : 0), 0);
}

// Drücken (Brust, vordere Schulter) und Ziehen (Latissimus, oberer Rücken) aus dem Wochenvolumen.
export function pushPull(weekly) {
  return { push: weekly.brust + weekly.schulter_v, pull: weekly.lat + weekly.ruecken_o };
}

// Wochenvolumen (Sätze, Hauptmuskel 1, Nebenmuskel 0,5): Untergrenze, Basis je Tage (bis 3 | ab 4), Priorität,
// Obergrenze – je Stufe (Tabelle 6.3 der Recherche 0.45; „mittel“ = bisherige Werte). Core = Bauch + Rumpf.
const LIMITS = Object.freeze({
  neu: { big: [4, 6, 8, 12, 16], small: [4, 4, 6, 10, 14], schulter_v: [4, 4, 4, 8, 10], core: [4, 4, 4, 10, 12], unt_ruecken: [0, 2, 2, 4, 6], waden: [0, 0, 0, 4, 8] },
  mittel: { big: [6, 8, 10, 16, 20], small: [4, 6, 8, 14, 18], schulter_v: [4, 4, 4, 10, 12], core: [4, 6, 6, 12, 16], unt_ruecken: [0, 2, 2, 6, 8], waden: [0, 0, 0, 6, 10] },
  erfahren: { big: [6, 10, 12, 18, 22], small: [4, 8, 10, 16, 20], schulter_v: [4, 4, 4, 12, 14], core: [4, 6, 6, 14, 18], unt_ruecken: [0, 2, 2, 6, 8], waden: [0, 0, 0, 8, 12] },
});
export function limits(m, days, level = DEFAULT_LEVEL) {
  const table = LIMITS[level] ?? LIMITS[DEFAULT_LEVEL];
  const row = BIG.includes(m) ? table.big : SMALL.includes(m) ? table.small : table[m];
  if (!row) return { min: 0, base: 0, prio: 0, max: 99 };
  const [min, few, many, prio, max] = row;
  return { min, base: days >= 4 ? many : few, prio, max };
}

// Übungen: t = Typ (C Grundübung, I Isolation, K Core), h = Hauptmuskeln, n = Nebenmuskeln,
// target = Wdh.-Ziel bzw. Sekunden (mode 'secs'), needs = nötige Ausstattung (EQUIPMENT-Schlüssel;
// [] = nur Körpergewicht und Matte; ['studio'] = Maschine, Kabelzug oder Studio-Bank, nie zu Hause).
// Die Ausstattung folgt dem Katalog (chip „Kurzhantel, Bank“ usw.): Rudern und Trizeps-Überkopf mit
// Bank, Schulterdrücken mit aufrechter Lehne, Schrägbankdrücken mit schräger Lehne.
// homeOnly (H, 0.41.0): Heim-Übungen ohne Bank, mit Klimmzugstange, Band oder Kettlebell. Das Studio schlägt
// sie nicht vor – dort gibt es Maschinen und Kabel –, damit Studio-Pläne gleich bleiben.
const BW = Object.freeze([]);
// 0.49.0: Übungen am Boden (liegend, kniend, im Stütz auf den Unterarmen) brauchen zu Hause eine Matte.
const MAT = Object.freeze(['matte']);
const STUDIO = Object.freeze(['studio']);
const X = (t, h, n, target, needs, mode = 'reps') => Object.freeze({ t, h, n, target, needs: Object.freeze([...needs]), mode });
const H = (t, h, n, target, needs) => Object.freeze({ ...X(t, h, n, target, needs), homeOnly: true });
export const EXERCISES = Object.freeze({
  S10: X('C', ['brust'], ['trizeps', 'schulter_v'], 10, STUDIO),
  S13: X('C', ['brust'], ['trizeps', 'schulter_v'], 10, STUDIO),
  schraegbank: X('C', ['brust'], ['trizeps', 'schulter_v'], 10, ['kurzhanteln', 'schraegbank']),
  bankdruecken: X('C', ['brust'], ['trizeps', 'schulter_v'], 10, ['kurzhanteln', 'flachbank']),
  liegestuetz: X('C', ['brust'], ['trizeps', 'schulter_v'], 12, BW),
  'kabel-fly': X('I', ['brust'], [], 12, STUDIO),
  S12: X('I', ['brust'], [], 12, STUDIO),
  S30: X('C', ['lat'], ['bizeps', 'ruecken_o'], 10, STUDIO),
  S33: X('C', ['lat'], ['bizeps', 'ruecken_o'], 10, STUDIO),
  'kabel-latzug': X('C', ['lat'], ['bizeps', 'ruecken_o'], 10, STUDIO),
  pullover: X('I', ['lat'], ['brust'], 12, ['kurzhanteln', 'flachbank']),
  S31: X('C', ['ruecken_o'], ['lat', 'bizeps', 'schulter_h'], 10, STUDIO),
  S34: X('C', ['ruecken_o'], ['lat', 'bizeps', 'schulter_h'], 10, STUDIO),
  'kabel-rudern': X('C', ['ruecken_o'], ['lat', 'bizeps', 'schulter_h'], 10, STUDIO),
  'kabel-rudern-stehend': X('C', ['ruecken_o'], ['lat', 'bizeps', 'schulter_h'], 10, STUDIO),
  'rudern-einarmig': X('C', ['ruecken_o'], ['lat', 'bizeps', 'schulter_h'], 10, ['kurzhanteln', 'flachbank']),
  S22: X('I', ['schulter_h'], ['ruecken_o'], 12, STUDIO),
  S21: X('I', ['schulter_s'], [], 12, STUDIO),
  seitheben: X('I', ['schulter_s'], [], 15, ['kurzhanteln']),
  S20: X('C', ['schulter_v'], ['trizeps', 'schulter_s'], 10, STUDIO),
  S23: X('C', ['schulter_v'], ['trizeps', 'schulter_s'], 10, STUDIO),
  schulterdruecken: X('C', ['schulter_v'], ['trizeps', 'schulter_s'], 10, ['kurzhanteln', 'schraegbank']),
  'kabel-curl': X('I', ['bizeps'], [], 12, STUDIO),
  S40: X('I', ['bizeps'], [], 12, STUDIO),
  'scott-curl': X('I', ['bizeps'], [], 12, STUDIO),
  bizepscurl: X('I', ['bizeps'], [], 12, ['kurzhanteln']),
  'kabel-trizeps': X('I', ['trizeps'], [], 12, STUDIO),
  'trizeps-ueberkopf': X('I', ['trizeps'], [], 12, ['kurzhanteln', 'flachbank']),
  S45: X('I', ['trizeps'], [], 12, STUDIO),
  S42: X('I', ['trizeps'], [], 12, STUDIO),
  S70: X('C', ['quads'], ['gluteus'], 10, STUDIO),
  goblet: X('C', ['quads'], ['gluteus'], 10, ['kurzhanteln']),
  ausfallschritt: X('C', ['quads', 'gluteus'], [], 10, BW),
  kniebeuge: X('C', ['quads'], ['gluteus'], 15, BW),
  'langhantel-kniebeuge': X('C', ['quads'], ['gluteus'], 10, ['langhantel']),
  S71: X('I', ['quads'], [], 12, STUDIO),
  rdl: X('C', ['hams', 'gluteus'], ['unt_ruecken'], 10, ['kurzhanteln']),
  S72: X('I', ['hams'], [], 12, STUDIO),
  S73: X('I', ['hams'], [], 12, STUDIO),
  S76: X('I', ['gluteus'], [], 12, STUDIO),
  hueftheben: X('I', ['gluteus'], ['hams'], 15, MAT),
  S75: X('I', [], ['gluteus'], 12, STUDIO),
  S52: X('K', ['unt_ruecken'], [], 12, STUDIO),
  hyper: X('K', ['unt_ruecken'], ['gluteus', 'hams'], 12, STUDIO),
  'bird-dog': X('K', ['unt_ruecken'], ['rumpf'], 10, MAT),
  superman: X('K', ['unt_ruecken'], [], 12, MAT),
  S51: X('K', ['bauch'], [], 12, STUDIO),
  S50: X('K', ['bauch'], [], 12, STUDIO),
  'beinheben-hang': X('K', ['bauch'], [], 10, STUDIO),
  'reverse-crunch': X('K', ['bauch'], [], 30, MAT, 'secs'),
  crunch: X('K', ['bauch'], [], 30, MAT, 'secs'),
  plank: X('K', ['rumpf'], [], 45, MAT, 'secs'),
  seitstuetz: X('K', ['rumpf'], [], 30, MAT, 'secs'),
  'hollow-hold': X('K', ['rumpf'], [], 30, MAT, 'secs'),
  S55: X('K', ['rumpf'], [], 12, STUDIO),
  'dead-bug': X('K', ['rumpf'], [], 10, MAT),
  S57: X('I', ['waden'], [], 15, STUDIO),
  S74: X('I', [], [], 12, STUDIO),
  // Heim-Übungen (0.41.0)
  'kh-rudern-vorgebeugt': H('C', ['ruecken_o'], ['lat', 'bizeps', 'schulter_h'], 10, ['kurzhanteln']),
  'schulterdruecken-stehend': H('C', ['schulter_v'], ['trizeps', 'schulter_s'], 10, ['kurzhanteln']),
  bodendruecken: H('C', ['brust'], ['trizeps', 'schulter_v'], 10, ['kurzhanteln']),
  'trizeps-ueberkopf-kniend': H('I', ['trizeps'], [], 12, ['kurzhanteln']),
  'reverse-flys-vorgebeugt': H('I', ['schulter_h'], ['ruecken_o'], 12, ['kurzhanteln']),
  'wadenheben-stehend': H('I', ['waden'], [], 15, ['kurzhanteln']),
  klimmzug: H('C', ['lat'], ['bizeps', 'ruecken_o'], 6, ['klimmzugstange']),
  'knieheben-haengend': H('K', ['bauch'], [], 10, ['klimmzugstange']),
  'band-rudern': H('C', ['ruecken_o'], ['lat', 'bizeps', 'schulter_h'], 12, ['band']),
  'band-face-pull': H('I', ['schulter_h'], ['ruecken_o'], 15, ['band']),
  'band-latzug': H('C', ['lat'], ['bizeps', 'ruecken_o'], 12, ['band']),
  'kettlebell-swing': H('C', ['gluteus', 'hams'], ['unt_ruecken'], 15, ['kettlebell']),
  'kettlebell-kreuzheben': H('C', ['gluteus', 'hams'], ['quads', 'unt_ruecken'], 10, ['kettlebell']),
  // Heim-Übungen (0.43.0): Band für Arme und hintere Schulter, Goblet mit Kettlebell, Negativ-Klimmzug
  // (gleichwertig zum Klimmzug, nur als Abwechslung in der Liste), Langhantel-Varianten mit eigenen needs.
  // Geräte-Alternativen sind eigene Übungen statt „needs: Kurzhanteln oder Langhantel“: Name, Piktogramm und
  // das erfasste Gewicht (Stange gesamt statt Hantel je Hand) müssen zu dem passen, was man wirklich macht.
  'band-curl': H('I', ['bizeps'], [], 15, ['band']),
  'band-trizeps': H('I', ['trizeps'], [], 15, ['band']),
  'band-pull-apart': H('I', ['schulter_h'], ['ruecken_o'], 15, ['band']),
  'kettlebell-goblet': H('C', ['quads'], ['gluteus'], 10, ['kettlebell']),
  'negativ-klimmzug': H('C', ['lat'], ['bizeps', 'ruecken_o'], 5, ['klimmzugstange']),
  'langhantel-bankdruecken': H('C', ['brust'], ['trizeps', 'schulter_v'], 10, ['langhantel', 'flachbank']),
  'langhantel-rudern': H('C', ['ruecken_o'], ['lat', 'bizeps', 'schulter_h'], 10, ['langhantel']),
  'langhantel-rdl': H('C', ['hams', 'gluteus'], ['unt_ruecken'], 10, ['langhantel']),
  'langhantel-schulterdruecken': H('C', ['schulter_v'], ['trizeps', 'schulter_s'], 10, ['langhantel']),
  'langhantel-curl': H('I', ['bizeps'], [], 12, ['langhantel']),
  'langhantel-stirndruecken': H('I', ['trizeps'], [], 12, ['langhantel', 'flachbank']),
});

// Kandidaten je Muskel in bevorzugter Reihenfolge (Maschinen und Kabel zuerst, gedehnte Position bevorzugt).
// Heim-Übungen (0.41.0) stehen hinter den bisherigen Übungen mit Bank, aber vor reinen Körpergewicht-Übungen;
// für die hintere Schulter kommen die direkten Übungen vor dem einarmigen Rudern. Langhantel-Varianten (0.43.0) stehen
// hinter den Kurzhantel-Übungen (wer beides hat, behält seine Pläne), Band und Kettlebell dahinter.
export const CANDIDATES = Object.freeze({
  brust: ['S10', 'schraegbank', 'kabel-fly', 'S12', 'bankdruecken', 'langhantel-bankdruecken', 'bodendruecken', 'liegestuetz'],
  lat: ['S30', 'kabel-latzug', 'klimmzug', 'band-latzug', 'pullover'],
  ruecken_o: ['S31', 'kabel-rudern', 'kabel-rudern-stehend', 'rudern-einarmig', 'kh-rudern-vorgebeugt', 'langhantel-rudern', 'band-rudern'],
  schulter_h: ['S22', 'reverse-flys-vorgebeugt', 'band-face-pull', 'band-pull-apart', 'rudern-einarmig'],
  schulter_s: ['S21', 'seitheben'],
  schulter_v: ['S20', 'schulterdruecken', 'schulterdruecken-stehend', 'langhantel-schulterdruecken'],
  bizeps: ['kabel-curl', 'S40', 'scott-curl', 'bizepscurl', 'langhantel-curl', 'band-curl'],
  trizeps: ['kabel-trizeps', 'trizeps-ueberkopf', 'S45', 'S42', 'trizeps-ueberkopf-kniend', 'langhantel-stirndruecken', 'band-trizeps'],
  quads: ['S70', 'S71', 'goblet', 'langhantel-kniebeuge', 'kettlebell-goblet', 'ausfallschritt', 'kniebeuge'],
  hams: ['S72', 'rdl', 'S73', 'langhantel-rdl', 'kettlebell-kreuzheben', 'kettlebell-swing'],
  gluteus: ['S76', 'hueftheben', 'S75', 'kettlebell-swing', 'kettlebell-kreuzheben'],
  unt_ruecken: ['S52', 'hyper', 'bird-dog', 'superman'],
  bauch: ['S51', 'beinheben-hang', 'knieheben-haengend', 'reverse-crunch', 'crunch'],
  rumpf: ['plank', 'seitstuetz', 'S55', 'dead-bug', 'hollow-hold'],
  waden: ['S57', 'wadenheben-stehend'],
});

// Gleichwertige Geräte: höchstens eines je Plan.
const EQUIV = [
  ['S10', 'S13'],
  ['S20', 'S23'],
  ['S30', 'S33', 'kabel-latzug'],
  ['S31', 'S34'],
  ['S50', 'S51'],
  ['S72', 'S73'],
  ['S21', 'seitheben'],
  ['S12', 'kabel-fly'],
  ['S42', 'S45'],
  ['goblet', 'langhantel-kniebeuge', 'kettlebell-goblet'],
  // Heim-Übungen (0.41.0): dieselbe Bewegung mit anderem Gerät oder ohne Bank
  ['bankdruecken', 'bodendruecken', 'langhantel-bankdruecken'],
  ['schulterdruecken', 'schulterdruecken-stehend', 'langhantel-schulterdruecken'],
  ['trizeps-ueberkopf', 'trizeps-ueberkopf-kniend'],
  ['rudern-einarmig', 'kh-rudern-vorgebeugt', 'band-rudern', 'langhantel-rudern'],
  ['S22', 'reverse-flys-vorgebeugt', 'band-face-pull', 'band-pull-apart'],
  ['klimmzug', 'band-latzug', 'negativ-klimmzug'],
  ['rdl', 'kettlebell-kreuzheben', 'langhantel-rdl'],
  ['S57', 'wadenheben-stehend'],
  // 0.43.0: Curl mit Kurzhantel, Langhantel oder Band; Trizepsdrücken am Kabel oder mit Band
  ['bizepscurl', 'langhantel-curl', 'band-curl'],
  ['kabel-trizeps', 'band-trizeps'],
];
const equivalent = (a, b) => a === b || EQUIV.some((g) => g.includes(a) && g.includes(b));

// Vorlagen für 60 Minuten (id: Sätze).
const T = (key, name, kind, items) => ({ key, name, kind, items });
const TEMPLATES = {
  FB_A: T('FB_A', 'Ganzkörper A', 'full', [['S70', 3], ['S10', 3], ['S30', 3], ['S72', 3], ['S21', 2], ['kabel-trizeps', 2], ['S51', 2]]),
  FB_B: T('FB_B', 'Ganzkörper B', 'full', [['rdl', 3], ['S31', 3], ['S20', 3], ['S71', 3], ['S22', 2], ['kabel-curl', 2], ['plank', 2]]),
  FB_C: T('FB_C', 'Ganzkörper C', 'full', [['S70', 3], ['schraegbank', 3], ['kabel-latzug', 3], ['S76', 3], ['S21', 2], ['S40', 2], ['seitstuetz', 2]]),
  U_A: T('U_A', 'Oberkörper A', 'upper', [['S10', 3], ['S31', 3], ['S30', 3], ['S21', 3], ['kabel-trizeps', 3], ['kabel-curl', 3]]),
  U_B: T('U_B', 'Oberkörper B', 'upper', [['S20', 3], ['kabel-latzug', 3], ['schraegbank', 3], ['S22', 3], ['trizeps-ueberkopf', 3], ['S40', 3]]),
  L_A: T('L_A', 'Unterkörper A', 'lower', [['S70', 3], ['S72', 3], ['S71', 3], ['S76', 3], ['S51', 3], ['seitstuetz', 2]]),
  L_B: T('L_B', 'Unterkörper B', 'lower', [['rdl', 3], ['goblet', 3], ['S72', 3], ['S75', 2], ['S52', 2], ['plank', 2], ['beinheben-hang', 2]]),
  PUSH: T('PUSH', 'Drücken', 'push', [['S10', 3], ['S20', 3], ['kabel-fly', 3], ['S21', 3], ['S45', 3], ['S55', 2]]),
  PULL: T('PULL', 'Ziehen', 'pull', [['S30', 3], ['S31', 3], ['S22', 3], ['kabel-curl', 3], ['scott-curl', 2], ['S52', 2]]),
  // Ganzkörper D/E nur zu Hause mit wenigen Oberkörper-Übungen (ohne Geräte nur Liegestütze): ein Oberkörper- oder Zieh-Tag bliebe fast leer.
  FB_D: T('FB_D', 'Ganzkörper D', 'full', [['S70', 3], ['S10', 3], ['S31', 3], ['S76', 3], ['S22', 2], ['kabel-trizeps', 2], ['S55', 2]]),
  FB_E: T('FB_E', 'Ganzkörper E', 'full', [['rdl', 3], ['schraegbank', 3], ['S30', 3], ['S71', 3], ['S21', 2], ['kabel-curl', 2], ['crunch', 2]]),
};
const SPLITS = { 2: ['FB_A', 'FB_B'], 3: ['FB_A', 'FB_B', 'FB_C'], 4: ['U_A', 'L_A', 'U_B', 'L_B'], 5: ['U_A', 'L_A', 'PUSH', 'PULL', 'L_B'] };
const SPLITS_FULL = { 2: SPLITS[2], 3: SPLITS[3], 4: ['FB_A', 'FB_B', 'FB_C', 'FB_D'], 5: ['FB_A', 'FB_B', 'FB_C', 'FB_D', 'FB_E'] };
const MIN_ITEMS = 4;
const SPLIT_NAMES = { 2: 'Ganzkörper', 3: 'Ganzkörper', 4: 'Oberkörper/Unterkörper', 5: 'Oberkörper/Unterkörper mit Drücken und Ziehen' };
const FILL = ['kabel-fly', 'S22', 'S57', 'S74', 'reverse-flys-vorgebeugt', 'band-face-pull', 'wadenheben-stehend'];
// Kleine Zusatz-Übungen, die bei Zeitmangel zuerst wegfallen (Waden, Adduktoren).
const LOW = ['S57', 'S74', 'wadenheben-stehend'];

// Welche Muskeln an welchem Tagestyp trainiert werden können.
function dayFits(kind, m) {
  if (m === 'core' || CORE_KEYS.includes(m)) return true;
  if (kind === 'full') return true;
  if (kind === 'lower') return LOWER.includes(m);
  if (kind === 'upper') return !LOWER.includes(m);
  if (kind === 'push') return ['brust', 'schulter_v', 'schulter_s', 'trizeps'].includes(m);
  if (kind === 'pull') return ['lat', 'ruecken_o', 'schulter_h', 'bizeps'].includes(m);
  return false;
}

// Zeitmodell (0.45.0, Recherche Regel 15/16): Minuten je Satz samt Pause. Grundübung mit Ziel ≥ 10 Wdh. 2,5
// (≈ 40 s Satz + 2 min Pause; Singer 2024: > 90 s bringt für Muskelaufbau kaum mehr), mit Ziel ≤ 8 (Kraft) 3,0
// (2–3 min Pause; ACSM 2009, Schoenfeld 2016), Isolation 2,0, Bauch und Rumpf 1,5.
// Einseitige Übungen (isPerSide, 0.45.1): erst eine Seite, dann die andere – je Satz 1,6-mal so lange
// (doppelte Arbeitszeit, die Pause bleibt; eigene Ableitung).
export const PER_SIDE_FACTOR = 1.6;
export function minPerSet(id, target) {
  const ex = EXERCISES[id];
  const t = target ?? ex.target;
  const base = ex.t === 'C' ? (ex.mode === 'reps' && t <= 8 ? 3 : 2.5) : ex.t === 'I' ? 2 : 1.5;
  return isPerSide(id) ? Math.round(base * PER_SIDE_FACTOR * 10) / 10 : base;
}

// Aufwärmen: 4 min allgemein + 2 min Aufwärmsätze je Körperbereich mit Grundübung (Beine/Hüfte, Oberkörper).
// Ganzkörper 8 min wie bisher, Ober- oder Unterkörper-Tag 6 min.
export function warmupMinutes(items) {
  const cs = items.map((it) => EXERCISES[it.id]).filter((ex) => ex.t === 'C');
  const lower = cs.some((ex) => ex.h.some((m) => LOWER.includes(m)));
  const upper = cs.some((ex) => ex.h.some((m) => !LOWER.includes(m) && !CORE_KEYS.includes(m)));
  return 4 + (lower ? 2 : 0) + (upper ? 2 : 0);
}

// Minuten einer Einheit: Aufwärmen + je Übung 1 min Wechsel + Sätze × Minuten je Satz.
// Das Wdh.-Ziel kommt aus der Übung (it.target), sonst aus targetOf(id), sonst aus dem Standard.
export function sessionMinutes(items, targetOf = null) {
  const target = (it) => it.target ?? (targetOf ? targetOf(it.id) : undefined);
  return warmupMinutes(items) + items.reduce((sum, it) => sum + 1 + it.sets * minPerSet(it.id, target(it)), 0);
}

// Übung des Generators, die im Katalog steht (ohne Katalog: alle).
function inCatalogFor(catalog) {
  const ids = new Set((catalog || []).map((e) => e.id));
  return (id) => Boolean(EXERCISES[id]) && (!ids.size || ids.has(id));
}

// Erlaubte Übungen: im Katalog vorhanden; im Studio ohne Heim-Übungen (homeOnly);
// zu Hause nur, was die Ausstattung hergibt (needs ⊆ Ausstattung).
function allowedFor(location, equipment, catalog, noMat = false) {
  const inCatalog = inCatalogFor(catalog);
  const have = effectiveEquipment(equipment, noMat); // einmal berechnen, nicht je Übung
  return (id) => {
    if (!inCatalog(id)) return false;
    return location === 'studio' ? !EXERCISES[id].homeOnly : fitsHave(EXERCISES[id], have);
  };
}

// Technisch anspruchsvolle freie Grundübungen (Recherche PR-P2-2): für Einsteiger nur, wenn nicht JEDER
// Hauptmuskel eine einfachere erlaubte Übung hat (Maschine, Kabel, Kurzhantel mit Bank, Band, Körpergewicht;
// Core zählt nicht). keep: Übungen, die trotzdem bleiben (siehe generatePlans: sonst zu wenige Übungen je Einheit).
// Ergebnis: { allowed, out } mit den entfernten Übungen.
export const DEMANDING = Object.freeze(['rdl', 'langhantel-kniebeuge', 'langhantel-rdl', 'langhantel-rudern', 'kh-rudern-vorgebeugt', 'kettlebell-swing', 'langhantel-schulterdruecken']);
function beginnerFilter(allowed, keep = []) {
  const simpler = (id, m) =>
    Object.keys(EXERCISES).some((x) => x !== id && !DEMANDING.includes(x) && EXERCISES[x].t !== 'K' && EXERCISES[x].h.includes(m) && allowed(x));
  const easierFor = (id) => EXERCISES[id].h.every((m) => simpler(id, m));
  const out = DEMANDING.filter((id) => EXERCISES[id] && allowed(id) && easierFor(id) && !keep.includes(id));
  return { allowed: (id) => allowed(id) && !out.includes(id), out };
}

// Geräte, für die es im Katalog mindestens eine Übung des Generators gibt (für die Auswahl im Assistenten).
export function availableEquipment(catalog) {
  const ids = new Set((catalog || []).map((e) => e.id));
  const used = new Set();
  for (const [id, ex] of Object.entries(EXERCISES)) {
    if (ids.size && !ids.has(id)) continue;
    if (!ex.needs.includes('studio')) for (const k of ex.needs) used.add(k);
  }
  return EQUIPMENT.filter((e) => used.has(e.key));
}

// Oberkörper-Übungen (ohne Beine und Rumpf); sind es zu wenige, trainiert jeder Tag den ganzen Körper.
const UPPER_MIN = 6;
const isUpper = (id) => EXERCISES[id].h.some((m) => !LOWER.includes(m) && !CORE_KEYS.includes(m));
const PULL_KEYS = ['lat', 'ruecken_o'];

const keyOf = (id) => {
  const ex = EXERCISES[id];
  if (ex.h.length) return ex.h[0];
  return ex.n[0] ?? 'extra';
};

// Wochenvolumen je Muskel über alle Pläne (Hauptmuskel 1, Nebenmuskel 0,5); 'core' = Bauch + Rumpf.
export function weeklyVolume(plans) {
  const v = Object.fromEntries([...Object.keys(MUSCLES), 'core'].map((m) => [m, 0]));
  for (const p of plans) {
    for (const it of p.items) {
      const ex = EXERCISES[it.id];
      for (const m of ex.h) v[m] += it.sets;
      for (const m of ex.n) v[m] += it.sets * 0.5;
    }
  }
  v.core = v.bauch + v.rumpf;
  return v;
}

function priorities(goalKeys, days) {
  const valid = [...new Set(goalKeys)].map((k) => GOALS.find((g) => g.key === k)).filter(Boolean);
  const chosen = valid.slice(0, days <= 2 ? 1 : 2);
  const p1 = new Set();
  const p2 = new Set();
  for (const g of chosen) for (const m of g.p1) p1.add(volumeKey(m));
  for (const g of chosen) for (const m of g.p2) if (!p1.has(volumeKey(m))) p2.add(volumeKey(m));
  return { valid, chosen, p1, p2, strength: chosen.some((g) => g.key === 'fit') };
}

function rank(it, p1) {
  const ex = EXERCISES[it.id];
  const prio = ex.h.some((m) => p1.has(volumeKey(m)));
  if (ex.t === 'C') return prio ? 0 : ex.h.some((m) => LOWER.includes(m)) ? 1 : 2;
  if (ex.t === 'I') return prio ? 3 : 4;
  return 5;
}

function sortPlan(plan, p1) {
  const order = plan.items.map((it, i) => [rank(it, p1), i, it]);
  order.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  plan.items = order.map((x) => x[2]);
}

// Erlaubte, nicht gleichwertige Kandidaten für Muskel m in einem Plan (bevorzugte zuerst).
function candidatesFor(m, plan, allowed) {
  const keys = m === 'core' ? ['bauch', 'rumpf'] : [m];
  const out = [];
  for (const k of keys) {
    for (const id of CANDIDATES[k] || []) {
      if (!allowed(id) || out.includes(id)) continue;
      if (plan.items.some((it) => equivalent(it.id, id))) continue;
      out.push(id);
    }
  }
  return out;
}
const pickFor = (m, plan, allowed) => candidatesFor(m, plan, allowed)[0] ?? null;
// Ersatz für einen Platz der Vorlage: Übung für denselben Muskel, sonst für den verwandten Zug-Muskel
// (z. B. zu Hause mit Kurzhanteln ohne Bank: kein Latzug, dafür Rudern vorgebeugt; Latissimus arbeitet mit).
const RELATED = Object.freeze({ lat: 'ruecken_o', ruecken_o: 'lat' });
const substituteFor = (m, plan, allowed) => pickFor(m, plan, allowed) ?? (RELATED[m] ? pickFor(RELATED[m], plan, allowed) : null);

// Ziele gelten in der App je Übung für alle Pläne (AD-3): eine Satzzahl je Übung.
// Erst das Maximum über die Pläne (1 bis maxSets), dann jede Einheit auf die Zeit kürzen (fitPlan ändert Sätze überall).
// Alle späteren Schritte ändern Sätze nur noch überall gleich, damit die Satzzahl je Übung eindeutig bleibt.
function unifySets(plans, fitPlan, maxSets = 5) {
  const max = {};
  for (const p of plans) for (const it of p.items) max[it.id] = Math.max(max[it.id] ?? 0, it.sets);
  for (const p of plans) for (const it of p.items) it.sets = Math.min(maxSets, Math.max(1, max[it.id]));
  plans.forEach(fitPlan);
}

// Tage: runden, auf 2–5 begrenzen; ohne gültige Zahl 3.
function sanitizeDays(value) {
  const n = Math.round(Number(value));
  if (value === null || value === '' || !Number.isFinite(n) || n <= 0) return 3;
  return Math.min(DAYS[DAYS.length - 1], Math.max(DAYS[0], n));
}

// Hauptfunktion. input = { goals: [key…], days, minutes, location: 'studio' | 'home' | 'mixed', homeDays? (nur 'mixed': 1 bis Tage−1),
// equipment: [EQUIPMENT-Schlüssel…],
// profile?: { level, age, check: { clear, doctor? } } } (alte Orte 'home-db'/'home-bw' werden umgedeutet, siehe LEGACY_LOCATIONS).
// Ergebnis: { plans: [{ key, name, items: [{ id, sets, target, mode, rir }], minutes }], goals, weekly, targets, p1, chosen,
// location, equipment, missing, noHome, notes, splitName, level, profile }. goals ohne rir (nur Anzeige, AD-3).
// Gemischt (0.48.0) zusätzlich homeDays und je Plan place: 'studio' | 'home'.
export function generatePlans(input, catalog) {
  const days = sanitizeDays(input && input.days);
  const minutes = MINUTES.includes(Number(input && input.minutes)) ? Number(input.minutes) : 60;
  const resolved = resolveLocation(input && input.location, input && input.equipment);
  const { location } = resolved;
  // Nur Geräte, die der Assistent auch anbietet (sonst stünden unsichtbare, nicht abwählbare Geräte im Text).
  const offered = new Set(availableEquipment(catalog).map((e) => e.key));
  const equipment = resolved.equipment.filter((k) => offered.has(k));
  const home = location === 'home';
  // Gemischte Woche (0.48.0): Ort je Tag nach MIXED_PATTERNS; Studio-Tage mit Studio-Übungen, Heim-Tage mit der Ausstattung.
  const mixed = location === 'mixed';
  const homeDays = mixed ? clampHomeDays(input && input.homeDays, days) : 0;
  const pattern = mixed ? MIXED_PATTERNS[days][homeDays] : '';
  const homeAt = (i) => pattern[i] === 'H';
  const homeMinutes = mixed && HOME_MINUTES.includes(Number(input && input.homeMinutes)) ? Number(input.homeMinutes) : minutes;
  const goalKeys = Array.isArray(input && input.goals) ? input.goals : [];
  const { valid: validGoals, chosen, p1, p2, strength } = priorities(goalKeys, days);
  const profile = resolveProfile(input && input.profile);
  const level = profile.use;
  const P = LEVEL_PARAMS[level];
  const beginner = level === 'neu';
  const lim = (m) => limits(m, days, level);
  // Vergleich (0.45.1): Einsteiger und Erfahrene gegen „etwas Erfahrung“ mit derselben Eingabe (Sätze pro Woche).
  // Einsteiger bekommen höchstens 80 % davon und immer weniger (Recherche PR-P1-1: etwa ein Viertel weniger).
  const reference = level === DEFAULT_LEVEL ? null : countSets(generatePlans({ ...(input || {}), profile: null }, catalog).plans);
  const beginnerCap = beginner ? Math.min(reference - 1, Math.floor(BEGINNER_SHARE * reference)) : Infinity;
  // Ohne Matte (0.49.0, nur zu Hause wirksam): keine Übungen am Boden an den Heim-Tagen.
  const noMat = (home || mixed) && input && input.noMat === true;
  const baseAllowed = mixed ? null : allowedFor(location, equipment, catalog, noMat);
  const allowedStudio = mixed ? allowedFor('studio', equipment, catalog) : null;
  const allowedHome = mixed ? allowedFor('home', equipment, catalog, noMat) : null;
  const directKey = (id, k) => EXERCISES[id].h.some((m) => volumeKey(m) === k);
  // Erlaubte Übungen; für Einsteiger ohne anspruchsvolle Übungen, die eine einfachere ersetzen kann (keep: doch erlaubt).
  let allowed;
  // Gemischte Woche: erlaubte Übungen je Ort; allowed ist dann die Vereinigung (wochenweite Prüfungen).
  let allowedS = null;
  let allowedH = null;
  let pool;
  let hasPull;
  let enforcePushPull;
  let fewUpper;
  let removed = [];
  const setAllowed = (keep = []) => {
    if (mixed) {
      // Einsteiger: Filter je Ort, entfernt ist die Vereinigung beider Orte.
      const s = beginner ? beginnerFilter(allowedStudio, keep) : { allowed: allowedStudio, out: [] };
      const h = beginner ? beginnerFilter(allowedHome, keep) : { allowed: allowedHome, out: [] };
      allowedS = s.allowed;
      allowedH = h.allowed;
      removed = DEMANDING.filter((id) => s.out.includes(id) || h.out.includes(id));
      allowed = (id) => allowedS(id) || allowedH(id);
    } else if (beginner) ({ allowed, out: removed } = beginnerFilter(baseAllowed, keep));
    else allowed = baseAllowed;
    pool = Object.keys(EXERCISES).filter(allowed);
    // Ziehen ≥ Drücken gilt, außer bei Ziel „Mehr Brust“ und wenn die Ausstattung keine Zugübung hergibt.
    hasPull = pool.some((id) => PULL_KEYS.some((k) => directKey(id, k)));
    enforcePushPull = hasPull && !chosen.some((g) => g.key === 'brust');
    // Gemischt: nur aus dem Heim-Pool und nur für die Hinweise (die Vorlagen sind immer Ganzkörper).
    fewUpper = home ? pool.filter(isUpper).length < UPPER_MIN : mixed && Object.keys(EXERCISES).filter((id) => allowedH(id) && isUpper(id)).length < UPPER_MIN;
  };
  // Erlaubte Übungen für einen Plan (gemischt: je nach Ort des Tages; sonst dieselbe Funktion für alle Pläne).
  const allowedIn = (plan) => (!mixed ? allowed : plan.home ? allowedH : allowedS);
  setAllowed();
  const entryOf = new Map((catalog || []).map((e) => [e.id, e]));
  const nameOfEx = new Map((catalog || []).map((e) => [e.id, e.nm]));
  // Ohne Gewicht in kg (Körpergewicht, Klimmzugstange, Band): das Wdh.-Ziel bleibt auch beim Ziel „Kraft“.
  const bodyweight = (id) => entryOf.has(id) && !hasWeight(entryOf.get(id));
  // Wdh.-Ziel je Übung: Ziel „Kraft“ 8 Wdh. bei Grundübungen mit Gewicht (Körpergewichtsübungen behalten ihr Ziel);
  // Einsteiger bleiben bei 10 (Rhea 2003: moderate Lasten, Technik lernen).
  const targetOf = (id) => {
    const ex = EXERCISES[id];
    return strength && level !== 'neu' && ex.t === 'C' && ex.mode === 'reps' && !bodyweight(id) ? 8 : ex.target;
  };
  const mins = (items) => sessionMinutes(items, targetOf);
  const perSet = (id) => minPerSet(id, targetOf(id));
  const notes = [];

  // Zielvolumen je Muskel
  const targets = {};
  for (const m of [...Object.keys(MUSCLES), 'core']) {
    if (m === 'bauch' || m === 'rumpf') continue;
    const l = lim(m);
    targets[m] = p1.has(m) ? l.prio : p2.has(m) ? Math.min(l.max, l.base + 2) : l.base;
  }

  const budget = minutes + 2; // kleine Toleranz; das Zeitmodell rechnet schon mit Puffer
  // Gemischte Woche (0.50.0): eigene Dauer für die Heim-Tage (auch 30 Min.); sonst gilt `minutes` für jeden Plan.
  const minutesOf = (p) => (mixed && p.home ? homeMinutes : minutes);
  const budgetOf = (p) => minutesOf(p) + 2;

  // Schritte 1–8 für eine Folge von Vorlagen; Ergebnis: Pläne mit { key, name, kind, items }.
  const build = (split) => {
    // 1. Vorlagen übernehmen, Ort beachten (Ersatz aus derselben Muskelgruppe, sonst Platz streichen).
    // Einsteiger (0.45.1): Fällt eine Übung mit mehreren Hauptmuskeln weg (z. B. Kreuzheben: hinterer Oberschenkel
    // und Gesäß), kommt der Ersatz für den Hauptmuskel, den die Vorlagen am wenigsten direkt trainieren.
    const coverage = (m) =>
      split.reduce((n, k, i) => n + TEMPLATES[k].items.filter(([x]) => allowedIn({ home: homeAt(i) })(x) && EXERCISES[x].h.includes(m)).length, 0);
    const slotFor = (id, plan) => {
      const ex = EXERCISES[id];
      if (!beginner || ex.h.length < 2) return substituteFor(keyOf(id), plan, allowedIn(plan));
      const order = ex.h.map((m, i) => [coverage(m), i, m]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
      for (const m of order) {
        const sub = substituteFor(m, plan, allowedIn(plan));
        if (sub) return sub;
      }
      return null;
    };
    const plans = split.map((k, i) => {
      const t = TEMPLATES[k];
      const plan = { key: t.key, name: t.name, kind: t.kind, items: [] };
      if (mixed) plan.home = homeAt(i);
      for (const [id, sets] of t.items) {
        const use = allowedIn(plan)(id) && !plan.items.some((it) => equivalent(it.id, id)) ? id : slotFor(id, plan);
        // Einsteiger: 2 Sätze je Übung zum Start (templateSets)
        if (use) plan.items.push({ id: use, sets: P.templateSets ? Math.min(sets, P.templateSets[EXERCISES[use].t]) : sets });
      }
      return plan;
    });

    // 2. Dauer: 45 min → letzte Isolation ohne Priorität streichen; 75 min → auffüllen
    for (const plan of plans) {
      if (minutesOf(plan) <= 45) {
        for (let i = plan.items.length - 1; i >= 0; i--) {
          const ex = EXERCISES[plan.items[i].id];
          if (ex.t === 'I' && !ex.h.some((m) => p1.has(volumeKey(m)))) {
            plan.items.splice(i, 1);
            break;
          }
        }
      } else if (minutesOf(plan) === 75 && !beginner) {
        // Einsteiger nicht: kein Auffüllen, nur um die Minuten zu nutzen (0.45.1)
        for (const id of FILL) {
          if (plan.items.length >= Math.min(9, P.maxItems)) break;
          if (!allowedIn(plan)(id) || !dayFits(plan.kind, keyOf(id)) || plan.items.some((it) => equivalent(it.id, id))) continue;
          plan.items.push({ id, sets: 2 });
        }
      }
    }

    const type = (it) => EXERCISES[it.id].t;
    const isPrio = (it) => EXERCISES[it.id].h.some((m) => p1.has(volumeKey(m)));
    const last = (plan, pred) => [...plan.items].reverse().find(pred);
    const byMinutes = () => [...plans].sort((a, b) => mins(a.items) - mins(b.items));

    // 3. Priorität: Isolation (und Core) der Prioritätsmuskeln mehr Sätze
    for (const m of p1) {
      const keys = m === 'core' ? ['bauch', 'rumpf'] : [m];
      for (const plan of plans) {
        for (const it of plan.items) {
          const ex = EXERCISES[it.id];
          if (ex.t !== 'C' && ex.h.some((h) => keys.includes(h))) it.sets = Math.min(P.maxSets, Math.max(it.sets, ex.t === 'K' ? 3 : 4));
        }
      }
    }

    // 4. Zeit einhalten: Schritte in fester Reihenfolge; remove: Übung streichen, sonst einen Satz weniger.
    // Eine Übung mit 1 Satz wird gestrichen statt auf 0 Sätze gekürzt.
    const keepsMinimum = (it) => {
      const m = volumeKey(keyOf(it.id));
      return weeklyVolume(plans)[m] - it.sets >= lim(m).min;
    };
    const coreItems = (plan, pred = () => true) => plan.items.filter((it) => type(it) === 'K' && pred(it));
    const sameMuscleTwice = (plan, it) => plan.items.filter((x) => EXERCISES[x.id].h[0] === EXERCISES[it.id].h[0]).length > 1;
    const TIME_STEPS = [
      { find: (plan) => plan.items.find((it) => type(it) === 'I' && !isPrio(it) && it.sets > 2), remove: false },
      { find: (plan) => last(plan, (it) => LOW.includes(it.id) && !isPrio(it)), remove: true },
      { find: (plan) => last(plan, (it) => type(it) === 'K' && !isPrio(it) && it.sets > 2), remove: false },
      { find: (plan) => (coreItems(plan, (it) => !isPrio(it)).length > 1 ? coreItems(plan, (it) => !isPrio(it)).pop() : null), remove: true },
      { find: (plan) => plan.items.find((it) => type(it) === 'C' && !isPrio(it) && it.sets > 2), remove: false },
      { find: (plan) => plan.items.find((it) => it.extra), remove: true },
      { find: (plan) => plan.items.find((it) => type(it) !== 'C' && isPrio(it) && it.sets > 3), remove: false },
      { find: (plan) => last(plan, (it) => type(it) === 'I' && !isPrio(it) && keepsMinimum(it)), remove: true },
      { find: (plan) => last(plan, (it) => type(it) === 'I' && !isPrio(it)), remove: true },
      { find: (plan) => plan.items.find((it) => type(it) === 'C' && isPrio(it) && it.sets > 2), remove: false },
      { find: (plan) => plan.items.find((it) => type(it) !== 'C' && isPrio(it) && it.sets > 2), remove: false },
      { find: (plan) => (coreItems(plan).length > 1 ? coreItems(plan).pop() : null), remove: true },
      { find: (plan) => last(plan, (it) => type(it) === 'I' && sameMuscleTwice(plan, it)), remove: true },
      // Rückfall, damit jede Einheit sicher in die Zeit passt
      { find: (plan) => [...plan.items].sort((a, b) => Number(isPrio(a)) - Number(isPrio(b)) || b.sets - a.sets).find((it) => it.sets > 1), remove: false },
      { find: (plan) => (plan.items.length > 1 ? plan.items[plan.items.length - 1] : null), remove: true },
    ];
    const localDec = (it) => { it.sets -= 1; };
    const fitTime = (plan, dec = localDec) => {
      for (let guard = 0; mins(plan.items) > budgetOf(plan) && guard < 100; guard++) {
        const step = TIME_STEPS.map((s) => ({ s, it: s.find(plan) })).find((x) => x.it);
        if (!step) break;
        if (step.s.remove || step.it.sets <= 1) plan.items.splice(plan.items.indexOf(step.it), 1);
        else dec(step.it);
      }
    };
    plans.forEach((p) => fitTime(p));

    // Zusätzliche Übung für jeden Prioritätsmuskel an ceil(Tage/2) passenden Tagen – nur wenn die Zeit reicht
    for (const m of p1) {
      let added = 0;
      // Einsteiger: eine Zusatz-Übung je Ziel-Muskel (höchstens 7 Übungen je Einheit; sonst bliebe für spätere Ziel-Muskeln kein Platz)
      const need = beginner ? 1 : Math.ceil(days / 2);
      for (const plan of byMinutes()) {
        if (added >= need) break;
        if (!dayFits(plan.kind, m)) continue;
        const id = pickFor(m, plan, allowedIn(plan));
        if (!id) continue;
        // Einsteiger mit 7 Übungen: die letzte kleine Übung ohne Ziel macht Platz (sonst keine Zusatz-Übung)
        let swapped = null;
        if (plan.items.length >= P.maxItems) {
          // erst ohne Ziel, sonst eine Ziel-Übung, deren Muskel auch an einem anderen Tag eine eigene Übung hat
          const small = (it) => type(it) !== 'C' && !it.extra && !BIG.includes(keyOf(it.id));
          const elsewhere = (it) => plans.some((q) => q !== plan && q.items.some((x) => EXERCISES[x.id].h.some((h) => EXERCISES[it.id].h.includes(h))));
          swapped = last(plan, (it) => small(it) && !isPrio(it)) ?? last(plan, (it) => small(it) && volumeKey(keyOf(it.id)) !== m && elsewhere(it)) ?? null;
          if (!swapped) continue;
          plan.items.splice(plan.items.indexOf(swapped), 1);
        }
        const sets = Math.min(3, P.maxSets);
        // Mit der neuen Übung gerechnet (samt Aufwärmsätzen, wenn sie einen neuen Körperbereich bringt)
        const fits = () => mins([...plan.items, { id, sets }]) <= budgetOf(plan);
        // Platz schaffen: Sätze/Übungen ohne Priorität kürzen (nie unter die Untergrenze des Muskels)
        for (let guard = 0; !fits() && guard < 20; guard++) {
          const victim =
            plan.items.find((it) => type(it) === 'I' && !isPrio(it) && it.sets > 2) ||
            last(plan, (it) => LOW.includes(it.id) && !isPrio(it)) ||
            last(plan, (it) => type(it) === 'K' && !isPrio(it) && it.sets > 2) ||
            plan.items.find((it) => type(it) === 'C' && !isPrio(it) && it.sets > 2) ||
            last(plan, (it) => type(it) !== 'C' && !isPrio(it) && !it.extra && keepsMinimum(it));
          if (!victim) break;
          if (victim.sets <= 2 || LOW.includes(victim.id)) plan.items.splice(plan.items.indexOf(victim), 1);
          else victim.sets -= 1;
        }
        if (!fits()) {
          if (swapped) plan.items.push(swapped);
          continue;
        }
        const firstC = plan.items.findIndex((it) => type(it) === 'C');
        plan.items.splice(firstC >= 0 ? firstC + 1 : 0, 0, { id, sets, extra: true });
        added++;
      }
    }

    // 5. Volumen: Untergrenzen auffüllen, Ziehen ≥ Drücken, freie Zeit für das größte Defizit (je Einheit)
    const capOf = (k) => (p1.has(k) ? P.cap.prio : P.cap.normal);
    const setLimit = Math.min(4, P.maxSets);
    // Ein Satz mehr nur, wenn er noch in die Zeit passt (Minuten je Satz nach dem Zeitmodell).
    const addSetLocal = (m, respectTarget) => {
      for (const plan of byMinutes()) {
        if (!dayFits(plan.kind, m)) continue;
        if (directSets(plan.items, m) >= capOf(m)) continue;
        // Die erste Übung, deren nächster Satz noch in die Zeit passt (nicht nur die erste passende)
        const it = plan.items.find((x) => directKey(x.id, m) && x.sets < setLimit && mins(plan.items) + perSet(x.id) <= budgetOf(plan));
        if (it) {
          it.sets += 1;
          return true;
        }
        if (respectTarget || plan.items.length >= P.maxItems) continue;
        // Neue Übung mit 2 Sätzen: mit beiden Sätzen und möglichen Aufwärmsätzen rechnen
        const id = pickFor(m, plan, allowedIn(plan));
        if (id && mins([...plan.items, { id, sets: 2 }]) <= budgetOf(plan)) {
          plan.items.push({ id, sets: 2 });
          return true;
        }
      }
      return false;
    };
    for (let round = 0; round < 3; round++) {
      for (const m of Object.keys(targets)) {
        const min = lim(m).min;
        for (let guard = 0; weeklyVolume(plans)[m] < min && guard < 6 && addSetLocal(m, false); guard++);
      }
    }
    if (enforcePushPull) {
      for (let guard = 0; guard < 6; guard++) {
        const pp = pushPull(weeklyVolume(plans));
        if (pp.pull >= pp.push || !addSetLocal('ruecken_o', true)) break;
      }
    }
    for (let guard = 0; guard < 30; guard++) {
      const v = weeklyVolume(plans);
      const deficits = Object.keys(targets)
        .map((m) => [m, targets[m] - v[m]])
        .filter(([m, d]) => d >= 1 && v[m] < lim(m).max)
        .sort((a, b) => b[1] - a[1] || (p1.has(b[0]) ? 1 : 0) - (p1.has(a[0]) ? 1 : 0));
      if (!deficits.length || !deficits.some(([m]) => addSetLocal(m, true))) break;
    }

    // 6. Eine Satzzahl je Übung; ab hier ändern sich Sätze nur noch überall gleich (setAll).
    const setsOf = (id) => {
      for (const p of plans) for (const it of p.items) if (it.id === id) return it.sets;
      return 0;
    };
    const setAll = (id, n) => plans.forEach((p) => p.items.forEach((it) => { if (it.id === id) it.sets = n; }));
    const globalDec = (it) => setAll(it.id, it.sets - 1);
    const removeFrom = (plan, id) => { plan.items = plan.items.filter((it) => it.id !== id); };
    const occurrences = (id) => plans.filter((p) => p.items.some((it) => it.id === id));
    // Einen Satz weniger überall; steht die Übung schon bei 1 Satz, fällt sie in diesem Plan weg.
    const reduce = (id, plan) => {
      const s = setsOf(id);
      if (s > 1) setAll(id, s - 1);
      else removeFrom(plan, id);
    };
    unifySets(plans, (p) => fitTime(p, globalDec), P.maxSets);

    // 7. Regeln prüfen und reparieren: Obergrenzen je Woche, Sätze je Einheit, Zeit, Ziehen ≥ Drücken.
    const contribution = (id, k) => {
      const ex = EXERCISES[id];
      return ex.h.filter((m) => volumeKey(m) === k).length + 0.5 * ex.n.filter((m) => volumeKey(m) === k).length;
    };
    const totalContribution = (id) => EXERCISES[id].h.length + 0.5 * EXERCISES[id].n.length || 1;
    const share = (id, keys) => keys.reduce((s, k) => s + contribution(id, k), 0) / totalContribution(id);
    const usedIds = () => [...new Set(plans.flatMap((p) => p.items.map((it) => it.id)))];
    const longestWith = (id) => occurrences(id).sort((a, b) => mins(b.items) - mins(a.items))[0];
    const isPrioId = (id) => isPrio({ id });
    // Die Übung, die vor allem diese Muskeln trifft, verliert zuerst Sätze.
    const reduceFor = (keys, nonPrioFirst) => {
      const ids = usedIds().filter((id) => share(id, keys) > 0);
      ids.sort((a, b) =>
        (nonPrioFirst ? Number(isPrioId(a)) - Number(isPrioId(b)) : 0) ||
        share(b, keys) - share(a, keys) ||
        setsOf(b) - setsOf(a));
      if (!ids.length) return false;
      reduce(ids[0], longestWith(ids[0]));
      return true;
    };
    const overMax = () => {
      const v = weeklyVolume(plans);
      return Object.keys(v).find((k) => v[k] > lim(k).max);
    };
    const overCap = (plan) => {
      const keys = [...new Set(plan.items.flatMap((it) => EXERCISES[it.id].h.map(volumeKey)))];
      return keys.find((k) => directSets(plan.items, k) > capOf(k));
    };
    const pushOverPull = () => {
      const pp = pushPull(weeklyVolume(plans));
      return enforcePushPull && pp.pull < pp.push;
    };
    const rulesHold = (skipPushPull = false) => {
      for (const p of plans) {
        if (mins(p.items) > budgetOf(p) || overCap(p) || p.items.length > P.maxItems) return false;
        if (p.items.some((it) => it.sets < 1 || it.sets > P.maxSets)) return false;
      }
      return !overMax() && (skipPushPull || !pushOverPull());
    };
    // Änderung ausprobieren; verletzt sie eine Regel, wird sie zurückgenommen.
    const attempt = (change, skipPushPull = false) => {
      const saved = plans.map((p) => p.items.map((it) => ({ ...it })));
      change();
      if (rulesHold(skipPushPull)) return true;
      plans.forEach((p, i) => { p.items = saved[i]; });
      return false;
    };
    // Mehr Sätze für Muskel m: vorhandene Übung (überall gleich) oder neue Übung in einem passenden Plan.
    // spread (nur Einsteiger, 0.45.1): eine Übung, die schon anderswo mit 3 Sätzen steht, überall auf 2 Sätze und
    // zusätzlich in diesen Plan – verteilt dieselbe Menge auf mehr Tage.
    const addFor = (m, { onlyPlan = null, newOnly = false, skipPushPull = false, maxSets = setLimit, spread = false } = {}) => {
      const order = (onlyPlan ? [onlyPlan] : byMinutes()).filter((p) => dayFits(p.kind, m));
      const raises = (limit) =>
        order.flatMap((p) => p.items.filter((it) => directKey(it.id, m) && it.sets < limit).map((it) => it.id)).map((id) => () => setAll(id, setsOf(id) + 1));
      const spreads = spread
        ? order.flatMap((p) => candidatesFor(m, p, allowedIn(p)).filter((id) => setsOf(id) > 2).map((id) => () => { setAll(id, 2); p.items.push({ id, sets: 2 }); }))
        : [];
      const tries = [
        ...(newOnly ? [] : raises(Math.min(3, maxSets))),
        ...order.flatMap((p) => candidatesFor(m, p, allowedIn(p)).map((id) => () => p.items.push({ id, sets: setsOf(id) || 2 }))),
        ...(newOnly ? [] : raises(maxSets)),
        ...spreads,
      ];
      return tries.some((t) => attempt(t, skipPushPull));
    };

    const repair = () => {
      for (let guard = 0; guard < 200; guard++) {
        const k = overMax();
        if (!k || !reduceFor([k], false)) break;
      }
      for (const plan of plans) {
        for (let guard = 0; guard < 50; guard++) {
          const k = overCap(plan);
          if (!k) break;
          const it = plan.items
            .filter((x) => directKey(x.id, k))
            .sort((a, b) => occurrences(a.id).length - occurrences(b.id).length || b.sets - a.sets)[0];
          reduce(it.id, plan);
        }
      }
      plans.forEach((p) => fitTime(p, globalDec));
      if (enforcePushPull) {
        for (let guard = 0; guard < 40 && pushOverPull(); guard++) {
          const v = weeklyVolume(plans);
          const pull = ['ruecken_o', 'lat'].sort((a, b) => targets[b] - v[b] - (targets[a] - v[a]));
          if (!pull.some((m) => addFor(m, { skipPushPull: true }))) break;
        }
        for (let guard = 0; guard < 80 && pushOverPull(); guard++) if (!reduceFor(['brust', 'schulter_v'], true)) break;
      }
    };
    repair();

    // 8. Auffüllen, nur mit Änderungen, die alle Regeln einhalten:
    // Untergrenzen, mindestens 4 Übungen je Einheit, Zielvolumen; zu Hause zusätzlich freie Zeit nutzen.
    const fillKeys = Object.keys(targets);
    for (const m of fillKeys) {
      for (let guard = 0; guard < 10 && weeklyVolume(plans)[m] < lim(m).min; guard++) if (!addFor(m)) break;
    }
    for (const plan of plans) {
      for (let guard = 0; guard < 12 && plan.items.length < MIN_ITEMS; guard++) {
        const v = weeklyVolume(plans);
        const order = fillKeys.filter((m) => dayFits(plan.kind, m)).sort((a, b) => targets[b] - v[b] - (targets[a] - v[a]));
        if (order.some((m) => addFor(m, { onlyPlan: plan, newOnly: true }))) continue;
        // Fehlt nur Zeit (eine Isolation mit 2 Sätzen = 1 + 2 × 2 = 5 Minuten), verliert die längste Übung ohne Priorität einen Satz.
        if (mins(plan.items) + 1 + 2 * minPerSet('S21') <= budgetOf(plan)) break;
        const room = [...plan.items].sort((a, b) => Number(isPrio(a)) - Number(isPrio(b)) || b.sets - a.sets).find((it) => it.sets > 2);
        if (!room) break;
        setAll(room.id, room.sets - 1);
      }
    }
    const fillToward = (goalOf, plansFilter, maxSets = setLimit) => {
      for (let guard = 0; guard < 60; guard++) {
        const v = weeklyVolume(plans);
        const open = fillKeys
          .map((m) => [m, goalOf(m) - v[m]])
          .filter(([, d]) => d >= 1)
          .sort((a, b) => b[1] - a[1] || Number(p1.has(b[0])) - Number(p1.has(a[0])));
        const targetsPlans = plansFilter ? plans.filter(plansFilter) : [null];
        if (!targetsPlans.length) break;
        const ok = open.some(([m]) => targetsPlans.some((p) => addFor(m, p ? { onlyPlan: p, maxSets } : { maxSets })));
        if (!ok) break;
      }
    };
    fillToward((m) => targets[m]);
    // Einsteiger füllen nur bis zur Basis-Menge auf – nicht bis zur Prioritäts- oder Obergrenze, nur um Minuten zu nutzen.
    if ((home || mixed) && !beginner) {
      // Zu Hause gibt es weniger Übungen: freie Zeit für mehr Sätze nutzen – erst bis zur Prioritätsmenge,
      // Einheiten unter 60 % der Zeit danach bis zur Obergrenze (Sätze je Übung bis 5). Gemischt nur die Heim-Tage.
      const atHome = (p) => !mixed || p.home;
      fillToward((m) => Math.max(targets[m], lim(m).prio), (p) => atHome(p) && mins(p.items) < 0.75 * minutesOf(p));
      fillToward((m) => lim(m).max, (p) => atHome(p) && mins(p.items) < 0.6 * minutesOf(p), P.maxSets);
    }

    // 9. Einsteiger (0.45.1): jede Untergrenze erreichen, wo es eine Übung gibt (notfalls Platz schaffen), dann
    // die Gesamtmenge auf höchstens beginnerCap kürzen – nie unter eine Untergrenze und nie unter 4 Übungen.
    if (beginner) {
      const snapshot = () => plans.map((p) => p.items.map((it) => ({ ...it })));
      const restore = (saved) => plans.forEach((p, i) => { p.items = saved[i]; });
      // Untergrenzen beim Kürzen (oder der Muskel wird nicht weniger): große Muskeln immer ihre Untergrenze; Ziel-Muskeln
      // `prio` und alle anderen `small` Sätze. Beim Platzschaffen für einen großen Muskel geben zuerst die kleinen nach.
      let small = 2;
      let prio = Infinity;
      const floorOf = (k) => (BIG.includes(k) ? lim(k).min : p1.has(k) ? Math.min(lim(k).base, prio) : Math.min(lim(k).min, small));
      // Ein Ziel-Muskel behält immer mindestens eine eigene Übung.
      const prioDirect = () => [...p1].filter((k) => plans.some((p) => p.items.some((it) => directKey(it.id, k))));
      const minsKept = (before) => {
        const after = weeklyVolume(plans);
        return fillKeys.every((k) => after[k] >= before[k] || after[k] >= floorOf(k));
      };
      // Einen Satz weniger (überall gleich, nicht unter 2) bzw. die Übung in diesem Plan streichen (drop).
      const shrink = (plan, it, drop) => {
        const s = setsOf(it.id);
        if (!drop && s > 2) setAll(it.id, s - 1);
        else if ((drop || s <= 2) && plan.items.length > MIN_ITEMS) removeFrom(plan, it.id);
        else return false;
        return true;
      };
      const tryShrink = (plan, it, drop = false) => {
        const saved = snapshot();
        const before = weeklyVolume(plans);
        const direct = prioDirect().length;
        if (shrink(plan, it, drop) && rulesHold() && minsKept(before) && prioDirect().length === direct) return true;
        restore(saved);
        return false;
      };
      const victimOrder = (a, b) =>
        Number(isPrio(a)) - Number(isPrio(b)) || setsOf(b.id) - setsOf(a.id) || Number(type(a) === 'C') - Number(type(b) === 'C');
      const surplus = (it) => {
        const v = weeklyVolume(plans);
        return Math.min(...EXERCISES[it.id].h.map((m) => v[volumeKey(m)] - floorOf(volumeKey(m))));
      };
      const trim = (cap) => {
        for (let guard = 0; guard < 120 && countSets(plans) > cap; guard++) {
          const all = plans.flatMap((p) => p.items.map((it) => [p, it]));
          all.sort(([, a], [, b]) => victimOrder(a, b) || surplus(b) - surplus(a));
          if (!all.some(([p, it]) => tryShrink(p, it))) break;
        }
      };
      // Mehr Sätze für m; für die Brust notfalls zusammen mit einem Zug-Satz oder einem Satz weniger Schulterdrücken
      // (Ziehen ≥ Drücken bleibt).
      const addBalanced = (m, opts = {}) => {
        if (addFor(m, { ...opts, spread: true })) return true;
        if (!enforcePushPull || m !== 'brust') return false;
        const saved = snapshot();
        const before = weeklyVolume(plans);
        if (addFor(m, { ...opts, skipPushPull: true, spread: true })) {
          for (let g = 0; g < 4 && pushOverPull(); g++) {
            if (PULL_KEYS.some((k) => addFor(k, { skipPushPull: true }))) continue;
            const press = usedIds().find((id) => directKey(id, 'schulter_v') && setsOf(id) > 2);
            if (!press) break;
            setAll(press, setsOf(press) - 1);
          }
          if (rulesHold() && minsKept(before)) return true;
        }
        restore(saved);
        return false;
      };
      trim(beginnerCap);
      const minKeys = BIG.filter((m) => pool.some((id) => directKey(id, m)));
      for (const m of minKeys) {
        for (let guard = 0; guard < 8 && weeklyVolume(plans)[m] < lim(m).min; guard++) {
          if (addBalanced(m)) continue;
          // Platz schaffen: in einem passenden Plan bis zu drei andere Übungen kürzen oder streichen, nach jedem
          // Schritt neu versuchen; klappt es nicht, bleibt der Plan, wie er war.
          [small, prio] = [0, lim(m).min];
          const room = byMinutes()
            .filter((p) => dayFits(p.kind, m))
            .some((p) => {
              const saved = snapshot();
              for (let step = 0; step < 3; step++) {
                const victims = [...p.items].filter((it) => !directKey(it.id, m)).sort(victimOrder);
                // Hat der Plan schon 7 Übungen, hilft nur Streichen; sonst zuerst einen Satz weniger.
                const modes = p.items.length >= P.maxItems ? [true] : [false, true];
                if (!victims.some((it) => modes.some((drop) => tryShrink(p, it, drop)))) break;
                if (addBalanced(m, { onlyPlan: p })) return true;
              }
              restore(saved);
              return false;
            });
          [small, prio] = [2, Infinity];
          if (!room) break;
        }
      }
      trim(beginnerCap);
      // Immer weniger als mit „etwas Erfahrung“: notfalls dürfen kleine Muskeln mehr verlieren (große nie).
      if (countSets(plans) >= reference) {
        small = 0;
        trim(reference - 1);
      }
      // Mindestens 4 Übungen je Einheit: eine Übung dazu, für deren Muskeln eine andere Übung einen Satz abgibt
      // (sonst wäre die Wochen-Obergrenze der Einsteiger überschritten).
      for (const plan of plans) {
        for (let guard = 0; guard < 4 && plan.items.length < MIN_ITEMS; guard++) {
          const added = fillKeys.some((m) => dayFits(plan.kind, m) && candidatesFor(m, plan, allowedIn(plan)).some((id) => {
            const saved = snapshot();
            for (const other of usedIds()) {
              if (setsOf(other) > 2 && EXERCISES[other].h.some((h) => EXERCISES[id].h.includes(h))) setAll(other, setsOf(other) - 1);
            }
            plan.items.push({ id, sets: setsOf(id) || 2 });
            if (rulesHold()) return true;
            restore(saved);
            return false;
          }));
          if (!added) break;
        }
      }
    }

    plans.forEach((p) => sortPlan(p, p1));
    return plans;
  };

  // Zu Hause mit wenigen Oberkörper-Übungen trainiert jeder Tag den ganzen Körper (sonst fast leere
  // Oberkörper-, Drück- oder Zieh-Tage). Bleibt mit Ober-/Unterkörper eine Einheit unter 4 Übungen oder
  // unter 60 % der Zeit, rechnet die App auch Ganzkörper und nimmt den Plan mit weniger Mängeln.
  const flaws = (list) =>
    list.reduce((n, p) => n + (p.items.length < MIN_ITEMS ? 10 : 0) + (mins(p.items) < 0.6 * minutes ? 1 : 0), 0);
  const buildAll = () => {
    // Gemischte Woche: immer Ganzkörper, jeder Tag für sich ausgewogen (Vorlage i für Tag i).
    if (mixed) return { list: build(SPLITS_FULL[days]), full: true };
    let full = fewUpper;
    let list = build(full ? SPLITS_FULL[days] : SPLITS[days]);
    if (home && !full && days >= 4 && flaws(list) > 0) {
      const alt = build(SPLITS_FULL[days]);
      if (flaws(alt) < flaws(list)) {
        full = true;
        list = alt;
      }
    }
    return { list, full };
  };
  let { list: plans, full: fullBody } = buildAll();
  // Einsteiger: Bleibt ohne die anspruchsvollen Übungen eine Einheit unter 4 Übungen (z. B. Kettlebell-Swing ohne
  // Ersatz), bleibt die erste Übung erlaubt, mit der das nicht passiert (0.45.1).
  const tooFew = (list) => list.some((p) => p.items.length < MIN_ITEMS);
  if (beginner && tooFew(plans)) {
    for (const id of [...removed]) {
      setAllowed([id]);
      const alt = buildAll();
      if (!tooFew(alt.list)) {
        ({ list: plans, full: fullBody } = alt);
        break;
      }
      setAllowed();
    }
  }
  const setsOf = (id) => {
    for (const p of plans) for (const it of p.items) if (it.id === id) return it.sets;
    return 0;
  };
  const usedIds = () => [...new Set(plans.flatMap((p) => p.items.map((it) => it.id)))];

  // Hinweis, wenn Muskeln unter der empfohlenen Untergrenze bleiben: ohne passende Übung bzw. zu wenig Zeit
  const finalV = weeklyVolume(plans);
  const shortOf = Object.keys(targets).filter((m) => lim(m).min > 0 && finalV[m] < lim(m).min);
  const hasExercise = (m) => Object.keys(EXERCISES).some((id) => allowed(id) && directKey(id, m));
  const nameOf = (m) => (m === 'core' ? 'Rumpf' : MUSCLES[m]);
  const noTime = shortOf.filter((m) => hasExercise(m));
  const noExercise = home ? [] : shortOf.filter((m) => !hasExercise(m));
  if (noExercise.length) notes.push(`Für ${joinNames(noExercise.map(nameOf))} gibt es keine passende Übung im Katalog.`);
  if (noTime.length) {
    // Ehrlich (Recherche P2-3): Für Kraft und Gesundheit wirken schon wenige Sätze (Iversen 2021, Nuzzo 2024).
    // 0.45.1: Muskeln unter 4 Sätzen werden mit ihrer Zahl genannt, statt zu beruhigen.
    const low = noTime.filter((m) => finalV[m] < 4);
    const amount = (m) => `${nameOf(m)} (${germanNumber(finalV[m])} ${finalV[m] === 1 ? 'Satz' : 'Sätze'})`;
    notes.push(
      (beginner
        ? `Für ${joinNames(noTime.map(nameOf))} bleibt der Plan zum Start unter der empfohlenen Wochenmenge zum Muskelaufbau. `
        : `Für ${joinNames(noTime.map(nameOf))} reicht die Zeit nicht ganz für die empfohlene Wochenmenge zum Muskelaufbau. `) +
      (low.length
        ? `Schon 4 Sätze pro Muskel und Woche bringen etwas für Kraft und Gesundheit; darunter bleiben hier ${joinNames(low.map(amount))}. `
        : 'Für Kraft und Gesundheit wirkt der Plan trotzdem – schon 4 Sätze pro Muskel und Woche bringen etwas. ') +
      (beginner ? 'Mit mehr Erfahrung wächst die Menge.' : 'Mehr Minuten pro Training oder ein Tag mehr helfen beim Muskelaufbau.')
    );
  }
  // Zu Hause: Muskeln ohne Übung mit dieser Ausstattung (unter der Untergrenze oder Ziel-Muskel) – Hinweis in explainPlan.
  const lacking = [...shortOf, ...[...p1].filter((m) => !shortOf.includes(m))].filter((m) => !hasExercise(m));
  // Gemischt: Muskeln (mit Untergrenze oder Ziel) ohne Übung im Heim-Pool – an den Heim-Tagen fehlen sie.
  const hasHomeExercise = (m) => Object.keys(EXERCISES).some((id) => allowedH(id) && directKey(id, m));
  const lackingHome = mixed ? Object.keys(targets).filter((m) => (lim(m).min > 0 || p1.has(m)) && !hasHomeExercise(m)) : [];
  const { missing, noHome } = home
    ? missingEquipment(lacking, equipment, catalog, nameOfEx, noMat)
    : mixed
    ? missingEquipment(lackingHome, equipment, catalog, nameOfEx, noMat)
    : { missing: [], noHome: [] };
  const overTime = plans.find((p) => mins(p.items) > budgetOf(p));
  if (overTime) {
    notes.push(`Eine Einheit dauert etwas länger als ${minutesOf(overTime)} Minuten. Lassen Sie bei Zeitmangel die letzte Übung weg.`);
  }
  if (days <= 2 && validGoals.length >= 2) {
    notes.push(`Bei 2 Tagen pro Woche zählt nur Ihr erstes Ziel („${validGoals[0].label}“). Für zwei Ziele wählen Sie 3 oder mehr Tage.`);
  }

  // 9. Ziele je Übung (gelten global, AD-3): eine Satzzahl je Übung; Ziel-Reserve nur für die Anzeige (P2-4).
  const goalOf = (id, sets) => ({ sets: Math.min(P.maxSets, Math.max(1, sets)), target: targetOf(id), mode: EXERCISES[id].mode });
  const goals = Object.fromEntries(usedIds().map((id) => [id, goalOf(id, setsOf(id))]));
  const suffix = location === 'studio' ? '' : ' (zu Hause)';
  // Gemischt: Ort an jedem Plannamen und als place je Plan.
  const out = plans.map((p) => ({
    key: p.key,
    name: p.name + (mixed ? (p.home ? ' (zu Hause)' : ' (Studio)') : suffix),
    ...(mixed ? { place: p.home ? 'home' : 'studio' } : {}),
    items: p.items.map((it) => ({ id: it.id, ...goals[it.id], sets: it.sets, rir: profile.rir[EXERCISES[it.id].t] })),
    minutes: Math.round(mins(p.items)),
  }));
  if (home && fullBody && days >= 4) {
    notes.push(
      fewUpper
        ? `${equipment.length ? 'Mit Ihrer Ausstattung' : 'Ohne Geräte'} gibt es für den Oberkörper nur wenige Übungen. Deshalb trainieren Sie an jedem Tag den ganzen Körper.`
        : 'Mit getrennten Tagen für Ober- und Unterkörper wären einzelne Einheiten zu kurz. Deshalb trainieren Sie an jedem Tag den ganzen Körper.'
    );
  }
  if (mixed && days >= 4) {
    notes.push(
      'Weil Sie im Studio und zu Hause trainieren, trainieren Sie an jedem Tag den ganzen Körper. So ist jeder Tag für sich ausgewogen.' +
      (fewUpper ? ` ${equipment.length ? 'Mit Ihrer Ausstattung' : 'Ohne Geräte'} gibt es zu Hause für den Oberkörper nur wenige Übungen.` : '')
    );
  }
  if (Number(input && input.days) > 5) notes.push('Mehr als 5 Trainingstage bringen kaum zusätzlichen Nutzen; der Plan nutzt 5 Tage.');
  // Profil: Einsteiger an 4–5 Tagen (NSCA-Praxis); Jugendliche; leichtere Varianten für Einsteiger und ab 75.
  if (beginner && days >= 4) notes.push('Für den Anfang reichen 2–3 Trainingstage pro Woche. Mehr Tage gehen auch, wenn sie Ihnen guttun.');
  if (profile.age === 'u18') notes.push(YOUTH_NOTE);
  if (beginner || profile.age === '75+') {
    const ids = new Set(usedIds());
    const easier = EASIER_VARIANTS.filter(([id]) => ids.has(id)).map(([, text]) => text);
    if (easier.length) notes.push(`Leichter geht es so: ${easier.join('; ')}.`);
  }
  const total = countSets(out);
  return {
    plans: out,
    goals,
    weekly: finalV,
    targets,
    p1: [...p1],
    chosen: chosen.map((g) => g.key),
    days,
    minutes,
    location,
    ...(mixed ? { homeDays, homeMinutes } : {}),
    equipment: home || mixed ? equipment : [],
    ...(noMat ? { noMat: true } : {}),
    missing,
    noHome,
    splitName: fullBody ? 'Ganzkörper' : SPLIT_NAMES[days],
    notes,
    level,
    profile: { level: profile.level, age: profile.age, check: profile.check, reason: profile.reason, rir: profile.rir },
    // Gesundheits-Check mit „Ja“: eigener Hinweis ganz oben im Vorschlag (nicht in notes).
    caution: profile.cautious ? CAUTION_TEXT : null,
    // Sätze pro Woche dieses Plans und – mit Profil-Stufe – desselben Plans mit „etwas Erfahrung“ (für ehrliche Texte).
    total,
    reference,
  };
}

// Sätze pro Woche über alle Einheiten.
function countSets(plans) {
  return plans.reduce((s, p) => s + p.items.reduce((a, it) => a + it.sets, 0), 0);
}
// Einsteiger: höchstens dieser Anteil der Sätze von „etwas Erfahrung“ (eigene Ableitung aus PR-P1-1, ≈ −25 %).
const BEGINNER_SHARE = 0.8;
// „2,5“, „3“
const germanNumber = (v) => String(Math.round(v * 2) / 2).replace('.', ',');

export const CAUTION_TEXT = 'Bitte klären Sie Ihr Training vor dem Start ärztlich ab. Bis dahin plant die App vorsichtig: wie für Einsteiger, mit 3 Wiederholungen Reserve.';
export const YOUTH_NOTE = 'Für Jugendliche unter 18: bitte mit Trainerin oder Trainer, Technik vor Gewicht, keine Maximalversuche.';
// Leichtere Varianten (Einsteiger, ab 75), wenn die Übung im Plan steht.
const EASIER_VARIANTS = Object.freeze([
  ['liegestuetz', 'Liegestütz an der Wand, auf einer Bank oder auf den Knien'],
  ['ausfallschritt', 'Ausfallschritt mit Halt an einer Stuhllehne'],
  ['kniebeuge', 'Kniebeuge auf einen Stuhl zu, bis Sie ihn kurz berühren'],
]);

// Zu Hause: Für Muskeln ohne eigene Übung (muscles) das kleinste zusätzliche Gerät, mit dem es eine gäbe
// (bei Gleichstand die bevorzugte Übung aus CANDIDATES). Gleiche Geräte werden zusammengefasst.
// Ergebnis: missing = [{ extra: [Gerät…], muscles: [m…], examples: [Name…] }], noHome = Muskeln ohne Übung zu Hause.
function missingEquipment(muscles, equipment, catalog, nameOfEx, noMat = false) {
  const inCatalog = inCatalogFor(catalog);
  const have = effectiveEquipment(equipment, noMat);
  const missing = [];
  const noHome = [];
  for (const m of muscles) {
    const keys = m === 'core' ? ['bauch', 'rumpf'] : [m];
    const order = keys.flatMap((k) => CANDIDATES[k] || []);
    const options = Object.keys(EXERCISES)
      .filter((id) => inCatalog(id) && !EXERCISES[id].needs.includes('studio') && EXERCISES[id].h.some((h) => volumeKey(h) === m))
      .map((id) => ({ id, extra: EXERCISES[id].needs.filter((k) => !have.has(k)) }))
      // Ohne Matte (0.49.0): Fehlt nur die Matte, ist das der einfachste Vorschlag (mit Matte kommt sie nie vor).
      .sort((a, b) => a.extra.length - b.extra.length || onlyMat(b) - onlyMat(a) || rankIn(order, a.id) - rankIn(order, b.id));
    if (!options.length) {
      noHome.push(m);
      continue;
    }
    const best = options[0];
    const key = best.extra.join('+');
    let group = missing.find((g) => g.extra.join('+') === key);
    if (!group) missing.push((group = { extra: best.extra, muscles: [], examples: [] }));
    group.muscles.push(m);
    const name = nameOfEx.get(best.id) ?? best.id;
    if (!group.examples.includes(name) && group.examples.length < 2) group.examples.push(name);
  }
  return { missing, noHome };
}
const onlyMat = (o) => (o.extra.length === 1 && o.extra[0] === 'matte' ? 1 : 0);
const rankIn = (order, id) => (order.includes(id) ? order.indexOf(id) : order.length);

// „a, b und c“
const joinNames = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} und ${list[list.length - 1]}` : list.join(''));

// Kurztext „Warum dieser Plan“ (Sie-Form, einfache Sprache). Sagt nur, was der Plan wirklich einhält.
export function explainPlan(result) {
  const days = result.days;
  const nameOf = (m) => (m === 'core' ? 'Bauch und Rumpf' : MUSCLES[m]);
  // Spanne statt Mittelwert (0.45.1): „etwa 6“ bzw. „etwa 3 bis 9“ – ein Mittelwert würde wenige Sätze verdecken.
  const avg = (keys) => {
    const values = keys.map((m) => Math.round(result.weekly[m]));
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    return lo === hi ? `${lo}` : `${lo} bis ${hi}`;
  };
  const level = result.level ?? DEFAULT_LEVEL;
  // Einsteiger: Einheiten bewusst kürzer als gewählt – dann steht die wirkliche Dauer da (ehrlich, 0.45.1).
  const realMinutes = result.plans.length ? Math.round(result.plans.reduce((s, p) => s + p.minutes, 0) / result.plans.length / 5) * 5 : result.minutes;
  // Gemischte Woche mit eigener Heim-Dauer (0.50.0): beide Dauern nennen.
  const twoDurations = result.location === 'mixed' && Number.isInteger(result.homeMinutes) && result.homeMinutes !== result.minutes;
  const shorter = !twoDurations && level === 'neu' && realMinutes <= result.minutes - 5;
  const lines = [
    twoDurations
      ? `Ihr Plan: ${result.splitName} an ${days} Tagen pro Woche, im Studio je etwa ${result.minutes} Minuten, zu Hause je etwa ${result.homeMinutes} Minuten.`
      : `Ihr Plan: ${result.splitName} an ${days} Tagen pro Woche, je etwa ${shorter ? realMinutes : result.minutes} Minuten.`,
  ];
  const profile = profileLines(result);
  lines.push(...profile);
  if (shorter) lines.push(`Die Einheiten sind bewusst kürzer als ${result.minutes} Minuten, damit sich Ihr Körper an das Training gewöhnt.`);
  if (result.location === 'home') lines.push(equipmentText(result.equipment, result.noMat));
  if (result.location === 'mixed') {
    const h = result.homeDays;
    lines.push(`${days - h}× im Studio, ${h}× zu Hause. An den Tagen zu Hause stehen nur Übungen, die zu Ihrer Ausstattung passen.`, equipmentText(result.equipment, result.noMat));
  }
  const daysWith = (m) => result.plans.filter((p) => p.items.some((it) => [...EXERCISES[it.id].h, ...EXERCISES[it.id].n].includes(m))).length;
  const zero = BIG.filter((m) => !(result.weekly[m] > 0));
  lines.push(
    zero.length
      ? `Die großen Muskelgruppen arbeiten möglichst an zwei Tagen pro Woche – direkt oder als mitarbeitender Muskel. Ausnahme mit dieser Ausstattung: ${joinNames(zero.map(nameOf))} (siehe unten). ${CORE_SENTENCE}`
      : BIG.every((m) => daysWith(m) >= 2)
      ? `Jede große Muskelgruppe arbeitet an mindestens zwei Tagen pro Woche – direkt oder als mitarbeitender Muskel. ${CORE_SENTENCE}`
      : `Jede große Muskelgruppe arbeitet möglichst an zwei Tagen pro Woche – direkt oder als mitarbeitender Muskel. ${CORE_SENTENCE}`
  );
  // Nur die Ziele, die wirklich zählen (result.chosen), und nur Muskeln, die wirklich mehr Sätze bekommen
  const goals = result.chosen.map((k) => GOALS.find((g) => g.key === k)).filter((g) => g && g.p1.length);
  const prio = result.p1;
  const more = prio.filter((m) => result.weekly[m] > limits(m, days, level).base);
  // Muskeln ohne einen einzigen Satz gehören nicht zu „nicht mehr als üblich“ – sie stehen unten bei „fehlt“.
  const less = prio.filter((m) => !more.includes(m) && result.weekly[m] > 0);
  const goalText = (list) => `${list.length > 1 ? 'Ihre Ziele' : 'Ihr Ziel'} „${list.map((g) => g.label).join('“ und „')}“`;
  const goalsMore = goals.filter((g) => g.p1.some((m) => more.includes(volumeKey(m))));
  const goalsLess = goals.filter((g) => !goalsMore.includes(g));
  if (more.length) {
    lines.push(`Für ${goalText(goalsMore)} bekommen diese Muskeln mehr Sätze (etwa ${avg(more)} pro Woche) und kommen früh in der Einheit dran, wenn Sie frisch sind: ${joinNames(more.map(nameOf))}.`);
  }
  // Ehrlich: unter der üblichen Menge heißt „weniger als üblich“, nicht „nicht mehr als üblich“.
  const fewer = less.filter((m) => result.weekly[m] < limits(m, days, level).base);
  const usual = less.filter((m) => !fewer.includes(m));
  if (usual.length && goals.length) {
    const reason = result.location === 'studio' ? 'reicht die Zeit' : result.location === 'mixed' ? `reichen bei ${mixText(result)} Zeit oder Übungen` : 'reichen zu Hause Zeit oder Übungen';
    lines.push(`${goalsLess.length ? `${goalText(goalsLess)}: ` : ''}Für diese Muskeln ${reason} nicht für mehr Sätze als üblich: ${joinNames(usual.map(nameOf))}.`);
  }
  if (fewer.length && goals.length) {
    const reason = result.location === 'studio' ? 'Mit der verfügbaren Zeit' : result.location === 'mixed' ? `Bei ${mixText(result)}` : 'Mit dieser Ausstattung';
    lines.push(`${reason} bekommen diese Muskeln trotz Ziel weniger Sätze als üblich (etwa ${avg(fewer)} pro Woche): ${joinNames(fewer.map(nameOf))}.`);
  }
  const others = Object.keys(result.targets).filter((m) => !result.p1.includes(m) && BIG.includes(m) && result.weekly[m] > 0);
  if (others.length) lines.push(`Die übrigen großen Muskeln trainieren Sie mit etwa ${avg(others)} Sätzen pro Woche weiter, damit Ihr Körper im Gleichgewicht bleibt.`);
  // Zu Hause: was mit der Ausstattung fehlt, und welches Gerät helfen würde
  const eq = (key) => (key === MAT_ITEM.key ? MAT_ITEM : EQUIPMENT.find((e) => e.key === key));
  // Gemischt: Was fehlt, fehlt nur an den Heim-Tagen. „im Studio“ nur, wenn die Studio-Pläne den Muskel direkt trainieren.
  const mixedWeek = result.location === 'mixed';
  const studioItems = mixedWeek ? result.plans.filter((p) => p.place === 'studio').flatMap((p) => p.items) : [];
  const inStudio = (m) => directSets(studioItems, m) > 0;
  for (const g of result.missing || []) {
    lines.push(
      `${mixedWeek ? 'An den Tagen zu Hause fehlt ohne' : 'Ohne'} ${joinNames(g.extra.map((k) => eq(k).name))} ${mixedWeek ? '' : 'fehlt '}eine Übung für diese Muskeln: ${joinNames(g.muscles.map(nameOf))}. ` +
      `Mit ${joinNames(g.extra.map((k) => eq(k).dat))} kämen z. B. „${g.examples.join('“ und „')}“ dazu.` +
      (mixedWeek && g.muscles.every(inStudio) ? ' An den Tagen im Studio trainieren Sie sie trotzdem.' : '')
    );
  }
  const studioNoHome = (result.noHome || []).filter((m) => mixedWeek && inStudio(m));
  if (studioNoHome.length) lines.push(`Für diese Muskeln gibt es zu Hause keine Übung in der App: ${joinNames(studioNoHome.map(nameOf))}. Sie trainieren sie im Studio.`);
  {
    // Ohne eigene Übung zu Hause: arbeitet der Muskel bei anderen Übungen mit, ist das die ehrliche Antwort.
    const rest = (result.noHome || []).filter((m) => !studioNoHome.includes(m));
    const along = rest.filter((m) => result.weekly[m] > 0);
    const none = rest.filter((m) => !along.includes(m));
    if (along.length) lines.push(`Für diese Muskeln gibt es zu Hause keine eigene Übung in der App: ${joinNames(along.map(nameOf))}. Sie arbeiten bei anderen Übungen mit.`);
    if (none.length) lines.push(`Für diese Muskeln gibt es zu Hause keine Übung in der App: ${joinNames(none.map(nameOf))}. Dafür braucht es das Studio.`);
  }
  // Ehrlich beim Ziel „Bauch und Rumpf“ (Vispute 2011)
  if (result.chosen.includes('core')) lines.push(BELLY_SENTENCE);
  return lines;
}

// „2× im Studio, 1× zu Hause mit Kurzhanteln“ bzw. „… zu Hause ohne Geräte“ (gemischte Woche).
function mixText(result) {
  const h = result.homeDays;
  const names = normalizeEquipment(result.equipment).map((k) => EQUIPMENT.find((e) => e.key === k).dat);
  return `${result.days - h}× im Studio, ${h}× zu Hause ${names.length ? `mit ${joinNames(names)}` : 'ohne Geräte'}`;
}

// Grundsatz nach dem ACSM-Positionspapier 2026 (Currier et al.): gilt für Studio und zu Hause.
export const CORE_SENTENCE =
  'Laut dem aktuellen Positionspapier des American College of Sports Medicine (2026) zählen vor allem: regelmäßig trainieren, ' +
  'jede große Muskelgruppe mindestens zweimal pro Woche, genug Sätze und Sätze, die fordern. Ob Maschine, Hantel oder Band, ist dabei zweitrangig.';
export const BELLY_SENTENCE =
  'Bauchübungen machen die Rumpfmuskeln stärker. Bauchfett verschwindet dadurch aber nicht gezielt – dafür zählen Ernährung, Ausdauer und das Training des ganzen Körpers.';

// „2–3 Wiederholungen“, „1 Wiederholung“
function rirText(rir) {
  const values = Object.values(rir || {});
  if (!values.length) return '';
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  return lo === hi ? `${lo} Wiederholung${lo === 1 ? '' : 'en'}` : `${lo}–${hi} Wiederholungen`;
}

// Ein Satz zur Wirkung des Profils (nur mit Profil-Angaben), ab 65 ein zweiter zu Reserve und Hinweisen.
// „weniger Sätze“ bzw. „mehr Sätze“ nur, wenn es für diesen Plan stimmt (Vergleich mit „etwas Erfahrung“, 0.45.1).
export const LEVEL_UP_TEXT = 'Nach etwa 4 Wochen dürfen es 2 Wiederholungen Reserve sein; nach etwa 3 Monaten können Sie einen neuen Plan mit „3 Monate bis 1 Jahr“ erstellen.';
export function profileLines(result) {
  const pr = result.profile;
  if (!pr || (!pr.level && !pr.age && pr.check !== 'see')) return [];
  const reserve = `${rirText(pr.rir)} Reserve`;
  const known = Number.isFinite(result.reference) && Number.isFinite(result.total);
  const fewer = known && result.total < result.reference;
  const more = known && result.total > result.reference;
  const start = fewer ? `weniger Sätze zum Start, ${reserve}` : reserve;
  const lines = [];
  if (pr.reason === 'check') lines.push(`Vorsichtig geplant wie für Einsteiger: ${fewer ? 'weniger Sätze, ' : ''}${reserve}.`);
  else if (pr.reason === 'age') {
    lines.push(`Ohne Angabe zur Erfahrung startet der Plan ab 75 wie für Einsteiger: ${start}. Nach etwa 8 Wochen können Sie bei der Erfahrung „3 Monate bis 1 Jahr“ wählen und einen neuen Plan erstellen.`);
  } else if (pr.reason === 'youth') lines.push(`Unter 18 plant die App wie für Einsteiger: ${start}.`);
  else if (result.level === 'neu') lines.push(`Für Einsteiger: ${start}.`, LEVEL_UP_TEXT);
  else if (result.level === 'erfahren') lines.push(more ? `Für Erfahrene: mehr Sätze, wo die Zeit reicht, ${reserve}.` : `Für Erfahrene: etwa die übliche Satzzahl (mehr passt hier nicht), ${reserve}.`);
  else if (pr.level) lines.push(`Mit etwas Erfahrung: übliche Satzzahl, ${reserve}.`);
  if (OLDER.includes(pr.age) && pr.reason !== 'age') {
    lines.push(`Ab 65: ${pr.reason === 'check' ? '' : 'mindestens 2 Wiederholungen Reserve. '}Tipps zu Tempo und Gleichgewicht stehen unter „Bitte beachten“.`);
  }
  return lines;
}

// „Für Ihre Ausstattung: Kurzhanteln, flache Hantelbank.“ bzw. ohne Geräte nur Körpergewicht.
export function equipmentText(equipment, noMat = false) {
  const names = normalizeEquipment(equipment).map((k) => EQUIPMENT.find((e) => e.key === k).name);
  // Ohne Matte (0.49.0): Körpergewicht nur im Stand bzw. Liegestütz, keine Übungen am Boden.
  const mat = noMat ? ' Ohne Matte fallen die Übungen am Boden weg.' : '';
  if (!names.length) return `Zu Hause ohne Geräte: Sie trainieren mit dem eigenen Körpergewicht.${mat}`;
  return `Für Ihre Ausstattung: ${names.join(', ')}. Dazu kommen Übungen mit dem eigenen Körpergewicht.${mat}`;
}

// „Bitte beachten“ (Recherche P1-1, Stand der Evidenz 2026). 0.45.1: Aufwärmen wie im Zeitmodell (4 Minuten),
// Reserve verweist auf die Werte je Übung und ist richtig herum (Halperin 2022: Man unterschätzt die eigene
// Reserve), sofort aufhören bei Brustschmerz, Atemnot oder Schwindel, ärztlicher Hinweis mit Gesundheits-Check.
export const DELOAD_NOTE = 'Wenn Sie sich über mehrere Trainings müde fühlen oder bei vielen Übungen nicht weiterkommen, machen Sie eine leichtere Woche: gleiches Gewicht, etwa halb so viele Sätze. Ohne solche Zeichen reicht das etwa alle 8–10 Wochen.';
export const SAFETY_NOTES = Object.freeze([
  'Wärmen Sie sich etwa 4 Minuten locker auf, z. B. auf dem Rad. Machen Sie dann vor der ersten Bein- und der ersten Oberkörper-Übung 1–2 leichte Aufwärmsätze.',
  'Starten Sie einen neuen Plan in den ersten zwei Wochen bewusst leicht.',
  'Die empfohlene Reserve steht bei jeder Übung: Hören Sie auf, wenn noch so viele saubere Wiederholungen gingen. Bis zum völligen Versagen müssen Sie nicht gehen. Tipp: Die meisten schaffen noch etwas mehr, als sie denken.',
  'Atmen Sie gleichmäßig weiter und pressen Sie nicht – besonders an der Beinpresse.',
  'Stechender Schmerz in Gelenken oder Rücken heißt: sofort aufhören. Muskelbrennen ist normal.',
  'Bekommen Sie beim Training Brustschmerz, Atemnot oder Schwindel, hören Sie sofort auf und holen Sie Hilfe.',
  DELOAD_NOTE,
  'Bei Bluthochdruck, Gelenkbeschwerden, einer Herz-, Stoffwechsel- oder Nierenerkrankung oder Beschwerden bei Belastung klären Sie das Training bitte vorher ärztlich ab. Dabei hilft der Gesundheits-Check im Plan-Assistenten.',
  'Für die Gesundheit empfiehlt die WHO zusätzlich 150–300 Minuten Ausdauer pro Woche mit mittlerer Anstrengung, z. B. zügiges Gehen oder Radfahren. Das bremst den Muskelaufbau nicht.',
]);

// Zusätze je Altersgruppe (Recherche 6.3; Fragala 2019, WHO 2020, Sherrington 2019).
export const AGE_NOTES = Object.freeze({
  older: Object.freeze([
    'Heben Sie bei Grundübungen das Gewicht zügig an und senken Sie es langsam (2–3 Sekunden) ab – das trainiert auch die Schnellkraft für Treppen und Gleichgewicht.',
    'Die WHO empfiehlt ab 65 an mindestens 3 Tagen pro Woche Übungen für Gleichgewicht und Kraft, z. B. Einbeinstand beim Zähneputzen oder Tai-Chi.',
  ]),
  // 0.45.1: passend zu Ziel 10 Wdh. und 3 Wdh. Reserve (10 + 3 = 13)
  '75+': Object.freeze(['Beginnen Sie mit einem Gewicht, das Sie etwa 13-mal schaffen würden. Steigern Sie erst, wenn sich die Übung sicher anfühlt.']),
});

// „Bitte beachten“ für einen Vorschlag: allgemeine Hinweise, ab 65 und ab 75 je ein Zusatz.
// Einsteiger ohne Hinweis auf eine leichtere Woche (Recherche 6.3: kein Entlastungs-Hinweis in den ersten 12 Wochen).
export function safetyNotes(result) {
  const age = result && result.profile ? result.profile.age : null;
  const extra = [...(OLDER.includes(age) ? AGE_NOTES.older : []), ...(age === '75+' ? AGE_NOTES['75+'] : [])];
  const base = result && result.level === 'neu' ? SAFETY_NOTES.filter((n) => n !== DELOAD_NOTE) : SAFETY_NOTES;
  return [...base, ...extra];
}

// Empfohlene Reserve einer Übung (Wiederholungen, die noch gingen) – aus Übungstyp und Profil, nie gespeichert
// (AD-3). null bei Halteübungen in Sekunden und bei Übungen, die der Plan-Assistent nicht kennt.
export function recommendedReserve(id, profile, mode) {
  const ex = EXERCISES[id];
  if (!ex || (mode ?? ex.mode) === 'secs') return null;
  return resolveProfile(profile).rir[ex.t];
}

// Kurze Erklärung im Vorschlag (P2-1, P2-4): was „Reserve“ heißt und wie lange die Pausen sind.
export const RESERVE_HINT = '„Reserve 2“ heißt: Hören Sie auf, wenn noch etwa 2 saubere Wiederholungen gingen.';
export const PAUSE_HINT = 'Pausen: Grundübungen etwa 2 Minuten (bei 8 Wiederholungen 2–3), kleine Übungen etwa 1½ Minuten, Bauch und Rumpf etwa 1 Minute.';
