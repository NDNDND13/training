// Plan-Assistent (#/assistent) und Vorschlag (#/assistent/vorschlag): Ziele, Tage, Dauer und Ort wählen
// (0.48.0: auch „Beides“ – gemischte Woche mit „Davon zu Hause“)
// (zu Hause zusätzlich die Ausstattung, einmal eingeben – sie bleibt gemerkt), dann zeigt die App die
// vollständigen Pläne mit Begründung; „Pläne übernehmen“ legt sie als Studio-Pläne an.
// 0.45.0: oben „Über Sie“ (Erfahrung, Altersgruppe, Gesundheits-Check) – bleibt nur auf diesem Gerät (ui.wizard.profile).
// 0.45.1: Gesundheits-Check Frage für Frage (Antworten nur im offenen Blatt), Ergebnis löschbar, gilt 12 Monate.

import {
  GOALS, DAYS, MINUTES, HOME_MINUTES, LOCATIONS, EQUIPMENT, MUSCLES, LEVELS, AGE_GROUPS, HEALTH_QUESTIONS, SUPERVISION_QUESTION, healthResult,
  generatePlans, explainPlan, availableEquipment, effectiveEquipment, MAT_ITEM, safetyNotes, RESERVE_HINT, PAUSE_HINT,
} from '../../domain/plan-generator.js';
import { findExercise, exerciseSettings, isPerSide } from '../../domain/exercises.js';
import { PLANS_ROUTE, WIZARD_ROUTE, PROPOSAL_ROUTE, sanitizeWizard, wizardForPlan, healthCheckValid } from '../../domain/ui-state.js';
import { memo } from '../../domain/memo.js';
import { escapeHtml } from '../format.js';
import { listPictogram } from '../pictogram.js';

const check = (on) => (on ? '✓ ' : '');

function choice(action, attrs, on, label) {
  return `<button type="button" class="wizard-choice${on ? ' wizard-choice--on' : ''}" data-action="${action}" ${attrs} aria-pressed="${on}">${check(on)}${escapeHtml(label)}</button>`;
}

export { HEALTH_QUESTIONS };

// '2026-12-26' → '26.12.' bzw. mit Jahr '26.12.2026'
const shortDate = (day) => `${day.slice(8, 10)}.${day.slice(5, 7)}.`;
const longDate = (day) => `${shortDate(day)}${day.slice(0, 4)}`;

// Ergebniszeile unter dem Knopf „Gesundheits-Check“ (Text und ✓, nie nur Farbe; nicht antippbar, darum ohne
// gestrichelten Rand) und darunter „Check löschen“. Älter als 12 Monate: „bitte erneuern“ (zählt nicht mehr).
export function healthLine(check, now) {
  if (!check) return '';
  const remove = `<button type="button" class="button-outline wizard-check-delete" data-action="ui.wizardHealthDelete">Check löschen</button>`;
  if (!healthCheckValid(check, now)) {
    return `<p class="wizard-health" role="status">Gesundheits-Check bitte erneuern (zuletzt am ${longDate(check.date)}).</p>${remove}`;
  }
  if (check.clear) {
    const text = check.doctor ? `Ärztlich freigegeben ✓ (${shortDate(check.date)})` : `Keine Frage mit Ja ✓ – beginnen Sie langsam. (${shortDate(check.date)})`;
    return `<p class="wizard-health" role="status">Gesundheits-Check: ${text}</p>${remove}`;
  }
  return (
    `<p class="wizard-health wizard-health--see" role="status">Gesundheits-Check (${shortDate(check.date)}): Bitte klären Sie das vor dem Start ärztlich ab. ` +
    `Bis dahin plant die App vorsichtig.</p>${remove}`
  );
}

// Hinweis unter der Erfahrungsfrage, nur wenn er stimmt: ohne Wahl plant die App wie für „3 Monate bis 1 Jahr“ –
// außer ab 75 und unter 18 (dann wie für Einsteiger) und nach einem Check mit „Ja“ (steht schon in der Ergebniszeile).
function levelHint(p, now) {
  if (p.level) return '';
  if (p.age === '75+') return '<p class="wizard-note wizard-note--after">Ohne Angabe plant die App ab 75 wie für Einsteiger.</p>';
  if (p.age === 'u18') return '<p class="wizard-note wizard-note--after">Unter 18 plant die App wie für Einsteiger.</p>';
  if (p.check && p.check.clear === false && healthCheckValid(p.check, now)) return '';
  return '<p class="wizard-note wizard-note--after">Ohne Angabe plant die App wie für „3 Monate bis 1 Jahr“.</p>';
}

