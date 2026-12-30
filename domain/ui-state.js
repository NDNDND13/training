// Bildschirmzustand (AD-5). Aktionen mit Präfix "ui.": (ui, args, ctx) => neues ui.

import { runningTraining } from './training.js';
import { stepWeight, projectedSets, MAX_TILES } from './entry.js';
import { timerState } from './timer.js';
import { findProgram, sessionTimeline, sessionElapsed, backTarget, skipTarget } from './coach.js';
import { CORE_OUTCOMES } from './core-plan.js';
import { validRef } from './core-plan.js';
import { EQUIPMENT, resolveLocation, clampHomeDays, LEVELS, AGE_GROUPS, HEALTH_QUESTIONS, SUPERVISION_QUESTION, healthResult } from './plan-generator.js';
import { localDay, dayToMs } from './dates.js';

export const DEFAULT_ROUTE = '#/start';
export const PLANS_ROUTE = '#/plaene';
export const MAIN_ROUTES = Object.freeze(['#/start', '#/verlauf', '#/plaene', '#/coach']);
export const COACH_ROUTE = '#/coach';
export const COACH_RUN_ROUTE = '#/coach/lauf';
export const TRAINING_ROUTE = '#/training';
// Auswahl „+ Übung für heute“ (FR-6a), nur während eines Trainings.
export const TODAY_PICKER_ROUTE = '#/training/heute';

const PLAN_ROUTE_RE = /^#\/plan\/([^/]+)(\/hinzufuegen)?$/;
const ENTRY_ROUTE_RE = /^#\/erfassung\/([^/]+)$/;
const BALANCE_ROUTE_RE = /^#\/bilanz\/([^/]+)$/;
const DAY_ROUTE_RE = /^#\/tag\/([^/]+)(\/bearbeiten)?$/;
const PROGRESS_ROUTE_RE = /^#\/fortschritt\/([^/?]+)(?:\?zurueck=(.+))?$/;
export const HISTORY_ROUTE = '#/verlauf';
export const STRENGTH_ROUTE = '#/kraft';
export const EXERCISES_ROUTE = '#/uebungen';
export const BACKUP_ROUTE = '#/sicherung';
export const WIZARD_ROUTE = '#/assistent';
export const PROPOSAL_ROUTE = '#/assistent/vorschlag';
// „Vier Wochen Hinhören“ (Spec 7-10).
export const RESERVE_ROUTE = '#/hinhoeren';

export const planRoute = (planId) => `#/plan/${encodeURIComponent(planId)}`;
export const pickerRoute = (planId) => `${planRoute(planId)}/hinzufuegen`;
export const entryRoute = (exerciseId) => `#/erfassung/${encodeURIComponent(exerciseId)}`;
export const balanceRoute = (trainingId) => `#/bilanz/${encodeURIComponent(trainingId)}`;
export const dayRoute = (trainingId, edit = false) => `#/tag/${encodeURIComponent(trainingId)}${edit ? '/bearbeiten' : ''}`;
// Fortschritt einer Übung; `back` ist die Seite, zu der „‹ Zurück“ führt.
export const progressRoute = (exerciseId, back) =>
  `#/fortschritt/${encodeURIComponent(exerciseId)}${back ? `?zurueck=${encodeURIComponent(back)}` : ''}`;
// Einstellungen einer Übung; `back` (nur eine Erfassung) ist die Seite, zu der „‹ Zurück“ führt.
export const exerciseSettingsRoute = (exerciseId, back) =>
  `#/uebung/${encodeURIComponent(exerciseId)}${back ? `?zurueck=${encodeURIComponent(back)}` : ''}`;
export const homeEditRoute = (planId) => `#/heim/${encodeURIComponent(planId)}`;

function decode(part) {
  try {
    return decodeURIComponent(part);
  } catch {
    return null;
  }
}

// Zerlegt eine (normalisierte) Route:
// { screen: 'start'|'verlauf'|'plaene'|'plan-edit'|'picker'|'training'|'entry', planId?, exerciseId? }.
const EXERCISE_ROUTE_RE = /^#\/uebung\/([^/?]+)(?:\?zurueck=(.+))?$/;
const HOME_ROUTE_RE = /^#\/heim\/([^/]+)$/;

export { editSheetOf };

export function parseRoute(route) {
  if (route === '#/verlauf') return { screen: 'verlauf' };
  if (route === STRENGTH_ROUTE) return { screen: 'kraft' };
  if (route === EXERCISES_ROUTE) return { screen: 'uebungen' };
  if (route === BACKUP_ROUTE) return { screen: 'sicherung' };
  if (route === WIZARD_ROUTE) return { screen: 'assistent' };
  if (route === COACH_ROUTE) return { screen: 'coach' };
  if (route === COACH_RUN_ROUTE) return { screen: 'coach-lauf' };
  if (route === PROPOSAL_ROUTE) return { screen: 'vorschlag' };
  if (route === RESERVE_ROUTE) return { screen: 'hinhoeren' };
  if (typeof route === 'string') {
    const d = route.match(DAY_ROUTE_RE);
    if (d && decode(d[1])) return { screen: 'tag', trainingId: decode(d[1]), edit: Boolean(d[2]) };
    const p = route.match(PROGRESS_ROUTE_RE);
    if (p && decode(p[1])) return { screen: 'fortschritt', exerciseId: decode(p[1]), back: p[2] ? decode(p[2]) : null };
    const x = route.match(EXERCISE_ROUTE_RE);
    if (x && decode(x[1])) return { screen: 'uebung', exerciseId: decode(x[1]), back: x[2] ? decode(x[2]) : null };
    const h = route.match(HOME_ROUTE_RE);
    if (h && decode(h[1])) return { screen: 'heim', planId: decode(h[1]) };
  }
  if (route === '#/plaene') return { screen: 'plaene' };
  if (route === TRAINING_ROUTE) return { screen: 'training' };
  if (route === TODAY_PICKER_ROUTE) return { screen: 'today-picker' };
  const b = typeof route === 'string' ? route.match(BALANCE_ROUTE_RE) : null;
  const trainingId = b ? decode(b[1]) : null;
  if (trainingId) return { screen: 'bilanz', trainingId };
  const e = typeof route === 'string' ? route.match(ENTRY_ROUTE_RE) : null;
  const exerciseId = e ? decode(e[1]) : null;
  if (exerciseId) return { screen: 'entry', exerciseId };
  const m = typeof route === 'string' ? route.match(PLAN_ROUTE_RE) : null;
  const planId = m ? decode(m[1]) : null;
  if (planId) return { screen: m[2] ? 'picker' : 'plan-edit', planId };
  return { screen: 'start' };
}

