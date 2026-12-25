// Tab-Leiste (DESIGN.md tab-bar): Linien-Symbol über Wort, aktiv gelb und unterstrichen.

import { iconHome, iconCurve, iconList, iconCoach } from './icons.js';

const TABS = [
  { route: '#/start', label: 'Start', icon: iconHome },
  { route: '#/verlauf', label: 'Verlauf', icon: iconCurve },
  { route: '#/plaene', label: 'Pläne', icon: iconList },
  { route: '#/coach', label: 'Coach', icon: iconCoach },
];

export function renderTabBar(activeRoute) {
  const tabs = TABS.map((tab) => {
    const active = tab.route === activeRoute;
    return `<button type="button" class="tab-bar__tab"${active ? ' aria-current="page"' : ''} data-action="ui.navigate" data-route="${tab.route}"><span class="tab-bar__icon">${tab.icon()}</span><span class="tab-bar__word">${tab.label}</span></button>`;
  }).join('');
  return `<nav class="tab-bar" aria-label="Bereiche"><div class="tab-bar__list">${tabs}</div></nav>`;
}