// „Über Sie“: Erfahrung, Altersgruppe, Gesundheits-Check (alles freiwillig).
function aboutSection(w, now) {
  const p = w.profile || {};
  const levels = LEVELS.map((l) => choice('ui.wizardProfile', `data-field="level" data-value="${l.key}"`, p.level === l.key, l.label)).join('');
  const ages = AGE_GROUPS.map((a) => choice('ui.wizardProfile', `data-field="age" data-value="${a.key}"`, p.age === a.key, a.label)).join('');
  return (
    `<h2 class="section-title">Über Sie <span class="wizard-hint">(freiwillig)</span></h2>` +
    `<p class="wizard-note">Damit passt der Plan besser zu Ihnen. Bleibt nur auf diesem Gerät.</p>` +
    `<h3 class="wizard-question">Wie lange trainieren Sie schon regelmäßig mit Gewichten, Bändern oder dem eigenen Körpergewicht?</h3><div class="wizard-list">${levels}</div>` +
    levelHint(p, now) +
    `<h3 class="wizard-question">Ihr Alter</h3><div class="wizard-row wizard-row--3">${ages}</div>` +
    `<button type="button" class="button-outline wizard-check" data-action="ui.openSheet" data-sheet="health-check">Gesundheits-Check (1 Minute)</button>` +
    healthLine(p.check, now)
  );
}

// Blatt „Gesundheits-Check“: jede Frage mit eigenen Knöpfen Ja | Nein (✓ und gelber Rand, aria-pressed), ohne
// Vorauswahl. Nach einem Ja (nicht bei „nur unter Aufsicht“) kann „Mit Ärztin/Arzt besprochen und freigegeben“
// angetippt werden. „Ergebnis übernehmen“ geht erst, wenn alle Fragen beantwortet sind.
export function renderHealthSheet(overlay = {}) {
  const n = HEALTH_QUESTIONS.length;
  const answers = Array.isArray(overlay.answers) && overlay.answers.length === n ? overlay.answers : Array(n).fill(null);
  const open = answers.filter((a) => typeof a !== 'boolean').length;
  const yes = answers.includes(true);
  const supervised = answers[SUPERVISION_QUESTION] === true;
  const answer = (i, value, label) =>
    `<button type="button" class="wizard-choice${answers[i] === value ? ' wizard-choice--on' : ''}" data-action="ui.healthAnswer" data-index="${i}" data-value="${value ? 'ja' : 'nein'}" aria-pressed="${answers[i] === value}" aria-label="Frage ${i + 1}: ${label}">${check(answers[i] === value)}${label}</button>`;
  const questions = HEALTH_QUESTIONS.map(
    (q, i) => `<li class="health-q"><p class="health-q__text">${escapeHtml(q)}</p><div class="wizard-row wizard-row--2">${answer(i, true, 'Ja')}${answer(i, false, 'Nein')}</div></li>`
  ).join('');
  const cleared = overlay.cleared === true;
  const doctor = yes && !supervised
    ? `<button type="button" class="wizard-choice health-cleared${cleared ? ' wizard-choice--on' : ''}" data-action="ui.healthCleared" aria-pressed="${cleared}">${check(cleared)}Mit Ärztin/Arzt besprochen und freigegeben</button>`
    : '';
  const result = healthResult(answers, cleared);
  const status =
    open > 0
      ? `<p class="sheet__hint">${open === 1 ? 'Noch 1 Frage offen.' : `Noch ${open} Fragen offen.`}</p>`
      : result === 'clear'
      ? '<p class="sheet__hint">Keine Frage mit Ja – beginnen Sie langsam.</p>'
      : result === 'doctor'
      ? '<p class="sheet__hint">Ärztlich freigegeben – die App plant wie gewählt.</p>'
      : `<p class="sheet__hint">Bitte klären Sie das vor dem Start ärztlich ab. Bis dahin plant die App vorsichtig.${supervised ? ' Wer nur unter Aufsicht trainieren soll, trainiert bitte nur mit Aufsicht.' : ''}</p>`;
  return (
    `<div class="scrim" data-action="ui.closeOverlay"></div>` +
    `<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">` +
    `<h2 class="sheet__title" id="sheet-title">Gesundheits-Check</h2>` +
    `<p class="sheet__text">Bitte beantworten Sie jede Frage mit Ja oder Nein.</p>` +
    `<ol class="health-list">${questions}</ol>${doctor}${status}` +
    `<div class="sheet__buttons"><button type="button" class="button-continue" data-action="ui.wizardHealthCheck"${open > 0 ? ' disabled' : ''}>Ergebnis übernehmen</button>` +
    `<button type="button" class="button-cancel" data-action="ui.closeOverlay">Abbrechen</button></div>` +
    `<p class="sheet__hint">Die App merkt sich nur das Ergebnis und das Datum, nicht Ihre Antworten. Bleibt nur auf diesem Gerät.</p></div>`
  );
}

