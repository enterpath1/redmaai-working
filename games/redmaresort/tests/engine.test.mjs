/* ============================================================================
 * REDMA RESORT · 바카라 v1 — engine.test.mjs
 * Pure ES-module test suite for engine.js. No framework: call runTests().
 * Runs in a browser (Playwright dynamic import) or in Node (node --input-type).
 *
 *   import('/games/redmaresort/tests/engine.test.mjs').then(m => m.runTests())
 * ========================================================================== */

import {
  SUITS,
  RANKS,
  SHOE_SIZE,
  NUM_DECKS,
  BET_SPOTS,
  Shoe,
  createStackedShoe,
  createRng,
  cardValue,
  handTotal,
  isPair,
  isNatural,
  playerDraws,
  bankerDraws,
  bankerProfit,
  playRound,
  calculatePayout,
  buildBigRoad,
  buildDerivedRoads,
  formatRed,
  shortRed,
  jackpotNaturalPairs,
  pickJackpotMissionCards,
  jackpotGap,
  isJackpotMatch,
} from '../engine.js';
import { LocalTableAdapter, normalizeJackpotCards } from '../state.js';
import { OnlineTableAdapter, ONLINE_SEAT_COLORS } from '../net.js';

const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail: cond ? '' : String(detail) });
}
function eq(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  check(name, ok, `expected ${JSON.stringify(expected)} got ${JSON.stringify(actual)}`);
}

