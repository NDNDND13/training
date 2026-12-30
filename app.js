// Start der App: Katalog und Store laden, Route bestimmen, zeichnen, Klicks an store.dispatch weitergeben.

import { createStore, indexedDbAdapter } from './shell/store.js';
import { loadCatalog } from './shell/catalog.js';
import { now, newId } from './shell/clock.js';
import { actions } from './domain/actions.js';
import { uiActions, normalizeRoute, parseRoute, planRoute, balanceRoute, homeEditRoute, editSheetOf, screenKey, acceptsInput, sanitizeVoiceName, BACKUP_ROUTE, PLANS_ROUTE, COACH_ROUTE, TRAINING_ROUTE, HISTORY_ROUTE, DEFAULT_ROUTE } from './domain/ui-state.js';
import { prefill, nextSetNo, entryState } from './domain/entry.js';
import { runningTraining, isEmptyTraining, autoEndedEmpty } from './domain/training.js';
import { suggestion, goalSuggestion } from './domain/progress.js';
import { findExercise, hasWeight, exerciseSettings, weightMode } from './domain/exercises.js';
import { parseKg } from './ui/format.js';
import { renderApp, renderBlocked } from './ui/render.js';
import { syncStage, stopStage, toggleStageFrame } from './ui/pictogram.js';
import { syncTimer } from './ui/timer.js';
import { createWakeLock } from './shell/wakelock.js';
import { createSpeech } from './shell/speech.js';
import { timerState } from './domain/timer.js';
import { findProgram, buildCues, cuesBetween, sessionElapsed, sessionTimeline, stateAt, jumpCue, finishCue, circuitEnd } from './domain/coach.js';
import { corePlanOutcome } from './domain/core-plan.js';
import { coachView } from './ui/screens/coach.js';
import { adoptionArgs } from './ui/screens/plan-wizard.js';
import { shareOrDownload, pickFileText } from './shell/backup-file.js';
import { makeBackup, backupFileName, parseBackup } from './domain/backup.js';
import { afterSetOverlay, reserveArgsFromDataset } from './domain/reserve.js';

// Dauer der Bestätigung nach „Satz fertig ✓“.
const TOAST_MS = 1500;
const TOAST_HINT_MS = 3500;

const root = document.getElementById('app');
let store = null;
let catalog = [];

// Scrollposition je Route (AD-15).
const scrollByRoute = new Map();
let renderedRoute = null;
const wake = createWakeLock();
const speech = createSpeech();
// Schutz vor Fehltipps: Zeitpunkt des letzten Bildschirmwechsels (performance.now, nur für die Sperre).
let renderedScreen = null;
let screenChangedAt = -Infinity;

function render() {
  const { data, ui, saveFailed } = store.getState();
  if (renderedRoute !== null) scrollByRoute.set(renderedRoute, window.scrollY);
  // Ein Blatt, das offen bleibt (z. B. Gesundheits-Check: Antwort angetippt), behält seine Scroll-Lage.
  const sheetTop = root.querySelector('.sheet')?.scrollTop ?? 0;
  speech.setPreferred(ui.coachVoiceName ?? null); // gemerkte Stimme, sonst automatisch die beste
  root.innerHTML = renderApp({ data, ui, saveFailed, catalog, now: now(), voices: speech.voices(), speechSupported: speech.supported });
  // Lage des Bestätigungsdialogs über CSSOM setzen (die Sicherheitsregel CSP verbietet Inline-Styles).
  for (const el of root.querySelectorAll('[data-top]')) el.style.top = `${Number(el.dataset.top)}px`;
  if (location.hash !== ui.route) history.replaceState(null, '', ui.route);
  window.scrollTo(0, scrollByRoute.get(ui.route) ?? 0);
  renderedRoute = ui.route;
  // Fertig-Bildschirm des Coachs gilt als neuer Bildschirm (Doppeltipp auf „Vor“ trifft nicht „Fertig“).
  const coachDone = parseRoute(ui.route).screen === 'coach-lauf' && Boolean(coachView(ui, now())?.done);
  const key = `${screenKey(ui)}${coachDone ? '|fertig' : ''}`;
  const sheet = key === renderedScreen ? root.querySelector('.sheet') : null;
  if (sheet && sheetTop) sheet.scrollTop = sheetTop;
  if (key !== renderedScreen) {
    renderedScreen = key;
    screenChangedAt = performance.now();
  }
  focusNameField();
  const onCoach = parseRoute(ui.route).screen === 'coach-lauf';
  const covered = onCoach ? Boolean(ui.overlay || (ui.coach && ui.coach.pausedAt !== null)) : Boolean(ui.timer || ui.overlay);
  syncStage(root, catalog, { covered }); // Piktogramm-Animation nur auf der Erfassung, nie verdeckt
  syncTimer(root, now); // Timer-Ziffern zählen in ihrem eigenen Element
  // „Bleibt an“ wirkt, solange ein Training läuft (AD-9).
  // Coach-Einheit läuft: Bildschirm immer an (Wake Lock), sonst wie eingestellt.
  const coachRunning = onCoach && ui.coach && ui.coach.pausedAt === null && !(coachView(ui, now()) || { done: true }).done;
  wake.set(coachRunning ? 'always' : runningTraining(data) && data.settings.wakeMode === 'on' ? 'on' : 'auto');
  // Breite von Fortschrittsbalken über CSSOM (CSP ohne Inline-Styles)
  for (const el of root.querySelectorAll('[data-p]')) el.style.width = `${Number(el.dataset.p) / 10}%`;
  syncCoach();
}

