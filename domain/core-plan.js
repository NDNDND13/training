// 4-Wochen-Core-Plan des Coachs (0.41.1, Konzept: _bmad-output/planning-artifacts/research/konzept-4-wochen-core.md).
// Eigener Plan auf Grundlage veröffentlichter Trainingswissenschaft (kein fremdes Programm):
// 4 Wochen × 4 Einheiten A–D im Wechsel, je 7 Übungen × 3 Durchgänge, 20 s Pause, 40 s zwischen den
// Durchgängen. Gesteigert wird nur über die Arbeitszeit (30 → 40 → 35 → 45 s) und schwerere Übungen ab
// Woche 3 („Aufbau“). Danach Stufe 2 (beginnt leichter als Woche 4 = eingebaute Erholungswoche).
// Rein: Pläne als Daten, Programm-Objekte für buildTimeline (je Schlüssel einmal gebaut) und der
// Fortschritt in data.corePlan (gezählt werden Einheiten, keine Kalendertage).

import { localDay, dayToMs } from './dates.js';

export const CORE_WEEKS = 4;
export const CORE_SESSION_KEYS = Object.freeze(['A', 'B', 'C', 'D']);
export const CORE_REST = 20;
export const CORE_ROUND_REST = 40;
export const CORE_ROUNDS = 3;
export const CORE_MAX_LEVEL = 99;
export const CORE_HISTORY_MAX = 200;
export const CORE_PAUSE_DAYS = 14; // länger ohne Plan-Einheit: Hinweis „eine Woche zurück?“

// Schwerpunkt je Einheit (Anzeige und Ansage).
export const CORE_SESSIONS = Object.freeze({
  A: Object.freeze({ title: 'Bauch vorn', spoken: 'Bauch vorn', focus: 'Gerader Bauchmuskel: langsame Beugung und Halten gegen das Hohlkreuz.' }),
  B: Object.freeze({ title: 'Seite & Drehung', spoken: 'Seite und Drehung', focus: 'Schräge Bauchmuskeln: Halten gegen Verdrehen und seitliches Abknicken.' }),
  C: Object.freeze({ title: 'Rücken & Hüfte', spoken: 'Rücken und Hüfte', focus: 'Gesäß und Rückenstrecker, dazu eine langsame Beugeübung.' }),
  D: Object.freeze({ title: 'Ganzkörper-Core', spoken: 'Ganzkörper-Core', focus: 'Alles gemischt, etwas bewegter, ohne Beugung.' }),
});

// Übungsfolgen (Reihenfolge im Zirkel). Beugung (Crunch, Umgekehrter Crunch) nur in A und C: zwischen
// A und C liegt immer eine andere Einheit, also auch bei täglichem Training mind. 48 h (Contreras &
// Schoenfeld 2011). Seitstütz und Vierfüßlerstand je 3× pro Woche (McGill „Big Three“).
// Abweichung vom Konzept: in D tauschen Bergsteiger und Hüftheben im Marsch die Plätze, damit nicht zwei
// Übungen auf den Händen direkt nacheinander kommen (Vierfüßlerstand → Bergsteiger).
const GRUND = Object.freeze({
  A: Object.freeze(['dead-bug', 'baerenstand', 'crunch', 'hueftheben', 'reverse-crunch', 'bird-dog', 'plank']),
  B: Object.freeze(['seitstuetz', 'dead-bug', 'schulter-tippen', 'superman', 'bergsteiger', 'hueftheben-marsch', 'baerenstand']),
  C: Object.freeze(['bird-dog', 'reverse-crunch', 'hueftheben', 'beine-senken', 'superman', 'seitstuetz', 'plank']),
  D: Object.freeze(['hollow-hold', 'bird-dog', 'hueftheben-marsch', 'bergsteiger', 'fersen-tippen', 'seitstuetz', 'schulter-tippen']),
});
// Aufbau (ab Woche 3): längere Hebel – Dead Bug → Hollow Hold, Hüftheben → im Marsch,
// Fersen-Tippen → Beine senken, Unterarmstütz → Plank mit Beinheben. B wird nur über die Zeit schwerer.
const AUFBAU = Object.freeze({
  A: Object.freeze(['hollow-hold', 'baerenstand', 'crunch', 'hueftheben-marsch', 'reverse-crunch', 'bird-dog', 'plank']),
  B: GRUND.B,
  C: Object.freeze(['bird-dog', 'reverse-crunch', 'hueftheben', 'beine-senken', 'superman', 'seitstuetz', 'plank-beinheben']),
  D: Object.freeze(['hollow-hold', 'bird-dog', 'hueftheben-marsch', 'bergsteiger', 'beine-senken', 'seitstuetz', 'plank-beinheben']),
});
export const CORE_STAGES = Object.freeze({ grund: GRUND, aufbau: AUFBAU });

