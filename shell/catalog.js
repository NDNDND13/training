// Lädt den Übungs-Katalog einmal beim Start (AD-7). Der Kern bekommt ihn als Argument.

export async function loadCatalog(url = './piktogramme/catalog.json') {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Katalog nicht geladen: ${res.status}`);
  const catalog = await res.json();
  if (!Array.isArray(catalog) || catalog.length === 0) throw new Error('Katalog ist leer');
  return Object.freeze(catalog.map((entry) => Object.freeze(entry)));
}