// Das Namens-Blatt bekommt sofort den Fokus, damit die Tastatur erscheint.
function focusNameField() {
  const field = root.querySelector('#plan-name, #note-field');
  if (field && document.activeElement !== field) {
    try {
      field.focus({ preventScroll: true });
    } catch {
      field.focus();
    }
  }
}

function requestPersistentStorage() {
  try {
    const p = navigator.storage && navigator.storage.persist && navigator.storage.persist();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch {
    // Ergebnis und Fehler werden bewusst ignoriert (AD-9).
  }
}

// Navigieren immer mit den aktuellen Daten normalisiert (fehlender Plan → Pläne-Seite).
// Die Erfassung wird über ui.openEntry geöffnet, damit der Entwurf vorbelegt ist.
function navigate(route) {
  const normalized = normalizeRoute(route, store.getState().data);
  const parsed = parseRoute(normalized);
  if (parsed.screen === 'entry') return openEntry(parsed.exerciseId);
  return store.dispatch('ui.navigate', { route: normalized });
}

// Erfassung öffnen bzw. den nächsten Satz vorbelegen (prefill ist die einzige Vorbelegung, AD-5).
function openEntry(exerciseId) {
  const { data, ui } = store.getState();
  const setNo = nextSetNo(data, exerciseId);
  return store.dispatch('ui.openEntry', { exerciseId, setNo, prefill: prefill(data, ui, exerciseId, setNo, catalog) });
}

// Gewicht erhöhen bzw. senken; gibt es dafür nichts, ggf. das Ziel erhöhen (ohne Gewicht, Halten).
function nextTimeHint(data, trainingId, exerciseId, mode) {
  const weight = suggestion(data, trainingId, exerciseId, catalog);
  if (weight) return weight;
  const goal = goalSuggestion(data, trainingId, exerciseId, catalog);
  return goal ? { ...goal, mode } : null;
}

// „Satz fertig ✓“: saveSet → Bestätigung → nächsten Satz vorbelegen → nach 1,5 s Bestätigung schließen.
// Während die Bestätigung offen ist, wird der Knopf ignoriert (AD-15).
let saving = false;
let toastTimer = null;
async function saveCurrentSet() {
  let { data, ui } = store.getState();
  if (saving || (ui.overlay && (ui.overlay.kind === 'toast' || ui.overlay.kind === 'reserve'))) return;
  let draft = ui.entry;
  const parsed = parseRoute(ui.route);
  if (!draft || parsed.screen !== 'entry' || draft.exerciseId !== parsed.exerciseId) return;
  const { training, goal, setNo, allDone } = entryState(data, draft.exerciseId, catalog, draft);
  if (!training || allDone || draft.setNo !== setNo) return;
  const wmode = weightMode(data, catalog, draft.exerciseId);
  if (wmode === 'required' && draft.weight === null) return;
  // Halteübung: Wurde der Halte-Timer gestoppt, zählt die gehaltene Zeit (auch ohne „Zeit übernehmen“).
  // Werden die Sekunden danach mit +/− geändert, verwirft ui.adjustSecs den gestoppten Timer.
  const hold = ui.timer && ui.timer.kind === 'hold' ? timerState(ui.timer, now()) : null;
  if (goal.mode === 'secs' && hold && hold.stopped) {
    await store.dispatch('ui.takeTime');
    ({ data, ui } = store.getState());
    draft = ui.entry;
  }
  const set = {
    weight: wmode === 'none' ? null : draft.weight,
    reps: goal.mode === 'secs' ? null : draft.reps,
    secs: goal.mode === 'secs' ? draft.secs : null,
  };
  saving = true;
  try {
    const setId = newId();
    const ok = await store.dispatch('saveSet', { id: setId, trainingId: training.id, exerciseId: draft.exerciseId, setNo, ...set });
    if (!ok) return;
    // Nach dem Satz mit der Nummer der Ziel-Sätze: Vorschlag fürs nächste Mal (AD-14).
    const hint = setNo === goal.sets ? nextTimeHint(store.getState().data, training.id, draft.exerciseId, goal.mode) : null;
    // „Vier Wochen Hinhören“: Am Messsatz kommt statt Bestätigung und Timer die Abfrage +0 … +5 (ohne Auto-Schließen).
    const next = afterSetOverlay({ data: store.getState().data, trainingId: training.id, exerciseId: draft.exerciseId, setNo, setId, set, hint, catalog, now: now() });
    if (next.action === 'ui.showReserve') {
      clearTimeout(toastTimer);
      toastTimer = null;
      await store.dispatch('ui.showReserve', next.args);
      await openEntry(draft.exerciseId);
      await store.dispatch('ui.stopTimer');
      return;
    }
    await store.dispatch('ui.showToast', next.args);
    await openEntry(draft.exerciseId);
    // Pause startet automatisch, außer nach dem letzten Ziel-Satz (Story 2.4).
    const after = store.getState();
    if (!entryState(after.data, draft.exerciseId, catalog, after.ui.entry).allDone) await store.dispatch('ui.startTimer', { kind: 'pause' });
    else await store.dispatch('ui.stopTimer');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastTimer = null;
      const overlay = store.getState().ui.overlay;
      if (overlay && overlay.kind === 'toast') store.dispatch('ui.closeOverlay').catch(console.error);
    }, hint ? TOAST_HINT_MS : TOAST_MS);
  } finally {
    saving = false;
  }
}

