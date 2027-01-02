/* ============================================================================
 * REDMA RESORT · 바카라 v1 — engine.js
 * Pure, deterministic Punto Banco (Macau-style) 8-deck shoe engine.
 * No DOM, no timers, no globals — safe to run in browser, Web Worker or Node.
 *
 * Official rules implemented (Punto Banco / 8 decks = 416 cards):
 *   · Card values: A=1, 2-9 pip value, 10/J/Q/K=0. Hand total = sum mod 10.
 *   · Natural (8 or 9 on first two cards): no more cards are drawn.
 *   · Player: draws a 3rd card on 0-5, stands on 6-7.
 *   · Banker (official third-card table, applied to Banker's first-two total):
 *       0-2  → always draws
 *       3    → draws unless Player's 3rd card is an 8
 *       4    → draws if Player's 3rd card is 2-7
 *       5    → draws if Player's 3rd card is 4-7
 *       6    → draws if Player's 3rd card is 6-7
 *       7    → stands
 *     When Player stands (6-7), Banker draws on 0-5 and stands on 6-7.
 *   · Payouts (profit on stake): Player 1:1 · Banker 0.95:1 (5% commission,
 *     rounded down to whole 레드) · Tie 8:1 (Tie PUSHES Player/Banker bets) ·
 *     Player Pair 11:1 · Banker Pair 11:1 (pairs = first two cards of a side
 *     share the same rank; they settle independently, even on a natural/tie).
 * ========================================================================== */

export const SUITS = ['S', 'H', 'D', 'C'];
export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const NUM_DECKS = 8;
export const DECK_SIZE = 52;
export const SHOE_SIZE = NUM_DECKS * DECK_SIZE; // 416
export const CUT_CARD_OFFSET = 14; // cut card sits 14 cards from the end of the shoe
export const BET_SPOTS = ['player', 'banker', 'tie', 'playerPair', 'bankerPair'];
export const PAYOUT_RATIOS = Object.freeze({ player: 1, banker: 0.95, tie: 8, playerPair: 11, bankerPair: 11 });
export const MAX_SEATS = 6;
export const BIG_ROAD_ROWS = 6;

