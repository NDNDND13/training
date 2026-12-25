// Bildschirm „Pläne“: Studio-Pläne, Heim-Einheiten, Knopf „Neuer Plan“. Leere Abschnitte entfallen.

import { iconDumbbell, iconHouseOutline, iconPlus, iconList, iconArchive, iconSpark } from '../icons.js';
import { exerciseCount, shortDate } from '../format.js';
import { planRoute, homeEditRoute, EXERCISES_ROUTE, BACKUP_ROUTE, WIZARD_ROUTE } from '../../domain/ui-state.js';
import { planCard } from './plan-card.js';

function section(title, cards) {
  if (!cards.length) return '';
  return `<h2 class="section-title">${title}</h2><div class="card-list">${cards.join('')}</div>`;
}

// Karte „Datensicherung“ mit dem Datum der letzten Sicherung.
function extraCards(view) {
  const last = view.data.settings && view.data.settings.lastBackupAt;
  const sub = typeof last === 'number' ? `Zuletzt gesichert: ${shortDate(last)}` : 'Noch nie gesichert';
  return [planCard({ icon: iconArchive(30), name: 'Datensicherung', sub, right: '›', action: { action: 'ui.navigate', route: BACKUP_ROUTE } })];
}

export function render(view) {
  const plans = (view.data && view.data.plans) || [];
  const studio = plans
    .filter((p) => p.kind === 'studio')
    .map((p) =>
      planCard({
        icon: iconDumbbell(),
        name: p.name,
        sub: exerciseCount(p.exerciseIds.length),
        right: '›',
        action: { action: 'ui.navigate', route: planRoute(p.id) },
      })
    );
  const home = plans
    .filter((p) => p.kind === 'home')
    .map((p) => planCard({ icon: iconHouseOutline(), name: p.name, sub: 'Heim-Einheit', right: '›', action: { action: 'ui.navigate', route: homeEditRoute(p.id) } }));
  const empty = plans.length ? '' : '<p class="placeholder">Noch keine Pläne.</p>';
  const newPlan = `<button type="button" class="new-plan" data-action="ui.openSheet" data-sheet="new-plan"><span class="plan-card__icon">${iconPlus(30)}</span><span class="plan-card__name">Neuer Plan</span></button>`;
  const more = [
    planCard({ icon: iconList(30), name: 'Übungen', sub: 'Ziel, Gewichtsleiter, Notizen', right: '›', action: { action: 'ui.navigate', route: EXERCISES_ROUTE } }),
    ...extraCards(view),
  ];
  const assistant = `<button type="button" class="plan-card plan-card--button assistant-card" data-action="ui.navigate" data-route="${WIZARD_ROUTE}"><span class="plan-card__icon">${iconSpark(30)}</span><span class="plan-card__text"><span class="plan-card__name">Plan erstellen lassen</span><span class="plan-card__sub">Ziel wählen – die App stellt den ganzen Plan zusammen</span></span><span class="plan-card__right" aria-hidden="true">›</span></button>`;
  return (
    `<section class="screen" aria-labelledby="screen-title"><h1 class="title" id="screen-title">Pläne</h1>` +
    `<div class="card-list">${assistant}</div>` +
    `${section('Studio-Pläne', studio)}${section('Zu Hause', home)}${empty}<div class="card-list card-list--spaced">${newPlan}</div>` +
    `${section('Alle Übungen und Daten', more)}</section>`
  );
}