// Namens-Blatt bestätigen: Wert erst jetzt lesen (ungesteuertes Feld, AD-15).
let submitting = false;
async function submitPlanName(kind) {
  if (submitting) return; // Doppeltipp legt keinen zweiten Plan an.
  const field = root.querySelector('#plan-name');
  const name = field ? field.value.trim() : '';
  if (!name) {
    await store.dispatch('ui.flagNameError');
    return;
  }
  submitting = true;
  try {
    const planKind = kind === 'home' ? 'home' : 'studio';
    const id = newId();
    const ok = await store.dispatch('createPlan', { id, kind: planKind, name });
    if (ok) await navigate(planKind === 'studio' ? planRoute(id) : homeEditRoute(id));
  } finally {
    submitting = false;
  }
}

// Plan-Karte: Training starten (ID aus der Schale) und Checkliste öffnen. Doppeltipp startet nichts doppelt.
let starting = false;
async function startTraining(planId) {
  if (starting) return;
  starting = true;
  try {
    const ok = await store.dispatch('startTraining', { id: newId(), planId });
    if (ok) await navigate(TRAINING_ROUTE);
  } finally {
    starting = false;
  }
}

// Auto-Ende prüfen (AD-12), dann die Route mit den aktuellen Daten prüfen:
// Checkliste oder Erfassung ohne laufendes Training führen zum Start.
async function reconcileAndCheckRoute(preferredRoute) {
  const before = store.getState().data;
  await store.dispatch('reconcileTrainings');
  const { data, ui } = store.getState();
  const route = normalizeRoute(preferredRoute ?? ui.route, data);
  if (route !== ui.route) await store.dispatch('ui.navigate', { route });
  // Gerade ohne Satz automatisch beendet: einmal fragen, ob es gelöscht werden soll.
  const empty = autoEndedEmpty(before, data);
  if (empty) await openDialog({ dialog: 'empty-training', trainingId: empty.id }, null);
}

function onVisibilityChange() {
  if (document.visibilityState !== 'visible') {
    stopStage();
    // Coach: läuft weiter wie mit einem echten Trainer (der Zeitplan hängt an der Uhr). Nur die laufende
    // Ansage endet; verpasste Ansagen werden beim Zurückkommen nicht nachgeholt. Anhalten nur mit „Pause“.
    if (store.getState().ui.coach) speech.stop();
    return;
  }
  reconcileAndCheckRoute().catch(console.error);
}

// Übung des Gewichtsfelds: Satz-Blatt im Bearbeiten-Modus, sonst die offene Erfassung.
function weightExerciseId(ui) {
  const sheet = editSheetOf(ui);
  if (sheet && sheet.exerciseId) return sheet.exerciseId;
  return ui.entry ? ui.entry.exerciseId : null;
}

function adjustWeight(args) {
  const exerciseId = weightExerciseId(store.getState().ui);
  if (!exerciseId) return false;
  const { data } = store.getState();
  const { ladder, step } = exerciseSettings(data, catalog, exerciseId);
  // Wahlweises Zusatzgewicht: „−“ unter 0 kg führt zurück zu „ohne Gewicht“.
  const optional = weightMode(data, catalog, exerciseId) === 'optional';
  return store.dispatch('ui.adjustWeight', { dir: Number(args.dir), ladder, step, optional });
}

// „OK“ der Zifferntastatur: gültiger Wert → Stufe lernen (addLadderStep) und ins Feld; sonst Rand gestrichelt.
async function keypadOk() {
  const { ui } = store.getState();
  const o = ui.overlay;
  if (!o || o.kind !== 'keypad') return;
  // Einmal auf 0,25 kg runden (wie die Gewichtsleiter, AD-13); 0 kg ist ungültig.
  const parsed = parseKg(o.buffer);
  const weight = parsed === null ? null : Math.round(parsed * 4) / 4;
  if (weight === null || weight <= 0) {
    await store.dispatch('ui.flagKeypadError');
    return;
  }
  if (o.target === 'ladder' && o.exerciseId) {
    await store.dispatch('addLadderStep', { exerciseId: o.exerciseId, weight });
    await store.dispatch('ui.closeOverlay');
    return;
  }
  const exerciseId = weightExerciseId(ui);
  if (o.target === 'entry-weight' && exerciseId) {
    await store.dispatch('addLadderStep', { exerciseId, weight });
    await store.dispatch('ui.setWeight', { weight });
    await store.dispatch('ui.closeOverlay');
  }
}

// Timer-Knopf und „Halten starten“: Halteübung (Modus Sekunden) zählt vom eingestellten Sekundenwert
// (sonst Ziel-Zeit) herunter, sonst Pause hoch.
function startTimerManually() {
  const { data, ui } = store.getState();
  if (!ui.entry) return false;
  const { goal } = entryState(data, ui.entry.exerciseId, catalog);
  if (goal.mode === 'secs') return store.dispatch('ui.startTimer', { kind: 'hold', durationSecs: ui.entry.secs > 0 ? ui.entry.secs : goal.target });
  return store.dispatch('ui.startTimer', { kind: 'pause' });
}

// Gespeicherte Kachel antippen: Blatt „Satz x ändern“ mit den gespeicherten Werten – im laufenden Training
// (Erfassung) oder mit trainingId im Bearbeiten-Modus des Trainingstags (beendetes Training, FR-15).
function openEditSet(args) {
  const { data, ui } = store.getState();
  let training = null;
  let exerciseId = null;
  if (args.trainingId) {
    training = data.trainings.find((t) => t.id === args.trainingId) ?? null;
    exerciseId = args.exerciseId ?? null;
  } else if (ui.entry) {
    training = entryState(data, ui.entry.exerciseId, catalog, ui.entry).training;
    exerciseId = ui.entry.exerciseId;
  }
  const n = Number(args.setNo);
  const set = training && exerciseId ? training.sets.filter((x) => x.exerciseId === exerciseId)[n - 1] : null;
  if (!set || (args.setId && set.id !== args.setId)) return false;
  return store.dispatch('ui.openEditSet', {
    setId: set.id,
    setNo: n,
    weighted: set.weight !== null || weightMode(data, catalog, exerciseId) === 'optional',
    mode: set.secs !== null ? 'secs' : 'reps',
    weight: set.weight,
    reps: set.reps,
    secs: set.secs,
    ...(args.trainingId ? { trainingId: training.id, exerciseId } : {}),
  });
}

