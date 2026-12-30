// Blätter von unten (DESIGN.md „Blatt“, „Namens-Blatt“, „Wahlknopf“).
// Höchstens eine Überlagerung gleichzeitig (ui.overlay); Tipp auf den Schleier schließt.

import { iconDumbbell, iconHouseOutline, iconCheck } from './icons.js';
import { setDetail, formatKg, escapeHtml } from './format.js';
import { renderKeypad } from './keypad.js';
import { renderDialog } from './dialog.js';
import { weightMode, isPerSide } from '../domain/exercises.js';
import { weightField, amountField } from './screens/entry.js';
import { renderCoreSessionSheet, renderCoreWeekSheet } from './screens/coach.js';
import { renderHealthSheet } from './screens/plan-wizard.js';

function sheet(titleText, body) {
  return (
    `<div class="scrim" data-action="ui.closeOverlay"></div>` +
    `<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">` +
    `<h2 class="sheet__title" id="sheet-title">${titleText}</h2>${body}</div>`
  );
}

const cancelButton = '<button type="button" class="button-cancel" data-action="ui.closeOverlay">Abbrechen</button>';

function choice(kind, icon, title, hint) {
  return `<button type="button" class="choice-button" data-action="ui.openSheet" data-sheet="plan-name" data-plan-kind="${kind}">${icon}<b class="choice-button__title">${title}</b><span class="choice-button__hint">${hint}</span></button>`;
}

function renderNewPlanSheet() {
  return sheet(
    'Neuer Plan',
    `<div class="choice-list">${choice('studio', iconDumbbell(), 'Studio-Plan', 'mit Übungen und Sätzen')}${choice('home', iconHouseOutline(), 'Heim-Einheit', 'nur abhaken')}</div>` +
      `<div class="sheet__buttons">${cancelButton}</div>`
  );
}

// Textfeld ungesteuert (AD-15): kein value aus dem Zustand, Tippen zeichnet nicht neu.
function renderPlanNameSheet(overlay) {
  const kind = overlay.planKind === 'home' ? 'home' : 'studio';
  const title = kind === 'home' ? 'Name der Heim-Einheit' : 'Name des Studio-Plans';
  const error = overlay.error ? ' text-field--error' : '';
  return sheet(
    title,
    `<input id="plan-name" class="text-field${error}" type="text" name="plan-name" aria-labelledby="sheet-title"${overlay.error ? ' aria-invalid="true"' : ''} autocomplete="off" autocapitalize="sentences" enterkeyhint="done" spellcheck="false" maxlength="60" data-plan-kind="${kind}">` +
      `<div class="sheet__buttons"><button type="button" class="button-continue" data-action="submitPlanName" data-plan-kind="${kind}">Anlegen</button>${cancelButton}</div>`
  );
}

// Vorschlag (AD-14): Erhöhung (Gewicht oder Ziel) gelb, Rückstufung weiß (Gelb nur für Positives).
function suggestionBox(sg) {
  if (!sg) return '';
  if (sg.kind === 'goal') return `<p class="toast__hint toast__hint--up">↑ Nächstes Mal Ziel erhöhen: ${sg.target} ${sg.mode === 'secs' ? 'Sek.' : 'Wdh.'}</p>`;
  if (sg.kind === 'up') return `<p class="toast__hint toast__hint--up">↑ Nächstes Mal Gewicht erhöhen: ${formatKg(sg.weight)} kg</p>`;
  return `<p class="toast__hint toast__hint--down">Nächstes Mal eine Stufe zurück: ${formatKg(sg.weight)} kg</p>`;
}

// Bestätigung nach dem Speichern (DESIGN.md „Bestätigung“): fast deckend, Haken, Satz, Werte.
function renderToast(overlay) {
  return (
    `<div class="toast" role="status" aria-live="polite">` +
    `<span class="toast__check">${iconCheck(96)}</span>` +
    `<p class="toast__title">Satz ${overlay.setNo} erledigt</p>` +
    `<p class="toast__detail">${setDetail(overlay)}</p>${suggestionBox(overlay.suggestion)}</div>`
  );
}

