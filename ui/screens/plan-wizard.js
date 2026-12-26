// Plan-Assistent (#/assistent) und Vorschlag (#/assistent/vorschlag): Ziele, Tage, Dauer und Ort wählen
// (zu Hause zusätzlich die Ausstattung, einmal eingeben – sie bleibt gemerkt), dann zeigt die App die
// vollständigen Pläne mit Begründung; „Pläne übernehmen“ legt sie als Studio-Pläne an.

import { GOALS, DAYS, MINUTES, LOCATIONS, EQUIPMENT, MUSCLES, generatePlans, explainPlan, availableEquipment, effectiveEquipment, SAFETY_NOTES } from '../../domain/plan-generator.js';
import { findExercise, exerciseSettings, isPerSide } from '../../domain/exercises.js';
import { PLANS_ROUTE, WIZARD_ROUTE, PROPOSAL_ROUTE, sanitizeWizard } from '../../domain/ui-state.js';
import { memo } from '../../domain/memo.js';
import { escapeHtml } from '../format.js';
import { listPictogram } from '../pictogram.js';

const check = (on) => (on ? '✓ ' : '');

function choice(action, attrs, on, label) {
  return `<button type="button" class="wizard-choice${on ? ' wizard-choice--on' : ''}" data-action="${action}" ${attrs} aria-pressed="${on}">${check(on)}${escapeHtml(label)}</button>`;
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
  const homeSetup =
    w.location === 'home'
      ? `<h2 class="section-title">Ihre Ausstattung zu Hause</h2>` +
        `<p class="wizard-note">Tippen Sie an, was Sie haben. Übungen mit dem eigenen Körpergewicht und eine Matte gehen immer. Die App merkt sich Ihre Auswahl auf diesem Gerät.</p>` +
        `<div class="wizard-list">${gear}</div>`
      : '';
  const shortTime = w.days === 2 && w.minutes === 45 ? '<p class="sheet__hint">Bei 2 × 45 Minuten reicht die Zeit nicht für alle Muskeln. Empfohlen: 60 Minuten oder 3 Tage.</p>' : '';
  return (
    `<button type="button" class="back-link" data-action="ui.navigate" data-route="${PLANS_ROUTE}">‹ Pläne</button>` +
    `<section class="screen" aria-labelledby="screen-title"><h1 class="title" id="screen-title">Plan-Assistent</h1>` +
    `<p class="meta">Sagen Sie, was Sie erreichen möchten. Die App stellt einen vollständigen Plan für den ganzen Körper zusammen.</p>` +
    `<h2 class="section-title">Was möchten Sie erreichen? <span class="wizard-hint">(höchstens 2 – ein drittes ersetzt das erste)</span></h2><div class="wizard-list">${goals}</div>` +
    `<h2 class="section-title">Wie oft pro Woche?</h2><div class="wizard-row wizard-row--4">${days}</div>` +
    `<h2 class="section-title">Wie lange pro Training?</h2><div class="wizard-row wizard-row--3">${minutes}</div>${shortTime}` +
    `<h2 class="section-title">Wo trainieren Sie?</h2><div class="wizard-row wizard-row--2">${places}</div>${homeSetup}` +
    `<button type="button" class="button-continue wizard-go" data-action="ui.navigate" data-route="${PROPOSAL_ROUTE}">Plan erstellen</button></section>`
  );
}

// Vorschlag zum aktuellen Assistenten-Stand (je Datenstand und Eingabe nur einmal berechnet).
export function proposalFor(view) {
  const w = sanitizeWizard(view.ui && view.ui.wizard);
  return memo(view.data, `proposal|${JSON.stringify(w)}`, () => generatePlans(w, view.catalog));
}

// „3 × 10“, „3 × 30 Sek.“; einseitige Übungen mit „je Seite“ in eigener Zeile darunter (Text: „3 × 10 je Seite“).
function amountText(it, perSide = false) {
  const amount = it.mode === 'secs' ? `${it.sets} × ${it.target} Sek.` : `${it.sets} × ${it.target}`;
  return perSide ? `${amount} <span class="proposal-row__side">je Seite</span>` : amount;
}

function planBlock(view, plan, kept) {
  const rows = plan.items
    .map((it) => {
      const entry = findExercise(view.catalog, it.id);
      // Bei eigenem Ziel zeigt die Zeile das Ziel, das nach dem Übernehmen gilt
      const own = kept.includes(it.id) ? exerciseSettings(view.data, view.catalog, it.id) : null;
      const amount = amountText(own ?? it, isPerSide(it.id));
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

// Kopfzeile: „Studio“, „Zu Hause: Kurzhanteln, flache Hantelbank“ oder „Zu Hause ohne Geräte“.
export function setupText(result) {
  if (result.location !== 'home') return 'Studio';
  const names = result.equipment.map((k) => EQUIPMENT.find((e) => e.key === k)?.name).filter(Boolean);
  return names.length ? `Zu Hause: ${names.join(', ')}` : 'Zu Hause ohne Geräte';
}

export function renderProposal(view) {
  const w = sanitizeWizard(view.ui && view.ui.wizard);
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
  const notes = result.notes.map((n) => `<p class="proposal-note">${escapeHtml(n)}</p>`).join('');
  return (
    `${back}<section class="screen" aria-labelledby="screen-title"><h1 class="title" id="screen-title">Ihr Vorschlag</h1>` +
    `<p class="meta">${escapeHtml(goalNames.length ? goalNames.join(' · ') : 'Allgemein fit')} · ${result.days}× pro Woche · ${result.minutes} Min.</p>` +
    `<p class="meta proposal-setup">${escapeHtml(setupText(result))}</p>` +
    `<div class="explain"><h2 class="explain__title">Warum dieser Plan</h2>${explainPlan(result).map((l) => `<p class="explain__line">${escapeHtml(l)}</p>`).join('')}</div>` +
    notes +
    result.plans.map((p) => planBlock(view, p, kept)).join('') +
    `<h2 class="section-title">Sätze pro Woche</h2><ul class="volume-list">${weekly}</ul>` +
    `<p class="sheet__hint">Gelb = Ihr Ziel. Gezählt: Hauptmuskel ein Satz, mitarbeitender Muskel ein halber.</p>` +
    (result.plans.length && result.plans.every((p) => p.items.length)
      ? `<button type="button" class="button-continue wizard-go" data-action="adoptPlans">Pläne übernehmen</button>${keptNote}${dupNote}`
      : `<p class="proposal-note">Für diese Auswahl findet die App keinen vollständigen Plan. Bitte Ort, Ausstattung oder Tage ändern.</p>`) +
    `<div class="explain"><h2 class="explain__title">Bitte beachten</h2><ul class="explain__list">${SAFETY_NOTES.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ul></div>` +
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
