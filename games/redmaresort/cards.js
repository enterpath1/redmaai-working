/* ============================================================================
 * REDMA RESORT · 바카라 v7 — cards.js
 * Card faces are an AUTHENTIC classic casino deck (52 real faces, MIT):
 *   assets/cards/{A,2..10,J,Q,K}{S,H,D,C}.png — rasterised at 444×645 from the
 *   classic vector playing cards (hayeah/playing-cards-assets, MIT; see
 *   assets/cards/LICENSE.md). Bundled locally → zero CDN / CORS dependency.
 * Vector / procedural (v7 — Evolution Gaming VIP look):
 *   · luxury gold-and-white patterned card back (matches the opening film)
 *   · glossy 3D clay chips (rack) + denomination chip stacks + amount pill
 *   · curved 5-zone glass betting board SVG (desktop + compact mobile)
 *   · white-grid roadmaps: Bead Plate · Big Road · Big Eye Boy · Small Road ·
 *     Cockroach Pig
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
      <stop offset="0" stop-color="#f2dcaa"/>
      <stop offset="0.5" stop-color="#cfa962"/>
      <stop offset="1" stop-color="#a1773a"/>
    </linearGradient>
    <linearGradient id="rf-back-paper" x1="0" y1="0" x2="0.4" y2="1">
      <stop offset="0" stop-color="#fdfaf2"/>
      <stop offset="0.5" stop-color="#f3ecdc"/>
      <stop offset="1" stop-color="#e4dac2"/>
    </linearGradient>
    <linearGradient id="rf-medallion" x1="0" y1="0" x2="0.4" y2="1">
      <stop offset="0" stop-color="#fbf4e0"/>
      <stop offset="1" stop-color="#e9d9b4"/>
    </linearGradient>
    <radialGradient id="rf-chip-shade" cx="0.34" cy="0.28" r="0.82">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.42"/>
      <stop offset="0.42" stop-color="#ffffff" stop-opacity="0"/>
      <stop offset="1" stop-color="#000000" stop-opacity="0.46"/>
    </radialGradient>
    <radialGradient id="rf-chip-gloss" cx="0.5" cy="0.16" r="0.62">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.55"/>
      <stop offset="0.55" stop-color="#ffffff" stop-opacity="0.06"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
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
  10000: { color: '#2c5da8', deep: '#183a72', edge: '#f2e7cd', label: '10K' },
  50000: { color: '#b23630', deep: '#7c1f1c', edge: '#f5e8cc', label: '50K' },
  100000: { color: '#6d3ca8', deep: '#45236f', edge: '#f1e3c4', label: '100K' },
  500000: { color: '#23242a', deep: '#101115', edge: '#e8c97e', label: '500K' },
  1000000: { color: '#2f8757', deep: '#1b5c39', edge: '#f0e6cc', label: '1M' },
};

/** Glossy 3D clay chip for the bottom rack & bet markers. */
export function chipSVG(amount) {
  const def = CHIP_COLORS[amount] || { color: '#555', deep: '#222', edge: '#eee', label: String(amount) };
  const fs = def.label.length > 3 ? 24 : 31;
  return `<svg class="chip-svg" data-denom="${amount}" data-color="${def.color}" viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="50" cy="53" r="46" fill="#000" opacity="0.38"/>
    <circle cx="50" cy="50" r="47" fill="${def.color}"/>
    <circle cx="50" cy="50" r="46" fill="none" stroke="${def.deep}" stroke-width="2.4" opacity="0.85"/>
    <circle cx="50" cy="50" r="41.5" fill="none" stroke="${def.edge}" stroke-width="8.4" stroke-dasharray="9.6 12.1" stroke-linecap="butt" opacity="0.97"/>
    <circle cx="50" cy="50" r="35" fill="${def.deep}" opacity="0.72"/>
    <circle cx="50" cy="50" r="35" fill="none" stroke="${def.edge}" stroke-width="1.8" opacity="0.85"/>
    <circle cx="50" cy="50" r="29.5" fill="none" stroke="${def.edge}" stroke-width="2.2" stroke-dasharray="1.8 8.3" opacity="0.75"/>
    <circle cx="50" cy="50" r="47" fill="url(#rf-chip-shade)"/>
    <circle cx="50" cy="50" r="47" fill="url(#rf-chip-gloss)"/>
    <text x="50" y="${50 + fs * 0.35}" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-weight="700" font-size="${fs}" fill="#ffffff" style="paint-order:stroke" stroke="rgba(0,0,0,0.5)" stroke-width="3.2">${def.label}</text>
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

/**
 * Seat bet marker (v7): a glossy 3D stack of the exact denomination chips
 * (front = highest chip, smaller chips peek behind) + a compact dark pill
 * underneath showing the wager amount (e.g. 100,000).
 */
export function betStackHTML(amount, seatColor, seatIndex = 0, { drop = false, showPill = true } = {}) {
  const chips = chipStackFor(amount);
  const n = chips.length;
  let inner = '';
  for (let i = n - 1; i >= 0; i--) {
    const d = chips[i];
    const col = (CHIP_COLORS[d] || {}).color || '#555';
    inner += `<span class="stack-chip" data-denom="${d}" data-color="${col}" style="--k:${i}">${chipSVG(d)}</span>`;
  }
  const label = formatAmount(amount);
  return `<div class="bet-stack${drop ? ' is-drop' : ''}" data-seat="${seatIndex + 1}" data-amount="${amount}" data-count="${n}" style="--n:${n}" role="img" aria-label="${seatIndex + 1}번 석 ${label} 베팅">${inner}<span class="seat-tag" aria-hidden="true">${seatIndex + 1}</span>${showPill ? `<span class="amount-pill">${label}</span>` : ''}</div>`;
}

function formatAmount(v) {
  return Math.round(Number(v) || 0).toLocaleString('en-US');
}

/* ============================================================================
 * CURVED 5-ZONE GLASS BETTING BOARD ( codon: mockup 1344×340 coords )
 * ========================================================================== */
/**
 * The board is an arc band: each zone is an annular sector (radial sides that
 * converge on the arc centre above the screen) — exactly how an Evolution
 * baccarat table's curved betting layout is drawn. Coordinates are in the
 * 1344-wide mockup space, shifted so the board occupies y 0..340
 * (mockup y 270..610).
 */
export const BOARD_Y_OFFSET = 270;

const BOARD_ARC = { cx: 672, cy: -853 - BOARD_Y_OFFSET };

export const BOARD_ZONES = [
  { bet: 'playerPair', cls: 'z-ppair', a1: -24.9, a2: -15.0, title: 'P. PAIR', odds: '11:1', fs: 21, fo: 16, ty: -10, oy: 12, shift: 24, mr: -42, label: '플레이어 페어 11대1' },
  { bet: 'player', cls: 'z-player', a1: -14.4, a2: -5.35, title: 'PLAYER', odds: '1:1', fs: 35, fo: 23, ty: 10, oy: 38, shift: 18, mr: -46, label: '플레이어 1대1' },
  { bet: 'tie', cls: 'z-tie', a1: -4.8, a2: 4.8, title: 'TIE', odds: '8:1', fs: 35, fo: 22, ty: -6, oy: 20, shift: 20, mr: -48, label: '타이 8대1' },
  { bet: 'banker', cls: 'z-banker', a1: 5.35, a2: 14.4, title: 'BANKER', odds: '0.95:1', fs: 35, fo: 23, ty: 10, oy: 38, shift: 18, mr: -46, label: '뱅커 0.95대1' },
  { bet: 'bankerPair', cls: 'z-bpair', a1: 15.0, a2: 24.9, title: 'B. PAIR', odds: '11:1', fs: 21, fo: 16, ty: -10, oy: 12, shift: 24, mr: -42, label: '뱅커 페어 11대1' },
];

const R_OUT = 1452;
const R_IN = 1267;
const R_MID = (R_IN + R_OUT) / 2;
export const BOARD_R_MID = R_MID;

/** Polar point on the board arc — angle in degrees from vertical (0 = straight down). */
export function arcPoint(angleDeg, r) {
  const a = (angleDeg * Math.PI) / 180;
  return { x: BOARD_ARC.cx + r * Math.sin(a), y: BOARD_ARC.cy + r * Math.cos(a) };
}

/** Annular-sector path in absolute board coords, with softly rounded corners. */
function sectorPath(a1, a2, r1, r2, round) {
  const rad = Math.PI / 180;
  const roundOuter = (round / r2) / rad;
  const roundInner = (round / r1) / rad;
  const oL = arcPoint(a1 + roundOuter, r2);
  const oR = arcPoint(a2 - roundOuter, r2);
  const iR = arcPoint(a2 - roundInner, r1);
  const iL = arcPoint(a1 + roundInner, r1);
  // true corner points (for the rounded quadratic handles)
  const cOR = arcPoint(a2, r2);
  const cIR = arcPoint(a2, r1);
  const cIL = arcPoint(a1, r1);
  const cOL = arcPoint(a1, r2);
  const f = (p) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`;
  return [
    `M ${f(oL)}`,
    `A ${r2} ${r2} 0 0 0 ${f(oR)}`,
    `Q ${f(cOR)} ${f(iR)}`,
    `A ${r1} ${r1} 0 0 1 ${f(iL)}`,
    `Q ${f(cIL)} ${f(oL)}`,
    'Z',
  ].join(' ');
}

