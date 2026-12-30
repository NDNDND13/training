// Verzeichnis aller Fachaktionen (AD-2).
// Form jeder Aktion: (data, args, ctx) => neues data, ctx = { now, newId, catalog }.
// Nie mutieren, immer eine Kopie zurückgeben; bei ungültigen Argumenten werfen.

import { findExercise, exerciseSettings, hasWeight, weightMode, defaultSettings } from './exercises.js';
import { runningTraining, reconcile, setsOf, dropEmptyExtras, isEmptyTraining } from './training.js';
import { localDay } from './dates.js';
import { parseBackup, restoredData } from './backup.js';
import { corePlanDone, corePlanRestart, corePlanStepBack } from './core-plan.js';
import { activeRun, candidates, reserveApplies, validReserveCheck, RESERVE_RUNS_MAX } from './reserve.js';

const PLAN_KINDS = Object.freeze(['studio', 'home']);

function createPlan(data, args = {}, ctx = {}) {
  const kind = args.kind ?? 'studio';
  if (!PLAN_KINDS.includes(kind)) throw new TypeError(`createPlan: unbekannte Art ${kind}`);
  const name = typeof args.name === 'string' ? args.name.trim() : '';
  if (!name) throw new TypeError('createPlan: Name ist leer');
  const id = args.id ?? (typeof ctx.newId === 'function' ? ctx.newId() : undefined);
  if (typeof id !== 'string' || !id) throw new TypeError('createPlan: id fehlt');
  if (data.plans.some((plan) => plan.id === id)) throw new Error(`createPlan: id ${id} gibt es schon`);
  if (typeof ctx.now !== 'number') throw new TypeError('createPlan: now fehlt');
  const plan = { id, kind, name, exerciseIds: [], createdAt: ctx.now };
  return { ...data, plans: [...data.plans, plan] };
}

function togglePlanExercise(data, args = {}, ctx = {}) {
  const { planId, exerciseId } = args;
  if (typeof exerciseId !== 'string' || !exerciseId) throw new TypeError('togglePlanExercise: exerciseId fehlt');
  if (Array.isArray(ctx.catalog) && !findExercise(ctx.catalog, exerciseId)) {
    throw new Error(`togglePlanExercise: Übung ${exerciseId} steht nicht im Katalog`);
  }
  const index = data.plans.findIndex((plan) => plan.id === planId);
  if (index < 0) throw new Error(`togglePlanExercise: Plan ${planId} gibt es nicht`);
  const plan = data.plans[index];
  const ids = plan.exerciseIds.includes(exerciseId)
    ? plan.exerciseIds.filter((id) => id !== exerciseId)
    : [...plan.exerciseIds, exerciseId];
  const plans = [...data.plans];
  plans[index] = { ...plan, exerciseIds: ids };
  return { ...data, plans };
}

// Startet ein Training für einen Studio-Plan (AD-3): Planname, Übungen und Ziele werden kopiert.
function startTraining(data, args = {}, ctx = {}) {
  if (runningTraining(data)) throw new Error('startTraining: es läuft schon ein Training');
  const plan = data.plans.find((p) => p.id === args.planId);
  if (!plan) throw new Error(`startTraining: Plan ${args.planId} gibt es nicht`);
  if (plan.kind !== 'studio') throw new Error('startTraining: nur Studio-Pläne');
  if (!plan.exerciseIds.length) throw new Error('startTraining: Plan hat keine Übungen');
  const id = args.id ?? (typeof ctx.newId === 'function' ? ctx.newId() : undefined);
  if (typeof id !== 'string' || !id) throw new TypeError('startTraining: id fehlt');
  if (data.trainings.some((t) => t.id === id)) throw new Error(`startTraining: id ${id} gibt es schon`);
  if (typeof ctx.now !== 'number') throw new TypeError('startTraining: now fehlt');
  const goals = {};
  for (const exerciseId of plan.exerciseIds) {
    const { sets, target, mode } = exerciseSettings(data, ctx.catalog, exerciseId);
    goals[exerciseId] = { sets, target, mode };
  }
  const training = {
    id,
    planId: plan.id,
    planName: plan.name,
    exerciseIds: [...plan.exerciseIds],
    startedAt: ctx.now,
    endedAt: null,
    autoEnded: false,
    pausedMs: 0,
    reopenedAt: null,
    extraExerciseIds: [],
    goals,
    sets: [],
  };
  return { ...data, trainings: [...data.trainings, training] };
}

