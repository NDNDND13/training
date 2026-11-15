// Verlaufskurve als Inline-SVG (DESIGN.md „progress-chart“): Linie gelb 3 px, Punkte weiß, letzter Punkt
// gelb und größer, Gitter Bediengrau, Achsen 20 px hellgrau. Farben nur über CSS-Klassen (Tokens).

import { escapeHtml } from './format.js';

// points: [{ x: number, y: number }] (x z. B. ms), fmtY(y) → Text, fmtX(x) → Text. compact: schmale Linie ohne Achsen.
export function lineChart(points, { fmtY = String, fmtX = String, compact = false, label = '' } = {}) {
  if (!points || points.length < 2) return '';
  const W = 360;
  const H = compact ? 44 : 200;

  const right = compact ? 8 : 12;
  const top = compact ? 6 : 14;
  const bottom = compact ? 6 : 34;
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  let y0 = Math.min(...ys);
  let y1 = Math.max(...ys);
  if (y0 === y1) {
    // Flache Linie: Rand von 10 % des Werts (z. B. 40 kg → 36–44 kg, 0 % → ±10 %).
    const pad = Math.abs(y0) * 0.1 || 0.1;
    y0 -= pad;
    y1 += pad;
  }
  // Platz links für die längste Achsen-Beschriftung (20 px Schrift, ca. 12 px je Zeichen).
  const yLabelLen = compact ? 0 : Math.max(...[y0, (y0 + y1) / 2, y1].map((y) => String(fmtY(y)).length), 3);
  const left = compact ? 6 : 16 + yLabelLen * 12;
  const px = (x) => left + (x1 === x0 ? (W - left - right) / 2 : ((x - x0) / (x1 - x0)) * (W - left - right));
  const py = (y) => top + (1 - (y - y0) / (y1 - y0)) * (H - top - bottom);
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${px(p.x).toFixed(1)},${py(p.y).toFixed(1)}`).join(' ');
  const last = points[points.length - 1];
  const dots = compact
    ? ''
    : points
        .slice(0, -1)
        .map((p) => `<circle class="chart__dot" cx="${px(p.x).toFixed(1)}" cy="${py(p.y).toFixed(1)}" r="4"/>`)
        .join('');
  const lastDot = `<circle class="chart__last" cx="${px(last.x).toFixed(1)}" cy="${py(last.y).toFixed(1)}" r="${compact ? 4 : 6.5}"/>`;
  let axes = '';
  if (!compact) {
    const yTicks = [y0, (y0 + y1) / 2, y1];
    axes =
      yTicks
        .map((y) => `<line class="chart__grid" x1="${left}" x2="${W - right}" y1="${py(y).toFixed(1)}" y2="${py(y).toFixed(1)}"/>` +
          `<text class="chart__axis" x="${left - 8}" y="${(py(y) + 7).toFixed(1)}" text-anchor="end">${escapeHtml(fmtY(y))}</text>`)
        .join('') +
      `<text class="chart__axis" x="${left}" y="${H - 6}" text-anchor="start">${escapeHtml(fmtX(x0))}</text>` +
      `<text class="chart__axis" x="${W - right}" y="${H - 6}" text-anchor="end">${escapeHtml(fmtX(x1))}</text>`;
  }
  return (
    `<svg class="chart${compact ? ' chart--compact' : ''}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escapeHtml(label)}">` +
    `${axes}<path class="chart__line" d="${path}"/>${dots}${lastDot}</svg>`
  );
}