// Bekannte Routen bleiben, unbekannte führen zum Start. Wird `data` mitgegeben, führen
// Plan-Routen zu einem fehlenden Plan (oder einer Heim-Einheit) zur Pläne-Seite und
// Trainings-Routen (Checkliste, Erfassung) ohne laufendes Training zum Start (AD-12).
export function normalizeRoute(hash, data) {
  if (typeof hash !== 'string') return DEFAULT_ROUTE;
  const route = hash.trim();
  if (MAIN_ROUTES.includes(route)) return route;
  const parsed = parseRoute(route);
  if (parsed.screen === 'training' || parsed.screen === 'entry' || parsed.screen === 'today-picker') {
    if (data && Array.isArray(data.trainings) && !runningTraining(data)) return DEFAULT_ROUTE;
    if (parsed.screen === 'today-picker') return TODAY_PICKER_ROUTE;
    return parsed.screen === 'training' ? TRAINING_ROUTE : entryRoute(parsed.exerciseId);
  }
  if (['kraft', 'uebungen', 'sicherung', 'assistent', 'vorschlag', 'hinhoeren'].includes(parsed.screen)) return route;
  if (parsed.screen === 'coach-lauf') return COACH_RUN_ROUTE;
  if (parsed.screen === 'tag') {
    if (data && Array.isArray(data.trainings)) {
      const t = data.trainings.find((x) => x.id === parsed.trainingId);
      if (!t || t.endedAt === null) return HISTORY_ROUTE;
    }
    return dayRoute(parsed.trainingId, parsed.edit);
  }
  if (parsed.screen === 'fortschritt') {
    const back = parsed.back ? normalizeRoute(parsed.back, data) : null;
    const okBack = back && parseRoute(back).screen !== 'fortschritt' && back !== DEFAULT_ROUTE ? back : null;
    return progressRoute(parsed.exerciseId, okBack);
  }
  if (parsed.screen === 'uebung') {
    const back = parsed.back ? normalizeRoute(parsed.back, data) : null;
    return exerciseSettingsRoute(parsed.exerciseId, back && parseRoute(back).screen === 'entry' ? back : null);
  }
  if (parsed.screen === 'heim') {
    if (data && Array.isArray(data.plans)) {
      const plan = data.plans.find((p) => p.id === parsed.planId);
      if (!plan || plan.kind !== 'home') return PLANS_ROUTE;
    }
    return homeEditRoute(parsed.planId);
  }
  if (parsed.screen === 'bilanz') {
    if (data && Array.isArray(data.trainings)) {
      const t = data.trainings.find((x) => x.id === parsed.trainingId);
      if (!t || t.endedAt === null) return DEFAULT_ROUTE;
    }
    return balanceRoute(parsed.trainingId);
  }
  if (parsed.screen !== 'plan-edit' && parsed.screen !== 'picker') return DEFAULT_ROUTE;
  const canonical = parsed.screen === 'picker' ? pickerRoute(parsed.planId) : planRoute(parsed.planId);
  if (data && Array.isArray(data.plans)) {
    const plan = data.plans.find((p) => p.id === parsed.planId);
    if (!plan || plan.kind !== 'studio') return PLANS_ROUTE;
  }
  return canonical;
}

// Schutz vor Fehltipps (Wunsch Nik): Nach jedem Bildschirmwechsel – neue Seite, neues Blatt, neuer Dialog,
// Ziffernblock auf/zu – nimmt die App für INPUT_GUARD_MS keinen Tipp an. 300 ms liegen knapp über der
// einfachen Reaktionszeit auf ein Bild (rund 250 ms): ein Tipp, der beim Wechsel schon unterwegs war, verpufft;
// wer den neuen Knopf gesehen hat und dann tippt, merkt keine Verzögerung.
export const INPUT_GUARD_MS = 300;

// Was als „neuer Bildschirm“ zählt: Route plus Art des obersten Overlays. Eingaben im selben Bildschirm
// (Ziffern im Ziffernblock, + / −, Satz fertig) ändern den Schlüssel nicht; die Bestätigung (toast) zählt nicht.
export function screenKey(ui) {
  if (!ui) return '';
  const o = ui.overlay;
  const top = !o || o.kind === 'toast' ? '' : `${o.kind}:${o.sheet ?? o.dialog ?? o.target ?? ''}`;
  return `${ui.route}|${top}`;
}

// Darf ein Tipp zur Zeit `now` zählen? `changedAt` ist der Zeitpunkt des letzten Bildschirmwechsels.
export function acceptsInput(now, changedAt, guardMs = INPUT_GUARD_MS) {
  return !(Number.isFinite(changedAt) && now - changedAt < guardMs);
}

export function createEmptyUi() {
  return { route: DEFAULT_ROUTE, entry: null, timer: null, overlay: null };
}

const PLAN_KINDS = ['studio', 'home'];

// Zifferntastatur (DESIGN.md „Zifferntastatur“): Puffer höchstens 5 Zeichen, ein Komma, 2 Nachkommastellen.
// Sie darf über einem Blatt liegen (`under`); Schließen kehrt dann zum Blatt zurück.
export const KEYPAD_MAX = 5;
const KEYPAD_TARGETS = ['entry-weight', 'ladder'];

const prim = (v) => v === null || ['string', 'number', 'boolean'].includes(typeof v);

function sanitizeKeypad(raw) {
  if (!KEYPAD_TARGETS.includes(raw.target)) return null;
  const buffer = typeof raw.buffer === 'string' && /^\d*(,\d{0,2})?$/.test(raw.buffer) ? raw.buffer.slice(0, KEYPAD_MAX) : '';
  const out = { kind: 'keypad', target: raw.target, buffer, error: raw.error === true };
  if (typeof raw.exerciseId === 'string' && raw.exerciseId) out.exerciseId = raw.exerciseId;
  const under = raw.under ? sanitizeSheet(raw.under) : null;
  if (under) out.under = under;
  return out;
}

const NUM_FIELDS = ['weight', 'reps', 'secs'];
// Blätter späterer Stories (Notiz, Ziel, Umbenennen, Heim-Einheit, Leiter); nur einfache Werte.
export const EXTRA_SHEETS = Object.freeze(['message']);

// Blätter: Neuer Plan, Namens-Blatt (Plan, Umbenennen, Notiz), Satz ändern, Ziel.
function sanitizeSheet(raw) {
  if (!raw || typeof raw !== 'object' || raw.kind !== 'sheet') return null;
  if (raw.sheet === 'new-plan') return { kind: 'sheet', sheet: 'new-plan' };
  if (raw.sheet === 'plan-name' && PLAN_KINDS.includes(raw.planKind)) {
    return { kind: 'sheet', sheet: 'plan-name', planKind: raw.planKind, error: raw.error === true };
  }
  if (raw.sheet === 'edit-set' && typeof raw.setId === 'string' && Number.isInteger(raw.setNo)) {
    const out = { kind: 'sheet', sheet: 'edit-set', setId: raw.setId, setNo: raw.setNo, weighted: raw.weighted === true, mode: raw.mode === 'secs' ? 'secs' : 'reps' };
    for (const f of NUM_FIELDS) out[f] = numOrNull(raw[f]);
    // Im Bearbeiten-Modus des Trainingstags (beendetes Training) kennt das Blatt Training und Übung selbst.
    if (typeof raw.trainingId === 'string' && raw.trainingId) out.trainingId = raw.trainingId;
    if (typeof raw.exerciseId === 'string' && raw.exerciseId) out.exerciseId = raw.exerciseId;
    return out;
  }
  if (raw.sheet === 'rename' && typeof raw.planId === 'string' && raw.planId) {
    return { kind: 'sheet', sheet: 'rename', planId: raw.planId, error: raw.error === true };
  }
  if (raw.sheet === 'goal' && typeof raw.exerciseId === 'string' && raw.exerciseId) {
    const mode = raw.mode === 'secs' ? 'secs' : 'reps';
    const sets = Number(raw.sets);
    const target = Number(raw.target);
    if (!Number.isInteger(sets) || !Number.isInteger(target)) return null;
    return { kind: 'sheet', sheet: 'goal', exerciseId: raw.exerciseId, sets, target, mode };
  }
  // Coach, 4-Wochen-Core-Plan: Übungen einer Einheit bzw. Wahl einer Einheit der laufenden Woche.
  if (raw.sheet === 'core-session') {
    const level = Number(raw.level);
    const week = Number(raw.week);
    return validRef(level, week, raw.session) ? { kind: 'sheet', sheet: 'core-session', level, week, session: raw.session } : null;
  }
  if (raw.sheet === 'core-week') return { kind: 'sheet', sheet: 'core-week' };
  // Plan-Assistent: Gesundheits-Check (0.45.1). Die Antworten je Frage (true = Ja, false = Nein, null = offen) und
  // „ärztlich freigegeben“ stehen nur im offenen Blatt; gespeichert werden sie nie (uiForStorage, restoreUi).
  if (raw.sheet === 'health-check') return healthSheet(raw.answers, raw.cleared);
  if (raw.sheet === 'note' && typeof raw.exerciseId === 'string' && raw.exerciseId) {
    return { kind: 'sheet', sheet: 'note', exerciseId: raw.exerciseId };
  }
  if (EXTRA_SHEETS.includes(raw.sheet)) {
    // Weitere Blätter späterer Stories: nur einfache Werte werden übernommen.
    const out = {};
    for (const [k, v] of Object.entries(raw)) if (prim(v)) out[k] = v;
    return out;
  }
  return null;
}

