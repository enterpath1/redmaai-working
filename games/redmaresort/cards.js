/* ============================================================================
 * REDMA RESORT · 바카라 v1 — cards.js
 * Crisp vector SVG builders (no images, no dependencies):
 *   · card face (ivory paper, authentic pips, serif corner indices)
 *   · luxury gold-and-white patterned card back (matches the opening film)
 *   · clay chips (rack) & seat chip markers (betting pills)
 *   · Big Road (출목표) scoreboard SVG
 * ========================================================================== */

export const CARD_W = 210;
export const CARD_H = 293;
export const CARD_ASPECT = CARD_W / CARD_H; // 0.7167 — matches the opening film's card

const BLACK = '#17181c';
const RED = '#b3182a';
const SUIT_COLOR = { S: BLACK, C: BLACK, H: RED, D: RED };

/* ------------------------------------------------------------- defs ----- */
/** Shared gradients / symbols. Injected once into the document body. */
export const CARD_DEFS_SVG = `
<svg id="rf-defs" width="0" height="0" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="rf-face-grad" x1="0" y1="0" x2="0.35" y2="1">
      <stop offset="0" stop-color="#fdfbf5"/>
      <stop offset="0.55" stop-color="#f6f2e7"/>
      <stop offset="1" stop-color="#e9e3d3"/>
    </linearGradient>
    <linearGradient id="rf-gold-line" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#e9d29c"/>
      <stop offset="0.5" stop-color="#c39a54"/>
      <stop offset="1" stop-color="#a97f3e"/>
    </linearGradient>
    <linearGradient id="rf-back-paper" x1="0" y1="0" x2="0.4" y2="1">
      <stop offset="0" stop-color="#fbf7ec"/>
      <stop offset="0.5" stop-color="#f1ead8"/>
      <stop offset="1" stop-color="#e2d8c0"/>
    </linearGradient>
    <linearGradient id="rf-medallion" x1="0" y1="0" x2="0.4" y2="1">
      <stop offset="0" stop-color="#fbf4e0"/>
      <stop offset="1" stop-color="#e9d9b4"/>
    </linearGradient>
    <radialGradient id="rf-chip-shade" cx="0.36" cy="0.3" r="0.8">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.34"/>
      <stop offset="0.45" stop-color="#ffffff" stop-opacity="0"/>
      <stop offset="1" stop-color="#000000" stop-opacity="0.38"/>
    </radialGradient>

    <pattern id="rf-back-pattern" width="18" height="18" patternUnits="userSpaceOnUse">
      <rect width="18" height="18" fill="none"/>
      <path d="M9 2.2 L15.8 9 L9 15.8 L2.2 9 Z" fill="none" stroke="#c9a35c" stroke-width="0.9" opacity="0.75"/>
      <circle cx="9" cy="9" r="1.5" fill="#c9a35c" opacity="0.8"/>
      <circle cx="0" cy="0" r="0.9" fill="#b8914c" opacity="0.6"/>
      <circle cx="18" cy="0" r="0.9" fill="#b8914c" opacity="0.6"/>
      <circle cx="0" cy="18" r="0.9" fill="#b8914c" opacity="0.6"/>
      <circle cx="18" cy="18" r="0.9" fill="#b8914c" opacity="0.6"/>
    </pattern>

    <symbol id="rf-suit-S" viewBox="0 0 100 100">
      <path d="M50 5 C50 5 90 33 90 55 C90 70 78 78 67 78 C59 78 54 74 52 69 C52 79 58 87 65 94 L35 94 C42 87 48 79 48 69 C46 74 41 78 33 78 C22 78 10 70 10 55 C10 33 50 5 50 5 Z"/>
    </symbol>
    <symbol id="rf-suit-H" viewBox="0 0 100 100">
      <path d="M50 90 C50 90 8 62 8 36 C8 20 21 10 34 10 C42 10 48 15 50 22 C52 15 58 10 66 10 C79 10 92 20 92 36 C92 62 50 90 50 90 Z"/>
    </symbol>
    <symbol id="rf-suit-D" viewBox="0 0 100 100">
      <path d="M50 4 L88 50 L50 96 L12 50 Z"/>
    </symbol>
    <symbol id="rf-suit-C" viewBox="0 0 100 100">
      <circle cx="50" cy="27" r="20"/>
      <circle cx="27" cy="58" r="20"/>
      <circle cx="73" cy="58" r="20"/>
      <path d="M44 60 C44 78 38 88 28 96 L72 96 C62 88 56 78 56 60 Z"/>
    </symbol>
  </defs>
</svg>`;