// Training des offenen Satz-Blatts: im Bearbeiten-Modus das genannte, sonst das laufende.
function editTraining(data, sheet) {
  if (sheet && sheet.trainingId) return data.trainings.find((t) => t.id === sheet.trainingId) ?? null;
  return runningTraining(data);
}

async function saveEditSet() {
  const { data, ui } = store.getState();
  const o = ui.overlay;
  if (!o || o.sheet !== 'edit-set') return;
  const training = editTraining(data, o);
  if (!training) return;
  const ok = await store.dispatch('updateSet', { trainingId: training.id, setId: o.setId, weight: o.weight, reps: o.reps, secs: o.secs });
  if (ok) await store.dispatch('ui.closeAll');
}

// Bestätigungsdialog öffnen: sicherer Knopf an der Tipp-Position (Doppeltipp-Schutz).
function openDialog(args, event) {
  const h = window.innerHeight || 800;
  const y = event && typeof event.clientY === 'number' && event.clientY > 0 ? event.clientY : h / 2;
  const flip = y > h / 2;
  const anchorY = Math.min(Math.max(y, 60), h - 60);
  const params = {};
  for (const [k, v] of Object.entries(args)) params[k] = /^\d+$/.test(v) && !k.endsWith('Id') ? Number(v) : v;
  return store.dispatch('ui.openDialog', { ...params, anchorY, flip });
}

// Zerstörende Wahl im Dialog; je Dialog eine Funktion (spätere Stories ergänzen CONFIRMS).
const CONFIRMS = {
  async 'coach-stop'(o, args = {}) {
    speech.stop();
    // Plan-Einheit vorzeitig beendet, Nik zählt sie trotzdem (zweiter Knopf im Dialog).
    if (args.choice === 'extra') await countPlanSession(store.getState().ui.coach);
    await store.dispatch('ui.closeAll');
    await store.dispatch('ui.coachStop');
  },
  async 'core-restart'() {
    await store.dispatch('corePlanRestart');
    await store.dispatch('ui.closeAll');
  },
  async 'core-step-back'() {
    await store.dispatch('corePlanStepBack');
    await store.dispatch('ui.closeAll');
  },
  async 'replace-data'() {
    const text = pendingBackupText;
    pendingBackupText = null;
    await store.dispatch('ui.closeAll');
    if (!text) return;
    const ok = await store.dispatch('replaceData', { text });
    if (ok) {
      await store.dispatch('ui.resetTraining');
      await reconcileAndCheckRoute(BACKUP_ROUTE);
      await store.dispatch('ui.openSheet', { sheet: 'message', title: 'Sicherung geladen', text: 'Ihre Daten wurden aus der Sicherung übernommen.' });
    }
  },
  async 'remove-step'(o) {
    await store.dispatch('removeLadderStep', { exerciseId: o.exerciseId, weight: Number(o.weight) });
    await store.dispatch('ui.closeAll');
  },
  async 'remove-exercise'(o) {
    await store.dispatch('removePlanExercise', { planId: o.planId, exerciseId: o.exerciseId });
    await store.dispatch('ui.closeAll');
  },
  async 'delete-plan'(o) {
    const ok = await store.dispatch('deletePlan', { planId: o.planId });
    await store.dispatch('ui.closeAll');
    if (ok) await navigate(PLANS_ROUTE);
  },
  async 'end-training'() {
    const training = runningTraining(store.getState().data);
    await store.dispatch('ui.closeAll');
    if (!training) return;
    if (isEmptyTraining(training)) {
      const gone = await store.dispatch('discardTraining', { trainingId: training.id });
      if (gone) {
        await store.dispatch('ui.resetTraining');
        await navigate(DEFAULT_ROUTE);
      }
      return;
    }
    const ok = await store.dispatch('endTraining', { trainingId: training.id });
    if (!ok) return;
    await store.dispatch('ui.resetTraining');
    await navigate(balanceRoute(training.id));
  },
  async 'reserve-end'(o) {
    await store.dispatch('endReserveRun', { id: o.runId });
    await store.dispatch('ui.closeAll');
  },
  async 'delete-set'(o) {
    const { data, ui } = store.getState();
    const training = editTraining(data, o.under);
    if (!training) return;
    const ok = await store.dispatch('deleteSet', { trainingId: training.id, setId: o.setId });
    await store.dispatch('ui.closeAll');
    if (ok && training.endedAt === null) {
      await store.dispatch('ui.clearPlanned');
      if (ui.entry) await openEntry(ui.entry.exerciseId);
    }
  },
  async 'empty-training'(o) {
    await store.dispatch('deleteTraining', { trainingId: o.trainingId });
    await store.dispatch('ui.closeAll');
  },
  async 'delete-training'(o) {
    const ok = await store.dispatch('deleteTraining', { trainingId: o.trainingId });
    await store.dispatch('ui.closeAll');
    if (ok) await navigate(HISTORY_ROUTE);
  },
};

// „Vier Wochen starten“ mit den zwei gewählten Übungen; danach die Auswahl leeren. Doppeltipp startet nichts doppelt.
let startingReserve = false;
async function startReserveRun() {
  if (startingReserve) return;
  startingReserve = true;
  try {
    const picked = store.getState().ui.reservePick || [];
    const ok = await store.dispatch('startReserveRun', { id: newId(), exerciseIds: [...picked] });
    if (ok) await store.dispatch('ui.clearReservePick');
  } finally {
    startingReserve = false;
  }
}