// Abfrage „Vier Wochen Hinhören“ (Spec 7-10) statt der Bestätigung nach dem Messsatz: wie die Bestätigung,
// darunter +0 … „+5 und mehr“ in zwei festen Reihen und „Ohne Angabe“. Schließt nicht von selbst; nichts scrollt.
function renderReserve(overlay) {
  const ids = `data-training-id="${escapeHtml(overlay.trainingId)}" data-set-id="${escapeHtml(overlay.setId)}"`;
  const buttons = [0, 1, 2, 3, 4, 5]
    .map((x) =>
      x < 5
        ? `<button type="button" class="reserve__plus" data-action="recordReserve" ${ids} data-plus="${x}" aria-label="noch ${x} geschafft">+${x}</button>`
        : `<button type="button" class="reserve__plus" data-action="recordReserve" ${ids} data-plus="${x}" aria-label="noch 5 oder mehr geschafft">+5 <span class="reserve__more">und mehr</span></button>`
    )
    .join('');
  return (
    `<div class="toast reserve" role="dialog" aria-modal="true" aria-labelledby="reserve-title">` +
    `<span class="toast__check reserve__check">${iconCheck(64)}</span>` +
    `<p class="toast__title" id="reserve-title">Satz ${overlay.setNo} erledigt</p>` +
    `<p class="toast__detail">${setDetail(overlay)}</p>${suggestionBox(overlay.suggestion)}` +
    `<p class="reserve__question">Nach ‚noch zwei‘ noch geschafft:</p>` +
    `<div class="reserve__grid">${buttons}</div>` +
    `<button type="button" class="button-cancel reserve__skip" data-action="ui.closeOverlay">Ohne Angabe</button></div>`
  );
}

// Blatt „Satz x ändern“ (FR-15): Wertfelder, „Änderung speichern“, „Satz löschen“, „Abbrechen“.
function renderEditSetSheet(o, view) {
  // Im laufenden Training kennt das Blatt die Übung über die Erfassung.
  const exerciseId = o.exerciseId ?? (view && view.ui && view.ui.entry ? view.ui.entry.exerciseId : null);
  return sheet(
    `Satz ${o.setNo} ändern`,
    `<div class="value-fields">${o.weighted ? weightField(`Satz ${o.setNo} · Gewicht`, o.weight, '') : ''}${amountField(o, o.mode, !o.weighted, o.setNo, null, isPerSide(exerciseId))}</div>` +
      `<div class="sheet__buttons"><button type="button" class="button-continue" data-action="saveEditSet">Änderung speichern</button>${cancelButton}</div>` +
      `<div class="sheet__danger"><button type="button" class="button-outline" data-action="openDialog" data-dialog="delete-set" data-set-id="${escapeHtml(o.setId)}" data-set-no="${o.setNo}">Satz löschen</button></div>`
  );
}

const extraSheets = {};
// Spätere Stories hängen hier eigene Blätter an: (overlay, view) → HTML.
export function registerSheet(name, fn) {
  extraSheets[name] = fn;
}

// Geräte-Notiz (Namens-Blatt): ungesteuertes Feld (AD-15), Wert wird beim Speichern gelesen; leer löscht.
function renderNoteSheet(o, view) {
  const own = view.data.exercises[o.exerciseId];
  const note = own && typeof own.note === 'string' ? own.note : '';
  return sheet(
    'Geräte-Notiz',
    `<input id="note-field" class="text-field" type="text" name="note" aria-labelledby="sheet-title" value="${escapeHtml(note)}" placeholder="z. B. Sitz Stufe 4" autocomplete="off" autocapitalize="sentences" enterkeyhint="done" spellcheck="false" maxlength="60">` +
      `<div class="sheet__buttons"><button type="button" class="button-continue" data-action="submitNote">Speichern</button>${cancelButton}</div>`
  );
}

// Umbenennen (Namens-Blatt): ungesteuertes Feld mit dem bisherigen Namen.
function renderRenameSheet(o, view) {
  const plan = view.data.plans.find((p) => p.id === o.planId);
  if (!plan) return '';
  const error = o.error ? ' text-field--error' : '';
  return sheet(
    plan.kind === 'home' ? 'Heim-Einheit umbenennen' : 'Plan umbenennen',
    `<input id="plan-name" class="text-field${error}" type="text" name="plan-name" aria-labelledby="sheet-title" value="${o.error ? '' : escapeHtml(plan.name)}"${o.error ? ' aria-invalid="true"' : ''} autocomplete="off" autocapitalize="sentences" enterkeyhint="done" spellcheck="false" maxlength="60" data-rename="1">` +
      `<div class="sheet__buttons"><button type="button" class="button-continue" data-action="submitRename">Speichern</button>${cancelButton}</div>`
  );
}

