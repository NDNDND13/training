// Coach-Bereich (Reiter „Coach“, #/coach) und laufende Einheit (#/coach/lauf): geführter Core-Zirkel zum
// Mitmachen – großes bewegtes Piktogramm, große Zeit, Ansagen per Stimme. Eigener Bereich ohne Einfluss
// auf Pläne, Trainings und Auswertungen.

import { COACH_PROGRAMS, COACH_EXERCISES, COACH_SAFETY, findProgram, sessionTimeline, stateAt, sessionElapsed, totalSeconds, segmentExercise, blockLength, extrasMinutes, rankVoices, chooseVoiceName, commonFormat } from '../../domain/coach.js';
import {
  CORE_WEEKS,
  CORE_SESSION_KEYS,
  CORE_SESSIONS,
  corePlanOf,
  corePlanNext,
  corePlanKey,
  corePlanProgram,
  coreCellState,
  coreSessionName,
  coreWeek,
  corePlanMoved,
  corePlanDoneToday,
  corePlanPauseHint,
  stepBackTarget,
} from '../../domain/core-plan.js';
import { findExercise } from '../../domain/exercises.js';
import { COACH_RUN_ROUTE } from '../../domain/ui-state.js';
import { escapeHtml } from '../format.js';
import { stagePictogram, listPictogram } from '../pictogram.js';
import { clockText } from '../../domain/timer.js';
import { iconSkipBack, iconSkipForward, iconSpeaker } from '../icons.js';

const minutesText = (secs) => `ca. ${Math.round(secs / 60)} Min.`;

// Eigene Arbeitszeiten einzelner Übungen (z. B. „Bärenstand 25 Sek.“).
function ownWork(p) {
  const own = Object.entries(p.exerciseWork || {}).filter(([id]) => p.exercises.includes(id));
  return own.length ? ` (${own.map(([id, secs]) => `${COACH_EXERCISES[id].name} ${secs} Sek.`).join(', ')})` : '';
}

function programCard(p, extras) {
  const names = p.exercises.map((id) => COACH_EXERCISES[id].name).join(' · ');
  return (
    `<button type="button" class="coach-card" data-action="coachStart" data-program-key="${p.key}">` +
    `<span class="coach-card__head"><span class="coach-card__name">${escapeHtml(p.name)}</span><span class="coach-card__time">${minutesText(totalSeconds(p, { extras }))}</span></span>` +
    (extras ? `<span class="coach-card__extras">mit Aufwärmen und Dehnen</span>` : '') +
    `<span class="coach-card__meta">${p.exercises.length} Übungen nacheinander · je ${p.work} Sek.${escapeHtml(ownWork(p))} · dazwischen ${p.rest} Sek. Pause · ${p.rounds} Durchgänge · ${p.roundRest} Sek. Pause zwischen den Durchgängen</span>` +
    `<span class="coach-card__list">${escapeHtml(names)}</span></button>`
  );
}

// Umschalter im Stil der Modus-Knöpfe (Häkchen am gewählten Knopf).
function switchButton(action, current, on, label) {
  const chosen = current === on;
  return `<button type="button" class="mode-button${chosen ? ' mode-button--on' : ''}" data-action="${action}" data-on="${on}" aria-pressed="${chosen}">${chosen ? '✓ ' : ''}${label}</button>`;
}

const QUALITY_TAG = { premium: 'Premium', enhanced: 'Erweitert', normal: '', simple: 'einfach' };
export const NO_VOICE_HINT = 'Auf diesem Gerät gibt es keine deutsche Stimme. Der Coach zeigt alles auf dem Bildschirm.';

