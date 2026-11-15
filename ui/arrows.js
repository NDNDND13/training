// Pfeile (DESIGN.md „trend-arrow“): ↑ gelb, → und ↓ weiß, ausgelassen „–“ hellgrau. Richtung trägt die Bedeutung.

const GLYPH = { up: '↑', same: '→', down: '↓' };
const WORD = { up: 'besser', same: 'gleich', down: 'weniger' };

export function arrowHtml(arrow, extraClass = '') {
  if (!arrow) return '';
  return `<span class="arrow arrow--${arrow}${extraClass ? ` ${extraClass}` : ''}" role="img" aria-label="${WORD[arrow]}">${GLYPH[arrow]}</span>`;
}

export const arrowWord = (arrow) => (arrow ? `${GLYPH[arrow]} ${WORD[arrow]}` : '');
export const arrowGlyph = (arrow) => GLYPH[arrow] ?? '';