// Auswahl „+ Übung für heute“ (FR-6a): Übung ins laufende Training holen, dann gleich erfassen.
async function addTodayExercise(exerciseId) {
  const ok = await store.dispatch('addTrainingExercise', { exerciseId });
  if (ok) await openEntry(exerciseId);
}

// „Weitertrainieren“ im Trainingstag (FR-30): ohne Rückfrage; danach öffnet sich die Checkliste.
async function reopenTraining(trainingId) {
  const ok = await store.dispatch('reopenTraining', { trainingId });
  if (!ok) return;
  await store.dispatch('ui.resetTraining');
  await navigate(TRAINING_ROUTE);
}

async function confirmDialog(args = {}) {
  const o = store.getState().ui.overlay;
  if (!o || o.kind !== 'dialog' || !Object.hasOwn(CONFIRMS, o.dialog)) return;
  await CONFIRMS[o.dialog](o, args);
}

// Geräte-Notiz speichern: Feld erst jetzt lesen (AD-15).
async function submitNote() {
  const o = store.getState().ui.overlay;
  if (!o || o.sheet !== 'note') return;
  const field = root.querySelector('#note-field');
  const ok = await store.dispatch('setNote', { exerciseId: o.exerciseId, note: field ? field.value : '' });
  if (ok) await store.dispatch('ui.closeAll');
}

// Umbenennen: Feld erst jetzt lesen (AD-15); leer → Rand gestrichelt.
async function submitRename() {
  const o = store.getState().ui.overlay;
  if (!o || o.sheet !== 'rename') return;
  const field = root.querySelector('#plan-name');
  const name = field ? field.value.trim() : '';
  if (!name) return store.dispatch('ui.flagNameError');
  const ok = await store.dispatch('renamePlan', { planId: o.planId, name });
  if (ok) await store.dispatch('ui.closeAll');
}

// Blatt „Ziel“ mit den aktuellen Einstellungen öffnen bzw. speichern.
function openGoal(args) {
  const { sets, target, mode } = exerciseSettings(store.getState().data, catalog, args.exerciseId);
  return store.dispatch('ui.openSheet', { sheet: 'goal', exerciseId: args.exerciseId, sets, target, mode });
}

async function saveGoal() {
  const o = store.getState().ui.overlay;
  if (!o || o.sheet !== 'goal') return;
  const ok = await store.dispatch('setGoal', { exerciseId: o.exerciseId, sets: o.sets, target: o.target, mode: o.mode });
  if (ok) await store.dispatch('ui.closeAll');
}

// Übungs-Einstellungen: Ziel direkt ändern (gilt sofort, Grenzen wie im Blatt „Ziel“).
function adjustGoalDirect(args) {
  const s = exerciseSettings(store.getState().data, catalog, args.exerciseId);
  const dir = Math.sign(Number(args.delta));
  if (args.field === 'sets') return store.dispatch('setGoal', { exerciseId: args.exerciseId, sets: Math.min(5, Math.max(1, s.sets + dir)) });
  const [min, max, step] = s.mode === 'secs' ? [5, 600, 5] : [1, 30, 1];
  return store.dispatch('setGoal', { exerciseId: args.exerciseId, target: Math.min(max, Math.max(min, s.target + dir * step)) });
}

// „Gemessen in“: Wechsel setzt das Ziel auf 10 Wdh. bzw. 60 Sek.
function setMode(args) {
  const s = exerciseSettings(store.getState().data, catalog, args.exerciseId);
  if (s.mode === args.mode) return false;
  return store.dispatch('setGoal', { exerciseId: args.exerciseId, mode: args.mode, target: args.mode === 'secs' ? 60 : 10 });
}

// „Jetzt sichern“ (AD-9): Datei synchron im Klick erzeugen, dann sofort teilen bzw. herunterladen.
// lastBackupAt nur bei Erfolg; Abbrechen setzt nichts.
let backingUp = false;
function saveBackup() {
  if (backingUp) return Promise.resolve(false);
  const t = now();
  const text = JSON.stringify(makeBackup(store.getState().data, t), null, 1);
  backingUp = true;
  return shareOrDownload(text, backupFileName(t))
    .then((result) => {
      if (result === 'shared' || result === 'downloaded') return store.dispatch('markBackedUp');
      if (result === 'failed') {
        return store.dispatch('ui.openSheet', { sheet: 'message', title: 'Nicht gesichert', text: 'Das Sichern hat nicht geklappt. Bitte versuchen Sie es noch einmal.' });
      }
      return false;
    })
    .finally(() => {
      backingUp = false;
    });
}

// „Sicherung laden“: Datei wählen, prüfen, dann Rückfrage „Daten ersetzen?“ an der Tipp-Position.
let pendingBackupText = null;
async function loadBackup(args, event) {
  const tap = { clientY: event && typeof event.clientY === 'number' ? event.clientY : 0 };
  const text = await pickFileText();
  if (text === null) return;
  const parsed = parseBackup(text);
  if (!parsed.ok) {
    const msg =
      parsed.reason === 'newer'
        ? 'Diese Sicherung stammt aus einer neueren Version der App.'
        : 'Diese Datei ist keine Sicherung der Trainings-App.';
    await store.dispatch('ui.openSheet', { sheet: 'message', title: 'Nicht geladen', text: msg });
    return;
  }
  pendingBackupText = text;
  await openDialog({ dialog: 'replace-data', exportedAt: String(parsed.exportedAt), trainings: String(parsed.summary.trainings), plans: String(parsed.summary.plans) }, tap);
}

