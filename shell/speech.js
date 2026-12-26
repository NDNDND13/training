// Sprachausgabe des Coach-Bereichs (Web Speech API, speechSynthesis). Nur hier, nur im Coach-Bereich.
// Ausnahme von der Regel „keine Töne“ (AD-8) auf ausdrücklichen Wunsch von Nik (2026-12-25), mit Schalter.
// iOS-Besonderheiten (Recherche): erster Aufruf muss aus einem Tipp kommen; Stimmen kommen verzögert
// (voiceschanged); onend ist unzuverlässig – der Takt kommt deshalb immer vom Timer, nie von der Sprache.
// Safari zeigt Web-Apps nur einen Teil der Stimmen (meist Anna und die einfachen „Eloquence“-Stimmen);
// die Rangfolge und die gemerkte Wahl entscheidet die reine Funktion rankVoices/chooseVoiceName.

import { rankVoices, chooseVoiceName, splitSentences } from '../domain/coach.js';

// Ruhiger, natürlicher Vortrag: etwas langsamer als normal, Tonhöhe unverändert.
export const SPEECH_RATE = 0.95;
export const SPEECH_PITCH = 1;

export function createSpeech({ synth = globalThis.speechSynthesis, Utterance = globalThis.SpeechSynthesisUtterance } = {}) {
  const supported = !!(synth && typeof synth.speak === 'function' && typeof Utterance === 'function');
  let voice = null;
  let preferred = null; // Name der gewählten Stimme (ui.coachVoiceName); null = automatisch die beste
  let unlocked = false;
  const keep = new Set(); // Referenzen halten, sonst gibt Safari Äußerungen zu früh frei
  const listeners = new Set();

  function rawVoices() {
    if (!supported || typeof synth.getVoices !== 'function') return [];
    try {
      return Array.from(synth.getVoices() || []);
    } catch {
      return [];
    }
  }

  // Einfache Daten für die Anzeige (keine SpeechSynthesisVoice-Objekte in den Zustand).
  function plainVoices() {
    return rawVoices().map((v) => ({ name: String(v.name || ''), lang: String(v.lang || ''), voiceURI: String(v.voiceURI || ''), localService: v.localService !== false }));
  }

  function pickVoice() {
    const raw = rawVoices();
    const ranked = rankVoices(plainVoices());
    const name = chooseVoiceName(ranked, preferred);
    const best = ranked.find((v) => v.name === name);
    // Genau die bessere Stimme gleichen Namens (über voiceURI), sonst die erste mit dem Namen.
    voice = best
      ? raw.find((v) => best.voiceURI && v.voiceURI === best.voiceURI) || raw.find((v) => v.name === name && /^de/i.test(v.lang || '')) || null
      : null;
  }

  function utter(text, volume = 1) {
    const u = new Utterance(text);
    u.lang = voice && voice.lang ? voice.lang : 'de-DE';
    if (voice) u.voice = voice;
    u.rate = SPEECH_RATE;
    u.pitch = SPEECH_PITCH;
    u.volume = volume;
    keep.add(u);
    const done = () => keep.delete(u);
    u.onend = done;
    u.onerror = done;
    setTimeout(done, 20000);
    return u;
  }

  // Satzweise in die Warteschlange (natürliche Pausen zwischen den Sätzen).
  function speakNow(text) {
    const parts = splitSentences(text);
    for (const part of parts.length ? parts : [text]) synth.speak(utter(part));
  }

  if (supported && typeof synth.addEventListener === 'function') {
    try {
      synth.addEventListener('voiceschanged', () => {
        pickVoice();
        for (const fn of listeners) fn();
      });
    } catch {
      // ältere Browser
    }
  }

  return {
    get supported() {
      return supported;
    },
    // Deutsche und übrige Stimmen des Geräts als einfache Daten (die Anzeige filtert und sortiert).
    voices() {
      return plainVoices();
    },
    // Gewählte Stimme setzen (Name oder null = automatisch).
    setPreferred(name) {
      preferred = typeof name === 'string' && name ? name : null;
      pickVoice();
    },
    get voiceName() {
      return voice ? voice.name : null;
    },
    onVoicesChanged(fn) {
      if (typeof fn === 'function') listeners.add(fn);
    },
    // Im Klick-Handler aufrufen (iOS braucht die Nutzergeste).
    unlock(text = 'Los geht’s.') {
      if (!supported) return;
      pickVoice();
      if (!voice) {
        // Stimmen erscheinen oft erst nach kurzer Zeit
        let tries = 0;
        const again = () => {
          pickVoice();
          if (voice) for (const fn of listeners) fn();
          else if (++tries < 8) setTimeout(again, 250);
        };
        setTimeout(again, 250);
      }
      try {
        synth.cancel();
        speakNow(text);
        unlocked = true;
      } catch {
        unlocked = false;
      }
    },
    // Kurze Ansage; eine laufende wird abgebrochen (die neue ist wichtiger).
    say(text) {
      if (!supported || !unlocked || !text) return;
      try {
        if (synth.speaking || synth.pending) synth.cancel();
        speakNow(text);
      } catch {
        // still ignorieren
      }
    },
    stop() {
      if (!supported) return;
      try {
        synth.cancel();
      } catch {
        // still
      }
    },
  };
}
