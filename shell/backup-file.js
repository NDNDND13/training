// Sicherungsdatei teilen bzw. herunterladen und Datei wählen (AD-9). Muss im Klick-Handler
// synchron beginnen, sonst verliert iOS die Nutzergeste.

// Startet Teilen (iOS-Fenster „In Dateien sichern“) oder Download. Ergebnis als Promise:
// 'shared' | 'downloaded' | 'aborted' | 'failed'.
export function shareOrDownload(text, fileName) {
  const type = 'application/json';
  let file = null;
  try {
    file = new File([text], fileName, { type });
  } catch {
    file = null;
  }
  const nav = globalThis.navigator;
  if (file && nav && typeof nav.canShare === 'function' && typeof nav.share === 'function' && nav.canShare({ files: [file] })) {
    return nav.share({ files: [file] }).then(
      () => 'shared',
      (err) => (err && err.name === 'AbortError' ? 'aborted' : 'failed')
    );
  }
  try {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return Promise.resolve('downloaded');
  } catch {
    return Promise.resolve('failed');
  }
}

// Öffnet die Dateiauswahl; liefert den Text der gewählten Datei (oder null).
export function pickFileText() {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.style.display = 'none';
    input.addEventListener('change', () => {
      const file = input.files && input.files[0];
      input.remove();
      if (!file) return resolve(null);
      file.text().then(resolve, () => resolve(null));
    });
    // Abbrechen der Auswahl beendet das Warten (wo der Browser „cancel“ meldet).
    input.addEventListener('cancel', () => {
      input.remove();
      resolve(null);
    });
    document.body.appendChild(input);
    input.click();
  });
}
