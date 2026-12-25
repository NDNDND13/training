// Bestätigungsdialog (DESIGN.md „Bestätigungsdialog“, EXPERIENCE.md „Doppeltipp-Schutz“):
// Der sichere Knopf liegt genau an der Tipp-Position (anchorY), der zerstörende 28 px darunter –
// oder darüber, wenn der Tipp in der unteren Bildschirmhälfte war (flip). Texte je Dialog in DIALOGS.

import { escapeHtml, formatKg } from './format.js';
import { runningTraining, doneCount, plannedExerciseIds, isEmptyTraining } from '../domain/training.js';
import { weekdayShort } from '../domain/dates.js';

// Je Dialog: (overlay, view) → { title, body, safe, danger }.
const DIALOGS = {
  'coach-stop': () => ({
    title: 'Einheit beenden?',
    body: 'Die Einheit wird nicht gespeichert.',
    safe: 'Weitermachen',
    danger: 'Beenden',
  }),
  'replace-data': (o) => {
    const d = new Date(Number(o.exportedAt));
    const date = Number.isNaN(d.getTime()) ? '' : ` vom ${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`;
    const nt = Number(o.trainings);
    const np = Number(o.plans);
    const t = nt === 1 ? '1 Training' : `${nt} Trainings`;
    const p = np === 1 ? '1 Plan' : `${np} Pläne`;
    return {
      title: 'Daten ersetzen?',
      body: `Sicherung${date}: ${t}, ${p}. Die Daten auf diesem iPhone werden ersetzt.`,
      safe: 'Behalten',
      danger: 'Ersetzen',
    };
  },
  'remove-step': (o) => ({
    title: `${formatKg(o.weight)} kg entfernen?`,
    body: 'Die Stufe wird aus der Gewichtsleiter dieser Übung genommen.',
    safe: 'Behalten',
    danger: 'Entfernen',
  }),
  'remove-exercise': (o, view) => {
    const entry = (view.catalog || []).find((e) => e.id === o.exerciseId);
    return {
      title: `${entry ? entry.nm : 'Übung'} entfernen?`,
      body: 'Die Übung wird aus diesem Plan genommen. Ihre Trainings bleiben erhalten.',
      safe: 'Behalten',
      danger: 'Entfernen',
    };
  },
  'delete-plan': (o, view) => {
    const plan = view.data.plans.find((p) => p.id === o.planId);
    const home = plan && plan.kind === 'home';
    return {
      title: `${plan ? plan.name : 'Plan'} löschen?`,
      body: home ? 'Die abgehakten Tage bleiben im Verlauf.' : 'Ihre Trainings und Sätze bleiben erhalten.',
      safe: 'Behalten',
      danger: home ? 'Heim-Einheit löschen' : 'Plan löschen',
    };
  },
  'end-training': (o, view) => {
    const t = runningTraining(view.data);
    // Noch kein Satz: Beenden ergäbe nur ein leeres Training – stattdessen Löschen anbieten.
    if (t && isEmptyTraining(t)) {
      return {
        title: 'Training löschen?',
        body: 'Noch kein Satz gespeichert. Das Training erscheint nicht im Verlauf.',
        safe: 'Weiter trainieren',
        danger: 'Training löschen',
      };
    }
    const total = t ? plannedExerciseIds(t).length : 0;
    const done = t ? doneCount(t) : 0;
    const skipped = total - done;
    return {
      title: 'Training beenden?',
      body: `${done} von ${total} Übungen erledigt.${skipped ? ` ${skipped} ${skipped === 1 ? 'zählt' : 'zählen'} als ausgelassen.` : ''}`,
      safe: 'Weiter trainieren',
      danger: 'Training beenden',
    };
  },
  'delete-set': (o) => ({
    title: `Satz ${o.setNo} löschen?`,
    body: 'Der Satz wird aus diesem Training entfernt.',
    safe: 'Behalten',
    danger: 'Satz löschen',
  }),
  'empty-training': (o, view) => {
    const t = view.data.trainings.find((x) => x.id === o.trainingId);
    const d = t ? new Date(t.startedAt) : null;
    const when = t ? ` vom ${weekdayShort(t.startedAt)} ${d.getDate()}.${d.getMonth() + 1}.` : '';
    return {
      title: 'Training ohne Satz löschen?',
      body: `Das Training „${t ? t.planName : ''}“${when} wurde nach 3 Stunden ohne einen Satz beendet.`,
      safe: 'Behalten',
      danger: 'Training löschen',
    };
  },
  'delete-training': (o, view) => {
    const last = view.data.settings.lastBackupAt;
    const d = typeof last === 'number' ? new Date(last) : null;
    const backup = d ? `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}` : 'noch keine';
    return {
      title: 'Training löschen?',
      body: `Kann nicht rückgängig gemacht werden. Letzte Sicherung: ${backup}.`,
      safe: 'Behalten',
      danger: 'Training löschen',
    };
  },
};

export function registerDialog(name, fn) {
  DIALOGS[name] = fn;
}

// Abstand von der Oberkante des Dialogs bis zur Mitte des sicheren Knopfs (Rand 16 + halbe Höhe 36).
const SAFE_CENTER = 16 + 36;

export function renderDialog(overlay, view) {
  const def = DIALOGS[overlay.dialog];
  if (!def) return '';
  const d = def(overlay, view);
  const flip = overlay.flip === true;
  const top = flip ? overlay.anchorY + SAFE_CENTER : overlay.anchorY - SAFE_CENTER;
  const safe = `<button type="button" class="button-continue dialog__safe" data-action="ui.closeOverlay">${escapeHtml(d.safe)}</button>`;
  const danger = `<button type="button" class="button-outline dialog__danger" data-action="confirmDialog">${escapeHtml(d.danger)}</button>`;
  const text =
    `<div class="dialog__text"><h2 class="dialog__title" id="dialog-title">${escapeHtml(d.title)}</h2>` +
    (d.body ? `<p class="dialog__body">${escapeHtml(d.body)}</p>` : '') +
    `</div>`;
  const inner = flip ? text + danger + safe : safe + danger + text;
  return (
    `<div class="scrim scrim--dialog" data-action="ui.closeOverlay"></div>` +
    `<div class="dialog${flip ? ' dialog--flip' : ''}" role="alertdialog" aria-modal="true" aria-labelledby="dialog-title" data-top="${Math.round(top)}">${inner}</div>`
  );
}