// Stimmenwahl: zuerst „Automatisch (beste Stimme)“ (leerer Name → ui.coachVoiceName gelöscht), dann die
// deutschen Stimmen des Geräts (von der Schale geliefert), beste zuerst. Einfache Effekt-Stimmen
// (Eloquence: Shelley, Oma, Rocko …) stehen hinter „Weitere Stimmen zeigen“, damit die Liste kurz bleibt.
function voiceChoice(view) {
  const ui = view.ui || {};
  const voices = Array.isArray(view.voices) ? view.voices : [];
  const ranked = rankVoices(voices);
  const loadHint = `<p class="sheet__hint">Schönere Stimme: auf dem iPhone oder iPad unter Einstellungen › Bedienungshilfen › Gesprochene Inhalte › Stimmen › Deutsch eine Stimme mit „Erweitert“ oder „Premium“ laden, z. B. Anna oder Petra (ab iOS 26 heißt der Punkt „Lesen &amp; Sprechen“). Danach die App neu öffnen. Wenn Apple die Stimme für Web-Apps freigibt, erscheint sie hier oben in der Liste.</p>`;
  // Keine Sprachausgabe oder keine deutsche Stimme: schlichter Hinweis statt Liste und Probe.
  if (view.speechSupported === false) return `<h2 class="section-title">Welche Stimme?</h2><p class="coach-no-voice">${NO_VOICE_HINT}</p>`;
  if (ranked.length === 0 && voices.length > 0) return `<h2 class="section-title">Welche Stimme?</h2><p class="coach-no-voice">${NO_VOICE_HINT}</p>${loadHint}`;
  const chosen = chooseVoiceName(ranked, ui.coachVoiceName);
  const auto = !(typeof ui.coachVoiceName === 'string' && ranked.some((v) => v.name === ui.coachVoiceName));
  const hasBetter = ranked.some((v) => v.quality !== 'simple');
  const simpleCount = hasBetter ? ranked.filter((v) => v.quality === 'simple').length : 0;
  const more = ui.coachMoreVoices === true;
  const option = (name, label, on) =>
    `<button type="button" class="mode-button coach-voice-option${on ? ' mode-button--on' : ''}" data-action="coachPickVoice" data-name="${escapeHtml(name)}" aria-pressed="${on}">${on ? '✓ ' : ''}${label}</button>`;
  const rows = ranked
    .filter((v) => !hasBetter || v.quality !== 'simple' || more || (!auto && v.name === chosen))
    .map((v) => {
      const tag = QUALITY_TAG[v.quality] && !new RegExp(QUALITY_TAG[v.quality], 'i').test(v.name) ? QUALITY_TAG[v.quality] : '';
      const extra = [tag, v.name === ranked[0].name ? 'empfohlen' : ''].filter(Boolean).join(', ');
      return option(v.name, `${escapeHtml(v.name)}${extra ? ` <span class="coach-voice-option__tag">(${extra})</span>` : ''}`, !auto && v.name === chosen);
    })
    .join('');
  const autoRow = ranked.length
    ? option('', `Automatisch (beste Stimme) <span class="coach-voice-option__tag">– jetzt ${escapeHtml(ranked[0].name)}</span>`, auto)
    : '';
  const toggle = simpleCount
    ? `<button type="button" class="button-outline coach-voice-more" data-action="ui.coachMoreVoices" data-on="${!more}" aria-expanded="${more}">${more ? 'Weitere Stimmen ausblenden' : `Weitere Stimmen zeigen (${simpleCount})`}</button>`
    : '';
  const list = ranked.length
    ? `<div class="mode-row coach-voices">${autoRow}${rows}</div>${toggle}`
    : `<p class="sheet__hint">Die Liste der Stimmen erscheint nach dem ersten Tipp auf „Probe hören“.</p>`;
  return (
    `<h2 class="section-title">Welche Stimme?</h2>${list}` +
    `<button type="button" class="button-cancel coach-voice-test" data-action="coachVoiceTest">${iconSpeaker(26)}<span>Probe hören</span></button>` +
    loadHint
  );
}