// Auto-Ende nach 3 h ohne Satz (AD-12); ändert nichts, wenn nichts zu tun ist.
function reconcileTrainings(data, args = {}, ctx = {}) {
  if (typeof ctx.now !== 'number') throw new TypeError('reconcileTrainings: now fehlt');
  return reconcile(data, ctx.now);
}

const isCount = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;

// Speichert einen Satz im laufenden Training (AD-3, AD-15).
// Stimmt setNo nicht mit (Zahl der gespeicherten Sätze + 1) überein, ändert sich nichts (Doppeltipp).
// Übungen ohne Gewicht speichern weight: null, Modus Sekunden speichert secs und reps: null.
// Die Gewichtsleiter bleibt unberührt (AD-13).
function saveSet(data, args = {}, ctx = {}) {
  const { trainingId, exerciseId, setNo } = args;
  const index = data.trainings.findIndex((t) => t.id === trainingId);
  if (index < 0) throw new Error(`saveSet: Training ${trainingId} gibt es nicht`);
  const training = data.trainings[index];
  if (training.endedAt !== null) throw new Error('saveSet: Training ist beendet');
  if (typeof exerciseId !== 'string' || !exerciseId) throw new TypeError('saveSet: exerciseId fehlt');
  if (Array.isArray(ctx.catalog) && !findExercise(ctx.catalog, exerciseId)) {
    throw new Error(`saveSet: Übung ${exerciseId} steht nicht im Katalog`);
  }
  if (!Number.isInteger(setNo) || setNo < 1) throw new TypeError('saveSet: setNo ungültig');
  if (typeof ctx.now !== 'number') throw new TypeError('saveSet: now fehlt');

  const ownGoal = training.goals && training.goals[exerciseId];
  const settings = exerciseSettings(data, ctx.catalog, exerciseId);
  const goal = ownGoal ?? { sets: settings.sets, target: settings.target, mode: settings.mode };
  const wmode = weightMode(data, ctx.catalog, exerciseId);

  let weight = null;
  if (wmode === 'required' || (wmode === 'optional' && args.weight !== null && args.weight !== undefined)) {
    if (!isCount(args.weight)) throw new TypeError('saveSet: Gewicht ungültig');
    weight = wmode === 'optional' && args.weight === 0 ? null : args.weight; // 0 kg Zusatzgewicht = ohne
  }
  let reps = null;
  let secs = null;
  if (goal.mode === 'secs') {
    if (!isCount(args.secs)) throw new TypeError('saveSet: Sekunden ungültig');
    secs = args.secs;
  } else {
    if (!isCount(args.reps)) throw new TypeError('saveSet: Wiederholungen ungültig');
    reps = args.reps;
  }

  if (setNo !== setsOf(training, exerciseId).length + 1) return data;

  const id = args.id ?? (typeof ctx.newId === 'function' ? ctx.newId() : undefined);
  if (typeof id !== 'string' || !id) throw new TypeError('saveSet: id fehlt');
  if (training.sets.some((s) => s.id === id)) throw new Error(`saveSet: id ${id} gibt es schon`);

  const set = { id, exerciseId, weight, reps, secs, at: ctx.now };
  const next = { ...training, sets: [...training.sets, set] };
  if (!ownGoal) next.goals = { ...training.goals, [exerciseId]: { ...goal } };
  const trainings = [...data.trainings];
  trainings[index] = next;
  return { ...data, trainings };
}

// Beendet das laufende Training (FR-7): Ende = jetzt.
function endTraining(data, args = {}, ctx = {}) {
  if (typeof ctx.now !== 'number') throw new TypeError('endTraining: now fehlt');
  const index = data.trainings.findIndex((t) => t.id === args.trainingId);
  if (index < 0) throw new Error(`endTraining: Training ${args.trainingId} gibt es nicht`);
  const training = data.trainings[index];
  if (training.endedAt !== null) throw new Error('endTraining: Training ist schon beendet');
  const trainings = [...data.trainings];
  trainings[index] = dropEmptyExtras({ ...training, endedAt: Math.max(ctx.now, training.startedAt, Number.isFinite(training.reopenedAt) ? training.reopenedAt : -Infinity), autoEnded: false });
  return { ...data, trainings };
}

function findSet(data, args, name) {
  const index = data.trainings.findIndex((t) => t.id === args.trainingId);
  if (index < 0) throw new Error(`${name}: Training ${args.trainingId} gibt es nicht`);
  const training = data.trainings[index];
  const setIndex = training.sets.findIndex((s) => s.id === args.setId);
  if (setIndex < 0) throw new Error(`${name}: Satz ${args.setId} gibt es nicht`);
  return { index, training, setIndex, set: training.sets[setIndex] };
}