// Blatt „Brustpresse: Ziel“ (FR-4): Sätze 1–5 und Ziel-Wdh. bzw. Sekunden je +/−.
function goalRow(label, value, field) {
  return (
    `<div class="goal-line"><span class="goal-line__label">${label}</span>` +
    `<button type="button" class="stepper__btn goal-line__btn" data-action="ui.adjustGoal" data-field="${field}" data-delta="-1" aria-label="${label} weniger">−</button>` +
    `<span class="goal-line__value">${value}</span>` +
    `<button type="button" class="stepper__btn goal-line__btn" data-action="ui.adjustGoal" data-field="${field}" data-delta="1" aria-label="${label} mehr">+</button></div>`
  );
}

function renderGoalSheet(o, view) {
  const entry = (view.catalog || []).find((e) => e.id === o.exerciseId);
  const name = entry ? entry.nm : o.exerciseId;
  return sheet(
    `${escapeHtml(name)}: Ziel`,
    goalRow('Sätze', o.sets, 'sets') +
      goalRow(o.mode === 'secs' ? 'Ziel-Sekunden' : 'Ziel-Wdh.', o.target, 'target') +
      `<p class="sheet__hint">${isPerSide(o.exerciseId) ? `${o.mode === 'secs' ? 'Sekunden' : 'Wiederholungen'} je Seite. ` : ''}Gilt für diese Übung in allen Plänen.</p>` +
      `<div class="sheet__buttons"><button type="button" class="button-continue" data-action="saveGoal">Speichern</button>${cancelButton}</div>`
  );
}

// Ruhige Mitteilung mit „OK“ (z. B. ungültige Sicherungsdatei) – ohne technische Meldung.
function renderMessageSheet(o) {
  return sheet(escapeHtml(o.title || 'Hinweis'), `<p class="sheet__text">${escapeHtml(o.text || '')}</p><div class="sheet__buttons"><button type="button" class="button-continue" data-action="ui.closeAll">OK</button></div>`);
}

function renderSheetOverlay(overlay, view) {
  if (overlay.sheet === 'message') return renderMessageSheet(overlay);
  if (overlay.sheet === 'rename') return renderRenameSheet(overlay, view);
  if (overlay.sheet === 'goal') return renderGoalSheet(overlay, view);
  if (overlay.sheet === 'note') return renderNoteSheet(overlay, view);
  if (overlay.sheet === 'new-plan') return renderNewPlanSheet();
  if (overlay.sheet === 'plan-name') return renderPlanNameSheet(overlay);
  if (overlay.sheet === 'edit-set') return renderEditSetSheet(overlay, view);
  if (overlay.sheet === 'core-session') return renderCoreSessionSheet(overlay, view);
  if (overlay.sheet === 'core-week') return renderCoreWeekSheet(overlay, view);
  if (overlay.sheet === 'health-check') return renderHealthSheet(overlay);
  if (extraSheets[overlay.sheet]) return extraSheets[overlay.sheet](overlay, view);
  return '';
}

export function renderOverlay(view) {
  const overlay = view.ui && view.ui.overlay;
  if (overlay && overlay.kind === 'toast') return renderToast(overlay);
  if (overlay && overlay.kind === 'reserve') return renderReserve(overlay);
  if (overlay && (overlay.kind === 'keypad' || overlay.kind === 'dialog')) {
    const below = overlay.under ? renderSheetOverlay(overlay.under, view) : '';
    if (overlay.kind === 'dialog') return below + renderDialog(overlay, view);
    const exerciseId = overlay.under?.exerciseId ?? view.ui.entry?.exerciseId;
    const optional = overlay.target === 'entry-weight' && Boolean(exerciseId) && weightMode(view.data, view.catalog, exerciseId) === 'optional';
    return below + renderKeypad(overlay, overlay.target === 'ladder' ? 'Neue Stufe' : 'Gewicht eingeben', { optional });
  }
  if (!overlay || overlay.kind !== 'sheet') return '';
  return renderSheetOverlay(overlay, view);
}