// Blatt „Gesundheits-Check“: Freigabe nur bei einem Ja und nie bei „nur unter Aufsicht“.
function healthSheet(rawAnswers, rawCleared) {
  const n = HEALTH_QUESTIONS.length;
  const answers = Array.isArray(rawAnswers) && rawAnswers.length === n ? rawAnswers.map((a) => (typeof a === 'boolean' ? a : null)) : Array(n).fill(null);
  const cleared = rawCleared === true && answers.includes(true) && answers[SUPERVISION_QUESTION] !== true;
  return { kind: 'sheet', sheet: 'health-check', answers, cleared };
}

// ui-Dokument zum Speichern: ohne die Antworten des Gesundheits-Checks (nur Bildschirm, nie auf dem Gerät gespeichert).
export function uiForStorage(ui) {
  const o = ui && ui.overlay;
  if (!o || o.kind !== 'sheet' || o.sheet !== 'health-check') return ui;
  return { ...ui, overlay: { kind: 'sheet', sheet: 'health-check' } };
}

// Bestätigungsdialog mit Doppeltipp-Schutz: sicherer Knopf an `anchorY`, `flip` = Tipp in der unteren Hälfte.
function sanitizeDialog(raw) {
  if (typeof raw.dialog !== 'string' || !/^[a-z-]+$/.test(raw.dialog)) return null;
  const out = {};
  for (const [k, v] of Object.entries(raw)) if (prim(v)) out[k] = v;
  out.anchorY = Number.isFinite(raw.anchorY) ? raw.anchorY : 200;
  out.flip = raw.flip === true;
  const under = raw.under ? sanitizeSheet(raw.under) : null;
  if (under) out.under = under;
  return out;
}

// Erlaubte Überlagerungen dieser Version; alles andere wird verworfen.
function sanitizeOverlay(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.kind === 'keypad') return sanitizeKeypad(raw);
  if (raw.kind === 'dialog') return sanitizeDialog(raw);
  return sanitizeSheet(raw);
}

const numOrNull = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

// Vorschlag in der Bestätigung: { kind: 'up'|'down', weight } oder { kind: 'goal', target, mode }.
function sanitizeSuggestion(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if ((raw.kind === 'up' || raw.kind === 'down') && numOrNull(raw.weight) !== null) return { kind: raw.kind, weight: raw.weight };
  if (raw.kind === 'goal' && numOrNull(raw.target) !== null) return { kind: 'goal', target: raw.target, mode: raw.mode === 'secs' ? 'secs' : 'reps' };
  return null;
}

// Entwurf der Erfassung (AD-5); unbrauchbare Einträge werden verworfen.
function sanitizeEntry(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.exerciseId !== 'string' || !raw.exerciseId) return null;
  if (!Number.isInteger(raw.setNo) || raw.setNo < 1) return null;
  const planned = raw.planned && typeof raw.planned === 'object' && !Array.isArray(raw.planned) ? raw.planned : {};
  return {
    exerciseId: raw.exerciseId,
    setNo: raw.setNo,
    weight: numOrNull(raw.weight),
    reps: numOrNull(raw.reps),
    secs: numOrNull(raw.secs),
    planned,
    editingSetNo: Number.isInteger(raw.editingSetNo) ? raw.editingSetNo : null,
    extraSetNo: Number.isInteger(raw.extraSetNo) ? raw.extraSetNo : null,
  };
}

function sanitizeTimer(raw) {
  if (!raw || typeof raw !== 'object' || (raw.kind !== 'pause' && raw.kind !== 'hold')) return null;
  if (typeof raw.startedAt !== 'number' || !Number.isFinite(raw.startedAt)) return null;
  const durationSecs = raw.kind === 'hold' && Number.isFinite(raw.durationSecs) && raw.durationSecs > 0 ? raw.durationSecs : null;
  if (raw.kind === 'hold' && durationSecs === null) return null;
  const stoppedAt = typeof raw.stoppedAt === 'number' && Number.isFinite(raw.stoppedAt) ? raw.stoppedAt : null;
  const leadSecs = raw.kind === 'hold' && Number.isInteger(raw.leadSecs) && raw.leadSecs > 0 && raw.leadSecs <= 10 ? raw.leadSecs : null;
  return leadSecs ? { kind: raw.kind, startedAt: raw.startedAt, durationSecs, stoppedAt, leadSecs } : { kind: raw.kind, startedAt: raw.startedAt, durationSecs, stoppedAt };
}

// Liest ein gespeichertes ui-Dokument; Fehlendes wird ergänzt, unbekannte Routen führen zum Start.
// Eine Bestätigung (toast) überlebt kein Neuladen.
export function restoreUi(raw) {
  const empty = createEmptyUi();
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return empty;
  let overlay = sanitizeOverlay(raw.overlay);
  // Ein Bestätigungsdialog überlebt kein Neuladen (Tipp-Position und gewählte Datei sind dann weg).
  if (overlay && overlay.kind === 'dialog') overlay = overlay.under ?? null;
  // Gesundheits-Check: nach dem Neuladen wieder ohne Antworten
  if (overlay && overlay.sheet === 'health-check') overlay = healthSheet(null, false);
  const restored = { ...empty, ...raw, route: normalizeRoute(raw.route), entry: sanitizeEntry(raw.entry), overlay, timer: sanitizeTimer(raw.timer) };
  if (raw.wizard !== undefined) restored.wizard = sanitizeWizard(raw.wizard);
  if (raw.coach !== undefined) restored.coach = sanitizeCoach(raw.coach);
  if (raw.coachVoice !== undefined) restored.coachVoice = raw.coachVoice !== false;
  if (raw.coachExtras !== undefined) restored.coachExtras = raw.coachExtras !== false;
  if (raw.coachVoiceName !== undefined) restored.coachVoiceName = sanitizeVoiceName(raw.coachVoiceName);
  if (raw.coachMoreVoices !== undefined) restored.coachMoreVoices = raw.coachMoreVoices === true;
  if (raw.reservePick !== undefined) restored.reservePick = sanitizeReservePick(raw.reservePick);
  return restored;
}