/** The glass backing band (outer rim layer + inner glass layer + rim-only path). */
function glassPath(r1, r2, a1, a2, round) {
  return sectorPath(a1, a2, r1, r2, round);
}

/**
 * v8 — mobile Evolution-style two-row betting grid (HTML, not SVG).
 * Row 1: PLAYER 1:1 · TIE 8:1 · BANKER 0.95:1 (large thumb targets)
 * Row 2: P. PAIR 11:1 · B. PAIR 11:1
 * Keeps the same `.zone-g[data-bet]` + `.zone-markers[data-markers]` hooks the
 * desktop SVG board uses, so betting / chips / 2P seats all work unchanged.
 */
export function betBoardMobileHTML() {
  return BOARD_ZONES.map((z) => `<div class="zone-g mb-zone ${z.cls}" data-bet="${z.bet}" role="button" tabindex="0" aria-label="${z.label} 베팅">
      <span class="z-labels"><span class="z-title">${z.title}</span><span class="z-odds">${z.odds}</span></span>
      <span class="zone-markers is-empty" data-markers="${z.bet}"></span>
    </div>`).join('\n');
}

/**
 * Build the complete board SVG markup.
 * @param {{compact?: boolean}} [opts] — compact = mobile layout (identical arc,
 *   tighter viewBox and larger relative type so labels stay crisp at ~370px).
 */
