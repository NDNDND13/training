// Trainingsübersicht (FR-21, FR-24): nur berechnet (AD-4).

import { setsOf } from './training.js';
import { exerciseArrow, trainingExerciseIds, countedSetsIn } from './progress.js';
import { memo } from './memo.js';
import { localDay, dayToMs, isoWeek, weekdayShort, monthKey } from './dates.js';

// Tagespfeil: ↑ bei mehr ↑ als ↓, → bei Gleichstand, sonst ↓; ohne Vergleich null.
export function tallyArrow(arrows) {
  const list = arrows.filter((a) => a !== null);
  if (!list.length) return null;
  const up = list.filter((a) => a === 'up').length;
  const down = list.filter((a) => a === 'down').length;
  return up > down ? 'up' : up === down ? 'same' : 'down';
}

export function trainingArrows(data, training) {
  return trainingExerciseIds(training).map((id) => exerciseArrow(data, training, id));
}

export function dayArrow(data, training) {
  return tallyArrow(trainingArrows(data, training));
}

export const endedTrainings = (data) => (data.trainings || []).filter((t) => t && t.endedAt !== null);

// Monate (neueste oben) → Wochen (neueste oben) → Tageszeilen (in der Woche zeitlich aufsteigend).
// Zeile: { kind: 'studio', trainingId, at, weekday, name, arrow } | { kind: 'home', at, weekday, name }.
export function historyMonths(data) {
  return memo(data, 'historyMonths', () => historyMonthsRaw(data));
}

function historyMonthsRaw(data) {
  const rows = [];
  for (const t of endedTrainings(data)) {
    rows.push({ kind: 'studio', trainingId: t.id, at: t.startedAt, weekday: weekdayShort(t.startedAt), name: t.planName, arrow: dayArrow(data, t) });
  }
  for (const h of data.homeChecks || []) {
    if (!h || typeof h.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(h.day)) continue;
    const at = dayToMs(h.day);
    rows.push({ kind: 'home', at, weekday: weekdayShort(at), name: h.planName });
  }
  rows.sort((a, b) => a.at - b.at);
  const months = new Map();
  for (const row of rows) {
    const mk = monthKey(row.at);
    if (!months.has(mk)) months.set(mk, { key: mk, weeks: new Map(), arrows: [] });
    const month = months.get(mk);
    const w = isoWeek(row.at);
    const wk = `${w.year}-${w.week}`;
    if (!month.weeks.has(wk)) month.weeks.set(wk, { week: w.week, rows: [] });
    month.weeks.get(wk).rows.push(row);
    if (row.kind === 'studio') {
      const t = data.trainings.find((x) => x.id === row.trainingId);
      month.arrows.push(...trainingArrows(data, t));
    }
  }
  return [...months.values()]
    .reverse()
    .map((m) => ({ key: m.key, arrow: tallyArrow(m.arrows), weeks: [...m.weeks.values()].reverse() }));
}

// Trainingstag: jede Übung mit Pfeil und allen Sätzen; ausgelassene mit leerer Satzliste.
export function trainingDay(data, trainingId) {
  const t = endedTrainings(data).find((x) => x.id === trainingId);
  if (!t) return null;
  return {
    training: t,
    day: localDay(t.startedAt),
    exercises: trainingExerciseIds(t).map((id) => {
      const counted = countedSetsIn(data, t, id);
      return { exerciseId: id, sets: setsOf(t, id), excluded: setsOf(t, id).filter((s) => !counted.includes(s)).map((s) => s.id), arrow: exerciseArrow(data, t, id) };
    }),
  };
}

// Tageszeilen der laufenden Kalenderwoche (Leistungskarte auf Start).
export function weekRows(data, now) {
  // Eine Woche kann in zwei Monaten liegen: Zeilen aus allen Monaten sammeln, zeitlich aufsteigend.
  const w = isoWeek(now);
  const rows = [];
  for (const m of historyMonths(data)) {
    for (const week of m.weeks) {
      for (const r of week.rows) {
        const x = isoWeek(r.at);
        if (x.year === w.year && x.week === w.week) rows.push(r);
      }
    }
  }
  return rows.sort((a, b) => a.at - b.at);
}

// Ob es überhaupt beendete Trainings oder Heim-Haken gibt.
export function hasHistory(data) {
  return endedTrainings(data).length > 0 || (data.homeChecks || []).length > 0;
}
