// Zwischenspeicher für abgeleitete Werte je Datenstand (AD-4 bleibt gewahrt: nichts wird gespeichert,
// nur innerhalb desselben unveränderlichen `data`-Objekts wiederverwendet). Jede Aktion liefert ein neues
// `data`-Objekt (AD-2), damit ist der alte Zwischenspeicher automatisch ungültig.

const caches = new WeakMap();

// Liefert fn() für (data, key) nur einmal je Datenstand.
export function memo(data, key, fn) {
  if (!data || typeof data !== 'object') return fn();
  let m = caches.get(data);
  if (!m) {
    m = new Map();
    caches.set(data, m);
  }
  if (m.has(key)) return m.get(key);
  const value = fn();
  m.set(key, value);
  return value;
}

// Je Übung die beendeten Trainings mit mindestens einem Satz dieser Übung, zeitlich aufsteigend.
export function trainingsByExercise(data) {
  return memo(data, 'trainingsByExercise', () => {
    const map = new Map();
    const list = Array.isArray(data.trainings) ? data.trainings : [];
    for (const t of list) {
      if (!t || t.endedAt === null || !Array.isArray(t.sets)) continue;
      const seen = new Set();
      for (const s of t.sets) {
        if (!s || seen.has(s.exerciseId)) continue;
        seen.add(s.exerciseId);
        if (!map.has(s.exerciseId)) map.set(s.exerciseId, []);
        map.get(s.exerciseId).push(t);
      }
    }
    for (const arr of map.values()) arr.sort((a, b) => a.startedAt - b.startedAt);
    return map;
  });
}