export function betBoardSVG({ compact = false } = {}) {
  // Desktop: full mockup coordinates 1344×340 (rendered at 100cqw × 25.3cqw).
  // Compact: crop horizontal margins (viewBox x 16..1328) — same geometry.
  const vb = compact ? '16 -6 1312 330' : '0 -8 1344 348';

  const zones = BOARD_ZONES.map((z) => {
    const path = sectorPath(z.a1, z.a2, R_IN + 5, R_OUT - 5, 16);
    // anchor for label block: mid-angle point at r_mid
    const mid = (z.a1 + z.a2) / 2;
    const start = arcPoint(mid, R_MID);
    const k = compact ? 1.16 : 1;
    const labelY = z.ty * k;
    const oddsY = z.oy * k;
    return `<g class="zone-g ${z.cls}" data-bet="${z.bet}" role="button" tabindex="0" aria-label="${z.label} 베팅">
      <path class="zone-shadow" d="${sectorPath(z.a1, z.a2, R_IN + 2, R_OUT - 2, 18)}" transform="translate(0 5)"/>
      <path class="zone-shape" d="${path}"/>
      <path class="zone-gloss" d="${sectorPath(z.a1 + 0.35, z.a2 - 0.35, R_MID - 10, R_OUT - 16, 12)}"/>
      <g transform="translate(${start.x.toFixed(2)} ${start.y.toFixed(2)}) rotate(${mid.toFixed(3)})">
        <g class="z-labels" style="--shift:${Math.round(z.shift * (compact ? 2.3 : 1))}px">
          <text class="z-title" y="${labelY}" text-anchor="middle" font-size="${(z.fs * k).toFixed(1)}" letter-spacing="${(z.fs > 30 ? 2.5 : 1.6).toFixed(1)}">${z.title}</text>
          <text class="z-odds" y="${oddsY}" text-anchor="middle" font-size="${(z.fo * k).toFixed(1)}" letter-spacing="1">${z.odds}</text>
        </g>
      </g>
    </g>`;
  }).join('\n');

  const glassOuter = glassPath(R_IN - 8, R_OUT + 8, -25.7, 25.7, 28);
  const glassInner = glassPath(R_IN - 4.5, R_OUT + 4.5, -25.3, 25.3, 25);
  const glassSheen = glassPath(R_IN - 1, R_IN + 54, -24.6, 24.6, 18);

  return `<svg class="board-svg" viewBox="${vb}" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <defs>
      <linearGradient id="bb-glass-rim" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#6b9595" stop-opacity="0.72"/>
        <stop offset="0.3" stop-color="#2a5355" stop-opacity="0.8"/>
        <stop offset="1" stop-color="#0c1d1d" stop-opacity="0.92"/>
      </linearGradient>
      <linearGradient id="bb-glass" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#22494c" stop-opacity="0.9"/>
        <stop offset="0.45" stop-color="#112c2e" stop-opacity="0.9"/>
        <stop offset="1" stop-color="#071616" stop-opacity="0.94"/>
      </linearGradient>
      <linearGradient id="bb-sheen" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#ffffff" stop-opacity="0.16"/>
        <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
      </linearGradient>

      <linearGradient id="g-ppair" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#27598a"/><stop offset="0.5" stop-color="#1c4468"/><stop offset="1" stop-color="#12304d"/>
      </linearGradient>
      <linearGradient id="g-player" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#3a79bd"/><stop offset="0.45" stop-color="#245f9f"/><stop offset="1" stop-color="#173f72"/>
      </linearGradient>
      <linearGradient id="g-tie" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#3f9567"/><stop offset="0.5" stop-color="#2c7150"/><stop offset="1" stop-color="#1e543a"/>
      </linearGradient>
      <linearGradient id="g-banker" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#ae4a41"/><stop offset="0.45" stop-color="#8a352e"/><stop offset="1" stop-color="#64231e"/>
      </linearGradient>
      <linearGradient id="g-bpair" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#8e3831"/><stop offset="0.5" stop-color="#712a25"/><stop offset="1" stop-color="#521c18"/>
      </linearGradient>
      <linearGradient id="bb-text-gold" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#f7e3b0"/><stop offset="0.55" stop-color="#dcb877"/><stop offset="1" stop-color="#b98e4a"/>
      </linearGradient>
      <filter id="bb-shadow" x="-10%" y="-10%" width="120%" height="130%">
        <feDropShadow dx="0" dy="6" stdDeviation="8" flood-color="#000" flood-opacity="0.55"/>
      </filter>
    </defs>

    <!-- translucent curved dark-glass backing -->
    <g filter="url(#bb-shadow)">
      <path d="${glassOuter}" fill="url(#bb-glass-rim)"/>
      <path d="${glassInner}" fill="url(#bb-glass)"/>
      <path d="${glassSheen}" fill="url(#bb-sheen)"/>
    </g>

    <!-- 5 colour-coded zones -->
    ${zones}
  </svg>`;
}