// Plan-Assistent: vorgeschlagene Pläne übernehmen (IDs aus der Schale), danach „Pläne“ mit kurzer Bestätigung.
let adopting = false;
async function adoptGeneratedPlans() {
  if (adopting) return;
  adopting = true;
  try {
    const { data, ui } = store.getState();
    const args = adoptionArgs({ data, ui, catalog, now: now() }, newId);
    const ok = args.plans.length ? await store.dispatch('adoptPlans', args) : false;
    if (!ok) {
      await store.dispatch('ui.openSheet', { sheet: 'message', title: 'Nicht übernommen', text: 'Die Pläne konnten nicht angelegt werden. Bitte Auswahl ändern und noch einmal versuchen.' });
      return;
    }
    await navigate(PLANS_ROUTE);
    const n = args.plans.length;
    await store.dispatch('ui.openSheet', {
      sheet: 'message',
      title: n === 1 ? 'Plan übernommen' : `${n} Pläne übernommen`,
      text: 'Sie stehen jetzt bei den Studio-Plänen und auf der Startseite. Gewichte trägt die App beim ersten Training mit Ihnen ein.',
    });
  } finally {
    adopting = false;
  }
}

// --- Coach-Bereich: Takt aus Startzeit und Pausen, Ansagen zu festen Zeitpunkten, Ziffern einmal pro Sekunde ---
let coachTimer = null;
let coachLast = null; // vergangene Zeit beim letzten Takt (ms)
let coachResync = true; // true: nach Start; 'resume': nach „Weiter“; 'jump': nach Zurück/Vor
let lastCoachJump = 0;
// Zurück/Vor, während die Einheit angehalten ist: beim „Weiter“ den neuen Abschnitt ansagen (statt zu raten).
let jumpedWhilePaused = false;

// 4-Wochen-Core-Plan: Einheit zählen (einmal je Sitzung – corePlanDone erkennt dieselbe Sitzung an `run`).
let countedRun = null;
function countPlanSession(c) {
  const program = c ? findProgram(c.programKey) : null;
  if (!program || !program.plan) return Promise.resolve(false);
  const run = typeof c.run === 'number' ? c.run : c.startedAt;
  if (countedRun === run) return Promise.resolve(true);
  countedRun = run;
  const { level, week, session } = program.plan;
  // Ergebnis vorher berechnen (Stufe geschafft? zählt gar nicht?) und in der Sitzung merken (Fertig-Bildschirm).
  const outcome = corePlanOutcome(store.getState().data, { level, week, session, run });
  return store.dispatch('corePlanDone', { level, week, session, run }).then((ok) => (outcome ? store.dispatch('ui.coachOutcome', { outcome, run }) : ok));
}

// Plan-Einheit: geschafft, sobald der Zirkel durch ist – auch angehalten nach „Vor“ (das Dehnen zählt nicht mit).
function countIfCircuitDone(c, t) {
  if (!c || !findProgram(c.programKey)?.plan) return;
  if (sessionElapsed(c, t) >= circuitEnd(sessionTimeline(c))) countPlanSession(c).catch(console.error);
}

// Ansagen der Sitzung (mit oder ohne Aufwärmen und Dehnen); buildCues merkt sich das Ergebnis selbst.
function cuesFor(session) {
  const program = findProgram(session.programKey);
  return program ? buildCues(program, { extras: session.extras === true }) : [];
}

function syncCoach() {
  clearTimeout(coachTimer);
  coachTimer = null;
  const { ui } = store.getState();
  countIfCircuitDone(ui.coach, now());
  if (!ui.coach && parseRoute(ui.route).screen === 'coach-lauf') {
    store.dispatch('ui.navigate', { route: COACH_ROUTE }).catch(console.error); // keine Einheit (z. B. Adresse von Hand)
    return;
  }
  const running = ui.coach && ui.coach.pausedAt === null && parseRoute(ui.route).screen === 'coach-lauf';
  if (!running) {
    coachResync = true;
    // Einheit verlassen (Zurück-Geste, anderer Reiter): anhalten statt still weiterlaufen
    if (ui.coach && ui.coach.pausedAt === null && parseRoute(ui.route).screen !== 'coach-lauf') {
      speech.stop();
      store.dispatch('ui.coachPause').catch(console.error);
    }
    return;
  }
  const step = () => {
    coachTimer = null;
    const st = store.getState();
    const c = st.ui.coach;
    if (!c || c.pausedAt !== null || parseRoute(st.ui.route).screen !== 'coach-lauf') return;
    const t = now();
    const el = sessionElapsed(c, t);
    if (coachResync === 'jump') {
      // Nach Zurück/Vor: den Abschnitt ansagen (Übung: Name und Start-Hinweis; Pause: „Pause. Als Nächstes …“).
      const seg = stateAt(sessionTimeline(c), el).segment;
      const text = seg ? jumpCue(findProgram(c.programKey), seg, { extras: c.extras === true }) : '';
      if (text && st.ui.coachVoice !== false) speech.say(text);
      coachLast = el;
      coachResync = false;
    } else if (coachResync || coachLast === null || el < coachLast) {
      // Nach dem Start: Ansagen der letzten 1,5 s noch sprechen (z. B. „Wir starten mit …“);
      // nach „Weiter“ nichts wiederholen.
      coachLast = coachResync === 'resume' ? el : el - 1500;
      coachResync = false;
    }
    if (st.ui.coachVoice !== false) for (const cue of cuesBetween(cuesFor(c), coachLast, el)) speech.say(cue.text);
    coachLast = el;
    countIfCircuitDone(c, t);
    const v = coachView(st.ui, t);
    if (!v) return;
    if (v.done) {
      if (!root.querySelector('.coach-run--done')) render();
      return;
    }
    const seg = root.querySelector('[data-coach-seg]');
    if (!seg || seg.dataset.coachSeg !== v.segKey) {
      render(); // neuer Abschnitt: ganzer Bildschirm (Name, Piktogramm, Hinweis)
      return;
    }
    const digits = root.querySelector('[data-coach-digits]');
    if (digits && digits.textContent !== v.digits) digits.textContent = v.digits;
    const bar = root.querySelector('[data-coach-bar]');
    if (bar) bar.style.width = `${(v.progress * 100).toFixed(1)}%`;
    coachTimer = setTimeout(step, 1000 - (el % 1000) + 15);
  };
  step();
}

