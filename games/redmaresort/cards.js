/* ============================================================================
 * REDMA RESORT · 바카라 v2 — cards.js
 * Card faces are an AUTHENTIC classic casino deck (52 real faces, MIT):
 *   assets/cards/{A,2..10,J,Q,K}{S,H,D,C}.png — rasterised at 444×645 from the
 *   classic vector playing cards (hayeah/playing-cards-assets, MIT; see
 *   assets/cards/LICENSE.md). Bundled locally → zero CDN / CORS dependency.
 * Still vector / procedural:
 *   · luxury gold-and-white patterned card back (matches the opening film)
 *   · clay chips (rack) & seat chip markers (betting pills)
 *   · Big Road (출목표) scoreboard SVG
 * ========================================================================== */

export const CARD_W = 210;
export const CARD_H = 293;
export const CARD_ASPECT = CARD_W / CARD_H; // 0.7167 — matches the opening film's card

/* ---------------------------------------------------- authentic deck ----- */
export const CARD_FACE_DIR = 'assets/cards/';
export const CARD_RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const CARD_SUITS = ['S', 'H', 'D', 'C'];
const SUIT_GLYPH = { S: '♠', H: '♥', D: '♦', C: '♣' };

/** 'AS' style file mapping: {r:'10', s:'H'} → assets/cards/10H.png */
export function cardFaceSrc(card) {
  return `${CARD_FACE_DIR}${card.r}${card.s}.png`;
}

/** All 52 front-face URLs (used to preload the deck at boot). */
export function allCardFaceSrcs() {
  const out = [];
  for (const r of CARD_RANKS) for (const s of CARD_SUITS) out.push(cardFaceSrc({ r, s }));
  return out;
}

/**
 * Real playing-card face for a card object {r,s} (r: 'A'..'K', s: 'S'|'H'|'D'|'C').
 * Rendered as a plain <img> so it stays crisp in the flip and under the 3D
 * corner-peel squeeze layer.
 */
export function cardFaceHTML(card) {
  const { r, s } = card;
  return `<img class="card-face-img" src="${cardFaceSrc(card)}" alt="${r}${SUIT_GLYPH[s] || s}" draggable="false" decoding="sync">`;
}

/* ------------------------------------------------------------- defs ----- */
/** Shared gradients / symbols. Injected once into the document body. */
export const CARD_DEFS_SVG = `
<svg id="rf-defs" width="0" height="0" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true" focusable="false">
  <defs>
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

  </defs>
</svg>`;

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

    <!-- REDMA RESORT wordmark — upright above, mirrored below (symmetric casino card back) -->
    <g fill="#b89242">
      <text x="105" y="51" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-weight="700" font-size="13" textLength="104" lengthAdjust="spacingAndGlyphs">REDMA RESORT</text>
      <g transform="rotate(180 105 146.5)">
        <text x="105" y="51" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-weight="700" font-size="13" textLength="104" lengthAdjust="spacingAndGlyphs">REDMA RESORT</text>
      </g>
    </g>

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

/** Round clay chip for the bottom rack & bet markers. */
export function chipSVG(amount) {
  const def = CHIP_COLORS[amount] || { color: '#555', edge: '#eee', label: String(amount) };
  const fs = def.label.length > 3 ? 25 : 32;
  return `<svg class="chip-svg" data-denom="${amount}" data-color="${def.color}" viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="50" cy="50" r="47" fill="${def.color}"/>
    <circle cx="50" cy="50" r="42" fill="none" stroke="${def.edge}" stroke-width="11" stroke-dasharray="11 21.99" opacity="0.95"/>
    <circle cx="50" cy="50" r="35" fill="none" stroke="rgba(255,255,255,0.4)" stroke-width="1.6"/>
    <circle cx="50" cy="50" r="31" fill="rgba(0,0,0,0.16)"/>
    <circle cx="50" cy="50" r="47" fill="url(#rf-chip-shade)"/>
    <text x="50" y="${50 + fs * 0.36}" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-weight="700" font-size="${fs}" fill="#ffffff" style="paint-order:stroke" stroke="rgba(0,0,0,0.45)" stroke-width="3.2">${def.label}</text>
  </svg>`;
}

/* ------------------------------------------------------- bet markers ---- */
/** Denomination breakdown of a bet: the real rack chips that make it up
 *  (largest first, capped at 3 visible chips for a crisp mini-stack). */
export function chipStackFor(amount) {
  const denoms = [1000000, 500000, 100000, 50000, 10000];
  let rest = Math.max(0, Math.round(Number(amount) || 0));
  const out = [];
  for (const d of denoms) {
    while (rest >= d && out.length < 3) {
      out.push(d);
      rest -= d;
    }
    if (out.length >= 3) break;
  }
  if (!out.length && rest > 0) out.push(10000);
  return out;
}

function markerLabel(v) {
  const n = Math.round(Number(v) || 0);
  if (n >= 1000000) {
    const m = n / 1000000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)}M`;
  }
  if (n >= 1000) {
    const k = n / 1000;
    return `${Number.isInteger(k) ? k : k.toFixed(1)}K`;
  }
  return String(n);
}

/** Seat bet marker: a large, crisp stack of the exact denomination chips
 *  (10K blue · 50K red · 100K purple · 500K black/gold · 1M green).
 *  Front chip = highest denomination; smaller chips peek above behind it. */
export function betStackHTML(amount, seatColor, seatIndex = 0, { drop = false } = {}) {
  const chips = chipStackFor(amount);
  const n = chips.length;
  let inner = '';
  for (let i = n - 1; i >= 0; i--) {
    const d = chips[i];
    const col = (CHIP_COLORS[d] || {}).color || '#555';
    inner += `<span class="stack-chip" data-denom="${d}" data-color="${col}" style="--k:${i}">${chipSVG(d)}</span>`;
  }
  const label = markerLabel(amount);
  return `<div class="bet-stack${drop ? ' is-drop' : ''}" data-seat="${seatIndex + 1}" data-amount="${amount}" data-count="${n}" style="--seat-color:${seatColor};--n:${n}" role="img" aria-label="${seatIndex + 1}번 석 ${label} 베팅">${inner}<span class="seat-tag" aria-hidden="true">${seatIndex + 1}</span></div>`;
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