// Wochen je Stufe: Arbeitszeit und Übungsstufe. Ab Stufe 3 wie Stufe 2 (Profi-Übungen gibt es noch nicht,
// Stufe 2 nimmt deshalb in Woche 3 und 4 die Aufbau-Übungen mit 40/45 s).
const LEVEL_WEEKS = Object.freeze({
  1: Object.freeze([
    Object.freeze({ work: 30, stage: 'grund' }),
    Object.freeze({ work: 40, stage: 'grund' }),
    Object.freeze({ work: 35, stage: 'aufbau' }),
    Object.freeze({ work: 45, stage: 'aufbau' }),
  ]),
  2: Object.freeze([
    Object.freeze({ work: 35, stage: 'aufbau' }),
    Object.freeze({ work: 45, stage: 'aufbau' }),
    Object.freeze({ work: 40, stage: 'aufbau' }),
    Object.freeze({ work: 45, stage: 'aufbau' }),
  ]),
});

export function coreWeek(level, week) {
  return LEVEL_WEEKS[level >= 2 ? 2 : 1][week - 1];
}

// Ansagen im Plan: Beugeübungen langsam (2 s hoch, 2 s runter), Bergsteiger immer steigen statt laufen.
const PLAN_CUES = Object.freeze({
  crunch: Object.freeze({ mid: 'Langsam: zwei Sekunden hoch, zwei Sekunden runter. Nacken locker.' }),
  'reverse-crunch': Object.freeze({ mid: 'Langsam: zwei Sekunden hoch, zwei Sekunden runter. Kein Schwung.' }),
  bergsteiger: Object.freeze({
    name: 'Bergsteiger langsam',
    start: 'Hände unter die Schultern. Knie langsam abwechselnd zur Brust: steigen, nicht laufen.',
    easier: 'Kleinere Schritte, zwischendurch im Stütz halten.',
  }),
});

const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
export const validRef = (level, week, session) => isInt(level, 1, CORE_MAX_LEVEL) && isInt(week, 1, CORE_WEEKS) && CORE_SESSION_KEYS.includes(session);

// Schlüssel einer Plan-Einheit für ui.coach.programKey und findProgram, z. B. 'core4-L1-W2-B'.
export const corePlanKey = (level, week, session) => `core4-L${level}-W${week}-${session}`;
const KEY_RE = /^core4-L(\d{1,2})-W(\d)-([A-D])$/;

export function parseCoreKey(key) {
  const m = typeof key === 'string' ? KEY_RE.exec(key) : null;
  if (!m) return null;
  const ref = { level: Number(m[1]), week: Number(m[2]), session: m[3] };
  return validRef(ref.level, ref.week, ref.session) ? ref : null;
}

// Name einer Einheit für die Anzeige: „Woche 2 · Einheit B“ (ab Stufe 2 mit „Stufe 2 · “ davor).
export function coreSessionName(level, week, session) {
  return `${level > 1 ? `Stufe ${level} · ` : ''}Woche ${week} · Einheit ${session}`;
}

// Programm-Objekt einer Plan-Einheit in der Form der freien Programme (buildTimeline, buildCues,
// segmentExercise). Je Schlüssel genau ein Objekt, damit die Zeitpläne zwischengespeichert bleiben.
const programs = new Map();
export function corePlanProgram(key) {
  if (programs.has(key)) return programs.get(key);
  const ref = parseCoreKey(key);
  if (!ref) return null;
  const { level, week, session } = ref;
  const wk = coreWeek(level, week);
  const s = CORE_SESSIONS[session];
  const program = Object.freeze({
    key,
    name: coreSessionName(level, week, session),
    work: wk.work,
    rest: CORE_REST,
    rounds: CORE_ROUNDS,
    roundRest: CORE_ROUND_REST,
    exercises: CORE_STAGES[wk.stage][session],
    overrides: PLAN_CUES,
    intro: `${level > 1 ? `Stufe ${level}, ` : ''}Woche ${week}, Einheit ${session}: ${s.spoken}.`,
    plan: Object.freeze({ level, week, session, title: s.title, stage: wk.stage }),
  });
  programs.set(key, program);
  return program;
}

