// Gemeinsames für die langen Übungslisten („Übungen“ und „Übung hinzufügen“): Sprungmarken je Gruppe
// und das Schild unter dem Namen (Gerät; bei reinen Körpergewicht-Übungen die Muskeln).

import { displayChip } from '../domain/exercises.js';
import { escapeHtml } from './format.js';

const BODYWEIGHT = 'Körpergewicht';

// `groups` wie groupCatalog(), nur Gruppen mit Übungen.
export function groupNav(groups) {
  const buttons = groups
    .map((g, i) => `<button type="button" class="jump-button" data-action="scrollToGroup" data-target="gruppe-${i}">${escapeHtml(g.group)}</button>`)
    .join('');
  return `<nav class="jump-row" aria-label="Zur Gruppe springen">${buttons}</nav>`;
}

export function groupHeading(group, i) {
  return `<h2 class="section-title" id="gruppe-${i}">${escapeHtml(group)}</h2>`;
}

export function deviceTag(entry) {
  const chip = displayChip(entry.chip);
  // „Körpergewicht“ unter der Überschrift „Körpergewicht“ sagt nichts – dort helfen die Muskeln.
  if (entry.grp === BODYWEIGHT && chip === BODYWEIGHT) return `<span class="exercise-row__muscles">${escapeHtml(entry.mu || '')}</span>`;
  return chip ? `<span class="chip">${escapeHtml(chip)}</span>` : '';
}
