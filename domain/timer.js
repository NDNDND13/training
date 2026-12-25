// Stiller Timer (AD-5, FR-19): gespeichert wird nur startedAt (und beim Stoppen stoppedAt).
// Angezeigt wird (stoppedAt ?? now) − startedAt; beim Halten herunter von durationSecs, nach 0 als
// Überzeit wieder hoch; gestoppt steht die gehaltene Zeit.

// Zustand des Timers zum Zeitpunkt `now`:
// { kind, elapsed (volle Sekunden, beim Halten die gehaltene Zeit), shown (angezeigte Sekunden),
//   over (Sekunden über der Dauer), done (Countdown abgelaufen), stopped }.
export function timerState(timer, now) {
  if (!timer || typeof timer.startedAt !== 'number') return null;
  const end = typeof timer.stoppedAt === 'number' ? timer.stoppedAt : now;
  const elapsed = Math.max(0, Math.floor((end - timer.startedAt) / 1000));
  const stopped = typeof timer.stoppedAt === 'number';
  if (timer.kind === 'hold') {
    const duration = Number.isFinite(timer.durationSecs) ? Math.max(0, timer.durationSecs) : 0;
    const done = elapsed >= duration;
    const over = Math.max(0, elapsed - duration);
    const shown = stopped ? elapsed : done ? over : duration - elapsed;
    return { kind: 'hold', elapsed, shown, over, done, stopped };
  }
  return { kind: 'pause', elapsed, shown: elapsed, over: 0, done: false, stopped };
}

// „1:05“ – Minuten ohne führende Null, Sekunden zweistellig.
export function clockText(secs) {
  const s = Math.max(0, Math.floor(secs));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