// Auswahl der zwei Übungen für „Vier Wochen Hinhören“ (nur Bildschirm): höchstens zwei verschiedene Kennungen.
export function sanitizeReservePick(raw) {
  const list = Array.isArray(raw) ? raw.filter((id) => typeof id === 'string' && id.length > 0 && id.length <= 100) : [];
  return [...new Set(list)].slice(-2);
}

// Name einer Stimme (gemerkt wie coachVoice); ob es sie auf dem Gerät gibt, entscheidet chooseVoiceName.
export function sanitizeVoiceName(raw) {
  return typeof raw === 'string' && raw.trim() && raw.length <= 120 ? raw : null;
}

// Sprung in der Coach-Einheit: die Startzeit wird so verschoben, dass die vergangene Zeit auf dem Ziel steht.
function coachJump(ui, ctx, targetOf) {
  const c = ui.coach;
  if (!c || typeof ctx.now !== 'number') return ui;
  const tl = sessionTimeline(c);
  if (!tl) return ui;
  const elapsed = sessionElapsed(c, ctx.now);
  const target = targetOf(tl, elapsed);
  if (target === null || target === elapsed) return ui;
  return { ...ui, coach: { ...c, startedAt: c.startedAt + elapsed - target } };
}

// Coach-Sitzung (AD-5): gemerkt werden nur Programm, Aufwärmen/Dehnen (beim Start gewählt), Startzeit und
// Pausen – die Uhr rechnet daraus.
export function sanitizeCoach(raw) {
  if (!raw || typeof raw !== 'object' || !findProgram(raw.programKey)) return null;
  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  if (num(raw.startedAt) === null) return null;
  const out = { programKey: raw.programKey, extras: raw.extras === true, startedAt: raw.startedAt, pausedAt: num(raw.pausedAt), pausedTotal: num(raw.pausedTotal) ?? 0 };
  if (num(raw.run) !== null) out.run = raw.run;
  if (CORE_OUTCOMES.includes(raw.outcome)) out.outcome = raw.outcome;
  return out;
}

// Eingaben des Plan-Assistenten (AD-5, nur Bildschirm): Ziele (höchstens 2), Tage, Minuten, Ort und
// Ausstattung zu Hause (0.39.0; bleibt auch bei „Studio“ gemerkt, damit Nik sie nur einmal eingibt).
// Alte Orte: 'home-db' = zu Hause mit Kurzhanteln und Bank, 'home-bw' = zu Hause ohne Geräte.
// 0.48.0: Ort 'mixed' (Studio und zu Hause) mit homeDays.
export const WIZARD_GOALS = Object.freeze(['breiter', 'arme', 'brust', 'schultern', 'beine', 'ruecken', 'core', 'fit']);
export const WIZARD_DEFAULT = Object.freeze({ goals: [], days: 3, minutes: 60, location: 'studio', equipment: Object.freeze([]) });
export function sanitizeWizard(raw) {
  const w = raw && typeof raw === 'object' ? raw : {};
  const goals = Array.isArray(w.goals) ? [...new Set(w.goals.filter((g) => WIZARD_GOALS.includes(g)))].slice(0, 2) : [];
  const days = [2, 3, 4, 5].includes(w.days) ? w.days : WIZARD_DEFAULT.days;
  const minutes = [45, 60, 75].includes(w.minutes) ? w.minutes : WIZARD_DEFAULT.minutes;
  const { location, equipment } = resolveLocation(w.location, w.equipment);
  const out = { goals, days, minutes, location, equipment };
  // Gemischte Woche (0.48.0): Heim-Tage nur bei 'mixed', 1 bis Tage−1 (Standard 1).
  if (location === 'mixed') {
    out.homeDays = clampHomeDays(w.homeDays ?? 1, days);
    // Eigene Dauer zu Hause (0.50.0): 30, 45, 60 oder 75 Minuten; ohne Wahl wie im Studio.
    out.homeMinutes = [30, 45, 60, 75].includes(w.homeMinutes) ? w.homeMinutes : minutes;
  }
  // Matte (0.49.0): standardmäßig vorhanden; nur abgewählt gespeichert (alte Eingaben bleiben, wie sie waren).
  if (w.noMat === true) out.noMat = true;
  // Profil (0.45.0) nur, wenn etwas gewählt ist – alte Eingaben ohne Profil bleiben, wie sie waren.
  const profile = sanitizeProfile(w.profile);
  if (profile) out.profile = profile;
  return out;
}

// Profil des Plan-Assistenten (0.45.0, AD-5: nur auf diesem Gerät, nicht in der Sicherung):
// level ('neu' | 'mittel' | 'erfahren'), age ('u50' | '50-64' | '65-74' | '75+') und vom Gesundheits-Check
// nur das Ergebnis { clear, date: 'YYYY-MM-DD', doctor?: true } – nie die einzelnen Antworten.
// Unbekannte Werte und Felder fallen weg; ohne gültige Angabe null.
export const PROFILE_LEVELS = Object.freeze(LEVELS.map((l) => l.key));
export const PROFILE_AGES = Object.freeze(AGE_GROUPS.map((a) => a.key));
export const HEALTH_RESULTS = Object.freeze(['clear', 'doctor', 'see']);
export function sanitizeProfile(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};
  if (PROFILE_LEVELS.includes(raw.level)) out.level = raw.level;
  if (PROFILE_AGES.includes(raw.age)) out.age = raw.age;
  const c = raw.check;
  if (c && typeof c === 'object' && !Array.isArray(c) && typeof c.clear === 'boolean' && realDay(c.date)) {
    out.check = c.clear && c.doctor === true ? { clear: true, date: c.date, doctor: true } : { clear: c.clear, date: c.date };
  }
  return Object.keys(out).length ? out : null;
}

// Echter Kalendertag 'YYYY-MM-DD' (kein 31.02.).
function realDay(day) {
  return typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) && localDay(dayToMs(day)) === day;
}

// Gesundheits-Check gilt 12 Monate (0.45.1); ein Datum in der Zukunft gilt nicht. Ohne `now` gilt er.
export function healthCheckValid(check, now) {
  if (!check || !realDay(check.date)) return false;
  if (typeof now !== 'number' || !Number.isFinite(now)) return true;
  const today = localDay(now);
  if (check.date > today) return false;
  const end = new Date(dayToMs(check.date));
  end.setFullYear(end.getFullYear() + 1);
  return today < localDay(end.getTime());
}

// Eingaben für den Plan: wie sanitizeWizard, ein abgelaufener Gesundheits-Check zählt nicht (als fehlte er).
export function wizardForPlan(raw, now) {
  const w = sanitizeWizard(raw);
  if (w.profile && w.profile.check && !healthCheckValid(w.profile.check, now)) {
    const { check, ...rest } = w.profile;
    if (Object.keys(rest).length) w.profile = rest;
    else delete w.profile;
  }
  return w;
}

// Schrittweite der Sekunden; das Gewicht folgt stepWeight mit der Leiter (AD-13).
export const SECS_STEP = 5;
// Vorlauf beim Halten: Zeit zum Hinlegen bzw. In-Position-Gehen, bevor die Haltezeit zählt.
export const HOLD_LEAD_SECS = 5;

