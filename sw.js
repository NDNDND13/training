// Service Worker (AD-9): klassisches Skript, cache-first, ein Cache je Version.
// VERSION muss gleich APP_VERSION in version.js sein; ASSETS listet alle ausgelieferten Dateien.

const VERSION = '0.49.0';
const CACHE = 'ta-' + VERSION;
const ASSETS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'version.js',
  'styles.css',
  'app.js',
  'domain/actions.js',
  'domain/backup.js',
  'domain/coach.js',
  'domain/core-plan.js',
  'domain/data.js',
  'domain/dates.js',
  'domain/entry.js',
  'domain/exercises.js',
  'domain/history.js',
  'domain/memo.js',
  'domain/migrate.js',
  'domain/plan-generator.js',
  'domain/progress.js',
  'domain/reserve.js',
  'domain/strength.js',
  'domain/timer.js',
  'domain/training.js',
  'domain/ui-state.js',
  'icons/icon-180.png',
  'icons/icon-512.png',
  'piktogramme/catalog.json',
  'piktogramme/rig.mjs',
  'shell/backup-file.js',
  'shell/catalog.js',
  'shell/clock.js',
  'shell/speech.js',
  'shell/store.js',
  'shell/wakelock.js',
  'sw-register.js',
  'ui/arrows.js',
  'ui/chart.js',
  'ui/dialog.js',
  'ui/format.js',
  'ui/groups.js',
  'ui/icons.js',
  'ui/keypad.js',
  'ui/pictogram.js',
  'ui/render.js',
  'ui/screens/backup.js',
  'ui/screens/balance.js',
  'ui/screens/checklist.js',
  'ui/screens/coach.js',
  'ui/screens/day.js',
  'ui/screens/entry.js',
  'ui/screens/exercise-settings.js',
  'ui/screens/exercises.js',
  'ui/screens/hinhoeren.js',
  'ui/screens/history.js',
  'ui/screens/home-edit.js',
  'ui/screens/picker.js',
  'ui/screens/plan-card.js',
  'ui/screens/plan-edit.js',
  'ui/screens/plan-wizard.js',
  'ui/screens/plans.js',
  'ui/screens/progress.js',
  'ui/screens/start.js',
  'ui/screens/strength.js',
  'ui/screens/today-picker.js',
  'ui/sheets.js',
  'ui/tabbar.js',
  'ui/timer.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('ta-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  if (new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE).then((cache) =>
      cache
        .match(request, { ignoreSearch: true })
        // Unbekannte Seite (z. B. eine neue Testseite): erst aus dem Netz holen; nur ohne Netz die App-Startseite zeigen.
        .then((hit) => hit || fetch(request).catch((err) => (request.mode === 'navigate' ? cache.match('./') : Promise.reject(err))))
    )
  );
});