// Text oben im Coach-Reiter: aus den Programmen abgeleitet (freie Programme und der 4-Wochen-Plan);
// sind sie verschieden, allgemein.
function introText() {
  const f = commonFormat([...COACH_PROGRAMS, corePlanProgram(corePlanKey(1, 1, 'A'))]);
  if (f.exercises && f.rest && f.rounds && f.roundRest) {
    return `Core-Training zum Mitmachen: ${f.exercises} Übungen nacheinander, dazwischen ${f.rest} Sekunden Pause. Das Ganze ${f.rounds}-mal, zwischen den Durchgängen ${f.roundRest} Sekunden Pause. Die Stimme sagt Ihnen, was zu tun ist.`;
  }
  return 'Core-Training zum Mitmachen: mehrere Übungen nacheinander mit kurzen Pausen, in mehreren Durchgängen. Die Stimme sagt Ihnen, was zu tun ist.';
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
    `<section class="screen coach-home" aria-labelledby="screen-title"><h1 class="title" id="screen-title">Coach</h1>` +
    `<p class="meta">${introText()}</p>` +
    resume +
    corePlanSection(view, extras) +
    `<p class="coach-safety-short">${extras ? '' : 'Vorher 3–5 Minuten aufwärmen. '}Bei Schmerz aufhören. Hinweise unten.</p>` +
    `<h2 class="section-title">Aufwärmen und Dehnen</h2><div class="mode-row">${extrasBtn(true, 'Mit')}${extrasBtn(false, 'Ohne')}</div>` +
    `<p class="sheet__hint">Mit: vorher etwa ${extrasMinutes(COACH_PROGRAMS[0]).warmup} Minuten sanft aufwärmen, danach etwa ${extrasMinutes(COACH_PROGRAMS[0]).stretch} Minuten dehnen. Der Coach leitet beides an. Gilt ab der nächsten Einheit.</p>` +
    `<h2 class="section-title">Einzelne Programme</h2><p class="sheet__hint">Zählen nicht für den 4-Wochen-Plan.</p><div class="card-list">${COACH_PROGRAMS.map((p) => programCard(p, extras)).join('')}</div>` +
    `<h2 class="section-title">Stimme</h2><div class="mode-row">${voiceBtn(true, 'Stimme an')}${voiceBtn(false, 'Stimme aus')}</div>` +
    `<p class="sheet__hint">Kein Ton? Stummschaltung (Aktionstaste) prüfen. Musik wird während einer Ansage kurz leiser. Der Bildschirm bleibt während der Einheit an.</p>` +
    (voiceOn ? voiceChoice(view) : '') +
    `<div class="explain"><h2 class="explain__title">Bevor Sie starten</h2><ul class="explain__list">${COACH_SAFETY.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ul></div>` +
    `<p class="sheet__hint">Die Einheiten erscheinen nicht im Trainings-Verlauf. Gemerkt wird nur der Stand im 4-Wochen-Core-Plan (er ist in der Datensicherung enthalten).</p></section>`
  );
}

// Übung läuft (gelb, bewegtes Bild); sonst Pause bzw. Vorlauf mit der Vorschau der nächsten Übung.
const ACTIVE_PHASE = { work: 'Arbeit', warmup: 'Aufwärmen', stretch: 'Dehnen' };
const BLOCK = { warmup: 'Aufwärmen', stretch: 'Dehnen' };

