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
    // playRound auto-reshuffles a short shoe instead of running dry
    const shoe2 = new Shoe(100);
    while (shoe2.remaining > 17) shoe2.draw();
    const rr = playRound(shoe2);
    check('playRound auto-reshuffles a short shoe (remaining 17 < 20)', shoe2.remaining >= 410 && rr.dealOrder.length >= 4, `remaining=${shoe2.remaining}`);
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
