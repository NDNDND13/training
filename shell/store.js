// Einziger Schreibweg (AD-2, AD-5): dispatch(name, args) → reine Aktion → speichern → neu zeichnen.
// Der Speicher ist austauschbar: IndexedDB im Browser, Arbeitsspeicher in den Tests.

import { createEmptyData } from '../domain/data.js';
import { migrate } from '../domain/migrate.js';
import { restoreUi, uiForStorage } from '../domain/ui-state.js';

const UI_PREFIX = 'ui.';

export function createStore({ adapter, actions = {}, uiActions = {}, now, newId, catalog = null }) {
  let data = null;
  let ui = null;
  let status = 'idle'; // 'idle' | 'ready' | 'newer-version' | 'unreadable'
  let saveFailed = false; // true nach einem fehlgeschlagenen Speichern, bis das nächste gelingt
  const listeners = new Set();

  // Akku: nur die Teile schreiben, die sich geändert haben (ein Tipp auf +/− schreibt nicht das ganze Datendokument).
  // Ist ein Teil nicht gespeichert worden, wird er bei jedem weiteren Speichern mitgeschrieben, bis es gelingt.
  const dirty = { data: false, ui: false };
  async function persist(parts = { data: true, ui: true }) {
    const write = { data: parts.data || dirty.data, ui: parts.ui || dirty.ui };
    try {
      // Die Antworten des Gesundheits-Checks bleiben nur im Bildschirm (uiForStorage).
      await adapter.save({ data: write.data ? data : undefined, ui: write.ui ? uiForStorage(ui) : undefined });
      dirty.data = false;
      dirty.ui = false;
      saveFailed = false;
    } catch (err) {
      if (write.data) dirty.data = true;
      if (write.ui) dirty.ui = true;
      saveFailed = true;
      console.error(err);
    }
  }

  async function load() {
    const stored = (await adapter.load()) ?? {};
    try {
      data = stored.data == null ? createEmptyData() : migrate(stored.data);
    } catch (err) {
      // Nichts schreiben: die gespeicherten Daten bleiben unangetastet.
      data = null;
      status = err && err.code === 'newer-version' ? 'newer-version' : 'unreadable';
      console.error(err);
      return status;
    }
    ui = restoreUi(stored.ui);
    status = 'ready';
    await persist();
    return status;
  }

  async function dispatch(name, args = {}) {
    if (status !== 'ready') return false;
    let nextData = data;
    let nextUi = ui;
    try {
      const ctx = Object.freeze({ now: now(), newId, catalog });
      if (typeof name === 'string' && name.startsWith(UI_PREFIX)) {
        const fn = Object.hasOwn(uiActions, name) ? uiActions[name] : null;
        if (typeof fn !== 'function') throw new Error(`Unbekannte Aktion: ${name}`);
        nextUi = fn(ui, args, ctx);
        if (!nextUi || typeof nextUi !== 'object') throw new Error(`${name} lieferte kein ui-Dokument`);
      } else {
        const fn = typeof name === 'string' && Object.hasOwn(actions, name) ? actions[name] : null;
        if (typeof fn !== 'function') throw new Error(`Unbekannte Aktion: ${name}`);
        nextData = fn(data, args, ctx);
        if (!nextData || typeof nextData !== 'object') throw new Error(`${name} lieferte kein Datendokument`);
      }
    } catch (err) {
      console.error(err);
      return false;
    }
    const changed = { data: nextData !== data, ui: nextUi !== ui };
    data = nextData;
    ui = nextUi;
    if (!changed.data && !changed.ui) return true; // nichts geändert: nicht speichern, nicht neu zeichnen
    await persist(changed);
    for (const fn of listeners) {
      try {
        fn();
      } catch (err) {
        console.error(err);
      }
    }
    return true;
  }

  return {
    load,
    dispatch,
    getState: () => ({ data, ui, saveFailed }),
    get status() {
      return status;
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

// Speicher im Arbeitsspeicher (für Tests). Kopiert beim Lesen und Schreiben, wie IndexedDB.
export function memoryAdapter(initial = {}) {
  const kv = new Map(Object.entries(initial).map(([k, v]) => [k, structuredClone(v)]));
  let saves = 0;
  return {
    async load() {
      return {
        data: kv.has('data') ? structuredClone(kv.get('data')) : undefined,
        ui: kv.has('ui') ? structuredClone(kv.get('ui')) : undefined,
      };
    },
    async save({ data, ui }) {
      if (data !== undefined) kv.set('data', structuredClone(data));
      if (ui !== undefined) kv.set('ui', structuredClone(ui));
      saves += 1;
    },
    peek: (key) => (kv.has(key) ? structuredClone(kv.get(key)) : undefined),
    get saveCount() {
      return saves;
    },
  };
}

// IndexedDB: Datenbank "trainings-app", Objektspeicher "kv", Schlüssel "data" und "ui".
export function indexedDbAdapter({ dbName = 'trainings-app', storeName = 'kv' } = {}) {
  let dbPromise = null;

  function open() {
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open(dbName, 1);
        req.onupgradeneeded = () => {
          if (!req.result.objectStoreNames.contains(storeName)) req.result.createObjectStore(storeName);
        };
        req.onsuccess = () => {
          const db = req.result;
          // Verbindung neu öffnen, wenn sie geschlossen wird oder eine neuere Version sie braucht.
          db.onclose = () => {
            dbPromise = null;
          };
          db.onversionchange = () => {
            db.close();
            dbPromise = null;
          };
          resolve(db);
        };
        req.onerror = () => reject(req.error);
        req.onblocked = () => reject(new Error('IndexedDB blockiert'));
      });
      dbPromise.catch(() => {
        dbPromise = null;
      });
    }
    return dbPromise;
  }

  return {
    async load() {
      const db = await open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly');
        const kv = tx.objectStore(storeName);
        const dataReq = kv.get('data');
        const uiReq = kv.get('ui');
        tx.oncomplete = () => resolve({ data: dataReq.result, ui: uiReq.result });
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      });
    },
    async save({ data, ui }) {
      const db = await open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        const kv = tx.objectStore(storeName);
        if (data !== undefined) kv.put(data, 'data');
        if (ui !== undefined) kv.put(ui, 'ui');
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      });
    },
  };
}