// Ändert Gewicht und Wdh./Sek. eines gespeicherten Satzes, im laufenden wie in einem beendeten Training (FR-15).
// Form bleibt: ohne Gewicht bleibt weight null, im Sekunden-Modus bleiben reps null.
function updateSet(data, args = {}, ctx = {}) {
  const { index, training, setIndex, set } = findSet(data, args, 'updateSet');
  const next = { ...set };
  // Wahlweises Zusatzgewicht: Gewicht darf leer bleiben oder dazukommen.
  const optional = weightMode(data, ctx.catalog, set.exerciseId) === 'optional';
  if (optional && args.weight === undefined) {
    next.weight = set.weight; // ohne Angabe bleibt das Gewicht
  } else if (optional && (args.weight === null || args.weight === 0)) {
    next.weight = null; // 0 kg Zusatzgewicht = ohne Gewicht
  } else if (set.weight !== null || optional) {
    if (!isCount(args.weight)) throw new TypeError('updateSet: Gewicht ungültig');
    next.weight = args.weight;
  }
  if (set.secs !== null) {
    if (!isCount(args.secs)) throw new TypeError('updateSet: Sekunden ungültig');
    next.secs = args.secs;
  } else {
    if (!isCount(args.reps)) throw new TypeError('updateSet: Wiederholungen ungültig');
    next.reps = args.reps;
  }
  const sets = [...training.sets];
  sets[setIndex] = next;
  const trainings = [...data.trainings];
  trainings[index] = { ...training, sets };
  return { ...data, trainings };
}

// Löscht einen Satz (laufendes oder beendetes Training); die Satznummern der folgenden Sätze rücken nach (AD-3).
// Eine Übung ohne verbleibende Sätze gilt danach als ausgelassen.
function deleteSet(data, args = {}, ctx = {}) {
  const { index, training, setIndex } = findSet(data, args, 'deleteSet');
  const trainings = [...data.trainings];
  trainings[index] = { ...training, sets: training.sets.filter((_, i) => i !== setIndex) };
  return { ...data, trainings };
}

// „+ Übung für heute“ (FR-6a): holt eine Katalog-Übung nur ins laufende Training; der Plan bleibt unverändert.
// Ziel und Modus werden wie beim Start kopiert. Steht die Übung schon im Training, ändert sich nichts.
function addTrainingExercise(data, args = {}, ctx = {}) {
  const { exerciseId } = args;
  if (typeof exerciseId !== 'string' || !exerciseId) throw new TypeError('addTrainingExercise: exerciseId fehlt');
  if (Array.isArray(ctx.catalog) && !findExercise(ctx.catalog, exerciseId)) {
    throw new Error(`addTrainingExercise: Übung ${exerciseId} steht nicht im Katalog`);
  }
  const training = runningTraining(data);
  if (!training) throw new Error('addTrainingExercise: kein laufendes Training');
  if (args.trainingId !== undefined && args.trainingId !== training.id) throw new Error('addTrainingExercise: Training läuft nicht');
  if ((training.exerciseIds || []).includes(exerciseId)) return data;
  const { sets, target, mode } = exerciseSettings(data, ctx.catalog, exerciseId);
  const next = {
    ...training,
    exerciseIds: [...(training.exerciseIds || []), exerciseId],
    extraExerciseIds: [...(training.extraExerciseIds || []), exerciseId],
    goals: { ...(training.goals || {}), [exerciseId]: { sets, target, mode } },
  };
  return { ...data, trainings: data.trainings.map((t) => (t === training ? next : t)) };
}

// Öffnet ein beendetes Training wieder (FR-30): es läuft weiter, Datum bleibt; die Zeit, in der es beendet war,
// zählt nicht zur Dauer (pausedMs). Wirft, wenn ein anderes Training läuft.
function reopenTraining(data, args = {}, ctx = {}) {
  if (typeof ctx.now !== 'number') throw new TypeError('reopenTraining: now fehlt');
  const index = data.trainings.findIndex((t) => t.id === args.trainingId);
  if (index < 0) throw new Error(`reopenTraining: Training ${args.trainingId} gibt es nicht`);
  const training = data.trainings[index];
  if (training.endedAt === null) throw new Error('reopenTraining: Training läuft schon');
  if (runningTraining(data)) throw new Error('reopenTraining: ein anderes Training läuft');
  const paused = (Number.isFinite(training.pausedMs) ? training.pausedMs : 0) + Math.max(0, ctx.now - training.endedAt);
  const trainings = [...data.trainings];
  trainings[index] = { ...training, pausedMs: paused, reopenedAt: ctx.now, endedAt: null, autoEnded: false };
  return { ...data, trainings };
}

