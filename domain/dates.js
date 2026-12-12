// Kalendertage und ISO-Kalenderwochen in lokaler Zeit (AD-6). Zeitpunkte kommen als ms herein.

const pad = (n) => String(n).padStart(2, '0');

// 'YYYY-MM-DD' des lokalen Kalendertags.
export function localDay(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// Lokaler Mittag eines Tages 'YYYY-MM-DD' (robust gegen Sommerzeit).
export function dayToMs(day) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, 12).getTime();
}

// ISO-Kalenderwoche { year, week } des lokalen Tages.
export function isoWeek(ms) {
  const d = new Date(ms);
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dow = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dow);
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return { year: t.getUTCFullYear(), week: Math.ceil(((t - yearStart) / 86400000 + 1) / 7) };
}

export const WEEKDAYS = Object.freeze(['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa']);
export const WEEKDAYS_LONG = Object.freeze(['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag']);
export const MONTHS = Object.freeze(['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']);

export function weekdayShort(ms) {
  return WEEKDAYS[new Date(ms).getDay()];
}

// Kurzes lokales Datum ohne Jahr: '5.12.' (Monat steht in der Überschrift).
export function dayMonthShort(ms) {
  const d = new Date(ms);
  return `${d.getDate()}.${d.getMonth() + 1}.`;
}

// 'YYYY-MM' des lokalen Monats.
export function monthKey(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export function monthTitle(key) {
  const [y, m] = key.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

// Beginn (lokal 0:00) des Montags der Woche von `ms`.
export function weekStart(ms) {
  const d = new Date(ms);
  const dow = d.getDay() || 7;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - dow + 1).getTime();
}