/* -------------------------------------------------------------- pips ---- */
const PIP_SIZE = {
  '2': 58,
  '3': 54,
  '4': 56,
  '5': 50,
  '6': 54,
  '7': 48,
  '8': 46,
  '9': 46,
  '10': 40,
  A: 94,
};

const PIPS = {
  '2': [[105, 92], [105, 204]],
  '3': [[105, 82], [105, 148], [105, 214]],
  '4': [[72, 90], [138, 90], [72, 206], [138, 206]],
  '5': [[72, 90], [138, 90], [105, 148], [72, 206], [138, 206]],
  '6': [[72, 84], [138, 84], [72, 148], [138, 148], [72, 212], [138, 212]],
  '7': [[72, 84], [138, 84], [105, 116], [72, 148], [138, 148], [72, 212], [138, 212]],
  '8': [[72, 84], [138, 84], [105, 116], [72, 148], [138, 148], [105, 180], [72, 212], [138, 212]],
  '9': [[72, 76], [138, 76], [72, 124], [138, 124], [105, 148], [72, 172], [138, 172], [72, 220], [138, 220]],
  '10': [[72, 78], [138, 78], [72, 124], [138, 124], [105, 101], [105, 193], [72, 170], [138, 170], [72, 216], [138, 216]],
  A: [[105, 148]],
};

function suitUse(suit, cx, cy, size, color, extra = '') {
  return `<use href="#rf-suit-${suit}" x="${(cx - size / 2).toFixed(2)}" y="${(cy - size / 2).toFixed(2)}" width="${size}" height="${size}" fill="${color}" ${extra}/>`;
}

function cornerIndex(rank, suit, color) {
  const isTen = rank === '10';
  const fs = isTen ? 34 : 40;
  const rankY = isTen ? 40 : 42;
  const suitY = isTen ? 47 : 50;
  return `
    <text x="17" y="${rankY}" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-weight="700" font-size="${fs}" fill="${color}">${rank}</text>
    ${suitUse(suit, 17, suitY + 14, 26, color)}
  `;
}

function faceCardArt(rank, suit, color) {
  return `
    <rect x="58" y="68" width="94" height="160" rx="10" fill="rgba(201,163,92,0.10)" stroke="#c9a35c" stroke-width="1.4"/>
    <rect x="63" y="73" width="84" height="150" rx="7" fill="none" stroke="#d9bd86" stroke-width="0.9"/>
    ${suitUse(suit, 105, 100, 34, color)}
    <text x="105" y="176" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-weight="700" font-size="70" fill="${color}">${rank}</text>
    <g transform="rotate(180 105 205)">${suitUse(suit, 105, 205, 34, color)}</g>
    <path d="M67 84 q10 -6 20 0 M123 84 q10 -6 20 0" fill="none" stroke="#c9a35c" stroke-width="1.1" opacity="0.8"/>
  `;
}

/**
 * Crisp vector face for a card object {r,s} (r: 'A'..'K', s: 'S'|'H'|'D'|'C').
 */
export function cardFaceSVG(card) {
  const { r, s } = card;
  const color = SUIT_COLOR[s] || BLACK;
  let art = '';
  if (r === 'J' || r === 'Q' || r === 'K') {
    art = faceCardArt(r, s, color);
  } else {
    const pips = PIPS[r] || [];
    const size = PIP_SIZE[r] || 46;
    art = pips.map(([cx, cy]) => suitUse(s, cx, cy, size, color)).join('');
  }
  return `<svg class="card-svg card-face-svg" viewBox="0 0 ${CARD_W} ${CARD_H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${r}${s}">
    <rect x="1.6" y="1.6" width="206.8" height="289.8" rx="18" fill="url(#rf-face-grad)" stroke="#d5cbb2" stroke-width="1.4"/>
    <rect x="7.5" y="7.5" width="195" height="278" rx="13" fill="none" stroke="rgba(176,152,108,0.30)" stroke-width="1"/>
    ${art}
    ${cornerIndex(r, s, color)}
    <g transform="rotate(180 105 146.5)">${cornerIndex(r, s, color)}</g>
  </svg>`;
}