/* ============================================================================
 * WHITE-GRID ROADMAPS (Bead Plate · Big Road · Derived roads)
 * ========================================================================== */
const ROAD_BG = '#eef0ec';
const ROAD_GRID = '#b9c0ba';
const ROAD_P = '#2f6fc4';
const ROAD_B = '#c33a34';
const ROAD_T = '#2f9a5c';

function roadFrame(cols, extraDefs = '') {
  const W = cols * 10;
  const H = 60;
  let lines = '';
  for (let c = 0; c <= cols; c++) {
    lines += `<line x1="${c * 10}" y1="0" x2="${c * 10}" y2="${H}" stroke="${ROAD_GRID}" stroke-width="${c === 0 || c === cols ? 0 : 0.55}"/>`;
  }
  for (let r = 0; r <= 6; r++) {
    lines += `<line x1="0" y1="${r * 10}" x2="${W}" y2="${r * 10}" stroke="${ROAD_GRID}" stroke-width="${r === 0 || r === 6 ? 0 : 0.55}"/>`;
  }
  return `<rect x="0" y="0" width="${W}" height="${H}" fill="${ROAD_BG}"/>${lines}${extraDefs}`;
}

/**
 * Bead Plate (원판 출목표) SVG — solid blue P / red B / green T discs with tiny
 * corner pair dots. Shows the newest `cols` columns of the 6-row grid.
 */
