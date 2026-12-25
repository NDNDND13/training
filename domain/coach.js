// Coach-Bereich (Test, 2026-12-25): geführter Core-Zirkel wie eine Trainingsstunde – 7 Übungen, 20 s Pause,
// 3 Durchgänge, wahlweise mit Aufwärmen davor und Dehnen danach. Reine Funktionen: Programme, Zeitplan
// (Abschnitte mit festen Zeitpunkten) und Ansagen.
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

// Aufwärmen und Dehnen (wahlweise, Schalter „Mit | Ohne“, ui.coachExtras): je 5 Übungen à 30 s, dazwischen
// 15 s Pause mit Ansage der nächsten Übung. Sanft und gelenkschonend (Nik, 54). Piktogramme aus catalog.json;
// die Dehn-Piktogramme tragen `nurCoach` und erscheinen nicht in den Übungslisten.
export const EXTRA_SECS = 30;
export const TRANSITION_SECS = 20; // Übergang vom Aufwärmen in den Zirkel
export const CHANGE_SECS = 15; // kurze Pause: Ansage der nächsten Übung (ca. 7 s), Position einnehmen, Startsignal
export const STRETCH_LEAD_SECS = 20; // nach dem Zirkel: „Zirkel geschafft“ und erste Dehnübung ansagen

export const COACH_WARMUP = Object.freeze([
  {
    id: 'kniebeuge',
    name: 'Langsame Kniebeugen',
    start: 'Füße hüftbreit. Langsam in die Hocke, nur so tief, wie es angenehm ist.',
    mid: 'Fersen bleiben am Boden. Ruhig atmen.',
    easier: 'Weniger tief, an einer Stuhllehne festhalten.',
  },
  {
    id: 'ausfallschritt',
    name: 'Ausfallschritt im Wechsel',
    start: 'Abwechselnd ein Schritt nach vorn, das hintere Knie sinkt etwas. Nur halb tief.',
    mid: 'Oberkörper aufrecht, vorderes Knie über dem Fuß.',
    easier: 'Kleiner Schritt, an der Wand festhalten.',
  },
  {
    id: 'katze-kuh',
    name: 'Katze-Kuh',
    start: 'Vierfüßlerstand. Rücken langsam rund machen, dann sanft durchhängen lassen.',
    mid: 'Langsam, im Rhythmus des Atems. Der Kopf geht mit.',
    easier: 'Kleinere Bewegung.',
  },
  {
    id: 'bird-dog',
    name: 'Vierfüßlerstand langsam',
    start: 'Rechten Arm und linkes Bein lang strecken, zurück, dann die andere Seite.',
    mid: 'Langsam. Becken bleibt ruhig.',
    easier: 'Nur das Bein oder nur den Arm strecken.',
  },
  {
    id: 'hueftheben',
    name: 'Hüftheben langsam',
    start: 'Rückenlage, Füße aufstellen. Hüfte langsam heben und wieder senken.',
    mid: 'Gesäß anspannen, kein Hohlkreuz.',
    easier: 'Hüfte nur ein Stück heben.',
  },
]);

export const COACH_STRETCHES = Object.freeze([
  {
    id: 'knie-zur-brust',
    name: 'Knie zur Brust',
    start: 'Rückenlage. Beide Knie mit den Händen sanft zur Brust ziehen.',
    mid: 'Kopf und Schultern liegen locker. Lange ausatmen.',
    easier: 'Nur ein Knie, das andere Bein bleibt aufgestellt.',
  },
  {
    id: 'beinrueckseite-dehnung',
    name: 'Beinrückseite dehnen',
    start: 'Rechtes Bein zuerst: Rückenlage, Bein lang nach oben, sanft heranziehen.',
    mid: 'Nur ein leichtes Ziehen, kein Schmerz.',
    easier: 'Handtuch um den Fuß, Knie etwas beugen.',
    sides: true,
  },
  {
    id: 'sphinx',
    name: 'Sphinx',
    start: 'Bauchlage. Unterarme aufstellen, Ellbogen unter den Schultern, Brust sanft heben.',
    mid: 'Schultern weg von den Ohren. Bauch und Gesäß locker.',
    easier: 'Brust tiefer, Stirn auf die Hände.',
  },
  {
    id: 'kindhaltung',
    name: 'Kindhaltung',
    start: 'Auf die Fersen setzen. Oberkörper sinkt nach vorn, Arme lang auf dem Boden.',
    mid: 'Ruhig in den Rücken atmen.',
    easier: 'Ein Kissen zwischen Gesäß und Fersen.',
  },
  {
    id: 'hueftbeuger-dehnung',
    name: 'Hüftbeuger dehnen',
    start: 'Rechtes Knie zuerst am Boden. Oberkörper aufrecht, Hüfte langsam nach vorn.',
    mid: 'Gesäß fest, kein Hohlkreuz.',
    easier: 'Kissen unter das Knie, an einer Stuhllehne festhalten.',
    sides: true,
  },
]);