export function render(view) {
  const w = sanitizeWizard(view.ui && view.ui.wizard);
  const goals = GOALS.map((g) => choice('ui.wizardToggleGoal', `data-goal="${g.key}"`, w.goals.includes(g.key), g.label)).join('');
  const days = DAYS.map((d) => choice('ui.wizardSet', `data-field="days" data-value="${d}"`, w.days === d, `${d}×`)).join('');
  const minutes = MINUTES.map((m) => choice('ui.wizardSet', `data-field="minutes" data-value="${m}"`, w.minutes === m, `${m} Min.`)).join('');
  const places = LOCATIONS.map((l) => choice('ui.wizardSet', `data-field="location" data-value="${l.key}"`, w.location === l.key, l.label)).join('');
  // Was ein anderes Gerät mit abdeckt (verstellbare Bank = auch flache Bank), steht als enthalten da.
  const have = effectiveEquipment(w.equipment);
  const gear = availableEquipment(view.catalog)
    .map((e) =>
      !w.equipment.includes(e.key) && have.has(e.key)
        ? `<button type="button" class="wizard-choice wizard-choice--on" disabled aria-pressed="true">${check(true)}${escapeHtml(e.label)} <span class="wizard-hint">(in der verstellbaren Bank enthalten)</span></button>`
        : choice('ui.wizardToggleEquipment', `data-item="${e.key}"`, w.equipment.includes(e.key), e.label)
    )
    .join('');
  // Matte (0.49.0) zuerst: standardmäßig gewählt; abgewählt fallen die Übungen am Boden weg.
  const mat = choice('ui.wizardToggleMat', 'data-item="matte"', !w.noMat, MAT_ITEM.label);
  // Gemischte Woche (0.48.0): „Davon zu Hause“ mit 1× bis (Tage−1)×, die übrigen Tage sind Studio-Tage.
  // Bei 2 Tagen gibt es nur 1 + 1: keine Knöpfe, nur die Zeile.
  const homeDayButtons =
    w.days >= 3
      ? `<div class="wizard-row wizard-row--${w.days - 1}" role="group" aria-label="Davon zu Hause">` +
        Array.from({ length: w.days - 1 }, (_, i) => i + 1)
          .map((n) => choice('ui.wizardSet', `data-field="homeDays" data-value="${n}"`, w.homeDays === n, `${n}×`))
          .join('') +
        '</div>'
      : '';
  const homeDays =
    w.location === 'mixed'
      ? `<h2 class="section-title">Davon zu Hause:</h2>${homeDayButtons}` +
        `<p class="wizard-note wizard-note--after">${w.days - w.homeDays}× im Studio, ${w.homeDays}× zu Hause.</p>` +
        // Eigene Dauer zu Hause (0.50.0), z. B. kürzer morgens vor der Arbeit.
        `<h2 class="section-title">Wie lange zu Hause?</h2><div class="wizard-row wizard-row--4" role="group" aria-label="Wie lange zu Hause">` +
        HOME_MINUTES.map((m) => choice('ui.wizardSet', `data-field="homeMinutes" data-value="${m}"`, w.homeMinutes === m, `${m} Min.`)).join('') +
        '</div>'
      : '';
  const homeSetup =
    w.location === 'home' || w.location === 'mixed'
      ? `<h2 class="section-title">Ihre Ausstattung zu Hause</h2>` +
        `<p class="wizard-note">Tippen Sie an, was Sie haben. Übungen mit dem eigenen Körpergewicht im Stand gehen immer, für Übungen am Boden braucht es eine Matte. Die App merkt sich Ihre Auswahl auf diesem Gerät.</p>` +
        `<div class="wizard-list">${mat}${gear}</div>`
      : '';
  const shortTime = w.days === 2 && w.minutes === 45 ? '<p class="sheet__hint">Bei 2 × 45 Minuten reicht die Zeit nicht für alle Muskeln. Empfohlen: 60 Minuten oder 3 Tage.</p>' : '';
  return (
    `<button type="button" class="back-link" data-action="ui.navigate" data-route="${PLANS_ROUTE}">‹ Pläne</button>` +
    `<section class="screen" aria-labelledby="screen-title"><h1 class="title" id="screen-title">Plan-Assistent</h1>` +
    `<p class="meta">Sagen Sie, was Sie erreichen möchten. Die App stellt einen vollständigen Plan für den ganzen Körper zusammen.</p>` +
    aboutSection(w, view.now) +
    `<h2 class="section-title">Was möchten Sie erreichen? <span class="wizard-hint">(höchstens 2 – ein drittes ersetzt das erste)</span></h2><div class="wizard-list">${goals}</div>` +
    `<h2 class="section-title">Wie oft pro Woche?</h2><div class="wizard-row wizard-row--4">${days}</div>` +
    `<h2 class="section-title">${w.location === 'mixed' ? 'Wie lange im Studio?' : 'Wie lange pro Training?'}</h2><div class="wizard-row wizard-row--3">${minutes}</div>${shortTime}` +
    `<h2 class="section-title">Wo trainieren Sie?</h2><div class="wizard-row wizard-row--3">${places}</div>${homeDays}${homeSetup}` +
    `<button type="button" class="button-continue wizard-go" data-action="ui.navigate" data-route="${PROPOSAL_ROUTE}">Plan erstellen</button></section>`
  );
}