// „Training beenden“ ohne einen einzigen Satz: das laufende Training wird verworfen statt beendet;
// es erscheint nie im Verlauf und zählt nicht als ausgelassen. Wirft, sobald es einen Satz hat.
function discardTraining(data, args = {}) {
  const training = runningTraining(data);
  if (!training || training.id !== args.trainingId) throw new Error('discardTraining: Training läuft nicht');
  if (!isEmptyTraining(training)) throw new Error('discardTraining: Training hat schon Sätze');
  return { ...data, trainings: data.trainings.filter((t) => t !== training) };
}

// Löscht ein beendetes Training ganz (FR-29); bei einem laufenden wirft es.
function deleteTraining(data, args = {}) {
  const training = data.trainings.find((t) => t.id === args.trainingId);
  if (!training) throw new Error(`deleteTraining: Training ${args.trainingId} gibt es nicht`);
  if (training.endedAt === null) throw new Error('deleteTraining: Training läuft noch');
  const settings = data.settings.backupPostponedTrainingId === training.id ? { ...data.settings, backupPostponedTrainingId: null } : data.settings;
  return { ...data, settings, trainings: data.trainings.filter((t) => t !== training) };
}

// Lernt ein Gewicht als Stufe der Gewichtsleiter (AD-13): auf 0,25 kg gerundet, aufsteigend, ohne Doppel.
// Nur Abweichungen werden gespeichert (AD-3). Nur „OK“ der Zifferntastatur und „+ Stufe“ rufen das auf.
// Leiter speichern – nur wenn sie vom Standard abweicht (AD-3).
function withLadder(own, ladder, catalog, id) {
  const base = defaultSettings(findExercise(catalog, id) ?? { id }).ladder;
  const same = Array.isArray(base) && base.length === ladder.length && base.every((w, i) => w === ladder[i]);
  if (!same) return { ...own, ladder };
  const { ladder: _drop, ...rest } = own;
  return rest;
}

function addLadderStep(data, args = {}, ctx = {}) {
  const { exerciseId } = args;
  const entry = findExercise(ctx.catalog, exerciseId);
  if (typeof exerciseId !== 'string' || !exerciseId || (Array.isArray(ctx.catalog) && !entry)) {
    throw new Error(`addLadderStep: Übung ${exerciseId} gibt es nicht`);
  }
  if (!hasWeight(entry) && weightMode(data, ctx.catalog, exerciseId) !== 'optional') throw new Error('addLadderStep: Übung ohne Gewicht');
  const raw = args.weight;
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw > 999) throw new TypeError('addLadderStep: Gewicht ungültig');
  const weight = Math.round(raw * 4) / 4;
  if (weight <= 0) throw new TypeError('addLadderStep: Gewicht ungültig');
  const own = data.exercises[exerciseId] && typeof data.exercises[exerciseId] === 'object' ? data.exercises[exerciseId] : {};
  // Ausgangspunkt ist die wirksame Leiter (mit Standard-Stufen, z. B. 10/15 kg bei der Hyperextension).
  const ladder = exerciseSettings(data, ctx.catalog, exerciseId).ladder;
  if (ladder.includes(weight)) return data;
  const next = [...ladder, weight].sort((a, b) => a - b);
  return { ...data, exercises: { ...data.exercises, [exerciseId]: withLadder(own, next, ctx.catalog, exerciseId) } };
}

// Zusatzgewicht bei einer Körpergewicht-Übung ein- oder ausschalten (Übungs-Einstellungen).
// Nur Abweichungen vom Standard werden gespeichert (AD-3).
function setExtraWeight(data, args = {}, ctx = {}) {
  const { exerciseId } = args;
  const entry = findExercise(ctx.catalog, exerciseId);
  if (typeof exerciseId !== 'string' || !exerciseId || (Array.isArray(ctx.catalog) && !entry)) {
    throw new Error(`setExtraWeight: Übung ${exerciseId} gibt es nicht`);
  }
  if (hasWeight(entry)) throw new Error('setExtraWeight: Übung hat ohnehin Gewicht');
  if (typeof args.on !== 'boolean') throw new TypeError('setExtraWeight: an oder aus');
  const own = data.exercises[exerciseId] && typeof data.exercises[exerciseId] === 'object' ? data.exercises[exerciseId] : {};
  const next = { ...own };
  if (args.on === defaultSettings(entry).extraWeight) delete next.extraWeight;
  else next.extraWeight = args.on;
  const exercises = { ...data.exercises };
  if (Object.keys(next).length) exercises[exerciseId] = next;
  else delete exercises[exerciseId];
  return { ...data, exercises };
}

