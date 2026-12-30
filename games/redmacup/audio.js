/* ============================================================
   🔊 레드마컵 경마 — 방송 중계 사운드 엔진 v2 (Web Audio API)
   - 로컬 음원: WAV 합성 + gostop 실제 음원(나팔·말 울음·콧김) + 한국어 해설 클립
   - 예시장(파독): 관중 웅성거림 + 걷는 발굽 + 가끔 말 울음/콧김 + 차분한 멘트
   - 출발 직전: 나팔 + 말 울음·콧김 랜덤 믹스 + `ready` 멘트
   - 질주: 말발굽 갤럽(다층) + 관중 함성/함성 '와아'(2레이어) + 구간별 해설 가속
   - 해설: HTMLAudioElement + preservesPitch 로 갈수록 빨라지는 중계 톤(1.00→1.28)
     · 해설이 나오면 현장음(sfxBus) 자동 덕킹 → 목소리 또렷
   - 오프라인 믹스(renderTimeline): 미리보기 영상용 WAV (ffmpeg atempo 선반영 클립 사용)
   ============================================================ */
window.REDMA_CUP_AUDIO = (function () {
  'use strict';

  var BASE = 'audio/';
  var FILES = {
    fanfare: BASE + 'fanfare.wav',
    celebrate: BASE + 'celebrate.wav',
    gate: BASE + 'gate.wav',
    shutter: BASE + 'shutter.wav',
    hoof1: BASE + 'hoof1.wav',
    hoof2: BASE + 'hoof2.wav',
    hoof3: BASE + 'hoof3.wav',
    crowd: BASE + 'crowd_loop.wav',
    roar: BASE + 'crowd_roar.wav',
    hoofdir: BASE + 'hoof_dirt.wav',
    bugle: BASE + 'entry-bugle.mp3',
    neigh: BASE + 'go-neigh.mp3',
    whinny: BASE + 'short-whinny.mp3',
    snort: BASE + 'ppuk-snort.mp3'
  };
  var HOOVES = ['hoof1', 'hoof2', 'hoof3'];
  var NEIGH_KINDS = ['neigh', 'whinny', 'snort'];

  /* 해설 클립 — 결승선에 가까울수록 짧고 급박하게, 재생 속도도 단계적으로 상승 */
  var CUE_RATE = { pdk1: 0.96, pdk2: 0.98, pdk3: 1.00, ready: 1.00, start: 1.04, early: 1.08, early2: 1.12, corner: 1.15, corner2: 1.20, stretch: 1.24, stretch2: 1.30, finish: 1.28, result: 1.02 };
  var CUE_KEYS = ['pdk1', 'pdk2', 'pdk3', 'ready', 'start', 'early', 'early2', 'corner', 'corner2', 'stretch', 'stretch2', 'finish', 'result'];
  var CUE_NAME = { pdk1: 'paddock1', pdk2: 'paddock2', pdk3: 'paddock3' };
  function cueSrc(k) { return BASE + 'commentary/' + (CUE_NAME[k] || k) + '.mp3'; }
  function cueFast(k) { return BASE + 'commentary/' + (CUE_NAME[k] || k) + '_fast.mp3'; }
  var CUE_AT = { early: 0.16, early2: 0.27, corner: 0.40, corner2: 0.505, stretch: 0.62, stretch2: 0.875 };   /* 진행률(s) 트리거 */

  var ctx = null, master = null, sfxBus = null, voiceBus = null;
  var buffers = {}, loadedCount = 0, loadErrors = 0, loading = null;
  var enabled = true, unlocked = false;
  var stats = { plays: {}, hoofHits: 0, strides: 0, crowdStarts: 0, fanfare: 0, gate: 0, shutter: 0, celebrate: 0, ui: 0, bugle: 0, neighs: 0, preStart: 0, paddockStarts: 0, walk: 0, cues: [] };

  var live = {
    phase: 'idle', running: false, progress: 0,
    nextStride: 0, stridePeriod: 0.46, intensity: 0,
    timer: null, crowdSrc: null, crowdGain: null, roarSrc: null, roarGain: null, lastCrowdAt: -1
  };
  var LOOKAHEAD = 0.18;

  /* 해설(목소리) 상태 */
  var commentary = { enabled: true, currentKey: null, currentEl: null, curEnd: 0, endTimer: null, pending: null, played: {}, log: [], els: {} };

  /* 예시장 상태 */
  var pdk = { timer: null, elapsed: 0, ambAt: 0.8 };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function count(k) { stats.plays[k] = (stats.plays[k] || 0) + 1; }

  function getCtx() {
    if (ctx) return ctx;
    try {
      var C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      ctx = new C();
      master = ctx.createGain();
      master.gain.value = enabled ? 0.95 : 0;
      master.connect(ctx.destination);
      sfxBus = ctx.createGain(); sfxBus.gain.value = 1.0; sfxBus.connect(master);
      voiceBus = ctx.createGain(); voiceBus.gain.value = 1.08; voiceBus.connect(master);
    } catch (e) { ctx = null; }
    return ctx;
  }

  function preload() {
    if (loading) return loading;
    loading = new Promise(function (resolve) {
      var c = getCtx();
      if (!c) { resolve(false); return; }
      var names = Object.keys(FILES).slice();
      CUE_KEYS.forEach(function (k) { names.push('f_' + k); });
      var left = names.length;
      names.forEach(function (n) {
        var url = n.indexOf('f_') === 0 ? cueFast(n.slice(2)) : FILES[n];
        fetch(url).then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); })
          .then(function (ab) { return new Promise(function (res, rej) { c.decodeAudioData(ab, res, rej); }); })
          .then(function (buf) { buffers[n] = buf; loadedCount++; })
          .catch(function () { loadErrors++; })
          .then(function () { if (--left === 0) resolve(loadErrors === 0); });
      });
    });
    return loading;
  }

  function unlock() {
    var c = getCtx(); if (!c) return Promise.resolve(false);
    var p = (c.state === 'suspended') ? c.resume() : Promise.resolve();
    return p.then(function () {
      unlocked = c.state === 'running';
      if (unlocked && live.phase === 'paddock') {
        if (!live.crowdSrc) { startCrowd(c.currentTime + 0.02); setCrowdLevel(0.12, 0.25); }
        if (!commentary.currentKey && !commentary.played.pdk1) commentaryCue('pdk1');
      }
      return unlocked;
    }).catch(function () { return false; });
  }

  function setEnabled(b) {
    enabled = !!b;
    if (master) { try { master.gain.setTargetAtTime(enabled ? 0.95 : 0.0001, ctx.currentTime, 0.015); } catch (e) { master.gain.value = enabled ? 0.95 : 0; } }
    if (!enabled) stopVoice(true);
  }
  function isEnabled() { return enabled; }

  /* ---------- 실시간 재생 ---------- */
  function play(name, when, gain, rate, pan) {
    if (!ctx || !enabled) return null;
    var buf = buffers[name]; if (!buf) return null;
    try {
      var t = Math.max(when == null ? ctx.currentTime : when, ctx.currentTime);
      var src = ctx.createBufferSource(); src.buffer = buf;
      src.playbackRate.value = rate || 1;
      var gn = ctx.createGain(); gn.gain.value = gain == null ? 1 : gain;
      if (ctx.createStereoPanner) {
        var pn = ctx.createStereoPanner(); pn.pan.value = clamp(pan || 0, -1, 1);
        src.connect(pn); pn.connect(gn);
      } else src.connect(gn);
      gn.connect(sfxBus);
      src.start(t);
      count(name);
      return src;
    } catch (e) { return null; }
  }

  function tone(freq, dur, type, vol, delay) {
    if (!ctx || !enabled) return;
    try {
      var t0 = ctx.currentTime + (delay || 0);
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(sfxBus);
      o.start(t0); o.stop(t0 + dur + 0.03);
      stats.ui++;
    } catch (e) {}
  }
  function ui(kind) {
    if (kind === 'click') tone(620, 0.05, 'sine', 0.14);
    else if (kind === 'tick') tone(880, 0.06, 'sine', 0.18);
    else if (kind === 'err') { tone(220, 0.09, 'triangle', 0.2); tone(196, 0.12, 'triangle', 0.18, 0.09); }
    else if (kind === 'lose') { tone(392, 0.2, 'sine', 0.22); tone(311, 0.3, 'sine', 0.2, 0.16); }
    else if (kind === 'none') { tone(523.25, 0.12, 'triangle', 0.22); tone(659.25, 0.22, 'triangle', 0.22, 0.11); }
  }

  /* ============================================================
     해설(목소리) — HTMLAudioElement · preservesPitch
     ============================================================ */
  function getCueEl(key) {
    if (commentary.els[key]) return commentary.els[key];
    try {
      var el = new Audio(cueSrc(key));
      el.preload = 'auto';
      try { el.preservesPitch = true; el.mozPreservesPitch = true; el.webkitPreservesPitch = true; } catch (e) {}
      var rec = { el: el, node: null, routed: false };
      try {
        if (ctx) { var src = ctx.createMediaElementSource(el); src.connect(voiceBus); rec.node = src; rec.routed = true; }
      } catch (e) { rec.routed = false; }
      if (!rec.routed) el.volume = 1;
      el.addEventListener('ended', function () { endVoice(key); });
      commentary.els[key] = rec;
      return rec;
    } catch (e) { return null; }
  }

  function duck(on) {
    if (!ctx || !sfxBus) return;
    try {
      var now = ctx.currentTime;
      sfxBus.gain.cancelScheduledValues(now);
      sfxBus.gain.setTargetAtTime(on ? 0.34 : 1.0, now, on ? 0.05 : 0.22);
    } catch (e) { if (sfxBus) sfxBus.gain.value = on ? 0.34 : 1.0; }
  }

  function cueValid(key) {
    var ph = live.phase;
    if (key === 'ready') return ph === 'prerace';
    if (key === 'pdk1' || key === 'pdk2' || key === 'pdk3') return ph === 'paddock';
    if (ph === 'racing') {
      var until = { start: 0.30, early: 0.50, early2: 0.60, corner: 0.78, corner2: 0.94, stretch: 0.99, stretch2: 0.995, finish: 1.01 }[key];
      return until != null && live.progress <= until;
    }
    if (ph === 'finished' || ph === 'replay') return key === 'finish';
    if (ph === 'result') return key === 'result';
    return false;
  }

  function playVoice(key) {
    if (!commentary.enabled || !ctx || commentary.currentKey) return false;
    var rec = getCueEl(key); if (!rec) return false;
    var el = rec.el, rate = CUE_RATE[key] || 1;
    try { el.pause(); } catch (e) {}
    try { el.currentTime = 0; } catch (e) {}
    try { el.playbackRate = rate; el.preservesPitch = true; el.mozPreservesPitch = true; el.webkitPreservesPitch = true; } catch (e) {}
    if (!rec.routed) { try { el.volume = enabled ? 1 : 0; } catch (e) {} }
    var dur = 2.6;
    var fb = buffers['f_' + key];
    if (fb && fb.duration) dur = fb.duration;          /* atempo 반영 길이 */
    else if (el.duration && isFinite(el.duration)) dur = el.duration / rate;
    commentary.currentKey = key; commentary.currentEl = el;
    commentary.curEnd = ctx.currentTime + dur;
    commentary.played[key] = true;
    commentary.log.push({ key: key, rate: rate, at: Math.round(ctx.currentTime * 100) / 100 });
    count('cue:' + key);
    stats.cues.push({ key: key, rate: rate });
    duck(true);
    try {
      var p = el.play();
      if (p && p.catch) p.catch(function () {
        /* 자동재생 차단(사용자 제스처 전) → 재생 시도 롤백 */
        if (commentary.currentKey === key) {
          clearTimeout(commentary.endTimer);
          commentary.currentKey = null; commentary.currentEl = null; commentary.curEnd = 0;
          commentary.played[key] = false;
          commentary.pending = null;
          duck(false);
        }
      });
    } catch (e) {}
    clearTimeout(commentary.endTimer);
    commentary.endTimer = setTimeout(function () { endVoice(key); }, Math.max(500, dur * 1000 + 80));
    return true;
  }

  function endVoice(key) {
    if (commentary.currentKey !== key) return;
    commentary.currentKey = null; commentary.currentEl = null; commentary.curEnd = 0;
    duck(false);
    var pend = commentary.pending; commentary.pending = null;
    if (pend && commentary.enabled && !commentary.played[pend] && cueValid(pend)) playVoice(pend);
  }

  function stopVoice(silent) {
    clearTimeout(commentary.endTimer); commentary.endTimer = null;
    if (commentary.currentEl) { try { commentary.currentEl.pause(); } catch (e) {} }
    if (commentary.currentKey) {
      commentary.currentKey = null; commentary.currentEl = null; commentary.curEnd = 0;
      if (!silent) duck(false);
    }
    commentary.pending = null;
  }

  function setCommentary(b) {
    commentary.enabled = !!b;
    if (!commentary.enabled) { stopVoice(); commentary.pending = null; }
  }
  function isCommentary() { return commentary.enabled; }

  function commentaryCue(key) {
    if (!commentary.enabled || !ctx) return 'off';
    if (commentary.played[key]) return 'played';
    if (commentary.currentKey) {
      if (cueValid(key)) { commentary.pending = key; return 'queued'; }
      return 'invalid';
    }
    if (!cueValid(key)) return 'invalid';
    return playVoice(key) ? 'now' : 'fail';
  }

  /* ============================================================
     관중 · 함성 레이어
     ============================================================ */
  function crowdLevel(phase, p) {
    if (phase === 'racing') return 0.12 + 0.62 * smooth(0.50, 0.93, p) + 0.26 * smooth(0.93, 1.0, p);
    if (phase === 'finished') return 1.0;
    if (phase === 'replay') return 0.24;
    if (phase === 'result') return 0.10;
    if (phase === 'prerace') return 0.16;
    if (phase === 'paddock') return 0.12;
    return 0;
  }

  function stopCrowd(fade) {
    if (!ctx) return;
    var now = ctx.currentTime, f = fade || 0.1;
    ['crowdSrc', 'roarSrc'].forEach(function (k) {
      var s = live[k], g = live[k === 'crowdSrc' ? 'crowdGain' : 'roarGain'];
      if (!s) return;
      live[k] = null; live[k === 'crowdSrc' ? 'crowdGain' : 'roarGain'] = null;
      try { g.gain.cancelScheduledValues(now); g.gain.setTargetAtTime(0.0001, now, f); s.stop(now + f * 6 + 0.1); } catch (e) {}
    });
  }

  function startCrowd(now) {
    if (!ctx || !buffers.crowd) return;
    stopCrowd(0.05);
    try {
      var src = ctx.createBufferSource(); src.buffer = buffers.crowd; src.loop = true;
      var g = ctx.createGain(); g.gain.value = 0.0001;
      src.connect(g); g.connect(sfxBus);
      src.start(now);
      live.crowdSrc = src; live.crowdGain = g; live.lastCrowdAt = -1;
      if (buffers.roar) {
        var rsrc = ctx.createBufferSource(); rsrc.buffer = buffers.roar; rsrc.loop = true;
        var rg = ctx.createGain(); rg.gain.value = 0.0001;
        rsrc.connect(rg); rg.connect(sfxBus);
        rsrc.start(now);
        live.roarSrc = rsrc; live.roarGain = rg;
      }
      stats.crowdStarts++;
    } catch (e) {}
  }

  function setCrowdLevel(level, tau, now) {
    if (!ctx) return;
    var t = now == null ? ctx.currentTime : now;
    var lv = clamp(level, 0, 1.15);
    if (live.crowdGain) { try { live.crowdGain.gain.setTargetAtTime(Math.max(0.0001, lv * 0.72), t, tau || 0.18); } catch (e) {} }
    if (live.roarGain) { try { live.roarGain.gain.setTargetAtTime(Math.max(0.0001, Math.pow(Math.min(1, lv), 1.3) * 0.98), t, (tau || 0.18) * 1.15); } catch (e) {} }
  }

  /* ============================================================
     예시장(파독)
     ============================================================ */
  function paddockStart() {
    var c = getCtx(); if (!c) return;
    live.phase = 'paddock'; live.running = false; live.progress = 0;
    pdk.elapsed = 0; pdk.ambAt = 0.9;
    commentary.played = {}; commentary.log = []; stats.cues = [];
    stopVoice(true);
    startCrowd(c.currentTime + 0.05);
    setCrowdLevel(0.12, 0.25);
    if (pdk.timer) clearInterval(pdk.timer);
    pdk.timer = setInterval(paddockTick, 200);
    stats.paddockStarts++;
    commentaryCue('pdk1');
  }

  function paddockTick() {
    if (live.phase !== 'paddock' || !ctx) return;
    pdk.elapsed += 0.2;
    if (pdk.elapsed >= 10.5) commentaryCue('pdk2');
    if (pdk.elapsed >= 20.5) commentaryCue('pdk3');
    if (pdk.elapsed >= pdk.ambAt) {
      pdk.ambAt = pdk.elapsed + 2.4 + Math.random() * 2.8;
      var r = Math.random(), now = ctx.currentTime + 0.03;
      if (r < 0.28) play('neigh', now, 0.34, 0.95 + Math.random() * 0.1, -0.4 + Math.random() * 0.8);
      else if (r < 0.50) play('whinny', now, 0.42, 0.95 + Math.random() * 0.1, -0.4 + Math.random() * 0.8);
      else if (r < 0.76) play('snort', now, 0.46, 0.95 + Math.random() * 0.12, -0.4 + Math.random() * 0.8);
      else {
        var n = 3 + Math.floor(Math.random() * 2);
        for (var i = 0; i < n; i++) play('hoofdir', now + i * 0.52, 0.24, 0.72, i % 2 ? 0.25 : -0.25);
        stats.walk += n;
      }
    }
    setCrowdLevel(0.11 + 0.04 * (0.5 + 0.5 * Math.sin(pdk.elapsed * 0.5)), 0.3);
  }

  function paddockStop() {
    if (pdk.timer) { clearInterval(pdk.timer); pdk.timer = null; }
    if (live.phase === 'paddock') {
      live.phase = 'betting';
      stopCrowd(0.2);
      stopVoice();
    }
  }

  /* ============================================================
     출발 직전 · 질주 · 결승
     ============================================================ */
  function preStart() {
    var c = getCtx(); if (!c) return;
    if (pdk.timer) { clearInterval(pdk.timer); pdk.timer = null; }
    live.phase = 'prerace'; live.running = false; live.progress = 0;
    var t0 = c.currentTime + 0.04;
    play('bugle', t0, 0.95, 1, 0); stats.bugle++; count('bugle');
    var n = 3 + Math.floor(Math.random() * 2);
    for (var i = 0; i < n; i++) {
      var kd = NEIGH_KINDS[Math.floor(Math.random() * 3)];
      var at = t0 + 0.25 + Math.random() * 3.0;   /* 게이트 대기 5초 동안 랜덤 믹스 */
      play(kd, at, kd === 'snort' ? 0.80 : 0.72, 0.93 + Math.random() * 0.16, (Math.random() - 0.5) * 1.3);
    }
    stats.neighs += n;
    if (!live.crowdSrc) startCrowd(t0 + 0.02);
    setCrowdLevel(0.17, 0.35, t0);
    stats.preStart++;
    commentaryCue('ready');
  }

  function scheduleStride(t0, period, inten) {
    /* 리드 말 4박자 갤럽 (다-다-다-둠) */
    var offs = [0, 0.27, 0.52, 0.75], gains = [0.55, 0.62, 0.70, 0.95];
    for (var i = 0; i < 4; i++) {
      play(HOOVES[(i + Math.floor(t0 * 37)) % 3], t0 + offs[i] * period, (0.95 + 0.50 * inten) * gains[i], 0.94 + 0.05 * i, -0.18 + 0.12 * i);
      stats.hoofHits++;
    }
    /* 흙먼지 쿵 (저역 레이어) */
    play('hoofdir', t0, 0.52 + 0.42 * inten, 0.92, -0.12);
    play('hoofdir', t0 + period * 0.52, 0.36 + 0.32 * inten, 0.98, 0.2);
    /* 10두 무리 말발굽 — 랜덤 지터로 쿵쿵거리는 질주감 */
    var n = 9 + Math.round(6 * inten);
    for (var k = 0; k < n; k++) {
      var r1 = Math.random(), r2 = Math.random();
      play(HOOVES[Math.floor(r2 * 3)], t0 + r1 * period, (0.30 + 0.30 * inten) * (0.5 + r2 * 0.8), 0.88 + r2 * 0.24, (r1 - 0.5) * 1.5);
      stats.hoofHits++;
    }
    stats.strides++;
  }

  function gallopTick() {
    if (!live.running || !ctx) return;
    var now = ctx.currentTime;
    var inten = smooth(0.32, 0.95, live.progress);
    live.intensity = inten;
    var period = 0.47 - 0.17 * inten;
    live.stridePeriod = period;
    if (live.nextStride < now - 0.3) live.nextStride = now + 0.02;
    var guard = 0;
    while (live.nextStride < now + LOOKAHEAD && guard++ < 8) {
      scheduleStride(live.nextStride, period, inten);
      live.nextStride += period;
    }
  }

  function raceStart() {
    var c = getCtx(); if (!c) return;
    var wasPre = (live.phase === 'prerace');
    if (pdk.timer) { clearInterval(pdk.timer); pdk.timer = null; }
    if (live.phase === 'paddock') { stopVoice(); stopCrowd(0.12); }
    live.phase = 'racing'; live.running = true; live.progress = 0; live.intensity = 0;
    live.stridePeriod = 0.47; live.nextStride = c.currentTime + 0.30;
    if (wasPre) { play('fanfare', c.currentTime + 0.02, 0.80, 1, 0); stats.fanfare++; }
    else { play('bugle', c.currentTime + 0.02, 0.95, 1, 0); stats.bugle++; count('bugle'); }
    play('gate', c.currentTime + 0.09, 0.9, 1, -0.05); stats.gate++; count('gate');
    if (!live.crowdSrc) startCrowd(c.currentTime + 0.05);
    setCrowdLevel(crowdLevel('racing', 0), 0.15);
    if (!live.timer) live.timer = setInterval(gallopTick, 25);
    gallopTick();
    commentaryCue('start');
  }

  function raceUpdate(progress) {
    live.progress = clamp(progress || 0, 0, 1);
    if (!ctx) return;
    var now = ctx.currentTime;
    if (live.lastCrowdAt < 0 || now - live.lastCrowdAt > 0.09) {
      live.lastCrowdAt = now;
      setCrowdLevel(crowdLevel('racing', live.progress), 0.18);
    }
    if (live.progress >= CUE_AT.early) commentaryCue('early');
    if (live.progress >= CUE_AT.early2) commentaryCue('early2');
    if (live.progress >= CUE_AT.corner) commentaryCue('corner');
    if (live.progress >= CUE_AT.corner2) commentaryCue('corner2');
    if (live.progress >= CUE_AT.stretch) commentaryCue('stretch');
    if (live.progress >= CUE_AT.stretch2) commentaryCue('stretch2');
  }

  function firstFinish() {
    live.phase = 'finished'; live.running = false;
    if (live.timer) { clearInterval(live.timer); live.timer = null; }
    if (!ctx) return;
    play('shutter', ctx.currentTime + 0.005, 1.0, 1, 0); stats.shutter++; count('shutter');
    setCrowdLevel(crowdLevel('finished', 1), 0.1);
    commentaryCue('finish');
  }

  function replayStart() {
    live.phase = 'replay'; live.running = false;
    if (live.timer) { clearInterval(live.timer); live.timer = null; }
    setCrowdLevel(crowdLevel('replay', 1), 0.25);
  }

  function replayFlash(gain) {
    if (!ctx || !enabled) return;
    var g = Math.round(clamp(gain == null ? 1 : gain, 0.2, 1) * 20) / 20;
    play('shutter', ctx.currentTime + 0.005, 0.5 + 0.5 * g, 1, 0); stats.shutter++; count('shutter');
  }

  function result(kind) {
    live.phase = 'result'; live.running = false;
    if (!ctx) return;
    setCrowdLevel(crowdLevel('result', 1), 0.5);
    commentaryCue('result');
    if (kind === 'win') { play('celebrate', ctx.currentTime + 0.03, 0.95, 1, 0); stats.celebrate++; count('celebrate'); }
    else if (kind === 'lose') ui('lose');
    else { play('celebrate', ctx.currentTime + 0.03, 0.5, 1, 0); stats.celebrate++; count('celebrate'); }
  }

  function reset() {
    live.running = false; live.phase = 'idle'; live.progress = 0;
    if (live.timer) { clearInterval(live.timer); live.timer = null; }
    if (pdk.timer) { clearInterval(pdk.timer); pdk.timer = null; }
    stopVoice();
    stopCrowd(0.12);
    commentary.played = {}; commentary.pending = null; commentary.log = []; stats.cues = [];
  }

  function state() {
    return {
      supported: !!(window.AudioContext || window.webkitAudioContext),
      ctxState: ctx ? ctx.state : null, unlocked: unlocked, enabled: enabled,
      loaded: loadedCount, loadErrors: loadErrors, bufferNames: Object.keys(buffers),
      phase: live.phase, running: live.running, strides: stats.strides, hoofHits: stats.hoofHits,
      plays: JSON.parse(JSON.stringify(stats.plays)), crowdActive: !!live.crowdSrc, roarActive: !!live.roarSrc,
      preStart: stats.preStart, bugle: stats.bugle, neighs: stats.neighs, walk: stats.walk, paddockStarts: stats.paddockStarts,
      commentary: {
        enabled: commentary.enabled, current: commentary.currentKey, pending: commentary.pending,
        played: Object.keys(commentary.played),
        viaElement: !!commentary.currentEl,
        preservesPitch: commentary.currentEl ? commentary.currentEl.preservesPitch : null,
        playbackRate: commentary.currentEl ? commentary.currentEl.playbackRate : null
      },
      cues: stats.cues.slice(), log: commentary.log.slice()
    };
  }

  /* ============================================================
     오프라인 믹스 (미리보기 영상 오디오 트랙)
     tl = { duration, fps, frames:[{phase, ls}...], paddockEnd, preStartT, startT,
            finishT, replayT, podiumT:[..], resultT }
     ============================================================ */
  function renderTimeline(tl) {
    return preload().then(function () {
      var SR = 32000;
      var dur = Math.max(0.5, tl.duration);
      var OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      var oc = new OC(1, Math.ceil(SR * dur), SR);
      var om = oc.createGain(); om.gain.value = 0.84; om.connect(oc.destination);
      var osfx = oc.createGain(); osfx.gain.value = 1.0; osfx.connect(om);
      var ovoice = oc.createGain(); ovoice.gain.value = 1.10; ovoice.connect(om);
      var rng = mulberry32(90210);
      function op(name, when, gain, rate, pan) {
        var buf = buffers[name]; if (!buf) return;
        var t = clamp(when, 0, dur - 0.01);
        var src = oc.createBufferSource(); src.buffer = buf; src.playbackRate.value = rate || 1;
        var gn = oc.createGain(); gn.gain.value = gain == null ? 1 : gain;
        if (oc.createStereoPanner) { var pn = oc.createStereoPanner(); pn.pan.value = clamp(pan || 0, -1, 1); src.connect(pn); pn.connect(gn); }
        else src.connect(gn);
        gn.connect(osfx); src.start(t);
      }
      function frameAt(t) {
        var fr = tl.frames; if (!fr || !fr.length) return null;
        var i = clamp(Math.round(t * (tl.fps || 30)), 0, fr.length - 1);
        return fr[i];
      }
      function firstFrameTime(th) {
        var fr = tl.frames || [];
        for (var i = 0; i < fr.length; i++) if (fr[i].ls >= th) return fr[i].t;
        return null;
      }
      var startT = tl.startT != null ? tl.startT : 0.1;
      var preT = tl.preStartT != null ? tl.preStartT : null;
      var pdkEnd = tl.paddockEnd != null ? tl.paddockEnd : (preT != null ? preT : null);
      var finishT = tl.finishT != null ? tl.finishT : dur * 0.8;
      var replayT = tl.replayT != null ? tl.replayT : finishT + 0.05;
      var resultT = tl.resultT != null ? tl.resultT : dur - 0.6;

      /* ---- 예시장 구간: 걷는 발굽 + 말 울음/콧김 ---- */
      if (pdkEnd != null && pdkEnd > 0.25) {
        var wt = 0.4;
        while (wt < pdkEnd - 0.15) { op('hoofdir', wt, 0.22, 0.72, -0.2); wt += 0.5 + rng() * 0.1; }
        op('neigh', 0.30, 0.34, 1.0, -0.3);
        if (pdkEnd > 1.7) op('snort', 1.45, 0.38, 1.0, 0.3);
      }

      /* ---- 출발 직전: 나팔 + 말 울음/콧김 ---- */
      if (preT != null) {
        op('bugle', preT + 0.04, 0.95, 1, 0);
        var win = Math.max(0.4, startT - preT - 0.7);
        for (var q = 0; q < 4; q++) {
          var kd = NEIGH_KINDS[Math.floor(rng() * 3)];
          var at = preT + 0.25 + rng() * win;
          op(kd, at, kd === 'snort' ? 0.78 : 0.70, 0.93 + rng() * 0.15, (rng() - 0.5) * 1.3);
        }
      }
      /* ---- 출발 ---- */
      if (preT != null) op('fanfare', startT + 0.02, 0.80, 1, 0);
      else op('bugle', startT + 0.02, 0.95, 1, 0);
      op('gate', startT + 0.09, 0.9, 1, -0.05);

      /* ---- 관중: crowd_loop + crowd_roar 2레이어 자동화 ---- */
      var loopStart = (pdkEnd != null && pdkEnd > 0.25) ? 0.05 : startT + 0.1;
      var cg = null, rg = null;
      if (buffers.crowd) {
        var csrc = oc.createBufferSource(); csrc.buffer = buffers.crowd; csrc.loop = true;
        cg = oc.createGain(); cg.gain.value = 0.0001;
        csrc.connect(cg); cg.connect(osfx);
        if (buffers.roar) {
          var rsrc = oc.createBufferSource(); rsrc.buffer = buffers.roar; rsrc.loop = true;
          rg = oc.createGain(); rg.gain.value = 0.0001;
          rsrc.connect(rg); rg.connect(osfx);
          rsrc.start(loopStart);
        }
        cg.gain.setValueAtTime(0.0001, Math.max(0, loopStart - 0.02));
        cg.gain.linearRampToValueAtTime(0.085, loopStart + 0.25);
        if (rg) { rg.gain.setValueAtTime(0.0001, Math.max(0, loopStart - 0.02)); rg.gain.linearRampToValueAtTime(0.035, loopStart + 0.3); }
        var step = 0.07;
        for (var t = loopStart + 0.28; t < dur; t += step) {
          var lv;
          if (pdkEnd != null && pdkEnd > 0.25 && t < pdkEnd) lv = 0.12;
          else if (t < startT) lv = 0.17;
          else if (t < finishT) { var f = frameAt(t); lv = crowdLevel('racing', f ? (f.ls != null ? f.ls : 0) : 0); }
          else if (t < replayT + 0.02) lv = 1.0;
          else if (t < resultT) lv = 0.24;
          else lv = 0.10 * Math.max(0, 1 - (t - resultT) / Math.max(0.4, dur - resultT));
          cg.gain.linearRampToValueAtTime(Math.max(0.0001, Math.min(1.1, lv) * 0.72), t);
          if (rg) rg.gain.linearRampToValueAtTime(Math.max(0.0001, Math.pow(Math.min(1, lv), 1.3) * 0.98), t);
        }
        csrc.start(loopStart);
      }

      /* ---- 말발굽: 스트라이드 스케줄 ---- */
      var strideT = startT + 0.30;
      var guard = 0;
      while (strideT < finishT - 0.02 && guard++ < 220) {
        var f2 = frameAt(strideT); var pr = f2 ? (f2.ls != null ? f2.ls : 0) : 0;
        var inten = smooth(0.32, 0.95, pr);
        var period = 0.47 - 0.17 * inten;
        var offs = [0, 0.27, 0.52, 0.75], gains = [0.55, 0.62, 0.70, 0.95];
        for (var i = 0; i < 4; i++) {
          var tt = strideT + offs[i] * period;
          if (tt < finishT) op(HOOVES[(i + Math.floor(tt * 37)) % 3], tt, (0.95 + 0.50 * inten) * gains[i], 0.94 + 0.05 * i, -0.18 + 0.12 * i);
        }
        if (strideT < finishT) op('hoofdir', strideT, 0.52 + 0.42 * inten, 0.92, -0.12);
        if (strideT + period * 0.52 < finishT) op('hoofdir', strideT + period * 0.52, 0.36 + 0.32 * inten, 0.98, 0.2);
        var n = 9 + Math.round(6 * inten);
        for (var k = 0; k < n; k++) {
          var r1 = rng(), r2 = rng();
          var th = strideT + r1 * period;
          if (th < finishT) op(HOOVES[Math.floor(r2 * 3)], th, (0.30 + 0.30 * inten) * (0.5 + r2 * 0.8), 0.88 + r2 * 0.24, (r1 - 0.5) * 1.5);
        }
        strideT += period;
      }

      /* ---- 결승 셔터 + 포디움 셔터 + 축하 ---- */
      op('shutter', finishT + 0.005, 1.0, 1, 0);
      (tl.podiumT || []).forEach(function (t, kk) { if (t != null && t < dur) op('shutter', t + 0.005, kk === 0 ? 1.0 : 0.78, 1, 0); });
      if (resultT != null && resultT < dur - 0.4) op('celebrate', resultT + 0.02, 0.92, 1, 0);

      /* ---- 해설 보이스 (atempo 반영 클립 + 구간별 가속, 덕킹) ---- */
      var cues = [];
      if (pdkEnd != null && pdkEnd > 0.7) cues.push({ key: 'pdk1', t: 0.15 });
      if (preT != null) cues.push({ key: 'ready', t: preT + 0.12 });
      cues.push({ key: 'start', t: startT + 0.04 });
      ['early', 'early2', 'corner', 'corner2', 'stretch', 'stretch2'].forEach(function (kk) {
        var ft = firstFrameTime(CUE_AT[kk]);
        if (ft != null && ft < finishT - 0.05) cues.push({ key: kk, t: ft });
      });
      cues.push({ key: 'finish', t: finishT + 0.04 });
      if (resultT != null && resultT < dur - 0.5) cues.push({ key: 'result', t: resultT + 0.05 });
      cues.sort(function (a, b) { return a.t - b.t; });
      var spans = [], prevEnd = 0;
      for (var ci = 0; ci < cues.length; ci++) {
        var cue = cues[ci];
        var buf = buffers['f_' + cue.key]; if (!buf) continue;
        var nextT = Infinity;
        for (var nj = ci + 1; nj < cues.length; nj++) { if (cues[nj].t < nextT) nextT = cues[nj].t; }
        var t0 = Math.max(cue.t, prevEnd + 0.05);
        var natEnd = Math.min(dur, t0 + buf.duration);
        var hardEnd = nextT === Infinity ? dur : Math.min(dur, nextT - 0.04);
        var endT = Math.min(natEnd, hardEnd);
        if (endT - t0 < 0.28) continue;
        var vsrc = oc.createBufferSource(); vsrc.buffer = buf;
        var vg = oc.createGain(); vg.gain.value = 1.0;
        vg.gain.setValueAtTime(1.0, t0);
        if (endT < natEnd - 0.01) {
          vg.gain.setValueAtTime(1.0, Math.max(t0, endT - 0.12));
          vg.gain.linearRampToValueAtTime(0.0001, endT);
          vsrc.start(t0); vsrc.stop(endT + 0.02);
        } else vsrc.start(t0);
        vsrc.connect(vg); vg.connect(ovoice);
        spans.push({ key: cue.key, rate: CUE_RATE[cue.key] || 1, t: Math.round(t0 * 1000) / 1000, end: Math.round(endT * 1000) / 1000 });
        prevEnd = endT;
      }
      /* 덕킹 자동화 (순차) */
      osfx.gain.setValueAtTime(1.0, 0);
      for (var si = 0; si < spans.length; si++) {
        var sp = spans[si];
        osfx.gain.setValueAtTime(1.0, Math.max(0, sp.t - 0.02));
        osfx.gain.linearRampToValueAtTime(0.34, sp.t + 0.06);
        var gapToNext = (si + 1 < spans.length) ? (spans[si + 1].t - sp.end) : 9;
        if (gapToNext > 0.4) {
          osfx.gain.setValueAtTime(0.34, sp.end - 0.02);
          osfx.gain.linearRampToValueAtTime(1.0, Math.min(dur, sp.end + 0.22));
        }
      }

      return oc.startRendering().then(function (rendered) {
        var ch = rendered.getChannelData(0), n2 = ch.length;
        var ab = new ArrayBuffer(44 + n2 * 2), dv = new DataView(ab);
        function wr(o, s) { for (var q = 0; q < s.length; q++) dv.setUint8(o + q, s.charCodeAt(q)); }
        wr(0, 'RIFF'); dv.setUint32(4, 36 + n2 * 2, true); wr(8, 'WAVE'); wr(12, 'fmt ');
        dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
        dv.setUint32(24, SR, true); dv.setUint32(28, SR * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
        wr(36, 'data'); dv.setUint32(40, n2 * 2, true);
        var peak = 0, sumSq = 0;
        var TN = Math.tanh(1.35);
        for (var q = 0; q < n2; q++) {
          var v = ch[q];
          v = Math.tanh(v * 1.35) / TN;          /* 소프트 리미터 (클리핑 방지) */
          if (Math.abs(v) > peak) peak = Math.abs(v);
          sumSq += v * v;
          dv.setInt16(44 + q * 2, v < 0 ? v * 32768 : v * 32767, true);
        }
        var bytes = new Uint8Array(ab), bin = '';
        var CH = 0x8000;
        for (var b = 0; b < bytes.length; b += CH) bin += String.fromCharCode.apply(null, bytes.subarray(b, b + CH));
        return { wavBase64: btoa(bin), bytes: bytes.length, peak: peak, rms: Math.sqrt(sumSq / n2), duration: dur, cues: spans };
      });
    });
  }

  return {
    preload: preload, unlock: unlock, setEnabled: setEnabled, isEnabled: isEnabled,
    ui: ui,
    paddockStart: paddockStart, paddockStop: paddockStop,
    preStart: preStart, raceStart: raceStart, raceUpdate: raceUpdate, firstFinish: firstFinish,
    replayStart: replayStart, replayFlash: replayFlash, result: result, reset: reset,
    setCommentary: setCommentary, isCommentary: isCommentary,
    state: state, renderTimeline: renderTimeline, FILES: FILES, CUE_RATE: CUE_RATE, CUE_AT: CUE_AT
  };
})();
