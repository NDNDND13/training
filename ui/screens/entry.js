// Erfassung einer Übung (#/erfassung/<id>), DESIGN.md „Erfassungsbildschirm“ – ohne Scrollen,
// feste Reihenfolge: Kopf, Piktogramm-Bühne, Satz-Kacheln, Wertfelder, großer Knopf.

import { findExercise, displayChip, exerciseSettings, weightMode, isPerSide } from '../../domain/exercises.js';
import { entryState, setTiles, lastTimeSet, prefill, projectedSets, MAX_TILES } from '../../domain/entry.js';
import { previousTrainingFor, setsOf } from '../../domain/training.js';
import { TRAINING_ROUTE, SECS_STEP, entryRoute, exerciseSettingsRoute } from '../../domain/ui-state.js';
import { escapeHtml, formatKg, setShort } from '../format.js';
import { stagePictogram } from '../pictogram.js';
import { iconPen, iconStopwatch, iconMoon, iconSun } from '../icons.js';
import { renderTimer } from '../timer.js';

// Entwurf aus ui.entry, wenn er zu dieser Übung und diesem Satz passt; sonst frisch vorbelegt.
function draftFor(view, exerciseId, setNo) {
  const e = view.ui && view.ui.entry;
  if (e && e.exerciseId === exerciseId && e.setNo === setNo) return e;
  return { exerciseId, setNo, planned: {}, editingSetNo: null, extraSetNo: null, ...prefill(view.data, view.ui, exerciseId, setNo, view.catalog) };
}

function tile(t, count) {
  const short = count >= 4;
  const label = short ? `${t.setNo}.` : `Satz ${t.setNo}`;
  const pen = t.state === 'saved' ? `<span class="set-tile__pen">${iconPen(18)}</span>` : '';
  const last = t.last ? setShort(t.last) : t.extra ? 'extra' : '–';
  const today =
    t.state === 'saved' ? setShort(t.today) : t.state === 'current' ? 'jetzt' : t.next ? setShort(t.next) : '–';
  const sr =
    t.state === 'saved' ? ', gespeichert, ändern' : t.state === 'current' ? ', jetzt dran' : t.state === 'planning' ? ', wird geplant' : ', vorplanen';
  const action =
    t.state === 'saved'
      ? `data-action="openEditSet" data-set-no="${t.setNo}"`
      : `data-action="ui.planSet" data-set-no="${t.setNo}"`;
  return (
    `<li><button type="button" class="set-tile set-tile--${t.state}" ${action} aria-label="${escapeHtml(`${label}${sr}`)}">` +
    `<span class="set-tile__label">${label}${pen}</span>` +
    `<span class="set-tile__last">zuletzt<br>${escapeHtml(last)}</span>` +
    `<span class="set-tile__today">${escapeHtml(today)}</span></button></li>`
  );
}

function addTile(setNo) {
  return `<li class="set-tiles__add-item"><button type="button" class="set-tile set-tile--add" data-action="ui.addExtraSet" data-set-no="${setNo}" aria-label="Extra-Satz hinzufügen"><span class="set-tile__plus">+</span><span class="set-tile__label">Satz</span></button></li>`;
}

export function stepper(action, delta, what, attr = 'delta') {
  return (
    `<div class="stepper">` +
    `<button type="button" class="stepper__btn" data-action="${action}" data-${attr}="${-delta}" aria-label="${what} weniger">−</button>` +
    `<button type="button" class="stepper__btn" data-action="${action}" data-${attr}="${delta}" aria-label="${what} mehr">+</button></div>`
  );
}

// Wertfeld Gewicht (auch im Blatt „Satz ändern“): Zahl gestrichelt → Zifferntastatur, +/− nach Leiter.
// Mit `suggest` wird der Hinweis zum Knopf, der das vorgeschlagene Gewicht übernimmt.
// `wrap`: längerer Hinweis, darf zweizeilig werden (Vorschläge zum Antippen dürfen das immer).
export function weightField(label, weight, note, suggest = null, wrap = false) {
  const value = weight === null || weight === undefined ? '–' : formatKg(weight);
  const long = suggest !== null || wrap;
  const noteClass = `value-field__last${note && note.startsWith('↑') ? ' value-field__last--up' : ''}${long ? ' value-field__last--wrap' : ''}`;
  const noteHtml =
    suggest === null
      ? `<span class="${noteClass}">${note ? escapeHtml(note) : '&nbsp;'}</span>`
      : `<button type="button" class="${noteClass} value-field__suggest" data-action="ui.setWeight" data-weight="${suggest}">${escapeHtml(note)}</button>`;
  return (
    `<div class="value-field">` +
    `<span class="value-field__label">${escapeHtml(label)}</span>` +
    `<button type="button" class="value-field__value value-field__value--tap" data-action="ui.openKeypad" data-target="entry-weight" aria-label="Gewicht eingeben"><span class="value-field__num">${value}</span><span class="value-field__unit">kg</span></button>` +
    noteHtml +
    `${stepper('ui.adjustWeight', 1, 'Gewicht', 'dir')}</div>`
  );
}