// Schritte bei + und − (FR-13, AD-13): 'ladder' (Standard, nicht gespeichert) oder 'kg1'.
function setStepMode(data, args = {}, ctx = {}) {
  const { exerciseId, step } = args;
  const entry = findExercise(ctx.catalog, exerciseId);
  if (typeof exerciseId !== 'string' || !exerciseId || (Array.isArray(ctx.catalog) && !entry)) {
    throw new Error(`setStepMode: Übung ${exerciseId} gibt es nicht`);
  }
  if (Array.isArray(ctx.catalog) && weightMode(data, ctx.catalog, exerciseId) === 'none') throw new Error('setStepMode: Übung ohne Gewicht');
  if (step !== 'ladder' && step !== 'kg1') throw new TypeError('setStepMode: ladder oder kg1');
  const own = data.exercises[exerciseId] && typeof data.exercises[exerciseId] === 'object' ? data.exercises[exerciseId] : {};
  const next = { ...own };
  if (step === 'kg1') next.step = 'kg1';
  else delete next.step;
  const exercises = { ...data.exercises };
  if (Object.keys(next).length) exercises[exerciseId] = next;
  else delete exercises[exerciseId];
  return { ...data, exercises };
}

// Schalter „Auto-Sperre / Bleibt an“ (FR-20): bleibt über Trainings hinweg gespeichert.
function setWakeMode(data, args = {}) {
  const mode = args.mode;
  if (mode !== 'auto' && mode !== 'on') throw new TypeError('setWakeMode: auto oder on');
  if (data.settings.wakeMode === mode) return data;
  return { ...data, settings: { ...data.settings, wakeMode: mode } };
}

export const NOTE_MAX = 60;

// Geräte-Notiz einer Übung (FR-25); leerer Text entfernt sie. Nur Abweichungen speichern (AD-3).
function setNote(data, args = {}, ctx = {}) {
  const { exerciseId } = args;
  if (typeof exerciseId !== 'string' || !exerciseId || (Array.isArray(ctx.catalog) && !findExercise(ctx.catalog, exerciseId))) {
    throw new Error(`setNote: Übung ${exerciseId} gibt es nicht`);
  }
  if (typeof args.note !== 'string') throw new TypeError('setNote: Text fehlt');
  const note = args.note.trim().replace(/\s+/g, ' ').slice(0, NOTE_MAX);
  const own = data.exercises[exerciseId] && typeof data.exercises[exerciseId] === 'object' ? data.exercises[exerciseId] : {};
  const next = { ...own };
  if (note) next.note = note;
  else delete next.note;
  const exercises = { ...data.exercises };
  if (Object.keys(next).length) exercises[exerciseId] = next;
  else delete exercises[exerciseId];
  return { ...data, exercises };
}

function planIndex(data, planId, name) {
  const index = data.plans.findIndex((p) => p.id === planId);
  if (index < 0) throw new Error(`${name}: Plan ${planId} gibt es nicht`);
  return index;
}

// Umbenennen (FR-2): alte Trainings behalten ihren Namen (Kopie im Training).
function renamePlan(data, args = {}) {
  const index = planIndex(data, args.planId, 'renamePlan');
  const name = typeof args.name === 'string' ? args.name.trim() : '';
  if (!name) throw new TypeError('renamePlan: Name ist leer');
  const plans = [...data.plans];
  plans[index] = { ...plans[index], name };
  return { ...data, plans };
}

// Übung aus dem Plan nehmen (Trainings bleiben unverändert).
function removePlanExercise(data, args = {}) {
  const index = planIndex(data, args.planId, 'removePlanExercise');
  const plan = data.plans[index];
  if (!plan.exerciseIds.includes(args.exerciseId)) throw new Error('removePlanExercise: Übung nicht im Plan');
  const plans = [...data.plans];
  plans[index] = { ...plan, exerciseIds: plan.exerciseIds.filter((id) => id !== args.exerciseId) };
  return { ...data, plans };
}

