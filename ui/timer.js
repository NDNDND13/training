// Timer-Überlagerung der Bühne (DESIGN.md „Timer-Überlagerung“). Gezeichnet mit dem Bildschirm;
// danach aktualisiert ein eigener Takt nur Ziffern und Texte dieses Elements (AD-10).

import { timerState, clockText } from '../domain/timer.js';

// Texte des Timers zum Zeitpunkt `now`.
export function timerTexts(timer, now) {
  const st = timerState(timer, now);
  if (!st) return null;
  if (st.kind === 'pause') return { label: 'Pause', digits: clockText(st.shown), hint: 'Antippen zum Stoppen', take: '' };
  const label = st.done ? 'Zeit um' : 'Halten';
  const showTake = st.done || st.stopped;
  return {
    label,
    digits: clockText(st.shown),
    hint: showTake ? '' : 'Antippen zum Stoppen',
    take: showTake ? `Zeit übernehmen: ${st.elapsed} Sek.` : '',
  };
}

export function renderTimer(timer, now) {
  const t = timerTexts(timer, now);
  if (!t) return '';
  const attrs =
    ` data-timer-kind="${timer.kind}" data-timer-start="${timer.startedAt}"` +
    ` data-timer-duration="${timer.durationSecs ?? ''}" data-timer-stopped="${timer.stoppedAt ?? ''}"`;
  return (
    `<div class="timer" role="timer" aria-live="off" data-action="ui.tapTimer"${attrs}>` +
    `<span class="timer__label">${t.label}</span>` +
    `<span class="timer__digits">${t.digits}</span>` +
    `<span class="timer__hint"${t.hint ? '' : ' hidden'}>${t.hint}</span>` +
    `<button type="button" class="timer__take" data-action="ui.takeTime"${t.take ? '' : ' hidden'}>${t.take}</button></div>`
  );
}

let ticker = null;

function readTimer(el) {
  const num = (v) => (v === '' || v === undefined ? null : Number(v));
  return { kind: el.dataset.timerKind, startedAt: num(el.dataset.timerStart), durationSecs: num(el.dataset.timerDuration), stoppedAt: num(el.dataset.timerStopped) };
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
  if (ticker !== null) clearInterval(ticker);
  ticker = null;
  if (!el || el.dataset.timerStopped) return;
  paint(el, now());
  ticker = setInterval(() => {
    if (!el.isConnected) {
      clearInterval(ticker);
      ticker = null;
      return;
    }
    paint(el, now());
  }, 250);
}