// Mit `raise` ({ exerciseId, target }) steht darunter der Knopf „↑ Ziel …“, der das Ziel der Übung erhöht.
// `perSide`: einseitige Übung – volle Breite „Satz 2 · Wdh. je Seite“, schmal „Satz 2 · je Seite“ (die Einheit
// steht neben der Zahl); so bleibt die Beschriftung einzeilig.
export function amountLabel(mode, full, setNo, perSide = false) {
  const secs = mode === 'secs';
  const unit = secs ? (full ? 'Sekunden' : 'Sek.') : 'Wdh.';
  if (!perSide) return `Satz ${setNo} · ${unit}`;
  return full ? `Satz ${setNo} · ${unit} je Seite` : `Satz ${setNo} · je Seite`;
}

export function amountField(values, mode, full, setNo, raise = null, perSide = false) {
  const secs = mode === 'secs';
  const value = secs ? values.secs : values.reps;
  const raiseHtml = raise
    ? `<button type="button" class="value-field__last value-field__last--up value-field__last--wrap value-field__suggest value-field__raise" data-action="raiseGoal" data-exercise-id="${escapeHtml(raise.exerciseId)}" data-target="${raise.target}" aria-label="Ziel auf ${raise.target} ${secs ? 'Sekunden' : 'Wiederholungen'} erhöhen">↑ Ziel ${raise.target} ${secs ? 'Sek.' : 'Wdh.'}</button>`
    : '';
  const valueHtml = `<span class="value-field__value"><span class="value-field__num">${value ?? '–'}</span><span class="value-field__unit">${secs ? 'Sek.' : 'Wdh.'}</span></span>`;
  // Volle Breite: Knopf neben der Zahl (kostet keine Höhe), sonst darunter.
  return (
    `<div class="value-field${full ? ' value-field--full' : ''}">` +
    `<span class="value-field__label">${amountLabel(mode, full, setNo, perSide)}</span>` +
    (full && raise ? `<div class="value-field__row">${valueHtml}${raiseHtml}</div>` : valueHtml + raiseHtml) +
    `${secs ? stepper('ui.adjustSecs', SECS_STEP, 'Sekunden') : stepper('ui.adjustReps', 1, 'Wiederholungen')}</div>`
  );
}

// Timer-Knopf oben rechts und Geräte-Notiz unten links – beide verschwinden, solange der Timer läuft.
function stageExtras(view, exerciseId, holdStart) {
  const timer = view.ui && view.ui.timer;
  if (timer) return renderTimer(timer, view.now ?? timer.startedAt, { holdStart });
  const note = exerciseSettings(view.data, view.catalog, exerciseId).note;
  const noteTag = note
    ? `<button type="button" class="stage-note" data-action="ui.openSheet" data-sheet="note" data-exercise-id="${escapeHtml(exerciseId)}" aria-label="Geräte-Notiz: ${escapeHtml(note)}, ändern">${escapeHtml(note)}</button>`
    : `<button type="button" class="stage-note stage-note--empty" data-action="ui.openSheet" data-sheet="note" data-exercise-id="${escapeHtml(exerciseId)}">+ Notiz</button>`;
  return `<button type="button" class="timer-button" data-action="startTimer">${iconStopwatch()}<span>Timer</span></button>${noteTag}`;
}

// Schalter Bildschirm (DESIGN.md „wake-toggle“): feste 112 × 56 px, Symbol und Wort wechseln.
function wakeToggle(data) {
  const on = data.settings && data.settings.wakeMode === 'on';
  return (
    `<button type="button" class="wake-toggle${on ? ' wake-toggle--on' : ''}" data-action="setWakeMode" data-mode="${on ? 'auto' : 'on'}" aria-label="Bildschirm: ${on ? 'bleibt an' : 'Auto-Sperre'}">` +
    `${on ? iconSun() : iconMoon()}<span>${on ? 'Bleibt an' : 'Auto-Sperre'}</span></button>`
  );
}

// „zuletzt 40 kg“: derselbe Satz im letzten Training; beim Extra-Satz der letzte Satz dort.
function lastWeightNote(view, training, exerciseId, setNo) {
  if (!training) return '';
  let set = lastTimeSet(view.data, training.id, exerciseId, setNo);
  if (!set) {
    const prev = previousTrainingFor(view.data, exerciseId, training.startedAt);
    const sets = prev ? setsOf(prev, exerciseId) : [];
    set = sets.length && setNo > sets.length ? sets[sets.length - 1] : null;
  }
  return set && typeof set.weight === 'number' ? `zuletzt ${formatKg(set.weight)} kg` : '';
}