function coachStart(args) {
  const { ui } = store.getState();
  // iOS: Sprache muss im Tipp freigeschaltet werden
  if (ui.coachVoice !== false) speech.unlock(' '); // stilles Freischalten, die erste Ansage folgt sofort
  coachResync = true;
  jumpedWhilePaused = false;
  return store.dispatch('ui.coachStart', { programKey: args.programKey });
}

function coachResume() {
  const { ui } = store.getState();
  if (ui.coachVoice !== false) speech.unlock(' ');
  // Nach Zurück/Vor in der Pause wird der neue Abschnitt angesagt, sonst nichts wiederholt.
  coachResync = jumpedWhilePaused ? 'jump' : 'resume';
  jumpedWhilePaused = false;
  return store.dispatch('ui.coachResume');
}

// Zurück/Vor: Doppeltipp-Schutz (AD-15) – höchstens ein Sprung pro 700 ms. Ändert der Sprung nichts
// (Vor am Ende, Zurück ganz am Anfang in der Pause), bleibt alles, wie es ist: keine Stille, kein Merker.
function coachJump(action) {
  const t = now();
  if (t - lastCoachJump < 700) return undefined;
  lastCoachJump = t;
  const { ui } = store.getState();
  const next = uiActions[action](ui, {}, { now: t });
  if (!next.coach || next.coach === ui.coach) return undefined;
  speech.stop();
  const c = next.coach;
  if (stateAt(sessionTimeline(c), sessionElapsed(c, t)).done) {
    // „Vor“ ans Ende: die Schluss-Ansage („Geschafft! …“) wie beim Durchlaufen (im Tipp, iOS-tauglich).
    if (ui.coachVoice !== false) speech.unlock(finishCue(findProgram(c.programKey), { extras: c.extras === true }));
    jumpedWhilePaused = false;
  } else if (c.pausedAt !== null) {
    jumpedWhilePaused = true;
  }
  coachResync = 'jump';
  return store.dispatch(action);
}

// Stimme wählen: merken und gleich eine kurze Probe in dieser Stimme (der Tipp schaltet die Sprache frei).
const VOICE_SAMPLE = 'Hallo! So klinge ich als Ihr Coach. Drei, zwei, eins, los!';
function coachPickVoice(args) {
  // Derselbe Name wie im Zustand (leer = „Automatisch“ → null); erst sprechen (iOS: nur direkt im Tipp
  // erlaubt), dann merken.
  const name = sanitizeVoiceName(args.name);
  speech.setPreferred(name);
  speech.unlock(VOICE_SAMPLE);
  return store.dispatch('ui.coachVoiceName', { name });
}

// Befehle der Schale, die vor einer Aktion etwas aus der Seite lesen müssen.
const COMMANDS = {
  submitPlanName: (args) => submitPlanName(args.planKind),
  startTraining: (args) => startTraining(args.planId),
  'ui.navigate': (args) => navigate(args.route),
  saveSet: () => saveCurrentSet(),
  toggleStageFrame: () => toggleStageFrame(),
  'ui.adjustWeight': (args) => adjustWeight(args),
  adoptPlans: () => adoptGeneratedPlans(),
  coachStart: (args) => coachStart(args),
  coachResume: () => coachResume(),
  coachPause: () => {
    speech.stop();
    return store.dispatch('ui.coachPause');
  },
  coachSkip: () => coachJump('ui.coachSkip'),
  coachBack: () => coachJump('ui.coachBack'),
  coachPickVoice: (args) => coachPickVoice(args),
  coachVoiceTest: () => {
    speech.setPreferred(store.getState().ui.coachVoiceName ?? null);
    speech.unlock(VOICE_SAMPLE);
  },
  coachStopAsk: async (args, event) => {
    // Erst anhalten, dann fragen: Zeit und Ansagen laufen hinter dem Dialog nicht weiter.
    speech.stop();
    await store.dispatch('ui.coachPause');
    return openDialog({ dialog: 'coach-stop' }, event);
  },
  setExtraWeight: (args) => store.dispatch('setExtraWeight', { exerciseId: args.exerciseId, on: args.on === 'true' }),
  keypadOk: () => keypadOk(),
  // „↑ 45 kg probieren“: Wert aus data-weight (Text) als Zahl.
  'ui.setWeight': (args) => store.dispatch('ui.setWeight', { weight: Number(args.weight) }),
  // Sprungmarken in Übungsliste und Auswahl (ohne Zustandswechsel).
  scrollToGroup: (args) => document.getElementById(args.target)?.scrollIntoView({ block: 'start' }),
  startTimer: () => startTimerManually(),
  openEditSet: (args) => openEditSet(args),
  saveEditSet: () => saveEditSet(),
  openDialog: (args, event) => openDialog(args, event),
  confirmDialog: (args) => confirmDialog(args),
  reopenTraining: (args) => reopenTraining(args.trainingId),
  addTodayExercise: (args) => addTodayExercise(args.exerciseId),
  submitNote: () => submitNote(),
  submitRename: () => submitRename(),
  toggleHomeCheck: (args) => store.dispatch('toggleHomeCheck', { id: newId(), planId: args.planId }),
  openGoal: (args) => openGoal(args),
  // „↑ Ziel 12 Wdh.“ in der Erfassung: nur das Ziel ändert sich (Sätze und Messart bleiben).
  raiseGoal: (args) => {
    const target = Number(args.target);
    if (!args.exerciseId || !Number.isInteger(target)) return false;
    return store.dispatch('setGoal', { exerciseId: args.exerciseId, target });
  },
  saveGoal: () => saveGoal(),
  adjustGoalDirect: (args) => adjustGoalDirect(args),
  setMode: (args) => setMode(args),
  saveBackup: () => saveBackup(),
  // Vier Wochen Hinhören (Spec 7-10): Angabe speichern und Abfrage schließen; Lauf starten.
  // Nur schließen, wenn gespeichert wurde und der Knopf zur offenen Abfrage gehört; sonst bleibt sie offen.
  recordReserve: async (args) => {
    const o = store.getState().ui.overlay;
    const r = reserveArgsFromDataset(args);
    if (!o || o.kind !== 'reserve' || o.trainingId !== r.trainingId || o.setId !== r.setId) return;
    const ok = await store.dispatch('recordReserve', r);
    if (ok) await store.dispatch('ui.closeOverlay');
  },
  startReserveRun: () => startReserveRun(),
  loadBackup: (args, event) => loadBackup(args, event),
};

