// Route → Bildschirm + Tab-Leiste + Überlagerung (AD-10). Tab-Leiste nur auf den drei Hauptseiten.

import { MAIN_ROUTES, normalizeRoute, parseRoute } from '../domain/ui-state.js';
import { renderTabBar } from './tabbar.js';
import { renderOverlay } from './sheets.js';
import * as start from './screens/start.js';
import * as history from './screens/history.js';
import * as plans from './screens/plans.js';
import * as planEdit from './screens/plan-edit.js';
import * as picker from './screens/picker.js';
import * as checklist from './screens/checklist.js';
import * as entry from './screens/entry.js';
import * as balanceScreen from './screens/balance.js';
import * as dayScreen from './screens/day.js';
import * as progressScreen from './screens/progress.js';
import * as strengthScreen from './screens/strength.js';
import * as homeEdit from './screens/home-edit.js';
import * as exercisesScreen from './screens/exercises.js';
import * as backupScreen from './screens/backup.js';
import * as planWizard from './screens/plan-wizard.js';
import * as coachScreen from './screens/coach.js';
import * as todayPicker from './screens/today-picker.js';
import * as exerciseSettingsScreen from './screens/exercise-settings.js';
import * as reserveScreen from './screens/hinhoeren.js';
import { runningTraining } from '../domain/training.js';

function screenFor(view, route) {
  const parsed = parseRoute(route);
  if (parsed.screen === 'verlauf') {
    const studio = (view.data.trainings || []).some((t) => t && t.endedAt !== null);
    return history.render(view, { trend: studio ? strengthScreen.trendBlock(view) : '' });
  }
  if (parsed.screen === 'kraft') return strengthScreen.render(view);
  if (parsed.screen === 'uebungen') return exercisesScreen.render(view);
  if (parsed.screen === 'sicherung') return backupScreen.render(view);
  if (parsed.screen === 'assistent') return planWizard.render(view);
  if (parsed.screen === 'coach') return coachScreen.render(view);
  if (parsed.screen === 'coach-lauf') return coachScreen.renderRun(view);
  if (parsed.screen === 'vorschlag') return planWizard.renderProposal(view);
  if (parsed.screen === 'hinhoeren') return reserveScreen.render(view);
  if (parsed.screen === 'uebung') return exerciseSettingsScreen.render(view, { exerciseId: parsed.exerciseId, back: parsed.back });
  if (parsed.screen === 'heim') {
    const plan = view.data.plans.find((p) => p.id === parsed.planId);
    if (plan) return homeEdit.render(view, { plan });
  }
  if (parsed.screen === 'plaene') return plans.render(view);
  if (parsed.screen === 'training' || parsed.screen === 'entry' || parsed.screen === 'today-picker') {
    // normalizeRoute hat schon geprüft, dass ein Training läuft.
    const training = runningTraining(view.data);
    if (training && parsed.screen === 'training') return checklist.render(view, { training });
    if (training && parsed.screen === 'today-picker') return todayPicker.render(view, { training });
    if (training) return entry.render(view, { exerciseId: parsed.exerciseId });
    return start.render(view);
  }
  if (parsed.screen === 'fortschritt') return progressScreen.render(view, { exerciseId: parsed.exerciseId, back: parsed.back });
  if (parsed.screen === 'tag') return dayScreen.render(view, { trainingId: parsed.trainingId, edit: parsed.edit });
  if (parsed.screen === 'bilanz') return balanceScreen.render(view, { trainingId: parsed.trainingId });
  if (parsed.screen === 'plan-edit' || parsed.screen === 'picker') {
    const plan = view.data.plans.find((p) => p.id === parsed.planId);
    return (parsed.screen === 'picker' ? picker : planEdit).render(view, { plan });
  }
  return start.render(view);
}

export function renderApp(input) {
  const view = { ...input, catalog: input.catalog || [] };
  // Mit den Daten normalisiert: ein fehlender Plan führt zur Pläne-Seite.
  const route = normalizeRoute(view.ui && view.ui.route, view.data);
  const tabbed = MAIN_ROUTES.includes(route);
  const entryPage = parseRoute(route).screen === 'entry' && runningTraining(view.data);
  const notice = view.saveFailed
    ? '<p class="save-notice" role="status">Speichern hat nicht geklappt. Ihre letzte Eingabe ist evtl. nicht gesichert.</p>'
    : '';
  return (
    `<div class="page${tabbed ? ' page--tabbed' : ''}${entryPage ? ' page--entry' : ''}">${notice}${screenFor(view, route)}</div>` +
    `${tabbed ? renderTabBar(route) : ''}${renderOverlay(view)}`
  );
}

// Ruhiger Hinweis, wenn die gespeicherten Daten nicht geladen werden (es wird nichts überschrieben).
export function renderBlocked(status) {
  const text =
    status === 'newer-version'
      ? 'Diese Daten stammen aus einer neueren Version der App.'
      : status === 'catalog'
        ? 'Die Übungsliste konnte nicht geladen werden. Bitte öffnen Sie die App noch einmal.'
        : 'Die gespeicherten Daten können gerade nicht gelesen werden.';
  return `<div class="page"><section class="screen"><p class="notice">${text}</p></section></div>`;
}
