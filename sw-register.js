// Service Worker unabhängig von app.js anmelden: Auch wenn ein Modul der App nicht lädt
// (z. B. alte Datei nach einem Update), kann der Service Worker sich aktualisieren und die App reparieren.
try {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
} catch {
  // Ohne Service Worker läuft die App weiter, nur nicht offline.
}