function openHealthSheet(ui, name) {
  const o = ui.overlay;
  if (!o || o.kind !== 'sheet' || o.sheet !== 'health-check') throw new TypeError(`${name}: Gesundheits-Check nicht offen`);
  return healthSheet(o.answers, o.cleared);
}

function requireKeypad(ui, name) {
  const o = ui.overlay;
  if (!o || o.kind !== 'keypad') throw new Error(`${name}: keine Zifferntastatur offen`);
  return o;
}

// Nimmt eine Taste in den Puffer auf, wenn die Regeln es zulassen; sonst bleibt er gleich.
export function keypadAppend(buffer, key) {
  if (buffer.length >= KEYPAD_MAX) return buffer;
  if (key === ',') {
    if (buffer.includes(',')) return buffer;
    return buffer + ',';
  }
  if (!/^\d$/.test(key)) return buffer;
  const comma = buffer.indexOf(',');
  if (comma >= 0 && buffer.length - comma > 2) return buffer;
  return buffer + key;
}

function deltaOf(args, name) {
  const delta = Number(args && args.delta);
  if (!Number.isFinite(delta)) throw new TypeError(`${name} braucht args.delta`);
  return delta;
}

function requireEntry(ui, name) {
  if (!ui.entry) throw new Error(`${name}: keine Erfassung offen`);
  return ui.entry;
}

const round2 = (n) => Math.round(n * 100) / 100;

// Das Blatt „Satz ändern“, auch wenn die Tastatur oder ein Dialog darüber liegt.
function editSheetOf(ui) {
  const o = ui.overlay;
  if (o && o.kind === 'sheet' && o.sheet === 'edit-set') return o;
  if (o && o.under && o.under.sheet === 'edit-set') return o.under;
  return null;
}

// Aktives Wertepaar: Blatt „Satz ändern“, sonst vorgeplanter Satz, sonst der aktuelle Entwurf.
function editorValues(ui, name) {
  const sheet = editSheetOf(ui);
  if (sheet) return { weight: sheet.weight, reps: sheet.reps, secs: sheet.secs };
  const entry = requireEntry(ui, name);
  if (entry.editingSetNo !== null && entry.editingSetNo > entry.setNo) {
    return projectedSets(entry, entry.editingSetNo)[entry.editingSetNo];
  }
  return { weight: entry.weight, reps: entry.reps, secs: entry.secs };
}

function withEditorValues(ui, patch) {
  const sheet = editSheetOf(ui);
  if (sheet) {
    const next = { ...sheet, ...patch };
    return { ...ui, overlay: ui.overlay === sheet ? next : { ...ui.overlay, under: next } };
  }
  const entry = ui.entry;
  if (entry.editingSetNo !== null && entry.editingSetNo > entry.setNo) {
    const n = entry.editingSetNo;
    const base = projectedSets(entry, n)[n];
    return { ...ui, entry: { ...entry, planned: { ...entry.planned, [n]: { ...base, ...patch } } } };
  }
  return { ...ui, entry: { ...entry, ...patch } };
}