function onClick(event) {
  const target = event.target instanceof Element ? event.target.closest('[data-action]') : null;
  if (!target || !root.contains(target)) return;
  event.preventDefault();
  // Kurz nach einem Bildschirmwechsel zählt kein Tipp (INPUT_GUARD_MS).
  if (!acceptsInput(performance.now(), screenChangedAt)) return;
  // Während der Bestätigung zählt kein Tipp (auch nicht auf „Übung fertig“ darunter, AD-15).
  const overlay = store.getState().ui.overlay;
  if (overlay && overlay.kind === 'toast') return;
  const { action, ...args } = target.dataset;
  const run = Object.hasOwn(COMMANDS, action) ? COMMANDS[action](args, event) : store.dispatch(action, args);
  Promise.resolve(run).catch(console.error);
}

function onKeyDown(event) {
  const target = event.target;
  if (event.key === 'Enter' && target instanceof HTMLInputElement && target.id === 'plan-name') {
    event.preventDefault();
    (target.dataset.rename ? submitRename() : submitPlanName(target.dataset.planKind)).catch(console.error);
  } else if (event.key === 'Enter' && target instanceof HTMLInputElement && target.id === 'note-field') {
    event.preventDefault();
    submitNote().catch(console.error);
  } else if (event.key === 'Escape' && store.getState().ui.overlay) {
    store.dispatch('ui.closeOverlay').catch(console.error);
  }
}

function onHashChange() {
  const route = normalizeRoute(location.hash, store.getState().data);
  if (route !== store.getState().ui.route) navigate(route).catch(console.error);
  else if (location.hash !== route) history.replaceState(null, '', route);
}

async function start() {
  requestPersistentStorage();

  try {
    catalog = await loadCatalog();
  } catch (err) {
    console.error(err);
    root.innerHTML = renderBlocked('catalog');
    return;
  }

  store = createStore({ adapter: indexedDbAdapter(), actions, uiActions, now, newId, catalog });

  let status;
  try {
    status = await store.load();
  } catch (err) {
    console.error(err);
    status = 'unreadable';
  }
  if (status !== 'ready') {
    root.innerHTML = renderBlocked(status);
    return;
  }
  // Coach-Einheit lief beim Schließen: angehalten wiederherstellen (Stimme braucht wieder einen Tipp auf „Weiter“)
  {
    const c = store.getState().ui.coach;
    if (c && c.pausedAt === null) await store.dispatch('ui.coachPause');
  }

  // Erst Auto-Ende (AD-12), dann die Route: ein Hash in der Adresse hat Vorrang, ohne Hash gilt
  // die gespeicherte Route. Fehlender Plan → Pläne-Seite, Training-Route ohne Training → Start.
  await reconcileAndCheckRoute(location.hash || store.getState().ui.route);
  // Erfassung nach Neuladen: gleicher Entwurf, wenn er zum nächsten Satz passt, sonst neu vorbelegt.
  const opened = parseRoute(store.getState().ui.route);
  if (opened.screen === 'entry') await openEntry(opened.exerciseId);

  render();
  store.subscribe(render);
  // Stimmen kommen auf iOS verzögert: Coach-Reiter mit der Stimmenliste neu zeichnen.
  speech.onVoicesChanged(() => {
    if (parseRoute(store.getState().ui.route).screen === 'coach') render();
  });
  root.addEventListener('click', onClick);
  root.addEventListener('keydown', onKeyDown);
  window.addEventListener('hashchange', onHashChange);
  document.addEventListener('visibilitychange', onVisibilityChange);
  // iOS lässt die Seite nach dem Schließen der Tastatur (Notiz, Planname) manchmal verschoben stehen.
  // Passt die Seite auf den Bildschirm, wieder ganz nach oben (kein „Screen größer als der Bildschirm“).
  document.addEventListener('focusout', (event) => {
    if (!event.target || !event.target.matches || !event.target.matches('input, textarea')) return;
    setTimeout(() => {
      if (document.documentElement.scrollHeight <= window.innerHeight + 1) window.scrollTo(0, 0);
    }, 150);
  });
}

start();
