// „Datensicherung“ (#/sicherung, FR-26, FR-27): Zuletzt gesichert, „Jetzt sichern“, „Sicherung laden“.

import { backupSummary, daysBetween } from '../../domain/backup.js';
import { PLANS_ROUTE } from '../../domain/ui-state.js';
import { APP_VERSION } from '../../version.js';

export function dateText(ms) {
  const d = new Date(ms);
  return `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`;
}

export function agoText(days) {
  if (days <= 0) return 'heute';
  if (days === 1) return 'gestern';
  return `vor ${days} Tagen`;
}

export function scopeText(summary) {
  const t = summary.trainings === 1 ? '1 Training' : `${summary.trainings} Trainings`;
  const p = summary.plans === 1 ? '1 Plan' : `${summary.plans} Pläne`;
  return `${t}, ${p}`;
}

export function render(view) {
  const now = view.now ?? Date.now();
  const last = view.data.settings.lastBackupAt;
  const summary = backupSummary(view.data);
  const status =
    typeof last === 'number'
      ? `<p class="backup-card__value">${dateText(last)} · ${agoText(daysBetween(last, now))}</p>`
      : `<p class="backup-card__value">Noch nie gesichert</p>`;
  return (
    `<button type="button" class="back-link" data-action="ui.navigate" data-route="${PLANS_ROUTE}">‹ Pläne</button>` +
    `<section class="screen" aria-labelledby="screen-title"><h1 class="title" id="screen-title">Datensicherung</h1>` +
    `<div class="backup-card"><p class="perf__label">Zuletzt gesichert</p>${status}<p class="perf__label">Umfang jetzt: ${scopeText(summary)}</p></div>` +
    `<button type="button" class="button-continue backup-save" data-action="saveBackup">Jetzt sichern</button>` +
    `<p class="sheet__hint">Im iPhone-Fenster „In Dateien sichern“ wählen, dann iCloud Drive.</p>` +
    `<button type="button" class="button-outline backup-load" data-action="loadBackup">Sicherung laden</button>` +
    `<p class="placeholder backup-note">Die Daten liegen nur auf diesem iPhone.</p>` +
    `<p class="backup-version">Version ${APP_VERSION}</p></section>`
  );
}
