// Coach-Bereich (Reiter „Coach“, #/coach) und laufende Einheit (#/coach/lauf): geführter Core-Zirkel zum
// Mitmachen – großes bewegtes Piktogramm, große Zeit, Ansagen per Stimme. Eigener Bereich ohne Einfluss
// auf Pläne, Trainings und Auswertungen.

import { COACH_PROGRAMS, COACH_EXERCISES, COACH_SAFETY, findProgram, sessionTimeline, stateAt, sessionElapsed, totalSeconds, segmentExercise, blockLength, extrasMinutes } from '../../domain/coach.js';
import { findExercise } from '../../domain/exercises.js';
import { COACH_RUN_ROUTE } from '../../domain/ui-state.js';
import { escapeHtml } from '../format.js';
import { stagePictogram } from '../pictogram.js';
import { clockText } from '../../domain/timer.js';

const minutesText = (secs) => `ca. ${Math.round(secs / 60)} Min.`;

function programCard(p, extras) {
  const names = p.exercises.map((id) => COACH_EXERCISES[id].name).join(' · ');
  return (
    `<button type="button" class="coach-card" data-action="coachStart" data-program-key="${p.key}">` +
    `<span class="coach-card__head"><span class="coach-card__name">${escapeHtml(p.name)}</span><span class="coach-card__time">${minutesText(totalSeconds(p, { extras }))}</span></span>` +
    (extras ? `<span class="coach-card__extras">mit Aufwärmen und Dehnen</span>` : '') +
    `<span class="coach-card__meta">${p.exercises.length} Übungen · je ${p.work} Sek. · ${p.rest} Sek. Pause · ${p.rounds} Durchgänge · ${p.roundRest} Sek. Pause zwischen den Durchgängen</span>` +
    `<span class="coach-card__list">${escapeHtml(names)}</span></button>`
  );
}

// Umschalter im Stil der Modus-Knöpfe (Häkchen am gewählten Knopf).
function switchButton(action, current, on, label) {
  const chosen = current === on;
  return `<button type="button" class="mode-button${chosen ? ' mode-button--on' : ''}" data-action="${action}" data-on="${on}" aria-pressed="${chosen}">${chosen ? '✓ ' : ''}${label}</button>`;
}

export function render(view) {
  const ui = view.ui || {};
  const voiceOn = ui.coachVoice !== false;
  const extras = ui.coachExtras !== false;
  const cv = coachView(ui, view.now ?? Date.now());
  const running = cv && !cv.done ? cv.program : null;
  const resume = running
    ? `<button type="button" class="run-card coach-resume" data-action="ui.navigate" data-route="${COACH_RUN_ROUTE}"><span class="run-card__label">Einheit läuft</span><span class="run-card__name">${escapeHtml(running.name)}</span><span class="button-continue run-card__go">Weiter ›</span></button>`
    : '';
  const voiceBtn = (on, label) => switchButton('ui.coachVoice', voiceOn, on, label);
  const extrasBtn = (on, label) => switchButton('ui.coachExtras', extras, on, label);
  return (
    `<section class="screen" aria-labelledby="screen-title"><h1 class="title" id="screen-title">Coach</h1>` +
    `<p class="meta">Core-Training zum Mitmachen: 7 Übungen, 20 Sekunden Pause, 3 Durchgänge. Die Stimme sagt Ihnen, was zu tun ist.</p>` +
    resume +
    `<p class="coach-safety-short">${extras ? '' : 'Vorher 3–5 Minuten aufwärmen. '}Bei Schmerz aufhören. Hinweise unten.</p>` +
    `<h2 class="section-title">Aufwärmen und Dehnen</h2><div class="mode-row">${extrasBtn(true, 'Mit')}${extrasBtn(false, 'Ohne')}</div>` +
    `<p class="sheet__hint">Mit: vorher etwa ${extrasMinutes(COACH_PROGRAMS[0]).warmup} Minuten sanft aufwärmen, danach etwa ${extrasMinutes(COACH_PROGRAMS[0]).stretch} Minuten dehnen. Der Coach leitet beides an. Gilt ab der nächsten Einheit.</p>` +
    `<h2 class="section-title">Programm wählen</h2><div class="card-list">${COACH_PROGRAMS.map((p) => programCard(p, extras)).join('')}</div>` +
    `<h2 class="section-title">Stimme</h2><div class="mode-row">${voiceBtn(true, 'Stimme an')}${voiceBtn(false, 'Stimme aus')}</div>` +
    `<p class="sheet__hint">Kein Ton? Stummschaltung (Aktionstaste) prüfen. Musik wird während einer Ansage kurz leiser. Der Bildschirm bleibt während der Einheit an.</p>` +
    `<div class="explain"><h2 class="explain__title">Bevor Sie starten</h2><ul class="explain__list">${COACH_SAFETY.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ul></div>` +
    `<p class="sheet__hint">Test-Bereich: Die Einheiten werden nicht im Verlauf gespeichert.</p></section>`
  );
}