// Kleine Zeile über der Überschrift und Überschrift eines Abschnitts ohne Übung (Pause, Vorlauf).
function restTexts(s, extras) {
  if (s.kind === 'prep') return { phase: extras ? 'Aufwärmen' : 'Vorbereitung', title: 'Gleich geht’s los' };
  if (s.kind === 'roundRest') return { phase: `Durchgang ${s.round - 1} fertig`, title: `Pause vor Durchgang ${s.round}` };
  if (s.kind === 'rest' && s.index === 0) return { phase: 'Aufwärmen geschafft', title: 'Pause' }; // Übergang in den Zirkel
  if (s.kind === 'warmupNext') return { phase: 'Aufwärmen', title: 'Pause' };
  if (s.kind === 'stretchNext') return { phase: s.index === 0 ? 'Zirkel geschafft' : 'Dehnen', title: 'Pause' };
  return { phase: 'Durchatmen', title: 'Pause' };
}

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
  const active = Object.hasOwn(ACTIVE_PHASE, s.kind);
  // Einseitige Übungen wechseln innerhalb desselben Abschnitts die Seite (rechts, dann links).
  const secondSide = active && e.sides === true && st.remaining * 1000 <= (s.end - s.start) / 2;
  const side = active && e.sides ? (secondSide ? 'linke Seite' : 'rechte Seite') : null;
  const rest = active ? null : restTexts(s, extras);
  return {
    done: false,
    program,
    extras,
    kind: s.kind,
    active,
    phase: active ? (side ? `${ACTIVE_PHASE[s.kind]} · ${side}` : ACTIVE_PHASE[s.kind]) : rest.phase,
    title: active ? e.name : rest.title,
    block: BLOCK[s.block] ?? null,
    exId: e.id,
    name: e.name,
    next: active ? null : e.name,
    side,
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

// Steuerung: Zurück | Pause/Weiter | Vor (drei gleich breite Knöpfe).
function controls(paused) {
  const main = paused
    ? `<button type="button" class="button-continue coach-buttons__main" data-action="coachResume">Weiter</button>`
    : `<button type="button" class="button-cancel coach-buttons__main" data-action="coachPause">Pause</button>`;
  return (
    `<div class="coach-buttons">` +
    `<button type="button" class="button-outline coach-buttons__jump" data-action="coachBack" aria-label="Zurück">${iconSkipBack(30)}<span class="coach-buttons__label" aria-hidden="true">Zurück</span></button>` +
    main +
    `<button type="button" class="button-outline coach-buttons__jump" data-action="coachSkip" aria-label="Vor">${iconSkipForward(30)}<span class="coach-buttons__label" aria-hidden="true">Vor</span></button>` +
    `</div>`
  );
}

export function renderRun(view) {
  const v = coachView(view.ui, view.now ?? Date.now());
  if (!v) return render(view);
  if (v.done) {
    return (
      `<section class="screen coach-run coach-run--done" aria-labelledby="screen-title"><h1 class="title" id="screen-title">Geschafft!</h1>` +
      (v.program.plan ? planDoneText(view, v.program.plan, view.ui.coach.outcome) : '') +
      `<p class="coach-done__text">${escapeHtml(v.program.name)} · ${v.program.rounds} Durchgänge · ${minutesText(v.total / 1000)}</p>` +
      `<p class="meta">${v.extras ? 'Mit Aufwärmen und Dehnen. Jetzt gut trinken.' : 'Jetzt ruhig dehnen und gut trinken.'}</p>` +
      // Zurück: in den letzten Abschnitt (backTarget); eine Plan-Einheit zählt trotzdem nur einmal.
      `<div class="coach-done__buttons">` +
      `<button type="button" class="button-cancel coach-done__back" data-action="coachBack">Zurück</button>` +
      `<button type="button" class="button-continue coach-done__finish" data-action="ui.coachStop">Fertig</button></div></section>`
    );
  }
  const entry = findExercise(view.catalog, v.exId);
  // Übung: bewegtes Bild mit gelbem Rahmen. Pause: ruhiges, gedämpftes Startbild der nächsten Übung.
  const stage = v.active
    ? stagePictogram(entry, { fit: true }).replace('class="stage__pik"', 'class="stage__pik" data-stage-endless="1"')
    : stagePictogram(entry, { fit: true, still: true });
  const plan = v.program.plan;
  const planName = plan ? `${escapeHtml(coreSessionName(plan.level, plan.week, plan.session))} · ` : '';
  const info = v.block
    ? `${planName}${v.block} · Übung <b>${v.index + 1} von ${v.count}</b>`
    : plan
      ? `${planName}Durchgang <b>${v.round} von ${v.program.rounds}</b>`
      : `Durchgang <b>${v.round} von ${v.program.rounds}</b> · Übung <b>${v.index + 1} von ${v.count}</b>`;
  // Angehalten: statt „Leichter: …“ die Stimme an/aus (gilt sofort für die weiteren Ansagen).
  const voiceOn = view.ui.coachVoice !== false;
  const below = v.paused
    ? `<div class="mode-row mode-row--inline coach-voice">${switchButton('ui.coachVoice', voiceOn, true, 'Stimme an')}${switchButton('ui.coachVoice', voiceOn, false, 'Stimme aus')}</div>`
    : v.active
      ? `<p class="coach-easier">Leichter: ${escapeHtml(v.easier)}</p>`
      : '';
  const next = v.next ? `<p class="coach-next">Als Nächstes: <b>${escapeHtml(v.next)}</b></p>` : '';
  return (
    `<div class="coach-top"><span class="coach-top__info">${info}</span>` +
    `<button type="button" class="button-outline coach-top__stop" data-action="coachStopAsk" data-dialog="coach-stop">Beenden</button></div>` +
    `<section class="screen coach-run coach-run--${v.kind}${v.active ? ' coach-run--active' : ' coach-run--rest'}${v.paused ? ' coach-run--paused' : ''}" aria-labelledby="screen-title" data-coach-seg="${v.segKey}">` +
    `<div class="coach-head"><p class="coach-phase" data-coach-phase>${v.paused ? 'Angehalten' : escapeHtml(v.phase)}</p>` +
    `<h1 class="title coach-name" id="screen-title">${escapeHtml(v.title)}</h1>${next}</div>` +
    `<div class="coach-stage${v.active ? '' : ' coach-stage--next'}">${stage}</div>` +
    `<div class="coach-panel">` +
    `<p class="coach-digits" role="timer" data-coach-digits>${v.digits}</p>` +
    `<div class="coach-progress" aria-hidden="true"><span class="coach-progress__bar" data-coach-bar data-p="${Math.round(v.progress * 1000)}"></span></div>` +
    `<p class="coach-cue">${escapeHtml(v.cue)}</p>` +
    below +
    controls(v.paused) +
    `</div></section>`
  );
}

// --- 4-Wochen-Core-Plan (0.41.1) ------------------------------------------------------------------------

const planMinutes = (key, extras) => minutesText(totalSeconds(corePlanProgram(key), { extras }));
const sessionLabel = (session) => `Einheit ${session} – ${CORE_SESSIONS[session].title}`;

// Ein Kästchen der Übersicht: geschafft = gefüllt mit ✓, als Nächstes = dicker Rahmen mit „nächste“,
// offen = leer. Form und Text tragen den Zustand, nie die Farbe allein (Rot-Grün-Schwäche).
const CELL_MARK = { done: '✓', next: 'nächste', open: '' };
const CELL_SAY = { done: 'geschafft', next: 'als Nächstes', open: 'offen' };
function cell(level, week, session, state) {
  return (
    `<button type="button" class="core-cell core-cell--${state}" data-action="ui.openSheet" data-sheet="core-session" data-level="${level}" data-week="${week}" data-session="${session}" aria-label="Woche ${week}, Einheit ${session}, ${CELL_SAY[state]}">` +
    `<span class="core-cell__key" aria-hidden="true">${session}</span><span class="core-cell__mark" aria-hidden="true">${CELL_MARK[state]}</span></button>`
  );
}

function overview(data) {
  const cp = corePlanOf(data);
  let rows = '';
  for (let w = 1; w <= CORE_WEEKS; w++) {
    const wk = coreWeek(cp.level, w);
    rows +=
      `<div class="core-week${w === cp.week ? ' core-week--now' : ''}"><p class="core-week__label">Woche ${w} · ${wk.work} Sek.${wk.stage === 'aufbau' ? ' · schwerer' : ''}</p>` +
      `<div class="core-week__cells">${CORE_SESSION_KEYS.map((s) => cell(cp.level, w, s, coreCellState(data, w, s))).join('')}</div></div>`;
  }
  return (
    `<div class="core-overview"><h3 class="core-overview__title">${cp.level > 1 ? `Stufe ${cp.level} · ` : ''}Übersicht</h3>${rows}` +
    `<p class="core-legend">✓ = geschafft · „nächste“ = als Nächstes dran. Antippen zeigt die Übungen.</p></div>`
  );
}

function planCard(view, extras) {
  const data = view.data;
  const now = view.now ?? Date.now();
  const next = corePlanNext(data);
  const wk = coreWeek(next.level, next.week);
  const today = corePlanDoneToday(data, now);
  const pause = corePlanPauseHint(data, now);
  const back = pause ? stepBackTarget(data) : null;
  // Wochenwechsel: einmal am Anfang einer Woche ankündigen (Woche 3: schwerere Übungen, dafür kürzer).
  const fresh = corePlanOf(data).done.length === 0 && next.week > 1;
  const prev = fresh ? coreWeek(next.level, next.week - 1) : null;
  const banner = !fresh
    ? ''
    : wk.stage === 'aufbau' && prev.stage === 'grund'
      ? `<p class="core-card__banner">Neu ab Woche ${next.week}: schwerere Übungen, dafür ${wk.work} Sekunden je Übung.</p>`
      : `<p class="core-card__banner">Neu ab Woche ${next.week}: ${wk.work} Sekunden je Übung.</p>`;
  const cp = corePlanOf(data);
  const last = cp.history[cp.history.length - 1];
  const level = cp.level > 1 && cp.week === 1 && cp.done.length === 0 && last && last.level === cp.level - 1
    ? `<p class="core-card__banner">Stufe ${next.level - 1} geschafft ✓ Jetzt Stufe ${next.level}: Sie beginnt etwas leichter.</p>`
    : '';
  const pauseBox = pause
    ? `<div class="core-card__pause"><p class="core-card__hint">Ihre letzte Plan-Einheit ist ${pause.days} Tage her. Lieber eine Woche früher einsteigen?</p>` +
      `<button type="button" class="button-outline core-card__back" data-action="openDialog" data-dialog="core-step-back">${back.week < next.week ? `Zurück zu Woche ${back.week}` : `Woche ${back.week} neu beginnen`}</button></div>`
    : '';
  return (
    `<div class="core-card">` +
    `<p class="core-card__label">${today ? 'Heute schon geschafft ✓ · Als Nächstes' : 'Heute'}:</p>` +
    `<h3 class="core-card__title">${escapeHtml(coreSessionName(next.level, next.week, next.session))}</h3>` +
    `<p class="core-card__focus">${escapeHtml(CORE_SESSIONS[next.session].title)} · ${planMinutes(next.key, extras)}${extras ? ' mit Aufwärmen und Dehnen' : ''}</p>` +
    level +
    banner +
    pauseBox +
    `<button type="button" class="button-continue core-card__start" data-action="coachStart" data-program-key="${next.key}">Start</button>` +
    `<div class="core-card__more">` +
    `<button type="button" class="button-outline" data-action="ui.openSheet" data-sheet="core-session" data-level="${next.level}" data-week="${next.week}" data-session="${next.session}">Übungen ansehen</button>` +
    `<button type="button" class="button-outline" data-action="ui.openSheet" data-sheet="core-week">Andere Einheit</button>` +
    `</div></div>`
  );
}

function corePlanSection(view, extras) {
  const data = view.data;
  return (
    `<h2 class="section-title">4-Wochen-Core-Plan</h2>` +
    `<p class="sheet__hint core-intro">4 Einheiten im Wechsel (A bis D), jede Woche etwas schwerer. Gezählt werden Einheiten, nicht Tage: 3 bis 4 pro Woche sind ideal.</p>` +
    `<div class="core-plan">${planCard(view, extras)}${overview(data)}</div>` +
    `<p class="sheet__hint core-note">Ehrlich gesagt: Sichtbar wird ein Sixpack vor allem über wenig Körperfett und die Ernährung – der Plan baut die Muskeln dafür auf.</p>` +
    (corePlanMoved(data) ? `<button type="button" class="button-outline core-restart" data-action="openDialog" data-dialog="core-restart">Plan neu beginnen</button>` : '')
  );
}

// Blatt „Woche 2 · Einheit B“: Schwerpunkt, Zeiten, die 7 Übungen mit Bild und ein Start-Knopf.
export function renderCoreSessionSheet(o, view) {
  const data = view.data;
  const ui = view.ui || {};
  const extras = ui.coachExtras !== false;
  const cp = corePlanOf(data);
  const key = corePlanKey(o.level, o.week, o.session);
  const program = corePlanProgram(key);
  if (!program) return '';
  const state = o.level === cp.level ? coreCellState(data, o.week, o.session) : o.level < cp.level ? 'done' : 'open';
  const current = o.level === cp.level && o.week === cp.week;
  const status = {
    done: '✓ Schon geschafft.',
    next: 'Als Nächstes dran.',
    open: current ? 'Diese Woche noch offen.' : `Dran in Woche ${o.week}.`,
  }[state];
  const rows = program.exercises
    .map((id, i) => {
      const entry = findExercise(view.catalog, id);
      const e = COACH_EXERCISES[id];
      const name = program.overrides && program.overrides[id] && program.overrides[id].name ? program.overrides[id].name : e.name;
      return `<li class="core-ex">${listPictogram(entry)}<span class="core-ex__name"><b>${i + 1}.</b> ${escapeHtml(name)}${e.sides ? ' <span class="core-ex__hint">(beide Seiten)</span>' : ''}</span></li>`;
    })
    .join('');
  const counts = current && state !== 'done';
  const start = counts
    ? `<button type="button" class="button-continue" data-action="coachStart" data-program-key="${key}">Diese Einheit starten</button>`
    : `<button type="button" class="button-continue" data-action="coachStart" data-program-key="${key}">${state === 'done' ? 'Nochmal machen' : 'Trotzdem jetzt machen'}</button>` +
      `<p class="sheet__hint">${state === 'done' ? 'Zählt nicht noch einmal für den Plan.' : 'Zählt nicht für den Plan. Dran ist die nächste Einheit Ihrer Woche.'}</p>`;
  return (
    `<div class="scrim" data-action="ui.closeOverlay"></div>` +
    `<div class="sheet core-sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">` +
    `<h2 class="sheet__title" id="sheet-title">${escapeHtml(coreSessionName(o.level, o.week, o.session))}</h2>` +
    `<p class="core-sheet__focus"><b>${escapeHtml(CORE_SESSIONS[o.session].title)}</b> – ${escapeHtml(CORE_SESSIONS[o.session].focus)}</p>` +
    `<p class="core-sheet__meta">${program.exercises.length} Übungen · je ${program.work} Sek. · ${program.rounds} Durchgänge · ${planMinutes(key, extras)}${extras ? ' mit Aufwärmen und Dehnen' : ''}</p>` +
    `<p class="core-sheet__status">${status}</p>` +
    `<div class="core-sheet__start">${start}</div>` +
    `<ol class="core-ex-list">${rows}</ol>` +
    `<div class="sheet__buttons"><button type="button" class="button-cancel" data-action="ui.closeOverlay">Schließen</button></div></div>`
  );
}

// Blatt „Andere Einheit“: die 4 Einheiten der laufenden Woche zur Wahl.
export function renderCoreWeekSheet(o, view) {
  const data = view.data;
  const cp = corePlanOf(data);
  const rows = CORE_SESSION_KEYS.map((s) => {
    const state = coreCellState(data, cp.week, s);
    const tag = state === 'done' ? ' · geschafft' : state === 'next' ? ' · als Nächstes' : '';
    return (
      `<button type="button" class="mode-button core-pick${state === 'done' ? ' core-pick--done' : ''}" data-action="ui.openSheet" data-sheet="core-session" data-level="${cp.level}" data-week="${cp.week}" data-session="${s}">` +
      `${state === 'done' ? '✓ ' : ''}${escapeHtml(sessionLabel(s))}<span class="core-pick__tag">${tag}</span></button>`
    );
  }).join('');
  return (
    `<div class="scrim" data-action="ui.closeOverlay"></div>` +
    `<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">` +
    `<h2 class="sheet__title" id="sheet-title">${escapeHtml(cp.level > 1 ? `Stufe ${cp.level} · ` : '')}Woche ${cp.week}: Einheit wählen</h2>` +
    `<p class="sheet__hint">Die Reihenfolge ist frei. Die Woche ist geschafft, wenn alle 4 Einheiten erledigt sind.</p>` +
    `<div class="mode-row core-picks">${rows}</div>` +
    `<div class="sheet__buttons"><button type="button" class="button-cancel" data-action="ui.closeOverlay">Schließen</button></div></div>`
  );
}

// Fertig-Bildschirm einer Plan-Einheit: „Einheit B geschafft ✓ · Als Nächstes: Woche 2 · Einheit C“.
// Was die Einheit bewirkt hat, steht in ui.coach.outcome (beim Zählen gemerkt, corePlanOutcome): „Stufe 1
// geschafft ✓“ nur, wenn genau diese Sitzung die Stufe abgeschlossen hat; eine Wiederholung zählt nicht.
function planDoneText(view, plan, outcome) {
  const next = corePlanNext(view.data);
  return (
    `<p class="coach-done__plan">Einheit ${plan.session} geschafft ✓${outcome === 'level' ? ` · Stufe ${plan.level} geschafft ✓` : ''}</p>` +
    (outcome === 'none' ? `<p class="coach-done__note">Zählt nicht für den Fortschritt im Plan.</p>` : '') +
    `<p class="coach-done__next">Als Nächstes: <b>${escapeHtml(coreSessionName(next.level, next.week, next.session))}</b> – ${escapeHtml(CORE_SESSIONS[next.session].title)}</p>`
  );
}
