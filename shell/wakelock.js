// Bildschirm wach halten (AD-9, FR-20): nur bei „Bleibt an“. Nach 5 Minuten ohne Berührung frei,
// bei der nächsten Berührung oder beim Zurückkehren in die App wieder angefordert.
// Fehlt die Wake-Lock-API, passiert still nichts.

export const IDLE_MS = 5 * 60 * 1000;

export function createWakeLock({ doc = globalThis.document, nav = globalThis.navigator } = {}) {
  let wanted = false;
  let sentinel = null;
  let idleTimer = null;
  const supported = !!(nav && nav.wakeLock && typeof nav.wakeLock.request === 'function');

  let pending = false;

  // Höchstens eine Anforderung gleichzeitig; wurde inzwischen „Auto-Sperre“ gewählt
  // oder läuft die 5-Minuten-Frist ab, wird die neue Sperre sofort wieder freigegeben.
  async function acquire() {
    if (!supported || !wanted || sentinel || pending || (doc && doc.visibilityState !== 'visible')) return;
    pending = true;
    try {
      const s = await nav.wakeLock.request('screen');
      if (!wanted) {
        s.release().catch(() => {});
        return;
      }
      sentinel = s;
      s.addEventListener('release', () => {
        if (sentinel === s) sentinel = null;
      });
    } catch {
      sentinel = null; // z. B. Energiesparmodus: still ignorieren
    } finally {
      pending = false;
    }
  }

  function release() {
    const s = sentinel;
    sentinel = null;
    if (s) s.release().catch(() => {});
  }

  function armIdle() {
    clearTimeout(idleTimer);
    if (wanted) idleTimer = setTimeout(release, IDLE_MS);
  }

  function onTouch() {
    if (!wanted) return;
    acquire();
    armIdle();
  }

  if (doc) {
    doc.addEventListener('pointerdown', onTouch, { passive: true });
    doc.addEventListener('visibilitychange', () => {
      if (doc.visibilityState === 'visible') onTouch();
    });
  }

  return {
    // 'on' = Bleibt an, sonst Auto-Sperre.
    set(mode) {
      const next = mode === 'on';
      if (next === wanted) return;
      wanted = next;
      if (wanted) onTouch();
      else {
        clearTimeout(idleTimer);
        release();
      }
    },
    get supported() {
      return supported;
    },
  };
}
