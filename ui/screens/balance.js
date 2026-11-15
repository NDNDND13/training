// Bilanz nach „Training beenden“ (#/bilanz/<id>), ohne Tab-Leiste: ↑ besser, → gleich, ↓ weniger,
// – ausgelassen je mit Anzahl, Dauer; „Fertig“ führt zur Startseite. Gelb nur für ↑.

import { balance } from '../../domain/progress.js';
import { DEFAULT_ROUTE } from '../../domain/ui-state.js';
import { escapeHtml, durationText } from '../format.js';
import { backupDue, daysBetween } from '../../domain/backup.js';
import { agoText } from './backup.js';

// FR-28: Sicherungsfrage unter den Bilanz-Zeilen; nach dem Sichern „Gesichert: heute“.
function backupPrompt(view, training) {
  const now = view.now ?? Date.now();
  const last = view.data.settings.lastBackupAt;
  if (typeof last === 'number' && training.endedAt !== null && last >= training.endedAt) {
    return `<div class="backup-ask backup-ask--done" role="status"><p class="backup-ask__text">Gesichert: ${agoText(daysBetween(last, now))}</p></div>`;
  }
  if (!backupDue(view.data, training.id, now)) return '';
  const days = typeof last === 'number' ? daysBetween(last, now) : null;
  const text = days === null ? 'Noch nie gesichert. Jetzt sichern?' : `Letzte Sicherung vor ${days} Tagen. Jetzt sichern?`;
  return (
    `<div class="backup-ask"><p class="backup-ask__text">${text}</p>` +
    `<div class="backup-ask__buttons"><button type="button" class="button-continue" data-action="saveBackup">Jetzt sichern</button>` +
    `<button type="button" class="button-outline backup-ask__later" data-action="postponeBackup" data-training-id="${escapeHtml(training.id)}">Später</button></div></div>`
  );
}

function row(arrow, word, count, kind) {
  return (
    `<li class="balance-row balance-row--${kind}"><span class="balance-row__arrow" aria-hidden="true">${arrow}</span>` +
    `<span class="balance-row__word">${word}</span><span class="balance-row__count">${count}</span></li>`
  );
}

export function render(view, { trainingId }) {
  const training = view.data.trainings.find((t) => t.id === trainingId);
  const b = balance(view.data, trainingId);
  if (!training || !b) return '';
  const extra = backupPrompt(view, training);
  const fresh = b.fresh ? `<p class="meta balance__fresh">${b.fresh === 1 ? '1 Übung' : `${b.fresh} Übungen`} zum ersten Mal</p>` : '';
  return (
    `<section class="screen balance" aria-labelledby="screen-title"><h1 class="title" id="screen-title">Bilanz</h1>` +
    `<p class="meta">${escapeHtml(training.planName)}</p>` +
    `<ul class="card-list balance__rows">` +
    row('↑', 'besser', b.up, 'up') +
    row('→', 'gleich', b.same, 'same') +
    row('↓', 'weniger', b.down, 'down') +
    row('–', 'ausgelassen', b.skipped, 'skipped') +
    `</ul>${fresh}<p class="balance__duration">Dauer <b>${durationText(b.minutes)}</b></p>${extra}` +
    `<button type="button" class="button-continue balance__done" data-action="ui.navigate" data-route="${DEFAULT_ROUTE}">Fertig</button></section>`
  );
}
