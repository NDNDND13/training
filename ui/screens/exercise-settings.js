// „Übungs-Einstellungen“ (#/uebung/<id>, FR-4, FR-13, FR-25): Piktogramm + Muskeln, Ziel (+/−),
// „Gemessen in“, „Schritte bei + und −“, Gewichtsleiter (Stufen mit Dialog zum Entfernen, „+ Stufe“ über die Zifferntastatur),
// Geräte-Notiz, „Fortschritt ansehen ›“. Änderungen gelten sofort.
// 0.45.1: unter dem Ziel die empfohlene Reserve (aus Übungstyp und Profil des Plan-Assistenten, nie gespeichert).

import { findExercise, hasWeight, displayChip, exerciseSettings, weightMode, isPerSide } from '../../domain/exercises.js';
import { EXERCISES_ROUTE, exerciseSettingsRoute, progressRoute, wizardForPlan } from '../../domain/ui-state.js';
import { recommendedReserve } from '../../domain/plan-generator.js';
import { runningTraining } from '../../domain/training.js';
import { escapeHtml, formatKg } from '../format.js';
import { startImage } from '../pictogram.js';
import { iconCross, iconPen } from '../icons.js';

// Laufendes Training mit schon gespeicherten Sätzen in der anderen Messart: Wechsel gilt erst beim nächsten Mal.
function runningModeHint(data, exerciseId, mode) {
  const running = runningTraining(data);
  const goal = running && running.goals ? running.goals[exerciseId] : null;
  if (!goal || goal.mode === mode || !running.sets.some((x) => x.exerciseId === exerciseId)) return '';
  const was = goal.mode === 'secs' ? 'Sekunden' : 'Wiederholungen';
  const now = mode === 'secs' ? 'Sekunden' : 'Wiederholungen';
  return `<p class="sheet__hint settings-mode-hint">Im laufenden Training bleibt es bei ${was}. ${now} gelten ab dem nächsten Training.</p>`;
}

function goalLine(label, value, field, id) {
  return (
    `<div class="goal-line"><span class="goal-line__label">${label}</span>` +
    `<button type="button" class="stepper__btn goal-line__btn" data-action="adjustGoalDirect" data-exercise-id="${id}" data-field="${field}" data-delta="-1" aria-label="${label} weniger">−</button>` +
    `<span class="goal-line__value">${value}</span>` +
    `<button type="button" class="stepper__btn goal-line__btn" data-action="adjustGoalDirect" data-exercise-id="${id}" data-field="${field}" data-delta="1" aria-label="${label} mehr">+</button></div>`
  );
}

function modeButton(id, mode, current, label) {
  const on = mode === current;
  return `<button type="button" class="mode-button${on ? ' mode-button--on' : ''}" data-action="setMode" data-exercise-id="${id}" data-mode="${mode}" aria-pressed="${on}">${on ? '✓ ' : ''}${label}</button>`;
}

// Schritte bei + und − (FR-13): „Gelernte Stufen“ | „1 kg“, gewählter mit ✓ und gelbem Rand wie „Gemessen in“.
function stepButton(id, step, current, label) {
  const on = step === current;
  return `<button type="button" class="mode-button${on ? ' mode-button--on' : ''}" data-action="setStepMode" data-exercise-id="${id}" data-step="${step}" aria-pressed="${on}">${on ? '✓ ' : ''}${label}</button>`;
}

// Zusatzgewicht bei Körpergewicht-Übungen: „Ohne“ | „Wahlweise“.
function extraButton(id, value, current, label) {
  const on = value === current;
  return `<button type="button" class="mode-button${on ? ' mode-button--on' : ''}" data-action="setExtraWeight" data-exercise-id="${id}" data-on="${value}" aria-pressed="${on}">${on ? '✓ ' : ''}${label}</button>`;
}

// Großer Sprung in der Leiter (über 15 %, ab 2,5 kg): eine Zwischenstufe vorschlagen; nur der erste.
function bigStepHint(ladder) {
  const steps = [...ladder].sort((a, b) => a - b);
  const i = steps.findIndex((a, n) => n + 1 < steps.length && a >= 2.5 && (steps[n + 1] - a) / a > 0.15);
  if (i < 0) return '';
  const [a, b] = [steps[i], steps[i + 1]];
  const pct = Math.round(((b - a) / a) * 100);
  const mid = Math.round(((a + b) / 2) * 4) / 4;
  return `<p class="sheet__hint">Großer Sprung von ${formatKg(a)} auf ${formatKg(b)} kg (+${pct} %). Eine Zwischenstufe (z. B. ${formatKg(mid)} kg) macht das Steigern leichter – mit „+ Stufe“ hinzufügen.</p>`;
}