// --- Fortschritt (data.corePlan, AD-3: nur wenn benutzt; fehlt = noch nicht begonnen) ------------------
// { level: 1…99, week: 1…4, done: ['A', 'C'] (geschaffte Einheiten der laufenden Woche, höchstens 3),
//   history: [{ at: ms, level, week, session, run?: ms }] (höchstens 200, älteste zuerst) }
// Eine Woche ist fertig, wenn ihre 4 Einheiten geschafft sind – egal in welcher Reihenfolge und an wie
// vielen Tagen. Nach Woche 4 folgt Woche 1 der nächsten Stufe.

const DAY = 86_400_000;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

function validEntry(h) {
  return isObj(h) && isNum(h.at) && validRef(h.level, h.week, h.session) && (h.run === undefined || isNum(h.run));
}

// Prüfung für die Datensicherung (backup.js): Form und Bereiche.
export function validCorePlan(cp) {
  if (cp === undefined || cp === null) return true;
  if (!isObj(cp) || !isInt(cp.level, 1, CORE_MAX_LEVEL) || !isInt(cp.week, 1, CORE_WEEKS)) return false;
  if (!Array.isArray(cp.done) || cp.done.length > CORE_SESSION_KEYS.length - 1) return false;
  if (!cp.done.every((s) => CORE_SESSION_KEYS.includes(s)) || new Set(cp.done).size !== cp.done.length) return false;
  return Array.isArray(cp.history) && cp.history.length <= CORE_HISTORY_MAX && cp.history.every(validEntry);
}

const START = Object.freeze({ level: 1, week: 1, done: Object.freeze([]), history: Object.freeze([]) });

// Fortschritt lesen (unbrauchbares wie „noch nicht begonnen“).
export function corePlanOf(data) {
  const cp = data && data.corePlan;
  return cp && validCorePlan(cp) ? cp : START;
}

// Nächste Einheit der laufenden Woche (die erste noch nicht geschaffte in der Reihenfolge A–D).
export function corePlanNext(data) {
  const cp = corePlanOf(data);
  const session = CORE_SESSION_KEYS.find((s) => !cp.done.includes(s)) ?? 'A';
  return { level: cp.level, week: cp.week, session, key: corePlanKey(cp.level, cp.week, session) };
}

// Zustand einer Einheit in der Übersicht der laufenden Stufe: 'done' | 'next' | 'open'.
export function coreCellState(data, week, session) {
  const cp = corePlanOf(data);
  if (week < cp.week) return 'done';
  if (week > cp.week) return 'open';
  if (cp.done.includes(session)) return 'done';
  return corePlanNext(data).session === session ? 'next' : 'open';
}

export const corePlanStarted = (data) => Boolean(data && data.corePlan && validCorePlan(data.corePlan));
// Gibt es etwas zurückzusetzen (für „Plan neu beginnen“)?
export const corePlanMoved = (data) => {
  const cp = corePlanOf(data);
  return cp.level > 1 || cp.week > 1 || cp.done.length > 0;
};

const lastEntry = (cp) => (cp.history.length ? cp.history[cp.history.length - 1] : null);
const calendarDays = (from, to) => Math.round((dayToMs(localDay(to)) - dayToMs(localDay(from))) / DAY);

// Heute schon eine Plan-Einheit geschafft?
export function corePlanDoneToday(data, now) {
  const last = lastEntry(corePlanOf(data));
  return Boolean(last) && localDay(last.at) === localDay(now);
}

// Längere Pause (mehr als 14 Tage seit der letzten Plan-Einheit): Hinweis mit Knopf „eine Woche zurück“
// (nie automatisch). Nur, wenn es etwas zurückzugehen gibt. → { days } oder null.
export function corePlanPauseHint(data, now) {
  const cp = corePlanOf(data);
  const last = lastEntry(cp);
  if (!last || !(cp.week > 1 || cp.done.length > 0)) return null;
  const days = calendarDays(last.at, now);
  return days > CORE_PAUSE_DAYS ? { days } : null;
}