// Plan oder Heim-Einheit löschen: Trainings und abgehakte Tage bleiben im Verlauf.
function deletePlan(data, args = {}) {
  planIndex(data, args.planId, 'deletePlan');
  return { ...data, plans: data.plans.filter((p) => p.id !== args.planId) };
}

export const GOAL_LIMITS = Object.freeze({ sets: [1, 5], reps: [1, 30], secs: [5, 600] });

// Ziel einer Übung (FR-4): gilt in allen Plänen; im laufenden Training wird dessen Kopie angepasst (AD-3).
// Mit `mode` wechselt die Messart (Wiederholungen/Sekunden).
function setGoal(data, args = {}, ctx = {}) {
  const { exerciseId } = args;
  if (typeof exerciseId !== 'string' || !exerciseId || (Array.isArray(ctx.catalog) && !findExercise(ctx.catalog, exerciseId))) {
    throw new Error(`setGoal: Übung ${exerciseId} gibt es nicht`);
  }
  const current = exerciseSettings(data, ctx.catalog, exerciseId);
  const mode = args.mode === undefined ? current.mode : args.mode;
  if (mode !== 'reps' && mode !== 'secs') throw new TypeError('setGoal: Messart ungültig');
  const sets = args.sets === undefined ? current.sets : args.sets;
  const target = args.target === undefined ? current.target : args.target;
  const [smin, smax] = GOAL_LIMITS.sets;
  const [tmin, tmax] = GOAL_LIMITS[mode];
  if (!Number.isInteger(sets) || sets < smin || sets > smax) throw new TypeError('setGoal: Sätze ungültig');
  if (!Number.isInteger(target) || target < tmin || target > tmax) throw new TypeError('setGoal: Ziel ungültig');
  const own = data.exercises[exerciseId] && typeof data.exercises[exerciseId] === 'object' ? data.exercises[exerciseId] : {};
  const exercises = { ...data.exercises, [exerciseId]: { ...own, sets, target, mode } };
  const running = runningTraining(data);
  let trainings = data.trainings;
  // Die Messart wechselt im laufenden Training nur, solange dort noch kein Satz dieser Übung steht
  // (sonst gälte sie erst beim nächsten Training; Sätze in Wdh. und Sek. gemischt ergäben keinen Sinn).
  const runningGoal = running && running.goals ? running.goals[exerciseId] : undefined;
  const hasSets = running ? running.sets.some((s) => s.exerciseId === exerciseId) : false;
  const keepMode = hasSets && runningGoal && runningGoal.mode !== mode;
  if (running && !keepMode && (running.exerciseIds.includes(exerciseId) || runningGoal)) {
    trainings = data.trainings.map((t) => (t === running ? { ...t, goals: { ...t.goals, [exerciseId]: { sets, target, mode } } } : t));
  }
  return { ...data, exercises, trainings };
}

// Heim-Einheit für heute abhaken bzw. zurücknehmen (FR-9): höchstens ein Eintrag je (planId, Tag).
function toggleHomeCheck(data, args = {}, ctx = {}) {
  if (typeof ctx.now !== 'number') throw new TypeError('toggleHomeCheck: now fehlt');
  const plan = data.plans.find((p) => p.id === args.planId);
  if (!plan || plan.kind !== 'home') throw new Error(`toggleHomeCheck: Heim-Einheit ${args.planId} gibt es nicht`);
  const day = localDay(ctx.now);
  const existing = data.homeChecks.find((h) => h.planId === plan.id && h.day === day);
  if (existing) return { ...data, homeChecks: data.homeChecks.filter((h) => h !== existing) };
  const id = args.id ?? (typeof ctx.newId === 'function' ? ctx.newId() : undefined);
  if (typeof id !== 'string' || !id) throw new TypeError('toggleHomeCheck: id fehlt');
  return { ...data, homeChecks: [...data.homeChecks, { id, planId: plan.id, planName: plan.name, day }] };
}

// Stufe aus der Gewichtsleiter entfernen (Übungs-Einstellungen, FR-13).
function removeLadderStep(data, args = {}, ctx = {}) {
  const own = data.exercises[args.exerciseId] && typeof data.exercises[args.exerciseId] === 'object' ? data.exercises[args.exerciseId] : {};
  const ladder = exerciseSettings(data, ctx.catalog, args.exerciseId).ladder;
  if (!ladder.includes(args.weight)) throw new Error('removeLadderStep: Stufe gibt es nicht');
  return { ...data, exercises: { ...data.exercises, [args.exerciseId]: withLadder(own, ladder.filter((w) => w !== args.weight), ctx.catalog, args.exerciseId) } };
}