// Vorschlag zum aktuellen Assistenten-Stand (je Datenstand und Eingabe nur einmal berechnet).
// Ein Gesundheits-Check älter als 12 Monate zählt nicht (wizardForPlan).
export function proposalFor(view) {
  const w = wizardForPlan(view.ui && view.ui.wizard, view.now);
  return memo(view.data, `proposal|${JSON.stringify(w)}`, () => generatePlans(w, view.catalog));
}

// „3 × 10“, „3 × 30 Sek.“; einseitige Übungen mit „je Seite“ in eigener Zeile darunter (Text: „3 × 10 je Seite“),
// darunter die Ziel-Reserve („Reserve 2“, nur Anzeige; Erklärung über den Plänen).
function amountText(it, perSide = false, rir = null) {
  const amount = it.mode === 'secs' ? `${it.sets} × ${it.target} Sek.` : `${it.sets} × ${it.target}`;
  const side = perSide ? ` <span class="proposal-row__side">je Seite</span>` : '';
  const reserve = Number.isInteger(rir) && it.mode !== 'secs' ? ` <span class="proposal-row__side proposal-row__rir">Reserve ${rir}</span>` : '';
  return amount + side + reserve;
}

function planBlock(view, plan, kept) {
  const rows = plan.items
    .map((it) => {
      const entry = findExercise(view.catalog, it.id);
      // Bei eigenem Ziel zeigt die Zeile das Ziel, das nach dem Übernehmen gilt
      const own = kept.includes(it.id) ? exerciseSettings(view.data, view.catalog, it.id) : null;
      const amount = amountText(own ?? it, isPerSide(it.id), it.rir);
      return (
        `<li class="proposal-row">${listPictogram(entry)}<span class="proposal-row__name">${escapeHtml(entry ? entry.nm : it.id)}${own ? '<span class="proposal-row__own">Ihr Ziel bleibt</span>' : ''}</span>` +
        `<span class="proposal-row__amount">${amount}</span></li>`
      );
    })
    .join('');
  return (
    `<div class="proposal-plan"><div class="proposal-plan__head"><h2 class="proposal-plan__name">${escapeHtml(plan.name)}</h2>` +
    `<span class="proposal-plan__time">ca. ${plan.minutes} Min.</span></div><ul class="proposal-plan__rows">${rows}</ul></div>`
  );
}

// Eigene Ziele, die beim Übernehmen bleiben (Ziele gelten je Übung in allen Plänen).
function keptGoals(view, result) {
  return Object.keys(result.goals).filter((id) => {
    const own = view.data.exercises[id];
    return own && (own.sets !== undefined || own.target !== undefined || own.mode !== undefined);
  });
}

// Kopfzeile: „Studio“, „Zu Hause: Kurzhanteln, flache Hantelbank“ oder „Zu Hause ohne Geräte“;
// gemischt „2× Studio · 1× zu Hause: Kurzhanteln“ bzw. „2× Studio · 1× zu Hause ohne Geräte“.
// „60 Min.“ bzw. gemischt mit eigener Heim-Dauer „60 Min. im Studio, 30 Min. zu Hause“ (0.50.0).
function durationText(result) {
  if (result.location === 'mixed' && Number.isInteger(result.homeMinutes) && result.homeMinutes !== result.minutes) {
    return `${result.minutes} Min. im Studio, ${result.homeMinutes} Min. zu Hause`;
  }
  return `${result.minutes} Min.`;
}

