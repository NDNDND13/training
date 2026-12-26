// Startbild eines Piktogramms (AD-7): ausschließlich draw(eintrag, 0) aus rig.mjs.

import { draw, ease } from '../piktogramme/rig.mjs';

const cache = new Map();

// SVG-Text des Startbilds; je Übung nur einmal berechnet.
export function startImage(entry) {
  if (!entry) return '';
  if (!cache.has(entry.id)) cache.set(entry.id, draw(entry, 0));
  return cache.get(entry.id);
}

// Kleines Piktogramm für Listen (72 × 68 px), rein dekorativ – der Name steht daneben.
export function listPictogram(entry) {
  return `<span class="pk" aria-hidden="true">${startImage(entry)}</span>`;
}

// --- Animation in der Bühne der Erfassung (AD-7, README von assets/piktogramme/) ---------
// 3400-ms-Schleife: halten 0–510 ms, ease zu 1 bis 1700, halten bis 2210, ease zurück bis 3400.
// Aktualisiert wird nur das SVG-Element der Bühne (~alle 60 ms), nie der ganze Bildschirm.

export const LOOP_MS = 3400;
const TICK_MS = 80;
// Akku: nach dem Öffnen einer Übung (oder einem Tipp auf die Bühne) läuft die Bewegung 3 Durchgänge
// (ca. 10 s) und bleibt dann auf dem Startbild stehen. Unter Timer oder Überlagerung läuft sie nie.
export const MAX_LOOPS = 3;

// Bildposition t (0 = Start, 1 = Ende) zum Zeitpunkt `ms` innerhalb der Schleife.
export function loopT(ms) {
  const p = ((ms % LOOP_MS) + LOOP_MS) % LOOP_MS;
  if (p < 510) return 0;
  if (p < 1700) return ease((p - 510) / 1190);
  if (p < 2210) return 1;
  return 1 - ease((p - 2210) / 1190);
}

// Großes Piktogramm der Bühne: Startbild als Ausgangszustand, die Schale animiert danach.
// `fit`: Coach – Ausschnitt auf die Figur zugeschnitten (siehe fittedViewBox; ohne Browser unverändert).
// `still`: nur das Startbild, ohne Animation (Coach-Pause: Vorschau der nächsten Übung) – ohne
// data-stage-pik, damit syncStage hier nichts bewegt.
export function stagePictogram(entry, { fit = false, still = false } = {}) {
  const id = entry ? entry.id : '';
  const box = fit ? fittedViewBox(entry) : null;
  const svg = box ? startImage(entry).replace(VIEW, box) : startImage(entry);
  if (still) return `<div class="stage__pik stage__pik--still" aria-hidden="true">${svg}</div>`;
  return `<div class="stage__pik" data-stage-pik="${String(id).replace(/[^\w-]/g, '')}" aria-hidden="true">${svg}</div>`;
}

const anim = { el: null, entry: null, timer: null, startedAt: 0, frame: 0, lastT: -1, done: false, endless: false };