// Sicherung erfolgreich geteilt bzw. heruntergeladen (AD-9).
function markBackedUp(data, args = {}, ctx = {}) {
  if (typeof ctx.now !== 'number') throw new TypeError('markBackedUp: now fehlt');
  return { ...data, settings: { ...data.settings, lastBackupAt: ctx.now } };
}

// Sicherung laden: Datei-Text wird hier noch einmal geprüft; das ganze Dokument wird ersetzt.
function replaceData(data, args = {}, ctx = {}) {
  const parsed = parseBackup(args.text);
  if (!parsed.ok) throw new Error(`replaceData: ${parsed.reason}`);
  return restoredData(parsed, typeof ctx.now === 'number' ? ctx.now : Infinity);
}

// „Später“ in der Bilanz: für dieses Training nicht mehr fragen (FR-28).
function postponeBackup(data, args = {}) {
  if (!data.trainings.some((t) => t.id === args.trainingId)) throw new Error('postponeBackup: Training gibt es nicht');
  return { ...data, settings: { ...data.settings, backupPostponedTrainingId: args.trainingId } };
}

// Plan-Assistent: übernimmt die vorgeschlagenen Pläne als Studio-Pläne (AD-3) und setzt die Ziele der Übungen –
// aber nur dort, wo Nik noch kein eigenes Ziel eingestellt hat (eigene Ziele bleiben, gelten global).
// args = { plans: [{ id, name, exerciseIds }], goals: { [exerciseId]: { sets, target, mode } } }
function adoptPlans(data, args = {}, ctx = {}) {
  if (typeof ctx.now !== 'number') throw new TypeError('adoptPlans: now fehlt');
  const list = Array.isArray(args.plans) ? args.plans : [];
  if (!list.length || list.length > 7) throw new TypeError('adoptPlans: keine Pläne');
  const names = new Set(data.plans.map((p) => p.name));
  const plans = [...data.plans];
  for (const p of list) {
    if (typeof p.id !== 'string' || !p.id || plans.some((x) => x.id === p.id)) throw new Error('adoptPlans: id fehlt oder doppelt');
    const ids = Array.isArray(p.exerciseIds) ? [...new Set(p.exerciseIds)] : [];
    if (!ids.length || (Array.isArray(ctx.catalog) && ids.some((id) => !findExercise(ctx.catalog, id)))) throw new Error('adoptPlans: Übung unbekannt');
    const base = typeof p.name === 'string' && p.name.trim() ? p.name.trim().slice(0, 60) : 'Plan';
    let name = base;
    for (let n = 2; names.has(name); n++) name = `${base.slice(0, 55)} (${n})`;
    names.add(name);
    plans.push({ id: p.id, kind: 'studio', name, exerciseIds: ids, createdAt: ctx.now });
  }
  const exercises = { ...data.exercises };
  const goals = args.goals && typeof args.goals === 'object' ? args.goals : {};
  const changed = [];
  for (const [id, g] of Object.entries(goals)) {
    if (!g || typeof g !== 'object') continue;
    const own = exercises[id] && typeof exercises[id] === 'object' ? exercises[id] : {};
    if (own.sets !== undefined || own.target !== undefined || own.mode !== undefined) continue; // eigenes Ziel bleibt
    if (!list.some((p) => p.exerciseIds.includes(id))) continue;
    const mode = g.mode === 'secs' ? 'secs' : 'reps';
    const [tmin, tmax] = GOAL_LIMITS[mode];
    if (!Number.isInteger(g.sets) || g.sets < 1 || g.sets > 5 || !Number.isInteger(g.target) || g.target < tmin || g.target > tmax) continue;
    const base = defaultSettings(findExercise(ctx.catalog, id) ?? { id });
    if (g.sets === base.sets && g.target === base.target && mode === base.mode) continue; // nur Abweichungen (AD-3)
    exercises[id] = { ...own, sets: g.sets, target: g.target, mode };
    changed.push(id);
  }
  // Läuft ein Training mit diesen Übungen, gilt das neue Ziel dort sofort (wie setGoal, AD-3)
  const running = runningTraining(data);
  let trainings = data.trainings;
  const hit = running ? changed.filter((id) => running.exerciseIds.includes(id) || (running.goals && running.goals[id])) : [];
  if (hit.length) {
    const goalsNext = { ...running.goals };
    for (const id of hit) goalsNext[id] = { sets: exercises[id].sets, target: exercises[id].target, mode: exercises[id].mode };
    trainings = data.trainings.map((t) => (t === running ? { ...t, goals: goalsNext } : t));
  }
  return { ...data, plans, exercises, trainings };
}