// Ziel eines Schritts zurück: Woche davor (nie unter Woche 1 der Stufe), ohne geschaffte Einheiten.
export function stepBackTarget(data) {
  const cp = corePlanOf(data);
  return { level: cp.level, week: Math.max(1, cp.week - 1), session: 'A' };
}

// Was nach einer geschafften Einheit gilt (für den Fertig-Bildschirm): neuer Stand nach `done`.
function advance(cp, session) {
  const done = [...cp.done, session];
  if (done.length < CORE_SESSION_KEYS.length) return { level: cp.level, week: cp.week, done };
  if (cp.week < CORE_WEEKS) return { level: cp.level, week: cp.week + 1, done: [] };
  return { level: Math.min(CORE_MAX_LEVEL, cp.level + 1), week: 1, done: [] };
}

// Zählt eine geschaffte Einheit für den Fortschritt? Nur, wenn sie zur laufenden Woche gehört und dort noch
// offen ist (Wiederholungen und Einheiten anderer Wochen landen nur im Verlauf).
const countsFor = (cp, level, week, session) => level === cp.level && week === cp.week && !cp.done.includes(session);

// Was eine geschaffte Einheit bewirkt – vor corePlanDone berechnet, für den Fertig-Bildschirm (0.42.1):
// 'level' (Stufe geschafft), 'week' (Woche geschafft), 'counted' (zählt), 'none' (zählt nicht, z. B.
// Woche 4 · D nach Erreichen von Stufe 2 noch einmal); null: diese Sitzung (`run`) ist schon gezählt.
export const CORE_OUTCOMES = Object.freeze(['level', 'week', 'counted', 'none']);
export function corePlanOutcome(data, ref) {
  if (!ref || !validRef(ref.level, ref.week, ref.session)) return null;
  const cp = corePlanOf(data);
  if (isNum(ref.run) && cp.history.some((h) => h.run === ref.run)) return null;
  if (!countsFor(cp, ref.level, ref.week, ref.session)) return 'none';
  const next = advance(cp, ref.session);
  if (next.level > cp.level) return 'level';
  return next.week !== cp.week ? 'week' : 'counted';
}

// --- Reine Datenaktionen (über actions.js: (data, args, ctx) → neues data) ---------------------------

// Einheit geschafft: in den Verlauf (höchstens 200 Einträge); zählt für den Fortschritt, wenn sie zur
// laufenden Woche gehört und dort noch offen ist. `run` (Startzeit der Sitzung) schützt vor doppeltem
// Zählen derselben Sitzung.
export function corePlanDone(data, args = {}, ctx = {}) {
  const level = Number(args.level);
  const week = Number(args.week);
  const { session } = args;
  if (!validRef(level, week, session)) throw new TypeError('corePlanDone: unbekannte Einheit');
  if (!isNum(ctx.now)) throw new TypeError('corePlanDone: now fehlt');
  const run = isNum(args.run) ? args.run : undefined;
  const cp = corePlanOf(data);
  if (run !== undefined && cp.history.some((h) => h.run === run)) return data;
  const entry = run !== undefined ? { at: ctx.now, level, week, session, run } : { at: ctx.now, level, week, session };
  const history = [...cp.history, entry].slice(-CORE_HISTORY_MAX);
  const pos = countsFor(cp, level, week, session) ? advance(cp, session) : { level: cp.level, week: cp.week, done: [...cp.done] };
  return { ...data, corePlan: { ...pos, history } };
}

// „Plan neu beginnen“: zurück auf Stufe 1, Woche 1; der Verlauf bleibt (für den Pausen-Hinweis).
export function corePlanRestart(data) {
  const cp = corePlanOf(data);
  return { ...data, corePlan: { level: 1, week: 1, done: [], history: [...cp.history] } };
}

// Nach längerer Pause: eine Woche zurück (nie unter Woche 1 der Stufe); die Woche beginnt neu.
export function corePlanStepBack(data) {
  const cp = corePlanOf(data);
  const t = stepBackTarget(data);
  return { ...data, corePlan: { level: t.level, week: t.week, done: [], history: [...cp.history] } };
}
