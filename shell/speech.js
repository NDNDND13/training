// Sprachausgabe des Coach-Bereichs (Web Speech API, speechSynthesis). Nur hier, nur im Coach-Bereich.
// Ausnahme von der Regel „keine Töne“ (AD-8) auf ausdrücklichen Wunsch von Nik (2026-12-25), mit Schalter.
// iOS-Besonderheiten (Recherche): erster Aufruf muss aus einem Tipp kommen; Stimmen kommen verzögert;
// onend ist unzuverlässig – der Takt kommt deshalb immer vom Timer, nie von der Sprache.

export function createSpeech({ synth = globalThis.speechSynthesis, Utterance = globalThis.SpeechSynthesisUtterance } = {}) {
  const supported = !!(synth && typeof synth.speak === 'function' && typeof Utterance === 'function');
  let voice = null;
  let unlocked = false;
  const keep = new Set(); // Referenzen halten, sonst gibt Safari Äußerungen zu früh frei

  function pickVoice() {
    if (!supported || typeof synth.getVoices !== 'function') return;
    const voices = synth.getVoices() || [];
    const de = voices.filter((v) => /^de/i.test(v.lang || ''));
    voice =
      de.find((v) => v.localService && /anna/i.test(v.name)) ||
      de.find((v) => v.localService && /de-DE/i.test(v.lang)) ||
      de.find((v) => v.localService) ||
      de[0] ||
      null;
  }

  function utter(text, volume = 1) {
    const u = new Utterance(text);
    u.lang = 'de-DE';
    if (voice) u.voice = voice;
    u.rate = 0.98;
    u.pitch = 1;
    u.volume = volume;
    keep.add(u);
    const done = () => keep.delete(u);
    u.onend = done;
    u.onerror = done;
    setTimeout(done, 20000);
    return u;
  }

  if (supported && typeof synth.addEventListener === 'function') {
    try {
      synth.addEventListener('voiceschanged', pickVoice);
    } catch {
      // ältere Browser
    }
  }

  return {
    get supported() {
      return supported;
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
          if (!voice && ++tries < 8) setTimeout(again, 250);
        };
        setTimeout(again, 250);
      }
      try {
        synth.cancel();
        synth.speak(utter(text));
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
        synth.speak(utter(text));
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