export function beadPlateSVG(bead, { cols = 20 } = {}) {
  const vis = Math.max(1, cols);
  const startCol = Math.max(0, (bead.cols || 0) - vis);
  let marks = '';
  for (const cell of bead.cells || []) {
    if (cell.col < startCol) continue;
    const cx = (cell.col - startCol) * 10 + 5;
    const cy = cell.row * 10 + 5;
    const col = cell.type === 'P' ? ROAD_P : cell.type === 'B' ? ROAD_B : ROAD_T;
    const letter = cell.type;
    marks += `<circle cx="${cx}" cy="${cy}" r="4.15" fill="${col}"/>`;
    marks += `<circle cx="${cx - 1.15}" cy="${cy - 1.3}" r="1.5" fill="#fff" opacity="0.28"/>`;
    marks += `<text x="${cx}" y="${cy + 1.72}" text-anchor="middle" font-family="Arial, sans-serif" font-weight="800" font-size="5" fill="#fff" opacity="0.95">${letter}</text>`;
    if (cell.pPair) marks += `<circle cx="${cx + 3.3}" cy="${cy - 3.3}" r="1.15" fill="#1c56c8" stroke="#fff" stroke-width="0.5"/>`;
    if (cell.bPair) marks += `<circle cx="${cx - 3.3}" cy="${cy - 3.3}" r="1.15" fill="#e02b25" stroke="#fff" stroke-width="0.5"/>`;
  }
  return `<svg class="road-svg" viewBox="0 0 ${vis * 10} 60" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${roadFrame(vis)}${marks}</svg>`;
}

/**
 * Big Road (빅로드) SVG — white grid, hollow blue/red rings, green tie slash,
 * pair dots. Shows the newest `cols` columns.
 */
