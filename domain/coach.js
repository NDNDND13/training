// Coach-Bereich (Test, 2026-12-25): geführter Core-Zirkel wie eine Trainingsstunde – 7 Übungen, 20 s Pause,
// 3 Durchgänge. Reine Funktionen: Programme, Zeitplan (Abschnitte mit festen Zeitpunkten) und Ansagen.
// Eigener Bereich ohne Einfluss auf Pläne, Trainings und Auswertungen.

const S = 1000;

// Übungen des Coachs: id aus catalog.json (Piktogramm), Name, Ansagen, Seitenwechsel bei einseitigen Halteübungen.
export const COACH_EXERCISES = Object.freeze({
  'dead-bug': {
    name: 'Dead Bug',
    start: 'Rückenlage, Arme und Knie nach oben. Gegenarm und Bein langsam strecken.',
    mid: 'Unterer Rücken bleibt am Boden. Ruhig ausatmen.',
    easier: 'Nur die Beine bewegen, Arme bleiben oben.',
  },
  hueftheben: {
    name: 'Hüftheben',
    start: 'Füße aufstellen, Hüfte hoch, bis Schulter, Hüfte und Knie eine Linie bilden.',
    mid: 'Gesäß fest anspannen, kein Hohlkreuz.',
    easier: 'Oben nur kurz halten.',
  },
  crunch: {
    name: 'Crunch',
    start: 'Hände an die Schläfen, Schultern leicht abheben.',
    mid: 'Nacken locker, Blick zur Decke. Beim Hochgehen ausatmen.',
    easier: 'Kleinere Bewegung.',
  },
  'bird-dog': {
    name: 'Vierfüßlerstand',
    start: 'Vierfüßlerstand. Rechten Arm und linkes Bein lang strecken, dann wechseln.',
    mid: 'Becken bleibt ruhig, Rücken wie ein Tisch.',
    easier: 'Nur das Bein oder nur den Arm strecken.',
  },
  seitstuetz: {
    name: 'Seitstütz',
    start: 'Wir beginnen auf der rechten Seite. Ellbogen unter die Schulter, Hüfte hoch, Körper in einer Linie.',
    mid: 'Hüfte nicht absinken lassen. Weiter atmen.',
    easier: 'Auf den Knien.',
    sides: true,
  },
  'reverse-crunch': {
    name: 'Umgekehrter Crunch',
    start: 'Rückenlage, Knie zur Brust ziehen, Becken leicht einrollen.',
    mid: 'Langsam absenken, kein Schwung.',
    easier: 'Füße zwischendurch kurz absetzen.',
  },
  plank: {
    name: 'Unterarmstütz',
    start: 'Ellbogen unter die Schultern, Körper lang, Bauch fest.',
    mid: 'Hüfte nicht durchhängen lassen. Ruhig atmen.',
    easier: 'Auf den Knien.',
  },
  'fahrrad-crunch': {
    name: 'Fahrrad-Crunch',
    start: 'Ellbogen zum Gegenknie, Beine wechseln wie beim Radfahren.',
    mid: 'Langsam und kontrolliert, die Schulter dreht mit.',
    easier: 'Füße tippen abwechselnd auf den Boden.',
  },
  'russian-twist': {
    name: 'Russian Twist',
    start: 'Leicht zurücklehnen, Rücken lang. Hände von Seite zu Seite.',
    mid: 'Brust bleibt offen, nicht rund werden.',
    easier: 'Füße am Boden, weniger zurücklehnen.',
  },
  superman: {
    name: 'Superman',
    start: 'Bauchlage, Hände an die Schläfen. Oberkörper und Beine leicht anheben.',
    mid: 'Nur leicht anheben, Blick zum Boden.',
    easier: 'Nur die Beine oder nur den Oberkörper heben.',
  },
  bergsteiger: {
    name: 'Bergsteiger',
    start: 'Hände unter die Schultern, Knie abwechselnd zur Brust.',
    mid: 'Hüfte tief, Rücken gerade.',
    easier: 'Langsam steigen statt laufen.',
  },
  'hollow-hold': {
    name: 'Hollow Hold',
    start: 'Unterer Rücken am Boden, Schultern und Beine leicht anheben.',
    mid: 'Rücken bleibt unten. Weiter atmen.',
    easier: 'Knie angewinkelt, Arme neben dem Körper.',
  },
});

// Ohne Russian Twist und Fahrrad-Crunch (Drehung unter Beugung belastet die Bandscheiben; Recherche
// Trainingsplan: für Ü50 nicht vorschlagen). Die Ansagen dazu bleiben für spätere eigene Programme.
// Programme: 7 Übungen, Arbeitszeit, 20 s Pause, 3 Durchgänge, Pause zwischen den Durchgängen.
export const COACH_PROGRAMS = Object.freeze([
  {
    key: 'einsteiger',
    name: 'Einsteiger',
    work: 30,
    rest: 20,
    rounds: 3,
    roundRest: 90,
    exercises: ['dead-bug', 'hueftheben', 'crunch', 'bird-dog', 'seitstuetz', 'reverse-crunch', 'plank'],
  },
  {
    key: 'mittel',
    name: 'Mittel',
    work: 40,
    rest: 20,
    rounds: 3,
    roundRest: 75,
    exercises: ['dead-bug', 'reverse-crunch', 'plank', 'hueftheben', 'seitstuetz', 'bird-dog', 'superman'],
  },
  {
    key: 'fortgeschritten',
    name: 'Fortgeschritten',
    work: 45,
    rest: 20,
    rounds: 3,
    roundRest: 60,
    exercises: ['bergsteiger', 'reverse-crunch', 'seitstuetz', 'hueftheben', 'hollow-hold', 'bird-dog', 'superman'],
  },
]);