export function render(view, { exerciseId }) {
  const entry = findExercise(view.catalog, exerciseId);
  const name = entry ? entry.nm : exerciseId;
  const chip = entry ? displayChip(entry.chip) : '';
  const wmode = weightMode(view.data, view.catalog, exerciseId);
  const weighted = wmode !== 'none';
  const uiEntry = view.ui && view.ui.entry;
  const { training, goal, setNo, allDone, extra } = entryState(view.data, exerciseId, view.catalog, uiEntry);
  const draft = draftFor(view, exerciseId, setNo);
  const tiles = setTiles(view.data, training, exerciseId, view.catalog, draft);
  const planningNo = !allDone && draft.editingSetNo !== null && draft.editingSetNo > setNo ? draft.editingSetNo : null;
  const values = planningNo ? projectedSets(draft, planningNo)[planningNo] : draft;
  const fieldNo = planningNo ?? setNo;

  const progress = allDone ? '<b>Alle Sätze ✓</b>' : extra ? `Satz <b>${setNo}</b> · extra` : `Satz <b>${setNo} von ${goal.sets}</b>`;
  const canSave = wmode !== 'required' || draft.weight !== null;
  let button;
  if (allDone) button = `<button type="button" class="button-primary entry__save" data-action="ui.navigate" data-route="${TRAINING_ROUTE}">Übung fertig</button>`;
  else if (planningNo) button = `<button type="button" class="button-primary entry__save" data-action="ui.endPlanning">Übernehmen ✓</button>`;
  else
    button = `<button type="button" class="button-primary entry__save${canSave ? '' : ' button-primary--off'}" data-action="saveSet"${canSave ? '' : ' disabled aria-disabled="true"'}>Satz fertig ✓</button>`;

  const showAdd = allDone && tiles.length < MAX_TILES;
  const count = tiles.length + (showAdd ? 1 : 0);
  // Bei Satz 1 ein Hinweis, wenn das letzte Training eine Erhöhung, Rückstufung, ein leichteres Gewicht
  // (Pause, Stillstand) oder ein höheres Ziel nahelegt. Gewicht und Ziel bleiben; ändert Nik das Gewicht, entfällt er.
  const fresh = setNo === 1 && !allDone && !planningNo ? prefill(view.data, view.ui, exerciseId, 1, view.catalog) : null;
  const hint = fresh && fresh.hint && fresh.weight === draft.weight ? fresh.hint : null;
  const suggest = hint && typeof fresh.hintWeight === 'number' ? fresh.hintWeight : null;
  const kg = suggest === null ? '' : `${formatKg(suggest)}\u00a0kg`;
  const suggestText =
    hint === 'pause' ? `↓\u00a0${kg} nach Pause` : hint === 'stall' ? `↓\u00a0${kg} nach 3× gleich` : `${hint === 'up' ? '↑' : '↓'}\u00a0${kg} probieren`;
  const plain = hint === 'pause' ? '↓ nach Pause leichter' : hint === 'stall' ? '3× gleich – leichter probieren?' : null;
  let note = allDone || planningNo ? '' : suggest !== null ? suggestText : plain ?? lastWeightNote(view, training, exerciseId, setNo);
  const raise = hint === 'goal' ? { exerciseId, target: fresh.hintTarget } : null;
  // Wahlweises Zusatzgewicht: leeres Feld heißt „ohne Gewicht“ (+ wählt die erste Stufe).
  if (wmode === 'optional' && values.weight === null && !note) note = 'ohne Gewicht';

  const fields = `<div class="value-fields">${weighted ? weightField(`Satz ${fieldNo} · Gewicht`, values.weight, note, suggest, hint === 'pause' || hint === 'stall') : ''}${amountField(values, goal.mode, !weighted, fieldNo, raise, isPerSide(exerciseId))}</div>`;
  // Alle Sätze fertig: Wertfelder unsichtbar (Platz bleibt, nichts springt), stattdessen ein Hinweis.
  const valueArea = allDone
    ? `<div class="value-done"><div class="value-done__space" aria-hidden="true">${fields}</div><p class="value-done__text">Zum Ändern einen Satz antippen</p></div>`
    : fields;

  return (
    `<div class="entry__top"><button type="button" class="back-link" data-action="ui.navigate" data-route="${TRAINING_ROUTE}">‹ Zurück</button>` +
    `${wakeToggle(view.data)}</div>` +
    `<section class="screen entry" aria-labelledby="screen-title">` +
    // Kopf in zwei festen Zeilen-Blöcken: Name (höchstens 2 Zeilen), darunter Gerätechip | „Satz x von y“.
    `<div class="entry__head"><h1 class="title entry__name" id="screen-title"><button type="button" class="entry__name-link" data-action="ui.navigate" data-route="${escapeHtml(exerciseSettingsRoute(exerciseId, entryRoute(exerciseId)))}" aria-label="${escapeHtml(name)}, Einstellungen öffnen">${escapeHtml(name)}<span class="entry__name-more" aria-hidden="true"> ›</span></button></h1>` +
    `<div class="entry__meta">${chip ? `<span class="chip chip--machine">${escapeHtml(chip)}</span>` : ''}` +
    `<p class="entry__progress">${progress}</p></div></div>` +
    `<div class="stage${goal.mode === 'secs' ? ' stage--hold' : ''}" data-action="toggleStageFrame">${stagePictogram(entry)}${stageExtras(view, exerciseId, goal.mode === 'secs' && !allDone)}</div>` +
    `<ol class="set-tiles set-tiles--${Math.min(count, 5)}">${tiles.map((t) => tile(t, count)).join('')}${showAdd ? addTile(tiles.length + 1) : ''}</ol>` +
    valueArea +
    `${button}</section>`
  );
}