/* ------------------------------------------------------------------ RNG --- */
/** Mulberry32 — tiny deterministic PRNG. Same seed → same shoe, always. */
export function createRng(seed) {
  let a = (seed >>> 0) || 0x9e3779b9;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------- cards ----- */
export function makeCard(r, s) {
  return { r, s };
}

/** Baccarat value of a rank string or a card object (A=1, 2-9 face value, 10/J/Q/K=0). */
export function rankValue(rank) {
  if (rank === 'A') return 1;
  if (rank === '10' || rank === 'J' || rank === 'Q' || rank === 'K') return 0;
  const n = parseInt(rank, 10);
  return Number.isFinite(n) ? n : 0;
}

export function cardValue(card) {
  return rankValue(card.r);
}

/** Card total of a hand, modulo 10 (baccarat "point"). */
export function handTotal(cards) {
  let sum = 0;
  for (const c of cards) sum += cardValue(c);
  return sum % 10;
}

/** Pair = the first two cards of a hand have the same rank. */
export function isPair(cards) {
  return cards.length >= 2 && cards[0].r === cards[1].r;
}

/** Natural = 8 or 9 with the first two cards. */
export function isNatural(cards) {
  if (cards.length !== 2) return false;
  const t = handTotal(cards);
  return t === 8 || t === 9;
}

export function cardLabel(card) {
  const suit = { S: '♠', H: '♥', D: '♦', C: '♣' }[card.s] || card.s;
  return `${card.r}${suit}`;
}

/** v23 — suit glyph first (♠K · ♥9) for the JACKPOT MISSION plaque. */
export function cardGlyphLabel(card) {
  const suit = { S: '♠', H: '♥', D: '♦', C: '♣' }[card.s] || card.s;
  return `${suit}${card.r}`;
}

/* ----------------------------------------------- v23 JACKPOT MISSION ---- */
/**
 * v23 — REDMA JACKPOT MISSION ×10
 *   · 5~10판마다 랜덤 1번 발동 (jackpotGap → 5..10).
 *   · 미션 카드는 정통 Natural 8 / Natural 9 를 이루는 실제 서로 다른 2장.
 *   · 유저가 PLAYER/BANKER 에 베팅해 이기고, 이긴 쪽 첫 두 장이 미션 카드 2장과
 *     숫자+무늬 완전 일치(순서 무관)하면 그 승리 베팅금 × 10 보너스.
 */
export const JACKPOT_MULTIPLIER = 10;
export const JACKPOT_MIN_GAP = 5;
export const JACKPOT_MAX_GAP = 10;

/** Round gap until the next mission: 5..10 rounds inclusive. */
export function jackpotGap(rng = Math.random) {
  const span = JACKPOT_MAX_GAP - JACKPOT_MIN_GAP + 1;
  const n = Math.floor((Number(rng()) || 0) * span);
  return JACKPOT_MIN_GAP + Math.max(0, Math.min(span - 1, n));
}

let _jackpotPairs = null;
/** All distinct 2-card pairs (one 52-card deck) whose baccarat values total Natural 8 or 9. */
export function jackpotNaturalPairs() {
  if (_jackpotPairs) return _jackpotPairs;
  const deck = [];
  for (const s of SUITS) for (const r of RANKS) deck.push({ r, s });
  const out = [];
  for (let i = 0; i < deck.length; i++) {
    for (let j = i + 1; j < deck.length; j++) {
      const t = (rankValue(deck[i].r) + rankValue(deck[j].r)) % 10;
      if (t === 8 || t === 9) out.push([deck[i], deck[j]]);
    }
  }
  _jackpotPairs = out;
  return out;
}

/** Random mission pair — two real, distinct cards forming a Natural 8 or Natural 9. */
export function pickJackpotMissionCards(rng = Math.random) {
  const pairs = jackpotNaturalPairs();
  const idx = Math.max(0, Math.min(pairs.length - 1, Math.floor((Number(rng()) || 0) * pairs.length)));
  const [a, b] = pairs[idx];
  return [{ r: a.r, s: a.s }, { r: b.r, s: b.s }];
}

/** Exact rank + suit match of two two-card hands — order irrelevant ([A,B] == [B,A]). */
export function isJackpotMatch(cards, missionCards) {
  if (!Array.isArray(cards) || !Array.isArray(missionCards)) return false;
  if (cards.length < 2 || missionCards.length < 2) return false;
  const key = (c) => `${c.r}${c.s}`;
  const a = [key(cards[0]), key(cards[1])].sort().join('|');
  const b = [key(missionCards[0]), key(missionCards[1])].sort().join('|');
  return a === b;
}

/* ------------------------------------------------- third-card decisions --- */
/**
 * Player third-card rule (applied only when neither side has a natural).
 * Player draws on 0-5 and stands on 6-7.
 */
export function playerDraws(playerTotal) {
  return playerTotal <= 5;
}

/**
 * Banker third-card rule.
 * @param {number} bankerTotal      Banker's total on the first two cards (0-9).
 * @param {number|null} playerThird Player's third-card VALUE (0-9), or null when Player stood.
 */
export function bankerDraws(bankerTotal, playerThird) {
  if (playerThird === null || playerThird === undefined) {
    // Player stood on 6-7 → Banker draws on 0-5, stands on 6-7.
    return bankerTotal <= 5;
  }
  if (bankerTotal <= 2) return true;
  if (bankerTotal === 3) return playerThird !== 8;
  if (bankerTotal === 4) return playerThird >= 2 && playerThird <= 7;
  if (bankerTotal === 5) return playerThird >= 4 && playerThird <= 7;
  if (bankerTotal === 6) return playerThird === 6 || playerThird === 7;
  return false; // Banker 7 always stands
}

/* ------------------------------------------------------------- shoe ------ */
/**
 * 8-deck shoe with Fisher-Yates shuffle (deterministic for a given seed),
 * a cut card (CUT_CARD_OFFSET cards from the end) and auto-reshuffle.
 */
export class Shoe {
  constructor(seed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0) {
    this.seed = seed >>> 0;
    this.rng = createRng(this.seed);
    this.total = SHOE_SIZE;
    this.cards = [];
    this.pos = 0;
    this.shuffleCount = 0;
    this._build();
    this.shuffle();
  }

  _build() {
    const cards = [];
    for (let d = 0; d < NUM_DECKS; d++) {
      for (const s of SUITS) {
        for (const r of RANKS) cards.push({ r, s });
      }
    }
    this.cards = cards;
  }

  /** Fisher-Yates shuffle with the seeded RNG. Resets the draw pointer. */
  shuffle() {
    const arr = this.cards;
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    this.pos = 0;
    this.shuffleCount += 1;
  }

  get remaining() {
    return Math.max(0, this.cards.length - this.pos);
  }

  /** True once the cut card (14 cards from the end) has been reached. */
  get cutCardReached() {
    return this.remaining <= CUT_CARD_OFFSET;
  }

  /** Reshuffle up-front if the shoe cannot safely serve one more full round (max 6 cards). */
  ensure(minCards = 20) {
    if (this.remaining < minCards) this.shuffle();
  }

  draw() {
    if (this.pos >= this.cards.length) this.shuffle();
    return this.cards[this.pos++];
  }
}

/**
 * Test/demo helper: a shoe that deals exactly the given cards in order.
 * Accepts card objects or short strings like 'AS', '10H', 'KD'.
 */
export function createStackedShoe(cards) {
  const queue = cards.map((c) => (typeof c === 'string' ? parseCard(c) : { r: c.r, s: c.s }));
  const shoe = {
    seed: 0,
    total: queue.length,
    shuffleCount: 0,
    cards: queue,
    pos: 0,
    get remaining() {
      return queue.length - this.pos;
    },
    get cutCardReached() {
      return this.remaining <= CUT_CARD_OFFSET;
    },
    ensure() {},
    shuffle() {
      this.pos = 0;
    },
    draw() {
      if (this.pos >= queue.length) throw new Error('stacked shoe exhausted');
      return queue[this.pos++];
    },
  };
  return shoe;
}

/** 'AS' → {r:'A', s:'S'}; '10H' → {r:'10', s:'H'}. */
export function parseCard(str) {
  const s = str.slice(-1).toUpperCase();
  const r = str.slice(0, -1).toUpperCase();
  if (!SUITS.includes(s) || !RANKS.includes(r)) throw new Error(`bad card "${str}"`);
  return { r, s };
}

/* ------------------------------------------------------------- round ----- */
/**
 * Draw the initial four cards of a hand — P1, B1, P2, B2 — from the shoe.
 * Used by the opening hand: the cards are pre-dealt FACE-DOWN right after the
 * opening film morph, then completed later by completeRound() once the player
 * has placed a bet and opens them (zero re-dealing, same exact cards).
 */
export function drawOpeningHand(shoe) {
  // v26 — 8덱 컷카드(뒤에서 14장) 정통 규칙: remaining <= 14 가 되면 다음 판 시작 전에 새 슈로 셔플한다(state.js).
  //   ensure(20) 로는 remaining 15~19 에서 조용히 섞여 컷카드(LAST HAND) 안내와 어긋나므로 문턱을 14장으로 맞춘다.
  if (shoe && typeof shoe.ensure === 'function') shoe.ensure(CUT_CARD_OFFSET);

  const p1 = shoe.draw();
  const b1 = shoe.draw();
  const p2 = shoe.draw();
  const b2 = shoe.draw();

  return {
    playerCards: [p1, p2],
    bankerCards: [b1, b2],
    dealOrder: [
      { side: 'P', card: p1 },
      { side: 'B', card: b1 },
      { side: 'P', card: p2 },
      { side: 'B', card: b2 },
    ],
  };
}

/**
 * Complete a hand whose initial four cards were already drawn (drawOpeningHand):
 * applies natural / Player / Banker third-card rules strictly per official
 * Punto Banco and scores the hand. Only the 3rd card(s) are drawn from the shoe.
 */
export function completeRound(shoe, base) {
  const playerCards = base.playerCards.slice(0, 2);
  const bankerCards = base.bankerCards.slice(0, 2);
  const dealOrder = base.dealOrder.slice(0, 4);

  const playerPair = isPair(playerCards);
  const bankerPair = isPair(bankerCards);
  const natural = isNatural(playerCards) || isNatural(bankerCards);

  const playerInitial = handTotal(playerCards);
  const bankerInitial = handTotal(bankerCards);

  let playerThirdCard = null;
  let bankerThirdCard = null;

  if (!natural) {
    if (playerDraws(playerInitial)) {
      playerThirdCard = shoe.draw();
      playerCards.push(playerThirdCard);
      dealOrder.push({ side: 'P', card: playerThirdCard });
    }
    const thirdValue = playerThirdCard ? cardValue(playerThirdCard) : null;
    if (bankerDraws(bankerInitial, thirdValue)) {
      bankerThirdCard = shoe.draw();
      bankerCards.push(bankerThirdCard);
      dealOrder.push({ side: 'B', card: bankerThirdCard });
    }
  }

  const playerTotal = handTotal(playerCards);
  const bankerTotal = handTotal(bankerCards);
  const winner = playerTotal > bankerTotal ? 'player' : bankerTotal > playerTotal ? 'banker' : 'tie';

  return {
    playerCards,
    bankerCards,
    dealOrder,
    playerTotal,
    bankerTotal,
    winner,
    playerPair,
    bankerPair,
    natural,
    playerThirdCard,
    bankerThirdCard,
  };
}

/**
 * Play one complete Punto Banco round from a shoe.
 * Deal order is P1, B1, P2, B2, [P3], [B3] — returned in `dealOrder` so the
 * UI can animate the exact dealing sequence.
 */
export function playRound(shoe) {
  return completeRound(shoe, drawOpeningHand(shoe));
}

/* ------------------------------------------------------------ payouts ---- */
/** Banker commission: 0.95:1 paid on whole 레드 (fraction rounded down to the house). */
export function bankerProfit(stake) {
  return Math.floor((stake * 95) / 100 + 1e-9);
}

/**
 * Exact payout for every bet spot against a round result.
 * Bets are in whole 레드. Returns per-spot outcome/profit and totals:
 *   totals.staked   = total wagered
 *   totals.returned = total credited back to the player (stake + profit on win, stake on push)
 *   totals.profit   = returned - staked  (= net)
 */
export function calculatePayout(bets = {}, result) {
  const winner = result.winner;
  const spots = {};
  let staked = 0;
  let returned = 0;

  for (const spot of BET_SPOTS) {
    const stake = Math.max(0, Math.floor(Number(bets[spot]) || 0));
    staked += stake;
    let outcome = 'lose';
    let profit = 0;

    if (stake > 0) {
      if (spot === 'player') {
        if (winner === 'player') {
          outcome = 'win';
          profit = stake; // 1:1
        } else if (winner === 'tie') {
          outcome = 'push';
          profit = 0;
        }
      } else if (spot === 'banker') {
        if (winner === 'banker') {
          outcome = 'win';
          profit = bankerProfit(stake); // 0.95:1
        } else if (winner === 'tie') {
          outcome = 'push';
          profit = 0;
        }
      } else if (spot === 'tie') {
        if (winner === 'tie') {
          outcome = 'win';
          profit = stake * 8; // 8:1
        }
      } else if (spot === 'playerPair') {
        if (result.playerPair) {
          outcome = 'win';
          profit = stake * 11; // 11:1
        }
      } else if (spot === 'bankerPair') {
        if (result.bankerPair) {
          outcome = 'win';
          profit = stake * 11; // 11:1
        }
      }
    } else {
      outcome = 'none';
    }

    const payout = outcome === 'win' ? stake + profit : outcome === 'push' ? stake : 0;
    returned += payout;
    spots[spot] = { stake, outcome, profit, returned: payout, ratio: PAYOUT_RATIOS[spot] };
  }

  return {
    spots,
    totals: { staked, returned, profit: returned - staked, net: returned - staked },
  };
}

/* ----------------------------------------------------------- Big Road ---- */
/**
 * v20 — core Big Road layout (authentic Evolution / Macau coordinate rules):
 *   · Rows: 6. Columns represent streaks.
 *   · A new streak (colour switch) always starts at ROW 0 of the column right after
 *     the PREVIOUS streak's base (vertical) column — `prev.baseCol + 1` — NOT after the
 *     end of a dragon tail. If that row-0 cell is already occupied, it scans right.
 *   · Same colour continues DOWN the same column while the cell below is empty and
 *     the grid still has rows; when the bottom is reached OR the cell below is already
 *     occupied (another streak's dragon tail etc.), it turns RIGHT in place (same row)
 *     — the classic dragon tail — skipping any occupied cell to the right.
 *   · Ties do not break the run: they add a green slash to the last cell. A leading
 *     tie opens its own column.
 * Also returns the logical P/B streak lengths and one step per P/B round (used by
 * the derived roads). Pure — no DOM.
 */
function computeBigRoadCore(history = []) {
  const rows = BIG_ROAD_ROWS;
  const cells = [];
  const occupied = new Set(); // "col,row" — every drawn mark (incl. leading T)
  const pnbGrid = new Map(); // "col,row" → 'P'|'B' only (ties don't affect comparisons)
  const pnbStreaks = []; // { type, baseCol, len } logical run lengths
  const steps = [];
  let current = null; // current Big Road column: { type, baseCol, lastCol, lastRow, len }
  let lastCell = null;

  const pushCell = (col, row, type, round) => {
    const cell = {
      col,
      row,
      type,
      ties: 0,
      pPair: !!(round && round.playerPair),
      bPair: !!(round && round.bankerPair),
      seq: cells.length,
    };
    cells.push(cell);
    lastCell = cell;
    return cell;
  };

  for (const round of history || []) {
    const w = round && round.winner;
    if (w === 'tie') {
      if (lastCell) {
        lastCell.ties += 1;
      } else {
        // leading tie opens its own column at row 0 (first free column)
        let col = 0;
        while (occupied.has(`${col},0`)) col += 1;
        current = { type: 'T', baseCol: col, lastCol: col, lastRow: 0, len: 1 };
        const cell = pushCell(col, 0, 'T', round);
        cell.ties = 1;
        occupied.add(`${col},0`);
      }
      continue;
    }
    const type = w === 'player' ? 'P' : w === 'banker' ? 'B' : null;
    if (!type) continue;

    let col;
    let row;
    let startedCol = false;
    if (current && current.type === type) {
      // continue the current streak: straight down while the next cell is free,
      // otherwise (bottom row OR below already taken by a dragon tail) turn right in place
      const c = current.lastCol;
      const r = current.lastRow;
      if (r + 1 < rows && !occupied.has(`${c},${r + 1}`)) {
        col = c;
        row = r + 1;
      } else {
        col = c + 1;
        row = r;
        while (occupied.has(`${col},${row}`)) col += 1;
      }
      current.lastCol = col;
      current.lastRow = row;
      current.len += 1;
      pnbStreaks[pnbStreaks.length - 1].len = current.len;
    } else {
      // new streak → row 0 of the column right after the previous streak's base column
      let baseCol = current ? current.baseCol + 1 : 0;
      while (occupied.has(`${baseCol},0`)) baseCol += 1;
      col = baseCol;
      row = 0;
      startedCol = true;
      current = { type, baseCol, lastCol: col, lastRow: row, len: 1 };
      pnbStreaks.push({ type, baseCol, len: 1 });
    }
    occupied.add(`${col},${row}`);
    pnbGrid.set(`${col},${row}`, type);
    pushCell(col, row, type, round);
    steps.push({
      type,
      col,
      row,
      startedCol,
      streakIdx: pnbStreaks.length - 1,
      columns: pnbStreaks.map((c) => c.len),
      grid: new Map(pnbGrid),
    });
  }

  return { rows, cells, pnbStreaks, steps };
}

/**
 * Big Road (빅로드 / 출목표) builder — Macau / Evolution convention:
 *   · Player (P) and Banker (B) alternate columns; each column holds up to 6 rows.
 *   · Same result continues down the same column; when the column reaches the bottom
 *     row (or the cell below is already occupied by another column's dragon tail), the
 *     extra results bend RIGHT along the same row — the "dragon tail".
 *   · A new colour streak starts on ROW 0 of the column right after the previous
 *     streak's BASE (vertical) column — never after the end of its dragon tail.
 *   · Ties do not break the run: they add a green slash (ties count) to the last
 *     P/B cell. A tie before any P/B opens its own column with a 'T' cell.
 *   · Pair flags are attached to the cell of the round in which they occurred.
 *
 * @param {Array<{winner:'player'|'banker'|'tie', playerPair?:boolean, bankerPair?:boolean}>} history
 * @returns {{rows:number, cols:number, cells:Array<{col:number,row:number,type:'P'|'B'|'T',ties:number,pPair:boolean,bPair:boolean,seq:number}>}}
 */
export function buildBigRoad(history = []) {
  const core = computeBigRoadCore(history);
  let maxCol = -1;
  for (const c of core.cells) if (c.col > maxCol) maxCol = c.col;
  return { rows: core.rows, cols: maxCol + 1, cells: core.cells };
}

/* ----------------------------------------------------------- Bead Plate -- */
/**
 * Bead Plate (원판 출목표) builder — exact round-by-round history.
 *   · One cell per round, filled top → bottom, then left → right (6 rows).
 *   · Blue = Player, Red = Banker, Green = Tie. Pair flags ride on the cell.
 * @param {Array<{winner:string, playerPair?:boolean, bankerPair?:boolean}>} history
 * @returns {{rows:number, cols:number, cells:Array<{col:number,row:number,type:'P'|'B'|'T',pPair:boolean,bPair:boolean,seq:number}>}}
 */
export function buildBeadPlate(history = []) {
  const rows = BIG_ROAD_ROWS;
  const cells = [];
  (history || []).forEach((round, i) => {
    const w = round && round.winner;
    if (w !== 'player' && w !== 'banker' && w !== 'tie') return;
    cells.push({
      col: Math.floor(i / rows),
      row: i % rows,
      type: w === 'player' ? 'P' : w === 'banker' ? 'B' : 'T',
      pPair: !!round.playerPair,
      bPair: !!round.bankerPair,
      seq: i,
    });
  });
  const cols = cells.length ? cells[cells.length - 1].col + 1 : 0;
  return { rows, cols, cells };
}

/* ------------------------------------------------------- Derived Roads --- */
/**
 * The three "Chinese derived roads" (중국점 3종), computed authentically from
 * the Big Road structure, exactly as a Macau scoreboard draws them:
 *   · Big Eye Boy      (n = 1) — compares with the column 1 step back
 *   · Small Road       (n = 2) — compares with the column 2 steps back
 *   · Cockroach Pig    (n = 3) — compares with the column 3 steps back
 *
 * For each non-tie round (ties add nothing to derived roads):
 *   · If the round STARTS A NEW Big Road column: compare the depth (run length)
 *     of the two columns n steps apart ending just before the new column —
 *     same depth → red (trend repeats), different → blue (choppy).
 *   · If the round CONTINUES the current column: look n columns to the left at
 *     the same row, then at the cell directly above it. Same occupancy/type
 *     (both filled by the same side, or both blank) → red, otherwise → blue.
 * A derived road only starts once the Big Road has a marker at (column n+1,
 * row 2) or (column n+2, row 1) — the classic "first hand after the first
 * entry in column n+1" threshold. Marks are then placed on their own grid
 * with the same column → dragon-tail rules as the Big Road.
 *
 * @param {Array<{winner:string}>} history
 * @returns {{bigEyeBoy:object, smallRoad:object, cockroachPig:object}} each {rows, cols, cells:[{col,row,color:'R'|'B',seq}]}
 */
export const DERIVED_ROAD_DEFS = [
  { key: 'bigEyeBoy', n: 1, label: 'Big Eye Boy', ko: '빅아이보이' },
  { key: 'smallRoad', n: 2, label: 'Small Road', ko: '스몰로드' },
  { key: 'cockroachPig', n: 3, label: 'Cockroach Pig', ko: '코크로치' },
];

export function buildDerivedRoads(history = []) {
  const rows = BIG_ROAD_ROWS;
  // v20 — replay the AUTHENTIC Big Road layout (same core as buildBigRoad) so the
  // derived-road comparisons read the exact same grid the player sees. Ties add
  // nothing to derived roads (they are excluded from pnbGrid/steps).
  const core = computeBigRoadCore(history);
  const steps = core.steps;

  const out = {};
  for (const def of DERIVED_ROAD_DEFS) out[def.key] = emptyDerived(rows);

  for (let s = 0; s < steps.length; s++) {
    const st = steps[s];
    for (const def of DERIVED_ROAD_DEFS) {
      const n = def.n;
      // Start threshold: Big Road has a marker at (col n+1, row 2) or (col n+2, row 1)
      const ready = st.grid.has(`${n},1`) || st.grid.has(`${n + 1},0`);
      if (!ready) continue;

      let red;
      if (st.startedCol) {
        // compare depth of the two columns n apart before the new column
        const k = st.streakIdx;
        const a = k - 1;
        const b = k - 1 - n;
        if (a < 0 || b < 0) red = false;
        else red = st.columns[a] === st.columns[b];
      } else {
        // continue: compare the cell n columns left at this row with the cell above it
        const lc = st.col - n;
        const here = lc >= 0 ? st.grid.get(`${lc},${st.row}`) || null : null;
        const above = lc >= 0 ? st.grid.get(`${lc},${st.row - 1}`) || null : null;
        red = here === above;
      }
      placeDerived(out[def.key], red ? 'R' : 'B', rows);
    }
  }

  for (const def of DERIVED_ROAD_DEFS) {
    const rd = out[def.key];
    rd.cols = rd.usedMaxCol + 1;
    delete rd.usedMaxCol;
    delete rd.occupied;
  }
  return out;
}

function emptyDerived(rows) {
  return { rows, cols: 0, usedMaxCol: -1, current: null, occupied: new Set(), cells: [] };
}

/**
 * v20 — place a derived-road mark with the same authentic dragon-tail coordinates as
 * the Big Road: same colour goes down while the next cell is free (else turns right in
 * place), and a new colour streak starts at row 0 of `previous base column + 1`.
 */
function placeDerived(rd, color, rows) {
  let col;
  let row;
  if (rd.current && rd.current.color === color) {
    const c = rd.current.lastCol;
    const r = rd.current.lastRow;
    if (r + 1 < rows && !rd.occupied.has(`${c},${r + 1}`)) {
      col = c;
      row = r + 1;
    } else {
      col = c + 1;
      row = r;
      while (rd.occupied.has(`${col},${row}`)) col += 1;
    }
    rd.current.lastCol = col;
    rd.current.lastRow = row;
    rd.current.len += 1;
  } else {
    let baseCol = rd.current ? rd.current.baseCol + 1 : 0;
    while (rd.occupied.has(`${baseCol},0`)) baseCol += 1;
    col = baseCol;
    row = 0;
    rd.current = { color, baseCol, lastCol: col, lastRow: row, len: 1 };
  }
  rd.occupied.add(`${col},${row}`);
  if (col > rd.usedMaxCol) rd.usedMaxCol = col;
  rd.cells.push({ col, row, color, seq: rd.cells.length });
}

/* ------------------------------------------------------------ helpers ---- */
/** 1000000 → "1,000,000" */
export function formatRed(n) {
  const v = Math.round(Number(n) || 0);
  return v.toLocaleString('en-US');
}

/** 1000 → "1K", 5000 → "5K", 10000 → "10K", 50000 → "50K", 100000 → "100K" */
export function shortRed(n) {
  const v = Math.round(Number(n) || 0);
  if (v >= 1000000) {
    const m = v / 1000000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)}M`;
  }
  if (v >= 1000) {
    const k = v / 1000;
    return `${Number.isInteger(k) ? k : k.toFixed(1)}K`;
  }
  return String(v);
}