/**
 * Luxury white-and-gold patterned card back — the target of the opening
 * film's "real card → game card" morph.
 */
export function cardBackSVG() {
  return `<svg class="card-svg card-back-svg" viewBox="0 0 ${CARD_W} ${CARD_H}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <rect x="1.6" y="1.6" width="206.8" height="289.8" rx="18" fill="url(#rf-back-paper)" stroke="#cdc2a8" stroke-width="1.4"/>
    <rect x="8" y="8" width="194" height="277" rx="13" fill="none" stroke="url(#rf-gold-line)" stroke-width="2.4"/>
    <rect x="14.5" y="14.5" width="181" height="264" rx="9" fill="none" stroke="#c9a35c" stroke-width="0.9" opacity="0.9"/>
    <rect x="21" y="21" width="168" height="251" rx="6" fill="url(#rf-back-pattern)" opacity="0.92"/>
    <rect x="21" y="21" width="168" height="251" rx="6" fill="none" stroke="#c9a35c" stroke-width="1.2"/>

    <!-- central medallion -->
    <ellipse cx="105" cy="146.5" rx="45" ry="77" fill="url(#rf-medallion)" stroke="url(#rf-gold-line)" stroke-width="3"/>
    <ellipse cx="105" cy="146.5" rx="37.5" ry="69.5" fill="none" stroke="#d0ad6c" stroke-width="1.1"/>
    <ellipse cx="105" cy="146.5" rx="31" ry="62" fill="none" stroke="#d9bd86" stroke-width="0.8" opacity="0.9"/>
    <path d="M92 82 l4.5 -9 4.5 6 4 -6 4.5 9 z" fill="#c9a35c"/>
    <text x="105" y="170" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-weight="700" font-size="58" fill="#b8914c">R</text>
    <g transform="rotate(180 105 212)"><path d="M97 205 l3.4 -7 3.6 4.6 3.4 -4.6 3.4 7 z" fill="#c9a35c" opacity="0.9"/></g>

    <!-- corner flourishes -->
    <g fill="none" stroke="#c9a35c" stroke-width="1.3" opacity="0.9">
      <path d="M34 40 q12 4 10 16"/>
      <path d="M176 40 q-12 4 -10 16"/>
      <path d="M34 253 q12 -4 10 -16"/>
      <path d="M176 253 q-12 -4 -10 -16"/>
    </g>
    <g fill="#c9a35c" opacity="0.85">
      <circle cx="34" cy="40" r="2"/><circle cx="176" cy="40" r="2"/>
      <circle cx="34" cy="253" r="2"/><circle cx="176" cy="253" r="2"/>
    </g>
  </svg>`;
}

/* -------------------------------------------------------------- chips --- */
export const CHIP_COLORS = {
  10000: { color: '#3f6fb5', edge: '#f0e6cc', label: '10K' },
  50000: { color: '#b23a35', edge: '#f0e6cc', label: '50K' },
  100000: { color: '#6a3fa0', edge: '#f0e6cc', label: '100K' },
  500000: { color: '#2b2d33', edge: '#e6c97f', label: '500K' },
  1000000: { color: '#2f7d52', edge: '#f0e6cc', label: '1M' },
};

/** Round clay chip for the bottom rack. */
export function chipSVG(amount) {
  const def = CHIP_COLORS[amount] || { color: '#555', edge: '#eee', label: String(amount) };
  const fs = def.label.length > 3 ? 24 : 28;
  return `<svg class="chip-svg" viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="50" cy="50" r="47" fill="${def.color}"/>
    <circle cx="50" cy="50" r="42" fill="none" stroke="${def.edge}" stroke-width="11" stroke-dasharray="11 21.99" opacity="0.95"/>
    <circle cx="50" cy="50" r="35" fill="none" stroke="rgba(255,255,255,0.4)" stroke-width="1.6"/>
    <circle cx="50" cy="50" r="31" fill="rgba(0,0,0,0.16)"/>
    <circle cx="50" cy="50" r="47" fill="url(#rf-chip-shade)"/>
    <text x="50" y="${50 + fs * 0.36}" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-weight="700" font-size="${fs}" fill="#ffffff" style="paint-order:stroke" stroke="rgba(0,0,0,0.45)" stroke-width="3.2">${def.label}</text>
  </svg>`;
}

