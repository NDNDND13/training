// Timer-Überlagerung der Bühne (DESIGN.md „Timer-Überlagerung“). Gezeichnet mit dem Bildschirm;
// danach aktualisiert ein eigener Takt nur Ziffern und Texte dieses Elements (AD-10).

import { timerState, clockText } from '../domain/timer.js';

// Texte des Timers zum Zeitpunkt `now`.
export function timerTexts(timer, now) {
  const st = timerState(timer, now);
  if (!st) return null;
  // Bei Halteübungen steht in der Pause „Halten starten“ anstelle des Hinweises.
  if (st.kind === 'pause') return { label: 'Pause', digits: clockText(st.shown), hint: timer.holdStart ? '' : 'Antippen zum Stoppen', take: '' };
  if (st.lead) return { label: 'Gleich', digits: String(st.shown), hint: 'In Position gehen', take: '' };
  const label = st.done ? 'Zeit um' : 'Halten';
  const showTake = st.done || st.stopped;
  return {
    label,
    digits: !st.stopped && st.over > 0 ? `+${clockText(st.over)}` : clockText(st.shown),
    hint: showTake ? '' : 'Antippen zum Stoppen',
    take: showTake ? `Zeit übernehmen: ${st.elapsed} Sek.` : '',
  };
}

// `holdStart`: Pause einer Halteübung – unter den Ziffern startet „Halten starten“ direkt den Countdown.
export function renderTimer(timer, now, { holdStart = false } = {}) {
  const hold = holdStart && timer.kind === 'pause';
  const t = timerTexts({ ...timer, holdStart: hold }, now);
  if (!t) return '';
  const attrs =
    ` data-timer-kind="${timer.kind}" data-timer-start="${timer.startedAt}"` +
    ` data-timer-duration="${timer.durationSecs ?? ''}" data-timer-stopped="${timer.stoppedAt ?? ''}" data-timer-lead="${timer.leadSecs ?? ''}"` +
    (hold ? ' data-timer-hold="1"' : '');
  return (
    `<div class="timer${hold ? ' timer--hold-start' : ''}" role="timer" aria-live="off" data-action="ui.tapTimer"${attrs}>` +
    `<span class="timer__label">${t.label}</span>` +
    `<span class="timer__digits">${t.digits}</span>` +
    `<span class="timer__hint"${t.hint ? '' : ' hidden'}>${t.hint}</span>` +
    `<button type="button" class="timer__take" data-action="ui.takeTime"${t.take ? '' : ' hidden'}>${t.take}</button>` +
    (hold ? '<button type="button" class="timer__hold" data-action="startTimer">Halten starten</button>' : '') +
    `</div>`
  );
}

let ticker = null;

function readTimer(el) {
  const num = (v) => (v === '' || v === undefined ? null : Number(v));
  return { kind: el.dataset.timerKind, startedAt: num(el.dataset.timerStart), durationSecs: num(el.dataset.timerDuration), leadSecs: num(el.dataset.timerLead), stoppedAt: num(el.dataset.timerStopped), holdStart: el.dataset.timerHold === '1' };
}

function paint(el, now) {
  const t = timerTexts(readTimer(el), now);
  if (!t) return;
  const set = (sel, text) => {
    const node = el.querySelector(sel);
    if (!node) return;
    if (node.textContent !== text) node.textContent = text;
    const hide = text === '';
    if (node.hidden !== hide) node.hidden = hide;
  };
  set('.timer__label', t.label);
  set('.timer__digits', t.digits);
  set('.timer__hint', t.hint);
  set('.timer__take', t.take);
}

// Nach jedem Neuzeichnen aufrufen; `now` ist die Uhr der Schale.
export function syncTimer(root, now) {
  const el = root ? root.querySelector('.timer[data-timer-start]') : null;
  if (ticker !== null) clearTimeout(ticker);
  ticker = null;
  if (!el || el.dataset.timerStopped) return;
  // Akku: nur einmal pro Sekunde wecken, kurz nach dem Sekundenwechsel (auch nach „Zeit um“: Überzeit zählt).
  const start = Number(el.dataset.timerStart);
  const step = () => {
    ticker = null;
    if (!el.isConnected) return;
    const t = now();
    paint(el, t);
    const st = timerState(readTimer(el), t);
    if (!st || st.stopped) return;
    ticker = setTimeout(step, 1000 - ((t - start) % 1000) + 20);
  };
  step();
}