export function render(view, { exerciseId, back: backRoute = null }) {
  const entry = findExercise(view.catalog, exerciseId);
  // Aus der Erfassung geöffnet: „‹ Zurück“ führt wieder dorthin, sonst zur Übungsliste.
  const back = backRoute
    ? `<button type="button" class="back-link" data-action="ui.navigate" data-route="${escapeHtml(backRoute)}">‹ Zurück</button>`
    : `<button type="button" class="back-link" data-action="ui.navigate" data-route="${EXERCISES_ROUTE}">‹ Übungen</button>`;
  if (!entry) return `${back}<section class="screen"><p class="placeholder">Diese Übung gibt es nicht.</p></section>`;
  const id = escapeHtml(entry.id);
  const s = exerciseSettings(view.data, view.catalog, entry.id);
  const chip = displayChip(entry.chip);
  const wmode = weightMode(view.data, view.catalog, entry.id);
  // Zusatzgewicht nur bei Körpergewicht und Klimmzugstange; beim Band zählt die Bandstärke (Notiz).
  const bodyweight = !hasWeight(entry) && entry.chip !== 'Widerstandsband';
  const ladder = wmode !== 'none'
    ? `<div class="ladder">${s.ladder
        .map(
          (w) =>
            `<button type="button" class="ladder-step" data-action="openDialog" data-dialog="remove-step" data-exercise-id="${id}" data-weight="${w}" aria-label="${formatKg(w)} kg entfernen">${formatKg(w)} <span class="ladder-step__x">${iconCross(18)}</span></button>`
        )
        .join('')}<button type="button" class="ladder-add" data-action="ui.openKeypad" data-target="ladder" data-exercise-id="${id}">+ Stufe</button></div>` +
      (s.ladder.length ? (s.step === 'kg1' ? '' : bigStepHint(s.ladder)) : `<p class="sheet__hint">Noch keine Stufen. Jedes eingetippte Gewicht wird zur Stufe.</p>`)
    : `<p class="placeholder">Diese Übung wird ohne Gewicht gemessen – keine Gewichtsleiter.</p>`;
  // Empfohlene Reserve: nur für Übungen des Plan-Assistenten in Wiederholungen (Halteübungen ohne)
  const wizard = view.ui && view.ui.wizard ? wizardForPlan(view.ui.wizard, view.now) : null;
  const rir = recommendedReserve(entry.id, wizard && wizard.profile, s.mode);
  const reserve = Number.isInteger(rir) ? `<p class="sheet__hint settings-reserve">Empfohlene Reserve: etwa ${rir} ${rir === 1 ? 'Wiederholung' : 'Wiederholungen'}</p>` : '';
  const note = s.note
    ? `<button type="button" class="note-field" data-action="ui.openSheet" data-sheet="note" data-exercise-id="${id}"><span class="note-field__text">${escapeHtml(s.note)}</span><span class="note-field__edit">Ändern ${iconPen(18)}</span></button>`
    : `<button type="button" class="note-field note-field--empty" data-action="ui.openSheet" data-sheet="note" data-exercise-id="${id}"><span class="note-field__text">+ Notiz</span></button>`;
  return (
    `${back}<section class="screen" aria-labelledby="screen-title"><h1 class="title" id="screen-title">${escapeHtml(entry.nm)}</h1>` +
    `<div class="settings-head"><span class="settings-head__pik" aria-hidden="true">${startImage(entry)}</span>` +
    `<span class="settings-head__text">${chip ? `<span class="chip">${escapeHtml(chip)}</span>` : ''}<span class="settings-head__mu">${escapeHtml(entry.mu || '')}</span></span></div>` +
    `<h2 class="section-title">Ziel</h2><div class="settings-card">${goalLine('Sätze', s.sets, 'sets', id)}${goalLine(s.mode === 'secs' ? 'Ziel-Sekunden' : 'Ziel-Wdh.', s.target, 'target', id)}` +
    `<p class="sheet__hint">${isPerSide(entry.id) ? `${s.mode === 'secs' ? 'Sekunden' : 'Wiederholungen'} je Seite. ` : ''}Gilt in allen Plänen.</p>${reserve}</div>` +
    `<h2 class="section-title">Gemessen in</h2><div class="mode-row">${modeButton(id, 'reps', s.mode, 'Wiederholungen')}${modeButton(id, 'secs', s.mode, 'Sekunden')}</div>` +
    runningModeHint(view.data, entry.id, s.mode) +
    (bodyweight
      ? `<h2 class="section-title">Zusatzgewicht</h2><div class="mode-row">${extraButton(id, false, s.extraWeight, 'Ohne')}${extraButton(id, true, s.extraWeight, 'Wahlweise')}</div>` +
        `<p class="sheet__hint">„Wahlweise“: In der Erfassung gibt es ein Gewichtsfeld; leer heißt ohne Gewicht.</p>`
      : '') +
    (wmode !== 'none'
      ? `<h2 class="section-title">Schritte bei + und −</h2><div class="mode-row">${stepButton(id, 'ladder', s.step, 'Gelernte Stufen')}${stepButton(id, 'kg1', s.step, '1 kg')}</div>`
      : '') +
    `<h2 class="section-title">Gewichtsleiter</h2>${ladder}` +
    `<h2 class="section-title">Geräte-Notiz</h2>${note}` +
    `<button type="button" class="plan-card plan-card--button settings-progress" data-action="ui.navigate" data-route="${escapeHtml(progressRoute(entry.id, exerciseSettingsRoute(entry.id, backRoute)))}"><span class="plan-card__name">Fortschritt ansehen</span><span class="plan-card__right">›</span></button></section>`
  );
}
