/* ============================================================
   레드마 슬롯 — 4×4 · 10라인 확률·배당 엔진 (v47 · RTP 114.79%)
   · 16칸 독립 가중 추첨 (100칸 가중 스트립: 22/20/19/17/6/5/3/8 — v47 WILD 8%, 챔피언 백마 3)
   · v47: 1스핀 500 레드 · 라인베팅 50 레드 · 배당 전면 ×0.5 · WILD 8%
   · v47: WILD×4(레드마 4매치) 한 줄 확률 0.0041% (10라인 전체 약 1/2,441스핀) · WILD×4 잭팟 기대 RTP 24.58% 포함 114.79% (전수 열거 정확값)
   · 10라인 = 가로 4 + 세로 4 + 대각선 2
   · 4매치 메인 + 3매치 소당첨(3칸 창 2개) · WILD 만능 대체(자연 1개 이상) · WILD×4 = 300,000 잭팟
   · 라인당 최고 배당 1개 지급 · 여러 라인 동시 당첨 합산
   · 1스핀 500 레드 (10라인 × 라인베팅 50 레드)
   설계서: work/redma-slot/math-design-v1.md (v43까지 전수 열거 정확값 95.0061%) · v47 가중치 전수 열거 정확값 114.79%
   ============================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RedmaSlotEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SYMBOLS = ['horseshoe', 'whip', 'saddle', 'carrot', 'trophy', 'goldsilk', 'champion', 'wild'];
  var NAMES = ['편자', '채찍', '안장', '당근', '우승 트로피', '골드 실크', '챔피언 백마', '레드마 WILD'];
  var EN = ['HORSESHOE', 'WHIP', 'SADDLE', 'CARROT', 'TROPHY', 'GOLD SILK', 'CHAMPION', 'REDMA WILD'];
  var WEIGHTS = [22, 20, 19, 17, 6, 5, 3, 8];          /* 100칸 가중 스트립 (합 100) — v47: WILD 8% · 챔피언 백마 3 (RTP 114.79%) */
  var WILD = 7;
  var N = 8;
  var BET = 500;           /* 1스핀 총 베팅 (레드) — v47: 1,000 → 500 */
  var LINE_BET = 50;       /* 라인당 베팅 = BET / 10 — v47: 100 → 50 */
  var PAY4 = [900, 1200, 1700, 1800, 4500, 9000, 45000, 300000];   /* v47: 전면 ×0.5 */
  var PAY3 = [20, 25, 30, 40, 100, 200, 750, 2500];                 /* v47: 전면 ×0.5 */
  var GRADE4 = ['low', 'low', 'low', 'low', 'mid', 'mid', 'high', 'wild'];

  /* 4×4 격자 좌표 (r행 c열, 0부터) — 가로 4 · 세로 4 · 대각선 2 */
  var LINES = [
    [[0, 0], [0, 1], [0, 2], [0, 3]],
    [[1, 0], [1, 1], [1, 2], [1, 3]],
    [[2, 0], [2, 1], [2, 2], [2, 3]],
    [[3, 0], [3, 1], [3, 2], [3, 3]],
    [[0, 0], [1, 0], [2, 0], [3, 0]],
    [[0, 1], [1, 1], [2, 1], [3, 1]],
    [[0, 2], [1, 2], [2, 2], [3, 2]],
    [[0, 3], [1, 3], [2, 3], [3, 3]],
    [[0, 0], [1, 1], [2, 2], [3, 3]],
    [[0, 3], [1, 2], [2, 1], [3, 0]]
  ];
  var LINE_NAMES = ['가로 1', '가로 2', '가로 3', '가로 4', '세로 1', '세로 2', '세로 3', '세로 4', '대각선 ↘', '대각선 ↙'];
  var LINE_IDX = LINES.map(function (ln) { return ln.map(function (rc) { return rc[0] * 4 + rc[1]; }); });

  /* 100칸 가중 스트립 룩업표 (0~99 → 심볼) */
  var STRIP = [];
  for (var si = 0; si < N; si++) { for (var k = 0; k < WEIGHTS[si]; k++) STRIP.push(si); }

  /* ---------- 난수: 0~99 균등 정수 (crypto 거부 샘플링, 없으면 Math.random) ---------- */
  function makeRng() {
    var c = (typeof crypto !== 'undefined' && crypto && typeof crypto.getRandomValues === 'function') ? crypto : null;
    if (c) {
      var buf = new Uint32Array(1);
      var LIMIT = 4294967200; /* 100 * floor(2^32 / 100) */
      return function rng100() {
        for (var i = 0; i < 200; i++) {
          c.getRandomValues(buf);
          if (buf[0] < LIMIT) return buf[0] % 100;
        }
        return Math.floor(Math.random() * 100);
      };
    }
    return function rng100() { return Math.floor(Math.random() * 100); };
  }

  /* ---------- 16칸 독립 추첨 (행 우선: index = r*4 + c) ---------- */
  function drawGrid(rng100) {
    var g = new Array(16);
    for (var i = 0; i < 16; i++) g[i] = STRIP[rng100()];
    return g;
  }

  /* ---------- 한 라인 판정 (설계서 §1.3 — 최고 배당 1개) ---------- */
  function matchWindow(cells, idxs, s) {
    var nat = false;
    for (var k = 0; k < idxs.length; k++) {
      var v = cells[idxs[k]];
      if (v === s) { if (s !== WILD) nat = true; }
      else if (v !== WILD) return false;
    }
    if (s === WILD) return true;   /* 모두 WILD일 때만 여기 도달 */
    return nat;                     /* 자연 심볼 1개 이상 필요 */
  }

  function evalLine(cells) {
    /* cells: 길이 4 (심볼 id) */
    var best = 0, kind = null, sym = -1, win = -1, fourAmt = 0;
    var full = [0, 1, 2, 3];
    var s;
    for (s = 0; s < N; s++) {
      if (matchWindow(cells, full, s)) {
        if (PAY4[s] > fourAmt) fourAmt = PAY4[s];       /* 4매치 존재 기록 (관리변량 검산용) */
        if (PAY4[s] > best) { best = PAY4[s]; kind = '4'; sym = s; win = -1; }
      }
    }
    for (var st = 0; st < 2; st++) {
      var w = [st, st + 1, st + 2];
      for (s = 0; s < N; s++) {
        if (PAY3[s] > best && matchWindow(cells, w, s)) {
          best = PAY3[s]; kind = '3'; sym = s; win = st;
        }
      }
    }
    if (!kind) return null;
    return { amount: best, kind: kind, sym: sym, window: win, fourAmt: fourAmt };
  }

  /* ---------- 16칸 격자 전체 판정 ---------- */
  function evaluate(grid) {
    var lines = [];
    var total = 0, fourTotal = 0;
    for (var li = 0; li < LINES.length; li++) {
      var idx = LINE_IDX[li];
      var cells = [grid[idx[0]], grid[idx[1]], grid[idx[2]], grid[idx[3]]];
      var r = evalLine(cells);
      if (r) fourTotal += (r.fourAmt || 0);
      if (!r) continue;
      var cellsUsed = r.kind === '4' ? idx.slice() : [idx[r.window], idx[r.window + 1], idx[r.window + 2]];
      var entry = {
        line: li, lineName: LINE_NAMES[li], kind: r.kind, sym: r.sym, name: NAMES[r.sym],
        amount: r.amount, window: r.window, cells: cellsUsed,
        grade: r.kind === '4' ? GRADE4[r.sym] : 'small'
      };
      lines.push(entry);
      total += r.amount;
    }
    var has4 = false, hasJackpot = false, hasHigh = false, hasMid = false, hasSmall4 = false, has3 = false;
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i];
      if (l.kind === '4') {
        has4 = true;
        if (l.sym === WILD) hasJackpot = true;
        else if (l.grade === 'high') hasHigh = true;
        else if (l.grade === 'mid') hasMid = true;
        else hasSmall4 = true;
      } else if (l.kind === '3') has3 = true;
    }
    return {
      total: total, fourTotal: fourTotal, lines: lines,
      has4: has4, hasJackpot: hasJackpot, hasHigh: hasHigh, hasMid: hasMid, hasSmall4: hasSmall4, has3: has3
    };
  }

  function spin(rng100) {
    var grid = drawGrid(rng100 || makeRng());
    var ev = evaluate(grid);
    ev.grid = grid;
    return ev;
  }

  /* ---------- 해석적 정확값 (라인 4칸 전수 열거 8⁴ = 4,096) ---------- */
  function exactLineEnumeration() {
    var p = WEIGHTS.map(function (w) { return w / 100; });
    var sum = 0, hitProb = 0, fourProb = 0;
    var byGrade = { small: 0, low: 0, mid: 0, high: 0, jackpot: 0 };
    var a, b, c, d;
    for (a = 0; a < N; a++) for (b = 0; b < N; b++) for (c = 0; c < N; c++) for (d = 0; d < N; d++) {
      var pr = p[a] * p[b] * p[c] * p[d];
      var r = evalLine([a, b, c, d]);
      if (!r) continue;
      sum += pr * r.amount;
      hitProb += pr;
      if (r.kind === '4') {
        fourProb += pr;
        if (r.sym === WILD) byGrade.jackpot += pr * r.amount;
        else byGrade[GRADE4[r.sym]] += pr * r.amount;
      } else byGrade.small += pr * r.amount;
    }
    return {
      rtp: sum / LINE_BET,
      lineHitProb: hitProb,
      lineFourProb: fourProb,
      contrib: {
        small: byGrade.small / LINE_BET,
        low: byGrade.low / LINE_BET,
        mid: byGrade.mid / LINE_BET,
        high: byGrade.high / LINE_BET,
        jackpot: byGrade.jackpot / LINE_BET
      }
    };
  }

  /* ---------- 배당표 공개용 확률 (라인 1개 기준) ---------- */
  function lineProbs() {
    var w = WEIGHTS[WILD] / 100;
    return WEIGHTS.map(function (wt, s) {
      var p = wt / 100;
      var p4 = s === WILD ? Math.pow(w, 4) : Math.pow(p + w, 4) - Math.pow(w, 4);
      var p3w = s === WILD ? Math.pow(w, 3) : Math.pow(p + w, 3) - Math.pow(w, 3);
      return { p4: p4, p3: p3w * 2 };
    });
  }

  var EXACT = exactLineEnumeration();

  return {
    SYMBOLS: SYMBOLS, NAMES: NAMES, EN: EN, WEIGHTS: WEIGHTS, WILD: WILD, N: N,
    BET: BET, LINE_BET: LINE_BET, PAY4: PAY4, PAY3: PAY3, GRADE4: GRADE4,
    LINES: LINES, LINE_NAMES: LINE_NAMES, LINE_IDX: LINE_IDX,
    RTP: EXACT.rtp, EXACT: EXACT,
    makeRng: makeRng, drawGrid: drawGrid, evalLine: evalLine, evaluate: evaluate, spin: spin,
    lineProbs: lineProbs
  };
});