export function setupText(result) {
  if (result.location !== 'home' && result.location !== 'mixed') return 'Studio';
  const names = result.equipment.map((k) => EQUIPMENT.find((e) => e.key === k)?.name).filter(Boolean);
  const prefix = result.location === 'mixed' ? `${result.days - result.homeDays}× Studio · ${result.homeDays}× zu Hause` : 'Zu Hause';
  // Ohne Matte (0.49.0) wird das dazugesagt; die gewählte Matte ist der Normalfall.
  if (!names.length) return `${prefix} ohne Geräte${result.noMat ? ' und ohne Matte' : ''}`;
  return `${prefix}: ${names.join(', ')}${result.noMat ? ', ohne Matte' : ''}`;
}

export function renderProposal(view) {
  const back = `<button type="button" class="back-link" data-action="ui.navigate" data-route="${WIZARD_ROUTE}">‹ Ändern</button>`;
  const result = proposalFor(view);
  const goalNames = result.chosen.map((k) => GOALS.find((g) => g.key === k)?.label).filter(Boolean);
  const weekly = Object.keys(result.targets)
    .filter((m) => m !== 'waden' || result.weekly.waden > 0)
    .map((m) => {
      const name = m === 'core' ? 'Bauch und Rumpf' : MUSCLES[m];
      const prio = result.p1.includes(m);
      return `<li class="volume-row${prio ? ' volume-row--prio' : ''}"><span>${escapeHtml(name)}${prio ? ' (Ziel)' : ''}</span><b>${Math.round(result.weekly[m])}</b></li>`;
    })
    .join('');
  const kept = keptGoals(view, result);
  const keptNote = kept.length
    ? `<p class="sheet__hint">Bei ${kept.length === 1 ? 'einer Übung' : `${kept.length} Übungen`} ist schon ein Ziel eingestellt (von Ihnen oder einem früheren Vorschlag). Es bleibt erhalten. Ziele gelten in allen Plänen.</p>`
    : '';
  const names = new Set(view.data.plans.map((p) => p.name));
  const dupNote = result.plans.some((p) => names.has(p.name))
    ? '<p class="sheet__hint">Pläne mit diesen Namen gibt es schon. Die neuen bekommen eine Nummer, z. B. „(2)“; alte Pläne können Sie unter „Pläne“ löschen.</p>'
    : '';
  // Gesundheits-Check mit „Ja“: eigener Hinweis ganz oben, vor „Warum dieser Plan“ (result.caution).
  const note = (n) => `<p class="proposal-note">${escapeHtml(n)}</p>`;
  const notes = result.notes.map(note).join('');
  const caution = result.caution ? `<p class="proposal-note proposal-note--top" role="note">${escapeHtml(result.caution)}</p>` : '';
  return (
    `${back}<section class="screen" aria-labelledby="screen-title"><h1 class="title" id="screen-title">Ihr Vorschlag</h1>` +
    `<p class="meta">${escapeHtml(goalNames.length ? goalNames.join(' · ') : 'Allgemein fit')} · ${result.days}× pro Woche · ${durationText(result)}</p>` +
    `<p class="meta proposal-setup">${escapeHtml(setupText(result))}</p>` +
    caution +
    `<div class="explain"><h2 class="explain__title">Warum dieser Plan</h2>${explainPlan(result).map((l) => `<p class="explain__line">${escapeHtml(l)}</p>`).join('')}</div>` +
    notes +
    `<div class="proposal-legend"><p class="proposal-legend__line">${escapeHtml(RESERVE_HINT)}</p><p class="proposal-legend__line">${escapeHtml(PAUSE_HINT)}</p></div>` +
    result.plans.map((p) => planBlock(view, p, kept)).join('') +
    `<h2 class="section-title">Sätze pro Woche</h2><ul class="volume-list">${weekly}</ul>` +
    `<p class="sheet__hint">Gelb = Ihr Ziel. Gezählt: Hauptmuskel ein Satz, mitarbeitender Muskel ein halber.</p>` +
    (result.plans.length && result.plans.every((p) => p.items.length)
      ? `<button type="button" class="button-continue wizard-go" data-action="adoptPlans">Pläne übernehmen</button>${keptNote}${dupNote}`
      : `<p class="proposal-note">Für diese Auswahl findet die App keinen vollständigen Plan. Bitte Ort, Ausstattung oder Tage ändern.</p>`) +
    `<div class="explain"><h2 class="explain__title">Bitte beachten</h2><ul class="explain__list">${safetyNotes(result).map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ul></div>` +
    `</section>`
  );
}

// Für app.js: Pläne und Ziele zum Übernehmen.
export function adoptionArgs(view, newId) {
  const result = proposalFor(view);
  return {
    plans: result.plans.map((p) => ({ id: newId(), name: p.name, exerciseIds: p.items.map((it) => it.id) })),
    goals: result.goals,
  };
}