/** Small seat chip marker shown stacked inside the betting pills. */
export function markerSVG(label, color) {
  const fs = String(label).length > 3 ? 32 : 36;
  return `<svg class="marker-svg" viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="50" cy="50" r="47" fill="${color}"/>
    <circle cx="50" cy="50" r="42" fill="none" stroke="rgba(255,255,255,0.85)" stroke-width="11" stroke-dasharray="11 21.99" opacity="0.9"/>
    <circle cx="50" cy="50" r="32" fill="none" stroke="rgba(255,255,255,0.55)" stroke-width="2"/>
    <circle cx="50" cy="50" r="47" fill="url(#rf-chip-shade)"/>
    <text x="50" y="${50 + fs * 0.35}" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-weight="700" font-size="${fs}" fill="#ffffff" stroke="rgba(0,0,0,0.35)" stroke-width="3" style="paint-order:stroke">${label}</text>
  </svg>`;
}

/* ----------------------------------------------------------- Big Road --- */
export const BIGROAD_CELL = 12;

/**
 * Big Road scoreboard SVG.
 * @param {{cells:Array, cols:number, rows:number}} road  result of buildBigRoad()
 * @param {{visibleCols?:number}} [opts]
 * @returns {{svg:string, width:number, height:number}}
 */
export function bigRoadSVG(road, { visibleCols = 24 } = {}) {
  const rows = road.rows || 6;
  const cs = BIGROAD_CELL;
  const totalCols = Math.max(visibleCols, (road.cols || 0) + 1);
  const W = totalCols * cs;
  const H = rows * cs;

  let grid = '';
  for (let c = 0; c < totalCols; c++) {
    for (let r = 0; r < rows; r++) {
      grid += `<rect x="${c * cs + 0.7}" y="${r * cs + 0.7}" width="${cs - 1.4}" height="${cs - 1.4}" rx="2.6" fill="none" stroke="rgba(214,232,222,0.17)" stroke-width="0.75"/>`;
    }
  }

  let marks = '';
  for (const cell of road.cells || []) {
    const cx = cell.col * cs + cs / 2;
    const cy = cell.row * cs + cs / 2;
    if (cell.type === 'P' || cell.type === 'B') {
      const col = cell.type === 'P' ? '#5b8ef0' : '#f0605a';
      const fill = cell.type === 'P' ? 'rgba(91,142,240,0.30)' : 'rgba(240,96,90,0.30)';
      marks += `<circle cx="${cx}" cy="${cy}" r="4.5" fill="${fill}" stroke="${col}" stroke-width="1.55"/>`;
    } else if (cell.type === 'T') {
      marks += `<circle cx="${cx}" cy="${cy}" r="4.5" fill="rgba(82,201,138,0.22)" stroke="#52c98a" stroke-width="1.55"/>`;
    }
    if (cell.ties > 0) {
      // green tie slash(es)
      marks += `<line x1="${cx - 3.4}" y1="${cy + 3.4}" x2="${cx + 3.4}" y2="${cy - 3.4}" stroke="#52c98a" stroke-width="1.7" stroke-linecap="round"/>`;
      if (cell.ties > 1) {
        marks += `<line x1="${cx - 1.2}" y1="${cy + 4.2}" x2="${cx + 4.2}" y2="${cy - 1.2}" stroke="#52c98a" stroke-width="1.2" stroke-linecap="round" opacity="0.85"/>`;
      }
      if (cell.ties > 2) {
        marks += `<text x="${cx + 4.4}" y="${cy + 4.6}" text-anchor="end" font-size="5.2" font-weight="700" fill="#8fe7b8">${cell.ties}</text>`;
      }
    }
    if (cell.pPair) marks += `<circle cx="${cx - 3.9}" cy="${cy - 3.9}" r="1.45" fill="#7aa8ff"/>`;
    if (cell.bPair) marks += `<circle cx="${cx + 3.9}" cy="${cy - 3.9}" r="1.45" fill="#ff7b76"/>`;
  }

  const svg = `<g>${grid}${marks}</g>`;
  return { svg, width: W, height: H };
}