export function bigRoadSVG(road, { cols = 22 } = {}) {
  const vis = Math.max(1, cols);
  const startCol = Math.max(0, (road.cols || 0) - vis);
  let marks = '';
  for (const cell of road.cells || []) {
    if (cell.col < startCol) continue;
    const cx = (cell.col - startCol) * 10 + 5;
    const cy = cell.row * 10 + 5;
    if (cell.type === 'P' || cell.type === 'B' || cell.type === 'T') {
      const col = cell.type === 'P' ? ROAD_P : cell.type === 'B' ? ROAD_B : ROAD_T;
      marks += `<circle cx="${cx}" cy="${cy}" r="3.7" fill="${ROAD_BG}" stroke="${col}" stroke-width="1.5"/>`;
    }
    if (cell.ties > 0) {
      marks += `<line x1="${cx - 3.4}" y1="${cy + 3.4}" x2="${cx + 3.4}" y2="${cy - 3.4}" stroke="${ROAD_T}" stroke-width="1.5" stroke-linecap="round"/>`;
      if (cell.ties > 1) marks += `<line x1="${cx - 1.3}" y1="${cy + 4.1}" x2="${cx + 4.1}" y2="${cy - 1.3}" stroke="${ROAD_T}" stroke-width="1.1" stroke-linecap="round" opacity="0.9"/>`;
      if (cell.ties > 2) marks += `<text x="${cx + 4.3}" y="${cy + 4.5}" text-anchor="end" font-family="Arial, sans-serif" font-size="4.6" font-weight="800" fill="${ROAD_T}">${cell.ties}</text>`;
    }
    if (cell.pPair) marks += `<circle cx="${cx + 3.3}" cy="${cy - 3.3}" r="1.15" fill="#1c56c8"/>`;
    if (cell.bPair) marks += `<circle cx="${cx - 3.3}" cy="${cy - 3.3}" r="1.15" fill="#e02b25"/>`;
  }
  return `<svg class="road-svg" viewBox="0 0 ${vis * 10} 60" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${roadFrame(vis)}${marks}</svg>`;
}

/**
 * Derived road SVG. kind: 'bigEyeBoy' (hollow circle) · 'smallRoad' (solid
 * circle) · 'cockroachPig' (slash) — red/blue trend marks.
 */
export function derivedRoadSVG(road, { cols = 10, kind = 'bigEyeBoy', rows = 6 } = {}) {
  const vis = Math.max(1, cols);
  const startCol = Math.max(0, (road.cols || 0) - vis);
  const W = vis * 10;
  const H = rows * 10;
  let lines = '';
  for (let c = 0; c <= vis; c++) lines += `<line x1="${c * 10}" y1="0" x2="${c * 10}" y2="${H}" stroke="${ROAD_GRID}" stroke-width="${c === 0 || c === vis ? 0 : 0.55}"/>`;
  for (let r = 0; r <= rows; r++) lines += `<line x1="0" y1="${r * 10}" x2="${W}" y2="${r * 10}" stroke="${ROAD_GRID}" stroke-width="${r === 0 || r === rows ? 0 : 0.55}"/>`;
  let marks = '';
  for (const cell of road.cells || []) {
    if (cell.col < startCol) continue;
    const cx = (cell.col - startCol) * 10 + 5;
    const cy = cell.row * 10 + 5;
    const col = cell.color === 'R' ? ROAD_B : ROAD_P;
    if (kind === 'bigEyeBoy') {
      marks += `<circle cx="${cx}" cy="${cy}" r="3.3" fill="none" stroke="${col}" stroke-width="1.4"/>`;
    } else if (kind === 'smallRoad') {
      marks += `<circle cx="${cx}" cy="${cy}" r="3.2" fill="${col}"/>`;
    } else {
      marks += `<line x1="${cx - 3.2}" y1="${cy + 3.2}" x2="${cx + 3.2}" y2="${cy - 3.2}" stroke="${col}" stroke-width="1.7" stroke-linecap="round"/>`;
    }
  }
  return `<svg class="road-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect x="0" y="0" width="${W}" height="${H}" fill="${ROAD_BG}"/>${lines}${marks}</svg>`;
}

/* ------------------------------------------------------------- shapes --- */
/** Smooth superellipse path (squircle table silhouette). */
export function superellipsePath(cx, cy, a, b, n = 2.5, steps = 160) {
  const pts = [];
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const c = Math.cos(t);
    const s = Math.sin(t);
    const x = cx + a * Math.sign(c) * Math.pow(Math.abs(c), 2 / n);
    const y = cy + b * Math.sign(s) * Math.pow(Math.abs(s), 2 / n);
    pts.push(`${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return `M ${pts.join(' L ')} Z`;
}
