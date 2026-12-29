/* ============================================================
   🏆 레드마컵 경마 — 1단계 로컬 미리보기 (미커밋 · 미배포 · 실 DB 무접촉)
   - 30두 · 30기수 고정 DB(data.js)에서 매 경주 랜덤 10두(1~10번) 1:1 매칭 출주
   - 5분 × 10경주 미니 리그 · 전원 1,000,000 레드 시작 · 참가비 무료
   - 승식: 단승 / 복승 / 쌍승 · 간편 금액(10만·30만·50만·전액)
   - 실시간 예상 배당 · 3D 입체 트랙(Canvas 2D 원근) · 결승선 줌 · 누적 리더보드
   ============================================================ */
(function () {
  'use strict';

  var DATA = window.REDMA_CUP_DATA;
  if (!DATA) return;
  var META = DATA.meta;
  var HORSES = DATA.horses;
  var JOCKEYS = DATA.jockeys;
  var TOTAL_RACES = META.totalRaces;
  var COUNTDOWN_MS = META.raceIntervalMinutes * 60 * 1000;
  var START_RED = META.startRed;
  var RACE_DUR = 15.5;            /* 선두 골인 목표 시간(초) */

  var IS_EMBED = (function () { try { return window.parent !== window; } catch (e) { return false; } })();
  var GO_BACK = '../../index.html#redgame';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmt(n) { return Math.round(Number(n) || 0).toLocaleString('ko-KR'); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function avg(arr) { var s = 0; for (var i = 0; i < arr.length; i++) s += arr[i]; return arr.length ? s / arr.length : 0; }
  function smoothstep(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function round1(v) { return Math.round(v * 10) / 10; }
  function range(n) { var a = []; for (var i = 0; i < n; i++) a.push(i); return a; }
  function shuffle(arr, rng) { for (var i = arr.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)); var t = arr[i]; arr[i] = arr[j]; arr[j] = t; } return arr; }

  /* ---------- seeded random ---------- */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashStr(s) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function gauss(rng) {
    var u = 0, v = 0;
    while (u === 0) u = rng();
    while (v === 0) v = rng();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  var nowDate = new Date();
  var DATE_KEY = '' + nowDate.getFullYear() + pad2(nowDate.getMonth() + 1) + pad2(nowDate.getDate());

  /* ============================================================
     상태
  ============================================================ */
  var state = {
    raceNo: 1,
    phase: 'betting',           /* betting | racing | result */
    balance: START_RED,
    betType: 'win',
    selected: [],               /* field index 배열 */
    amount: 300000,
    bet: null,                  /* {type, picks:[idx], amount, odds, potential, won, payout} */
    field: [],
    baseOdds: null,
    market: [],
    analysis: [],
    bots: DATA.bots.map(function (b) { return { name: b.name, style: b.style, balance: START_RED, bet: null, prevRank: 0 }; }),
    rankBefore: null,
    results: null,
    leagueOver: false,
    endsAt: 0,
    nextMarketAt: 0,
    sound: true,
    /* 캔버스/카메라 */
    cw: 0, ch: 0, dpr: 1,
    camCur: null,
    raf: null, lastFrame: 0,
    leaderS: 0,
    simT: 0,
    firstFinish: null,
    flashUntil: 0,
    rankSig: '',
    rankOrder: [],
    rankMode: 'predict',
    /* 결승선 슬로우모션 사진 판정 리플레이 */
    replay: null,
    replayFrames: [],
    replayT: 0,
    replaySimT: 0,
    replayPaused: false,
    finalSim: null,
    resultShown: false,
    rpShown: 0,
    rpFlash: [false, false, false]
  };

  var $app = $('#app');
  var $raceNo = $('#raceNoVal');
  var $countdown = $('#countdownVal');
  var $countLabel = $('#countLabel');
  var $balance = $('#balanceVal');
  var $horseGrid = $('#horseGrid');
  var $betTypes = $('#betTypes');
  var $pickSlot = $('#pickSlot');
  var $amountInput = $('#amountInput');
  var $betPreview = $('#betPreview');
  var $registerBtn = $('#registerBtn');
  var $analysisList = $('#analysisList');
  var $anRace = $('#anRace');
  var $boardList = $('#boardList');
  var $liveRank = $('#liveRank');
  var $stagePill = $('#stagePill');
  var $stageWait = $('#stageWait');
  var $stageWaitTime = $('#stageWaitTime');
  var $stageWaitSub = $('#stageWaitSub');
  var $stageWaitLabel = $('#stageWaitLabel');
  var $stageResult = $('#stageResult');
  var $stageFlash = $('#stageFlash');
  var $startNowBtn = $('#startNowBtn');
  var $toast = $('#toast');
  var canvas = $('#trackCanvas');
  /* 진짜 3D (Three.js · WebGL) — 미지원/실패 시 기존 Canvas 2D 안전 폴백 */
  var T3D = null;
  try {
    if (window.REDMA_CUP_3D && window.REDMA_CUP_3D.isSupported && window.REDMA_CUP_3D.isSupported()) T3D = window.REDMA_CUP_3D.create(canvas);
  } catch (e) { T3D = null; }
  var ctx = T3D ? null : canvas.getContext('2d');
  var $replayUi = $('#replayUi');
  var $replayPodium = $('#replayPodium');
  var $replayFlash = $('#replayFlash');
  var $replaySkipBtn = $('#replaySkipBtn');

  /* ============================================================
     SFX (WebAudio · 가벼움)
  ============================================================ */
  var AC = null;
  function audio() {
    if (!state.sound) return null;
    try {
      if (!AC) { var C = window.AudioContext || window.webkitAudioContext; if (!C) return null; AC = new C(); }
      if (AC.state === 'suspended') AC.resume();
      return AC;
    } catch (e) { return null; }
  }
  function tone(freq, dur, type, vol, delay) {
    var ac = audio(); if (!ac) return;
    try {
      var t0 = ac.currentTime + (delay || 0);
      var o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.05, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(ac.destination);
      o.start(t0); o.stop(t0 + dur + 0.03);
    } catch (e) {}
  }
  var SFX = {
    click: function () { tone(520, 0.04, 'sine', 0.025); },
    tick: function () { tone(880, 0.05, 'sine', 0.03); },
    start: function () { tone(392, 0.12, 'triangle', 0.05); tone(523.25, 0.16, 'triangle', 0.05, 0.13); },
    gate: function () { tone(659.25, 0.22, 'square', 0.035); },
    finish: function () { tone(783.99, 0.12, 'triangle', 0.05); tone(1046.5, 0.28, 'triangle', 0.05, 0.12); },
    win: function () { [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { tone(f, 0.15, 'triangle', 0.055, i * 0.09); }); tone(1318.5, 0.3, 'sine', 0.04, 0.4); },
    lose: function () { tone(392, 0.16, 'sine', 0.04); tone(311.1, 0.24, 'sine', 0.035, 0.13); },
    err: function () { tone(220, 0.09, 'triangle', 0.045); tone(196, 0.12, 'triangle', 0.04, 0.09); },
    shutter: function (gain) {
      var ac = audio(); if (!ac) return;
      try {
        var g0 = gain == null ? 1 : gain;
        var sr = ac.sampleRate, dur = 0.085, n = Math.floor(sr * dur);
        var buf = ac.createBuffer(1, n, sr), d = buf.getChannelData(0);
        for (var i = 0; i < n; i++) { var u = i / n; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - u, 2.4); }
        [0, 0.052].forEach(function (off, k) {
          var src = ac.createBufferSource(); src.buffer = buf;
          var f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = k === 0 ? 2500 : 1500; f.Q.value = 0.9;
          var gn = ac.createGain(); gn.gain.value = (k === 0 ? 0.12 : 0.08) * g0;
          src.connect(f); f.connect(gn); gn.connect(ac.destination);
          src.start(ac.currentTime + off);
        });
      } catch (e) {}
    }
  };

  /* ============================================================
     테마 · 임베드(레드겜 허브) 연결
  ============================================================ */
  var themeBtn = $('#themeBtn'), soundBtn = $('#soundBtn');
  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    var dark = t === 'dark';
    $('#themeIco').textContent = dark ? '☀️' : '🌙';
    $('#themeTxt').textContent = dark ? '라이트' : '다크';
    themeBtn.setAttribute('aria-pressed', dark ? 'true' : 'false');
  }
  applyTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');
  themeBtn.addEventListener('click', function () {
    SFX.click();
    if (IS_EMBED) {
      try { window.parent.postMessage({ source: 'redgame-blind-race', type: 'rg-toggle-theme' }, '*'); } catch (e) {}
      return;
    }
    var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    try { localStorage.setItem('redmaai-theme', next); } catch (e) {}
  });
  window.addEventListener('message', function (ev) {
    var d = ev.data;
    if (!d || typeof d !== 'object') return;
    if (d.type === 'rg-theme' && (d.theme === 'dark' || d.theme === 'light')) applyTheme(d.theme);
  });
  function exitToRedgame() {
    if (IS_EMBED) {
      try { window.parent.postMessage({ source: 'redgame-blind-race', type: 'rg-back' }, '*'); } catch (e) {}
    } else {
      location.href = GO_BACK;
    }
  }
  var backBtnEl = $('#backBtn');
  if (backBtnEl) backBtnEl.addEventListener('click', function (ev) { if (IS_EMBED) { ev.preventDefault(); exitToRedgame(); } });
  var closeBtnEl = $('#closeBtn');
  if (closeBtnEl) closeBtnEl.addEventListener('click', function () { SFX.click(); exitToRedgame(); });
  function applySound() {
    $('#soundIco').textContent = state.sound ? '🔊' : '🔇';
    $('#soundTxt').textContent = state.sound ? '소리 ON' : '소리 OFF';
    soundBtn.classList.toggle('off', !state.sound);
    soundBtn.setAttribute('aria-pressed', state.sound ? 'true' : 'false');
  }
  applySound();
  soundBtn.addEventListener('click', function () {
    state.sound = !state.sound;
    try { localStorage.setItem('redma_cup_sound', state.sound ? 'on' : 'off'); } catch (e) {}
    applySound();
    if (state.sound) SFX.click();
  });

  /* ============================================================
     토스트
  ============================================================ */
  var toastTimer = null;
  function toast(msg, warn) {
    $toast.textContent = msg;
    $toast.classList.toggle('warn', !!warn);
    $toast.hidden = false;
    requestAnimationFrame(function () { $toast.classList.add('show'); });
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      $toast.classList.remove('show');
      setTimeout(function () { $toast.hidden = true; }, 220);
    }, 2200);
  }

  /* ============================================================
     경주 편성 · 능력치 · 배당(몬테카를로) · 7종 분석
  ============================================================ */
  function computeEntryMetrics(e) {
    var st = e.horse.stats, jy = e.jockey;
    var styleMatch = jy.style === e.horse.style ? 1 : 0;
    var jockeyClass = clamp((jy.winRate - 7) / 16 * 100, 0, 100);
    var chemEff = st.chem * 0.65 + jockeyClass * 0.35 + styleMatch * 8;
    var gateBias = e.no <= 3 ? 1.6 : e.no <= 6 ? 0.3 : e.no >= 9 ? -1.2 : 0;
    e.styleMatch = styleMatch;
    e.jockeyClass = jockeyClass;
    e.chemEff = chemEff;
    e.strength = st.early * 0.21 + st.kick * 0.22 + st.stamina * 0.15 + st.form * 0.19 + chemEff * 0.15 + jockeyClass * 0.08 + gateBias;
    e.gateFit = clamp(Math.round(100 - (e.no - 1) * 4.2 + (st.early - 60) * 0.15), 30, 99);
    e.comboScore = clamp(Math.round(chemEff * 0.62 + jockeyClass * 0.38 + styleMatch * 6), 30, 99);
    e.consensus = jy.winRate * 1.8 + st.form * 0.4 + st.chem * 0.2 + styleMatch * 3;
  }

  function setupRace(raceNo) {
    state.raceNo = raceNo;
    state.phase = 'betting';
    state.selected = [];
    state.bet = null;
    state.results = null;
    state.replay = null;
    state.resultShown = false;
    state.replayPaused = false;
    state.leagueOver = false;
    state.leaderS = 0;
    state.simT = 0;
    state.firstFinish = null;
    state.flashUntil = 0;
    state.rankSig = '';
    state.rankMode = 'predict';
    state.rankOrder = [];

    var seed = hashStr(DATE_KEY + '|race|' + raceNo);
    var rng = mulberry32(seed);

    /* 30두 중 랜덤 10두 → 마번 1~10 (각 마의 고유 마번 풀 우선) */
    var hi = shuffle(range(HORSES.length), rng).slice(0, 10);
    var order = shuffle(range(10), rng);
    var assign = new Array(10).fill(0);
    var used = {};
    order.forEach(function (i) {
      var pool = shuffle(HORSES[hi[i]].numPool.slice(), rng);
      for (var k = 0; k < pool.length; k++) {
        if (!used[pool[k]]) { assign[i] = pool[k]; used[pool[k]] = true; break; }
      }
    });
    order.forEach(function (i) {
      if (!assign[i]) {
        for (var n = 1; n <= 10; n++) if (!used[n]) { assign[i] = n; used[n] = true; break; }
      }
    });
    var ji = shuffle(range(JOCKEYS.length), rng).slice(0, 10);

    state.field = hi.map(function (h, i) {
      var e = { no: assign[i], horse: HORSES[h], jockey: JOCKEYS[ji[i]], idx: i, phase: rng() * 6.28 };
      computeEntryMetrics(e);
      return e;
    });
    state.field.sort(function (a, b) { return a.no - b.no; });
    state.field.forEach(function (e, i) { e.idx = i; });

    /* 확률(몬테카를로 5,000회) → 기준 배당 */
    var N = 5000;
    var n = state.field.length;
    var wins = new Array(n).fill(0), top2 = new Array(n).fill(0);
    var pair = [], exacta = [];
    for (var i = 0; i < n; i++) { pair.push(new Array(n).fill(0)); exacta.push(new Array(n).fill(0)); }
    var simRng = mulberry32(hashStr('sim|' + seed));
    var F = state.field;
    for (var s = 0; s < N; s++) {
      var perf = [];
      for (var k = 0; k < n; k++) perf.push(F[k].strength + gauss(simRng) * 8.0);
      var ord = range(n).sort(function (a, b) { return perf[b] - perf[a]; });
      var w = ord[0], p2 = ord[1];
      wins[w]++; top2[w]++; top2[p2]++;
      var a = Math.min(w, p2), b = Math.max(w, p2);
      pair[a][b]++; exacta[w][p2]++;
    }
    var pWin = [], pTop2 = [], pPair = [], pExacta = [];
    for (i = 0; i < n; i++) { pWin.push((wins[i] + 1) / (N + 10)); pTop2.push((top2[i] + 1) / (N + n)); pPair.push(new Array(n).fill(0)); pExacta.push(new Array(n).fill(0)); }
    for (i = 0; i < n; i++) for (var j = 0; j < n; j++) {
      if (i === j) continue;
      var lo = Math.min(i, j), hiI = Math.max(i, j);
      pPair[i][j] = (pair[lo][hiI] + 0.8) / (N + 0.8 * n * (n - 1) / 2);
      pExacta[i][j] = (exacta[i][j] + 0.4) / (N + 0.4 * n * (n - 1));
    }
    var takeout = 0.86;
    var baseWin = [], basePair = [], baseExacta = [];
    for (i = 0; i < n; i++) { baseWin.push(takeout / pWin[i]); basePair.push(new Array(n).fill(0)); baseExacta.push(new Array(n).fill(0)); }
    for (i = 0; i < n; i++) for (j = 0; j < n; j++) {
      if (i === j) continue;
      basePair[i][j] = takeout / pPair[i][j];
      baseExacta[i][j] = takeout / pExacta[i][j];
    }
    state.baseOdds = { win: baseWin, pair: basePair, exacta: baseExacta };
    state.probs = { win: pWin, top2: pTop2 };
    state.market = F.map(function () { return 1; });
    state.nextMarketAt = Date.now() + 2600;

    buildAnalysis();
    placeBotBets(seed);
    state.endsAt = Date.now() + COUNTDOWN_MS;
    state.amount = Math.min(state.amount || 300000, state.balance) || 0;

    renderAll();
    startCountdown();
    updateCam(1 / 60, true);
  }

  function buildAnalysis() {
    var F = state.field;
    var meanStrength = avg(F.map(function (e) { return e.strength; }));
    var items = [];

    /* ① 레드마AI — 종합 적합도 최상위 */
    var ai = F.slice().sort(function (a, b) { return b.strength - a.strength; })[0];
    var aiScore = clamp(Math.round(60 + (ai.strength - meanStrength) * 2.8), 55, 99);
    items.push({
      num: '1', key: 'ai', title: '레드마AI', badge: '적합도 ' + aiScore,
      line: ai.horse.style + ' 전개 상위 · 종합 적합도 ' + aiScore, no: ai.no, idx: ai.idx, tone: 'red'
    });

    /* ② JRA 스타일 전개 예측 — 선행 두 수로 초반 전개를 읽고 유리 각질 추천 */
    var frontCount = F.filter(function (e) { return e.horse.style === '선행'; }).length;
    var pace = frontCount >= 4 ? '빠른 초반' : frontCount <= 2 ? '느린 초반' : '보통 초반';
    var advStyle = frontCount >= 4 ? '추입' : frontCount <= 2 ? '선행' : '선입';
    var cand = F.filter(function (e) { return e.horse.style === advStyle; });
    if (!cand.length) { advStyle = '선입'; cand = F; }
    var jraPick = cand.slice().sort(function (a, b) {
      var sa = advStyle === '추입' ? (a.horse.stats.kick * 0.6 + a.horse.stats.stamina * 0.4) : advStyle === '선행' ? (a.horse.stats.early * 0.75 + a.horse.stats.form * 0.25) : a.strength;
      var sb = advStyle === '추입' ? (b.horse.stats.kick * 0.6 + b.horse.stats.stamina * 0.4) : advStyle === '선행' ? (b.horse.stats.early * 0.75 + b.horse.stats.form * 0.25) : b.strength;
      return sb - sa;
    })[0];
    items.push({
      num: '2', key: 'jra', title: 'JRA 스타일 전개 예측', badge: pace,
      line: '선행 ' + frontCount + '두 · ' + pace + ' → ' + advStyle + ' 유리', no: jraPick.no, idx: jraPick.idx, tone: 'steel'
    });

    /* ③ 퀀트매니저 — 배당 대비 기대값 최상위 */
    var qt = F.slice().sort(function (a, b) { return (state.probs.win[b.idx] * oddsWin(b.idx)) - (state.probs.win[a.idx] * oddsWin(a.idx)); })[0];
    var qtv = state.probs.win[qt.idx] * oddsWin(qt.idx);
    var qEdge = Math.round((qtv / 0.86 - 1) * 100);
    items.push({
      num: '3', key: 'quant', title: '퀀트매니저', badge: '기대 ' + (qEdge >= 0 ? '+' : '') + qEdge + '%',
      line: '배당 대비 기대값 ' + (qEdge >= 0 ? '+' : '') + qEdge + '% · ' + qt.horse.style + ' 자금 유입', no: qt.no, idx: qt.idx, tone: 'gold'
    });

    /* ④ 예상지 종합 — 기수·폼·궁합 컨센서스 1순위 */
    var pg = F.slice().sort(function (a, b) { return b.consensus - a.consensus; })[0];
    items.push({
      num: '4', key: 'press', title: '예상지 종합', badge: '컨센서스 1순위',
      line: '예상지 컨센서스 1순위 · ' + pg.jockey.name + ' 기수', no: pg.no, idx: pg.idx, tone: 'gold'
    });

    /* ⑤ 게이트·주로 — 내측 게이트·주로 적성 */
    var gt = F.slice().sort(function (a, b) { return b.gateFit - a.gateFit; })[0];
    var gatePos = gt.no <= 4 ? '내측' : gt.no <= 7 ? '중간' : '외측';
    items.push({
      num: '5', key: 'gate', title: '게이트·주로', badge: gatePos + ' 유리',
      line: gt.no + '번 ' + gatePos + ' 게이트 · 주로 적성 ' + gt.gateFit, no: gt.no, idx: gt.idx, tone: 'green'
    });

    /* ⑥ 기수·조교사 궁합 — 기수 기량·각질·조교사 궁합 최상위 */
    var cb = F.slice().sort(function (a, b) { return b.comboScore - a.comboScore; })[0];
    items.push({
      num: '6', key: 'combo', title: '기수·조교사 궁합', badge: '궁합 ' + cb.comboScore,
      line: cb.jockey.name + ' 기수 · 복승률 ' + cb.jockey.quinellaRate.toFixed(1) + '% · ' + cb.horse.trainer + ' 조교사', no: cb.no, idx: cb.idx, tone: 'steel'
    });

    /* ⑦ 최근 폼 — 최근 폼 최상위 */
    var fm = F.slice().sort(function (a, b) { return b.horse.stats.form - a.horse.stats.form; })[0];
    items.push({
      num: '7', key: 'form', title: '최근 폼', badge: '폼 ' + fm.horse.stats.form,
      line: '최근 3경기 상승세 · 폼 ' + fm.horse.stats.form + ' (' + fm.horse.name + ')', no: fm.no, idx: fm.idx, tone: 'red'
    });

    state.analysis = items;
  }

  /* ---------- 배당 조회 (실시간 마켓 변동 반영) ---------- */
  function oddsWin(i) { return Math.max(1.1, round1(state.baseOdds.win[i] * state.market[i])); }
  function oddsPair(i, j) { return Math.max(1.1, round1(state.baseOdds.pair[i][j] * Math.sqrt(state.market[i] * state.market[j]))); }
  function oddsExacta(i, j) { return Math.max(1.1, round1(state.baseOdds.exacta[i][j] * Math.sqrt(state.market[i] * state.market[j]))); }
  function currentOddsFor(type, picks) {
    if (type === 'win') return oddsWin(picks[0]);
    if (type === 'quinella') return oddsPair(picks[0], picks[1]);
    return oddsExacta(picks[0], picks[1]);
  }

  function jitterMarket() {
    if (state.phase !== 'betting') return;
    for (var i = 0; i < state.market.length; i++) {
      state.market[i] = clamp(state.market[i] + (Math.random() - 0.5) * 0.045, 0.90, 1.12);
    }
    renderHorseGrid();
    renderBetPreview();
  }

  /* ============================================================
     봇 참가자 (미리보기 샘플)
  ============================================================ */
  function placeBotBets(seed) {
    var rng = mulberry32(hashStr('bots|' + seed));
    var F = state.field, n = F.length;
    var weightsBase = F.map(function (e) { return state.probs.win[e.idx]; });

    function pickWeighted(weights, exclude) {
      var w = weights.slice();
      if (exclude != null) w[exclude] = 0;
      var sum = w.reduce(function (a, b) { return a + b; }, 0);
      if (sum <= 0) return Math.floor(rng() * n);
      var r = rng() * sum, acc = 0;
      for (var i = 0; i < n; i++) { acc += w[i]; if (r <= acc) return i; }
      return n - 1;
    }

    state.bots.forEach(function (bot) {
      bot.bet = null;
      if (bot.balance < 100000) return;
      var amounts = [100000, 300000, 500000].filter(function (a) { return a <= bot.balance; });
      var amount = amounts[Math.floor(rng() * amounts.length)];

      var type;
      if (bot.style === 'quinella') type = rng() < 0.85 ? 'quinella' : 'exacta';
      else { var r = rng(); type = r < 0.32 ? 'win' : r < 0.72 ? 'quinella' : 'exacta'; }

      var w = weightsBase.slice();
      if (bot.style === 'favorite') w = w.map(function (p) { return Math.pow(p, 1.7); });
      else if (bot.style === 'closer') w = F.map(function (e) { return state.probs.win[e.idx] * (e.horse.style === '추입' ? 2.6 : 0.7); });
      else if (bot.style === 'front') w = F.map(function (e) { return state.probs.win[e.idx] * (e.horse.style === '선행' ? 2.4 : 0.75); });
      else if (bot.style === 'value') w = F.map(function (e) { return state.probs.win[e.idx] * Math.pow(oddsWin(e.idx), 0.55); });
      else if (bot.style === 'wild') w = F.map(function (e) { return 0.5 + state.probs.win[e.idx] * 1.8; });
      else if (bot.style === 'quinella') w = state.probs.top2.slice();

      var picks = [];
      var first = pickWeighted(w);
      picks.push(first);
      if (type !== 'win') picks.push(pickWeighted(w, first));
      if (type === 'exacta' && rng() < 0.5) picks.reverse();

      var odds = currentOddsFor(type, picks);
      bot.balance -= amount;
      bot.bet = { type: type, picks: picks, amount: amount, odds: odds, potential: Math.round(amount * odds) };
    });
  }

  /* ============================================================
     렌더 — 머리 · 말 목록 · 분석 · 리더보드
  ============================================================ */
  function renderAll() {
    $app.dataset.phase = state.phase;
    $raceNo.textContent = '제' + state.raceNo + '경주';
    $anRace.textContent = '제' + state.raceNo + '경주 · 10두';
    $balance.textContent = fmt(state.balance);
    $stagePill.textContent = stagePillText();
    $stagePill.dataset.mode = state.phase;
    $startNowBtn.hidden = state.phase !== 'betting';
    $stageWait.hidden = state.phase !== 'betting';
    $stageResult.hidden = true;
    $stageFlash.hidden = true;
    if ($replayUi) $replayUi.hidden = true;
    if ($replayPodium) $replayPodium.innerHTML = '';
    if (T3D) { try { T3D.setField(state.field, state.raceNo); } catch (e) {} }
    renderHorseGrid();
    renderBetTypes();
    renderAnalysis();
    renderBoard();
    renderBetPreview();
    updatePhaseControls();
    updateRankChips(state.rankOrder, state.phase === 'result' ? 'final' : 'predict');
  }

  function renderBetTypes() {
    $$('.bt-btn', $betTypes).forEach(function (b) {
      var on = b.dataset.betType === state.betType;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.disabled = state.phase !== 'betting' || !!state.bet;
    });
  }

  function styleClass(style) { return style === '선행' ? 'st-front' : style === '선입' ? 'st-stalk' : 'st-closer'; }
  function silkVar(e) { return '--silk:' + e.horse.silk.body + ';--silk-cap:' + e.horse.silk.cap + ';'; }

  function renderHorseGrid() {
    var F = state.field;
    if (!F.length) return;
    var html = '';
    F.forEach(function (e) {
      var selPos = state.selected.indexOf(e.idx);
      var mark = '';
      if (selPos >= 0) {
        if (state.betType === 'win') mark = '선택';
        else if (state.betType === 'quinella') mark = '선택 ' + (selPos + 1);
        else mark = selPos === 0 ? '1착' : '2착';
      }
      var cls = 'horse-card' + (selPos >= 0 ? ' sel sel-' + (selPos + 1) : '');
      var dis = state.phase !== 'betting' || !!state.bet;
      html += '<button type="button" class="' + cls + '" data-idx="' + e.idx + '" data-no="' + e.no + '"' + (dis ? ' disabled' : '') + ' style="' + silkVar(e) + '">' +
        '<span class="hc-no">' + e.no + '</span>' +
        '<span class="hc-main"><span class="hc-line1"><b class="hc-name">' + e.horse.name + '</b><span class="hc-style ' + styleClass(e.horse.style) + '">' + e.horse.style + '</span></span>' +
        '<small class="hc-jy">' + e.jockey.name + ' 기수 · 승률 ' + e.jockey.winRate.toFixed(1) + '%</small></span>' +
        '<span class="hc-odds"><small>단승</small><b>' + oddsWin(e.idx).toFixed(1) + '배</b></span>' +
        (mark ? '<span class="hc-mark">' + mark + '</span>' : '') +
        '</button>';
    });
    $horseGrid.innerHTML = html;
  }

  function pickText() {
    var bt = state.betType;
    var sel = state.selected.map(function (i) { return state.field[i]; });
    if (!sel.length) return bt === 'win' ? '단승 · 1착 마번 1두 선택' : bt === 'quinella' ? '복승 · 1·2착 2두 선택' : '쌍승 · 1착→2착 순서대로 선택';
    if (bt === 'win') return '선택 · ' + sel[0].no + '번 ' + sel[0].horse.name;
    if (sel.length === 1) return bt === 'quinella' ? '복승 · ' + sel[0].no + '번 · 1두 더 선택' : '쌍승 · 1착 ' + sel[0].no + '번 → 2착 선택';
    return bt === 'quinella'
      ? '복승 · ' + sel[0].no + '번 + ' + sel[1].no + '번'
      : '쌍승 · 1착 ' + sel[0].no + '번 → 2착 ' + sel[1].no + '번';
  }

  function renderBetPreview() {
    $pickSlot.textContent = state.bet ? '예측 등록 완료' : pickText();
    $pickSlot.classList.toggle('done', !!state.bet);

    var bt = DATA.betTypes[state.betType];
    var need = bt.picks;
    if (state.bet) {
      $betPreview.innerHTML = '<b>등록 완료</b> · ' + betText(state.bet) + ' · ' + fmt(state.bet.amount) + ' 레드 · 배당 <b>' + state.bet.odds.toFixed(1) + '배</b> · 적중 시 <b>' + fmt(state.bet.potential) + ' 레드</b>';
      $betPreview.classList.remove('warn');
      return;
    }
    if (state.phase !== 'betting') {
      $betPreview.textContent = state.phase === 'racing' ? '경주가 진행 중입니다.' : state.phase === 'replay' ? '결승선 사진 판정 중입니다.' : '이번 경주가 끝났습니다. 결과를 확인하세요.';
      $betPreview.classList.remove('warn');
      return;
    }
    if (state.selected.length < need) {
      $betPreview.textContent = state.betType === 'win' ? '마번을 고르면 예상 배당과 적중 시 환수가 표시됩니다.' : (need - state.selected.length) + '두를 더 고르면 예상 배당이 표시됩니다.';
      $betPreview.classList.remove('warn');
      return;
    }
    var amt = Number($amountInput.value) || 0;
    if (amt <= 0) { $betPreview.textContent = '금액을 입력해 주세요.'; $betPreview.classList.add('warn'); return; }
    if (amt > state.balance) { $betPreview.textContent = '보유 레드(' + fmt(state.balance) + ')가 부족합니다.'; $betPreview.classList.add('warn'); return; }
    var odds = currentOddsFor(state.betType, state.selected);
    var pot = Math.round(amt * odds);
    $betPreview.innerHTML = bt.label + ' ' + state.selected.map(function (i) { return state.field[i].no + '번'; }).join(state.betType === 'exacta' ? ' → ' : ' · ') + ' · ' + fmt(amt) + ' 레드 · 배당 <b>' + odds.toFixed(1) + '배</b> · 적중 시 <b>' + fmt(pot) + ' 레드</b>';
    $betPreview.classList.remove('warn');
  }

  function renderAnalysis() {
    var html = '';
    state.analysis.forEach(function (it) {
      var e = state.field[it.idx];
      html += '<button type="button" class="an-item tone-' + it.tone + '" data-idx="' + it.idx + '" data-no="' + it.no + '" style="' + silkVar(e) + '" aria-label="' + it.title + ' 추천 ' + it.no + '번 — 누르면 선택">' +
        '<span class="an-num">' + it.num + '</span>' +
        '<span class="an-body">' +
          '<span class="an-title-row"><b>' + it.title + '</b><em class="an-badge">' + it.badge + '</em></span>' +
          '<span class="an-line">' + it.line + '</span>' +
        '</span>' +
        '<span class="an-pick"><small>추천</small><b>' + it.no + '번</b></span>' +
        '</button>';
    });
    $analysisList.innerHTML = html;
  }

  function boardRows() {
    var rows = [{ name: DATA.user.name, me: true, balance: state.balance, bot: false }];
    state.bots.forEach(function (b) { rows.push({ name: b.name, me: false, balance: b.balance, bot: true }); });
    rows.sort(function (a, b) { return b.balance - a.balance || (a.me ? -1 : 1); });
    var prev = state.rankBefore || {};
    return rows.map(function (r, i) { return { rank: i + 1, name: r.name, me: r.me, bot: r.bot, balance: r.balance, prev: prev[r.name] || 0 }; });
  }

  function renderBoard() {
    var rows = boardRows();
    var html = '';
    rows.forEach(function (r) {
      var delta = '';
      if (r.prev) {
        var d = r.prev - r.rank;
        if (d > 0) delta = '<span class="bd-delta up">▲' + d + '</span>';
        else if (d < 0) delta = '<span class="bd-delta down">▼' + (-d) + '</span>';
        else delta = '<span class="bd-delta same">–</span>';
      }
      html += '<li class="bd-row' + (r.me ? ' me' : '') + ' rank-' + r.rank + '">' +
        '<span class="bd-rank">' + r.rank + '</span>' +
        '<span class="bd-name">' + r.name + (r.me ? '<em class="bd-me-chip">나</em>' : '') + (r.bot ? '<em class="bd-bot-chip">미리보기</em>' : '') + delta + '</span>' +
        '<span class="bd-red">' + fmt(r.balance) + ' 레드</span>' +
        '</li>';
    });
    $boardList.innerHTML = html;
  }

  function renderCountdown(left) {
    var sec = Math.max(0, Math.ceil(left / 1000));
    var txt = pad2(Math.floor(sec / 60)) + ':' + pad2(sec % 60);
    $countdown.textContent = txt;
    $stageWaitTime.textContent = txt;
  }

  function stagePillText() {
    return state.phase === 'betting' ? '출발 대기' : state.phase === 'racing' ? '질주 중' : state.phase === 'replay' ? '결승 판정' : '도착';
  }

  function renderHeadPhase() {
    $app.dataset.phase = state.phase;
    $stagePill.textContent = stagePillText();
    $stagePill.dataset.mode = state.phase;
    $startNowBtn.hidden = state.phase !== 'betting';
    $stageWait.hidden = state.phase !== 'betting';
    if (state.phase === 'betting') {
      $countLabel.textContent = '출발까지';
      $countdown.textContent = '05:00';
      $stageWaitLabel.textContent = '출발까지';
    } else if (state.phase === 'racing') {
      $countLabel.textContent = '경주 상태';
      $countdown.textContent = '질주 중';
      $countdown.classList.add('is-word');
    } else if (state.phase === 'replay') {
      $countLabel.textContent = '경주 상태';
      $countdown.textContent = '판정 중';
      $countdown.classList.add('is-word');
    } else {
      $countLabel.textContent = '경주 상태';
      $countdown.textContent = '도착';
      $countdown.classList.add('is-word');
    }
    if (state.phase === 'betting') $countdown.classList.remove('is-word');
  }

  function updatePhaseControls() {
    var betting = state.phase === 'betting' && !state.bet;
    $betTypes.querySelectorAll('.bt-btn').forEach(function (b) { b.disabled = !betting; });
    $('#amtQuick').querySelectorAll('button').forEach(function (b) { b.disabled = state.phase !== 'betting' || !!state.bet; });
    $amountInput.disabled = state.phase !== 'betting' || !!state.bet;
    $registerBtn.disabled = state.phase !== 'betting' || !!state.bet;
    $registerBtn.textContent = state.bet ? '예측 등록 완료' : state.phase === 'racing' ? '경주 진행 중' : state.phase === 'replay' ? '결승 판정 중' : state.phase === 'result' ? '경주 종료' : '예측 등록';
    $$('.an-item', $analysisList).forEach(function (el) { el.classList.toggle('locked', state.phase !== 'betting' || !!state.bet); });
  }

  /* ---------- 상단 실시간 순위 칩 ---------- */
  function updateRankChips(order, mode) {
    if (!order || !order.length) {
      /* 예상: AI 종합 적합도 순 상위 5두 */
      order = state.field.slice().sort(function (a, b) { return b.strength - a.strength; }).map(function (e) { return e.idx; });
      if (mode === 'live' || mode === 'final') return;
    }
    var sig = mode + '|' + order.slice(0, 5).join(',');
    if (sig === state.rankSig) return;
    state.rankSig = sig;
    state.rankOrder = order.slice();
    state.rankMode = mode;
    var html = '';
    for (var k = 0; k < Math.min(5, order.length); k++) {
      var e = state.field[order[k]];
      if (!e) continue;
      html += '<span class="rk-chip' + (k === 0 ? ' lead' : '') + '" style="' + silkVar(e) + '">' +
        '<em class="rk-pos">' + (mode === 'predict' ? '예상' + (k + 1) : (k + 1) + '위') + '</em>' +
        '<i class="rk-no">' + e.no + '</i><span class="rk-name">' + e.horse.name + '</span></span>';
    }
    $liveRank.innerHTML = html;
  }

  /* ============================================================
     승식 · 선택 · 금액 · 예측 등록
  ============================================================ */
  function setBetType(type) {
    if (!DATA.betTypes[type]) return;
    if (state.phase !== 'betting' || state.bet) { SFX.err(); return; }
    state.betType = type;
    var max = DATA.betTypes[type].picks;
    if (state.selected.length > max) state.selected = state.selected.slice(0, max);
    SFX.click();
    renderBetTypes();
    renderHorseGrid();
    renderBetPreview();
  }

  function toggleHorse(idx) {
    if (state.phase !== 'betting') return;
    if (state.bet) { toast('예측 등록 후에는 마번을 바꿀 수 없습니다.', true); SFX.err(); return; }
    var max = DATA.betTypes[state.betType].picks;
    var p = state.selected.indexOf(idx);
    if (p >= 0) state.selected.splice(p, 1);
    else {
      if (state.selected.length >= max) state.selected.shift();
      state.selected.push(idx);
    }
    SFX.click();
    renderHorseGrid();
    renderBetPreview();
  }

  function setAmount(val) {
    if (state.phase !== 'betting' || state.bet) return;
    var amt = Math.floor(Number(val) || 0);
    if (val === 'all') amt = state.balance;
    if (amt > state.balance) amt = state.balance;
    if (amt < 0) amt = 0;
    state.amount = amt;
    $amountInput.value = amt;
    renderBetPreview();
  }

  function registerBet() {
    if (state.phase !== 'betting') { SFX.err(); return; }
    if (state.bet) { toast('이번 경주 예측은 이미 등록했습니다.'); return; }
    var need = DATA.betTypes[state.betType].picks;
    if (state.selected.length < need) {
      toast(need === 1 ? '마번을 1개 선택해 주세요.' : '마번을 2개 선택해 주세요.', true);
      SFX.err();
      $registerBtn.classList.remove('shake'); void $registerBtn.offsetWidth; $registerBtn.classList.add('shake');
      return;
    }
    var amt = Math.floor(Number($amountInput.value) || 0);
    if (amt < 10000) { toast('최소 10,000 레드부터 등록할 수 있습니다.', true); SFX.err(); return; }
    if (amt > state.balance) { toast('보유 레드가 부족합니다.', true); SFX.err(); return; }
    var picks = state.selected.slice();
    var odds = currentOddsFor(state.betType, picks);
    state.amount = amt;
    state.balance -= amt;
    state.bet = { type: state.betType, picks: picks, amount: amt, odds: odds, potential: Math.round(amt * odds), won: false, payout: 0 };
    $balance.textContent = fmt(state.balance);
    $balance.classList.remove('bump'); void $balance.offsetWidth; $balance.classList.add('bump');
    SFX.click();
    toast('예측 등록 완료 · ' + betText(state.bet));
    renderHorseGrid();
    renderBetTypes();
    updatePhaseControls();
    renderBetPreview();
  }

  function betText(bet) {
    var lbl = DATA.betTypes[bet.type].label;
    var names = bet.picks.map(function (i) { var e = state.field[i]; return e.no + '번 ' + e.horse.name; });
    return bet.type === 'exacta' ? lbl + ' ' + names[0] + ' → ' + names[1] : lbl + ' ' + names.join(' · ');
  }

  /* ============================================================
     카운트다운
  ============================================================ */
  var countTimer = null;
  var lastTickSec = -1;
  function startCountdown() {
    stopCountdown();
    lastTickSec = -1;
    countTimer = setInterval(tickCountdown, 200);
    tickCountdown();
  }
  function stopCountdown() { if (countTimer) { clearInterval(countTimer); countTimer = null; } }
  function tickCountdown() {
    if (state.phase !== 'betting') return;
    var now = Date.now();
    var left = Math.max(0, state.endsAt - now);
    renderCountdown(left);
    var sec = Math.ceil(left / 1000);
    if (sec <= 5 && sec > 0 && sec !== lastTickSec) { lastTickSec = sec; SFX.tick(); }
    if (now >= state.nextMarketAt) { state.nextMarketAt = now + 2600; jitterMarket(); }
    if (left <= 0) startRace();
  }

  /* ============================================================
     경주 시뮬레이션
  ============================================================ */
  function styleShape(style, u) {
    if (style === '선행') return (1 + 0.18 * Math.pow(1 - u, 1.5) - 0.06 * u * u) * 0.994;
    if (style === '선입') return (1 + 0.10 * Math.exp(-Math.pow((u - 0.42) / 0.26, 2)) + 0.05 * u) * 0.978;
    return (1 - 0.16 * Math.pow(1 - u, 1.3) + 0.30 * Math.pow(u, 2.4)) * 1.038;
  }
  function abilityShape(e, u) {
    var st = e.horse.stats;
    var early = 1 + ((st.early - 70) / 100) * 0.20 * Math.pow(1 - u, 2);
    var kick = 1 + ((st.kick - 70) / 100) * 0.30 * Math.pow(u, 2.2);
    var stam = 1 + ((st.stamina - 70) / 100) * 0.16 * u;
    var form = 1 + ((st.form - 70) / 100) * 0.06;
    return early * kick * stam * form;
  }

  function startRace() {
    if (state.phase !== 'betting') return;
    stopCountdown();
    state.phase = 'racing';
    state.leaderS = 0;
    state.simT = 0;
    state.firstFinish = null;
    state.results = null;
    renderHeadPhase();
    updatePhaseControls();
    $$('.an-item', $analysisList).forEach(function (el) { el.classList.add('locked'); });
    renderBetPreview();
    SFX.start();

    var F = state.field;
    var meanStrength = avg(F.map(function (e) { return e.strength; }));
    var rng = mulberry32(hashStr('run|' + DATE_KEY + '|' + state.raceNo));
    F.forEach(function (e) {
      e.sim = {
        pos: 0, finished: false, finishTime: null, runout: 0,
        cond: 1 + gauss(rng) * 0.016,
        delay: Math.max(0, 0.05 + gauss(rng) * 0.09),
        theta: rng() * Math.PI * 2,
        gallop: 0,
        speedFactor: 1 + (e.strength - meanStrength) * 0.0062 + (e.no <= 3 ? 0.003 : 0)
      };
    });
    /* 결승선 슬로우 리플레이용 프레임 기록 시작 */
    state.replay = null;
    state.replayPaused = false;
    state.resultShown = false;
    state.replayFrames = [{ t: 0, d: F.map(function () { return [0, 0, 0, 0]; }) }];
    state._rpi = 0;
    updateRankChips(F.map(function (e) { return e.idx; }), 'predict');
    state.rankSig = '';
    updateRankChips(F.map(function (e) { return e.idx; }), 'live');
    setTimeout(function () { if (state.phase === 'racing') SFX.gate(); }, 60);
  }

  function stepSimulation(dt) {
    if (state.phase !== 'racing') return;
    state.simT += dt;
    var t = state.simT;
    var F = state.field;
    var leaderS = 0;
    var allDone = true;
    for (var k = 0; k < F.length; k++) {
      var e = F[k], sim = e.sim;
      var u = Math.min(1, sim.pos);
      if (!sim.finished) {
        allDone = false;
        var v = 0;
        if (t >= sim.delay) {
          var wob = 1 + 0.011 * Math.sin(t * 3.1 + sim.theta) + 0.007 * Math.sin(t * 5.3 + sim.theta * 2.1);
          /* 마지막 직선(결승선 12% 구간)은 모두 결승선 가속 */
          var sprint = 1 + 0.12 * smoothstep(0.88, 0.99, u);
          v = (1 / RACE_DUR) * styleShape(e.horse.style, u) * abilityShape(e, u) * sprint * sim.speedFactor * sim.cond * wob;
        }
        sim.pos += v * dt;
        sim.gallop += dt * 17;
        if (sim.pos >= 1) {
          sim.pos = 1; sim.finished = true; sim.finishTime = t;
          if (state.firstFinish === null) {
            state.firstFinish = t;
            state.flashUntil = performance.now() + 1200;
            $stageFlash.hidden = false;
            $stageFlash.classList.add('show');
            SFX.finish();
            setTimeout(function () { $stageFlash.classList.remove('show'); $stageFlash.hidden = true; }, 1150);
          }
        }
      } else {
        sim.runout = Math.min(0.036, sim.runout + dt * 0.024);
      }
      if (sim.pos > leaderS) leaderS = sim.pos;
    }
    state.leaderS = leaderS;
    state.replayFrames.push({ t: t, d: F.map(function (e2) { return [e2.sim.pos, e2.sim.gallop, e2.sim.finished ? 1 : 0, e2.sim.runout]; }) });

    /* 실시간 순위 칩 (약 8Hz) */
    if (!state._chipAt || performance.now() - state._chipAt > 120) {
      state._chipAt = performance.now();
      var ord = F.slice().sort(function (a, b) {
        var pa = a.sim.finished ? 2 + (1 / (a.sim.finishTime + 0.001)) : a.sim.pos;
        var pb = b.sim.finished ? 2 + (1 / (b.sim.finishTime + 0.001)) : b.sim.pos;
        return pb - pa;
      }).map(function (e) { return e.idx; });
      updateRankChips(ord, 'live');
    }

    if (allDone || t > RACE_DUR * 1.8) concludeRace();
  }

  function concludeRace() {
    if (state.phase !== 'racing') return;
    var F = state.field;
    var finished = F.filter(function (e) { return e.sim.finished; }).sort(function (a, b) { return a.sim.finishTime - b.sim.finishTime; });
    var unfinished = F.filter(function (e) { return !e.sim.finished; }).sort(function (a, b) { return b.sim.pos - a.sim.pos; });
    var order = finished.concat(unfinished).map(function (e) { return e.idx; });
    var podiumIdx = order.slice(0, 3);

    /* 직전 순위 기억 (리더보드 변동 표시) */
    var prev = {};
    boardRows().forEach(function (r) { prev[r.name] = r.rank; });
    state.rankBefore = prev;

    /* 공식 배당 (확정) */
    var first = F[podiumIdx[0]], second = F[podiumIdx[1]], third = F[podiumIdx[2]];
    var officialOdds = {
      win: oddsWin(first.idx),
      quinella: oddsPair(podiumIdx[0], podiumIdx[1]),
      exacta: oddsExacta(podiumIdx[0], podiumIdx[1])
    };

    /* 내 정산 */
    if (state.bet) {
      var won = betWon(state.bet, podiumIdx);
      state.bet.won = won;
      state.bet.payout = won ? Math.round(state.bet.amount * state.bet.odds) : 0;
      if (won) state.balance += state.bet.payout;
    }
    /* 봇 정산 */
    state.bots.forEach(function (bot) {
      if (!bot.bet) return;
      var bw = betWon(bot.bet, podiumIdx);
      if (bw) bot.balance += Math.round(bot.bet.amount * bot.bet.odds);
      bot.lastWon = bw;
    });

    state.results = {
      order: order,
      podium: podiumIdx.map(function (i) { return F[i]; }),
      officialOdds: officialOdds,
      podiumIdx: podiumIdx
    };
    state.rankBefore = prev;
    state.leagueOver = state.raceNo >= TOTAL_RACES;

    /* 결과 오버레이 전에 — 결승선 SLOW 0.25x 사진 판정 리플레이 (~3.8초) */
    buildReplay();
    state.phase = 'replay';
    state.replayT = 0;
    state._rpi = 0;
    state.resultShown = false;
    renderHeadPhase();
    updatePhaseControls();
    updateRankChips(order, 'final');
    openReplayUi();
  }

  function betWon(bet, podiumIdx) {
    var a = podiumIdx[0], b = podiumIdx[1];
    if (bet.type === 'win') return bet.picks[0] === a;
    if (bet.type === 'quinella') return (bet.picks[0] === a && bet.picks[1] === b) || (bet.picks[0] === b && bet.picks[1] === a);
    return bet.picks[0] === a && bet.picks[1] === b;
  }

  function renderStageResult() {
    var r = state.results;
    if (!r) return;
    var F = state.field;
    var html = '';
    if (state.leagueOver) {
      var rows = boardRows();
      var top3 = rows.slice(0, 3);
      var awards = ['다음 경마일 4경주 무료픽', '다음 경마일 2경주 무료픽', '다음 경마일 1경주 무료픽'];
      html += '<div class="sr-head"><span>🏆 제' + state.raceNo + '경주 · 레드마컵 대회 최종 결과</span><em>10경주 종료</em></div>';
      html += '<div class="sr-league">';
      top3.forEach(function (row, i) {
        html += '<div class="sr-lrow place-' + (i + 1) + (row.me ? ' me' : '') + '"><span class="sr-medal">' + (i + 1) + '등</span><b>' + row.name + '</b>' +
          (row.bot ? '<em class="sr-bot">미리보기</em>' : '<em class="sr-me">나</em>') +
          '<span class="sr-lred">' + fmt(row.balance) + ' 레드</span><span class="sr-award">' + awards[i] + '</span></div>';
      });
      html += '</div>';
      html += '<p class="sr-award-note">운영진이 문자로 시상을 안내드립니다</p>';
      html += renderMyResultHTML() + '<div class="sr-actions"><button type="button" class="sr-replay" id="replayAgainBtn">🔁 결승 리플레이</button><button type="button" class="sr-next" id="nextRaceBtn">새 대회 시작 <em>미리보기</em> →</button></div>';
    } else {
      html += '<div class="sr-head"><span>🏁 제' + state.raceNo + '경주 공식 결과</span><em>확정 배당 · ' + (state.raceNo < TOTAL_RACES ? '다음 제' + (state.raceNo + 1) + '경주' : '마지막 경주') + '</em></div>';
      html += '<div class="sr-podium">';
      var placeNames = ['1착', '2착', '3착'];
      r.podium.forEach(function (e, i) {
        var extra = i === 0 ? '단승 ' + r.officialOdds.win.toFixed(1) + '배' : i === 1 ? '복승 ' + r.officialOdds.quinella.toFixed(1) + '배' : '';
        html += '<div class="sr-prow place-' + (i + 1) + '" style="' + silkVar(e) + '">' +
          '<span class="sr-medal">' + placeNames[i] + '</span>' +
          '<span class="sr-no">' + e.no + '</span>' +
          '<span class="sr-info"><b>' + e.horse.name + '</b><small>' + e.jockey.name + ' 기수 · ' + e.horse.style + (extra ? ' · ' + extra : '') + '</small></span>' +
          '</div>';
      });
      html += '</div>';
      html += renderMyResultHTML();
      html += '<div class="sr-actions"><button type="button" class="sr-replay" id="replayAgainBtn">🔁 결승 리플레이</button><button type="button" class="sr-next" id="nextRaceBtn">다음 경주 →</button></div>';
    }
    $stageResult.innerHTML = html;
    $stageResult.hidden = false;
    var nb = $('#nextRaceBtn');
    if (nb) nb.addEventListener('click', function () { SFX.click(); nextRace(); });
    var rb = $('#replayAgainBtn');
    if (rb) rb.addEventListener('click', replayAgain);
  }

  function renderMyResultHTML() {
    if (!state.bet) {
      return '<div class="sr-mine none">이번 경주 예측 없음 · 내 획득 <b>0 레드</b></div>';
    }
    var b = state.bet;
    if (b.won) {
      return '<div class="sr-mine win">🎉 적중! ' + betText(b) + ' · 배당 ' + b.odds.toFixed(1) + '배 · 내 획득 <b>+' + fmt(b.payout) + ' 레드</b> <small>(순이익 +' + fmt(b.payout - b.amount) + ')</small></div>';
    }
    return '<div class="sr-mine lose">아쉽게 미적중 · ' + betText(b) + ' · 내 획득 <b>0 레드</b> <small>(−' + fmt(b.amount) + ')</small></div>';
  }

  function nextRace() {
    if (state.phase !== 'result') return;
    if (state.leagueOver) {
      /* 대회 리셋 */
      state.balance = START_RED;
      state.bots.forEach(function (b) { b.balance = START_RED; b.bet = null; b.prevRank = 0; });
      state.rankBefore = null;
      state.selected = [];
      setupRace(1);
    } else {
      setupRace(state.raceNo + 1);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ============================================================
     캔버스 3D 트랙 (Canvas 2D 원근)
  ============================================================ */
  var TRACK = { L: 70, R: 34, HW: 9.5 };
  var T_CENTER = 4 * TRACK.L + 2 * Math.PI * TRACK.R;

  function pathPoint(s, off) {
    var L = TRACK.L, R = TRACK.R, Tc = T_CENTER;
    var d = ((s % 1) + 1) % 1 * Tc;
    var rr = R + off;
    if (d < L) return { x: d, z: R + off };
    d -= L;
    if (d < Math.PI * R) { var phi = Math.PI / 2 - d / R; return { x: L + rr * Math.cos(phi), z: rr * Math.sin(phi) }; }
    d -= Math.PI * R;
    if (d < 2 * L) return { x: L - d, z: -(R + off) };
    d -= 2 * L;
    if (d < Math.PI * R) { var phi2 = -Math.PI / 2 - d / R; return { x: -L + rr * Math.cos(phi2), z: rr * Math.sin(phi2) }; }
    d -= Math.PI * R;
    return { x: -L + d, z: R + off };
  }
  function laneOff(no) { return -8.3 + (no - 1) * 1.84; }

  function vsub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function vdot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function vcross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function vnorm(a) { var l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function vlerp(a, b, k) { return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }

  function makeCam(c, W, H) {
    var dir = vnorm(vsub(c.tgt, c.pos));
    var right = vnorm(vcross(dir, [0, 1, 0]));
    var up = vcross(right, dir);
    var f = (H / 2) / Math.tan(c.fov * Math.PI / 360);
    return { pos: c.pos, dir: dir, right: right, up: up, f: f, W: W, H: H };
  }
  function project(cam, x, y, z) {
    var dx = x - cam.pos[0], dy = y - cam.pos[1], dz = z - cam.pos[2];
    var cx = dx * cam.right[0] + dy * cam.right[1] + dz * cam.right[2];
    var cy = dx * cam.up[0] + dy * cam.up[1] + dz * cam.up[2];
    var cz = dx * cam.dir[0] + dy * cam.dir[1] + dz * cam.dir[2];
    if (cz < 3) return null;
    return { x: cam.W / 2 + cx * cam.f / cz, y: cam.H / 2 - cy * cam.f / cz, s: cam.f / cz, cz: cz };
  }

  function palette() {
    var dark = document.documentElement.getAttribute('data-theme') === 'dark';
    if (dark) {
      return {
        dark: true,
        skyTop: '#0B1324', skyBot: '#243352',
        hills: '#12203A', hill2: '#182B47',
        turfBase: '#1D3E28', infield: '#244C32', infieldStripe: 'rgba(255,255,255,.05)',
        dirtA: '#5E4932', dirtB: '#54412C', laneLine: 'rgba(255,255,255,.14)',
        rail: '#E8E4D8', arch: '#F3EFE4', archAccent: '#DEB652',
        stand: '#242E44', standRow: '#1A2233', roof: '#303C55',
        boardBg: '#0C1220', boardBorder: '#DEB652', boardText: '#F3EFE4', boardSub: '#E0A84E',
        lamp: '#FFE7A3', glow: 'rgba(255,220,140,.4)',
        finishA: '#F4F0E4', finishB: '#1B1815',
        dust: 'rgba(210,190,160,.30)',
        shadow: 'rgba(0,0,0,.42)',
        stripe: 'rgba(255,255,255,.025)',
        tree1: '#12301E', tree2: '#1B4229', trunk: '#3A2E24',
        vignette: 'rgba(0,0,0,.38)'
      };
    }
    return {
      dark: false,
      skyTop: '#A9CBE3', skyBot: '#F4E7CC',
      hills: '#93AE93', hill2: '#7F9D82',
      turfBase: '#5D8A57', infield: '#679661', infieldStripe: 'rgba(255,255,255,.09)',
      dirtA: '#CBA274', dirtB: '#C0956A', laneLine: 'rgba(255,255,255,.28)',
      rail: '#FFFDF6', arch: '#FFFCF2', archAccent: '#9A5B12',
      stand: '#DDD2BF', standRow: '#C5B8A1', roof: '#9A5B12',
      boardBg: '#141C2B', boardBorder: '#D9A441', boardText: '#F6F1E4', boardSub: '#F3C677',
      lamp: '#FFF4CC', glow: 'rgba(255,240,190,.25)',
      finishA: '#FFFDF6', finishB: '#2A241C',
      dust: 'rgba(240,225,195,.55)',
      shadow: 'rgba(30,20,10,.28)',
      stripe: 'rgba(255,255,255,.06)',
      tree1: '#4C7C48', tree2: '#63935B', trunk: '#6B4E35',
      vignette: 'rgba(18,32,20,.30)'
    };
  }
  function shade(hex, pct) {
    try {
      var n = parseInt(hex.slice(1), 16);
      var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
      var f = function (c) { return clamp(Math.round(c + (pct > 0 ? (255 - c) * pct / 100 : c * pct / 100)), 0, 255); };
      return 'rgb(' + f(r) + ',' + f(g) + ',' + f(b) + ')';
    } catch (e) { return hex; }
  }

  /* ---------- 카메라 ---------- */
  function leaderWorld() {
    var F = state.field; if (!F.length) return { x: 0, z: 0, s: 0 };
    var lead = F[0];
    for (var i = 1; i < F.length; i++) {
      var a = F[i].sim ? F[i].sim.pos : 0, b = lead.sim ? lead.sim.pos : 0;
      if (a > b) lead = F[i];
    }
    var s = lead.sim ? (lead.sim.finished ? 1 : lead.sim.pos) : 0;
    var p = pathPoint(s, 0);
    return { x: p.x, z: p.z, s: s };
  }

  function wantedCam(t) {
    var narrow = state.cw / state.ch < 1.9;
    var lead = leaderWorld();
    var leadX = lead.x, leadZ = lead.z;
    if (state.phase === 'betting') {
      if (narrow) return { pos: [Math.sin(t * 0.25) * 2, 42, 100], tgt: [0, 0, 8], fov: 50 };
      return { pos: [Math.sin(t * 0.2) * 4, 58, 128], tgt: [0, 0, 2], fov: 46 };
    }
    var k = state.phase === 'racing' ? smoothstep(0.80, 0.90, state.leaderS) : 1;
    var base = narrow
      ? { pos: [leadX * 0.7, 40, 96 + leadZ * 0.85], tgt: [leadX * 0.88, 0, leadZ * 0.8], fov: 52 }
      : { pos: [leadX * 0.78, 50, 112 + leadZ * 0.85], tgt: [leadX * 0.9, 0, leadZ * 0.85], fov: 42 };
    var zoom = narrow
      ? { pos: [0, 18, 80], tgt: [0, 7, 43], fov: 48 }
      : { pos: [4, 20, 84], tgt: [0, 8, 43], fov: 43 };
    return { pos: vlerp(base.pos, zoom.pos, k), tgt: vlerp(base.tgt, zoom.tgt, k), fov: base.fov + (zoom.fov - base.fov) * k };
  }

  function updateCam(dt, snap) {
    if (!state.cw || !state.ch) return;
    var want = wantedCam(performance.now() / 1000);
    if (!state.camCur || snap) {
      state.camCur = { pos: want.pos.slice(), tgt: want.tgt.slice(), fov: want.fov };
      return;
    }
    var a = 1 - Math.exp(-dt * (state.phase === 'racing' ? 3.2 : 2.2));
    state.camCur.pos = vlerp(state.camCur.pos, want.pos, a);
    state.camCur.tgt = vlerp(state.camCur.tgt, want.tgt, a);
    state.camCur.fov = state.camCur.fov + (want.fov - state.camCur.fov) * a;
  }

  /* ---------- 캔버스 크기 ---------- */
  function resizeCanvas() {
    var wrap = $('#canvasWrap');
    var rect = wrap.getBoundingClientRect();
    if (rect.width < 10) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.cw = Math.round(rect.width);
    state.ch = Math.round(rect.height);
    state.dpr = dpr;
    if (T3D) { T3D.resize(state.cw, state.ch, dpr); return; }
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    updateCam(1 / 60, true);
  }

  /* ---------- 그리기 도우미 ---------- */
  function quad(cam, pts, fill, stroke, lw) {
    var out = [];
    for (var i = 0; i < pts.length; i++) {
      var p = project(cam, pts[i][0], pts[i][1], pts[i][2]);
      if (!p) return null;
      out.push(p);
    }
    ctx.beginPath();
    ctx.moveTo(out[0].x, out[0].y);
    for (i = 1; i < out.length; i++) ctx.lineTo(out[i].x, out[i].y);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
    return out;
  }

  function ribbon(cam, offA, offB, fill) {
    var N = 80, pts = [], i, s, po, pi, p;
    for (i = 0; i <= N; i++) {
      s = i / N; po = pathPoint(s, offB); p = project(cam, po.x, 0, po.z); if (!p) return; pts.push(p);
    }
    for (i = N; i >= 0; i--) {
      s = i / N; pi = pathPoint(s, offA); p = project(cam, pi.x, 0, pi.z); if (!p) return; pts.push(p);
    }
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fillStyle = fill; ctx.fill();
  }

  function drawSkyAndGround(cam, pal, W, H) {
    var dirH = vnorm([cam.dir[0], 0, cam.dir[2]]);
    var far = project(cam, cam.pos[0] + dirH[0] * 3000, 0, cam.pos[2] + dirH[2] * 3000);
    var horizonY = far ? clamp(far.y, 0, H) : H * 0.2;

    var sky = ctx.createLinearGradient(0, 0, 0, Math.max(horizonY, 30));
    sky.addColorStop(0, pal.skyTop); sky.addColorStop(1, pal.skyBot);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, Math.max(horizonY, 0) + 2);

    /* 해 / 달 */
    if (!pal.dark) {
      var sx = W * 0.84, sy = Math.max(16, horizonY * 0.34);
      var g = ctx.createRadialGradient(sx, sy, 2, sx, sy, 46);
      g.addColorStop(0, 'rgba(255,246,214,.95)'); g.addColorStop(0.35, 'rgba(255,236,180,.55)'); g.addColorStop(1, 'rgba(255,236,180,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, 46, 0, Math.PI * 2); ctx.fill();
    } else {
      var mx = W * 0.82, my = Math.max(14, horizonY * 0.30);
      ctx.fillStyle = 'rgba(232,236,244,.9)'; ctx.beginPath(); ctx.arc(mx, my, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = pal.skyTop; ctx.beginPath(); ctx.arc(mx + 4, my - 3, 8, 0, Math.PI * 2); ctx.fill();
    }

    /* 언덕 실루엣 */
    ctx.fillStyle = pal.hill;
    ctx.beginPath(); ctx.moveTo(0, horizonY + 2);
    for (var x = 0; x <= W; x += 24) {
      var y = horizonY - 8 - 10 * Math.sin(x * 0.008 + 1.3) - 6 * Math.sin(x * 0.019 + 0.5);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, horizonY + 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = pal.hill2;
    ctx.beginPath(); ctx.moveTo(0, horizonY + 2);
    for (x = 0; x <= W; x += 24) {
      var y2 = horizonY - 3 - 7 * Math.sin(x * 0.011 + 3.1) - 4 * Math.sin(x * 0.023);
      ctx.lineTo(x, y2);
    }
    ctx.lineTo(W, horizonY + 2); ctx.closePath(); ctx.fill();

    /* 잔디 바탕 */
    var gr = ctx.createLinearGradient(0, horizonY, 0, H);
    gr.addColorStop(0, shade(pal.turfBase, pal.dark ? -30 : 14));
    gr.addColorStop(0.55, pal.turfBase);
    gr.addColorStop(1, shade(pal.turfBase, pal.dark ? -18 : -12));
    ctx.fillStyle = gr; ctx.fillRect(0, horizonY, W, H - horizonY + 1);

    /* 잔디 줄무늬 (바깥 잔디까지 은은하게) */
    for (var zi = -8; zi < 4; zi++) {
      if ((zi + 8) % 2 === 0) quad(cam, [[-280, 0.008, zi * 24], [280, 0.008, zi * 24], [280, 0.008, zi * 24 + 24], [-280, 0.008, zi * 24 + 24]], pal.stripe);
    }
  }

  function drawGrandstand(cam, pal) {
    var x0 = -128, x1 = 128, zf = -84, zb = -112, h = 23;
    /* 지붕 */
    quad(cam, [[x0 - 4, h + 5, zf + 4], [x1 + 4, h + 5, zf + 4], [x1 + 4, h + 7, zb], [x0 - 4, h + 7, zb]], pal.roof, pal.dark ? 'rgba(255,255,255,.08)' : 'rgba(0,0,0,.12)', 1);
    /* 앞면 */
    var face = quad(cam, [[x0, 0, zf], [x1, 0, zf], [x1, h, zf], [x0, h, zf]], pal.stand);
    if (face) {
      /* 좌석 줄 */
      ctx.strokeStyle = pal.standRow; ctx.lineWidth = 1.2;
      for (var yy = 4; yy < h; yy += 4.4) {
        var a = project(cam, x0, yy, zf), b = project(cam, x1, yy, zf);
        if (a && b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
      }
      /* 기둥 */
      for (var px = x0; px <= x1; px += 32) {
        var c = project(cam, px, 0, zf), d = project(cam, px, h, zf);
        if (c && d) { ctx.strokeStyle = pal.standRow; ctx.lineWidth = Math.max(1.5, c.s * 0.5); ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.stroke(); }
      }
    }
    /* 조명탑 */
    [-122, 122].forEach(function (lx) {
      var b = project(cam, lx, 0, -88), tp = project(cam, lx, 44, -88);
      if (!b || !tp) return;
      ctx.strokeStyle = pal.dark ? '#3A465C' : '#8B8474'; ctx.lineWidth = Math.max(2, b.s * 0.7);
      ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(tp.x, tp.y); ctx.stroke();
      var n = tp.s;
      ctx.fillStyle = pal.lamp;
      [-0.6, 0, 0.6].forEach(function (dx) {
        var lxp = tp.x + dx * n * 2.4, lyp = tp.y - Math.abs(dx) * n * 0.5;
        ctx.beginPath(); ctx.arc(lxp, lyp, Math.max(1.6, n * 0.55), 0, Math.PI * 2); ctx.fill();
        if (pal.dark) { ctx.fillStyle = pal.glow; ctx.beginPath(); ctx.arc(lxp, lyp, Math.max(4, n * 1.9), 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = pal.lamp; }
      });
    });
  }

  function drawInfield(cam, pal) {
    var N = 90, i, pts = [], s, p, pt;
    for (i = 0; i <= N; i++) {
      s = i / N; pt = pathPoint(s, -TRACK.HW + 0.15); p = project(cam, pt.x, 0, pt.z); if (p) pts.push(p);
    }
    if (pts.length < N) return;
    ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
    for (i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fillStyle = pal.infield; ctx.fill();
    ctx.save(); ctx.clip();
    /* 잔디 줄무늬 */
    for (var bx = -130; bx < 130; bx += 20) {
      if ((Math.floor((bx + 130) / 20) % 2) === 0) quad(cam, [[bx, 0.01, -60], [bx + 20, 0.01, -60], [bx + 20, 0.01, 60], [bx, 0.01, 60]], pal.infieldStripe);
    }
    ctx.restore();
    /* 중앙 원 엠블럼 */
    var cx = 0, cz = -10, rad = 13, ring = [];
    for (i = 0; i <= 40; i++) {
      var a = i / 40 * Math.PI * 2;
      p = project(cam, cx + Math.cos(a) * rad, 0.02, cz + Math.sin(a) * rad * 0.9);
      if (p) ring.push(p);
    }
    if (ring.length > 30) {
      ctx.beginPath(); ctx.moveTo(ring[0].x, ring[0].y);
      for (i = 1; i < ring.length; i++) ctx.lineTo(ring[i].x, ring[i].y);
      ctx.closePath();
      ctx.strokeStyle = pal.dark ? 'rgba(222,182,82,.42)' : 'rgba(255,253,246,.62)';
      ctx.lineWidth = 2; ctx.stroke();
      var cp = project(cam, cx, 0.02, cz);
      if (cp) {
        ctx.fillStyle = pal.dark ? 'rgba(222,182,82,.55)' : 'rgba(255,253,246,.78)';
        ctx.font = '900 ' + Math.max(9, cp.s * 3.4) + 'px "Pretendard Variable", Pretendard, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('레드마컵', cp.x, cp.y);
      }
    }
  }

  function drawTrack(cam, pal) {
    var lanes = 10;
    for (var k = 0; k < lanes; k++) {
      var offA = -TRACK.HW + k * (TRACK.HW * 2 / lanes);
      var offB = offA + TRACK.HW * 2 / lanes;
      ribbon(cam, offA, offB, k % 2 === 0 ? pal.dirtA : pal.dirtB);
    }
    /* 모래·잔디 질감 점묘 */
    if (!state.specks) {
      var srng = mulberry32(7707); state.specks = [];
      for (var si = 0; si < 190; si++) state.specks.push({ s: srng(), off: -TRACK.HW + srng() * TRACK.HW * 2, r: 0.3 + srng() * 0.5 });
    }
    ctx.fillStyle = pal.dark ? 'rgba(0,0,0,.22)' : 'rgba(92,62,32,.17)';
    for (var sp = 0; sp < state.specks.length; sp++) {
      var sk = state.specks[sp];
      var spt = pathPoint(sk.s, sk.off);
      var spp = project(cam, spt.x, 0.025, spt.z);
      if (!spp) continue;
      ctx.beginPath(); ctx.arc(spp.x, spp.y, Math.max(0.6, spp.s * sk.r * 0.16), 0, Math.PI * 2); ctx.fill();
    }
    /* 차선 구분선 */
    ctx.strokeStyle = pal.laneLine; ctx.lineWidth = 1;
    for (var b = 1; b < lanes; b++) {
      var off = -TRACK.HW + b * (TRACK.HW * 2 / lanes);
      ctx.beginPath();
      var started = false;
      for (var i = 0; i <= 80; i++) {
        var pt = pathPoint(i / 80, off); var p = project(cam, pt.x, 0.02, pt.z);
        if (!p) { started = false; continue; }
        if (!started) { ctx.moveTo(p.x, p.y); started = true; } else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }
    /* 바깥/안쪽 흙 경계 */
    ctx.strokeStyle = pal.dark ? 'rgba(0,0,0,.35)' : 'rgba(90,60,30,.35)'; ctx.lineWidth = 1.5;
    [TRACK.HW, -TRACK.HW].forEach(function (o) {
      ctx.beginPath(); var st = false;
      for (var i = 0; i <= 80; i++) {
        var pt = pathPoint(i / 80, o); var p = project(cam, pt.x, 0.01, pt.z);
        if (!p) { st = false; continue; }
        if (!st) { ctx.moveTo(p.x, p.y); st = true; } else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    });
    /* 결승선 체커 */
    var halfW = 1.1 / T_CENTER;
    for (var ln = 0; ln < lanes; ln++) {
      var oA = -TRACK.HW + ln * 1.9, oB = oA + 1.9;
      var c1 = pathPoint(1 - halfW, oA), c2 = pathPoint(1 - halfW, oB), c3 = pathPoint(1 + halfW, oB), c4 = pathPoint(1 + halfW, oA);
      quad(cam, [[c1.x, 0.03, c1.z], [c2.x, 0.03, c2.z], [c3.x, 0.03, c3.z], [c4.x, 0.03, c4.z]], ln % 2 === 0 ? pal.finishA : pal.finishB);
    }
  }

  var TREES = [
    [-136, 28, 1.15], [-150, -4, 1.0], [-140, -36, 1.2], [-126, -64, 0.95],
    [138, 30, 1.1], [152, -2, 1.0], [142, -38, 1.2], [126, -68, 0.95],
    [-72, -78, 1.0], [-26, -82, 0.9], [30, -82, 1.05], [76, -78, 0.95]
  ];
  function drawTreeItems(cam, pal, items) {
    TREES.forEach(function (t) {
      var b = project(cam, t[0], 0, t[1]);
      if (!b) return;
      var s = b.s * t[2];
      items.push({
        z: b.cz + 6,
        draw: function () {
          ctx.strokeStyle = pal.trunk; ctx.lineWidth = Math.max(1.2, s * 0.42); ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x, b.y - s * 2.4); ctx.stroke();
          ctx.fillStyle = pal.tree1;
          ctx.beginPath(); ctx.arc(b.x - s * 1.3, b.y - s * 3.1, s * 1.85, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(b.x + s * 1.4, b.y - s * 3.3, s * 1.75, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = pal.tree2;
          ctx.beginPath(); ctx.arc(b.x, b.y - s * 4.6, s * 2.05, 0, Math.PI * 2); ctx.fill();
        }
      });
    });
  }

  function drawScoreboardItem(cam, pal, items) {
    var cx = 0, cz = -22, w = 22, y0 = 9, y1 = 24;
    var cp = project(cam, cx, (y0 + y1) / 2, cz);
    if (!cp) return;
    items.push({
      z: cp.cz + 2,
      draw: function () {
        /* 기둥 */
        [-15, 15].forEach(function (dx) {
          var b = project(cam, cx + dx, 0, cz), t = project(cam, cx + dx, y0 + 1, cz);
          if (b && t) { ctx.strokeStyle = pal.dark ? '#39445A' : '#8D8069'; ctx.lineWidth = Math.max(2, b.s * 0.55); ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(t.x, t.y); ctx.stroke(); }
        });
        var q = quad(cam, [[cx - w, y1, cz], [cx + w, y1, cz], [cx + w, y0, cz], [cx - w, y0, cz]], pal.boardBg, pal.boardBorder, Math.max(1.5, cp.s * 0.35));
        if (!q) return;
        var mid = project(cam, cx, (y0 + y1) / 2 + 1.5, cz);
        var fs = Math.max(8, cp.s * 2.5);
        if (mid) {
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillStyle = pal.boardText;
          ctx.font = '900 ' + fs + 'px "Pretendard Variable", Pretendard, sans-serif';
          ctx.fillText('제' + state.raceNo + '경주', mid.x, mid.y - fs * 0.45);
          ctx.fillStyle = pal.boardSub;
          ctx.font = '800 ' + Math.max(6, fs * 0.52) + 'px "Pretendard Variable", Pretendard, sans-serif';
          ctx.fillText('레드마컵 경마 · ' + state.raceNo + '/10', mid.x, mid.y + fs * 0.75);
        }
      }
    });
  }

  function drawFenceItems(cam, pal, items) {
    var railOffs = [TRACK.HW + 0.85, -(TRACK.HW + 0.85)];
    var segs = 40;
    railOffs.forEach(function (off) {
      for (var i = 0; i < segs; i++) {
        (function (i) {
          var a = pathPoint(i / segs, off), b = pathPoint((i + 1) / segs, off);
          var a0 = project(cam, a.x, 0, a.z), b0 = project(cam, b.x, 0, b.z);
          var a1 = project(cam, a.x, 2.0, a.z), b1 = project(cam, b.x, 2.0, b.z);
          var a2 = project(cam, a.x, 1.05, a.z), b2 = project(cam, b.x, 1.05, b.z);
          if (!a0 || !b0 || !a1 || !b1) return;
          items.push({
            z: (a1.cz + b1.cz) / 2,
            draw: function () {
              var lw = Math.max(1, a1.s * 0.26);
              ctx.strokeStyle = pal.rail; ctx.lineWidth = lw; ctx.lineCap = 'round';
              ctx.beginPath(); ctx.moveTo(a1.x, a1.y); ctx.lineTo(b1.x, b1.y); ctx.stroke();
              if (a2 && b2) { ctx.lineWidth = lw * 0.8; ctx.beginPath(); ctx.moveTo(a2.x, a2.y); ctx.lineTo(b2.x, b2.y); ctx.stroke(); }
              /* 기둥 */
              ctx.lineWidth = Math.max(1, a0.s * 0.24);
              ctx.beginPath(); ctx.moveTo(a0.x, a0.y); ctx.lineTo(a1.x, a1.y); ctx.stroke();
            }
          });
        })(i);
      }
    });
  }

  function drawArchItems(cam, pal, items) {
    var zA = TRACK.R - 10.8, zB = TRACK.R + 10.8, h = 13.5;
    [zA, zB].forEach(function (zz) {
      var b = project(cam, 0, 0, zz), t = project(cam, 0, h, zz);
      if (!b || !t) return;
      items.push({
        z: b.cz + 4,
        draw: function () {
          ctx.strokeStyle = pal.arch; ctx.lineWidth = Math.max(2.5, b.s * 1.05); ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(t.x, t.y); ctx.stroke();
          ctx.strokeStyle = pal.archAccent; ctx.lineWidth = Math.max(2.5, b.s * 1.15);
          ctx.beginPath(); ctx.moveTo(b.x, b.y - b.s * 1.2); ctx.lineTo(b.x, b.y - b.s * 2.4); ctx.stroke();
        }
      });
    });
    /* 가로 배너 (체커) */
    var segCount = 12;
    for (var i = 0; i < segCount; i++) {
      (function (i) {
        var z1 = zA + (zB - zA) * i / segCount, z2 = zA + (zB - zA) * (i + 1) / segCount;
        var p1 = project(cam, 0, h + 1.1, z1), p2 = project(cam, 0, h + 1.1, z2), p3 = project(cam, 0, h - 1.1, z2), p4 = project(cam, 0, h - 1.1, z1);
        if (!p1 || !p2 || !p3 || !p4) return;
        items.push({
          z: (p1.cz + p2.cz) / 2 + 3,
          draw: function () {
            ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y); ctx.lineTo(p4.x, p4.y); ctx.closePath();
            ctx.fillStyle = ((i % 2) === 0) ? pal.finishA : pal.finishB; ctx.fill();
            ctx.strokeStyle = pal.archAccent; ctx.lineWidth = 1; ctx.stroke();
          }
        });
      })(i);
    }
    var c = project(cam, 0, h + 1.1, (zA + zB) / 2);
    if (c) {
      items.push({
        z: c.cz + 2.5,
        draw: function () {
          ctx.fillStyle = pal.boardBg;
          var fw = Math.max(56, c.s * 13), fh = Math.max(14, c.s * 3.2);
          rr(c.x - fw / 2, c.y - fh * 1.55, fw, fh, 4, true);
          ctx.fillStyle = pal.boardText;
          ctx.font = '900 ' + Math.max(9, fh * 0.62) + 'px "Pretendard Variable", Pretendard, sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('결승선', c.x, c.y - fh * 1.05);
        }
      });
    }
  }

  function drawGateItems(cam, pal, items) {
    if (state.phase !== 'betting') return;
    /* 출발 게이트: 결승선 자리(x=0)에 10개 마번 칸 */
    for (var k = 0; k < 10; k++) {
      (function (k) {
        var z = TRACK.R - 8.3 + k * 1.84;
        var b = project(cam, 0, 0, z), t = project(cam, 0, 4.6, z);
        if (!b || !t) return;
        items.push({
          z: b.cz + 1.4,
          draw: function () {
            ctx.strokeStyle = pal.dark ? '#94A3B8' : '#7B6E58'; ctx.lineWidth = Math.max(1.2, b.s * 0.28); ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(t.x, t.y); ctx.stroke();
            /* 상단 바 */
            ctx.beginPath(); ctx.moveTo(t.x - b.s * 1.0, t.y); ctx.lineTo(t.x + b.s * 1.0, t.y); ctx.stroke();
          }
        });
      })(k);
    }
  }

  function drawHorseSprite(c, sx, sy, unit, e, gal, flip, highlight) {
    var silk = e.horse.silk, coat = e.horse.coat;
    var s = unit;
    if (s < 1.5) s = 1.5;
    c.save();
    c.translate(sx, sy);
    if (flip) c.scale(-1, 1);

    /* 그림자 */
    c.fillStyle = 'rgba(0,0,0,.26)';
    c.beginPath(); c.ellipse(0, 0.04 * s, 1.15 * s, 0.26 * s, 0, 0, Math.PI * 2); c.fill();

    var bobbing = Math.sin(gal * 2) * 0.05 * s;
    var legSwing = Math.sin(gal);
    var moving = gal > 0.01;

    /* 먼지 */
    if (moving && state.phase === 'racing') {
      c.fillStyle = 'rgba(235,220,190,.38)';
      for (var d = 0; d < 2; d++) {
        var dx = (-1.2 - d * 0.5) * s, dy = (-0.15 - d * 0.22) * s;
        c.beginPath(); c.arc(dx, dy + Math.sin(gal * 3 + d) * 0.08 * s, (0.20 - d * 0.05) * s, 0, Math.PI * 2); c.fill();
      }
    }

    /* 다리 4개 */
    c.strokeStyle = shade(coat, -22);
    c.lineWidth = Math.max(1, 0.15 * s); c.lineCap = 'round';
    var legs = [
      [-0.72, 0.55, 0], [-0.58, 0.5, Math.PI * 0.55],
      [0.62, 0.62, Math.PI], [0.76, 0.58, Math.PI * 1.5]
    ];
    for (var li = 0; li < 4; li++) {
      var lg = legs[li];
      var sw = moving ? Math.sin(gal + lg[2]) : 0.12 * (li % 2 ? 1 : -1);
      var hipX = lg[0] * s, hipY = -0.98 * s + bobbing;
      var footX = hipX + sw * 0.42 * s + (li >= 2 ? 0.08 * s : 0);
      var footY = 0;
      c.beginPath(); c.moveTo(hipX, hipY);
      c.quadraticCurveTo(hipX + sw * 0.1 * s, -0.5 * s, footX, footY);
      c.stroke();
    }

    /* 꼬리 */
    c.strokeStyle = shade(coat, -35); c.lineWidth = Math.max(1.2, 0.14 * s);
    c.beginPath(); c.moveTo(-0.95 * s, -1.42 * s + bobbing);
    c.quadraticCurveTo(-1.5 * s, -1.3 * s + bobbing + Math.sin(gal) * 0.08 * s, -1.62 * s, -0.82 * s + bobbing);
    c.stroke();

    /* 몸통 */
    c.fillStyle = coat;
    c.beginPath(); c.ellipse(0, -1.26 * s + bobbing, 1.04 * s, 0.47 * s, -0.04, 0, Math.PI * 2); c.fill();
    /* 목과 머리 */
    c.beginPath();
    c.moveTo(0.62 * s, -1.48 * s + bobbing);
    c.lineTo(1.02 * s, -2.02 * s + bobbing);
    c.lineTo(1.34 * s, -1.92 * s + bobbing);
    c.lineTo(0.9 * s, -1.22 * s + bobbing);
    c.closePath(); c.fill();
    c.beginPath(); c.ellipse(1.42 * s, -2.02 * s + bobbing, 0.28 * s, 0.18 * s, 0.28, 0, Math.PI * 2); c.fill();
    /* 귀 */
    c.beginPath(); c.moveTo(1.22 * s, -2.16 * s + bobbing); c.lineTo(1.28 * s, -2.36 * s + bobbing); c.lineTo(1.4 * s, -2.16 * s + bobbing); c.closePath(); c.fill();

    /* 기수 — 실크 */
    var jx = 0.02 * s, jy = -1.92 * s + bobbing;
    c.fillStyle = silk.body;
    c.beginPath(); c.ellipse(jx, jy, 0.30 * s, 0.38 * s, 0.32, 0, Math.PI * 2); c.fill();
    /* 기수 팔 (소매) */
    c.strokeStyle = silk.sleeve; c.lineWidth = Math.max(1.2, 0.14 * s);
    c.beginPath(); c.moveTo(jx + 0.12 * s, jy - 0.12 * s); c.lineTo(0.64 * s, -2.02 * s + bobbing); c.stroke();
    /* 머리 · 모자 */
    c.fillStyle = '#F1C9A5';
    c.beginPath(); c.arc(0.36 * s, -2.36 * s + bobbing, 0.14 * s, 0, Math.PI * 2); c.fill();
    c.fillStyle = silk.cap;
    c.beginPath(); c.arc(0.36 * s, -2.44 * s + bobbing, 0.17 * s, Math.PI * 0.95, Math.PI * 2.05); c.fill();

    /* 안장천 (마번) */
    var scW = 0.46 * s, scH = 0.42 * s;
    rr(-0.62 * s, -1.58 * s + bobbing, scW, scH, 0.08 * s, true, '#FFFFFF');
    c.fillStyle = silk.body;
    c.font = '900 ' + Math.max(5, 0.30 * s) + 'px "Pretendard Variable", Pretendard, sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(String(e.no), -0.62 * s + scW / 2, -1.58 * s + bobbing + scH * 0.52);

    /* 머리 위 마번 방울 */
    var by = -2.98 * s + bobbing;
    c.fillStyle = silk.body;
    c.beginPath(); c.arc(0, by, 0.48 * s, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#FFFFFF'; c.lineWidth = Math.max(1, 0.08 * s); c.stroke();
    c.fillStyle = '#FFFFFF';
    c.font = '900 ' + Math.max(6, 0.58 * s) + 'px "Pretendard Variable", Pretendard, sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(String(e.no), 0, by + 0.03 * s);

    if (highlight) {
      c.strokeStyle = highlight; c.lineWidth = Math.max(1.5, 0.12 * s);
      c.beginPath(); c.arc(0, by, 0.62 * s, 0, Math.PI * 2); c.stroke();
    }
    c.restore();
  }

  function rr(x, y, w, h, r, fill, fillColor) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fillColor; ctx.fill(); }
  }

  function drawCanvas(time) {
    var W = state.cw, H = state.ch;
    if (!W || !H) return;
    var c = state.camCur;
    if (!c) return;
    var cam = makeCam(c, W, H);
    var pal = palette();
    ctx.clearRect(0, 0, W, H);

    drawSkyAndGround(cam, pal, W, H);
    drawGrandstand(cam, pal);
    drawInfield(cam, pal);
    drawTrack(cam, pal);

    var items = [];
    drawScoreboardItem(cam, pal, items);
    drawTreeItems(cam, pal, items);
    drawFenceItems(cam, pal, items);
    drawArchItems(cam, pal, items);
    drawGateItems(cam, pal, items);

    /* 경주마 엔트리 */
    var F = state.field;
    for (var k = 0; k < F.length; k++) {
      (function (e) {
        var sim = e.sim;
        var sDraw = 0, gal = 0, moving = false;
        if (state.phase === 'betting' || !sim) { sDraw = 0; gal = 0; }
        else if (sim.finished) { sDraw = 1 + sim.runout; gal = sim.gallop; }
        else { sDraw = sim.pos; gal = sim.gallop; moving = true; }
        var off = laneOff(e.no);
        var pt = pathPoint(sDraw, off);
        var g = project(cam, pt.x, 0, pt.z);
        if (!g) return;
        var pt2 = pathPoint(sDraw + 0.004, off);
        var g2 = project(cam, pt2.x, 0, pt2.z);
        var flip = g2 ? (g2.x < g.x) : false;
        var unit = clamp(g.s * 4.0, 2.4, 80);
        var isMine = state.selected.indexOf(e.idx) >= 0;
        items.push({
          z: g.cz,
          draw: function () {
            drawHorseSprite(ctx, g.x, g.y, unit, e, gal, flip, isMine ? (pal.dark ? '#FFE7A3' : '#FFF3C4') : null);
          }
        });
      })(F[k]);
    }

    items.sort(function (a, b) { return b.z - a.z; });
    for (var i = 0; i < items.length; i++) items[i].draw();

    /* 아래쪽 가장자리 은은한 비네트 */
    var vg = ctx.createLinearGradient(0, H * 0.66, 0, H);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, pal.vignette);
    ctx.fillStyle = vg; ctx.fillRect(0, H * 0.66, W, H * 0.34);

    /* 상단 좌측 미니 라벨 (캔버스 안) */
    ctx.fillStyle = pal.dark ? 'rgba(12,18,32,.66)' : 'rgba(20,16,10,.60)';
    rr(10, 10, 118, 24, 8, true);
    ctx.fillStyle = '#F6F1E4';
    ctx.font = '800 12px "Pretendard Variable", Pretendard, sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('제' + state.raceNo + '경주 · 10두', 20, 22.5);
  }

  /* ============================================================
     결승선 SLOW 0.25x 사진 판정 리플레이 (~3.8초)
  ============================================================ */
  var REPLAY_REAL_DUR = 3.8;

  function buildReplay() {
    var F = state.field, r = state.results;
    var podium = r.podiumIdx;
    var times = F.map(function (e) { return e.sim.finished ? e.sim.finishTime : Infinity; });
    var tFirst = times[podium[0]];
    if (!isFinite(tFirst)) tFirst = state.simT;
    var tThird = times[podium[2]];
    var frames = state.replayFrames || [];
    var lastT = frames.length ? frames[frames.length - 1].t : state.simT;
    /* 1~3착 접전 구간(약 1초)을 0.25x 슬로우로 — 실시간 약 3.8초 */
    var diff = isFinite(tThird) ? Math.max(0, tThird - tFirst) : 0.6;
    var span = clamp(diff + 0.36, 0.72, 1.05);
    var before = Math.max(0.12, Math.min(0.5, span - diff));
    var tStart = Math.max(0, tFirst - before);
    var tEnd = Math.min(lastT, Math.max(tStart + span, (isFinite(tThird) ? tThird : tFirst) + 0.05));
    if (tEnd - tStart < 0.55) tEnd = Math.min(lastT, tStart + 0.55);
    var win = Math.max(0.3, tEnd - tStart);
    var durReal = clamp(win / 0.25, 3.5, 4.0);   /* 실시간 3.5~4초 · 배속 ≈ 0.25x */
    state.replay = {
      tStart: tStart, tEnd: tEnd, speed: win / durReal, durReal: durReal,
      times: times, podium: podium.slice(), order: r.order.slice()
    };
    state.finalSim = F.map(function (e) {
      return { pos: e.sim.pos, gallop: e.sim.gallop, finished: e.sim.finished, finishTime: e.sim.finishTime, runout: e.sim.runout };
    });
  }

  function openReplayUi() {
    if ($replayUi) $replayUi.hidden = false;
    if ($replayPodium) $replayPodium.innerHTML = '';
    if ($replayFlash) $replayFlash.classList.remove('go', 'soft');
    state.rpShown = 0;
    state.rpFlash = [false, false, false];
    state.replayPaused = false;
  }

  function closeReplayUi() {
    if ($replayUi) $replayUi.hidden = true;
    if ($replayPodium) $replayPodium.innerHTML = '';
    if ($replayFlash) $replayFlash.classList.remove('go', 'soft');
  }

  function findReplayIndex(t) {
    var fr = state.replayFrames; if (!fr || !fr.length) return 0;
    var i = state._rpi || 0;
    if (i > fr.length - 1) i = fr.length - 1;
    while (i < fr.length - 2 && fr[i + 1].t <= t) i++;
    while (i > 0 && fr[i].t > t) i--;
    state._rpi = i;
    return i;
  }

  function applyReplayFrame(t) {
    var fr = state.replayFrames; if (!fr || !fr.length) return;
    var i = findReplayIndex(t);
    var a = fr[i], b = fr[Math.min(fr.length - 1, i + 1)];
    var k = b.t > a.t ? clamp((t - a.t) / (b.t - a.t), 0, 1) : 1;
    var F = state.field;
    for (var j = 0; j < F.length; j++) {
      var da = a.d[j], db = b.d[j];
      var sim = F[j].sim;
      sim.pos = da[0] + (db[0] - da[0]) * k;
      sim.gallop = da[1] + (db[1] - da[1]) * k;
      sim.finished = !!da[2];
      sim.runout = da[3] + (db[3] - da[3]) * k;
    }
  }

  function fireReplayFlash(power) {
    if (!$replayFlash) return;
    $replayFlash.classList.remove('go', 'soft');
    void $replayFlash.offsetWidth;
    $replayFlash.classList.add('go');
    if (power < 1) $replayFlash.classList.add('soft');
  }

  function updateReplayPodiumDom(t) {
    var rp = state.replay; if (!rp) return;
    var F = state.field;
    for (var k = 0; k < 3; k++) {
      var idx = rp.podium[k];
      if (idx == null) continue;
      var ft = rp.times[idx];
      if (t >= ft && !state.rpFlash[k]) {
        state.rpFlash[k] = true;
        var e = F[idx];
        if ($replayPodium) {
          var row = document.createElement('div');
          row.className = 'rp-prow place-' + (k + 1);
          row.innerHTML = '<em>' + (k + 1) + '착</em><i style="' + silkVar(e) + '">' + e.no + '</i><b>' + e.horse.name + '</b>';
          $replayPodium.appendChild(row);
        }
        /* 카메라 플래시 · 셔터음 — 1착 통과 정각에 선명하게, 2·3착은 가볍게 */
        fireReplayFlash(k === 0 ? 1 : 0.55);
        SFX.shutter(k === 0 ? 1 : 0.55);
      }
    }
  }

  function stepReplay(dt) {
    var rp = state.replay;
    if (!rp) { finishReplay(); return; }
    if (!state.replayPaused) state.replayT += dt;
    state.replaySimT = Math.min(rp.tEnd, rp.tStart + state.replayT * rp.speed);
    applyReplayFrame(state.replaySimT);
    updateReplayPodiumDom(state.replaySimT);
    if (state.replayT >= rp.durReal) finishReplay();
  }

  function finishReplay() {
    if (state.phase !== 'replay') return;
    var F = state.field;
    if (state.finalSim) {
      F.forEach(function (e, j) {
        var s = state.finalSim[j]; if (!s) return;
        e.sim.pos = s.pos; e.sim.gallop = s.gallop; e.sim.finished = s.finished; e.sim.finishTime = s.finishTime; e.sim.runout = s.runout;
      });
    }
    state.phase = 'result';
    state.replayPaused = false;
    closeReplayUi();
    var withSound = !state.resultShown;
    state.resultShown = true;
    showResults(withSound);
  }

  function showResults(withSound) {
    var r = state.results; if (!r) return;
    renderHeadPhase();
    updatePhaseControls();
    renderBoard();
    $balance.textContent = fmt(state.balance);
    updateRankChips(r.order, 'final');
    renderStageResult();
    if (withSound) {
      if (state.bet) { if (state.bet.won) SFX.win(); else SFX.lose(); }
      else SFX.finish();
    }
  }

  function replayAgain() {
    if (state.phase !== 'result' || !state.replay) return;
    SFX.click();
    state.phase = 'replay';
    state.replayT = 0;
    state._rpi = 0;
    state.replaySimT = state.replay.tStart;
    $stageResult.hidden = true;
    applyReplayFrame(state.replay.tStart);
    openReplayUi();
    renderHeadPhase();
    updatePhaseControls();
  }

  /* ============================================================
     메인 루프
  ============================================================ */
  function loop(now) {
    var elapsed = Math.max(0.001, (now - state.lastFrame) / 1000 || 0.016);
    var rawDt = Math.min(0.25, elapsed);
    var dt = Math.min(0.05, rawDt);
    state.lastFrame = now;
    state.raf = requestAnimationFrame(loop);
    if (state.phase === 'racing') stepSimulation(dt);
    else if (state.phase === 'replay') stepReplay(Math.min(0.6, elapsed));
    if (T3D) {
      try { T3D.update(dt, now / 1000, state); } catch (e) { /* 렌더 오류 무시 */ }
      return;
    }
    updateCam(dt, false);
    drawCanvas(now / 1000);
  }

  /* ============================================================
     이벤트 바인딩
  ============================================================ */
  $betTypes.addEventListener('click', function (ev) {
    var b = ev.target.closest('.bt-btn');
    if (b) setBetType(b.dataset.betType);
  });
  $horseGrid.addEventListener('click', function (ev) {
    var b = ev.target.closest('.horse-card');
    if (b) toggleHorse(Number(b.dataset.idx));
  });
  $analysisList.addEventListener('click', function (ev) {
    var b = ev.target.closest('.an-item');
    if (!b) return;
    if (state.phase !== 'betting') return;
    if (state.bet) { toast('예측 등록 후에는 마번을 바꿀 수 없습니다.', true); SFX.err(); return; }
    toggleHorse(Number(b.dataset.idx));
  });
  $('#amtQuick').addEventListener('click', function (ev) {
    var b = ev.target.closest('button');
    if (!b) return;
    SFX.click();
    setAmount(b.dataset.amt === 'all' ? 'all' : Number(b.dataset.amt));
  });
  $amountInput.addEventListener('input', function () {
    if (state.phase !== 'betting' || state.bet) return;
    var v = Math.floor(Number($amountInput.value) || 0);
    if (v > state.balance) { v = state.balance; $amountInput.value = v; }
    state.amount = v;
    renderBetPreview();
  });
  $amountInput.addEventListener('blur', function () {
    if (state.phase !== 'betting' || state.bet) return;
    var v = Math.floor((Number($amountInput.value) || 0) / 10000) * 10000;
    if (v < 10000) v = Math.min(10000, state.balance);
    if (v > state.balance) v = state.balance;
    $amountInput.value = v; state.amount = v;
    renderBetPreview();
  });
  $registerBtn.addEventListener('click', registerBet);
  $startNowBtn.addEventListener('click', function () {
    SFX.click();
    if (state.phase === 'betting') { state.endsAt = Date.now(); startRace(); }
  });
  if ($replaySkipBtn) $replaySkipBtn.addEventListener('click', function () { SFX.click(); finishReplay(); });

  /* 모바일 탭 */
  var $mobileTabs = $('#mobileTabs');
  function setMobileTab(tab) {
    $mobileTabs.querySelectorAll('.mt-btn').forEach(function (b) {
      var on = b.dataset.mtab === tab;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    document.body.dataset.mtab = tab;
    $$('.m-panel').forEach(function (p) { p.classList.toggle('m-active', p.dataset.mpanel === tab); });
  }
  $mobileTabs.addEventListener('click', function (ev) {
    var b = ev.target.closest('.mt-btn');
    if (b) { SFX.click(); setMobileTab(b.dataset.mtab); }
  });

  /* 크기 · 테마 변화 */
  if (window.ResizeObserver) {
    var ro = new ResizeObserver(function () { resizeCanvas(); });
    ro.observe($('#canvasWrap'));
  }
  window.addEventListener('resize', function () { resizeCanvas(); });
  var themeObs = new MutationObserver(function () { /* 다음 프레임에 팔레트 자동 반영 */ });
  themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  /* ============================================================
     시작
  ============================================================ */
  function init() {
    try { if (localStorage.getItem('redma_cup_sound') === 'off') state.sound = false; } catch (e) {}
    applySound();
    resizeCanvas();
    setupRace(1);
    setMobileTab('bet');
    state.lastFrame = performance.now();
    state.raf = requestAnimationFrame(loop);
  }

  init();

  /* 검증용 노출 (읽기 전용) */
  window.__redmacup = {
    state: state,
    startRace: startRace,
    nextRace: nextRace,
    setBetType: setBetType,
    toggleHorse: toggleHorse,
    registerBet: registerBet,
    setAmount: setAmount,
    oddsWin: oddsWin,
    oddsPair: oddsPair,
    oddsExacta: oddsExacta,
    boardRows: boardRows,
    concludeRace: concludeRace,
    setupRace: setupRace,
    replayAgain: replayAgain,
    finishReplay: finishReplay,
    renderer3d: T3D,
    replaySeek: function (simT) {
      var rp = state.replay; if (!rp || state.phase !== 'replay') return false;
      var t = clamp(simT, rp.tStart, rp.tEnd);
      state.replayT = (t - rp.tStart) / rp.speed;
      state.replaySimT = t;
      applyReplayFrame(t);
      updateReplayPodiumDom(t);
      return true;
    },
    setReplayPaused: function (p) { state.replayPaused = !!p; },
    pause: function () { if (state.raf) { cancelAnimationFrame(state.raf); state.raf = null; } },
    resume: function () { if (!state.raf) { state.lastFrame = performance.now(); state.raf = requestAnimationFrame(loop); } },
    /* 검증·영상 캡처용 수동 1프레임 진행 (루프 정지 상태에서) */
    stepFrame: function (dtSim) {
      var dt = Math.min(0.05, dtSim || 0.0167);
      state.lastFrame = performance.now();
      if (state.phase === 'racing') stepSimulation(dt);
      else if (state.phase === 'replay') stepReplay(dt);
      if (T3D) { try { T3D.update(dt, performance.now() / 1000, state); } catch (e) {} return; }
      updateCam(dt, false);
      drawCanvas(performance.now() / 1000);
    }
  };
})();