const PHASE = {
  prep: 'Gleich geht’s los',
  work: 'Arbeit',
  rest: 'Pause',
  roundRest: 'Pause zwischen den Durchgängen',
  warmup: 'Aufwärmen',
  warmupNext: 'Pause',
  stretch: 'Dehnen',
  stretchNext: 'Pause',
};
const ACTIVE = new Set(['work', 'warmup', 'stretch']); // Übung läuft (sonst: Ansage der nächsten)
const BLOCK = { warmup: 'Aufwärmen', stretch: 'Dehnen' };

// Texte der laufenden Einheit zum Zeitpunkt `now` (die Schale aktualisiert damit jede Sekunde nur die Ziffern).
export function coachView(ui, now) {
  const c = ui && ui.coach;
  const program = c && findProgram(c.programKey);
  if (!program) return null;
  const tl = sessionTimeline(c);
  const extras = c.extras === true;
  const st = stateAt(tl, sessionElapsed(c, now));
  if (st.done) return { done: true, program, extras, total: tl.total };
  const s = st.segment;
  const e = segmentExercise(program, s);
  const active = ACTIVE.has(s.kind);
  const secondSide = active && e.sides && st.remaining * 1000 <= (s.end - s.start) / 2;
  return {
    done: false,
    program,
    extras,
    kind: s.kind,
    phase: PHASE[s.kind],
    block: BLOCK[s.block] ?? null,
    exId: e.id,
    name: active ? e.name : `Als Nächstes: ${e.name}`,
    cue: secondSide ? `Andere Seite. ${e.mid}` : active ? e.mid : e.start,
    easier: e.easier,
    digits: clockText(st.remaining),
    round: s.round,
    index: s.index,
    count: blockLength(program, s),
    progress: st.progress,
    paused: c.pausedAt !== null,
    segKey: `${s.kind}-${s.round}-${s.index}${secondSide ? '-b' : ''}`,
  };
}

export function renderRun(view) {
  const v = coachView(view.ui, view.now ?? Date.now());
  if (!v) return render(view);
  if (v.done) {
    return (
      `<section class="screen coach-run coach-run--done" aria-labelledby="screen-title"><h1 class="title" id="screen-title">Geschafft!</h1>` +
      `<p class="coach-done__text">${escapeHtml(v.program.name)} · ${v.program.rounds} Durchgänge · ${minutesText(v.total / 1000)}</p>` +
      `<p class="meta">${v.extras ? 'Mit Aufwärmen und Dehnen. Jetzt gut trinken.' : 'Jetzt ruhig dehnen und gut trinken.'}</p>` +
      `<button type="button" class="button-continue" data-action="ui.coachStop">Fertig</button></section>`
    );
  }
  const entry = findExercise(view.catalog, v.exId);
  const stage = stagePictogram(entry, { fit: true }).replace('class="stage__pik"', 'class="stage__pik" data-stage-endless="1"');
  const info = v.block
    ? `${v.block} · Übung <b>${v.index + 1} von ${v.count}</b>`
    : `Durchgang <b>${v.round} von ${v.program.rounds}</b> · Übung <b>${v.index + 1} von ${v.count}</b>`;
  // Angehalten: statt „Leichter: …“ die Stimme an/aus (gilt sofort für die weiteren Ansagen).
  const voiceOn = view.ui.coachVoice !== false;
  const below = v.paused
    ? `<div class="mode-row mode-row--inline coach-voice">${switchButton('ui.coachVoice', voiceOn, true, 'Stimme an')}${switchButton('ui.coachVoice', voiceOn, false, 'Stimme aus')}</div>`
    : `<p class="coach-easier">Leichter: ${escapeHtml(v.easier)}</p>`;
  return (
    `<div class="coach-top"><span class="coach-top__info">${info}</span>` +
    `<button type="button" class="button-outline coach-top__stop" data-action="coachStopAsk" data-dialog="coach-stop">Beenden</button></div>` +
    `<section class="screen coach-run coach-run--${v.kind}${v.paused ? ' coach-run--paused' : ''}" aria-labelledby="screen-title" data-coach-seg="${v.segKey}">` +
    `<p class="coach-phase" data-coach-phase>${v.paused ? 'Angehalten' : escapeHtml(v.phase)}</p>` +
    `<h1 class="title coach-name" id="screen-title">${escapeHtml(v.name)}</h1>` +
    `<div class="coach-stage">${stage}</div>` +
    `<p class="coach-digits" role="timer" data-coach-digits>${v.digits}</p>` +
    `<div class="coach-progress" aria-hidden="true"><span class="coach-progress__bar" data-coach-bar data-p="${Math.round(v.progress * 1000)}"></span></div>` +
    `<p class="coach-cue">${escapeHtml(v.cue)}</p>` +
    below +
    `<div class="coach-buttons">` +
    (v.paused
      ? `<button type="button" class="button-continue coach-buttons__main" data-action="coachResume">Weiter</button>`
      : `<button type="button" class="button-cancel coach-buttons__main" data-action="coachPause">Pause</button>`) +
    `<button type="button" class="button-outline coach-buttons__skip" data-action="coachSkip">Überspringen ›</button></div></section>`
  );
}
