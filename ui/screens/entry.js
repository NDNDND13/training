// Erfassung einer Übung (#/erfassung/<id>), DESIGN.md „Erfassungsbildschirm“ – ohne Scrollen,
// feste Reihenfolge: Kopf, Piktogramm-Bühne, Satz-Kacheln, Wertfelder, großer Knopf.

import { findExercise, hasWeight, displayChip, exerciseSettings } from '../../domain/exercises.js';
import { entryState, setTiles, lastTimeSet, prefill, projectedSets, MAX_TILES } from '../../domain/entry.js';
import { previousTrainingFor, setsOf } from '../../domain/training.js';
import { TRAINING_ROUTE, SECS_STEP } from '../../domain/ui-state.js';
import { escapeHtml, formatKg, setShort } from '../format.js';
import { stagePictogram } from '../pictogram.js';
import { iconPen, iconStopwatch, iconMoon, iconSun } from '../icons.js';
import { renderTimer } from '../timer.js';

// Entwurf aus ui.entry, wenn er zu dieser Übung und diesem Satz passt; sonst frisch vorbelegt.
function draftFor(view, exerciseId, setNo) {
  const e = view.ui && view.ui.entry;
  if (e && e.exerciseId === exerciseId && e.setNo === setNo) return e;
  return { exerciseId, setNo, planned: {}, editingSetNo: null, extraSetNo: null, ...prefill(view.data, view.ui, exerciseId, setNo) };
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
export function weightField(label, weight, note) {
  const value = weight === null || weight === undefined ? '–' : formatKg(weight);
  return (
    `<div class="value-field">` +
    `<span class="value-field__label">${escapeHtml(label)}</span>` +
    `<button type="button" class="value-field__value value-field__value--tap" data-action="ui.openKeypad" data-target="entry-weight" aria-label="Gewicht eingeben"><span class="value-field__num">${value}</span><span class="value-field__unit">kg</span></button>` +
    `<span class="value-field__last${note && note.startsWith('↑') ? ' value-field__last--up' : ''}">${note ? escapeHtml(note) : '&nbsp;'}</span>` +
    `${stepper('ui.adjustWeight', 1, 'Gewicht', 'dir')}</div>`
  );
}

export function amountField(values, mode, full) {
  const secs = mode === 'secs';
  const value = secs ? values.secs : values.reps;
  return (
    `<div class="value-field${full ? ' value-field--full' : ''}">` +
    `<span class="value-field__label">${secs ? 'Sekunden' : 'Wdh.'}</span>` +
    `<span class="value-field__value"><span class="value-field__num">${value ?? '–'}</span><span class="value-field__unit">${secs ? 'Sek.' : 'Wdh.'}</span></span>` +
    `${secs ? stepper('ui.adjustSecs', SECS_STEP, 'Sekunden') : stepper('ui.adjustReps', 1, 'Wiederholungen')}</div>`
  );
}

// Timer-Knopf oben rechts und Geräte-Notiz unten links – beide verschwinden, solange der Timer läuft.
function stageExtras(view, exerciseId) {
  const timer = view.ui && view.ui.timer;
  if (timer) return renderTimer(timer, view.now ?? timer.startedAt);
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
  const weighted = hasWeight(entry);
  const uiEntry = view.ui && view.ui.entry;
  const { training, goal, setNo, allDone, extra } = entryState(view.data, exerciseId, view.catalog, uiEntry);
  const draft = draftFor(view, exerciseId, setNo);
  const tiles = setTiles(view.data, training, exerciseId, view.catalog, draft);
  const planningNo = !allDone && draft.editingSetNo !== null && draft.editingSetNo > setNo ? draft.editingSetNo : null;
  const values = planningNo ? projectedSets(draft, planningNo)[planningNo] : draft;
  const fieldNo = planningNo ?? setNo;

  const progress = allDone ? '<b>Alle Sätze ✓</b>' : extra ? `Satz <b>${setNo}</b> · extra` : `Satz <b>${setNo} von ${goal.sets}</b>`;
  const canSave = !weighted || draft.weight !== null;
  let button;
  if (allDone) button = `<button type="button" class="button-primary entry__save" data-action="ui.navigate" data-route="${TRAINING_ROUTE}">Übung fertig</button>`;
  else if (planningNo) button = `<button type="button" class="button-primary entry__save" data-action="ui.endPlanning">Übernehmen ✓</button>`;
  else
    button = `<button type="button" class="button-primary entry__save${canSave ? '' : ' button-primary--off'}" data-action="saveSet"${canSave ? '' : ' disabled aria-disabled="true"'}>Satz fertig ✓</button>`;

  const showAdd = allDone && tiles.length < MAX_TILES;
  const count = tiles.length + (showAdd ? 1 : 0);
  // Unter Satz 1 ein Pfeil, wenn das letzte Training eine Erhöhung bzw. Rückstufung nahelegt.
  // Das Gewicht bleibt wie beim letzten Mal; ändert Nik es, entfällt der Hinweis.
  const fresh = setNo === 1 && !allDone && !planningNo ? prefill(view.data, view.ui, exerciseId, 1) : null;
  const hint = fresh && fresh.hint && fresh.weight === draft.weight ? fresh.hint : null;
  const note = allDone || planningNo ? '' : hint === 'up' ? '↑ Gewicht erhöhen' : hint === 'down' ? '↓ Gewicht senken' : lastWeightNote(view, training, exerciseId, setNo);

  return (
    `<div class="entry__top"><button type="button" class="back-link" data-action="ui.navigate" data-route="${TRAINING_ROUTE}">‹ Zurück</button>` +
    `${wakeToggle(view.data)}</div>` +
    `<section class="screen entry" aria-labelledby="screen-title">` +
    `<div class="entry__head"><h1 class="title entry__name" id="screen-title">${escapeHtml(name)}</h1>` +
    (chip ? `<span class="chip chip--machine">${escapeHtml(chip)}</span>` : '') +
    `</div><p class="entry__progress">${progress}</p>` +
    `<div class="stage" data-action="toggleStageFrame">${stagePictogram(entry)}${stageExtras(view, exerciseId)}</div>` +
    `<ol class="set-tiles set-tiles--${Math.min(count, 5)}">${tiles.map((t) => tile(t, count)).join('')}${showAdd ? addTile(tiles.length + 1) : ''}</ol>` +
    `<div class="value-fields">${weighted ? weightField(`Satz ${fieldNo} · Gewicht`, values.weight, note) : ''}${amountField(values, goal.mode, !weighted)}</div>` +
    `${button}</section>`
  );
}
