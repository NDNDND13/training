// Checkliste des laufenden Trainings (#/training), ohne Tab-Leiste: Übungen in freier Reihenfolge.
// Erledigt wird nur berechnet (AD-4); erledigte Zeilen bleiben an ihrem Platz und gleich hoch.

import { findExercise, hasWeight, displayChip } from '../../domain/exercises.js';
import { setsOf, isDone, doneCount, previousTrainingFor, skippedStreak, plannedExerciseIds } from '../../domain/training.js';
import { entryRoute, DEFAULT_ROUTE, TODAY_PICKER_ROUTE } from '../../domain/ui-state.js';
import { escapeHtml, formatKg, doneText, setCount } from '../format.js';
import { listPictogram } from '../pictogram.js';
import { iconCheck, iconPlus } from '../icons.js';

// „zuletzt 40 kg“ (höchstes Gewicht im letzten Training dieser Übung, AD-11);
// ohne Gewicht „zuletzt 12 Wdh.“ bzw. „zuletzt 45 Sek.“ des ersten Satzes.
export function lastText(data, entry, exerciseId, beforeStartedAt) {
  const prev = previousTrainingFor(data, exerciseId, beforeStartedAt);
  if (!prev) return '';
  const sets = setsOf(prev, exerciseId);
  const weights = sets.map((s) => s.weight).filter((w) => typeof w === 'number' && Number.isFinite(w));
  if (hasWeight(entry) && weights.length) return `zuletzt ${formatKg(Math.max(...weights))} kg`;
  const first = sets[0];
  if (first && typeof first.secs === 'number') return `zuletzt ${first.secs} Sek.`;
  if (first && typeof first.reps === 'number') return `zuletzt ${first.reps} Wdh.`;
  return '';
}

function row(view, training, exerciseId) {
  const entry = findExercise(view.catalog, exerciseId);
  const name = entry ? entry.nm : exerciseId;
  const chip = entry ? displayChip(entry.chip) : '';
  const last = lastText(view.data, entry, exerciseId, training.startedAt);
  const done = isDone(training, exerciseId);
  // Hinweis „ausgelassen“ (FR-8): verschwindet, sobald heute ein Satz gespeichert ist.
  const skipped = !done && skippedStreak(view.data, training.planId, exerciseId, training.startedAt);
  const skipNote = skipped ? `<span class="skip-note"><span class="skip-note__dot" aria-hidden="true">!</span>3× ausgelassen</span>` : '';
  // Spontane Übung (FR-6a): Zusatz „nur heute“ als Text.
  const extra = (training.extraExerciseIds || []).includes(exerciseId) ? `<span class="today-note">nur heute</span>` : '';
  const state = done
    ? `<span class="check-row__state check-row__state--done"><span class="check-row__check">${iconCheck(32)}</span><span class="check-row__done">erledigt · ${setCount(setsOf(training, exerciseId).length)}</span></span>`
    : `<span class="check-row__state" aria-hidden="true"><span class="check-row__chev">›</span></span>`;
  return (
    `<li><button type="button" class="check-row${done ? ' check-row--done' : ''}" data-action="ui.navigate" data-route="${escapeHtml(entryRoute(exerciseId))}">` +
    `${listPictogram(entry)}<span class="exercise-row__text"><span class="exercise-row__name">${escapeHtml(name)}</span>` +
    (chip || last
      ? `<span class="check-row__sub">${chip ? `<span class="chip">${escapeHtml(chip)}</span>` : ''}${last ? `<span class="check-row__last">${escapeHtml(last)}</span>` : ''}</span>`
      : '') +
    skipNote +
    extra +
    `</span>${state}</button></li>`
  );
}

export function render(view, { training }) {
  const rows = training.exerciseIds.map((id) => row(view, training, id)).join('');
  return (
    `<button type="button" class="back-link" data-action="ui.navigate" data-route="${DEFAULT_ROUTE}">‹ Start</button>` +
    `<section class="screen" aria-labelledby="screen-title"><h1 class="title" id="screen-title">${escapeHtml(training.planName)}</h1>` +
    `<p class="meta">${doneText(doneCount(training), plannedExerciseIds(training).length)}</p>` +
    `<ul class="card-list">${rows}</ul>` +
    `<button type="button" class="add-button today-add" data-action="ui.navigate" data-route="${TODAY_PICKER_ROUTE}">${iconPlus()}<span>Übung für heute</span></button></section>`
  );
}
