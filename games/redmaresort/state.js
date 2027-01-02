/* ============================================================================
 * REDMA RESORT · 바카라 v1 — state.js
 * Multiplayer-ready table state + transport architecture.
 *
 *   UI (app.js)  ──sendAction(action)──▶  TransportAdapter  ──▶  Table state
 *   UI (app.js)  ◀──subscribe(listener)──  TransportAdapter  ◀── snapshot
 *
 * Two adapters implement the same interface:
 *   · LocalTableAdapter     — runs the whole table in this browser (1P solo or
 *                             2P local multi-seat, up to MAX_SEATS = 6 tomorrow).
 *   · RealtimeAdapterStub   — documented stub ready for a future Supabase
 *                             Realtime channel; no UI code has to change.
 *
 * UI code never touches the shoe or the payout math directly — it only reads
 * snapshots and sends actions. That keeps a networked table a drop-in swap.
 * ========================================================================== */

import {
  Shoe,
  playRound,
  drawOpeningHand,
  completeRound,
  calculatePayout,
  buildBigRoad,
  BET_SPOTS,
  PAYOUT_RATIOS,
  SHOE_SIZE,
  CUT_CARD_OFFSET,
  MAX_SEATS,
  createRng,
  RANKS,
  SUITS,
  parseCard,
  JACKPOT_MULTIPLIER,
  jackpotGap,
  pickJackpotMissionCards,
  isJackpotMatch,
} from './engine.js?v=27';

// v22 — 새 저장 키: 구 v1 저장값(큰 테스트 잔액)과 충돌 없이 깔끔하게 100,000 레드로 시작.
export const STORAGE_KEY = 'redmaresort_baccarat_v22';
// v22 — 초기 지급 100,000 레드 · 보유 레드가 최소 칩(1,000) 미만일 때만 100,000으로 리필.
export const START_BALANCE = 100_000;
export const REFILL_TARGET = 100_000;
export const REFILL_MIN_BALANCE = 1_000; // = 최소 칩 1K: 보유 레드 1,000 미만일 때만 리필
export const MAX_BALANCE = 9_000_000_000;
// v22 — 칩 5종: 1K · 5K · 10K · 50K · 100K (최소 베팅 = 1,000)
export const CHIPS = [1_000, 5_000, 10_000, 50_000, 100_000];
export const MIN_CHIP = CHIPS[0];
export { BET_SPOTS, MAX_SEATS, SHOE_SIZE, CUT_CARD_OFFSET, PAYOUT_RATIOS };

/** Six seat templates — today only the first two are used (션박 · 게스트). */
export const SEAT_ROSTER = [
  { id: 'seat1', name: '션박', color: '#3B82F6' },
  { id: 'seat2', name: '게스트', color: '#E5484D' },
  { id: 'seat3', name: '3번 석', color: '#EAB308' },
  { id: 'seat4', name: '4번 석', color: '#22C55E' },
  { id: 'seat5', name: '5번 석', color: '#A855F7' },
  { id: 'seat6', name: '6번 석', color: '#F97316' },
];

export function emptyBets() {
  return { player: 0, banker: 0, tie: 0, playerPair: 0, bankerPair: 0 };
}

export function totalOf(bets) {
  let t = 0;
  for (const k of BET_SPOTS) t += Math.max(0, Number(bets && bets[k]) || 0);
  return t;
}

/* ==========================================================================
 * v23 — JACKPOT MISSION ×10 helpers
 * ========================================================================== */
/** Accept [{r,s},{r,s}] or ['KS','9H'] → two valid, DISTINCT cards (or null). */
export function normalizeJackpotCards(input) {
  if (!Array.isArray(input) || input.length !== 2) return null;
  const out = [];
  for (const raw of input) {
    let c = null;
    if (typeof raw === 'string') {
      try { c = parseCard(raw); } catch (_e) { c = null; }
    } else if (raw && typeof raw === 'object' && RANKS.includes(raw.r) && SUITS.includes(raw.s)) {
      c = { r: raw.r, s: raw.s };
    }
    if (!c) return null;
    out.push(c);
  }
  if (out[0].r === out[1].r && out[0].s === out[1].s) return null;
  return out;
}

/**
 * v23 — settle a round that carried a JACKPOT MISSION.
 *   win = the player's bet on the WINNING side (player/banker main spot) was a win,
 *         AND the winner's first two cards equal the mission pair (rank+suit, any order).
 *   bonus = that winning stake × multiplier (10).
 * Pure — reads round.payouts (per seat, same order as seats).
 */
