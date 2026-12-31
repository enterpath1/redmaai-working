/* ============================================================
   레드마 슬롯 (REDMA SLOT) — 4×4 · 10 LINES · 가상 레드 전용
   · 확률·배당은 engine.js (표준형 RTP 95.01% · 16칸 독립 가중 추첨)
   · 연출: 1~5단계 에스컬레이션 예고(결과 등급에 정확히 매핑 — 헛티저 0%)
   · 당첨 이펙트: 일반(딩동팡) · 중급(사이버 폭죽) · 고급(레이저 빔) · 잭팟(풀 연출)
   ============================================================ */
(function () {
  'use strict';
  var Engine = window.RedmaSlotEngine;
  var $ = function (id) { return document.getElementById(id); };
  function fmt(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  /* ---------------- 환경 ---------------- */
  var params;
  try { params = new URLSearchParams(location.search); } catch (e) { params = { get: function () { return null; } }; }
  var EMBED = params.get('embed') === '1';
  var START_BALANCE = 1000000;
  var BET = Engine.BET;                 /* 1스핀 1,000 레드 */
  var LS_BAL = 'redma_slot_balance_v1';
  var LS_SOUND = 'redma_slot_sound_v1';
  var LS_THEME = 'redma_slot_theme_v1';
  var SYMS = Engine.SYMBOLS;

  /* ---------------- DOM ---------------- */
  var app = $('app'), reelsEl = $('reels'), monitorEl = $('monitor');
  var linesSvg = $('linesSvg'), balanceEl = $('balance'), winbarEl = $('winbar'), wbIco = $('wbIco'), wbMain = $('wbMain'), wbSub = $('wbSub');
  var spinBtn = $('btnSpin'), spinLabel = $('spinLabel');
  var btnAuto10 = $('btnAuto10'), btnAuto50 = $('btnAuto50'), btnRecharge = $('btnRecharge');
  var btnSound = $('btnSound'), sndIco = $('sndIco'), sndTxt = $('sndTxt'), btnTheme = $('btnTheme');
  var themeIco = $('themeIco'), themeTxt = $('themeTxt'), btnInfo = $('btnInfo');
  var btnBack = $('btnBack');
  var stageChip = $('stageChip'), stageStep = $('stageStep'), stageName = $('stageName'), finalBadge = $('finalBadge');
  var celebrateEl = $('celebrate'), cbKicker = $('cbKicker'), cbTitle = $('cbTitle'), cbAmount = $('cbAmount');
  var payModal = $('payModal'), payClose = $('payClose'), payBody = $('payBody');
  var toastEl = $('toast'), flashEl = $('flash');
  var metaTheme = $('metaTheme');

  /* ---------------- 상태 ---------------- */
  var state = {
    balance: START_BALANCE,
    sound: true,
    busy: false,
    spinning: false,
    auto: 0, autoTotal: 0,
    lastWin: 0
  };
  try {
    var sb = parseInt(localStorage.getItem(LS_BAL), 10);
    if (isFinite(sb) && sb >= 0) state.balance = sb;
    if (localStorage.getItem(LS_SOUND) === '0') state.sound = false;
  } catch (e) {}

  var rng = Engine.makeRng();
  var reelEls = [], stripEls = [], pitch = 0;
  var lastResult = null, forcedGrid = null;
  var running = false;
  var autoTimer = null, celebrateTimer = null, toastTimer = null;
  var tickTimer = null;

  function curTheme() { return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark'; }
  function persistBalance() { try { localStorage.setItem(LS_BAL, String(state.balance)); } catch (e) {} }

  /* ============================================================
     사운드 (Web Audio 합성 — 외부 파일 0)
     ============================================================ */
  var AC = null, noiseBuf = null;
  function ac() {
    if (!state.sound) return null;
    if (!AC) {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      try { AC = new Ctx(); } catch (e) { return null; }
    }
    if (AC.state === 'suspended') { try { AC.resume(); } catch (e) {} }
    return AC;
  }
  window.addEventListener('pointerdown', function () { if (state.sound) { ac(); Bgm.start(); } }, { passive: true });
  window.addEventListener('keydown', function () { if (state.sound) { ac(); Bgm.start(); } });

  function tone(freq, dur, type, vol, when, opt) {
    var c = ac(); if (!c) return;
    opt = opt || {};
    var t0 = c.currentTime + (when || 0);
    var o = c.createOscillator(); o.type = type || 'sine';
    o.frequency.setValueAtTime(Math.max(20, freq), t0);
    if (opt.to) o.frequency.exponentialRampToValueAtTime(Math.max(20, opt.to), t0 + dur);
    var g = c.createGain();
    var v = Math.max(0.0002, vol == null ? 0.12 : vol);
    g.gain.setValueAtTime(0.0002, t0);
    g.gain.exponentialRampToValueAtTime(v, t0 + (opt.attack || 0.008));
    g.gain.exponentialRampToValueAtTime(0.0002, t0 + dur);
    o.connect(g); g.connect(c.destination);
    o.start(t0); o.stop(t0 + dur + 0.04);
  }
  function getNoise(c) {
    if (!noiseBuf) {
      noiseBuf = c.createBuffer(1, Math.floor(c.sampleRate * 0.6), c.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return noiseBuf;
  }
  function noiseHit(dur, vol, when, ftype, f0, f1, q) {
    var c = ac(); if (!c) return;
    var t0 = c.currentTime + (when || 0);
    var src = c.createBufferSource(); src.buffer = getNoise(c); src.loop = true;
    var f = c.createBiquadFilter(); f.type = ftype || 'bandpass';
    f.frequency.setValueAtTime(f0 || 1400, t0);
    if (f1) f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t0 + dur);
    f.Q.value = q == null ? 0.8 : q;
    var g = c.createGain();
    g.gain.setValueAtTime(0.0002, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.08), t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0002, t0 + dur);
    src.connect(f); f.connect(g); g.connect(c.destination);
    src.start(t0); src.stop(t0 + dur + 0.03);
  }

  var sfx = {
    click: function () { tone(780, 0.04, 'triangle', 0.08); },
    /* 말발굽 한 방: 저음 펀치 + 짧은 트랙 노이즈 */
    clop: function (when, strength, pitchMul) {
      var s = strength == null ? 1 : strength, pm = pitchMul || 1;
      var f = 150 * pm + Math.random() * 14;
      tone(f, 0.055, 'sine', 0.10 * s, when, { to: f * 0.55, attack: 0.003 });
      noiseHit(0.035, 0.075 * s, when, 'bandpass', 1500 * pm, 420, 1.2);
      noiseHit(0.012, 0.05 * s, when, 'highpass', 3200, 0, 0.7);
    },
    /* 한 번의 우다다다(4박) — period(ms) 안에 4발 */
    gallop: function (period, speed, when) {
      var p = period / speed;
      var w = when || 0;
      var hits = [[0, 1.0], [0.085, 0.8], [0.16, 0.72], [0.27, 0.95]];
      for (var i = 0; i < hits.length; i++) {
        sfx.clop(w + hits[i][0] * p, hits[i][1], 0.94 + (i === 3 ? 0.12 : 0));
      }
    },
    /* 착지음: 1→2→3→4열 순서대로 피치 상승 */
    stop: function (c, big) {
      var f = 220 * Math.pow(1.16, c);
      tone(f, 0.13, 'sine', 0.20 * (big || 1), 0, { to: f * 0.5 });
      tone(f * 2.02, 0.05, 'triangle', 0.07, 0, {});
      noiseHit(0.045, 0.10 * (big || 1), 0, 'bandpass', 2300 + c * 220, 600, 0.9);
    },
    /* 심장 박동: 두근(2박) */
    heart: function (when, strength) {
      var s = strength == null ? 1 : strength;
      tone(64, 0.14, 'sine', 0.24 * s, when || 0, { to: 38, attack: 0.006 });
      tone(58, 0.12, 'sine', 0.18 * s, (when || 0) + 0.145, { to: 36, attack: 0.006 });
    },
    /* 낮은 드론 웅— */
    drone: function (when) {
      tone(56, 0.95, 'triangle', 0.20, when || 0, { attack: 0.08 });
      tone(112, 0.95, 'sawtooth', 0.05, when || 0, { to: 84, attack: 0.1 });
    },
    /* 사이버 일렉 펄스 */
    pulse: function (when, f) {
      tone(f || 880, 0.05, 'square', 0.035, when || 0, { to: (f || 880) * 1.6 });
    },
    /* 상승 라이저 */
    riser: function (dur, when) {
      tone(150, dur || 0.7, 'sawtooth', 0.05, when || 0, { to: 760, attack: 0.05 });
    },
    /* 일반(저배당): 경쾌한 코인/아케이드 딩동팡 */
    winLow: function () {
      var seq = [[1318.5, 0, 0.085], [1568, 0.075, 0.085], [2093, 0.15, 0.10], [2637, 0.26, 0.2]];
      for (var i = 0; i < seq.length; i++) tone(seq[i][0], seq[i][2], i === 3 ? 'triangle' : 'square', 0.07, seq[i][1]);
      noiseHit(0.05, 0.06, 0.26, 'highpass', 5200, 0, 0.8);
      noiseHit(0.04, 0.05, 0.15, 'highpass', 6000, 0, 0.8);
      tone(1568, 0.16, 'triangle', 0.05, 0.16);
    },
    /* 중급: 신나는 축하 화음 */
    winMid: function () {
      var notes = [784, 987.8, 1174.7, 1568, 1975.5];
      for (var i = 0; i < notes.length; i++) {
        tone(notes[i], 0.22, 'triangle', 0.085, i * 0.075);
        tone(notes[i] * 2, 0.12, 'square', 0.028, i * 0.075 + 0.01);
      }
      tone(392, 0.7, 'triangle', 0.07, 0.3);
      tone(587.3, 0.7, 'sine', 0.05, 0.3);
      noiseHit(0.28, 0.06, 0.24, 'highpass', 4500, 8000, 0.8);
    },
    /* 고급: 웅장한 신스 */
    winHigh: function () {
      tone(65.4, 1.15, 'sawtooth', 0.085, 0, { attack: 0.05 });
      tone(130.8, 1.15, 'triangle', 0.11, 0, { attack: 0.04 });
      var arp = [523.3, 784, 1046.5, 1318.5, 1568, 2093];
      for (var i = 0; i < arp.length; i++) {
        tone(arp[i], 0.24, 'sawtooth', 0.05, 0.08 + i * 0.085, { to: arp[i] * 1.001 });
        tone(arp[i], 0.22, 'square', 0.03, 0.08 + i * 0.085);
      }
      tone(1046.5, 1.0, 'sine', 0.06, 0.62, { attack: 0.02 });
      noiseHit(0.5, 0.07, 0.0, 'highpass', 2500, 9000, 0.6);
    },
    /* 잭팟: 풀 팡파레 */
    jackpot: function () {
      sfx.winHigh();
      var fan = [523.3, 659.3, 784, 1046.5, 1318.5, 1568, 2093, 2637];
      for (var i = 0; i < fan.length; i++) {
        tone(fan[i], 0.26, 'square', 0.055, 0.68 + i * 0.095);
        tone(fan[i] / 2, 0.26, 'triangle', 0.075, 0.68 + i * 0.095);
      }
      tone(1046.5, 1.6, 'sawtooth', 0.055, 1.46, { attack: 0.03 });
      tone(1318.5, 1.6, 'triangle', 0.07, 1.46, { attack: 0.03 });
      tone(1568, 1.6, 'triangle', 0.06, 1.46, { attack: 0.03 });
      sfx.heart(1.52, 1.0);
      sfx.heart(1.86, 0.9);
      noiseHit(0.9, 0.07, 1.46, 'highpass', 3500, 9000, 0.6);
    }
  };

  /* --- 말울음(히이잉!) · 경마장 트럼펫 팡파레 샘플 (레드마컵·고스톱 자산 재사용) --- */
  var SAMPLES = { whinny: 'sfx/short-whinny.mp3', neigh: 'sfx/go-neigh.mp3', bugle: 'sfx/entry-bugle.mp3' };
  var playingSamples = [];
  function playSample(key, vol, delay) {
    if (!state.sound) return;
    var src = SAMPLES[key]; if (!src) return;
    var go = function () {
      if (!state.sound) return;
      try {
        var a = new Audio(src);
        a.volume = clamp(vol == null ? 0.85 : vol, 0, 1);
        playingSamples.push(a);
        a.addEventListener('ended', function () { var i = playingSamples.indexOf(a); if (i >= 0) playingSamples.splice(i, 1); });
        var p = a.play(); if (p && p.catch) p.catch(function () {});
      } catch (e) {}
    };
    if (delay) setTimeout(go, delay * 1000); else go();
  }
  function stopSamples() {
    for (var i = 0; i < playingSamples.length; i++) { try { playingSamples[i].pause(); playingSamples[i].currentTime = 0; } catch (e) {} }
    playingSamples.length = 0;
  }


  /* ============================================================
     배경음악(BGM) — 신비로운 몽환 사이버 선율 무한 루프
     · Web Audio 실시간 합성(외부 음원 파일 0) · 75 BPM · 12마디(38.4초) 심리스 루프
     · D 도리안/마이너 진행(Dm9–B♭maj7♯11–Fmaj9–Cadd9 … Asus4→Dm9) 패드 + 크리스탈 벨 아르페지오
     · 리버브(합성 IR) + 점8분 에코 · 마스터 0.20으로 낮게 깔려 효과음이 또렷하게 들림
     · 첫 클릭/터치에 시작 · 소리 OFF 시 완전 정지 · 탭 숨김 시 일시정지/복귀 시 재개
     ============================================================ */
  var Bgm = (function () {
    var VOL = 0.20;
    var BEAT = 0.8;              /* 75 BPM */
    var BAR = BEAT * 4;          /* 3.2초 */
    var S16 = BEAT / 4;          /* 16분음표 0.2초 */
    var SPS = 16;                /* 마디당 16스텝 */
    var CHORDS = [
      { bass: 38, notes: [50, 57, 60, 64, 65] },   /* Dm9        */
      { bass: 34, notes: [46, 53, 57, 60, 64] },   /* B♭maj7(♯11) */
      { bass: 41, notes: [53, 57, 60, 64, 67] },   /* Fmaj9      */
      { bass: 36, notes: [48, 55, 62, 64, 67] },   /* Cadd9      */
      { bass: 38, notes: [50, 57, 60, 64, 69] },   /* Dm9        */
      { bass: 43, notes: [43, 50, 58, 62, 65] },   /* Gm7        */
      { bass: 34, notes: [46, 53, 57, 60, 64] },   /* B♭maj7(♯11) */
      { bass: 36, notes: [48, 55, 57, 62, 64] },   /* C6/9       */
      { bass: 45, notes: [45, 52, 55, 60, 64] },   /* Am7        */
      { bass: 38, notes: [50, 57, 60, 64, 65] },   /* Dm9        */
      { bass: 43, notes: [43, 50, 58, 62, 65] },   /* Gm7        */
      { bass: 33, notes: [45, 52, 57, 62, 64] }    /* Asus4 → Dm9 */
    ];
    function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
    function lcg(seed) {
      var s = ((seed + 1) * 2654435761) >>> 0;
      return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    }

    var nodes = null, timer = null, nextT = 0, n16 = 0, active = false, pausedByHide = false;
    var plans = {};

    /* 신비로운 잔향 — 노이즈 감쇠 임펄스로 만든 3초 리버브 */
    function makeIR(c) {
      var sec = 3.0, len = Math.max(1, Math.floor(c.sampleRate * sec));
      var buf = c.createBuffer(2, len, c.sampleRate);
      for (var ch = 0; ch < 2; ch++) {
        var d = buf.getChannelData(ch), r = lcg(ch + 31);
        for (var i = 0; i < len; i++) {
          var x = i / len;
          d[i] = (r() * 2 - 1) * Math.pow(1 - x, 2.7) * (i < 400 ? i / 400 : 1);
        }
      }
      return buf;
    }

    function build(c) {
      var master = c.createGain(); master.gain.value = 0.0001; master.connect(c.destination);
      var anl = c.createAnalyser(); anl.fftSize = 2048; master.connect(anl);
      var dry = c.createGain(); dry.gain.value = 1; dry.connect(master);
      var conv = c.createConvolver(); conv.buffer = makeIR(c);
      var wetIn = c.createGain(); wetIn.gain.value = 1; wetIn.connect(conv);
      var wet = c.createGain(); wet.gain.value = 0.52; conv.connect(wet); wet.connect(master);
      var bellBus = c.createGain(); bellBus.gain.value = 1;
      bellBus.connect(dry); bellBus.connect(wetIn);
      /* 크리스탈 벨 에코 — 점8분(0.6초) 딜레이 + 피드백 + 저역 컷 */
      var dly = c.createDelay(1.5); dly.delayTime.value = BEAT * 0.75;
      var dlyLp = c.createBiquadFilter(); dlyLp.type = 'lowpass'; dlyLp.frequency.value = 2300;
      var dlyFb = c.createGain(); dlyFb.gain.value = 0.34;
      var dlyOut = c.createGain(); dlyOut.gain.value = 0.30;
      bellBus.connect(dly); dly.connect(dlyLp); dlyLp.connect(dlyFb); dlyFb.connect(dly);
      dlyLp.connect(dlyOut); dlyOut.connect(master); dlyOut.connect(wetIn);
      nodes = { master: master, anl: anl, dry: dry, wetIn: wetIn, bellBus: bellBus };
    }

    /* 한 마디의 벨 아르페지오 — 화음 구성음 풀에서 결정적(매 루프 동일)으로 뽑아 신비로운 흐름 */
    function planFor(bar) {
      if (plans[bar]) return plans[bar];
      var ch = CHORDS[bar], pool = [], i, m;
      for (i = 0; i < ch.notes.length; i++) {
        m = ch.notes[i];
        while (m < 64) m += 12;
        while (m <= 88) { if (pool.indexOf(m) < 0) pool.push(m); m += 12; }
      }
      pool.sort(function (a, b) { return a - b; });
      var rnd = lcg(bar + 7), out = [], idx = Math.floor(rnd() * pool.length);
      for (var s = 0; s < SPS; s++) {
        var p = rnd(), on;
        if (s === 0) on = true;
        else if (s % 4 === 0) on = p < 0.82;
        else if (s % 4 === 2) on = p < 0.46;
        else on = p < 0.075;
        if (!on) continue;
        idx = clamp(idx + (rnd() < 0.5 ? -1 : 1) * (1 + Math.floor(rnd() * 2)), 0, pool.length - 1);
        var acc = (s % 4 === 0) ? 1 : 0.7;
        out.push({ s: s, midi: pool[idx], vel: acc * (0.72 + rnd() * 0.28) });
      }
      plans[bar] = out;
      return out;
    }

    function padChord(c, ch, t) {
      var dur = BAR + 1.7;
      var f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.7;
      f.frequency.setValueAtTime(600, t);
      f.frequency.linearRampToValueAtTime(1550, t + BAR * 0.55);
      f.frequency.linearRampToValueAtTime(720, t + dur);
      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.155, t + 1.25);
      g.gain.setValueAtTime(0.155, t + BAR - 0.35);
      g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
      f.connect(g); g.connect(nodes.dry); g.connect(nodes.wetIn);
      for (var i = 0; i < ch.notes.length; i++) {
        var fr = mtof(ch.notes[i]);
        var o1 = c.createOscillator(); o1.type = 'triangle'; o1.frequency.value = fr; o1.detune.value = -6 - i * 1.3;
        var o2 = c.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = fr; o2.detune.value = 5 + i * 1.1;
        var g1 = c.createGain(); g1.gain.value = 0.32;
        var g2 = c.createGain(); g2.gain.value = 0.11;
        o1.connect(g1); g1.connect(f); o2.connect(g2); g2.connect(f);
        o1.start(t); o2.start(t); o1.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
      }
      /* 낮은 베이스 — 둥근 사인 + 옅은 트라이앵글 */
      var bf = mtof(ch.bass);
      var bg = c.createGain();
      bg.gain.setValueAtTime(0.0001, t);
      bg.gain.linearRampToValueAtTime(0.26, t + 0.5);
      bg.gain.setValueAtTime(0.26, t + BAR - 0.25);
      bg.gain.exponentialRampToValueAtTime(0.0005, t + BAR + 0.9);
      bg.connect(nodes.dry); bg.connect(nodes.wetIn);
      var b1 = c.createOscillator(); b1.type = 'sine'; b1.frequency.value = bf;
      var b2 = c.createOscillator(); b2.type = 'triangle'; b2.frequency.value = bf * 2;
      var b2g = c.createGain(); b2g.gain.value = 0.18;
      b1.connect(bg); b2.connect(b2g); b2g.connect(bg);
      b1.start(t); b2.start(t); b1.stop(t + BAR + 0.95); b2.stop(t + BAR + 0.95);
    }

    function bell(c, midi, t, vel) {
      var fr = mtof(midi), v = 0.21 * vel;
      var o1 = c.createOscillator(); o1.type = 'sine'; o1.frequency.value = fr;
      var o2 = c.createOscillator(); o2.type = 'sine'; o2.frequency.value = fr * 2.01;
      var o3 = c.createOscillator(); o3.type = 'triangle'; o3.frequency.value = fr * 3.0;
      var g1 = c.createGain(); g1.gain.setValueAtTime(0.0001, t);
      g1.gain.exponentialRampToValueAtTime(v, t + 0.012);
      g1.gain.exponentialRampToValueAtTime(0.0003, t + 2.0);
      var g2 = c.createGain(); g2.gain.setValueAtTime(0.0001, t);
      g2.gain.exponentialRampToValueAtTime(v * 0.30, t + 0.01);
      g2.gain.exponentialRampToValueAtTime(0.0003, t + 0.85);
      var g3 = c.createGain(); g3.gain.setValueAtTime(0.0001, t);
      g3.gain.exponentialRampToValueAtTime(v * 0.11, t + 0.008);
      g3.gain.exponentialRampToValueAtTime(0.0003, t + 0.38);
      o1.connect(g1); o2.connect(g2); o3.connect(g3);
      g1.connect(nodes.bellBus); g2.connect(nodes.bellBus); g3.connect(nodes.bellBus);
      o1.start(t); o2.start(t); o3.start(t);
      o1.stop(t + 2.05); o2.stop(t + 0.9); o3.stop(t + 0.42);
    }

    function schedule() {
      var c = ac(); if (!c || !nodes) return;
      var now = c.currentTime;
      if (nextT < now - 0.08) nextT = now + 0.06;
      while (nextT < now + 0.32) {
        var bar = Math.floor(n16 / SPS) % CHORDS.length, s16 = n16 % SPS;
        if (s16 === 0) padChord(c, CHORDS[bar], nextT);
        var plan = planFor(bar);
        for (var i = 0; i < plan.length; i++) if (plan[i].s === s16) bell(c, plan[i].midi, nextT, plan[i].vel);
        n16++; nextT += S16;
      }
    }

    function fade(g, c, to, sec) {
      try {
        g.cancelScheduledValues(c.currentTime);
        g.setValueAtTime(Math.max(0.0001, g.value), c.currentTime);
        g.linearRampToValueAtTime(Math.max(0.0001, to), c.currentTime + sec);
      } catch (e) {}
    }

    /* 첫 클릭/터치 · 소리 ON → 시작(또는 재개) */
    function start() {
      if (!state.sound) return;
      var c = ac(); if (!c) return;
      if (!nodes) build(c);
      if (active) { fade(nodes.master.gain, c, VOL, 0.4); return; }
      active = true;
      nodes.master.gain.cancelScheduledValues(c.currentTime);
      nodes.master.gain.setValueAtTime(0.0001, c.currentTime);
      nodes.master.gain.linearRampToValueAtTime(VOL, c.currentTime + 1.3);
      nextT = c.currentTime + 0.12;
      if (timer) clearInterval(timer);
      timer = setInterval(schedule, 60);
      schedule();
    }
    /* 탭 숨김 — 잠시 페이드 후 스케줄 중지 */
    function pause() {
      if (!active) return;
      active = false;
      if (timer) { clearInterval(timer); timer = null; }
      var c = AC; if (!c || !nodes) return;
      fade(nodes.master.gain, c, 0.0001, 0.18);
    }
    /* 소리 OFF — 완전 정지 */
    function stop() {
      active = false; pausedByHide = false;
      if (timer) { clearInterval(timer); timer = null; }
      n16 = 0;
      var c = AC; if (!c || !nodes) return;
      fade(nodes.master.gain, c, 0.0001, 0.1);
    }
    function onHide() {
      if (document.hidden) { if (active) { pausedByHide = true; pause(); } }
      else if (pausedByHide) { pausedByHide = false; if (state.sound && !document.hidden) start(); }
    }
    document.addEventListener('visibilitychange', onHide);

    function status() {
      var rms = 0, peak = 0;
      if (nodes && nodes.anl) {
        var arr = new Float32Array(nodes.anl.fftSize);
        nodes.anl.getFloatTimeDomainData(arr);
        var s = 0;
        for (var i = 0; i < arr.length; i++) { var x = arr[i]; s += x * x; if (Math.abs(x) > peak) peak = Math.abs(x); }
        rms = Math.sqrt(s / arr.length);
      }
      return { active: active, vol: VOL, master: nodes ? nodes.master.gain.value : 0, rms: rms, peak: peak, n16: n16, hidden: document.hidden };
    }

    return { start: start, pause: pause, stop: stop, status: status };
  })();

  /* --- SPIN 회전음 루프: 평소 말발굽 우다다다 · 3단계 이상은 빨라지며 사이버 펄스 + 심장 박동 --- */
  var hoof = { on: false, timer: null, period: 320, stage: 0 };
  function hoofTick() {
    if (!hoof.on) return;
    var c = ac();
    if (c) {
      var st = hoof.stage;
      var speed = st >= 4 ? 2.05 : (st === 3 ? 1.72 : (st === 2 ? 1.3 : 1));
      var per = hoof.period / speed;
      sfx.gallop(325, 1, 0);
      if (st >= 3) {
        sfx.heart(0.0, 0.95);
        sfx.pulse(per * 0.28, 880);
        sfx.pulse(per * 0.52, 1109);
        sfx.pulse(per * 0.78, 1319);
      } else if (st === 2) {
        sfx.heart(0.0, 0.7);
      }
      hoof.timer = setTimeout(hoofTick, per * 1000 * 0.985);
    } else {
      hoof.timer = setTimeout(hoofTick, 320);
    }
  }
  function startHoof() {
    if (hoof.on) return;
    hoof.on = true; hoof.stage = 0;
    hoofTick();
  }
  function setHoofStage(n) { hoof.stage = n; }
  function stopHoof() {
    hoof.on = false;
    if (hoof.timer) { clearTimeout(hoof.timer); hoof.timer = null; }
  }

  /* ============================================================
     FX 캔버스 — 사이버 폭죽 · 스파크 · 골드 샤워 · 레이저 빔
     ============================================================ */
  var FX = (function () {
    var cv = $('fxCanvas'), ctx = cv.getContext('2d');
    var W = 0, H = 0, dpr = 1;
    var parts = [], beams = [], emitters = [];
    var running = false, rafId = 0, last = 0;
    var sprites = {};
    var COLORS = { cyan: '#22D3EE', gold: '#FBBF24', magenta: '#F472B6', ice: '#93C5FD', white: '#FFFFFF', lime: '#A3E635', red: '#FB7185', violet: '#A78BFA', orange: '#FB923C', amber: '#FDE68A' };

    function resize() {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = window.innerWidth; H = window.innerHeight;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    }
    window.addEventListener('resize', resize);
    resize();

    function hexRgb(hex) {
      if (hex.charAt(0) !== '#') return [255, 255, 255];
      return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
    }
    function sprite(name) {
      if (sprites[name]) return sprites[name];
      var c = document.createElement('canvas'); c.width = c.height = 48;
      var g = c.getContext('2d');
      var rgb = hexRgb(COLORS[name] || name);
      var gr = g.createRadialGradient(24, 24, 0, 24, 24, 24);
      gr.addColorStop(0, 'rgba(255,255,255,0.95)');
      gr.addColorStop(0.28, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0.85)');
      gr.addColorStop(1, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0)');
      g.fillStyle = gr; g.fillRect(0, 0, 48, 48);
      sprites[name] = c; return c;
    }

    function ensureLoop() {
      if (running) return;
      running = true; last = 0;
      rafId = requestAnimationFrame(tick);
    }
    function burst(x, y, opt) {
      opt = opt || {};
      var n = opt.n || 30;
      var cols = opt.colors || ['cyan', 'gold', 'magenta'];
      var spd = opt.speed || 5.2;
      var born = performance.now() + (opt.delay || 0);
      for (var i = 0; i < n; i++) {
        var ang = Math.random() * Math.PI * 2;
        var v = spd * (0.35 + Math.random() * 0.75);
        parts.push({
          kind: 'spark', x: x, y: y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v,
          g: 0.045, drag: 0.975, size: 10 + Math.random() * 20, color: cols[(Math.random() * cols.length) | 0],
          life: 0.85 + Math.random() * 0.9, age: 0, born: born
        });
      }
      /* 중심 플래시 */
      parts.push({ kind: 'flash', x: x, y: y, vx: 0, vy: 0, g: 0, drag: 1, size: 110 + Math.random() * 40, color: 'white', life: 0.28, age: 0, born: born });
      ensureLoop();
    }
    function screenRect() { return monitorEl.getBoundingClientRect(); }
    function fireworks(count) {
      var r = screenRect();
      var colsPool = [['cyan', 'gold', 'magenta'], ['cyan', 'ice', 'magenta'], ['gold', 'amber', 'magenta'], ['cyan', 'lime', 'gold']];
      for (var i = 0; i < count; i++) {
        var x = r.left + r.width * (0.16 + Math.random() * 0.68);
        var y = r.top + r.height * (0.14 + Math.random() * 0.6);
        burst(x, y, { n: 26 + ((Math.random() * 14) | 0), colors: colsPool[(Math.random() * colsPool.length) | 0], speed: 4.6 + Math.random() * 2.2, delay: i * 110 });
      }
    }
    function sparks(x, y, n, color) {
      for (var i = 0; i < n; i++) {
        var ang = Math.random() * Math.PI * 2, v = 1.5 + Math.random() * 3.6;
        parts.push({ kind: 'spark', x: x, y: y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v - 0.4, g: 0.05, drag: 0.97, size: 7 + Math.random() * 12, color: color || 'gold', life: 0.55 + Math.random() * 0.5, age: 0, born: performance.now() });
      }
      ensureLoop();
    }
    function laser(points, color, delay) {
      /* points: [[x,y], ...] (viewport px) — 점 사이를 잇는 광선 빔 */
      var now = performance.now() + (delay || 0);
      for (var i = 0; i < points.length - 1; i++) {
        beams.push({ x1: points[i][0], y1: points[i][1], x2: points[i + 1][0], y2: points[i + 1][1], t0: now + i * 90, dur: 380, hold: 620, color: color || 'ice', w: 7 });
      }
      ensureLoop();
    }
    function goldShower(durMs) {
      emitters.push({ kind: 'gold', until: performance.now() + (durMs || 2600), next: 0, every: 34 });
      ensureLoop();
    }
    function confettiBurst(x, y, n, cols) {
      for (var i = 0; i < n; i++) {
        var ang = -Math.PI / 2 + (Math.random() - 0.5) * 2.2, v = 5 + Math.random() * 7;
        parts.push({
          kind: 'conf', x: x, y: y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, g: 0.16, drag: 0.985,
          size: 5 + Math.random() * 5, color: cols[(Math.random() * cols.length) | 0], rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.5,
          life: 1.5 + Math.random() * 1.2, age: 0, born: performance.now()
        });
      }
      ensureLoop();
    }

    function tick(now) {
      rafId = 0;
      var dt = last ? Math.min(50, now - last) : 16; last = now;
      var f = dt / 16.667;
      /* emitters */
      for (var e = emitters.length - 1; e >= 0; e--) {
        var em = emitters[e];
        if (now > em.until) { emitters.splice(e, 1); continue; }
        if (now >= em.next) {
          em.next = now + em.every;
          if (em.kind === 'gold') {
            var cols = ['gold', 'amber', 'yellow'];
            parts.push({
              kind: 'conf', x: Math.random() * W, y: -14, vx: (Math.random() - 0.5) * 1.4, vy: 2.2 + Math.random() * 2.4, g: 0.045, drag: 0.995,
              size: 5 + Math.random() * 6, color: cols[(Math.random() * cols.length) | 0], rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.34,
              life: 2.6 + Math.random() * 1.6, age: 0, born: now, gold: true
            });
          }
        }
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      /* beams */
      for (var b = beams.length - 1; b >= 0; b--) {
        var bm = beams[b];
        var age = now - bm.t0;
        if (age < 0) continue;
        var p = clamp(age / bm.dur, 0, 1);
        var fadeP = age > bm.dur ? clamp(1 - (age - bm.dur) / bm.hold, 0, 1) : 1;
        if (fadeP <= 0) { beams.splice(b, 1); continue; }
        var ex = bm.x1 + (bm.x2 - bm.x1) * p, ey = bm.y1 + (bm.y2 - bm.y1) * p;
        var rgb = hexRgb(COLORS[bm.color] || bm.color);
        ctx.lineCap = 'round';
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + (0.16 * fadeP) + ')';
        ctx.lineWidth = bm.w * 5.2; ctx.beginPath(); ctx.moveTo(bm.x1, bm.y1); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.strokeStyle = 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + (0.38 * fadeP) + ')';
        ctx.lineWidth = bm.w * 2.1; ctx.beginPath(); ctx.moveTo(bm.x1, bm.y1); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.95 * fadeP) + ')';
        ctx.lineWidth = bm.w * 0.56; ctx.beginPath(); ctx.moveTo(bm.x1, bm.y1); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.globalCompositeOperation = 'source-over';
        /* 빔 끝 스파크 */
        if (p < 1 && Math.random() < 0.5) sparks(ex, ey, 1, bm.color);
        if (p >= 1 && age - bm.dur < 30) sparks(bm.x2, bm.y2, 10, bm.color);
      }

      /* particles */
      for (var i = parts.length - 1; i >= 0; i--) {
        var pt = parts[i];
        if (now < pt.born) continue;
        pt.age += dt / 1000;
        if (pt.age >= pt.life) { parts.splice(i, 1); continue; }
        pt.x += pt.vx * f; pt.y += pt.vy * f;
        pt.vy += pt.g * f; pt.vx *= Math.pow(pt.drag, f); pt.vy *= Math.pow(pt.drag, f);
        var lt = 1 - pt.age / pt.life;
        if (pt.kind === 'spark' || pt.kind === 'flash') {
          var sz = pt.size * (pt.kind === 'flash' ? (0.5 + pt.age / pt.life * 1.1) : (0.5 + lt * 0.8));
          ctx.globalAlpha = pt.kind === 'flash' ? Math.pow(lt, 1.5) : Math.min(1, lt * 1.25);
          ctx.globalCompositeOperation = 'lighter';
          ctx.drawImage(sprite(pt.color), pt.x - sz / 2, pt.y - sz / 2, sz, sz);
          ctx.globalCompositeOperation = 'source-over';
        } else if (pt.kind === 'conf') {
          pt.rot += pt.vr * f;
          ctx.globalAlpha = Math.min(1, lt * 2.4);
          ctx.save(); ctx.translate(pt.x, pt.y); ctx.rotate(pt.rot);
          var rgb2 = hexRgb(COLORS[pt.color] || pt.color);
          ctx.fillStyle = 'rgb(' + rgb2[0] + ',' + rgb2[1] + ',' + rgb2[2] + ')';
          if (pt.gold) { ctx.shadowColor = 'rgba(251,191,36,.8)'; ctx.shadowBlur = 8; }
          ctx.fillRect(-pt.size / 2, -pt.size * 0.32, pt.size, pt.size * 0.64);
          ctx.restore();
        }
      }
      ctx.globalAlpha = 1;
      if (parts.length || beams.length || emitters.length) rafId = requestAnimationFrame(tick);
      else { running = false; ctx.clearRect(0, 0, W, H); }
    }

    function clear() {
      parts.length = 0; beams.length = 0; emitters.length = 0;
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      running = false;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
    }
    return { burst: burst, fireworks: fireworks, sparks: sparks, laser: laser, goldShower: goldShower, confettiBurst: confettiBurst, clear: clear };
  })();

  /* ============================================================
     릴 구성 · 레이아웃
     ============================================================ */
  var INIT_GRID = [
    [6, 3, 2, 1],
    [4, 0, 7, 3],
    [2, 5, 0, 6],
    [1, 7, 4, 5]
  ];
  function cellHTML(sym) {
    var name = SYMS[sym];
    return '<div class="cell" data-sym="' + name + '"><img src="icons/' + name + '.webp" alt="" draggable="false"></div>';
  }
  (function initReels() {
    for (var c = 0; c < 4; c++) {
      var reel = document.createElement('div');
      reel.className = 'reel'; reel.setAttribute('data-col', String(c));
      var strip = document.createElement('div');
      strip.className = 'reel-strip';
      var html = '';
      for (var r = 0; r < 4; r++) html += cellHTML(INIT_GRID[r][c]);
      strip.innerHTML = html;
      reel.appendChild(strip);
      reelsEl.appendChild(reel);
      reelEls.push(reel); stripEls.push(strip);
    }
    layout();
  })();

  function layout() {
    if (!reelEls.length) return;
    var gap = parseFloat(getComputedStyle(reelsEl).columnGap) || 6;
    var w = reelEls[0].clientWidth || 0;
    var firstCell = stripEls[0].firstElementChild;
    var cellH = firstCell ? firstCell.offsetHeight : w;
    pitch = cellH + gap;
    reelsEl.style.setProperty('--pitch', pitch + 'px');
    if (lastResult && lastResult.lines && lastResult.lines.length && linesSvg.childNodes.length) drawWinLines(lastResult);
  }
  window.addEventListener('resize', function () { layout(); });
  if (window.ResizeObserver) { try { new ResizeObserver(function () { layout(); }).observe(reelsEl); } catch (e) {} }

  function cellAt(r, c) { var s = stripEls[c]; return s ? s.children[r] : null; }
  function cellCenter(idx) {
    var r = idx >> 2, c = idx & 3;
    var el = cellAt(r, c);
    var rr = reelsEl.getBoundingClientRect();
    if (!el) return [0, 0];
    var cr = el.getBoundingClientRect();
    return [cr.left + cr.width / 2 - rr.left, cr.top + cr.height / 2 - rr.top];
  }
  function cellCenterViewport(idx) {
    var r = idx >> 2, c = idx & 3;
    var el = cellAt(r, c);
    if (!el) return { x: 0, y: 0 };
    var cr = el.getBoundingClientRect();
    return { x: cr.left + cr.width / 2, y: cr.top + cr.height / 2 };
  }

  /* ---------- 무대 단계 ---------- */
  var STAGE_NAMES = ['', '출발 신호', '게이트 오픈', '코너 추격', '직선 스퍼트', 'JACKPOT!'];
  function enterStage(n) {
    if (n < 1 || n > 5) return;
    app.setAttribute('data-stage', String(n));
    stageChip.hidden = false;
    stageStep.textContent = n + '단계';
    stageName.textContent = STAGE_NAMES[n];
    stageChip.classList.remove('pop'); void stageChip.offsetWidth; stageChip.classList.add('pop');
    if (n === 4) finalBadge.hidden = false;
    else if (n === 5) finalBadge.hidden = true;
    setHoofStage(n);
    stageSfx(n);
  }
  var stageLoop = null;
  function stopStageSfx() { if (stageLoop) { clearInterval(stageLoop); stageLoop = null; } }
  function stageSfx(n) {
    stopStageSfx();
    if (!state.sound) return;
    if (n === 1) { sfx.heart(0, 1.0); }
    else if (n === 2) { sfx.drone(0); sfx.heart(0, 1.05); sfx.heart(0.42, 0.95); }
    else if (n === 3) { sfx.heart(0, 0.9); playSample('whinny', 0.82); }
    else if (n === 4) {
      sfx.riser(0.9, 0);
      playSample('neigh', 0.80);
      stageLoop = setInterval(function () {
        if (!state.sound) return;
        sfx.heart(0, 1.0); sfx.heart(0.14, 0.9);
        sfx.pulse(0.2, 1046); sfx.pulse(0.3, 1319); sfx.pulse(0.4, 1568);
        sfx.riser(0.5, 0.1);
      }, 480);
    }
  }
  function resetStage() {
    app.removeAttribute('data-stage');
    stageChip.hidden = true; finalBadge.hidden = true;
    stopStageSfx();
    setHoofStage(0);
    for (var c = 0; c < 4; c++) reelEls[c].classList.remove('spot');
  }
  function spotlightExpect(colFinals) {
    /* 3단계: 아직 돌고 있는 3·4열 중 백마(챔피언)·WILD가 기대되는 열 강조 */
    var spots = [];
    for (var c = 2; c < 4; c++) {
      var col = colFinals[c];
      for (var r = 0; r < 4; r++) { if (col[r] === 6 || col[r] === 7) { spots.push(c); break; } }
    }
    if (!spots.length) spots.push(3);
    for (var i = 0; i < spots.length; i++) reelEls[spots[i]].classList.add('spot');
  }

  /* ============================================================
     릴 회전 · 열별 순차 착지
     ============================================================ */
  function startReelSpin() {
    for (var c = 0; c < 4; c++) {
      var reel = reelEls[c], strip = stripEls[c];
      reel.classList.remove('landed', 'landing', 'tremor', 'spot', 'spinning');
      void reel.offsetWidth;
      var html = '';
      for (var i = 0; i < 8; i++) html += cellHTML((Math.random() * 8) | 0);
      strip.style.animation = '';
      strip.style.transition = 'none';
      strip.style.transform = '';
      strip.innerHTML = html;
      reel.classList.add('spinning');
      void strip.offsetWidth;
    }
  }

  function landColumn(c, finals, opt) {
    opt = opt || {};
    var m = opt.m || 3, dur = opt.dur || 300, mode = opt.mode || 'normal';
    return new Promise(function (resolve) {
      var reel = reelEls[c], strip = stripEls[c];
      reel.classList.remove('spinning', 'landed');
      reel.classList.add('landing');
      var html = '';
      for (var r = 0; r < 4; r++) html += cellHTML(finals[r]);
      for (var i = 0; i < m; i++) html += cellHTML((Math.random() * 8) | 0);
      strip.style.animation = 'none';
      strip.innerHTML = html;
      var p = pitch || 60;
      strip.style.transition = 'none';
      strip.style.transform = 'translate3d(0,' + (-m * p) + 'px,0)';
      void strip.offsetWidth;
      var frames, timing;
      if (mode === 'superslow') {
        frames = [
          { transform: 'translate3d(0,' + (-m * p) + 'px,0)', offset: 0, easing: 'cubic-bezier(.16,.72,.28,1)' },
          { transform: 'translate3d(0,' + (-4 * p) + 'px,0)', offset: 0.46, easing: 'linear' },
          { transform: 'translate3d(0,' + (-4 * p) + 'px,0)', offset: 0.70, easing: 'cubic-bezier(.22,.64,.3,1)' },
          { transform: 'translate3d(0,0,0)', offset: 1 }
        ];
        timing = { duration: dur, fill: 'forwards' };
      } else {
        frames = [{ transform: 'translate3d(0,' + (-m * p) + 'px,0)' }, { transform: 'translate3d(0,0,0)' }];
        timing = { duration: dur, easing: (mode === 'slow' ? 'cubic-bezier(.13,.64,.24,1)' : 'cubic-bezier(.18,.86,.32,1)'), fill: 'forwards' };
      }
      var done = false, anim = null, tremorTimer = null;
      if (strip.animate) { try { anim = strip.animate(frames, timing); } catch (e) { anim = null; } }
      if (!anim) { strip.style.transition = 'transform ' + dur + 'ms ease-out'; strip.style.transform = 'translate3d(0,0,0)'; }
      function finish() {
        if (done) return; done = true;
        if (tremorTimer) clearTimeout(tremorTimer);
        try { if (anim) anim.cancel(); } catch (e) {}
        strip.style.transition = 'none';
        strip.style.transform = '';
        strip.innerHTML = '';
        var frag = '';
        for (var r2 = 0; r2 < 4; r2++) frag += cellHTML(finals[r2]);
        strip.innerHTML = frag;
        reel.classList.remove('landing', 'tremor');
        reel.classList.add('landed');
        setTimeout(function () { reel.classList.remove('landed'); }, 440);
        if (mode === 'superslow') { reel.classList.remove('spot'); }
        sfx.stop(c, mode === 'superslow' ? 1.25 : (mode === 'slow' ? 1.0 : 0.9));
        resolve();
      }
      if (anim) anim.onfinish = finish;
      setTimeout(finish, dur + 140);
      if (mode === 'superslow') {
        tremorTimer = setTimeout(function () { reel.classList.add('tremor'); }, dur * 0.44);
      }
      if (c === 3) { /* 마지막 열 착지 시작 → 말발굽 비트 종료는 finish 뒤 아님, 여기서는 유지 */ }
    });
  }

  /* ============================================================
     당첨 표시 (라인 오버레이 · 카운트업 · 이펙트)
     ============================================================ */
  var LINE_COLORS = ['#FBBF24', '#22D3EE', '#F472B6', '#A78BFA', '#A3E635', '#FB923C', '#FFFFFF', '#38BDF8', '#FDE68A', '#F87171'];

  function clearWinVisuals() {
    linesSvg.innerHTML = '';
    reelsEl.classList.remove('has-win');
    var cells = reelsEl.querySelectorAll('.cell.win');
    for (var i = 0; i < cells.length; i++) cells[i].classList.remove('win');
    for (var c = 0; c < 4; c++) reelEls[c].classList.remove('spot');
    hideCelebrate();
  }

  function drawWinLines(res) {
    var W = reelsEl.clientWidth, H = reelsEl.clientHeight;
    linesSvg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    var svgNS = 'http://www.w3.org/2000/svg';
    linesSvg.innerHTML = '';
    for (var i = 0; i < res.lines.length; i++) {
      var l = res.lines[i];
      var col = LINE_COLORS[i % LINE_COLORS.length];
      var pl = document.createElementNS(svgNS, 'polyline');
      var pts = [];
      for (var k = 0; k < l.cells.length; k++) {
        var pt = cellCenter(l.cells[k]);
        pts.push(pt[0].toFixed(1) + ',' + pt[1].toFixed(1));
      }
      pl.setAttribute('points', pts.join(' '));
      pl.setAttribute('pathLength', '1');
      pl.setAttribute('class', 'win-line draw ' + (l.kind === '4' ? 'is-four' : 'is-three'));
      pl.style.stroke = col;
      pl.style.strokeDasharray = '1';
      pl.style.setProperty('--lc', col);
      pl.style.animationDelay = (i * 0.07) + 's, ' + (0.42 + i * 0.07) + 's';
      linesSvg.appendChild(pl);
      /* 끝점 도트 */
      var last = l.cells[l.cells.length - 1];
      var end = cellCenter(last);
      var dot = document.createElementNS(svgNS, 'circle');
      dot.setAttribute('cx', end[0].toFixed(1)); dot.setAttribute('cy', end[1].toFixed(1)); dot.setAttribute('r', '3.6');
      dot.style.setProperty('--lc', col);
      linesSvg.appendChild(dot);
    }
  }

  function showWins(res) {
    clearWinVisuals();
    if (!res.lines.length) return;
    var seen = {};
    for (var i = 0; i < res.lines.length; i++) {
      var l = res.lines[i];
      for (var k = 0; k < l.cells.length; k++) {
        var idx = l.cells[k];
        if (seen[idx]) continue; seen[idx] = 1;
        var cell = cellAt(idx >> 2, idx & 3);
        if (cell) cell.classList.add('win');
      }
    }
    drawWinLines(res);
    reelsEl.classList.add('has-win');
  }

  function winTier(res) {
    var tier = 0;
    for (var i = 0; i < res.lines.length; i++) {
      var l = res.lines[i], t;
      if (l.sym === 7) t = l.kind === '4' ? 4 : 3;
      else if (l.sym === 6) t = 3;
      else if (l.sym === 4 || l.sym === 5) t = 2;
      else t = 1;
      if (t > tier) tier = t;
    }
    return tier;
  }
  /* 단계 ↔ 보상 매칭 (헛티저 0%): 추첨 결과 등급이 그대로 예고 단계 */
  function planTeaser(res) {
    if (res.hasJackpot) return 5;
    if (res.total >= 90000) return 4;
    if (res.total >= 9000) return 3;
    if (res.total >= 3500) return 2;
    if (res.total > 0) return 1;
    return 0;
  }

  function winSummary(res) {
    var top = res.lines.slice().sort(function (a, b) { return b.amount - a.amount; })[0];
    var kindTxt;
    if (top.kind === '4') kindTxt = (top.sym === 7 ? '레드마 WILD ×4 잭팟' : top.name + ' 4매치');
    else kindTxt = top.name + ' 3매치';
    var extra = res.lines.length > 1 ? ' · ' + res.lines.length + '라인' : '';
    return kindTxt + extra;
  }

  function showCelebrate(kicker, title, tier) {
    cbKicker.textContent = kicker;
    cbTitle.textContent = title;
    cbAmount.textContent = '+0';
    celebrateEl.hidden = false;
    celebrateEl.setAttribute('data-cb-tier', String(tier));
    celebrateEl.style.animation = 'none'; void celebrateEl.offsetWidth; celebrateEl.style.animation = '';
  }
  function hideCelebrate() {
    celebrateEl.hidden = true;
    if (celebrateTimer) { clearTimeout(celebrateTimer); celebrateTimer = null; }
  }

  function setWinbar(cls, ico, main, sub) {
    winbarEl.className = 'winbar' + (cls ? ' ' + cls : '');
    wbIco.textContent = ico || '🎰';
    wbMain.textContent = main || '';
    wbMain.style.color = ''; /* tier color via class */
    wbSub.textContent = sub || '';
  }

  function flash() {
    flashEl.classList.remove('go'); void flashEl.offsetWidth; flashEl.classList.add('go');
  }
  function bigShake() {
    app.classList.remove('shake-big'); void app.offsetWidth; app.classList.add('shake-big');
    setTimeout(function () { app.classList.remove('shake-big'); }, 560);
  }

  function countUp(total, dur, withCelebrate) {
    return new Promise(function (resolve) {
      var from = state.balance - total;
      var t0 = performance.now();
      function step(now) {
        var p = Math.min(1, (now - t0) / dur);
        var e = 1 - Math.pow(1 - p, 2.4);
        var v = Math.round(total * e);
        balanceEl.textContent = fmt(from + v);
        wbMain.textContent = '당첨 +' + fmt(v);
        if (withCelebrate) cbAmount.textContent = '+' + fmt(v) + ' 레드';
        if (p < 1) requestAnimationFrame(step);
        else {
          balanceEl.textContent = fmt(state.balance);
          wbMain.textContent = '당첨 +' + fmt(total);
          if (withCelebrate) cbAmount.textContent = '+' + fmt(total) + ' 레드';
          resolve();
        }
      }
      requestAnimationFrame(step);
    });
  }

  /* ============================================================
     SPIN 실행
     ============================================================ */
  function winLinesViewport(res) {
    var out = [];
    for (var i = 0; i < res.lines.length; i++) {
      var pts = [];
      for (var k = 0; k < res.lines[i].cells.length; k++) {
        var c = cellCenterViewport(res.lines[i].cells[k]);
        pts.push([c.x, c.y]);
      }
      out.push(pts);
    }
    return out;
  }

  function fireWinFx(res, tier) {
    if (tier === 1) {
      sfx.winLow();
      var c0 = cellCenterViewport(res.lines[0].cells[res.lines[0].cells.length - 1]);
      FX.sparks(c0.x, c0.y, 12, 'gold');
    } else if (tier === 2) {
      sfx.winMid();
      FX.fireworks(3);
      var c2 = cellCenterViewport(res.lines[0].cells[res.lines[0].cells.length - 1]);
      FX.sparks(c2.x, c2.y, 16, 'cyan');
    } else if (tier === 3) {
      sfx.winHigh();
      var lv = winLinesViewport(res);
      for (var i = 0; i < lv.length; i++) FX.laser(lv[i], 'ice', i * 140);
      FX.fireworks(2);
      bigShake();
    } else if (tier === 4) {
      sfx.jackpot();
      playSample('neigh', 0.95);
      playSample('bugle', 0.85, 0.05);
      var lv4 = winLinesViewport(res);
      for (var j = 0; j < lv4.length; j++) FX.laser(lv4[j], 'gold', j * 150);
      FX.fireworks(5);
      FX.goldShower(3200);
      flash();
      bigShake();
      setTimeout(function () { FX.confettiBurst(window.innerWidth * 0.22, window.innerHeight * 0.42, 26, ['gold', 'amber', 'magenta']); FX.confettiBurst(window.innerWidth * 0.78, window.innerHeight * 0.42, 26, ['gold', 'cyan', 'amber']); }, 260);
    }
  }

  async function runSpin() {
    if (state.busy) { return; }
    if (state.balance < BET) {
      toast('보유 레드가 부족합니다 · 무료 충전을 눌러 주세요');
      pulseRecharge();
      stopAuto();
      return;
    }
    state.busy = true; state.spinning = true;
    if (state.autoTotal > 0) state.auto = Math.max(0, state.auto - 1);
    clearWinVisuals();
    FX.clear();
    setWinbar('', '🎰', '릴이 돌아갑니다…', '');
    state.balance -= BET; persistBalance();
    balanceEl.textContent = fmt(state.balance);
    updateActions();

    await wait(40);
    var res;
    if (forcedGrid) {
      var g = forcedGrid; forcedGrid = null;
      res = Engine.evaluate(g); res.grid = g;
    } else {
      res = Engine.spin(rng);
    }
    lastResult = res;
    var plan = planTeaser(res);
    var colFinals = [];
    for (var c = 0; c < 4; c++) colFinals.push([res.grid[c], res.grid[4 + c], res.grid[8 + c], res.grid[12 + c]]);

    startReelSpin();
    startHoof();
    var t0 = performance.now();
    var waitTo = function (ms) { var d = ms - (performance.now() - t0); return d > 0 ? wait(d) : Promise.resolve(); };
    var jobs = [];
    var land = function (c, opt) { jobs.push(landColumn(c, colFinals[c], opt)); };

    if (plan === 0) {
      await waitTo(460); land(0, { m: 3, dur: 280 });
      await waitTo(620); land(1, { m: 3, dur: 280 });
      await waitTo(780); land(2, { m: 3, dur: 280 });
      await waitTo(940); land(3, { m: 3, dur: 280 });
    } else if (plan === 1) {
      await waitTo(340); enterStage(1);
      await waitTo(720); land(0, { m: 3, dur: 300 });
      await waitTo(880); land(1, { m: 3, dur: 300 });
      await waitTo(1040); land(2, { m: 3, dur: 300 });
      await waitTo(1200); land(3, { m: 3, dur: 300 });
    } else if (plan === 2) {
      await waitTo(340); enterStage(1);
      await waitTo(720); land(0, { m: 3, dur: 300 });
      await waitTo(860); enterStage(2);
      await waitTo(1020); land(1, { m: 3, dur: 320 });
      await waitTo(1480); land(2, { m: 6, dur: 640, mode: 'slow' });
      await waitTo(2040); land(3, { m: 6, dur: 640, mode: 'slow' });
    } else if (plan === 3) {
      await waitTo(340); enterStage(1);
      await waitTo(720); land(0, { m: 3, dur: 300 });
      await waitTo(860); enterStage(2);
      await waitTo(1020); land(1, { m: 3, dur: 320 });
      await waitTo(1240); enterStage(3); spotlightExpect(colFinals);
      await waitTo(1840); land(2, { m: 7, dur: 700, mode: 'slow' });
      await waitTo(2420); land(3, { m: 7, dur: 700, mode: 'slow' });
    } else { /* plan 4 · 5 */
      await waitTo(340); enterStage(1);
      await waitTo(720); land(0, { m: 3, dur: 300 });
      await waitTo(860); enterStage(2);
      await waitTo(1020); land(1, { m: 3, dur: 320 });
      await waitTo(1240); enterStage(3); spotlightExpect(colFinals);
      await waitTo(1840); land(2, { m: 7, dur: 700, mode: 'slow' });
      await waitTo(1960); enterStage(4);
      await waitTo(2180); land(3, { m: 10, dur: 1720, mode: 'superslow' });
    }
    await Promise.all(jobs);
    stopHoof();
    stopStageSfx();
    await wait(70);

    /* ---------- 결과 공개 ---------- */
    var tier = winTier(res);
    if (res.lines.length > 0) {
      showWins(res);
      var tierCls = tier === 4 ? 'jackpot' : (tier === 3 ? 'high' : (tier === 2 ? 'mid' : ''));
      var dur = tier === 4 ? 2200 : (tier === 3 ? 1400 : (tier === 2 ? 1150 : 780));
      setWinbar('win ' + tierCls, tier === 4 ? '👑' : (tier >= 2 ? '🏆' : '✨'), '당첨 +0', winSummary(res));
      if (tier >= 2) {
        if (tier === 2) showCelebrate(winSummary(res), 'BIG WIN', 2);
        else if (tier === 3) showCelebrate(winSummary(res), 'MEGA WIN', 3);
        else showCelebrate('레드마 WILD ×4', 'JACKPOT!', 4);
      }
      state.balance += res.total; persistBalance(); state.lastWin = res.total;
      if (tier === 4) enterStage(5);
      fireWinFx(res, tier);
      await countUp(res.total, dur, tier >= 2);
      /* 축하 배너 유지 시간 */
      var cbHold = tier === 4 ? 1500 : (tier === 3 ? 700 : (tier === 2 ? 450 : 0));
      var stageHold = plan >= 4 ? 700 : (plan >= 1 ? 450 : 0);
      await wait(Math.max(cbHold, stageHold));
      hideCelebrate();
      resetStage();
      for (var c2 = 0; c2 < 4; c2++) reelEls[c2].classList.remove('spot');
    } else {
      setWinbar('lose', '🎰', '아쉽지만 다음 스핀에 도전!', '당첨 없음');
      await wait(plan >= 1 ? 480 : 220);
      resetStage();
    }
    state.busy = false; state.spinning = false;
    updateActions();

    if (state.autoTotal > 0) {
      if (state.auto > 0 && state.balance >= BET) {
        autoTimer = setTimeout(function () { autoTimer = null; if (state.autoTotal > 0 && !state.busy) runSpin(); }, 560);
      } else {
        if (state.auto > 0 && state.balance < BET) { toast('보유 레드가 부족해 자동 스핀을 멈췄습니다'); pulseRecharge(); }
        stopAuto();
      }
    }
  }

  /* ============================================================
     버튼 · 자동 · 충전 · 토스트
     ============================================================ */
  function startAuto(n) {
    state.autoTotal = n; state.auto = n;
    updateAutoUI();
    if (!state.busy) runSpin();
  }
  function stopAuto() {
    state.autoTotal = 0; state.auto = 0;
    if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; }
    updateAutoUI(); updateActions();
  }
  function updateAutoUI() {
    [[10, btnAuto10], [50, btnAuto50]].forEach(function (pair) {
      var n = pair[0], b = pair[1];
      var active = state.autoTotal === n;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
      b.disabled = state.autoTotal > 0 && !active;
      b.innerHTML = active ? ('■ 정지 <b>' + state.auto + ' / ' + state.autoTotal + '</b>') : ('AUTO <b>' + n + '</b>');
    });
  }
  function updateActions() {
    var autoOn = state.autoTotal > 0;
    if (state.busy) {
      spinBtn.disabled = !autoOn;
      spinBtn.classList.add('is-spinning');
      spinBtn.classList.toggle('is-stop', autoOn);
      spinLabel.textContent = autoOn ? '■ 자동 정지' : 'SPIN';
    } else {
      spinBtn.classList.remove('is-spinning');
      spinBtn.classList.toggle('is-stop', autoOn);
      spinBtn.disabled = !autoOn && state.balance < BET;
      spinLabel.textContent = autoOn ? '■ 자동 정지' : 'SPIN';
    }
    updateAutoUI();
  }
  function pulseRecharge() {
    btnRecharge.classList.remove('pulse'); void btnRecharge.offsetWidth; btnRecharge.classList.add('pulse');
  }
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    toastEl.style.animation = 'none'; void toastEl.offsetWidth; toastEl.style.animation = '';
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.hidden = true; }, 2400);
  }

  spinBtn.addEventListener('click', function () {
    if (state.busy) { if (state.autoTotal > 0) { stopAuto(); toast('자동 스핀을 정지합니다'); } return; }
    if (state.autoTotal > 0) { stopAuto(); return; }
    sfx.click();
    runSpin();
  });
  btnAuto10.addEventListener('click', function () {
    sfx.click();
    if (state.autoTotal === 10) { stopAuto(); return; }
    startAuto(10);
  });
  btnAuto50.addEventListener('click', function () {
    sfx.click();
    if (state.autoTotal === 50) { stopAuto(); return; }
    startAuto(50);
  });
  btnRecharge.addEventListener('click', function () {
    sfx.click();
    if (state.busy) { toast('스핀이 끝난 뒤 충전할 수 있습니다'); return; }
    if (state.balance >= START_BALANCE) { toast('보유 레드가 충분합니다 (최대 1,000,000)'); return; }
    state.balance = START_BALANCE; persistBalance();
    balanceEl.textContent = fmt(state.balance);
    toast('무료 충전 완료 · 1,000,000 레드');
    updateActions();
  });
  btnSound.addEventListener('click', function () {
    state.sound = !state.sound;
    try { localStorage.setItem(LS_SOUND, state.sound ? '1' : '0'); } catch (e) {}
    renderSound();
    if (state.sound) { ac(); Bgm.start(); sfx.click(); if (hoof.on) setHoofStage(Number(app.getAttribute('data-stage')) || 0); }
    else { stopStageSfx(); stopSamples(); Bgm.stop(); }
  });
  function renderSound() {
    sndIco.textContent = state.sound ? '🔊' : '🔇';
    sndTxt.textContent = state.sound ? '소리 ON' : '소리 OFF';
    btnSound.classList.toggle('off', !state.sound);
    btnSound.setAttribute('aria-pressed', state.sound ? 'true' : 'false');
  }

  /* ---------------- 테마 ---------------- */
  function applyTheme(t) {
    t = (t === 'light') ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', t);
    var isDark = t === 'dark';
    themeIco.textContent = isDark ? '☀' : '🌙';
    themeTxt.textContent = isDark ? '라이트' : '다크';
    if (metaTheme) metaTheme.setAttribute('content', isDark ? '#05080F' : '#F4F6FA');
  }
  btnTheme.addEventListener('click', function () {
    sfx.click();
    if (EMBED && window.parent !== window) {
      try { window.parent.postMessage({ source: 'redgame-redmaslot', type: 'rg-toggle-theme' }, '*'); } catch (e) {}
    } else {
      var t = curTheme() === 'dark' ? 'light' : 'dark';
      applyTheme(t);
      try { localStorage.setItem(LS_THEME, t); } catch (e) {}
    }
  });
  window.addEventListener('message', function (ev) {
    var d = ev.data;
    if (!d || typeof d !== 'object') return;
    if (d.type === 'rg-theme' && (d.theme === 'dark' || d.theme === 'light')) applyTheme(d.theme);
  });
  btnBack.addEventListener('click', function (ev) {
    ev.preventDefault();
    if (EMBED && window.parent !== window) {
      try { window.parent.postMessage({ source: 'redgame-redmaslot', type: 'rg-back' }, '*'); } catch (e) {}
      setTimeout(function () { try { location.replace(location.pathname + location.search); } catch (e) {} }, 80);
    } else {
      location.href = '../../index.html#redgame';
    }
  });

  /* ---------------- 배당표 모달 ---------------- */
  function buildPaytable() {
    var E = Engine;
    var probs = E.lineProbs();
    var rtpPct = (E.RTP * 100).toFixed(2);
    var gradeTxt = ['저배당', '저배당', '저배당', '저배당', '중배당', '중배당', '고배당', '특수'];
    var html = '';
    html += '<div class="pay-summary">' +
      '<div class="ps-item"><span>RTP (환수율)</span><strong>' + rtpPct + '%</strong><em>하우스 엣지 ' + (100 - Number(rtpPct)).toFixed(2) + '%</em></div>' +
      '<div class="ps-item"><span>당첨 빈도</span><strong>71.4%</strong><em>약 1.4스핀마다</em></div>' +
      '<div class="ps-item"><span>1스핀 베팅</span><strong>' + fmt(E.BET) + '<i>레드</i></strong><em>10라인 × ' + E.LINE_BET + '</em></div>' +
      '<div class="ps-item"><span>잭팟</span><strong>' + fmt(E.PAY4[7]) + '<i>레드</i></strong><em>WILD×4 · 4,167스핀마다</em></div>' +
      '</div>';
    html += '<h3 class="pay-h">심볼별 배당 · 가중치 (100칸 가중 스트립)</h3>';
    html += '<div class="pay-table-wrap"><table class="pay-table"><thead><tr>' +
      '<th>심볼</th><th>등급</th><th>가중치</th><th>4매치 배당</th><th>4매치 확률</th><th>3매치 배당</th><th>3매치 확률</th>' +
      '</tr></thead><tbody>';
    for (var s = 0; s < 8; s++) {
      html += '<tr data-sym="' + E.SYMBOLS[s] + '">' +
        '<td class="pt-sym"><img src="icons/' + E.SYMBOLS[s] + '.webp" alt="" width="30" height="30"><span><b>' + E.NAMES[s] + '</b><em>' + E.EN[s] + '</em></span></td>' +
        '<td>' + gradeTxt[s] + '</td>' +
        '<td>' + E.WEIGHTS[s] + '칸</td>' +
        '<td class="pt-pay">' + fmt(E.PAY4[s]) + (s === 7 ? '<i>잭팟</i>' : '') + '</td>' +
        '<td>' + (probs[s].p4 * 100).toFixed(4) + '%</td>' +
        '<td class="pt-pay">' + fmt(E.PAY3[s]) + '</td>' +
        '<td>' + (probs[s].p3 * 100).toFixed(3) + '%</td></tr>';
    }
    html += '</tbody></table></div>';
    html += '<p class="pay-note">단위: 레드 · 라인베팅 ' + E.LINE_BET + '레드 기준 · 확률은 라인 1개 기준 (3매치 확률은 3칸 창 2개 합산)</p>';

    html += '<h3 class="pay-h">10라인 구성 — 가로 4 · 세로 4 · 대각선 2</h3><div class="line-grid">';
    for (var li = 0; li < 10; li++) {
      html += '<div class="line-mini"><span class="lm-name">' + E.LINE_NAMES[li] + '</span><div class="lm-board">';
      for (var i = 0; i < 16; i++) html += '<i class="' + (E.LINE_IDX[li].indexOf(i) >= 0 ? 'on' : '') + '"></i>';
      html += '</div></div>';
    }
    html += '</div>';

    html += '<ul class="pay-rules">' +
      '<li><b>추첨</b> — 4×4 16칸 각 칸을 100칸 가중치표에서 <b>독립적으로</b> 뽑습니다. 매 스핀 새로 섞입니다.</li>' +
      '<li><b>4매치</b> — 10라인 중 한 라인의 4칸이 모두 같은 심볼이면 지급. <b>레드마 WILD</b>는 모든 심볼을 대체합니다(자연 심볼 1개 이상 필요).</li>' +
      '<li><b>3매치 소당첨</b> — 라인 안의 3칸 창(1-2-3 · 2-3-4)에서 3칸이 같은 심볼이면 지급.</li>' +
      '<li><b>잭팟</b> — 한 라인에 레드마 WILD 4개 = <b>' + fmt(E.PAY4[7]) + ' 레드</b>.</li>' +
      '<li><b>지급</b> — 한 라인에서는 가장 높은 배당 1개만 지급하고, 여러 라인이 동시에 맞으면 모두 합산합니다.</li>' +
      '<li><b>RTP ' + rtpPct + '%</b> · 하우스 엣지 ' + (100 - Number(rtpPct)).toFixed(2) + '% · 당첨 빈도 71.4% · 4매치 5.5스핀마다 · 백마 4매치 806스핀마다</li>' +
      '</ul>';
    html += '<p class="pay-fair">⭐ <b>예고(예시) 연출 안내</b> — 1~5단계 예고 연출은 이미 정해진 당첨 결과를 더 짜릿하게 보여 주는 연출일 뿐이며, 당첨 확률·RTP ' + rtpPct + '%에 영향을 주지 않습니다. 단계는 실제 당첨 등급에 따라 열립니다(1단계 소당첨·저배당 4매치 → 2단계 3,500~8,999 → 3단계 9,000~ → 4단계 90,000~ → 5단계 레드마 WILD×4 잭팟).</p>';
    html += '<p class="pay-legal">본 게임은 <b>가상 레드(게임 내 포인트) 전용 오락 콘텐츠</b>입니다. 레드는 현금·상품으로 환전·양도·판매할 수 없으며, 유료로 구매할 수 없습니다. 실제 경마·베팅·적중 보상과 무관합니다.</p>';
    payBody.innerHTML = html;
  }
  function openPay() {
    payModal.hidden = false;
    document.body.style.overflow = 'hidden';
    setTimeout(function () { try { payClose.focus(); } catch (e) {} }, 30);
  }
  function closePay() {
    payModal.hidden = true;
    document.body.style.overflow = '';
  }
  btnInfo.addEventListener('click', function () { sfx.click(); openPay(); });
  payClose.addEventListener('click', closePay);
  payModal.addEventListener('click', function (ev) { if (ev.target && ev.target.getAttribute && ev.target.getAttribute('data-close')) closePay(); });
  window.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && !payModal.hidden) closePay(); });

  /* ============================================================
     초기화
     ============================================================ */
  function init() {
    buildPaytable();
    applyTheme(document.documentElement.getAttribute('data-theme') || 'dark');
    renderSound();
    balanceEl.textContent = fmt(state.balance);
    setWinbar('', '🎰', 'SPIN을 눌러 4×4 · 10라인에 도전하세요', '');
    updateActions();
    layout();
    /* 초기 레이아웃 확정 후 한 번 더 측정 (폰트 로드 영향) */
    setTimeout(layout, 250);
    if (document.fonts && document.fonts.ready) { document.fonts.ready.then(function () { layout(); }).catch(function () {}); }
  }
  init();

  /* 검증용 핸들 (확률·배당에는 영향 없음) */
  window.__redmaslot = {
    engine: Engine,
    state: state,
    planTeaser: planTeaser,
    winTier: winTier,
    spinOnce: runSpin,
    forceNextGrid: function (g) { forcedGrid = g; },
    fireWinFx: fireWinFx,
    bgm: Bgm,
    get busy() { return state.busy; }
  };
})();