export function runTests() {
  results.length = 0;

  /* ---------------------------------------------------- card values ---- */
  eq('card values A/2..9/10/J/Q/K', ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'].map((r) => cardValue({ r, s: 'S' })),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 0, 0, 0, 0]);
  eq('hand total mod 10', handTotal([{ r: '9', s: 'S' }, { r: '8', s: 'H' }]), 7);
  eq('hand total 10 → 0', handTotal([{ r: '6', s: 'S' }, { r: '4', s: 'H' }]), 0);
  check('pair same rank', isPair([{ r: '5', s: 'S' }, { r: '5', s: 'H' }]) === true);
  check('pair diff rank', isPair([{ r: '5', s: 'S' }, { r: '6', s: 'H' }]) === false);
  check('natural 8', isNatural([{ r: '4', s: 'S' }, { r: '4', s: 'H' }]) === true);
  check('natural 9', isNatural([{ r: '5', s: 'S' }, { r: '4', s: 'H' }]) === true);
  check('not natural 7', isNatural([{ r: '5', s: 'S' }, { r: '2', s: 'H' }]) === false);

  /* ---------------------------------------------------- shoe basics ---- */
  {
    const shoe = new Shoe(12345);
    eq('shoe size 416', shoe.cards.length, SHOE_SIZE);
    eq('shoe = 8 decks', SHOE_SIZE, NUM_DECKS * 52);
    const counts = {};
    for (const c of shoe.cards) counts[`${c.r}${c.s}`] = (counts[`${c.r}${c.s}`] || 0) + 1;
    eq('52 distinct card faces', Object.keys(counts).length, 52);
    check('every face appears 8 times', Object.values(counts).every((n) => n === 8));
    eq('remaining starts at 416', shoe.remaining, SHOE_SIZE);
    const a = shoe.draw();
    eq('draw decrements remaining', shoe.remaining, SHOE_SIZE - 1);
    check('drawn card valid', SUITS.includes(a.s) && RANKS.includes(a.r));
  }
  {
    const s1 = new Shoe(777);
    const s2 = new Shoe(777);
    const s3 = new Shoe(778);
    const a = s1.cards.slice(0, 60).map((c) => c.r + c.s).join(',');
    const b = s2.cards.slice(0, 60).map((c) => c.r + c.s).join(',');
    const c = s3.cards.slice(0, 60).map((c) => c.r + c.s).join(',');
    check('same seed → identical shuffle', a === b);
    check('different seed → different shuffle', a !== c);
    const r1 = createRng(42);
    const r2 = createRng(42);
    const seq1 = Array.from({ length: 20 }, () => r1());
    const seq2 = Array.from({ length: 20 }, () => r2());
    eq('rng deterministic', seq1, seq2);
    check('rng in [0,1)', seq1.every((v) => v >= 0 && v < 1));
  }

  /* ---------------------------------------------------- draw rules ----- */
  {
    eq('player draws 0-5 / stands 6-7', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((t) => playerDraws(t)),
      [true, true, true, true, true, true, false, false, false, false]);

    // Official banker third-card table (playerThird = value 0-9)
    const expected = {
      0: [true, true, true, true, true, true, true, true, true, true],
      1: [true, true, true, true, true, true, true, true, true, true],
      2: [true, true, true, true, true, true, true, true, true, true],
      3: [true, true, true, true, true, true, true, true, false, true], // stands only on 8
      4: [false, false, true, true, true, true, true, true, false, false], // draws on 2-7
      5: [false, false, false, false, true, true, true, true, false, false], // draws on 4-7
      6: [false, false, false, false, false, false, true, true, false, false], // draws on 6-7
      7: [false, false, false, false, false, false, false, false, false, false], // stands
    };
    let allOk = true;
    const bad = [];
    for (let bt = 0; bt <= 7; bt++) {
      for (let pt = 0; pt <= 9; pt++) {
        const got = bankerDraws(bt, pt);
        const want = expected[bt][pt];
        if (got !== want) {
          allOk = false;
          bad.push(`B${bt}/P3=${pt}: got ${got} want ${want}`);
        }
      }
    }
    check('banker third-card table (8 totals × 10 player third cards = 80 cells)', allOk, bad.join('; '));
    // Player stood (null) → banker draws 0-5, stands 6-7
    eq('banker draws when player stood', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((t) => bankerDraws(t, null)),
      [true, true, true, true, true, true, false, false, false, false]);
  }

  /* ---------------------------------------------------- playRound ----- */
  // helper: p/b card shorthand arrays
  {
    // Natural 9 (P) vs natural 8 (B) → no more cards, player wins
    const shoe = createStackedShoe(['5S', '4H', '4D', '4C', 'AS', 'AS']);
    const r = playRound(shoe);
    eq('natural 9 vs 8 cards drawn', r.dealOrder.length, 4);
    eq('natural 9 vs 8 winner', r.winner, 'player');
    eq('natural flag', r.natural, true);
    eq('natural totals', [r.playerTotal, r.bankerTotal], [9, 8]);
    eq('natural no third cards', [r.playerThirdCard, r.bankerThirdCard], [null, null]);
  }
  {
    // Natural 9 (P) vs banker 0-5 (not natural) → still no third card
    const shoe = createStackedShoe(['5S', '2H', '4D', '2C', '9S', '9S']);
    const r = playRound(shoe);
    eq('player natural suppresses banker draw', r.dealOrder.length, 4);
    eq('player natural winner', r.winner, 'player');
    eq('natural leftover cards', shoe.remaining, 2);
  }
  {
    // Both natural 8 → TIE
    const shoe = createStackedShoe(['4S', '4H', '4D', '4C']);
    const r = playRound(shoe);
    eq('natural tie winner', r.winner, 'tie');
    eq('natural tie totals', [r.playerTotal, r.bankerTotal], [8, 8]);
    eq('natural tie pairs (4+4 both sides)', [r.playerPair, r.bankerPair], [true, true]);
  }
  {
    // Natural 8 WITH player pair (4+4) → pair still counts
    const shoe = createStackedShoe(['4S', '4H', '4D', '4C']);
    const r = playRound(shoe);
    eq('pair on natural', r.playerPair, true);
  }
  {
    // Player 6 stands, Banker 5 draws (player stood → banker 0-5 draws)
    const shoe = createStackedShoe(['5S', '3H', 'AD', '2C', '9D']);
    // P: 5+A = 6 (stands) · B: 3+2 = 5 → draws 9 → 5+9 = 14 → 4
    const r = playRound(shoe);
    eq('player stands 6, banker draws 5→4', [r.playerTotal, r.bankerTotal], [6, 4]);
    eq('banker third drawn', r.bankerThirdCard && r.bankerThirdCard.r, '9');
    eq('cards drawn 5', r.dealOrder.length, 5);
    eq('winner player', r.winner, 'player');
  }
  {
    // Player 6 stands, Banker 6 stands → 4 cards only
    const shoe = createStackedShoe(['5S', '4H', 'AD', '2C', '9D']);
    // P: 6 · B: 4+2 = 6 → stands
    const r = playRound(shoe);
    eq('both stand on 6', r.dealOrder.length, 4);
    eq('tie at 6', r.winner, 'tie');
  }
  {
    // Player 5 draws 3 → 8; Banker 7 stands (does not draw regardless)
    const shoe = createStackedShoe(['4S', '3H', 'AD', '4C', '3D']);
    // P: 4+1=5 → draws 3 → 8 · B: 3+4=7 stands
    const r = playRound(shoe);
    eq('player draws 3 → 8, banker 7 stands', [r.playerTotal, r.bankerTotal, r.winner], [8, 7, 'player']);
    eq('only player third card', [!!r.playerThirdCard, !!r.bankerThirdCard], [true, false]);
  }
  {
    // Banker 4 stands when player's third card is 1 (not 2-7)
    const shoe = createStackedShoe(['4S', '3H', 'AD', 'AC', 'AS']);
    // P: 4+1=5 → draws A(1) → 6 · B: 3+A=4 → player third 1 → banker STANDS → 4
    const r = playRound(shoe);
    eq('banker 4 stands on player third 1', [!!r.bankerThirdCard, r.playerTotal, r.bankerTotal, r.winner], [false, 6, 4, 'player']);
  }
  {
    // Banker 4 draws when player's third card is 5 → e.g. B: 3+A=4 + 6 → 0
    const shoe = createStackedShoe(['4S', '3H', 'AD', 'AC', '5S', '6D']);
    // P: 4+1=5 → draws 5 → 0 · B: 3+1=4 → player third 5 (4-7 range for B5? no: B4 draws 2-7 → yes draws) → draws 6 → 0 → TIE
    const r = playRound(shoe);
    eq('banker 4 draws on player third 5', [!!r.bankerThirdCard, r.playerTotal, r.bankerTotal, r.winner], [true, 0, 0, 'tie']);
  }
  {
    // Banker 3 stands when player third card is 8
    const shoe = createStackedShoe(['4S', 'AH', 'AD', '2C', '8S', '5D']);
    // P: 4+1=5 → draws 8 → 3 · B: A+2=3 → player third 8 → banker stands → 3 → TIE
    const r = playRound(shoe);
    eq('banker 3 stands on player third 8', [!!r.bankerThirdCard, r.playerTotal, r.bankerTotal, r.winner], [false, 3, 3, 'tie']);
  }
  {
    // Banker 6 draws on player third 6/7
    const shoe = createStackedShoe(['4S', 'AH', 'AD', '5C', '6S', 'KD']);
    // P: 4+1=5 → draws 6 → 1 · B: 1+5=6 → player third 6 → banker draws K(0) → 6 → banker wins
    const r = playRound(shoe);
    eq('banker 6 draws on player third 6', [!!r.bankerThirdCard, r.playerTotal, r.bankerTotal, r.winner], [true, 1, 6, 'banker']);
  }
  {
    // Banker 6 stands on player third 5
    const shoe = createStackedShoe(['4S', 'AH', 'AD', '5C', '5S', 'KD']);
    // P: 5 → draws 5 → 0 · B: 6 → player third 5 → stands → 6 → banker wins
    const r = playRound(shoe);
    eq('banker 6 stands on player third 5', [!!r.bankerThirdCard, r.playerTotal, r.bankerTotal, r.winner], [false, 0, 6, 'banker']);
  }
  {
    // Deal order & pair detection
    const shoe = createStackedShoe(['7S', '9H', '7D', '9C']);
    const r = playRound(shoe);
    eq('deal order P,B,P,B', r.dealOrder.map((d) => d.side).join(''), 'PBPB');
    eq('both pairs detected', [r.playerPair, r.bankerPair], [true, true]);
    // P: 7+7 = 14 → 4, B: 9+9 = 18 → 8 → banker wins (both non-natural? 7+7=4 not natural; 9+9=8 → natural! → no more cards)
    eq('banker pair natural 8', [r.natural, r.winner, r.playerTotal, r.bankerTotal], [true, 'banker', 4, 8]);
  }
  {
    // Six-card round (both draw a third card)
    const shoe = createStackedShoe(['2S', '3H', '2D', '3C', '5S', '4D']);
    // P: 2+2=4 → draws 5 → 9 · B: 3+3=6 → player third 5 → banker stands → 6 → player wins
    // (Not 6 cards: banker stood.) Use another: P: 2+3=5 draws 2 → 7; B: 2+3=5, player third 2 → draws 4 → 9
    const r = playRound(shoe);
    eq('4-card+player third only (banker 6 stands on 5)', [r.dealOrder.length, r.winner], [5, 'player']);
    const shoe2 = createStackedShoe(['2S', '2H', '3D', '3C', '6S', '4D']);
    // P: 2+3=5 → draws 6 → 1 · B: 2+3=5 → player third 6 (4-7) → banker draws 4 → 9 → banker wins; 6 cards
    const r2 = playRound(shoe2);
    eq('6-card round deal order length', r2.dealOrder.length, 6);
    eq('6-card round sides', r2.dealOrder.map((d) => d.side).join(''), 'PBPBPB');
    eq('6-card round result', [r2.playerTotal, r2.bankerTotal, r2.winner], [1, 9, 'banker']);
  }

  /* ---------------------------------------------------- payouts -------- */
  {
    const winPlayer = { winner: 'player', playerPair: false, bankerPair: false };
    const winBanker = { winner: 'banker', playerPair: false, bankerPair: false };
    const tie = { winner: 'tie', playerPair: false, bankerPair: false };

    // Player 1:1
    let p = calculatePayout({ player: 100000 }, winPlayer);
    eq('player win: profit +100k', [p.spots.player.outcome, p.spots.player.profit, p.spots.player.returned], ['win', 100000, 200000]);
    eq('player win totals', [p.totals.staked, p.totals.returned, p.totals.net], [100000, 200000, 100000]);
    p = calculatePayout({ player: 100000 }, winBanker);
    eq('player lose: returned 0', [p.spots.player.outcome, p.spots.player.profit, p.spots.player.returned, p.totals.net], ['lose', 0, 0, -100000]);

    // Banker 0.95:1 (5% commission, whole 레드, rounded down)
    p = calculatePayout({ banker: 100000 }, winBanker);
    eq('banker win 100k: +95k', [p.spots.banker.outcome, p.spots.banker.profit, p.spots.banker.returned], ['win', 95000, 195000]);
    eq('banker win totals', [p.totals.staked, p.totals.returned, p.totals.net], [100000, 195000, 95000]);
    p = calculatePayout({ banker: 12345 }, winBanker);
    eq('banker commission floor on odd stake', p.spots.banker.profit, Math.floor(12345 * 0.95));
    eq('bankerProfit helper', [bankerProfit(10000), bankerProfit(50000), bankerProfit(1000000), bankerProfit(7)], [9500, 47500, 950000, 6]);
    p = calculatePayout({ banker: 100000 }, winPlayer);
    eq('banker lose', [p.spots.banker.outcome, p.spots.banker.returned, p.totals.net], ['lose', 0, -100000]);

    // Tie 8:1 and push on player/banker
    p = calculatePayout({ tie: 10000 }, tie);
    eq('tie 8:1 profit', [p.spots.tie.outcome, p.spots.tie.profit, p.spots.tie.returned], ['win', 80000, 90000]);
    p = calculatePayout({ player: 100000, banker: 50000, tie: 10000 }, tie);
    eq('tie pushes player bet', [p.spots.player.outcome, p.spots.player.profit, p.spots.player.returned], ['push', 0, 100000]);
    eq('tie pushes banker bet', [p.spots.banker.outcome, p.spots.banker.profit, p.spots.banker.returned], ['push', 0, 50000]);
    eq('tie totals with push', [p.totals.staked, p.totals.returned, p.totals.net], [160000, 240000, 80000]);
    p = calculatePayout({ tie: 10000 }, winPlayer);
    eq('tie bet loses otherwise', [p.spots.tie.outcome, p.totals.net], ['lose', -10000]);

    // Pair 11:1 (independent of winner, also pays on tie / natural)
    const resPair = { winner: 'banker', playerPair: true, bankerPair: true };
    p = calculatePayout({ playerPair: 10000, bankerPair: 50000 }, resPair);
    eq('player pair 11:1', [p.spots.playerPair.profit, p.spots.playerPair.returned], [110000, 120000]);
    eq('banker pair 11:1', [p.spots.bankerPair.profit, p.spots.bankerPair.returned], [550000, 600000]);
    const resTiePair = { winner: 'tie', playerPair: true, bankerPair: false };
    p = calculatePayout({ playerPair: 10000, bankerPair: 10000, player: 10000 }, resTiePair);
    eq('player pair pays on tie', p.spots.playerPair.profit, 110000);
    eq('banker pair loses on tie', p.spots.bankerPair.outcome, 'lose');
    eq('tie pair totals', [p.totals.staked, p.totals.returned, p.totals.net], [30000, 130000, 100000]);

    // no pair → pair bets lose
    p = calculatePayout({ playerPair: 10000 }, winPlayer);
    eq('pair bet loses when no pair', [p.spots.playerPair.outcome, p.totals.net], ['lose', -10000]);

    // mixed round: banker wins + banker pair; player bet 100k, banker 100k, tie 10k, bPair 10k
    const resMix = { winner: 'banker', playerPair: false, bankerPair: true };
    p = calculatePayout({ player: 100000, banker: 100000, tie: 10000, bankerPair: 10000 }, resMix);
    // staked 220k · returned banker 195k + bPair 120k = 315k · net +95k
    eq('mixed round totals', [p.totals.staked, p.totals.returned, p.totals.net], [220000, 315000, 95000]);

    // zero bets
    p = calculatePayout({}, winPlayer);
    eq('no bets totals', [p.totals.staked, p.totals.returned, p.totals.net], [0, 0, 0]);
    eq('all five spots present', Object.keys(p.spots), BET_SPOTS);
  }

  /* ---------------------------------------------------- full shoe sim -- */
  {
    const shoe = new Shoe(20270102);
    const startShuffleCount = shoe.shuffleCount;
    const stats = { player: 0, banker: 0, tie: 0, rounds: 0, naturals: 0, sixCard: 0, reshuffles: 0 };
    let invariantOk = true;
    let invariantDetail = '';
    for (let i = 0; i < 4000; i++) {
      const r = playRound(shoe);
      stats.rounds += 1;
      stats[r.winner] += 1;
      if (r.natural) stats.naturals += 1;
      if (r.dealOrder.length === 6) stats.sixCard += 1;
      // invariants
      const pTotal = (r.playerCards.reduce((s, c) => s + cardValue(c), 0)) % 10;
      const bTotal = (r.bankerCards.reduce((s, c) => s + cardValue(c), 0)) % 10;
      if (pTotal !== r.playerTotal || bTotal !== r.bankerTotal) { invariantOk = false; invariantDetail = `total mismatch @${i}`; break; }
      if (r.dealOrder.length < 4 || r.dealOrder.length > 6) { invariantOk = false; invariantDetail = `bad card count @${i}`; break; }
      if (r.natural && r.dealOrder.length !== 4) { invariantOk = false; invariantDetail = `natural drew more cards @${i}`; break; }
      if (!r.natural && r.playerCards.length === 2 && r.bankerCards.length === 2 && (r.playerTotal <= 5 || r.bankerTotal <= 5)) {
        // ok: player stood 6/7 and banker stood 6/7
        if (!(r.playerTotal >= 6 && r.bankerTotal >= 6)) { invariantOk = false; invariantDetail = `missed draw @${i}`; break; }
      }
      if (r.playerCards.length === 2 && r.playerTotal <= 5 && !r.natural) { invariantOk = false; invariantDetail = `player should have drawn @${i}`; break; }
      const p3 = r.playerThirdCard ? cardValue(r.playerThirdCard) : null;
      const bankerFirstTwo = (cardValue(r.bankerCards[0]) + cardValue(r.bankerCards[1])) % 10;
      const expectB = bankerDraws(bankerFirstTwo, p3);
      if (!r.natural && r.bankerCards.length === 2 && expectB) { invariantOk = false; invariantDetail = `banker should have drawn @${i}`; break; }
      if (r.bankerCards.length === 3 && !expectB) { invariantOk = false; invariantDetail = `banker drew illegally @${i}`; break; }
      // pair rule
      if (r.playerPair !== (r.playerCards[0].r === r.playerCards[1].r)) { invariantOk = false; invariantDetail = `pPair @${i}`; break; }
      if (r.bankerPair !== (r.bankerCards[0].r === r.bankerCards[1].r)) { invariantOk = false; invariantDetail = `bPair @${i}`; break; }
    }
    stats.reshuffles = shoe.shuffleCount - startShuffleCount;
    check('4000-round simulation invariants (totals, card counts, draw rules, pairs)', invariantOk, invariantDetail);
    check('simulation reshuffled at cut card', stats.reshuffles >= 8, `reshuffles=${stats.reshuffles}`);
    const pShare = stats.player / stats.rounds;
    const bShare = stats.banker / stats.rounds;
    const tShare = stats.tie / stats.rounds;
    // theoretical 8-deck Punto Banco: P≈44.6%, B≈45.9%, T≈9.5%
    check('player win share ≈ 44.6%', Math.abs(pShare - 0.446) < 0.025, `player=${(pShare * 100).toFixed(2)}%`);
    check('banker win share ≈ 45.9%', Math.abs(bShare - 0.459) < 0.025, `banker=${(bShare * 100).toFixed(2)}%`);
    check('tie share ≈ 9.5%', Math.abs(tShare - 0.095) < 0.018, `tie=${(tShare * 100).toFixed(2)}%`);
    check('naturals occur ≈ 34.2%', Math.abs(stats.naturals / stats.rounds - 0.342) < 0.03, `nat=${((stats.naturals / stats.rounds) * 100).toFixed(2)}%`);
    check('six-card rounds occur (both draw)', stats.sixCard > stats.rounds * 0.25, `sixCard=${stats.sixCard}`);
  }

  /* ---------------------------------------------------- cut card ------- */
  {
    const shoe = new Shoe(99);
    check('fresh shoe: cut card not reached', shoe.cutCardReached === false && shoe.remaining === SHOE_SIZE);
    let drawn = 0;
    while (shoe.remaining > 14) {
      shoe.draw();
      drawn += 1;
    }
    check('cut card reached once remaining ≤ 14', shoe.cutCardReached === true && shoe.remaining === 14 && drawn === SHOE_SIZE - 14, `drawn=${drawn} remaining=${shoe.remaining}`);
    const before = shoe.shuffleCount;
    shoe.ensure(20);
    check('ensure() reshuffles when low', shoe.remaining === SHOE_SIZE && shoe.shuffleCount === before + 1 && shoe.cutCardReached === false, `remaining=${shoe.remaining} count=${shoe.shuffleCount}`);
    // playRound auto-reshuffles a short shoe instead of running dry (v26 — 문턱 = 컷카드 14장)
    const shoe2 = new Shoe(100);
    while (shoe2.remaining > 13) shoe2.draw();
    const rr = playRound(shoe2);
    check('playRound auto-reshuffles a short shoe (remaining 13 < 14 cut offset)', shoe2.remaining >= 410 && rr.dealOrder.length >= 4, `remaining=${shoe2.remaining}`);
    // v26 — remaining 15 는 아직 컷카드 전 → 조용히 섞지 않고 그대로 한 판 더 딜한다
    const shoe3 = new Shoe(101);
    while (shoe3.remaining > 15) shoe3.draw();
    const rr3 = playRound(shoe3);
    check('playRound keeps dealing at remaining 15 (no silent reshuffle before cut card 14)', shoe3.shuffleCount === 1 && shoe3.remaining < 15 && shoe3.remaining >= 8 && rr3.dealOrder.length >= 4, `remaining=${shoe3.remaining} shuffles=${shoe3.shuffleCount}`);
  }

  /* ---------------------------------------------------- v26 cut card (LAST HAND) --- */
  {
    // 오프닝 4장을 딜한 뒤 remaining <= 14 → 이번 판이 LAST HAND · 정산 후에도 바로 섞지 않는다
    const a = new LocalTableAdapter({ storage: null, seed: 31 });
    a.shoe = createStackedShoe(['9H', '2C', 'KS', '3D', '8H', '5S', '6D', '7C', '10S', '4H', 'JD', 'QC']); // 12 cards → after 4: remaining 8
    const open = a.sendAction({ type: 'DEAL_OPENING' });
    let s = a.getSnapshot();
    check('v26 DEAL_OPENING: remaining ≤ 14 → round.lastHand = true · shoe.cutCard = true', open.ok && s.round.lastHand === true && s.shoe.cutCard === true && s.shoe.remaining === 8, JSON.stringify({ r: s.round && s.round.lastHand, shoe: s.shoe }));
    a.sendAction({ type: 'PLACE_BET', bet: 'player', amount: 1000 });
    a.sendAction({ type: 'DEAL' });
    s = a.getSnapshot();
    check('v26 DEAL: lastHand stays true through the hand', s.round.lastHand === true && s.round.resolved === true);
    const sc = a.shoe.shuffleCount;
    const st = a.sendAction({ type: 'SETTLE' });
    s = a.getSnapshot();
    check('v26 SETTLE: LAST HAND settles normally — no immediate reshuffle (history 1 · roundNo 1 · same shoe)', st.ok && a.shoe.shuffleCount === sc && s.history.length === 1 && s.roundNo === 1 && s.lastResult && s.lastResult.roundNo === 1, JSON.stringify({ sc, now: a.shoe.shuffleCount, hist: s.history.length, r: s.roundNo }));
    // 다음 판 시작(DEAL_OPENING) → 새 8덱(416장) 셔플 + 출목표·판수·R·미션 예약 초기화
    const next = a.sendAction({ type: 'DEAL_OPENING' });
    s = a.getSnapshot();
    check('v26 next DEAL_OPENING after LAST HAND: shoe reshuffled + history/roundNo reset + reshuffled flag', next.ok && next.reshuffled === true && s.shoe.reshuffled === true && s.history.length === 0 && s.roundNo === 0 && s.round.roundNo === 1,
      JSON.stringify({ next, shoe: s.shoe, hist: s.history.length, r: s.roundNo, rn: s.round && s.round.roundNo }));
    check('v26 new shoe: jackpot nextRound stays valid (≤ 10)', s.jackpot.nextRound >= 1 && s.jackpot.nextRound <= 10, s.jackpot.nextRound);
  }
  {
    // 검증 훅 SET_SHOE_REMAINING(14) — 베팅 중인 오프닝 핸드를 LAST HAND 로 만든다
    const a = new LocalTableAdapter({ storage: null, seed: 32 });
    a.sendAction({ type: 'DEAL_OPENING' });
    let s = a.getSnapshot();
    check('v26 seed shoe: round 1 is not LAST HAND (remaining 412)', s.round.lastHand === false && s.shoe.remaining === 412);
    const hook = a.sendAction({ type: 'SET_SHOE_REMAINING', remaining: 14 });
    s = a.getSnapshot();
    check('v26 setShoeRemaining(14): remaining 14 · cutCard · current round LAST HAND', hook.ok && s.shoe.remaining === 14 && s.shoe.cutCard === true && s.round.lastHand === true && hook.lastHand === true);
    a.sendAction({ type: 'PLACE_BET', bet: 'banker', amount: 1000 });
    a.sendAction({ type: 'DEAL' });
    a.sendAction({ type: 'SETTLE' });
    s = a.getSnapshot();
    check('v26 hook LAST HAND settles with result (history 1 · shoe still old)', s.history.length === 1 && s.roundNo === 1 && s.shoe.remaining <= 14 && s.lastResult && s.lastResult.winner);
    a.sendAction({ type: 'DEAL_OPENING' });
    s = a.getSnapshot();
    check('v26 after hook LAST HAND → next DEAL_OPENING gives fresh 412/416 shoe · history 0 · R 0', s.shoe.total === 416 && s.shoe.remaining === 412 && s.history.length === 0 && s.roundNo === 0 && s.round.roundNo === 1);
  }
  {
    // 오프닝 4장 뒤 remaining 16 → 아직 LAST HAND 아님 · 3번째 카드 2장으로 14에 닿으면 LAST HAND
    const a = new LocalTableAdapter({ storage: null, seed: 33 });
    const filler = Array.from({ length: 14 }, () => '2D');
    a.shoe = createStackedShoe(['3S', '10C', '2H', '3D', '4C', '5H', ...filler]); // P 5 → 드로우, B 3 → 드로우 (총 6장)
    a.sendAction({ type: 'DEAL_OPENING' });
    let s = a.getSnapshot();
    check('v26 remaining 16 after opening 4 → still not LAST HAND (cut card not reached)', s.round.lastHand === false && s.shoe.cutCard === false && s.shoe.remaining === 16, JSON.stringify(s.shoe));
    a.sendAction({ type: 'PLACE_BET', bet: 'player', amount: 1000 });
    a.sendAction({ type: 'DEAL' });
    s = a.getSnapshot();
    check('v26 DEAL: LAST HAND detected when the 3rd cards push remaining ≤ 14 (16 → 14 · 6-card round)', s.round.lastHand === true && s.shoe.remaining === 14 && s.round.playerCards.length === 3 && s.round.bankerCards.length === 3, JSON.stringify({ rem: s.shoe.remaining, lh: s.round.lastHand, pc: s.round.playerCards.length, bc: s.round.bankerCards.length }));
  }
  {
    // RESET_ALL(슈 셔플) → 새 416장 · history/roundNo 초기화 · lastHand 없음 · ★ 보유 레드 보존
    const a = new LocalTableAdapter({ storage: null, seed: 34 });
    a.sendAction({ type: 'DEAL_OPENING' });
    a.sendAction({ type: 'SET_SHOE_REMAINING', remaining: 14 });
    a.sendAction({ type: 'PLACE_BET', bet: 'player', amount: 1000 });
    a.sendAction({ type: 'DEAL' });
    a.sendAction({ type: 'SETTLE' });
    const balBefore = a.getSnapshot().seats[0].balance;
    const r = a.sendAction({ type: 'RESET_ALL' });
    const s = a.getSnapshot();
    check('v26 슈 셔플: fresh 416 shoe · history 0 · roundNo 0 · counts source empty', r.ok && s.shoe.remaining === 416 && s.shoe.total === 416 && s.history.length === 0 && s.roundNo === 0 && s.round === null);
    check('v26 슈 셔플 잔액 보존: 정산 후 잔액 그대로 유지 (100,000 리셋 버그 0)', s.seats[0].balance === balBefore && balBefore !== 100000, { balBefore, after: s.seats[0].balance });
  }
  {
    // ★ 회귀: 145,000 / 250,000 보유 → 슈 셔플 → 잔액 그대로 · 미확정 베팅은 환불되어 총액 보존
    const a = new LocalTableAdapter({ storage: null, seed: 35 });
    a._seats[0].balance = 145000;
    a._seats[1].balance = 250000;
    a.sendAction({ type: 'SET_MODE', mode: 2 });
    a.sendAction({ type: 'DEAL_OPENING' });
    a.sendAction({ type: 'SELECT_CHIP', amount: 10000 });
    a.sendAction({ type: 'PLACE_BET', bet: 'player' }); // seat0: 145,000 → 135,000 (미확정)
    const mid = a.getSnapshot();
    const r = a.sendAction({ type: 'RESET_ALL' });
    const s = a.getSnapshot();
    check('v26 ★ 슈 셔플 잔액 보존: 145,000 seat + 미확정 베팅 10,000 환불 → 정확히 145,000 (250,000 좌석도 그대로) · 베팅 0 · SHOE 416/416',
      mid.seats[0].balance === 135000 && r.ok && s.seats[0].balance === 145000 && s.seats[1].balance === 250000 && s.seats[0].totalBet === 0 && s.seats[1].totalBet === 0 && s.shoe.remaining === 416 && s.roundNo === 0 && s.history.length === 0,
      { mid: mid.seats.map((x) => x.balance), after: s.seats.map((x) => x.balance), shoe: s.shoe });
    // 컷카드 새 슈 경로에서도 잔액 보존
    a.sendAction({ type: 'DEAL_OPENING' });
    a.sendAction({ type: 'SET_SHOE_REMAINING', remaining: 14 });
    a.sendAction({ type: 'SELECT_CHIP', amount: 1000 });
    a.sendAction({ type: 'PLACE_BET', bet: 'banker' });
    a.sendAction({ type: 'DEAL' });
    a.sendAction({ type: 'SETTLE' });
    const afterLast = a.getSnapshot().seats[0].balance;
    a.sendAction({ type: 'DEAL_OPENING' });
    const s2 = a.getSnapshot();
    check('v26 ★ 컷카드 다음 판 자동 새 슈(412/416) → 보유 레드 그대로 유지', s2.shoe.remaining === 412 && s2.roundNo === 0 && s2.seats[0].balance === afterLast && s2.seats[1].balance === 250000 && afterLast !== 145000, { afterLast, now: s2.seats[0].balance, shoe: s2.shoe });
  }

  {
    // v26 긴급 회귀 — TIE 결과: PLAYER/BANKER 베팅은 PUSH(원금 100% 환불 · 손실 0) · TIE 8:1 · 페어는 실제 페어일 때만 11:1
    const a = new LocalTableAdapter({ storage: null, seed: 11 }); // round 1 = TIE, no pair
    a.sendAction({ type: 'DEAL_OPENING' });
    a.sendAction({ type: 'SELECT_CHIP', amount: 10000 });
    a.sendAction({ type: 'PLACE_BET', bet: 'player' });
    const mid = a.getSnapshot();
    a.sendAction({ type: 'DEAL' });
    a.sendAction({ type: 'SETTLE' });
    const s = a.getSnapshot();
    const lr = s.lastResult;
    check('v26 ★ TIE 푸시 정산: PLAYER 10,000 베팅 → winner tie · spots.player push(반환 10,000 · profit 0) · 잔액 100,000 그대로 (90,000 → 100,000) · net 0',
      lr.winner === 'tie' && lr.payouts[0].spots.player.outcome === 'push' && lr.payouts[0].spots.player.returned === 10000 && lr.payouts[0].spots.player.profit === 0 && lr.payouts[0].net === 0 && mid.seats[0].balance === 90000 && s.seats[0].balance === 100000 && lr.payouts[0].spots.playerPair.outcome === 'none',
      { w: lr.winner, spots: lr.payouts[0].spots, bal: s.seats[0].balance, mid: mid.seats[0].balance });
    // TIE + TIE 베팅 8:1 동시 푸시
    const b = new LocalTableAdapter({ storage: null, seed: 11 });
    b.sendAction({ type: 'DEAL_OPENING' });
    b.sendAction({ type: 'SELECT_CHIP', amount: 5000 });
    b.sendAction({ type: 'PLACE_BET', bet: 'banker' });
    b.sendAction({ type: 'SELECT_CHIP', amount: 1000 });
    b.sendAction({ type: 'PLACE_BET', bet: 'tie' });
    b.sendAction({ type: 'DEAL' });
    b.sendAction({ type: 'SETTLE' });
    const sb = b.getSnapshot();
    const pb = sb.lastResult.payouts[0];
    check('v26 ★ TIE 결과: BANKER 5,000 푸시 반환 + TIE 1,000 8:1 → 잔액 94,000 → 108,000 (net +8,000) · returned 5,000 + 9,000',
      sb.lastResult.winner === 'tie' && pb.spots.banker.outcome === 'push' && pb.spots.banker.returned === 5000 && pb.spots.tie.outcome === 'win' && pb.spots.tie.profit === 8000 && pb.returned === 14000 && sb.seats[0].balance === 108000 && pb.net === 8000,
      { spots: pb.spots, bal: sb.seats[0].balance, ret: pb.returned, net: pb.net });
    // TIE + P.PAIR 베팅 (페어 없음) → 페어만 룰대로 패배, PLAYER 는 푸시
    const c = new LocalTableAdapter({ storage: null, seed: 11 });
    c.sendAction({ type: 'DEAL_OPENING' });
    c.sendAction({ type: 'SELECT_CHIP', amount: 10000 });
    c.sendAction({ type: 'PLACE_BET', bet: 'player' });
    c.sendAction({ type: 'SELECT_CHIP', amount: 1000 });
    c.sendAction({ type: 'PLACE_BET', bet: 'playerPair' });
    c.sendAction({ type: 'DEAL' });
    c.sendAction({ type: 'SETTLE' });
    const sc = c.getSnapshot();
    const pc = sc.lastResult.payouts[0];
    check('v26 ★ TIE + 페어 없음: PLAYER 10,000 푸시(반환 10,000) · P.PAIR 1,000 만 룰대로 패배 → 잔액 89,000 → 99,000 (net −1,000)',
      pc.spots.player.outcome === 'push' && pc.spots.player.returned === 10000 && pc.spots.playerPair.outcome === 'lose' && pc.spots.playerPair.returned === 0 && sc.seats[0].balance === 99000 && pc.net === -1000,
      { spots: pc.spots, bal: sc.seats[0].balance, net: pc.net });
  }

  /* ---------------------------------------------------- v26 online 2P adapter --- */
  {
    const host = new OnlineTableAdapter({ role: 'host', code: '4821', nick: '태승', cid: 'ch' });
    let hs = host.getSnapshot();
    check('v26 online host snapshot: online.active · code · seat 0 · gold/cyan seats', hs.online.active === true && hs.online.code === '4821' && hs.online.mySeat === 0 && hs.mode === 2 && hs.seats[0].name === '태승' && hs.seats[1].name === '게스트' && hs.seats[0].color === ONLINE_SEAT_COLORS[0] && hs.seats[1].color === ONLINE_SEAT_COLORS[1], JSON.stringify({ o: hs.online, seats: hs.seats.map((x) => [x.name, x.color]) }));
    check('v26 online host: bothReady false · no peer yet', hs.online.bothReady === false && hs.online.peerOnline === false);
    // host bet + READY
    host.sendAction({ type: 'SELECT_CHIP', amount: 10000 });
    const b1 = host.sendAction({ type: 'PLACE_BET', bet: 'player' });
    const r1 = host.sendAction({ type: 'READY' });
    hs = host.getSnapshot();
    check('v26 online host: bet 10,000 on PLAYER + READY (myReady ✓ · peerReady ✗)', b1.ok && r1.ok && hs.seats[0].bets.player === 10000 && hs.online.ready[0] === true && hs.online.ready[1] === false && hs.online.bothReady === false);
    const lock = host.sendAction({ type: 'DEAL' });
    check('v26 online host OPEN lock: guest not READY → DEAL rejected not-ready (who = 게스트)', lock.ok === false && lock.reason === 'not-ready' && lock.self === false && lock.who === '게스트', JSON.stringify(lock));
    check('v26 online host: phase still betting & no resolved round after rejected OPEN', host.getSnapshot().phase === 'betting' && host.getSnapshot().round === null);
    // guest intent: bet BANKER 1000 + READY
    host._onIntent({ seq: 1, nick: '오케이', action: { type: 'PLACE_BET', bet: 'banker', amount: 1000 } });
    host._onIntent({ seq: 2, nick: '오케이', action: { type: 'READY', on: true } });
    hs = host.getSnapshot();
    check('v26 online host: guest intent applied on seat 2 (nick 오케이 · banker 1,000 · ready ✓ · bothReady ✓)', hs.seats[1].name === '오케이' && hs.seats[1].bets.banker === 1000 && hs.online.ready[1] === true && hs.online.bothReady === true && hs.online.guestSeq === 2, JSON.stringify({ seat: hs.seats[1], on: hs.online }));
    const bet = host.sendAction({ type: 'DEAL' });
    hs = host.getSnapshot();
    check('v26 online host: both READY → DEAL accepted (resolved round, phase dealing)', bet.ok === true && hs.phase === 'dealing' && hs.round && hs.round.resolved === true);
    host.sendAction({ type: 'SETTLE' });
    hs = host.getSnapshot();
    check('v26 online host: SETTLE pays both seats · ready reset · round cleared', hs.lastResult && hs.lastResult.payouts.length === 2 && hs.online.bothReady === false && hs.round === null && hs.phase === 'betting');
    check('v26 online host: locked actions rejected (SET_MODE / SELECT_SEAT)', host.sendAction({ type: 'SET_MODE', mode: 1 }).reason === 'online-locked' && host.sendAction({ type: 'SELECT_SEAT', index: 1 }).reason === 'online-locked');

    // guest mirror adapter
    const guest = new OnlineTableAdapter({ role: 'guest', code: '4821', nick: '오케이', cid: 'cg' });
    let gs = guest.getSnapshot();
    check('v26 online guest placeholder: seat 1 = me · activeSeat 1 · online active', gs.online.active === true && gs.online.mySeat === 1 && gs.activeSeat === 1 && gs.seats[1].name === '오케이');
    // guest optimistic bet + ack through host snapshot
    const gp = guest.sendAction({ type: 'PLACE_BET', bet: 'tie', amount: 5000 });
    gs = guest.getSnapshot();
    check('v26 online guest: optimistic bet shows immediately (pending) — seat 2 tie 5,000 · balance 95,000', gp.ok === true && gs.seats[1].bets.tie === 5000 && gs.seats[1].balance === 95000 && guest.pending.length === 1);
    const lockG = guest.sendAction({ type: 'DEAL' });
    check('v26 online guest OPEN lock: both not ready → not-ready (who = 방장)', lockG.ok === false && lockG.reason === 'not-ready' && lockG.self === false);
    guest._onSnap({ snap: host.getSnapshot() });
    gs = guest.getSnapshot();
    check('v26 online guest: host snapshot mirrored (hostNick 태승 · guestNick 오케이 · activeSeat 1)', gs.online.hostNick === '태승' && gs.online.guestNick === '오케이' && gs.activeSeat === 1 && gs.online.peerNick === '태승' && gs.online.peerOnline === true);
    guest.sendAction({ type: 'READY', on: true });
    gs = guest.getSnapshot();
    check('v26 online guest: READY optimistic → myReady true', gs.online.myReady === true);
    check('v26 online guest: RESET_ALL / SETTLE / DEAL_OPENING are host-authority (host-only · noop · remote-authority)', guest.sendAction({ type: 'RESET_ALL' }).reason === 'host-only' && guest.sendAction({ type: 'SETTLE' }).noop === true && guest.sendAction({ type: 'DEAL_OPENING' }).reason === 'remote-authority');
  }

  /* ------------------------------------------- v27 single wallet continuity --- */
  {
    // 1) 1인 지갑(1번 석) = 미확정 베팅 포함 실제 보유 레드 · 입장 전 전액 회수 · 최신 잔액 localStorage 즉시 저장
    const store = { data: {}, getItem(k) { return Object.prototype.hasOwnProperty.call(this.data, k) ? this.data[k] : null; }, setItem(k, v) { this.data[k] = String(v); } };
    const solo = new LocalTableAdapter({ storage: store, seed: 41 });
    eq('v27 solo start wallet 100,000', solo.getWalletBalance(), 100000);
    solo.sendAction({ type: 'DEAL_OPENING' });
    solo.sendAction({ type: 'SELECT_CHIP', amount: 50000 });
    solo.sendAction({ type: 'PLACE_BET', bet: 'player' });
    check('v27 1인 지갑 = 잔액 + 미확정 베팅 (50,000 + 50,000 = 100,000)', solo.getSnapshot().seats[0].balance === 50000 && solo.getWalletBalance() === 100000);
    const w = solo.withdrawWallet();
    check('v27 withdrawWallet: 미확정 베팅 환불 후 100,000 반환 · 베팅 0', w === 100000 && solo.getWalletBalance() === 100000 && solo.getSnapshot().seats[0].totalBet === 0);
    solo.setWalletBalance(250000);
    check('v27 setWalletBalance(250,000) → 잔액 + localStorage redmaresort_baccarat_v22 balances.seat1 = 250,000',
      solo.getWalletBalance() === 250000 && JSON.parse(store.data.redmaresort_baccarat_v22).balances.seat1 === 250000, store.data.redmaresort_baccarat_v22);
    check('v27 setWalletBalance: 같은 값이면 저장 안 함(false)', solo.setWalletBalance(250000) === false);

    // 2) 방 만들기(방장 250,000) · 방 입장(게스트 175,000) — 100,000 덮어쓰기 금지
    const host = new OnlineTableAdapter({ role: 'host', code: '5555', nick: '태승', cid: 'h1', seed: 49, myBalance: 250000 });
    let hs = host.getSnapshot();
    check('v27 host room: 방장 좌석 1 = 250,000 (100,000 덮어쓰기 0) · 게스트 좌석은 아직 미채택', hs.seats[0].balance === 250000 && hs.seats[1].balance === 100000 && hs.online.guestWalletReady === false, [hs.seats[0].balance, hs.seats[1].balance]);
    const guest = new OnlineTableAdapter({ role: 'guest', code: '5555', nick: '오케이', cid: 'g1', myBalance: 175000 });
    let gs = guest.getSnapshot();
    check('v27 guest placeholder: 내 좌석 = 175,000', gs.seats[1].balance === 175000);
    guest._onSnap({ snap: host.getSnapshot() });
    gs = guest.getSnapshot();
    check('v27 guest: 방장이 채택하기 전 스냅샷이 와도 100,000으로 덮지 않고 내 175,000 유지', gs.seats[1].balance === 175000 && gs.online.guestWalletReady === false);
    host._onHello({ nick: '오케이', balance: 175000 });
    hs = host.getSnapshot();
    check('v27 host: hello에 실린 게스트 1인 보유 레드를 좌석 2에 채택 → 175,000 · guestWalletReady', hs.seats[1].balance === 175000 && hs.online.guestWalletReady === true, hs.seats[1].balance);
    host._onHello({ nick: '오케이', balance: 100000 });
    check('v27 host: 반복 hello는 방 잔액을 다시 덮어쓰지 않는다 (175,000 유지)', host.getSnapshot().seats[1].balance === 175000);
    guest._onSnap({ snap: host.getSnapshot() });
    gs = guest.getSnapshot();
    check('v27 guest: 채택된 스냅샷 → 175,000 · guestWalletReady true', gs.seats[1].balance === 175000 && gs.online.guestWalletReady === true);

    // 3) 1판(seed 49: PLAYER 승) 정산 — 방장 PLAYER 10,000 · 게스트 BANKER 5,000
    host.sendAction({ type: 'DEAL_OPENING' });
    host.sendAction({ type: 'SELECT_CHIP', amount: 10000 });
    host.sendAction({ type: 'PLACE_BET', bet: 'player' });
    host.sendAction({ type: 'READY' });
    host._onIntent({ seq: 1, nick: '오케이', action: { type: 'PLACE_BET', bet: 'banker', amount: 5000 } });
    host._onIntent({ seq: 2, nick: '오케이', action: { type: 'READY', on: true } });
    const d = host.sendAction({ type: 'DEAL' });
    host.sendAction({ type: 'SETTLE' });
    hs = host.getSnapshot();
    check('v27 settle: PLAYER 승 → 방장 250,000 + 10,000 = 260,000 · 게스트 175,000 − 5,000 = 170,000',
      d.ok === true && hs.lastResult && hs.lastResult.winner === 'player' && hs.seats[0].balance === 260000 && hs.seats[1].balance === 170000,
      [hs.lastResult && hs.lastResult.winner, hs.seats[0].balance, hs.seats[1].balance]);
    guest._onSnap({ snap: host.getSnapshot() });
    gs = guest.getSnapshot();
    check('v27 settle mirrored to guest: 내 좌석 170,000', gs.seats[1].balance === 170000);
    // 각자 최신 잔액을 자기 1인 지갑(localStorage)에 즉시 저장 (app.js render → 전화면 동일 동작)
    const hStore = { data: {}, getItem(k) { return this.data[k] || null; }, setItem(k, v) { this.data[k] = String(v); } };
    const gStore = { data: {}, getItem(k) { return this.data[k] || null; }, setItem(k, v) { this.data[k] = String(v); } };
    const hSolo = new LocalTableAdapter({ storage: hStore, seed: 1 });
    const gSolo = new LocalTableAdapter({ storage: gStore, seed: 1 });
    hSolo.setWalletBalance(hs.seats[0].balance);
    gSolo.setWalletBalance(gs.seats[1].balance);
    check('v27 localStorage 즉시 저장: host seat1 260,000 · guest seat1 170,000',
      JSON.parse(hStore.data.redmaresort_baccarat_v22).balances.seat1 === 260000 && JSON.parse(gStore.data.redmaresort_baccarat_v22).balances.seat1 === 170000);

    // 4) 게스트가 미확정 베팅을 걸고 연결 끊김 → 방장이 좌석 2 베팅 환불 (레드 증발 0) · 재입장 시 최신 지갑 채택
    const host2 = new OnlineTableAdapter({ role: 'host', code: '5556', nick: '태승', cid: 'h2', seed: 7, myBalance: 250000 });
    host2._onHello({ nick: '오케이', balance: 175000 });
    host2.sendAction({ type: 'DEAL_OPENING' });
    host2._onIntent({ seq: 1, nick: '오케이', action: { type: 'PLACE_BET', bet: 'player', amount: 50000 } });
    let h2s = host2.getSnapshot();
    check('v27 guest pending bet 50,000 → 좌석 2 잔액 125,000 (+ 베팅 50,000)', h2s.seats[1].balance === 125000 && h2s.seats[1].totalBet === 50000);
    host2._onPresence([]);
    h2s = host2.getSnapshot();
    check('v27 게스트 연결 끊김 → 미확정 베팅 환불: 좌석 2 = 175,000 · bets 0 · guestWalletReady false', h2s.seats[1].balance === 175000 && h2s.seats[1].totalBet === 0 && h2s.online.guestWalletReady === false, [h2s.seats[1].balance, h2s.seats[1].totalBet]);
    host2._onHello({ nick: '오케이', balance: 160000 });
    check('v27 재입장한 게스트가 들고 온 지갑(160,000)을 다시 채택', host2.getSnapshot().seats[1].balance === 160000);
  }

  /* ---------------------------------------------------- Big Road ------- */
  {
    const H = (seq) => Array.from(seq).map((ch) => ({ winner: ch === 'P' ? 'player' : ch === 'B' ? 'banker' : 'tie', playerPair: false, bankerPair: false }));
    eq('empty road', buildBigRoad([]), { rows: 6, cols: 0, cells: [] });

    let road = buildBigRoad(H('PB'));
    eq('P,B → two columns row 0', road.cells.map((c) => [c.col, c.row, c.type]), [[0, 0, 'P'], [1, 0, 'B']]);
    check('P,B cols=2', road.cols === 2);

    road = buildBigRoad(H('PPP'));
    eq('PPP stacks one column', road.cells.map((c) => [c.col, c.row, c.type]), [[0, 0, 'P'], [0, 1, 'P'], [0, 2, 'P']]);

    road = buildBigRoad(H('PBPB'));
    eq('PBPB alternating columns', road.cells.map((c) => [c.col, c.row, c.type]), [[0, 0, 'P'], [1, 0, 'B'], [2, 0, 'P'], [3, 0, 'B']]);

    road = buildBigRoad(H('PPPPPPP')); // 7 in a row → dragon tail
    eq('7 P → dragon tail bends right on bottom row', road.cells.map((c) => [c.col, c.row]), [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [1, 5]]);
    check('dragon tail cols=2', road.cols === 2);

    road = buildBigRoad([...H('PPPPPPP'), { winner: 'banker', playerPair: false, bankerPair: false }]);
    // v20 — the colour switch starts at row 0 of the column right after the previous
    // streak's BASE column (col 1), NOT after the end of its dragon tail (col 2).
    eq('after dragon tail, switch opens next column at baseCol+1 (row 0)', road.cells[road.cells.length - 1], { col: 1, row: 0, type: 'B', ties: 0, pPair: false, bPair: false, seq: 7 });

    road = buildBigRoad(H('PTB'));
    eq('tie adds slash to last cell', [road.cells[0].ties, road.cells.length, road.cells[1].col, road.cells[1].type], [1, 2, 1, 'B']);

    road = buildBigRoad(H('PTTP'));
    eq('ties keep the column run', road.cells.map((c) => [c.col, c.row, c.type, c.ties]), [[0, 0, 'P', 2], [0, 1, 'P', 0]]);

    road = buildBigRoad(H('TPB'));
    eq('leading tie opens its own column', road.cells.map((c) => [c.col, c.row, c.type]), [[0, 0, 'T'], [1, 0, 'P'], [2, 0, 'B']]);

    road = buildBigRoad([
      { winner: 'player', playerPair: true, bankerPair: false },
      { winner: 'banker', playerPair: false, bankerPair: true },
    ]);
    eq('pair flags attached to their cells', road.cells.map((c) => [c.pPair, c.bPair]), [[true, false], [false, true]]);

    road = buildBigRoad(H('PPBPPPB'));
    eq('alternating runs build columns', road.cells.map((c) => [c.col, c.row, c.type]),
      [[0, 0, 'P'], [0, 1, 'P'], [1, 0, 'B'], [2, 0, 'P'], [2, 1, 'P'], [2, 2, 'P'], [3, 0, 'B']]);
  }

  /* ---------------------------------------- Big Road v20 — authentic dragon tail ---- */
  {
    const H = (seq) => Array.from(seq).map((ch) => ({ winner: ch === 'P' ? 'player' : 'banker', playerPair: false, bankerPair: false }));
    // B×8 → col0 rows0-5 + dragon tail (5,1),(5,2); P×3 must start at (row 0, baseCol+1) = (0,1)
    let road = buildBigRoad(H('BBBBBBBBPPP'));
    const bCells = road.cells.filter((c) => c.type === 'B').map((c) => [c.col, c.row]);
    const pCells = road.cells.filter((c) => c.type === 'P').map((c) => [c.col, c.row]);
    eq('B×8: vertical column + dragon tail bends right on bottom row', bCells, [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [1, 5], [2, 5]]);
    eq('B×8, P×3: P first cell is (row 0, baseCol+1) = (0,1) right above the dragon tail', pCells, [[1, 0], [1, 1], [1, 2]]);
    check('no duplicate grid cells', new Set(road.cells.map((c) => `${c.col},${c.row}`)).size === road.cells.length);
    check('cols after B×8, P×3 = 3 (col 0..2)', road.cols === 3, road.cols);

    // P after B×8: descends col1; below row5 is B's tail → turns right IN PLACE at row 4
    road = buildBigRoad(H('BBBBBBBBPPPPPPP'));
    const p7 = road.cells.filter((c) => c.type === 'P').map((c) => [c.col, c.row]);
    eq('P after B×8: descends col1 to row4, then turns right in place when the cell below is B tail', p7, [[1, 0], [1, 1], [1, 2], [1, 3], [1, 4], [2, 4], [3, 4]]);
    // next colour after P×7 starts at P.baseCol+1 = col2 row0 (free) even though P tail sits at (4,2),(4,3)
    road = buildBigRoad(H('BBBBBBBBPPPPPPPB'));
    const lastB = road.cells[road.cells.length - 1];
    eq('new streak after blocked dragon tail starts at prev base+1 (0,2)', [lastB.col, lastB.row, lastB.type], [2, 0, 'B']);

    // mixed long runs — replay and verify the authentic placement rule on every cell
    road = buildBigRoad(H('BBBBBBB' + 'PPPPPPPP' + 'BBB' + 'PP' + 'BBBBBBBB'));
    let ruleOk = true;
    {
      const occ = new Set();
      let cur = null;
      for (const cell of road.cells) {
        let want;
        if (cur && cur.type === cell.type) {
          const belowFree = cur.row + 1 < 6 && !occ.has(`${cur.col},${cur.row + 1}`);
          want = belowFree ? [cur.col, cur.row + 1] : [cur.col + 1, cur.row];
          if (!belowFree) while (occ.has(`${want[0]},${want[1]}`)) want[0] += 1;
        } else {
          let b = cur ? cur.baseCol + 1 : 0;
          while (occ.has(`${b},0`)) b += 1;
          want = [b, 0];
          cur = { type: cell.type, baseCol: b };
        }
        if (cell.col !== want[0] || cell.row !== want[1]) ruleOk = false;
        cur.col = cell.col;
        cur.row = cell.row;
        occ.add(`${cell.col},${cell.row}`);
      }
    }
    const uniq = new Set(road.cells.map((c) => `${c.col},${c.row}`)).size === road.cells.length;
    check('authentic dragon-tail placement rule holds on a mixed long-run history (no overlaps)', uniq && ruleOk);

    // ---- derived roads (중국점 3종) — same authentic placement + Ask Road replay intact ----
    const hist = [];
    for (let i = 0; i < 14; i++) hist.push({ winner: i % 2 === 0 ? 'player' : 'banker' });
    hist.push({ winner: 'player' }, { winner: 'player' }, { winner: 'banker' });
    const dr = buildDerivedRoads(hist);
    check('derived roads expose 3 keys', ['bigEyeBoy', 'smallRoad', 'cockroachPig'].every((k) => dr[k] && Array.isArray(dr[k].cells)));
    let allDerivedOk = true;
    const badDerived = [];
    for (const key of ['bigEyeBoy', 'smallRoad', 'cockroachPig']) {
      const rd = dr[key];
      const seen = new Set();
      const occ = new Set();
      let cur = null;
      for (const cell of rd.cells) {
        if (seen.has(`${cell.col},${cell.row}`)) { allDerivedOk = false; badDerived.push(`${key}: dup ${cell.col},${cell.row}`); }
        seen.add(`${cell.col},${cell.row}`);
        if (cell.col < 0 || cell.row < 0 || cell.row > 5) { allDerivedOk = false; badDerived.push(`${key}: range`); }
        let want;
        if (cur && cur.color === cell.color) {
          const belowFree = cur.row + 1 < 6 && !occ.has(`${cur.col},${cur.row + 1}`);
          want = belowFree ? [cur.col, cur.row + 1] : [cur.col + 1, cur.row];
          if (!belowFree) while (occ.has(`${want[0]},${want[1]}`)) want[0] += 1;
        } else {
          let b = cur ? cur.baseCol + 1 : 0;
          while (occ.has(`${b},0`)) b += 1;
          want = [b, 0];
          cur = { color: cell.color, baseCol: b };
        }
        if (cell.col !== want[0] || cell.row !== want[1]) { allDerivedOk = false; badDerived.push(`${key}: cell ${cell.seq} at ${cell.col},${cell.row} want ${want}`); }
        cur.col = cell.col;
        cur.row = cell.row;
        occ.add(`${cell.col},${cell.row}`);
      }
      const maxCol = rd.cells.length ? Math.max(...rd.cells.map((c) => c.col)) : -1;
      if (rd.cols !== maxCol + 1) { allDerivedOk = false; badDerived.push(`${key}: cols ${rd.cols}`); }
    }
    check('derived roads follow the same authentic dragon-tail placement with zero overlaps', allDerivedOk, badDerived.slice(0, 8).join('; '));
    const beb = dr.bigEyeBoy.cells;
    check('Big Eye Boy has a dragon-tail run on alternating history (bends right on row 5)', beb.some((c) => c.row === 5 && c.col >= 1), beb.map((c) => [c.col, c.row, c.color]).join(' '));
    const nextP = buildDerivedRoads(hist.concat([{ winner: 'player' }]));
    const nextB = buildDerivedRoads(hist.concat([{ winner: 'banker' }]));
    const deriveGrow = ['bigEyeBoy', 'smallRoad', 'cockroachPig'].every((k) =>
      (nextP[k].cells.length === dr[k].cells.length || nextP[k].cells.length === dr[k].cells.length + 1) &&
      (nextB[k].cells.length === dr[k].cells.length || nextB[k].cells.length === dr[k].cells.length + 1));
    check('Ask Road replay: appending one hypothetical P or B adds at most one derived mark per road', deriveGrow);
  }

  /* ------------------------------------------- v23 JACKPOT MISSION ---- */
  {
    const rng = createRng(20270102);
    const pairs = jackpotNaturalPairs();
    check('v23 jackpot pairs: only distinct cards forming Natural 8 or Natural 9', pairs.length > 100 && pairs.every(([a, b]) => {
      const t = (cardValue(a) + cardValue(b)) % 10;
      return (t === 8 || t === 9) && !(a.r === b.r && a.s === b.s);
    }), pairs.length);
    let okDraw = true;
    const seenFaces = new Set();
    for (let i = 0; i < 400; i++) {
      const c = pickJackpotMissionCards(rng);
      const t = (cardValue(c[0]) + cardValue(c[1])) % 10;
      if (!(c.length === 2 && (t === 8 || t === 9) && !(c[0].r === c[1].r && c[0].s === c[1].s) && SUITS.includes(c[0].s) && RANKS.includes(c[0].r))) okDraw = false;
      seenFaces.add(c[0].r + c[0].s);
      seenFaces.add(c[1].r + c[1].s);
    }
    check('v23 pickJackpotMissionCards: 400 random missions are all Natural 8/9 distinct-card pairs', okDraw);
    check('v23 pickJackpotMissionCards: spreads across the deck (≥ 40 distinct card faces in 400 draws)', seenFaces.size >= 40, seenFaces.size);
    const g1 = createRng(99);
    const g2 = createRng(99);
    eq('v23 jackpotGap deterministic for a seed', Array.from({ length: 12 }, () => jackpotGap(g1)), Array.from({ length: 12 }, () => jackpotGap(g2)));
    const gaps = new Set(Array.from({ length: 600 }, () => jackpotGap(rng)));
    check('v23 jackpotGap only 5..10 and hits both ends', [...gaps].every((n) => n >= 5 && n <= 10) && gaps.has(5) && gaps.has(10), [...gaps].sort().join(','));
    check('v23 isJackpotMatch: order irrelevant exact rank+suit', isJackpotMatch([{ r: '9', s: 'H' }, { r: 'K', s: 'S' }], [{ r: 'K', s: 'S' }, { r: '9', s: 'H' }]) === true);
    check('v23 isJackpotMatch: same ranks, different suits → false', isJackpotMatch([{ r: '9', s: 'H' }, { r: 'K', s: 'D' }], [{ r: 'K', s: 'S' }, { r: '9', s: 'H' }]) === false);
    check('v23 isJackpotMatch: same suit different rank → false', isJackpotMatch([{ r: '9', s: 'H' }, { r: 'K', s: 'S' }], [{ r: '8', s: 'S' }, { r: '9', s: 'H' }]) === false);
    eq('v23 normalizeJackpotCards accepts "KS"/"9H" strings', normalizeJackpotCards(['KS', '9H']), [{ r: 'K', s: 'S' }, { r: '9', s: 'H' }]);
    check('v23 normalizeJackpotCards rejects duplicate / invalid cards', normalizeJackpotCards(['KS', 'KS']) === null && normalizeJackpotCards(['KS']) === null && normalizeJackpotCards(['ZZ', '9H']) === null);
  }
  {
    // adapter: 5~10 round schedule · mission clearing · no bonus leak across 45 auto rounds
    const a = new LocalTableAdapter({ storage: null, seed: 20270102 });
    const firstNext = a.getSnapshot().jackpot.nextRound;
    check('v23 fresh table: first mission scheduled 5..10 rounds ahead', firstNext >= 5 && firstNext <= 10, firstNext);
    const missionRounds = [];
    let prevMission = null;
    let allOk = true;
    for (let i = 0; i < 45; i++) {
      const r = a.sendAction({ type: 'DEAL_OPENING' });
      if (!r.ok) { allOk = false; break; }
      a.sendAction({ type: 'SELECT_CHIP', amount: 1000 });
      const bid = a.sendAction({ type: 'PLACE_BET', bet: 'player' });
      if (!bid.ok) { allOk = false; break; }
      const rnd = a.getSnapshot().round;
      if (rnd.mission) {
        missionRounds.push(rnd.roundNo);
        if (prevMission == null && !(rnd.roundNo >= 5 && rnd.roundNo <= 10)) allOk = false;
        if (prevMission != null && !(rnd.roundNo - prevMission >= 5 && rnd.roundNo - prevMission <= 10)) allOk = false;
        prevMission = rnd.roundNo;
      }
      const d = a.sendAction({ type: 'DEAL' });
      const st = a.sendAction({ type: 'SETTLE' });
      if (!d.ok || !st.ok) { allOk = false; break; }
      if (a.getSnapshot().jackpot.current !== null) allOk = false;
    }
    check('v23 adapter: 45 auto rounds — missions fire every 5..10 rounds and clear on settle', allOk && missionRounds.length >= 4 && missionRounds.length <= 9, missionRounds.join(','));
  }
  {
    // exact match → stake ×10 bonus, credited apart from the regular payout
    const a = new LocalTableAdapter({ storage: null, seed: 7 });
    a.shoe = createStackedShoe(['9H', '2C', 'KS', '3D']); // P: 9♥ K♠ = natural 9 · B: 2♣ 3♦ = 5
    a.sendAction({ type: 'DEAL_OPENING' });
    const forced = a.sendAction({ type: 'FORCE_JACKPOT_MISSION', cards: ['KS', '9H'] }); // reversed order
    check('v23 FORCE_JACKPOT_MISSION attaches mission to the current pre-dealt round', forced.ok && forced.mode === 'current' && !!a.getSnapshot().round.mission);
    a.sendAction({ type: 'SELECT_CHIP', amount: 10000 });
    a.sendAction({ type: 'PLACE_BET', bet: 'player' });
    a.sendAction({ type: 'DEAL' });
    const dealSnap = a.getSnapshot();
    check('v23 exact-match round is a PLAYER natural win', dealSnap.round.winner === 'player' && dealSnap.round.natural === true && dealSnap.round.playerTotal === 9);
    a.sendAction({ type: 'SETTLE' });
    const s1 = a.getSnapshot();
    const jp1 = s1.lastResult.jackpot;
    check('v23 JACKPOT hit: exact match (order irrelevant) → hit · multiplier 10 · stake 10,000 → bonus 100,000',
      !!jp1 && jp1.hit === true && jp1.exact === true && jp1.multiplier === 10 && jp1.bonusTotal === 100000 && jp1.winners.length === 1 && jp1.winners[0].stake === 10000 && jp1.winners[0].bonus === 100000, JSON.stringify(jp1));
    eq('v23 balance after jackpot = deposit − stake + regular win + ×10 bonus (210,000)', s1.seats[0].balance, 210000);
    eq('v23 regular net stays separate from the jackpot bonus (net +10,000)', s1.lastResult.payouts[0].net, 10000);
    check('v23 jackpot.current cleared after settle', s1.jackpot.current === null);
  }
  {
    // same ranks, different suit → normal win only, NO jackpot
    const a = new LocalTableAdapter({ storage: null, seed: 8 });
    a.shoe = createStackedShoe(['9H', '2C', 'KS', '3D']);
    a.sendAction({ type: 'DEAL_OPENING' });
    a.sendAction({ type: 'FORCE_JACKPOT_MISSION', cards: [{ r: 'K', s: 'D' }, { r: '9', s: 'H' }] });
    a.sendAction({ type: 'SELECT_CHIP', amount: 10000 });
    a.sendAction({ type: 'PLACE_BET', bet: 'player' });
    a.sendAction({ type: 'DEAL' });
    a.sendAction({ type: 'SETTLE' });
    const s = a.getSnapshot();
    check('v23 same numbers different suit: exact=false · hit=false · no bonus', !!s.lastResult.jackpot && s.lastResult.jackpot.exact === false && s.lastResult.jackpot.hit === false && s.lastResult.jackpot.bonusTotal === 0);
    eq('v23 normal win only: 100,000 − 10,000 + 20,000 = 110,000', s.seats[0].balance, 110000);
  }
  {
    // exact match but the player did NOT bet the winning side → no jackpot
    const a = new LocalTableAdapter({ storage: null, seed: 9 });
    a.shoe = createStackedShoe(['9H', '2C', 'KS', '3D']);
    a.sendAction({ type: 'DEAL_OPENING' });
    a.sendAction({ type: 'FORCE_JACKPOT_MISSION', cards: ['9H', 'KS'] });
    a.sendAction({ type: 'SELECT_CHIP', amount: 5000 });
    a.sendAction({ type: 'PLACE_BET', bet: 'banker' });
    a.sendAction({ type: 'DEAL' });
    a.sendAction({ type: 'SETTLE' });
    const s = a.getSnapshot();
    check('v23 exact match but bet on the losing side → exact=true · hit=false · no bonus', s.lastResult.jackpot.exact === true && s.lastResult.jackpot.hit === false && s.lastResult.jackpot.winners.length === 0);
    eq('v23 losing-side bet balance 95,000 (no jackpot)', s.seats[0].balance, 95000);
  }
  {
    // 2 seats: only the winning-side stake earns the ×10 bonus
    const a = new LocalTableAdapter({ storage: null, seed: 10 });
    a.sendAction({ type: 'SET_MODE', mode: 2 });
    a.shoe = createStackedShoe(['9H', '2C', 'KS', '3D']);
    a.sendAction({ type: 'DEAL_OPENING' });
    a.sendAction({ type: 'FORCE_JACKPOT_MISSION', cards: ['KS', '9H'] });
    a.sendAction({ type: 'SELECT_CHIP', amount: 10000 });
    a.sendAction({ type: 'SELECT_SEAT', index: 0 });
    a.sendAction({ type: 'PLACE_BET', bet: 'player' });
    a.sendAction({ type: 'PLACE_BET', bet: 'banker' });
    a.sendAction({ type: 'SELECT_SEAT', index: 1 });
    a.sendAction({ type: 'SELECT_CHIP', amount: 5000 });
    a.sendAction({ type: 'PLACE_BET', bet: 'banker' });
    a.sendAction({ type: 'DEAL' });
    a.sendAction({ type: 'SETTLE' });
    const s = a.getSnapshot();
    check('v23 2 seats: only the winning-side stake earns ×10 (seat0 player 10,000 → 100,000; seat1 no win)',
      s.lastResult.jackpot.hit === true && s.lastResult.jackpot.bonusTotal === 100000 && s.lastResult.jackpot.winners.length === 1 && s.lastResult.jackpot.winners[0].seatIndex === 0,
      JSON.stringify(s.lastResult.jackpot));
    eq('v23 2 seats balances (200,000 · 95,000)', s.seats.map((x) => x.balance), [200000, 95000]);
  }
  {
    // forced mission queued for the NEXT dealt round (no current round) + schedule jumps 5..10 after it
    const a = new LocalTableAdapter({ storage: null, seed: 11 });
    a.shoe = createStackedShoe(['9H', '2C', 'KS', '3D']);
    const q = a.sendAction({ type: 'FORCE_JACKPOT_MISSION', cards: ['KS', '9H'] });
    check('v23 forced mission with no round → queued for the next dealt round', q.ok && q.mode === 'next');
    a.sendAction({ type: 'DEAL_OPENING' });
    const s = a.getSnapshot();
    check('v23 queued mission appears on the next DEAL_OPENING with the forced cards', !!s.round.mission && s.round.mission.cards[0].r === 'K' && s.round.mission.cards[0].s === 'S' && s.round.mission.cards[1].r === '9' && s.round.mission.cards[1].s === 'H');
    check('v23 next mission rescheduled 5..10 rounds after this one', s.jackpot.nextRound >= s.round.roundNo + 5 && s.jackpot.nextRound <= s.round.roundNo + 10, s.jackpot.nextRound);
  }

  /* ---------------------------------------------------- formatting ----- */
  eq('formatRed', [formatRed(1000000), formatRed(0), formatRed(95000)], ['1,000,000', '0', '95,000']);
  eq('shortRed', [shortRed(1000), shortRed(5000), shortRed(10000), shortRed(50000), shortRed(100000)], ['1K', '5K', '10K', '50K', '100K']);

  const passed = results.filter((r) => r.ok).length;
  const failed = results.length - passed;
  return { total: results.length, passed, failed, results: results.slice() };
}