export function evaluateJackpot(round, mission) {
  if (!round || !mission || !Array.isArray(mission.cards) || mission.cards.length < 2) return null;
  const mult = Math.max(1, Math.floor(Number(mission.multiplier) || JACKPOT_MULTIPLIER));
  const side = round.winner === 'player' ? 'player' : round.winner === 'banker' ? 'banker' : null;
  const winCards = side === 'player' ? (round.playerCards || []).slice(0, 2) : side === 'banker' ? (round.bankerCards || []).slice(0, 2) : null;
  const exact = !!side && isJackpotMatch(winCards, mission.cards);
  const winners = [];
  if (exact) {
    (round.payouts || []).forEach((pay, i) => {
      const sp = pay && pay.spots && pay.spots[side];
      if (sp && sp.outcome === 'win' && sp.stake > 0) {
        winners.push({ seatIndex: i, seatId: pay.seatId, stake: sp.stake, bonus: sp.stake * mult });
      }
    });
  }
  return {
    hit: winners.length > 0,
    exact,
    winner: round.winner,
    cards: mission.cards.map((c) => ({ r: c.r, s: c.s })),
    multiplier: mult,
    winners,
    bonusTotal: winners.reduce((sum, w) => sum + w.bonus, 0),
  };
}

function createSeat(index) {
  const tpl = SEAT_ROSTER[index] || { id: `seat${index + 1}`, name: `${index + 1}번 석`, color: '#94A3B8' };
  return {
    id: tpl.id,
    name: tpl.name,
    color: tpl.color,
    balance: START_BALANCE,
    bets: emptyBets(),
    lastBets: emptyBets(),
    payout: 0,
    net: 0,
  };
}

function cloneBets(b) {
  return { ...emptyBets(), ...(b || {}) };
}