export const uiActions = Object.freeze({
  // Coach: Einheit starten (Route wechselt in die Einheit, ohne Tab-Leiste). Aufwärmen und Dehnen nach
  // dem Schalter (Standard: mit); die Wahl gilt für die ganze Einheit.
  'ui.coachStart'(ui, args = {}, ctx = {}) {
    if (typeof ctx.now !== 'number') throw new TypeError('ui.coachStart: now fehlt');
    if (!findProgram(args.programKey)) throw new TypeError('ui.coachStart: unbekanntes Programm');
    const extras = ui.coachExtras !== false;
    // run: Startzeit, die Zurück/Vor nicht verschieben (eine Plan-Einheit zählt je Sitzung nur einmal)
    return { ...ui, route: COACH_RUN_ROUTE, overlay: null, coach: { programKey: args.programKey, extras, startedAt: ctx.now, pausedAt: null, pausedTotal: 0, run: ctx.now } };
  },
  'ui.coachPause'(ui, args = {}, ctx = {}) {
    const c = ui.coach;
    if (!c || c.pausedAt !== null || typeof ctx.now !== 'number') return ui;
    return { ...ui, coach: { ...c, pausedAt: ctx.now } };
  },
  'ui.coachResume'(ui, args = {}, ctx = {}) {
    const c = ui.coach;
    if (!c || c.pausedAt === null || typeof ctx.now !== 'number') return ui;
    return { ...ui, coach: { ...c, pausedAt: null, pausedTotal: c.pausedTotal + (ctx.now - c.pausedAt) } };
  },
  // Vor: weiter zum nächsten Abschnitt (Pause bzw. nächste Übung): die Startzeit rückt vor. Angehalten
  // bleibt angehalten (der Bildschirm zeigt den neuen Abschnitt).
  'ui.coachSkip'(ui, args = {}, ctx = {}) {
    return coachJump(ui, ctx, skipTarget);
  },
  // Zurück: an den Anfang des Abschnitts (läuft er länger als 3 s), sonst an den Anfang des vorigen.
  'ui.coachBack'(ui, args = {}, ctx = {}) {
    return coachJump(ui, ctx, backTarget);
  },
  // 4-Wochen-Core-Plan: was das Zählen dieser Sitzung bewirkt hat (für den Fertig-Bildschirm, 0.42.1).
  'ui.coachOutcome'(ui, args = {}) {
    const c = ui.coach;
    if (!c || !CORE_OUTCOMES.includes(args.outcome) || (args.run !== undefined && args.run !== c.run) || c.outcome === args.outcome) return ui;
    return { ...ui, coach: { ...c, outcome: args.outcome } };
  },
  'ui.coachStop'(ui) {
    return { ...ui, coach: null, route: COACH_ROUTE, overlay: null };
  },
  'ui.coachVoice'(ui, args = {}) {
    return { ...ui, coachVoice: args.on === true || args.on === 'true' };
  },
  // Gewählte Stimme (Name aus der Stimmenliste); leer = automatisch die beste.
  'ui.coachVoiceName'(ui, args = {}) {
    return { ...ui, coachVoiceName: sanitizeVoiceName(args.name) };
  },
  // Stimmenliste: einfache Effekt-Stimmen (Eloquence) zeigen oder ausblenden (nur Anzeige, AD-5).
  'ui.coachMoreVoices'(ui, args = {}) {
    return { ...ui, coachMoreVoices: args.on === true || args.on === 'true' };
  },
  // Aufwärmen und Dehnen: Mit | Ohne (gilt für die nächste Einheit).
  'ui.coachExtras'(ui, args = {}) {
    return { ...ui, coachExtras: args.on === true || args.on === 'true' };
  },
  // Plan-Assistent: Ziel an/aus (höchstens 2; ein drittes ersetzt das zuerst gewählte).
  'ui.wizardToggleGoal'(ui, args = {}) {
    const w = sanitizeWizard(ui.wizard);
    const g = String(args.goal ?? '');
    if (!WIZARD_GOALS.includes(g)) throw new TypeError('ui.wizardToggleGoal: unbekanntes Ziel');
    const goals = w.goals.includes(g) ? w.goals.filter((x) => x !== g) : [...w.goals, g].slice(-2);
    return { ...ui, wizard: { ...w, goals } };
  },
  // Plan-Assistent: ein Gerät der Ausstattung zu Hause an/aus.
  // Plan-Assistent: Matte an- bzw. abwählen (0.49.0).
  'ui.wizardToggleMat'(ui) {
    const w = sanitizeWizard(ui.wizard);
    const { noMat, ...rest } = w;
    return { ...ui, wizard: sanitizeWizard(noMat ? rest : { ...rest, noMat: true }) };
  },
  'ui.wizardToggleEquipment'(ui, args = {}) {
    const w = sanitizeWizard(ui.wizard);
    const item = String(args.item ?? '');
    if (!EQUIPMENT.some((e) => e.key === item)) throw new TypeError('ui.wizardToggleEquipment: unbekanntes Gerät');
    const list = w.equipment.includes(item) ? w.equipment.filter((k) => k !== item) : [...w.equipment, item];
    return { ...ui, wizard: sanitizeWizard({ ...w, equipment: list }) };
  },
  // Plan-Assistent, „Über Sie“: Erfahrung oder Altersgruppe wählen; ein zweiter Tipp auf dieselbe Wahl hebt sie auf.
  'ui.wizardProfile'(ui, args = {}) {
    const w = sanitizeWizard(ui.wizard);
    const field = args.field;
    const value = String(args.value ?? '');
    const allowed = field === 'level' ? PROFILE_LEVELS : field === 'age' ? PROFILE_AGES : null;
    if (!allowed) throw new TypeError('ui.wizardProfile: unbekanntes Feld');
    if (!allowed.includes(value)) throw new TypeError('ui.wizardProfile: ungültiger Wert');
    const profile = { ...(w.profile || {}) };
    if (profile[field] === value) delete profile[field];
    else profile[field] = value;
    return { ...ui, wizard: sanitizeWizard({ ...w, profile }) };
  },
  // Gesundheits-Check (0.45.1): eine Frage mit Ja oder Nein beantworten (nur im offenen Blatt).
  'ui.healthAnswer'(ui, args = {}) {
    const o = openHealthSheet(ui, 'ui.healthAnswer');
    const index = Number(args.index);
    if (!Number.isInteger(index) || index < 0 || index >= HEALTH_QUESTIONS.length) throw new TypeError('ui.healthAnswer: unbekannte Frage');
    const value = { ja: true, nein: false, true: true, false: false }[String(args.value)];
    if (typeof value !== 'boolean') throw new TypeError('ui.healthAnswer: Ja oder Nein');
    const answers = [...o.answers];
    answers[index] = value;
    return { ...ui, overlay: healthSheet(answers, o.cleared) };
  },
  // „Mit Ärztin/Arzt besprochen und freigegeben“ an/aus (nur nach einem Ja, nie bei „nur unter Aufsicht“).
  'ui.healthCleared'(ui) {
    const o = openHealthSheet(ui, 'ui.healthCleared');
    return { ...ui, overlay: healthSheet(o.answers, !o.cleared) };
  },
  // Ergebnis übernehmen: nur das Ergebnis mit Datum merken und das Blatt schließen (alle Fragen beantwortet).
  // 'clear' = alles Nein, 'doctor' = Ja, ärztlich freigegeben, 'see' = Ja, noch abklären.
  'ui.wizardHealthCheck'(ui, args = {}, ctx = {}) {
    if (typeof ctx.now !== 'number') throw new TypeError('ui.wizardHealthCheck: now fehlt');
    const o = openHealthSheet(ui, 'ui.wizardHealthCheck');
    const result = healthResult(o.answers, o.cleared);
    if (!HEALTH_RESULTS.includes(result)) throw new TypeError('ui.wizardHealthCheck: nicht alle Fragen beantwortet');
    const w = sanitizeWizard(ui.wizard);
    const check = result === 'see' ? { clear: false, date: localDay(ctx.now) } : { clear: true, date: localDay(ctx.now), ...(result === 'doctor' ? { doctor: true } : {}) };
    return { ...ui, overlay: null, wizard: sanitizeWizard({ ...w, profile: { ...(w.profile || {}), check } }) };
  },
  // „Check löschen“: das gespeicherte Ergebnis entfernen.
  'ui.wizardHealthDelete'(ui) {
    const w = sanitizeWizard(ui.wizard);
    if (!w.profile || !w.profile.check) return ui;
    const { check, ...rest } = w.profile;
    return { ...ui, wizard: sanitizeWizard({ ...w, profile: rest }) };
  },
  // Plan-Assistent: Tage, Minuten, Ort oder (gemischt) Heim-Tage setzen. Ändern sich die Tage, begrenzt
  // sanitizeWizard die Heim-Tage neu; beim Wechsel auf 'mixed' gilt 1.
  'ui.wizardSet'(ui, args = {}) {
    const w = sanitizeWizard(ui.wizard);
    const field = args.field;
    const value = field === 'location' ? String(args.value) : Number(args.value);
    if (!['days', 'minutes', 'location', 'homeDays', 'homeMinutes'].includes(field)) throw new TypeError('ui.wizardSet: unbekanntes Feld');
    const next = sanitizeWizard({ ...w, [field]: value });
    if (next[field] !== value) throw new TypeError('ui.wizardSet: ungültiger Wert');
    return { ...ui, wizard: next };
  },
  // Seitenwechsel schließt ein offenes Blatt (nur eine Überlagerung, nie über fremden Seiten).
  'ui.navigate'(ui, args) {
    if (!args || typeof args.route !== 'string') throw new TypeError('ui.navigate braucht args.route');
    const route = normalizeRoute(args.route);
    // Verlassen der Übung stoppt den Timer (EXPERIENCE.md „Stiller Timer“).
    const timer = route === ui.route ? ui.timer : null;
    return { ...ui, route, overlay: null, timer };
  },
  // Öffnet ein Blatt: { sheet: 'new-plan' } oder { sheet: 'plan-name', planKind: 'studio'|'home' }.
  'ui.openSheet'(ui, args = {}) {
    const overlay = sanitizeOverlay({ ...args, kind: 'sheet', sheet: args.sheet, planKind: args.planKind ?? 'studio' });
    if (!overlay) throw new TypeError(`ui.openSheet: unbekanntes Blatt ${args.sheet}`);
    return { ...ui, overlay };
  },
  // Öffnet die Erfassung: Route setzen und Entwurf aus args.prefill (berechnet von der Schale über prefill).
  // Gleiche Übung und gleicher Satz: Entwurf bleibt (Neuladen, Rückkehr). Andere Übung: Planungen verworfen.
  // Wechselt die Route, schließt eine Überlagerung; ein Neubefüllen auf derselben Route lässt sie stehen.
  'ui.openEntry'(ui, args = {}) {
    const { exerciseId, setNo } = args;
    if (typeof exerciseId !== 'string' || !exerciseId) throw new TypeError('ui.openEntry braucht exerciseId');
    if (!Number.isInteger(setNo) || setNo < 1) throw new TypeError('ui.openEntry braucht setNo');
    const route = entryRoute(exerciseId);
    const overlay = ui.route === route ? ui.overlay : null;
    const timer = ui.route === route ? ui.timer ?? null : null;
    const cur = ui.entry;
    const p = args.prefill && typeof args.prefill === 'object' ? args.prefill : {};
    // Messart gewechselt (Wdh. ↔ Sek., z. B. aus den Übungs-Einstellungen): Entwurf und Planungen neu.
    const kindOf = (v) => (numOrNull(v.secs) !== null ? 'secs' : numOrNull(v.reps) !== null ? 'reps' : null);
    const switched = Boolean(cur && cur.exerciseId === exerciseId && kindOf(p) && kindOf(cur) && kindOf(p) !== kindOf(cur));
    if (cur && cur.exerciseId === exerciseId && cur.setNo === setNo && !switched) return { ...ui, route, overlay, timer };
    const entry = {
      exerciseId,
      setNo,
      weight: numOrNull(p.weight),
      reps: numOrNull(p.reps),
      secs: numOrNull(p.secs),
      planned: cur && cur.exerciseId === exerciseId && !switched ? cur.planned ?? {} : {},
      editingSetNo: null,
      extraSetNo: cur && cur.exerciseId === exerciseId && cur.extraSetNo === setNo ? setNo : null,
    };
    return { ...ui, route, overlay, timer, entry };
  },
  // Startet den stillen Timer: { kind: 'pause' } zählt hoch, { kind: 'hold', durationSecs } zählt herunter.
  'ui.startTimer'(ui, args = {}, ctx = {}) {
    if (typeof ctx.now !== 'number') throw new TypeError('ui.startTimer: now fehlt');
    const kind = args.kind === 'hold' ? 'hold' : 'pause';
    const timer = sanitizeTimer({ kind, startedAt: ctx.now, durationSecs: Number(args.durationSecs), stoppedAt: null, leadSecs: kind === 'hold' ? HOLD_LEAD_SECS : null });
    if (!timer) throw new TypeError('ui.startTimer: Dauer fehlt');
    return { ...ui, timer };
  },
  // Antippen: Pause endet (verschwindet); Halten bleibt mit gestoppter Zeit stehen („Zeit übernehmen“) –
  // auch nach „Zeit um“, denn die Zeit zählt weiter. Ein gestoppter Halte-Timer verschwindet beim nächsten Antippen.
  'ui.tapTimer'(ui, args = {}, ctx = {}) {
    const t = ui.timer;
    if (!t) return ui;
    if (t.kind === 'pause' || t.stoppedAt !== null) return { ...ui, timer: null };
    // Doppeltipp auf „Halten starten“ darf den Halte-Timer nicht gleich wieder stoppen (AD-15)
    if (typeof ctx.now === 'number' && ctx.now - t.startedAt < 800) return ui;
    // Tipp im Vorlauf bricht das Halten ab (es wurde noch nichts gehalten).
    const st = typeof ctx.now === 'number' ? timerState(t, ctx.now) : null;
    if (st && st.lead) return { ...ui, timer: null };
    return { ...ui, timer: { ...t, stoppedAt: ctx.now } };
  },
  'ui.stopTimer'(ui) {
    return ui.timer ? { ...ui, timer: null } : ui;
  },
  // „Zeit übernehmen“: die gehaltene Zeit (Dauer plus Überzeit) als Sekunden des Satzes, Timer schließen.
  'ui.takeTime'(ui, args = {}, ctx = {}) {
    const entry = requireEntry(ui, 'ui.takeTime');
    const state = timerState(ui.timer, ctx.now);
    if (!state || state.kind !== 'hold') throw new Error('ui.takeTime: kein Halte-Timer');
    return { ...ui, timer: null, entry: { ...entry, secs: Math.min(state.elapsed, 600) } }; // höchstens GOAL_LIMITS.secs
  },
  // Gewicht +/− nach Gewichtsleiter (AD-13): args { dir: ±1, ladder } – die Leiter reicht die Schale herein.
  // Wirkt auf das aktive Wertepaar (Blatt „Satz ändern“, vorgeplanter Satz oder aktueller Entwurf).
  'ui.adjustWeight'(ui, args = {}) {
    const dir = Number(args.dir);
    if (dir !== 1 && dir !== -1) throw new TypeError('ui.adjustWeight braucht dir ±1');
    const cur = editorValues(ui, 'ui.adjustWeight');
    const optional = args.optional === true;
    if (optional && dir < 0) {
      // Wahlweises Zusatzgewicht: unter der kleinsten Stufe kommt direkt „ohne Gewicht“, nie 0 kg.
      const steps = (Array.isArray(args.ladder) ? args.ladder : []).filter((w) => numOrNull(w) !== null && w > 0);
      if (cur.weight === null || cur.weight === 0 || (steps.length && cur.weight <= Math.min(...steps))) return withEditorValues(ui, { weight: null });
    }
    const next = stepWeight(args.ladder, cur.weight, dir, args.step === 'kg1' ? 'kg1' : 'ladder');
    return withEditorValues(ui, { weight: optional && next === 0 ? null : next });
  },
  // „Ohne Gewicht“ in der Zifferntastatur (nur bei wahlweisem Zusatzgewicht): Feld leeren, Tastatur schließen.
  'ui.noWeight'(ui) {
    requireKeypad(ui, 'ui.noWeight');
    const next = withEditorValues(ui, { weight: null });
    return { ...next, overlay: next.overlay.under ?? null };
  },
  // Gewicht direkt setzen (Zifferntastatur „OK“).
  'ui.setWeight'(ui, args = {}) {
    editorValues(ui, 'ui.setWeight');
    const w = args.weight;
    if (typeof w !== 'number' || !Number.isFinite(w) || w < 0) throw new TypeError('ui.setWeight: Gewicht ungültig');
    return withEditorValues(ui, { weight: round2(w) });
  },
  // Öffnet die Zifferntastatur mit leerer Anzeige.
  'ui.openKeypad'(ui, args = {}) {
    const under = ui.overlay && ui.overlay.kind === 'sheet' ? ui.overlay : null;
    const overlay = sanitizeKeypad({ target: args.target ?? 'entry-weight', buffer: '', exerciseId: args.exerciseId, under });
    if (!overlay) throw new TypeError(`ui.openKeypad: unbekanntes Ziel ${args.target}`);
    if (overlay.target === 'entry-weight') editorValues(ui, 'ui.openKeypad');
    return { ...ui, overlay };
  },
  'ui.keypadKey'(ui, args = {}) {
    const o = requireKeypad(ui, 'ui.keypadKey');
    const buffer = keypadAppend(o.buffer, String(args.key ?? ''));
    return { ...ui, overlay: { ...o, buffer, error: false } };
  },
  'ui.keypadDelete'(ui) {
    const o = requireKeypad(ui, 'ui.keypadDelete');
    return { ...ui, overlay: { ...o, buffer: o.buffer.slice(0, -1), error: false } };
  },
  // Leere oder ungültige Eingabe bei „OK“: Rand gestrichelt, Tastatur bleibt offen.
  'ui.flagKeypadError'(ui) {
    const o = requireKeypad(ui, 'ui.flagKeypadError');
    return { ...ui, overlay: { ...o, error: true } };
  },
  // Wiederholungen ±delta (Einerschritte), nie unter 0.
  'ui.adjustReps'(ui, args) {
    const cur = editorValues(ui, 'ui.adjustReps');
    return withEditorValues(ui, { reps: Math.max(0, Math.round((cur.reps ?? 0) + deltaOf(args, 'ui.adjustReps'))) });
  },
  // Sekunden ±delta (5er-Schritte), nie unter 0.
  'ui.adjustSecs'(ui, args) {
    const cur = editorValues(ui, 'ui.adjustSecs');
    const next = withEditorValues(ui, { secs: Math.max(0, Math.round((cur.secs ?? 0) + deltaOf(args, 'ui.adjustSecs'))) });
    // Eigene Korrektur nach dem Stoppen hat Vorrang vor der gemessenen Zeit
    const t = next.timer;
    return t && t.kind === 'hold' && typeof t.stoppedAt === 'number' ? { ...next, timer: null } : next;
  },
  // Offene Kachel antippen: diesen Satz vorab planen (Story 2.5). Tipp auf „jetzt“ beendet das Planen.
  'ui.planSet'(ui, args = {}) {
    const entry = requireEntry(ui, 'ui.planSet');
    const n = Number(args.setNo);
    if (!Number.isInteger(n) || n < entry.setNo) throw new TypeError('ui.planSet: Satz ungültig');
    if (n === entry.setNo) return { ...ui, entry: { ...entry, editingSetNo: null } };
    return { ...ui, entry: { ...entry, editingSetNo: n } };
  },
  // „Übernehmen ✓“: zurück zum aktuellen Satz.
  'ui.endPlanning'(ui) {
    const entry = requireEntry(ui, 'ui.endPlanning');
    return { ...ui, entry: { ...entry, editingSetNo: null } };
  },
  // Geplante Sätze verwerfen (nach deleteSet, AD-5).
  'ui.clearPlanned'(ui) {
    if (!ui.entry) return ui;
    return { ...ui, entry: { ...ui.entry, planned: {}, editingSetNo: null } };
  },
  // „+ Satz“: ein Extra-Satz nur für dieses Training (args.setNo = nächste Satznummer, höchstens 5 Kacheln).
  'ui.addExtraSet'(ui, args = {}) {
    const entry = requireEntry(ui, 'ui.addExtraSet');
    const n = Number(args.setNo);
    if (!Number.isInteger(n) || n !== entry.setNo || n >= MAX_TILES + 1) throw new TypeError('ui.addExtraSet: Satz ungültig');
    return { ...ui, entry: { ...entry, extraSetNo: n, editingSetNo: null } };
  },
  // Blatt „Satz x ändern“ mit den gespeicherten Werten (von der Schale gelesen).
  'ui.openEditSet'(ui, args = {}) {
    const sheet = sanitizeSheet({ ...args, kind: 'sheet', sheet: 'edit-set' });
    if (!sheet) throw new TypeError('ui.openEditSet: Angaben fehlen');
    return { ...ui, overlay: sheet };
  },
  // Bestätigungsdialog öffnen: { dialog, anchorY, flip, … }; ein offenes Blatt bleibt darunter.
  'ui.openDialog'(ui, args = {}) {
    const o = ui.overlay;
    const under = o && o.kind === 'sheet' ? o : null;
    const dialog = sanitizeDialog({ ...args, kind: 'dialog', under });
    if (!dialog) throw new TypeError('ui.openDialog: unbekannter Dialog');
    return { ...ui, overlay: dialog };
  },
  // Bestätigung nach dem Speichern: { setNo, weight, reps, secs } des gespeicherten Satzes.
  'ui.showToast'(ui, args = {}) {
    if (!Number.isInteger(args.setNo) || args.setNo < 1) throw new TypeError('ui.showToast braucht setNo');
    return {
      ...ui,
      overlay: {
        kind: 'toast',
        setNo: args.setNo,
        weight: numOrNull(args.weight),
        reps: numOrNull(args.reps),
        secs: numOrNull(args.secs),
        suggestion: sanitizeSuggestion(args.suggestion),
      },
    };
  },
  // Abfrage „Vier Wochen Hinhören“ nach dem Messsatz (statt der Bestätigung): Werte des Satzes, seine Kennung
  // und ggf. der Vorschlag fürs nächste Mal. Schließt nicht von selbst; überlebt kein Neuladen (restoreUi).
  'ui.showReserve'(ui, args = {}) {
    if (!Number.isInteger(args.setNo) || args.setNo < 1) throw new TypeError('ui.showReserve braucht setNo');
    if (typeof args.trainingId !== 'string' || !args.trainingId || typeof args.setId !== 'string' || !args.setId) {
      throw new TypeError('ui.showReserve braucht trainingId und setId');
    }
    return {
      ...ui,
      overlay: {
        kind: 'reserve',
        setNo: args.setNo,
        trainingId: args.trainingId,
        setId: args.setId,
        weight: numOrNull(args.weight),
        reps: numOrNull(args.reps),
        secs: numOrNull(args.secs),
        suggestion: sanitizeSuggestion(args.suggestion),
      },
    };
  },
  // Übung für „Vier Wochen Hinhören“ an/aus; höchstens zwei, eine dritte ersetzt die zuerst gewählte.
  'ui.toggleReservePick'(ui, args = {}) {
    const id = args.exerciseId;
    if (typeof id !== 'string' || !id) throw new TypeError('ui.toggleReservePick braucht exerciseId');
    const cur = sanitizeReservePick(ui.reservePick);
    const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id].slice(-2);
    return { ...ui, reservePick: next };
  },
  // Nach dem Start der Messung: Auswahl leeren.
  'ui.clearReservePick'(ui) {
    return ui.reservePick && ui.reservePick.length ? { ...ui, reservePick: [] } : ui;
  },
  // Schließt die oberste Überlagerung; lag die Tastatur oder ein Dialog über einem Blatt, bleibt das Blatt.
  'ui.closeOverlay'(ui) {
    const o = ui.overlay;
    return { ...ui, overlay: o && o.under ? o.under : null };
  },
  // Nach Trainingsende: Entwurf, Planungen und Timer verwerfen (AD-5).
  'ui.resetTraining'(ui) {
    return { ...ui, entry: null, timer: null, overlay: null };
  },
  // Schließt alle Überlagerungen.
  'ui.closeAll'(ui) {
    return { ...ui, overlay: null };
  },
  // Blatt „Ziel“: Sätze 1–5, Ziel-Wdh. 1–30 bzw. Sekunden 5–600 (Schritt 5).
  'ui.adjustGoal'(ui, args = {}) {
    const o = ui.overlay;
    if (!o || o.sheet !== 'goal') throw new Error('ui.adjustGoal: kein Ziel-Blatt offen');
    const delta = deltaOf(args, 'ui.adjustGoal');
    if (args.field === 'sets') return { ...ui, overlay: { ...o, sets: Math.min(5, Math.max(1, o.sets + Math.sign(delta))) } };
    const step = o.mode === 'secs' ? SECS_STEP : 1;
    const [min, max] = o.mode === 'secs' ? [5, 600] : [1, 30];
    return { ...ui, overlay: { ...o, target: Math.min(max, Math.max(min, o.target + Math.sign(delta) * step)) } };
  },
  // Leerer Name im Namens-Blatt: Rand gestrichelt, Blatt bleibt offen.
  'ui.flagNameError'(ui) {
    const o = ui.overlay;
    if (!o || o.kind !== 'sheet' || (o.sheet !== 'plan-name' && o.sheet !== 'rename')) throw new Error('ui.flagNameError: kein Namens-Blatt offen');
    return { ...ui, overlay: { ...o, error: true } };
  },
});
