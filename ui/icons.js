// Linien-Symbole (2 px, runde Enden, 24er-Raster, currentColor) – DESIGN.md „Symbole“.

const line = (paths, size) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${paths}</svg>`;

export const iconHome = (size = 26) => line('<path d="M4 11l8-7 8 7"/><path d="M6 10v10h12V10"/>', size);
export const iconCurve = (size = 26) => line('<path d="M4 20h16"/><path d="M5 16l5-5 4 3 6-7"/>', size);
export const iconList = (size = 26) =>
  line('<path d="M8 6h12M8 12h12M8 18h12"/><path d="M4 6h.01M4 12h.01M4 18h.01"/>', size);
export const iconDumbbell = (size = 30) => line('<path d="M7 7v10M17 7v10M4 9v6M20 9v6M7 12h10"/>', size);
export const iconHouseOutline = (size = 30) => line('<path d="M4 11l8-7 8 7"/><path d="M6 10v10h12V10"/><path d="M10 20v-5h4v5"/>', size);
export const iconPlus = (size = 24) => line('<path d="M12 5v14M5 12h14"/>', size);
export const iconCheck = (size = 24) => line('<path d="M5 12.5l4.5 4.5L19 7.5"/>', size);
export const iconPen = (size = 20) => line('<path d="M4 20h4L19 9l-4-4L4 16v4z"/>', size);
export const iconBackspace = (size = 34) => line('<path d="M9 5h11v14H9l-6-7z"/><path d="M12 9l5 6M17 9l-5 6"/>', size);
export const iconStopwatch = (size = 22) => line('<circle cx="12" cy="13" r="7"/><path d="M12 13V9.5M10 3h4"/>', size);
export const iconMoon = (size = 22) => line('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>', size);
export const iconSun = (size = 22) =>
  line('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>', size);
export const iconCross = (size = 24) => line('<path d="M6 6l12 12M18 6L6 18"/>', size);
export const iconTrash = (size = 22) => line('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>', size);
export const iconArchive = (size = 24) => line('<path d="M4 14v6h16v-6"/><path d="M12 4v10M8 10l4 4 4-4"/>', size);
export const iconSpark = (size = 24) => line('<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6"/>', size);
export const iconCoach = (size = 26) => line('<circle cx="12" cy="5" r="2"/><path d="M5 10l7-2 7 2M12 8v6l-3 7M12 14l3 7"/>', size);
// Coach-Steuerung (0.39.1): zurück an den Anfang, vor zum nächsten Abschnitt.
export const iconSkipBack = (size = 34) => line('<path d="M6 5v14"/><path d="M18 6l-9 6 9 6z"/>', size);
export const iconSkipForward = (size = 34) => line('<path d="M18 5v14"/><path d="M6 6l9 6-9 6z"/>', size);
export const iconSpeaker = (size = 24) => line('<path d="M4 10v4h4l5 4V6L8 10z"/><path d="M16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11"/>', size);
// „Vier Wochen Hinhören“ (Spec 7-10): Ohr.
export const iconEar = (size = 30) => line('<path d="M7 9a5 5 0 0 1 10 0c0 3.5-3.5 4.5-3.5 8a2.5 2.5 0 0 1-5 0"/><path d="M10 9a2 2 0 0 1 4 0c0 1.5-2 2-2 3.5"/>', size);
