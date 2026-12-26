// Reine Formatierung für die Anzeige.

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

// Text sicher in HTML einsetzen (Plannamen tippt Nik selbst).
export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => HTML_ESCAPES[c]);
}

// „1 Übung“, „3 Übungen“.
export function exerciseCount(n) {
  return n === 1 ? '1 Übung' : `${n} Übungen`;
}

// „Ziel 3 × 10“ bzw. „Ziel 3 × 60 Sek.“; einseitige Übungen „Ziel 3 × 10 je Seite“ („je Seite“ bricht nie auseinander).
export function goalText(settings, perSide = false) {
  const unit = settings.mode === 'secs' ? ' Sek.' : '';
  return `Ziel ${escapeHtml(settings.sets)} × ${escapeHtml(settings.target)}${unit}${perSide ? ' je\u00a0Seite' : ''}`;
}

// Gewicht mit Dezimalkomma, ohne unnötige Nullen: 42,5 · 40 · 41,25.
export function formatKg(n) {
  const value = Number(n);
  if (!Number.isFinite(value)) return '';
  return String(Math.round(value * 100) / 100).replace('.', ',');
}

// Uhrzeit in lokaler Zeit, „18:05“ (Zeitzone nur hier in der UI, nie im Kern).
export function formatClock(ms) {
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

// „x von y erledigt“.
export function doneText(done, total) {
  return `${done} von ${total} erledigt`;
}

// „1 Satz“, „3 Sätze“.
export function setCount(n) {
  return n === 1 ? '1 Satz' : `${n} Sätze`;
}

// Kurzform eines Satzes für die Kacheln: „40×12“, ohne Gewicht „15 Wdh.“, Halten „45 Sek.“.
export function setShort(set) {
  if (!set) return '–';
  const hasKg = typeof set.weight === 'number' && Number.isFinite(set.weight);
  if (typeof set.secs === 'number') return hasKg ? `${formatKg(set.weight)}×${set.secs} Sek.` : `${set.secs} Sek.`;
  if (typeof set.reps === 'number') return hasKg ? `${formatKg(set.weight)}×${set.reps}` : `${set.reps} Wdh.`;
  return hasKg ? `${formatKg(set.weight)} kg` : '–';
}

// Zeile der Bestätigung: „40 kg × 11 Wdh.“, ohne Gewicht „12 Wdh.“, Halten „45 Sek.“.
export function setDetail(set) {
  if (!set) return '';
  const hasKg = typeof set.weight === 'number' && Number.isFinite(set.weight);
  const amount = typeof set.secs === 'number' ? `${set.secs} Sek.` : typeof set.reps === 'number' ? `${set.reps} Wdh.` : '';
  if (hasKg && amount) return `${formatKg(set.weight)} kg × ${amount}`;
  if (hasKg) return `${formatKg(set.weight)} kg`;
  return amount;
}

// Zifferneingabe → kg (AD-6): „41“, „42,5“, „42.5“. Leer, nur Komma, mehrere Kommas, > 999 → null.
export function parseKg(text) {
  const t = String(text ?? '').trim().replace('.', ',');
  if (!/^\d*(,\d*)?$/.test(t) || !/\d/.test(t)) return null;
  const value = Number(t.replace(',', '.'));
  if (!Number.isFinite(value) || value > 999) return null;
  return value;
}

// „52 Min.“, „1 Std. 12 Min.“
export function durationText(minutes) {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} Min.`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h} Std. ${m % 60} Min.` : `${h} Std.`;
}

// „14.11.“
export function shortDate(ms) {
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getDate()}.${d.getMonth() + 1}.`;
}

// Satz mit Markierung, wenn er als Fehleingabe nicht zählt (FR-31): Symbol und Text.
export function setWithFlag(set, excluded) {
  const text = escapeHtml(setShort(set));
  return excluded ? `${text} <span class="outlier">? zählt nicht</span>` : text;
}