export const PREP_SECS = 15; // Zeit für die erste Ansage (ca. 7 s) vor „Drei, zwei, eins“

export const findProgram = (key) => COACH_PROGRAMS.find((p) => p.key === key) ?? null;

// Zeitplan: Abschnitte { kind: 'prep'|'work'|'rest'|'roundRest', start, end (ms ab Beginn), round, index }.
// Pausen kündigen die nächste Übung an (index = nächste Übung).
const timelines = new Map();
export function buildTimeline(program) {
  if (timelines.has(program)) return timelines.get(program);
  const tl = buildTimelineRaw(program);
  timelines.set(program, tl);
  return tl;
}

function buildTimelineRaw(program) {
  const segs = [];
  let t = 0;
  const push = (kind, secs, round, index) => {
    segs.push({ kind, start: t, end: t + secs * S, round, index });
    t += secs * S;
  };
  push('prep', PREP_SECS, 1, 0);
  for (let r = 1; r <= program.rounds; r++) {
    program.exercises.forEach((id, i) => {
      push('work', program.work, r, i);
      const last = i === program.exercises.length - 1;
      if (!last) push('rest', program.rest, r, i + 1);
      else if (r < program.rounds) push('roundRest', program.roundRest, r + 1, 0);
    });
  }
  return { segments: segs, total: t };
}

export function totalSeconds(program) {
  return buildTimeline(program).total / S;
}

// Zustand zum Zeitpunkt `elapsed` (ms seit Beginn, ohne Pausen).
export function stateAt(timeline, elapsed) {
  const segs = timeline.segments;
  if (elapsed >= timeline.total) return { done: true, segment: null, remaining: 0, progress: 1 };
  const e = Math.max(0, elapsed);
  const segment = segs.find((s) => e >= s.start && e < s.end) ?? segs[0];
  return { done: false, segment, remaining: Math.ceil((segment.end - e) / S), progress: e / timeline.total };
}

const ex = (program, index) => COACH_EXERCISES[program.exercises[index]];

// Alle Ansagen mit Zeitpunkt (ms): { at, text }. Der Takt kommt vom Timer, nicht von der Sprache.
export function buildCues(program, timeline = buildTimeline(program)) {
  const cues = [];
  const say = (at, text) => cues.push({ at, text });
  for (const s of timeline.segments) {
    const len = s.end - s.start;
    if (s.kind === 'prep') {
      say(s.start, `Wir starten mit: ${ex(program, 0).name}. ${ex(program, 0).start}`);
      say(s.end - 3 * S, 'Drei, zwei, eins, los!');
    } else if (s.kind === 'work') {
      const e = ex(program, s.index);
      if (e.sides) {
        say(s.start + 8 * S, e.mid);
        say(s.start + len / 2 - 3 * S, 'Gleich Seitenwechsel.');
        say(s.start + len / 2, 'Seite wechseln.');
      } else {
        say(s.start + len / 2, e.mid);
      }
      if (len >= 30 * S) say(s.end - 10 * S, 'Noch zehn Sekunden.');
      const last = s.round === program.rounds && s.index === program.exercises.length - 1;
      if (last) say(s.end, 'Geschafft! Stark gemacht. Jetzt ruhig dehnen.');
    } else if (s.kind === 'rest') {
      const next = ex(program, s.index);
      say(s.start, `Pause. Als Nächstes: ${next.name}.`);
      say(s.start + 6 * S, next.start);
      say(s.end - 3 * S, 'Drei, zwei, eins, los!');
    } else if (s.kind === 'roundRest') {
      say(s.start, `Durchgang ${s.round - 1} geschafft. Kurz durchatmen.`);
      say(s.start + Math.min(20 * S, len / 3), s.round === program.rounds ? `Letzter Durchgang! Wir starten mit: ${ex(program, 0).name}.` : `Durchgang ${s.round} von ${program.rounds}. Wir starten mit: ${ex(program, 0).name}.`);
      say(s.start + Math.min(28 * S, len / 2), ex(program, 0).start);
      say(s.end - 3 * S, 'Drei, zwei, eins, los!');
    }
  }
  return cues.sort((a, b) => a.at - b.at);
}

// Ansagen, die zwischen zwei Zeitpunkten fällig wurden (verpasste ältere als `maxLateMs` werden nicht nachgeholt).
export function cuesBetween(cues, fromMs, toMs, maxLateMs = 1500) {
  return cues.filter((c) => c.at > fromMs && c.at <= toMs && toMs - c.at <= maxLateMs);
}

// Laufzeit der Sitzung aus dem UI-Zustand (AD-5): nur Startzeit und Pausen werden gemerkt.
export function sessionElapsed(session, now) {
  if (!session) return 0;
  const end = session.pausedAt ?? now;
  return Math.max(0, end - session.startedAt - (session.pausedTotal || 0));
}

export const COACH_SAFETY = Object.freeze([
  'Hören Sie auf, wenn etwas schmerzt – besonders Rücken, Nacken oder Brust, bei Schwindel oder ungewohnter Atemnot.',
  'Atmen Sie weiter. Bei Halteübungen nicht die Luft anhalten oder pressen.',
  'Saubere, langsame Bewegung vor Tempo. Nehmen Sie die leichtere Variante, wann immer Sie sie brauchen.',
  'Unterer Rücken: kein Hohlkreuz. Wenn er sich vom Boden löst, machen Sie die Bewegung kleiner.',
  'Wärmen Sie sich vorher 3–5 Minuten auf. Bei Bluthochdruck, Herz- oder Bandscheibenproblemen vorher ärztlich abklären.',
]);