export const findProgram = (key) => COACH_PROGRAMS.find((p) => p.key === key) ?? null;

// Zeitplan: Abschnitte { kind, start, end (ms ab Beginn), round, index }. Pausen kündigen die nächste Übung an
// (index = nächste Übung). Ohne Aufwärmen und Dehnen: 'prep' | 'work' | 'rest' | 'roundRest'.
// Mit (`extras`): Vorlauf → 'warmup' (5 × 30 s, dazwischen 'warmupNext' 5 s) → 'rest' (index 0, Übergang
// zum Zirkel) → Zirkel → 'stretchNext' (index 0: 15 s, sonst 5 s) und 'stretch' (5 × 30 s). Abschnitte von
// Aufwärmen/Dehnen tragen `block: 'warmup' | 'stretch'` (der Vorlauf mit Aufwärmen auch) und round 0.
const timelines = { plain: new Map(), extras: new Map() };
export function buildTimeline(program, { extras = false } = {}) {
  const cache = extras ? timelines.extras : timelines.plain;
  if (cache.has(program)) return cache.get(program);
  const tl = buildTimelineRaw(program, extras);
  cache.set(program, tl);
  return tl;
}

function buildTimelineRaw(program, extras) {
  const segs = [];
  let t = 0;
  const push = (kind, secs, round, index, block) => {
    segs.push(block ? { kind, start: t, end: t + secs * S, round, index, block } : { kind, start: t, end: t + secs * S, round, index });
    t += secs * S;
  };
  if (extras) {
    push('prep', PREP_SECS, 0, 0, 'warmup');
    COACH_WARMUP.forEach((_, i) => {
      if (i > 0) push('warmupNext', CHANGE_SECS, 0, i, 'warmup');
      push('warmup', EXTRA_SECS, 0, i, 'warmup');
    });
    push('rest', TRANSITION_SECS, 1, 0);
  } else {
    push('prep', PREP_SECS, 1, 0);
  }
  for (let r = 1; r <= program.rounds; r++) {
    program.exercises.forEach((id, i) => {
      push('work', program.work, r, i);
      const last = i === program.exercises.length - 1;
      if (!last) push('rest', program.rest, r, i + 1);
      else if (r < program.rounds) push('roundRest', program.roundRest, r + 1, 0);
    });
  }
  if (extras) {
    COACH_STRETCHES.forEach((_, i) => {
      push('stretchNext', i === 0 ? STRETCH_LEAD_SECS : CHANGE_SECS, 0, i, 'stretch');
      push('stretch', EXTRA_SECS, 0, i, 'stretch');
    });
  }
  return { segments: segs, total: t };
}

export function totalSeconds(program, opts = {}) {
  return buildTimeline(program, opts).total / S;
}

// Zeitplan einer laufenden Sitzung (ui.coach): mit oder ohne Aufwärmen und Dehnen, wie beim Start gewählt.
export function sessionTimeline(session) {
  const program = session ? findProgram(session.programKey) : null;
  return program ? buildTimeline(program, { extras: session.extras === true }) : null;
}

// Zustand zum Zeitpunkt `elapsed` (ms seit Beginn, ohne Pausen).
export function stateAt(timeline, elapsed) {
  const segs = timeline.segments;
  if (elapsed >= timeline.total) return { done: true, segment: null, remaining: 0, progress: 1 };
  const e = Math.max(0, elapsed);
  const segment = segs.find((s) => e >= s.start && e < s.end) ?? segs[0];
  return { done: false, segment, remaining: Math.ceil((segment.end - e) / S), progress: e / timeline.total };
}

// Übung eines Abschnitts: { id (Piktogramm), name, start, mid, easier, sides }.
export function segmentExercise(program, segment) {
  if (segment.block === 'warmup') return COACH_WARMUP[segment.index];
  if (segment.block === 'stretch') return COACH_STRETCHES[segment.index];
  const id = program.exercises[segment.index];
  return { id, ...COACH_EXERCISES[id] };
}

// Übungsliste des Abschnitts (für „Übung 2 von 5“).
// Minuten für Aufwärmen bzw. Dehnen (für den Hinweistext, aus dem Zeitplan berechnet).
export function extrasMinutes(program) {
  const segs = buildTimeline(program, { extras: true }).segments;
  const mins = (block) => Math.round(segs.filter((s) => s.block === block).reduce((n, s) => n + s.end - s.start, 0) / 60000);
  return { warmup: mins('warmup'), stretch: mins('stretch') };
}

export function blockLength(program, segment) {
  if (segment.block === 'warmup') return COACH_WARMUP.length;
  if (segment.block === 'stretch') return COACH_STRETCHES.length;
  return program.exercises.length;
}

