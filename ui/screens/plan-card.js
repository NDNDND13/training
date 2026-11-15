// Plan-Karte (DESIGN.md „Plan-Karte“): Linien-Symbol, Name 26 px, Untertitel, rechts gelber Hinweis.
// Mit `action` wird sie ein Knopf, sonst eine ruhige Karte ohne Aktion.

import { escapeHtml } from '../format.js';

export function planCard({ icon, name, sub, right = '', rightMuted = false, action = null }) {
  const inner =
    `<span class="plan-card__icon">${icon}</span>` +
    `<span class="plan-card__text"><span class="plan-card__name">${escapeHtml(name)}</span><span class="plan-card__sub">${sub}</span></span>` +
    (right
      ? `<span class="plan-card__right${rightMuted ? ' plan-card__right--muted' : ''}"${rightMuted ? '' : ' aria-hidden="true"'}>${right}</span>`
      : '');
  if (!action) return `<div class="plan-card">${inner}</div>`;
  const attrs = Object.entries(action)
    .map(([key, value]) => ` data-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}="${escapeHtml(value)}"`)
    .join('');
  return `<button type="button" class="plan-card plan-card--button"${attrs}>${inner}</button>`;
}