// „Vier Wochen Hinhören“ (Spec 7-10): Lauf mit genau zwei wählbaren Übungen starten (kein Lauf aktiv).
function startReserveRun(data, args = {}, ctx = {}) {
  if (typeof ctx.now !== 'number') throw new TypeError('startReserveRun: now fehlt');
  if (!Array.isArray(ctx.catalog)) throw new TypeError('startReserveRun: Katalog fehlt');
  const ids = Array.isArray(args.exerciseIds) ? args.exerciseIds : [];
  if (ids.length !== 2 || ids[0] === ids[1]) throw new TypeError('startReserveRun: genau zwei verschiedene Übungen');
  const allowed = candidates(data, ctx.catalog);
  if (!ids.every((id) => typeof id === 'string' && allowed.includes(id))) throw new Error('startReserveRun: Übung nicht wählbar');
  if (activeRun(data, ctx.now)) throw new Error('startReserveRun: es läuft schon eine Messung');
  const id = args.id ?? (typeof ctx.newId === 'function' ? ctx.newId() : undefined);
  if (typeof id !== 'string' || !id) throw new TypeError('startReserveRun: id fehlt');
  const runs = Array.isArray(data.reserveRuns) ? data.reserveRuns : [];
  if (runs.some((r) => r && r.id === id)) throw new Error(`startReserveRun: id ${id} gibt es schon`);
  if (runs.length >= RESERVE_RUNS_MAX) throw new Error('startReserveRun: zu viele Messungen');
  return { ...data, reserveRuns: [...runs, { id, startedAt: ctx.now, exerciseIds: [ids[0], ids[1]] }] };
}

// „Messung beenden“: der laufende Lauf endet jetzt (vorzeitig).
function endReserveRun(data, args = {}, ctx = {}) {
  if (typeof ctx.now !== 'number') throw new TypeError('endReserveRun: now fehlt');
  const run = activeRun(data, ctx.now);
  if (!run || run.id !== args.id) throw new Error('endReserveRun: Messung läuft nicht');
  return { ...data, reserveRuns: data.reserveRuns.map((r) => (r === run ? { ...r, endedAt: Math.max(ctx.now, r.startedAt) } : r)) };
}

// Abfrage nach dem Messsatz: +0 … +5 am gespeicherten Satz (set.reserveCheck). Nur am Messsatz.
function recordReserve(data, args = {}, ctx = {}) {
  if (typeof ctx.now !== 'number') throw new TypeError('recordReserve: now fehlt');
  if (!validReserveCheck(args.plus)) throw new TypeError('recordReserve: Wert ungültig');
  const { index, training, setIndex, set } = findSet(data, args, 'recordReserve');
  const setNo = setsOf(training, set.exerciseId).indexOf(set) + 1;
  if (!reserveApplies(data, training, set.exerciseId, setNo, ctx.catalog, ctx.now)) throw new Error('recordReserve: kein Messsatz');
  if (set.reps === null) throw new Error('recordReserve: Satz ohne Wiederholungen');
  if (set.reserveCheck === args.plus) return data;
  const sets = [...training.sets];
  sets[setIndex] = { ...set, reserveCheck: args.plus };
  const trainings = [...data.trainings];
  trainings[index] = { ...training, sets };
  return { ...data, trainings };
}

export const actions = Object.freeze({
  // Vier Wochen Hinhören (Spec 7-10)
  startReserveRun,
  endReserveRun,
  recordReserve,
  // 4-Wochen-Core-Plan des Coachs (data.corePlan, Regeln in core-plan.js)
  corePlanDone,
  corePlanRestart,
  corePlanStepBack,
  adoptPlans,
  setExtraWeight,
  deleteTraining,
  discardTraining,
  addTrainingExercise,
  setStepMode,
  reopenTraining,
  markBackedUp,
  replaceData,
  postponeBackup,
  removeLadderStep,
  toggleHomeCheck,
  renamePlan,
  removePlanExercise,
  deletePlan,
  setGoal,
  setWakeMode,
  setNote, createPlan, togglePlanExercise, startTraining, reconcileTrainings, saveSet, updateSet, deleteSet, endTraining, addLadderStep });
