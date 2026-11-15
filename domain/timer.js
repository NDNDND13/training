// Stiller Timer (AD-5, FR-19): gespeichert wird nur startedAt (und beim Stoppen stoppedAt).
// Angezeigt wird (stoppedAt ?? now) − startedAt; beim Halten herunter von durationSecs.

// Zustand des Timers zum Zeitpunkt `now`:
// { kind, elapsed (volle Sekunden, beim Halten höchstens die Dauer), shown (angezeigte Sekunden),
//   done (Countdown abgelaufen), stopped }.
export function timerState(timer, now) {
  if (!timer || typeof timer.startedAt !== 'number') return null;
  const end = typeof timer.stoppedAt === 'number' ? timer.stoppedAt : now;
  let elapsed = Math.max(0, Math.floor((end - timer.startedAt) / 1000));
  if (timer.kind === 'hold') {
    const duration = Number.isFinite(timer.durationSecs) ? Math.max(0, timer.durationSecs) : 0;
    elapsed = Math.min(elapsed, duration);
    return { kind: 'hold', elapsed, shown: duration - elapsed, done: elapsed >= duration, stopped: typeof timer.stoppedAt === 'number' };
  }
  return { kind: 'pause', elapsed, shown: elapsed, done: false, stopped: typeof timer.stoppedAt === 'number' };
}

// „1:05“ – Minuten ohne führende Null, Sekunden zweistellig.
export function clockText(secs) {
  const s = Math.max(0, Math.floor(secs));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