function reducedMotion() {
  try {
    return globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

// Coach: Bildausschnitt auf die Figur zuschneiden, damit sie das Feld füllt (Liegeübungen nutzen sonst nur
// das untere Drittel). Einmal je Übung aus fünf Bildern der Bewegung gemessen (getBBox), mit etwas Rand.
const VIEW = 'viewBox="0 0 200 190"';
const fitCache = new Map();
export function fittedViewBox(entry) {
  if (!entry || !globalThis.document || !globalThis.document.body) return null;
  if (fitCache.has(entry.id)) return fitCache.get(entry.id);
  let box = null;
  const probe = document.createElement('div');
  probe.className = 'pik-probe';
  try {
    document.body.appendChild(probe);
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      probe.innerHTML = draw(entry, t);
      const svg = probe.querySelector('svg');
      const b = svg && typeof svg.getBBox === 'function' ? svg.getBBox() : null;
      if (!b || !(b.width > 0 && b.height > 0)) continue;
      [x0, y0, x1, y1] = [Math.min(x0, b.x), Math.min(y0, b.y), Math.max(x1, b.x + b.width), Math.max(y1, b.y + b.height)];
    }
    if (Number.isFinite(x0)) {
      const pad = 6;
      const [x, y] = [Math.max(0, x0 - pad), Math.max(0, y0 - pad)];
      const [w, h] = [Math.min(200, x1 + pad) - x, Math.min(190, y1 + pad) - y];
      if (w > 20 && h > 20) box = `viewBox="${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}"`;
    }
  } catch {
    box = null;
  } finally {
    probe.remove();
  }
  fitCache.set(entry.id, box);
  return box;
}

function frame(entry, t) {
  const svg = draw(entry, t);
  const box = anim.endless ? fittedViewBox(entry) : null;
  return box ? svg.replace(VIEW, box) : svg;
}

function paint(t) {
  if (!anim.el || !anim.entry || t === anim.lastT) return;
  anim.el.innerHTML = frame(anim.entry, t);
  anim.lastT = t;
}

function tick() {
  if (globalThis.document && globalThis.document.hidden) {
    stopStage();
    return;
  }
  const elapsed = performance.now() - anim.startedAt;
  if (!anim.endless && elapsed >= MAX_LOOPS * LOOP_MS) {
    anim.done = true;
    stopStage();
    paint(0);
    return;
  }
  paint(loopT(elapsed));
}

export function stopStage() {
  if (anim.timer !== null) clearInterval(anim.timer);
  anim.timer = null;
}

// Nach jedem Neuzeichnen aufrufen: sucht die Bühne in `root`, hängt die Animation an das neue
// Element (ohne Neustart der Schleife bei derselben Übung) oder stoppt sie, wenn keine Bühne da ist.
// Bei „Bewegung reduzieren“ steht das Bild still (Start- oder Endbild, siehe toggleStageFrame).
export function syncStage(root, catalog, { covered = false } = {}) {
  const el = root ? root.querySelector('[data-stage-pik]') : null;
  const entry = el ? (Array.isArray(catalog) ? catalog.find((e) => e && e.id === el.dataset.stagePik) : null) : null;
  const hidden = globalThis.document && globalThis.document.hidden;
  if (!el || !entry || hidden) {
    stopStage();
    anim.el = null;
    if (!el || !entry) anim.entry = null;
    return;
  }
  if (!anim.entry || anim.entry.id !== entry.id) {
    anim.startedAt = performance.now();
    anim.frame = 0;
    anim.done = false;
  }
  anim.el = el;
  anim.entry = entry;
  anim.endless = el.dataset.stageEndless === '1'; // Coach: läuft während der Einheit durch
  anim.lastT = 0; // das neue Element zeigt das Startbild
  if (reducedMotion()) {
    stopStage();
    paint(anim.frame);
    return;
  }
  // Verdeckt (Timer, Blatt, Bestätigung): nicht zeichnen und nicht weiterlaufen lassen.
  if (covered && anim.endless) {
    stopStage(); // Coach: nur anhalten, nach dem Aufdecken läuft die Figur weiter
    return;
  }
  if (covered) anim.done = true;
  if (anim.done) {
    stopStage();
    return;
  }
  tick();
  if (!anim.done && anim.timer === null) anim.timer = setInterval(tick, TICK_MS);
}

// Bewegung reduziert: Tipp auf die Bühne wechselt zwischen Start- und Endbild.
export function toggleStageFrame() {
  if (!anim.el) return;
  if (!reducedMotion()) {
    // Tipp auf die Bühne zeigt die Bewegung noch einmal (3 Durchgänge).
    anim.startedAt = performance.now();
    anim.done = false;
    tick();
    if (anim.timer === null) anim.timer = setInterval(tick, TICK_MS);
    return;
  }
  anim.frame = anim.frame === 0 ? 1 : 0;
  paint(anim.frame);
}