const ex = (program, index) => COACH_EXERCISES[program.exercises[index]];

// Alle Ansagen mit Zeitpunkt (ms): { at, text }. Der Takt kommt vom Timer, nicht von der Sprache.
const cueLists = { plain: new Map(), extras: new Map() };
export function buildCues(program, { extras = false } = {}) {
  const cache = extras ? cueLists.extras : cueLists.plain;
  if (!cache.has(program)) cache.set(program, buildCuesRaw(program, extras));
  return cache.get(program);
}

// Einseitige Halte- und Dehnübungen: Form-Hinweis, Seitenwechsel zur Halbzeit.
function sideCues(say, s, e) {
  const len = s.end - s.start;
  say(s.start + 8 * S, e.mid);
  say(s.start + len / 2 - 3 * S, 'Gleich Seitenwechsel.');
  say(s.start + len / 2, 'Seite wechseln.');
}

function buildCuesRaw(program, extras) {
  const timeline = buildTimeline(program, { extras });
  const cues = [];
  const say = (at, text) => cues.push({ at, text });
  const segs = timeline.segments;
  for (const s of segs) {
    const len = s.end - s.start;
    if (s.kind === 'prep') {
      const first = segmentExercise(program, s);
      say(s.start, s.block === 'warmup' ? `Wir starten mit dem Aufwärmen: ${first.name}. ${first.start}` : `Wir starten mit: ${ex(program, 0).name}. ${ex(program, 0).start}`);
      say(s.end - 3 * S, 'Drei, zwei, eins, los!');
    } else if (s.kind === 'warmup') {
      say(s.start + len / 2, segmentExercise(program, s).mid);
    } else if (s.kind === 'warmupNext') {
      const next = segmentExercise(program, s);
      say(s.start, `Kurze Pause. Als Nächstes: ${next.name}. ${next.start}`);
      say(s.end - 3 * S, 'Drei, zwei, eins, los!');
    } else if (s.kind === 'work') {
      const e = ex(program, s.index);
      if (e.sides) sideCues(say, s, e);
      else say(s.start + len / 2, e.mid);
      if (len >= 30 * S) say(s.end - 10 * S, 'Noch zehn Sekunden.');
      const last = s.round === program.rounds && s.index === program.exercises.length - 1;
      if (last && !extras) say(s.end, 'Geschafft! Stark gemacht. Jetzt ruhig dehnen.');
    } else if (s.kind === 'rest') {
      const next = ex(program, s.index);
      // index 0: Übergang vom Aufwärmen in den Zirkel
      if (s.index === 0) {
        // Übergang vom Aufwärmen in den Zirkel: in kurzen Teilen, damit nichts abgeschnitten wird
        say(s.start, 'Aufwärmen geschafft. Jetzt kommt der Zirkel.');
        say(s.start + 4 * S, `Als Nächstes: ${next.name}.`);
        say(s.start + 7 * S, next.start);
      } else {
        say(s.start, `Pause. Als Nächstes: ${next.name}.`);
        say(s.start + 6 * S, next.start);
      }
      say(s.end - 3 * S, 'Drei, zwei, eins, los!');
    } else if (s.kind === 'roundRest') {
      say(s.start, `Durchgang ${s.round - 1} geschafft. Kurz durchatmen.`);
      say(s.start + Math.min(20 * S, len / 3), s.round === program.rounds ? `Letzter Durchgang! Wir starten mit: ${ex(program, 0).name}.` : `Durchgang ${s.round} von ${program.rounds}. Wir starten mit: ${ex(program, 0).name}.`);
      say(s.start + Math.min(28 * S, len / 2), ex(program, 0).start);
      say(s.end - 3 * S, 'Drei, zwei, eins, los!');
    } else if (s.kind === 'stretchNext') {
      const next = segmentExercise(program, s);
      if (s.index === 0) {
        say(s.start, 'Zirkel geschafft! Stark gemacht. Jetzt dehnen wir in Ruhe.');
        say(s.start + 5 * S, `Als Nächstes: ${next.name}. ${next.start}`);
      } else {
        say(s.start, `Kurze Pause. Als Nächstes: ${next.name}. ${next.start}`);
      }
      say(s.end - 2 * S, 'Und jetzt halten.');
    } else if (s.kind === 'stretch') {
      const e = segmentExercise(program, s);
      if (e.sides) sideCues(say, s, e);
      else say(s.start + len / 2, e.mid);
      if (s.index === COACH_STRETCHES.length - 1) say(s.end, 'Geschafft! Stark gemacht. Jetzt gut trinken.');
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
  'Wärmen Sie sich vorher auf – mit „Aufwärmen und Dehnen“ macht der Coach das mit Ihnen. Bei Bluthochdruck, Herz- oder Bandscheibenproblemen vorher ärztlich abklären.',
]);