function safeInt(v, min, max) {
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

/* ==========================================================================
 * TransportAdapter interface
 * ========================================================================== */
export class TransportAdapter {
  /** @param {object} action @returns {{ok:boolean, reason?:string}} */
  sendAction(_action) {
    throw new Error('sendAction() not implemented');
  }
  /** @param {(snapshot:object)=>void} listener @returns {()=>void} unsubscribe */
  subscribe(_listener) {
    throw new Error('subscribe() not implemented');
  }
}

/* ==========================================================================
 * LocalTableAdapter — local table authority (1P solo + 2P local multi-seat)
 * ========================================================================== */
export class LocalTableAdapter extends TransportAdapter {
  /**
   * @param {{storage?: Storage|null, seed?: number|null}} [opts]
   */
  constructor({ storage = null, seed = null } = {}) {
    super();
    this.storage = storage;
    this.listeners = new Set();
    this.seed = seed;
    this.shoe = new Shoe(seed == null ? undefined : seed >>> 0);
    // v23 — mission schedule / mission cards own deterministic RNG (kept apart from the shoe shuffle)
    this.missionRng = createRng(
      seed == null
        ? (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0
        : (seed ^ 0x51ed270b) >>> 0
    );
    this._seats = SEAT_ROSTER.map((_, i) => createSeat(i));
    this.state = {
      mode: 1, // active seats: 1 = solo (션박), 2 = 션박 + 게스트; expandable to MAX_SEATS
      activeSeat: 0,
      phase: 'betting', // 'betting' | 'dealing' | 'squeeze'
      roundNo: 0,
      roundSeq: 0,
      selectedChip: CHIPS[0],
      round: null,
      lastResult: null,
      history: [],
      shoeReshuffled: false,
      // v23 — JACKPOT MISSION ×10 : nextRound = roundNo that will carry the next mission (5~10판마다)
      jackpot: { nextRound: null, pending: null, current: null, lastResult: null },
    };
    this._restore();
    this._initJackpot();
  }

  /* v23 — keep the 5~10 round mission schedule sane (fresh start / restore / reset). */
  _initJackpot() {
    const jp = this.state.jackpot;
    const n = Number(jp.nextRound);
    if (!Number.isFinite(n) || n <= this.state.roundNo) {
      jp.nextRound = this.state.roundNo + jackpotGap(this.missionRng);
    }
  }

  /* ------------------------------------------------------------------------
   * v27 — 1인 지갑 ↔ 온라인 2인 방 '단일 지갑' (보유 레드 100% 연속성)
   *   · 1인 지갑 = 1번 석(seat1 · 기기 주인 좌석) — 미확정 베팅까지 포함한 실제 보유 레드.
   *   · 온라인 방 입장 시 이 금액을 그대로 방 좌석 초기 잔액으로 가져가고,
   *     정산·퇴장 시 최신 잔액을 그대로 1인 지갑(localStorage)에 기록한다.
   * ---------------------------------------------------------------------- */
  /** 1번 석의 실제 보유 레드 = 잔액 + 미확정 베팅 (온라인 방에 들고 갈 금액) */
  getWalletBalance() {
    const seat = this._seats[0];
    return seat.balance + totalOf(seat.bets);
  }
  /** 온라인 방에 들어가기 전: 1번 석의 미확정 베팅을 환불하고 실제 보유 레드를 반환 */
  withdrawWallet() {
    const seat = this._seats[0];
    const pending = totalOf(seat.bets);
    if (pending > 0) {
      seat.balance += pending;
      seat.bets = emptyBets();
      this._save();
    }
    return seat.balance;
  }
  /** 최신 보유 레드를 1인 지갑에 즉시 기록(localStorage 저장) — 온라인 정산·퇴장 시 사용. 변화 없으면 저장 안 함 */
  setWalletBalance(balance) {
    const seat = this._seats[0];
    const n = Math.floor(Number(balance));
    if (!Number.isFinite(n) || n < 0) return false;
    const next = Math.min(MAX_BALANCE, n);
    const pending = totalOf(seat.bets);
    if (seat.balance === next && pending === 0) return false;
    seat.balance = next;
    if (pending > 0) seat.bets = emptyBets();
    this._save();
    return true;
  }
  /** 지정한 좌석의 잔액을 직접 지정 (온라인 방 좌석 초기 잔액 = 각자 1인 지갑) */
  setSeatBalance(index, balance, { save = true, clearBets = false } = {}) {
    const seat = this._seats[index];
    const n = Math.floor(Number(balance));
    if (!seat || !Number.isFinite(n) || n < 0) return false;
    seat.balance = Math.min(MAX_BALANCE, n);
    if (clearBets) seat.bets = emptyBets();
    if (save) this._save();
    return true;
  }
  /** 지정한 좌석의 미확정 베팅을 환불한다 (온라인 게스트 퇴장 시) — 환불한 금액 반환 */
  refundSeatBets(index) {
    const seat = this._seats[index];
    if (!seat) return 0;
    const pending = totalOf(seat.bets);
    if (pending <= 0) return 0;
    seat.balance += pending;
    seat.bets = emptyBets();
    this._save();
    return pending;
  }

  /* ---------------------------------------------------------- snapshots -- */
  getSnapshot() {
    const st = this.state;
    const seats = this._seats.slice(0, st.mode).map((s) => ({
      id: s.id,
      name: s.name,
      color: s.color,
      balance: s.balance,
      bets: cloneBets(s.bets),
      lastBets: cloneBets(s.lastBets),
      totalBet: totalOf(s.bets),
      payout: s.payout,
      net: s.net,
    }));
    return {
      mode: st.mode,
      maxSeats: MAX_SEATS,
      activeSeat: st.activeSeat,
      phase: st.phase,
      roundNo: st.roundNo,
      roundSeq: st.roundSeq,
      selectedChip: st.selectedChip,
      chips: CHIPS.slice(),
      seats,
      round: st.round,
      lastResult: st.lastResult,
      history: st.history,
      jackpot: {
        nextRound: st.jackpot.nextRound,
        pending: st.jackpot.pending ? st.jackpot.pending.map((c) => ({ r: c.r, s: c.s })) : null,
        current: st.jackpot.current
          ? {
              roundNo: st.jackpot.current.roundNo,
              cards: st.jackpot.current.cards.map((c) => ({ r: c.r, s: c.s })),
              multiplier: st.jackpot.current.multiplier,
            }
          : null,
      },
      shoe: {
        remaining: this.shoe.remaining,
        total: this.shoe.total,
        reshuffled: st.shoeReshuffled,
        // v26 — 컷카드(뒤에서 14장) 도달 여부 · 이번 판이 LAST HAND 인지
        cutCard: this.shoe.remaining <= CUT_CARD_OFFSET,
        lastHand: !!(st.round && st.round.lastHand),
      },
    };
  }

  subscribe(listener) {
    this.listeners.add(listener);
    try {
      listener(this.getSnapshot());
    } catch (e) {
      console.error(err(e));
    }
    return () => this.listeners.delete(listener);
  }

  _emit() {
    const snap = this.getSnapshot();
    for (const l of this.listeners) {
      try {
        l(snap);
      } catch (e) {
        console.error(err(e));
      }
    }
  }

  /* ------------------------------------------------------------ actions -- */
  sendAction(action = {}) {
    let res = { ok: false, reason: 'unknown-action' };
    const st = this.state;

    switch (action.type) {
      /* ---- betting phase controls ---- */
      case 'SELECT_CHIP': {
        if (!CHIPS.includes(action.amount)) {
          res = { ok: false, reason: 'bad-chip' };
        } else {
          st.selectedChip = action.amount;
          res = { ok: true };
        }
        break;
      }

      case 'SET_MODE': {
        const mode = action.mode === 2 ? 2 : 1;
        if (st.phase !== 'betting') {
          res = { ok: false, reason: 'busy' };
        } else if (mode > MAX_SEATS) {
          res = { ok: false, reason: 'max-seats' };
        } else {
          st.mode = mode;
          // Seats leaving the table get their pending bets refunded.
          for (let i = mode; i < MAX_SEATS; i++) {
            const seat = this._seats[i];
            const pending = totalOf(seat.bets);
            if (pending > 0) {
              seat.balance += pending;
              seat.bets = emptyBets();
            }
          }
          if (st.activeSeat >= mode) st.activeSeat = 0;
          this._save();
          res = { ok: true };
        }
        break;
      }

      case 'SELECT_SEAT': {
        const idx = safeInt(action.index, 0, st.mode - 1);
        st.activeSeat = idx;
        res = { ok: true };
        break;
      }

      case 'PLACE_BET': {
        if (st.phase !== 'betting') {
          res = { ok: false, reason: 'busy' };
          break;
        }
        if (!BET_SPOTS.includes(action.bet)) {
          res = { ok: false, reason: 'bad-spot' };
          break;
        }
        const amount = CHIPS.includes(action.amount) ? action.amount : st.selectedChip;
        const seat = this._seats[st.activeSeat];
        if (seat.balance < amount) {
          res = { ok: false, reason: 'insufficient' };
          break;
        }
        seat.balance -= amount;
        seat.bets[action.bet] += amount;
        res = { ok: true, amount };
        break;
      }

      case 'CLEAR_BETS': {
        if (st.phase !== 'betting') {
          res = { ok: false, reason: 'busy' };
          break;
        }
        const seat = this._seats[st.activeSeat];
        const refund = totalOf(seat.bets);
        if (refund <= 0) {
          res = { ok: false, reason: 'nobets' };
          break;
        }
        seat.balance += refund;
        seat.bets = emptyBets();
        res = { ok: true, refunded: refund };
        break;
      }

      case 'REBET': {
        if (st.phase !== 'betting') {
          res = { ok: false, reason: 'busy' };
          break;
        }
        const seat = this._seats[st.activeSeat];
        const lb = seat.lastBets;
        const total = totalOf(lb);
        if (total <= 0) {
          res = { ok: false, reason: 'nobets' };
          break;
        }
        if (seat.balance < total) {
          res = { ok: false, reason: 'insufficient' };
          break;
        }
        seat.balance -= total;
        for (const k of BET_SPOTS) seat.bets[k] += Math.max(0, lb[k] || 0);
        res = { ok: true, amount: total };
        break;
      }

      /* ---- dealing ---- */
      // Opening hand (v3): pre-deal P1, B1, P2, B2 FACE-DOWN right after the
      // opening film morph. The round stays in 'betting' phase so the player
      // can place bets on these exact cards; DEAL then completes it (3rd-card
      // rules + payouts) without drawing the first four again.
      case 'DEAL_OPENING': {
        if (st.phase !== 'betting') {
          res = { ok: false, reason: 'busy' };
          break;
        }
        if (st.round != null) {
          res = { ok: false, reason: 'round-exists' };
          break;
        }
        // v26 — 정통 컷카드(LAST HAND): 컷카드 판이 정산된 뒤 다음 판을 시작할 때
        //   새 8덱(416장)으로 자동 셔플하고 출목표·판수(P/B/T)·R(라운드 번호)·미션 예약을 초기화한다.
        let newShoe = false;
        if (this.shoe.remaining <= CUT_CARD_OFFSET) {
          this.shoe.shuffle();
          st.history = [];
          st.roundNo = 0;
          // 미션 예약(pending)은 훅으로 강제 예약된 경우에만 존재 → 새 슈에서도 유지
          const keepPending = st.jackpot.pending;
          const keepNext = Number.isFinite(Number(st.jackpot.nextRound)) ? Math.max(1, Math.floor(Number(st.jackpot.nextRound))) : null;
          st.jackpot = { nextRound: null, pending: null, current: null, lastResult: null };
          if (keepPending) {
            st.jackpot.pending = keepPending;
            st.jackpot.nextRound = keepNext || 1;
          }
          this._initJackpot();
          newShoe = true;
        }
        const base = drawOpeningHand(this.shoe);
        st.roundSeq += 1;
        const roundNo = st.roundNo + 1;
        // v23 — JACKPOT MISSION ×10 trigger: 5~10판마다 랜덤 1번, 직전 판이 끝난 직후 → 다음 판 시작 전
        let mission = null;
        if (!Number.isFinite(Number(st.jackpot.nextRound)) || roundNo >= st.jackpot.nextRound) {
          const cards = st.jackpot.pending || pickJackpotMissionCards(this.missionRng);
          st.jackpot.pending = null;
          mission = { cards, multiplier: JACKPOT_MULTIPLIER };
          st.jackpot.current = { roundNo, cards, multiplier: JACKPOT_MULTIPLIER };
          st.jackpot.nextRound = roundNo + jackpotGap(this.missionRng);
        }
        st.round = {
          id: st.roundSeq,
          roundNo,
          playerCards: base.playerCards,
          bankerCards: base.bankerCards,
          dealOrder: base.dealOrder,
          playerTotal: null,
          bankerTotal: null,
          winner: null,
          playerPair: false,
          bankerPair: false,
          natural: false,
          hasPlayerThird: false,
          hasBankerThird: false,
          predealt: true,
          resolved: false,
          payouts: [],
          mission,
          // v26 — 이번 판의 오프닝 4장을 딜한 뒤 남은 카드가 컷카드(14장) 이하이면 이번 판이 LAST HAND
          lastHand: this.shoe.remaining <= CUT_CARD_OFFSET,
          shoeRemainingAfter: this.shoe.remaining,
        };
        st.shoeReshuffled = newShoe;
        res = { ok: true, reshuffled: newShoe };
        break;
      }

      /* ---- v26 컷카드(LAST HAND) 검증/시연용 훅 — UI 버튼 없음 ---- */
      case 'SET_SHOE_REMAINING': {
        const n = safeInt(action.remaining, 0, this.shoe.total);
        this.shoe.pos = Math.max(0, this.shoe.cards.length - n);
        if (st.round && !st.round.resolved && n <= CUT_CARD_OFFSET) st.round.lastHand = true;
        res = { ok: true, remaining: this.shoe.remaining, lastHand: !!(st.round && st.round.lastHand) };
        break;
      }

      case 'DEAL': {
        if (st.phase !== 'betting') {
          res = { ok: false, reason: 'busy' };
          break;
        }
        const anyBet = this._seats.slice(0, st.mode).some((s) => totalOf(s.bets) > 0);
        if (!anyBet) {
          res = { ok: false, reason: 'nobets' };
          break;
        }
        const pendingOpen = !!(st.round && st.round.predealt && !st.round.resolved);
        let outcome;
        let round;
        if (pendingOpen) {
          // Complete the already-dealt opening hand: only the 3rd card(s) are drawn.
          outcome = completeRound(this.shoe, {
            playerCards: st.round.playerCards,
            bankerCards: st.round.bankerCards,
            dealOrder: st.round.dealOrder,
          });
          round = st.round;
        } else {
          outcome = playRound(this.shoe);
          st.roundSeq += 1;
          round = {
            id: st.roundSeq,
            roundNo: st.roundNo + 1,
            predealt: false,
          };
          st.round = round;
        }
        const payouts = this._seats.slice(0, st.mode).map((seat) => {
          const p = calculatePayout(seat.bets, outcome);
          return {
            seatId: seat.id,
            staked: p.totals.staked,
            returned: p.totals.returned,
            net: p.totals.net,
            spots: p.spots,
          };
        });
        for (let i = 0; i < st.mode; i++) {
          this._seats[i].payout = 0;
          this._seats[i].net = 0;
        }
        round.playerCards = outcome.playerCards;
        round.bankerCards = outcome.bankerCards;
        round.dealOrder = outcome.dealOrder;
        round.playerTotal = outcome.playerTotal;
        round.bankerTotal = outcome.bankerTotal;
        round.winner = outcome.winner;
        round.playerPair = outcome.playerPair;
        round.bankerPair = outcome.bankerPair;
        round.natural = outcome.natural;
        round.hasPlayerThird = !!outcome.playerThirdCard;
        round.hasBankerThird = !!outcome.bankerThirdCard;
        round.resolved = true;
        round.payouts = payouts;
        // v26 — 3번째 카드까지 딜한 뒤 컷카드(14장)에 닿았으면 이번 판이 LAST HAND
        round.lastHand = !!round.lastHand || this.shoe.remaining <= CUT_CARD_OFFSET;
        round.shoeRemainingAfter = this.shoe.remaining;
        st.phase = 'dealing';
        st.shoeReshuffled = false;
        res = { ok: true };
        break;
      }

      // v8 — 20s betting timer expired with zero bets: discard the face-down
      // hand cleanly (no balance / roadmap change) so the next hand is dealt.
      case 'SKIP_ROUND': {
        if (st.phase !== 'betting' || !st.round || !st.round.predealt || st.round.resolved) {
          res = { ok: false, reason: 'no-round' };
          break;
        }
        st.round = null;
        st.jackpot.current = null;
        res = { ok: true };
        break;
      }

      case 'BEGIN_SQUEEZE': {
        if (st.phase !== 'dealing') {
          res = { ok: false, reason: 'not-dealing' };
          break;
        }
        st.phase = 'squeeze';
        res = { ok: true };
        break;
      }

      case 'SETTLE': {
        if (st.phase !== 'dealing' && st.phase !== 'squeeze') {
          res = { ok: false, reason: 'not-dealing' };
          break;
        }
        const round = st.round;
        // v23 — JACKPOT MISSION ×10 : exact match of the winner's first two cards → stake × 10 bonus
        const jp = evaluateJackpot(round, round.mission || null);
        for (let i = 0; i < st.mode; i++) {
          const seat = this._seats[i];
          const pay = round.payouts[i];
          if (pay) {
            seat.balance += pay.returned;
            seat.payout = pay.returned;
            seat.net = pay.net;
          }
          seat.lastBets = cloneBets(seat.bets);
          seat.bets = emptyBets();
        }
        if (jp && jp.hit) {
          for (const w of jp.winners) {
            const seat = this._seats[w.seatIndex];
            if (seat) seat.balance += w.bonus;
          }
        }
        st.history.push({
          winner: round.winner,
          playerPair: round.playerPair,
          bankerPair: round.bankerPair,
          playerTotal: round.playerTotal,
          bankerTotal: round.bankerTotal,
          roundNo: round.roundNo,
        });
        if (st.history.length > 600) st.history = st.history.slice(-600);
        st.roundNo += 1;
        st.lastResult = {
          roundNo: round.roundNo,
          winner: round.winner,
          playerTotal: round.playerTotal,
          bankerTotal: round.bankerTotal,
          playerPair: round.playerPair,
          bankerPair: round.bankerPair,
          natural: round.natural,
          payouts: round.payouts.map((p) => ({ ...p })),
          jackpot: jp,
        };
        st.jackpot.current = null;
        st.jackpot.lastResult = jp;
        st.phase = 'betting';
        // v7 — the finished hand leaves the table; the next round is dealt fresh
        // (DEAL_OPENING pre-deals 4 face-down cards for the next betting round).
        st.round = null;

        // v26 — 컷카드(LAST HAND) 판은 여기서 바로 섞지 않는다: 정산·결과 배너·출목표까지 그대로 보여 주고,
        //   다음 판 시작(DEAL_OPENING) 때 새 8덱(416장)으로 자동 셔플 + 출목표·판수·P/B/T·R 초기화.
        st.shoeReshuffled = false;
        this._save();
        res = { ok: true, reshuffled: false, lastHand: !!round.lastHand };
        break;
      }

      /* ---- v23 JACKPOT MISSION ×10 (검증/시연용 훅 포함) ---- */
      case 'FORCE_JACKPOT_MISSION': {
        // test/demo hook: attach a mission to the CURRENT pre-dealt round, or queue it for the next dealt round.
        let forced = null;
        if (action.cards !== undefined && action.cards !== null) {
          forced = normalizeJackpotCards(action.cards);
          if (!forced) {
            res = { ok: false, reason: 'bad-cards' };
            break;
          }
        }
        const cards = forced || pickJackpotMissionCards(this.missionRng);
        const round = st.round;
        if (round && round.predealt && !round.resolved && st.phase === 'betting') {
          const mission = { cards, multiplier: JACKPOT_MULTIPLIER };
          round.mission = mission;
          st.jackpot.current = { roundNo: round.roundNo, cards, multiplier: JACKPOT_MULTIPLIER };
          st.jackpot.pending = null;
          st.jackpot.nextRound = round.roundNo + jackpotGap(this.missionRng);
          res = { ok: true, mode: 'current', roundNo: round.roundNo, cards, mission };
        } else {
          st.jackpot.pending = cards;
          st.jackpot.nextRound = st.roundNo + 1;
          res = { ok: true, mode: 'next', nextRound: st.jackpot.nextRound, cards };
        }
        break;
      }

      case 'SET_JACKPOT_MISSION': {
        // force-set the mission cards for the NEXT dealt round (no immediate announcement).
        const cards = action.cards == null ? null : normalizeJackpotCards(action.cards);
        if (action.cards != null && !cards) {
          res = { ok: false, reason: 'bad-cards' };
          break;
        }
        st.jackpot.pending = cards;
        st.jackpot.nextRound = st.roundNo + 1;
        res = { ok: true, nextRound: st.jackpot.nextRound, cards };
        break;
      }

      case 'SET_JACKPOT_NEXT': {
        const n = Math.floor(Number(action.roundNo));
        if (!Number.isFinite(n) || n < st.roundNo + 1) {
          res = { ok: false, reason: 'bad-round' };
          break;
        }
        st.jackpot.nextRound = n;
        res = { ok: true, nextRound: n };
        break;
      }

      /* ---- housekeeping ---- */
      case 'REFILL': {
        if (st.phase !== 'betting') {
          res = { ok: false, reason: 'busy' };
          break;
        }
        const use = this._seats[action.seat != null ? safeInt(action.seat, 0, MAX_SEATS - 1) : st.activeSeat];
        // v22 — 리필은 보유 레드가 최소 칩(1,000) 미만일 때만 가능, 잔액을 정확히 100,000으로 충전.
        if (use.balance >= REFILL_MIN_BALANCE) {
          res = { ok: false, reason: 'balance-too-high', balance: use.balance, min: REFILL_MIN_BALANCE };
          break;
        }
        const added = REFILL_TARGET - use.balance;
        use.balance = REFILL_TARGET;
        this._save();
        res = { ok: true, added, balance: use.balance, target: REFILL_TARGET };
        break;
      }

      case 'HISTORY_CLEAR': {
        st.history = [];
        this._save();
        res = { ok: true };
        break;
      }

      case 'RESET_ALL': {
        if (st.phase !== 'betting') {
          res = { ok: false, reason: 'busy' };
          break;
        }
        // v26 (fix) — `슈 셔플` 은 카드 슈(416장) · 출목표/빅로드 · 판수(P/B/T/PP/BP) · 컷카드 · 미확정 베팅만 초기화한다.
        //   ★ 보유 레드(잔액)는 절대 건드리지 않는다 (v16 은 좌석을 새로 만들어 100,000 으로 되돌리는 버그가 있었다).
        //   · 진행 중이던 미확정 베팅은 그대로 환불 → 총 보유 레드 100% 보존.
        for (let i = 0; i < MAX_SEATS; i++) {
          const seat = this._seats[i];
          const pending = totalOf(seat.bets);
          if (pending > 0) seat.balance += pending;
          seat.bets = emptyBets();
          seat.payout = 0;
          seat.net = 0;
        }
        // v16 — 슈 셔플: build a fresh 416-card 8-deck shoe (SHOE 416/416 · R 0),
        // clear the three roadmaps, and stay in a playable betting phase.
        this.shoe.shuffle();
        st.shoeReshuffled = false;
        st.history = [];
        st.roundNo = 0;
        st.round = null;
        st.lastResult = null;
        st.activeSeat = 0;
        st.phase = 'betting';
        st.jackpot = { nextRound: null, pending: null, current: null, lastResult: null };
        this._initJackpot();
        this._save();
        res = { ok: true, shuffled: true, shoeRemaining: this.shoe.remaining };
        break;
      }

      default:
        res = { ok: false, reason: 'unknown-action' };
    }

    if (res.ok) this._emit();
    return res;
  }

  /* ----------------------------------------------------------- storage --- */
  _save() {
    if (!this.storage) return;
    try {
      const data = {
        v: 23,
        mode: this.state.mode,
        activeSeat: this.state.activeSeat,
        selectedChip: this.state.selectedChip,
        roundNo: this.state.roundNo,
        balances: {},
        lastBets: {},
        history: this.state.history,
        jackpot: { nextRound: this.state.jackpot.nextRound },
      };
      for (const s of this._seats) {
        data.balances[s.id] = s.balance;
        data.lastBets[s.id] = cloneBets(s.lastBets);
      }
      this.storage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (_e) {
      /* storage full / disabled — table still works in-memory */
    }
  }

  _restore() {
    if (!this.storage) return;
    let data = null;
    try {
      const raw = this.storage.getItem(STORAGE_KEY);
      if (raw) data = JSON.parse(raw);
    } catch (_e) {
      data = null;
    }
    if (!data || typeof data !== 'object') return;
    try {
      if (data.mode === 1 || data.mode === 2) this.state.mode = data.mode;
      if (data.jackpot && Number.isFinite(Number(data.jackpot.nextRound))) {
        this.state.jackpot.nextRound = Math.floor(Number(data.jackpot.nextRound));
      }
      if (Number.isFinite(Number(data.roundNo))) this.state.roundNo = Math.max(0, Math.floor(Number(data.roundNo)));
      if (CHIPS.includes(data.selectedChip)) this.state.selectedChip = data.selectedChip;
      if (typeof data.activeSeat === 'number') {
        this.state.activeSeat = safeInt(data.activeSeat, 0, this.state.mode - 1);
      }
      for (const s of this._seats) {
        const bal = data.balances && data.balances[s.id];
        // v22 — 저장된 잔액은 그대로 복원한다(자동 상향 없음 · 9,500 같은 자투리 잔액도 유지).
        if (Number.isFinite(Number(bal)) && Number(bal) >= 0) s.balance = Math.min(MAX_BALANCE, Math.floor(Number(bal)));
        const lb = (data.lastBets && data.lastBets[s.id]) || {};
        const cleaned = emptyBets();
        for (const k of BET_SPOTS) cleaned[k] = Math.max(0, Math.floor(Number(lb[k]) || 0));
        s.lastBets = cleaned;
      }
      if (Array.isArray(data.history)) {
        this.state.history = data.history
          .filter((h) => h && (h.winner === 'player' || h.winner === 'banker' || h.winner === 'tie'))
          .slice(-600)
          .map((h) => ({
            winner: h.winner,
            playerPair: !!h.playerPair,
            bankerPair: !!h.bankerPair,
            playerTotal: Math.max(0, Math.floor(Number(h.playerTotal) || 0)),
            bankerTotal: Math.max(0, Math.floor(Number(h.bankerTotal) || 0)),
            roundNo: Math.max(0, Math.floor(Number(h.roundNo) || 0)),
          }));
      }
    } catch (_e) {
      /* corrupt save — ignore and keep defaults */
    }
  }
}

function err(e) {
  return e && e.stack ? e.stack : String(e);
}

/* ==========================================================================
 * RealtimeAdapterStub — future online table (Supabase Realtime), drop-in.
 * --------------------------------------------------------------------------
 * DESIGN NOTES (why the UI stays untouched when this goes live):
 *   · The UI only calls adapter.subscribe(listener) and adapter.sendAction().
 *   · On a networked table the SERVER owns the shoe, the payout math and the
 *     phase machine. Clients send *intents* and render authoritative snapshots.
 *   · Snapshot shape is identical to LocalTableAdapter.getSnapshot():
 *       { mode, maxSeats, activeSeat, phase, roundNo, selectedChip, chips,
 *         seats:[{id,name,color,balance,bets,totalBet,payout,net}], round,
 *         lastResult, history, shoe:{remaining,total,reshuffled} }
 *
 * SUGGESTED WIRING (Supabase):
 *   1. Table row  baccarat_tables(id, mode, phase, shoe_seed, shoe_pos, round_no)
 *      Seats rows baccarat_seats(table_id, seat_idx, user_id, name, color, balance)
 *      History    baccarat_history(table_id, seq, winner, pairs, totals)
 *   2. Broadcast channel  supabase.channel(`baccarat:${tableId}`)
 *        .on('broadcast', { event: 'snapshot' }, ({ payload }) => this._applySnapshot(payload))
 *        .on('broadcast', { event: 'action' }, ({ payload }) => {  // host authority only
 *            if (this.isHost) this.hostAdapter.sendAction(payload);
 *        })
 *   3. sendAction(action) → channel.send({ type:'broadcast', event:'action',
 *        payload:{ ...action, seatId: this.seatId, tableId } })
 *      (Seat-scoped actions like PLACE_BET/CLEAR_BETS/REBET are re-tagged with
 *      the sender's seatId on the host; DEAL/SETTLE are sent by the host or
 *      validated by an Edge Function.)
 *   4. Host broadcasts the new snapshot after every action (hostAdapter emits →
 *      this.channel.send({ type:'broadcast', event:'snapshot', payload })).
 *   The server must use the exact same engine.js (playRound / calculatePayout /
 *   buildBigRoad) so every client computes the same results from `dealOrder`.
 * ========================================================================== */
export class RealtimeAdapterStub extends TransportAdapter {
  /**
   * @param {{channel?: object|null, tableId?: string, seatId?: string|null, isHost?: boolean}} [opts]
   */
  constructor({ channel = null, tableId = 'vip-1', seatId = null, isHost = false } = {}) {
    super();
    this.channel = channel; // Supabase Realtime channel (or any broadcast bus)
    this.tableId = tableId;
    this.seatId = seatId;
    this.isHost = isHost;
    this.listeners = new Set();
    this.lastSnapshot = null;
    this.hostAdapter = isHost ? new LocalTableAdapter({ storage: null }) : null;
    this._bound = false;
  }

  /** Call once with a connected channel; wires host/listener both ways. */
  connect() {
    if (this._bound || !this.channel) return;
    this._bound = true;
    // Remote snapshots → local UI listeners.
    this.channel.on?.('broadcast', { event: 'snapshot' }, (msg) => {
      this._applySnapshot(msg && msg.payload);
    });
    if (this.isHost && this.hostAdapter) {
      // Host: local authoritative actions → broadcast snapshot to every client.
      this.hostAdapter.subscribe((snap) => {
        this.channel.send?.({ type: 'broadcast', event: 'snapshot', payload: snap });
        this._applySnapshot(snap);
      });
      // Clients' intents → host authority.
      this.channel.on?.('broadcast', { event: 'action' }, (msg) => {
        const payload = msg && msg.payload;
        if (!payload) return;
        if (payload.seatId && payload.seatId !== this.seatId) return; // ignore own echo
        this._applyRemoteIntent(payload);
      });
    }
  }

  _applyRemoteIntent(intent) {
    if (!this.hostAdapter) return;
    // Seat-scoped intents are executed for the seat they claim (host-side
    // validation would map auth.uid() → seat index in production).
    const idx = Number.isInteger(intent.seatIdx) ? intent.seatIdx : null;
    if (idx != null) this.hostAdapter.sendAction({ type: 'SELECT_SEAT', index: idx });
    const res = this.hostAdapter.sendAction(intent);
    if (!res.ok) {
      this.channel?.send?.({
        type: 'broadcast',
        event: 'reject',
        payload: { seatId: intent.seatId, reason: res.reason, action: intent.type },
      });
    }
  }

  _applySnapshot(snapshot) {
    if (!snapshot) return;
    this.lastSnapshot = snapshot;
    for (const l of this.listeners) {
      try {
        l(snapshot);
      } catch (e) {
        console.error(err(e));
      }
    }
  }

  sendAction(action = {}) {
    if (!this.channel) return { ok: false, reason: 'not-connected' };
    if (this.isHost && this.hostAdapter) return this.hostAdapter.sendAction(action);
    this.channel.send?.({
      type: 'broadcast',
      event: 'action',
      payload: { ...action, seatId: this.seatId, tableId: this.tableId },
    });
    return { ok: true, pending: true };
  }

  subscribe(listener) {
    this.listeners.add(listener);
    if (this.lastSnapshot) {
      try {
        listener(this.lastSnapshot);
      } catch (e) {
        console.error(err(e));
      }
    }
    return () => this.listeners.delete(listener);
  }
}
