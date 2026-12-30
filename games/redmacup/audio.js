/* ============================================================
   🔊 레드마컵 경마 — 방송 중계 사운드 엔진 v4 (Web Audio API)
   - 로컬 음원: WAV 합성 + gostop 실제 음원(나팔·말 울음·콧김) + 한국어 해설
   - 예시장(파독): 관중 웅성거림 + 걷는 발굽 + 가끔 말 울음/콧김 + 1두씩 단독 소개
   - 출발 직전: 나팔 + 말 울음·콧김 랜덤 믹스 + `ready` 멘트
   - 질주: 말발굽 갤럽(다층) + 관중 함성/함성 '와아'(2레이어) + 구간별 해설 가속
   - v4 모듈형 해설 (남/여 해설자 경주별 교대):
     · 홀수 경주 = 남자 해설자(ko-kr-podcaster-9) · 짝수 경주 = 여자 해설자(ko-kr-podcaster-4)
     · audio/commentary/v4/{m|f}/ — 마번 1~10 · 말명 30두 · 기수 30명 · 연결/중계 멘트 14
     · 해설 토큰: 'n:3'(마번) · 'hn:천리풍'(말명) · 'jy:김도윤'(기수) · 'ph:lead'(연결 멘트)
     · 클립을 이어 붙여 `선두는 3번 김도윤 기수`, `결승선 통과! 1착은 …` 실시간 호명
     · HTMLAudioElement + preservesPitch 로 이어 붙이며 구간별 배속(1.05→1.30)으로 급박감
     · 현재 경주의 성우 팩만 지연 로드(lazy load) → 6초 뒤 반대쪽 팩도 미리 캐시
   - 해설이 나오면 현장음(sfxBus) 자동 덕킹 → 목소리 또렷
   - 오프라인 믹스(renderTimeline): 미리보기 영상용 WAV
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

  /* ---------- v4 모듈형 해설 팩 ---------- */
  var V4 = BASE + 'commentary/v4/';
  var DATA = window.REDMA_CUP_DATA || { horses: [], jockeys: [] };
  var HORSE_IDX = {}, JOCKEY_IDX = {};
  (DATA.horses || []).forEach(function (h, i) { HORSE_IDX[h.name] = i + 1; });
  (DATA.jockeys || []).forEach(function (j, i) { JOCKEY_IDX[j.name] = i + 1; });
  var PACK_INFO = {
    m: { name: '남', label: '남자 해설', voice: 'ko-kr-podcaster-9' },
    f: { name: '여', label: '여자 해설', voice: 'ko-kr-podcaster-4' }
  };
  var PHRASES = ['p_lead', 'p_hold', 'p_inside', 'p_outside', 'p_back', 'p_duel', 'p_win', 'p_second', 'p_third', 'p_hot', 'p_last', 'p_start', 'p_ready', 'p_result'];
  var V_KEYS = [];
  (function () {
    var i;
    for (i = 1; i <= 12; i++) V_KEYS.push('n' + pad2(i));   /* 마번 1~12 (경주당 7~12두 편성) */
    for (i = 1; i <= 30; i++) V_KEYS.push('h' + pad2(i));
    for (i = 1; i <= 30; i++) V_KEYS.push('j' + pad2(i));
    for (i = 0; i < PHRASES.length; i++) V_KEYS.push(PHRASES[i]);
  })();
  function pad2(n) { n = Number(n) || 0; return (n < 10 ? '0' : '') + n; }
  function tokKey(tok) {
    if (tok.indexOf('n:') === 0) return 'n' + pad2(Number(tok.slice(2)));
    if (tok.indexOf('hn:') === 0) return 'h' + pad2(HORSE_IDX[tok.slice(3)] || 1);
    if (tok.indexOf('jy:') === 0) return 'j' + pad2(JOCKEY_IDX[tok.slice(3)] || 1);
    if (tok.indexOf('ph:') === 0) return 'p_' + tok.slice(3);
    return tok;
  }
  /* 해설 자막용 문장 텍스트 (모듈 클립 키 → 한글) */
  var PHRASE_TEXT = {
    p_lead: '선두는', p_hold: '선두 자리 지키는', p_inside: '안쪽에서 올라오는', p_outside: '바깥쪽에서 치고 오는',
    p_back: '뒤에서 무섭게 따라오는', p_duel: '나란히 치고 나오는', p_win: '결승선 통과! 1착은', p_second: '2착은', p_third: '3착은',
    p_hot: '아슬아슬한 접전입니다!', p_last: '마지막 직선입니다!', p_start: '출발!', p_ready: '모두 게이트에 진입했습니다. 출발 준비!', p_result: '경주 결과가 확정되었습니다. 결과를 확인해 주세요.'
  };
  function keyText(key) {
    if (key.charAt(0) === 'n') return Number(key.slice(1)) + '번';
    if (key.charAt(0) === 'h') return ((DATA.horses || [])[Number(key.slice(1)) - 1] || {}).name || '';
    if (key.charAt(0) === 'j') return (((DATA.jockeys || [])[Number(key.slice(1)) - 1] || {}).name || '') + ' 기수';
    if (key.indexOf('p_') === 0) return PHRASE_TEXT[key] || '';
    return '';
  }
  function seqText(items) {
    var out = '';
    for (var i = 0; i < items.length; i++) {
      var k = items[i].key, tx = keyText(k);
      if (k.charAt(0) === 'h') out += tx + ', ';
      else out += tx + (tx ? ' ' : '');
    }
    return out.replace(/\s+/g, ' ').trim();
  }

  /* 구간별 해설 트리거(진행률) — app.js 가 같은 값을 사용 */
  var CUE_AT = { early: 0.16, early2: 0.27, corner: 0.40, corner2: 0.505, stretch: 0.62, last: 0.80, stretch2: 0.875 };

  var ctx = null, master = null, sfxBus = null, voiceBus = null;
  var buffers = {}, loadedCount = 0, loadErrors = 0, loading = null;
  var enabled = true, unlocked = false;
  var stats = { plays: {}, hoofHits: 0, strides: 0, crowdStarts: 0, fanfare: 0, gate: 0, shutter: 0, celebrate: 0, ui: 0, bugle: 0, neighs: 0, preStart: 0, paddockStarts: 0, walk: 0, cues: [], voiceParts: 0 };

  var live = {
    phase: 'idle', running: false, progress: 0,
    nextStride: 0, stridePeriod: 0.46, intensity: 0,
    timer: null, crowdSrc: null, crowdGain: null, roarSrc: null, roarGain: null, lastCrowdAt: -1,
    /* 결과 확정 후 완전 무음 정리 상태 */
    silent: false, ducked: false, paused: false, resultEndTimer: null, resultEndAt: 0,
    oneShots: []
  };
  var LOOKAHEAD = 0.18;

  /* 해설(목소리) 상태 */
  var commentary = { enabled: true, currentKey: null, currentEl: null, curEnd: 0, endTimer: null, pending: null, played: {}, log: [], els: {} };

  /* v4 모듈형 해설 엔진 상태 */
  var narr = {
    raceNo: 1, pack: 'm', seqId: 0,
    cur: null, curI: 0, queue: [], gapTimer: null,
    els: {}, loaded: {}, errors: {}, loadedOk: {}, loading: {}, packLoaded: { m: false, f: false },
    played: [], log: [], prefetchT: null
  };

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
      var names = Object.keys(FILES);
      var left = names.length;
      names.forEach(function (n) {
        var url = FILES[n];
        fetch(url).then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); })
          .then(function (ab) { return new Promise(function (res, rej) { c.decodeAudioData(ab, res, rej); }); })
          .then(function (buf) { buffers[n] = buf; loadedCount++; })
          .catch(function () { loadErrors++; })
          .then(function () { if (--left === 0) resolve(loadErrors === 0); });
      });
    });
    return loading;
  }

  /* 해설 팩(성우 폴더) 지연 로드 — 현재 경주 성우의 84클립 전수 */
  function loadPack(pack) {
    if (narr.packLoaded[pack]) return Promise.resolve({ ok: narr.loaded[pack] || 0, errors: narr.errors[pack] || 0 });
    if (narr.loading[pack]) return narr.loading[pack];
    var c = getCtx();
    narr.loading[pack] = new Promise(function (resolve) {
      var left = V_KEYS.length, errs = 0, ok = 0;
      if (!c) {
        narr.errors[pack] = V_KEYS.length; narr.loaded[pack] = 0; narr.loading[pack] = null;
        resolve({ ok: 0, errors: V_KEYS.length }); return;
      }
      V_KEYS.forEach(function (key) {
        var url = V4 + pack + '/' + key + '.mp3';
        fetch(url).then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); })
          .then(function (ab) { return new Promise(function (res, rej) { c.decodeAudioData(ab, res, rej); }); })
          .then(function (buf) { buffers['v_' + pack + '_' + key] = buf; ok++; })
          .catch(function () { errs++; loadErrors++; })
          .then(function () {
            if (--left === 0) {
              narr.loaded[pack] = ok; narr.errors[pack] = errs; narr.loadedOk[pack] = (errs === 0);
              narr.packLoaded[pack] = true; narr.loading[pack] = null;
              resolve({ ok: ok, errors: errs });
            }
          });
      });
    });
    return narr.loading[pack];
  }

  function unlock() {
    var c = getCtx(); if (!c) return Promise.resolve(false);
    var p = (c.state === 'suspended') ? c.resume() : Promise.resolve();
    return p.then(function () {
      unlocked = c.state === 'running';
      if (unlocked && live.phase === 'paddock') {
        if (!live.crowdSrc) { startCrowd(c.currentTime + 0.02); setCrowdLevel(0.12, 0.25); }
      }
      return unlocked;
    }).catch(function () { return false; });
  }
  function isUnlocked() { return unlocked && !!ctx && ctx.state === 'running'; }
  /* 음성 재생 시도 가능 여부 — AudioContext 가 running 이면 (제스처 없이도) 요소 재생을 시도하고, 막히면 onFail 로 되돌린다 */
  function isReady() { return !!ctx && ctx.state === 'running'; }

  function setEnabled(b) {
    enabled = !!b;
    if (master) {
      try {
        var now = ctx.currentTime;
        master.gain.cancelScheduledValues(now);
        master.gain.setTargetAtTime(enabled ? 0.95 : 0.0001, now, 0.015);
        if (enabled && live.silent) {
          /* 결과 후 무음 상태에서 소리만 다시 켠 경우: 버스 복원, 출력은 다음 재생부터 */
          live.silent = false;
          if (sfxBus) { sfxBus.gain.cancelScheduledValues(now); sfxBus.gain.setTargetAtTime(live.ducked ? 0.34 : 1.0, now, 0.02); }
        }
      } catch (e) { master.gain.value = enabled ? 0.95 : 0; }
    }
    if (!enabled) stopVoice(true);
  }
  function isEnabled() { return enabled; }

  /* 결과 후 무음을 닫았다가 다음 재생이 시작될 때 출력(마스터·현장음 버스)을 되살린다 */
  function wakeMaster() {
    if (!ctx || !master) return;
    if (live.silent) {
      live.silent = false;
      try {
        var now = ctx.currentTime;
        master.gain.cancelScheduledValues(now);
        master.gain.setValueAtTime(0.0001, now);
        master.gain.setTargetAtTime(enabled ? 0.95 : 0.0001, now, 0.02);
        if (sfxBus) {
          sfxBus.gain.cancelScheduledValues(now);
          sfxBus.gain.setValueAtTime(live.ducked ? 0.34 : 1.0, now);
        }
      } catch (e) {}
    }
    if (ctx.state === 'suspended' && unlocked && !live.paused) { try { ctx.resume(); } catch (e) {} }
  }

  /* 결과 확정 후 — 남은 현장음 루프·단음·해설을 모두 페이드아웃하고 정지·해제, 마스터 게인 0(완전 무음) */
  function clearResultEnd() {
    if (live.resultEndTimer) { clearTimeout(live.resultEndTimer); live.resultEndTimer = null; }
  }
  function fadeOutAll(immediate) {
    if (!ctx) return;
    var now = ctx.currentTime, fade = immediate ? 0.05 : 0.22;
    /* 1) 현장음 버스 페이드아웃 */
    try { if (sfxBus) { sfxBus.gain.cancelScheduledValues(now); sfxBus.gain.setTargetAtTime(0.0001, now, fade); } } catch (e) {}
    /* 2) 관중·함성 반복 루프(white-noise hiss 원인) 정지 + 노드 해제 */
    ['crowdSrc', 'roarSrc'].forEach(function (k) {
      var gk = k === 'crowdSrc' ? 'crowdGain' : 'roarGain';
      var s = live[k], g = live[gk];
      if (!s) return;
      live[k] = null; live[gk] = null;
      try { if (g) { g.gain.cancelScheduledValues(now); g.gain.setTargetAtTime(0.0001, now, fade); } } catch (e) {}
      s.onended = function () { try { s.disconnect(); } catch (e) {} try { if (g) g.disconnect(); } catch (e) {} };
      try { s.stop(now + fade * 5 + 0.05); } catch (e) {}
    });
    /* 3) 남아 있는 단음(축하음·팡파르 등)도 페이드 후 정지 */
    live.oneShots.slice().forEach(function (rec) {
      try { rec.gn.gain.cancelScheduledValues(now); rec.gn.gain.setTargetAtTime(0.0001, now, fade); } catch (e) {}
      try { rec.src.stop(now + fade * 5 + 0.05); } catch (e) {}
    });
    /* 4) 마스터 페이드아웃 → 완전 무음 (팝·클릭 방지) */
    live.silent = true; live.ducked = false;
    var offT = now + fade * 6 + 0.08;
    try {
      master.gain.cancelScheduledValues(now);
      master.gain.setTargetAtTime(0.0001, now + fade, 0.03);
      master.gain.setValueAtTime(0, offT);
    } catch (e) { try { master.gain.value = 0; } catch (e2) {} }
  }
  function resultEndTick() {
    live.resultEndTimer = null;
    if (live.phase !== 'result') return;
    if (narr.cur) { live.resultEndTimer = setTimeout(resultEndTick, 200); return; }   /* 마지막 해설이 아직 나오는 중이면 끝날 때까지 기다린다 */
    fadeOutAll(false);
  }
  function scheduleResultSilence(wait) {
    clearResultEnd();
    live.resultEndTimer = setTimeout(resultEndTick, Math.max(60, Math.round((wait || 0) * 1000)));
  }
  function maybeEndAfterResult() {
    if (live.phase !== 'result' || narr.cur || live.silent) return;
    var wait = 0.35;
    if (ctx && live.resultEndAt) wait = Math.max(0.35, live.resultEndAt - ctx.currentTime);
    scheduleResultSilence(wait);
  }
  /* 리플레이를 다시 본 뒤(결과 멘트 없음) 등 — 결과 화면에서 꼬리 시간 뒤 무음 정리 */
  function settleResult(tail) {
    live.phase = 'result'; live.running = false;
    clearResultEnd();
    if (!ctx) return;
    if (live.silent) return;
    var t = tail == null ? 0.5 : tail;
    live.resultEndAt = ctx.currentTime + t;
    scheduleResultSilence(t);
  }
  /* 나가기·닫기·페이지 이탈 — 즉시 정지 */
  function stopAll() {
    clearResultEnd();
    live.phase = 'idle'; live.running = false; live.paused = false;
    if (live.timer) { clearInterval(live.timer); live.timer = null; }
    if (pdk.timer) { clearInterval(pdk.timer); pdk.timer = null; }
    stopSeq(true);
    if (narr.prefetchT) { clearTimeout(narr.prefetchT); narr.prefetchT = null; }
    fadeOutAll(true);
  }
  /* 백그라운드 전환 — 루프·해설 정지 + 컨텍스트 정지 / 복귀 시 경주 중이면 현장음 재개 */
  function pauseAll() {
    if (!ctx || live.paused) return;
    live.paused = true;
    stopSeq(true);
    stopCrowd(0.05);
    if (pdk.timer) { clearInterval(pdk.timer); pdk.timer = null; }
    try { if (ctx.state === 'running') ctx.suspend(); } catch (e) {}
  }
  function resumeAll() {
    if (!ctx || !live.paused) return;
    live.paused = false;
    if (ctx.state === 'suspended' && unlocked) { try { ctx.resume(); } catch (e) {} }
    if (live.silent) return;   /* 결과 확정 후 무음은 그대로 유지 */
    var now = ctx.currentTime;
    if (live.phase === 'paddock') {
      startCrowd(now + 0.05); setCrowdLevel(0.12, 0.25);
      if (!pdk.timer) pdk.timer = setInterval(paddockTick, 200);
    } else if (live.phase === 'prerace') { startCrowd(now + 0.02); setCrowdLevel(0.17, 0.3); }
    else if (live.phase === 'racing') {
      startCrowd(now + 0.02); setCrowdLevel(crowdLevel('racing', live.progress), 0.2);
      if (!live.timer) live.timer = setInterval(gallopTick, 25);
    } else if (live.phase === 'finished') { startCrowd(now + 0.02); setCrowdLevel(crowdLevel('finished', 1), 0.15); }
    else if (live.phase === 'replay') { startCrowd(now + 0.02); setCrowdLevel(crowdLevel('replay', 1), 0.25); }
  }

  /* ---------- 실시간 재생 ---------- */
  function play(name, when, gain, rate, pan) {
    if (!ctx || !enabled) return null;
    var buf = buffers[name]; if (!buf) return null;
    try {
      wakeMaster();
      var t = Math.max(when == null ? ctx.currentTime : when, ctx.currentTime);
      var src = ctx.createBufferSource(); src.buffer = buf;
      src.playbackRate.value = rate || 1;
      var gn = ctx.createGain(); gn.gain.value = gain == null ? 1 : gain;
      var pn = null;
      if (ctx.createStereoPanner) {
        pn = ctx.createStereoPanner(); pn.pan.value = clamp(pan || 0, -1, 1);
        src.connect(pn); pn.connect(gn);
      } else src.connect(gn);
      gn.connect(sfxBus);
      var rec = { src: src, gn: gn, pn: pn };
      live.oneShots.push(rec);
      src.onended = function () {
        var q = live.oneShots.indexOf(rec); if (q >= 0) live.oneShots.splice(q, 1);
        try { src.disconnect(); } catch (e) {}
        try { if (pn) pn.disconnect(); } catch (e) {}
        try { gn.disconnect(); } catch (e) {}
      };
      src.start(t);
      count(name);
      return src;
    } catch (e) { return null; }
  }

  function tone(freq, dur, type, vol, delay) {
    if (!ctx || !enabled) return;
    try {
      wakeMaster();
      var t0 = ctx.currentTime + (delay || 0);
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(sfxBus);
      o.onended = function () { try { o.disconnect(); } catch (e) {} try { g.disconnect(); } catch (e) {} };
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
     v4 모듈형 해설 — 성우 팩(남/여) · 클립 이어 붙이기 · 덕킹
     ============================================================ */
  function getEl(pack, key) {
    var id = pack + '|' + key;
    if (narr.els[id]) return narr.els[id];
    try {
      var el = new Audio(V4 + pack + '/' + key + '.mp3');
      el.preload = 'auto';
      try { el.preservesPitch = true; el.mozPreservesPitch = true; el.webkitPreservesPitch = true; } catch (e) {}
      var rec = { el: el, node: null, routed: false };
      try {
        if (ctx && ctx.createMediaElementSource) {
          var src = ctx.createMediaElementSource(el); src.connect(voiceBus); rec.node = src; rec.routed = true;
        }
      } catch (e) { rec.routed = false; }
      if (!rec.routed) el.volume = 1;
      narr.els[id] = rec;
      return rec;
    } catch (e) { return null; }
  }

  function duck(on) {
    live.ducked = !!on;
    if (!ctx || !sfxBus) return;
    try {
      var now = ctx.currentTime;
      sfxBus.gain.cancelScheduledValues(now);
      sfxBus.gain.setTargetAtTime(on ? 0.34 : 1.0, now, on ? 0.05 : 0.22);
    } catch (e) { if (sfxBus) sfxBus.gain.value = on ? 0.34 : 1.0; }
  }

  function setRace(raceNo) {
    narr.raceNo = raceNo || 1;
    var p = (narr.raceNo % 2 === 1) ? 'm' : 'f';
    narr.pack = p;
    stopSeq(true);
    narr.played = []; narr.log = [];
    commentary.played = {}; commentary.log = []; stats.cues = []; stats.voiceParts = 0;
    loadPack(p);
    clearTimeout(narr.prefetchT);
    narr.prefetchT = setTimeout(function () {
      var o = p === 'm' ? 'f' : 'm';
      if (!narr.packLoaded[o] && !narr.loading[o]) loadPack(o);   /* 다음 경주 성우 팩 미리 캐시 */
    }, 6000);
    return p;
  }
  function setVoicePack(p) {
    if (p !== 'm' && p !== 'f') return narr.pack;
    narr.pack = p; loadPack(p); return p;
  }

  /* tokens: ['ph:lead', 'n:3', 'jy:김도윤'] (또는 {t:'n:3', gap:0.12}) */
  function narrSay(tokens, opts) {
    opts = opts || {};
    if (!commentary.enabled || !enabled) return 'off';
    if (!ctx) return 'noctx';
    var items = [], i, dg = opts.gap != null ? opts.gap : 0.055;
    for (i = 0; i < tokens.length; i++) {
      var tk = tokens[i];
      var gap = dg;
      if (tk && typeof tk === 'object') { gap = tk.gap != null ? tk.gap : dg; tk = tk.t; }
      items.push({ key: tokKey(String(tk)), gap: gap });
    }
    if (!items.length) return 'empty';
    var req = {
      id: ++narr.seqId, items: items, rate: opts.rate || 1, tag: opts.tag || null,
      at: Date.now(), expireAt: opts.expireAt || 0, interrupt: !!opts.interrupt, onDone: opts.onDone || null, onFail: opts.onFail || null
    };
    req.text = opts.text || seqText(items);
    if (narr.cur) {
      if (req.interrupt) stopSeq(false);
      else {
        if (narr.queue.length >= 3) return 'dropped';
        narr.queue.push(req); return 'queued';
      }
    }
    return startSeq(req) ? 'now' : 'expired';
  }

  function startSeq(req) {
    if (req.expireAt && Date.now() > req.expireAt) {
      narr.log.push({ dropped: req.tag || '', at: Math.round(Date.now()) });
      return false;
    }
    narr.cur = req; narr.curI = 0;
    commentary.currentKey = req.tag || ('seq' + req.id);
    stats.cues.push({
      tag: req.tag, pack: narr.pack, rate: req.rate,
      keys: req.items.map(function (x) { return x.key; }),
      at: Math.round((ctx ? ctx.currentTime : 0) * 100) / 100
    });
    if (req.tag) narr.played.push(req.tag);
    duck(true);
    playNextPart();
    return true;
  }

  function playNextPart() {
    var req = narr.cur; if (!req) return;
    if (narr.curI >= req.items.length) { finishSeq(); return; }
    var it = req.items[narr.curI];
    var pack = narr.pack;
    var rec = getEl(pack, it.key);
    if (!rec) { narr.curI++; return playNextPart(); }
    var el = rec.el, rate = req.rate || 1;
    try { el.pause(); } catch (e) {}
    try { el.currentTime = 0; } catch (e) {}
    try { el.playbackRate = rate; el.preservesPitch = true; el.mozPreservesPitch = true; el.webkitPreservesPitch = true; } catch (e) {}
    if (!rec.routed) { try { el.volume = enabled ? 1 : 0; } catch (e) {} }
    var buf = buffers['v_' + pack + '_' + it.key];
    var dur = (buf && buf.duration) ? buf.duration / rate : ((el.duration && isFinite(el.duration)) ? el.duration / rate : 1.4);
    commentary.currentEl = el;
    commentary.currentKey = req.tag || ('seq' + req.id);
    commentary.curEnd = (ctx ? ctx.currentTime : 0) + dur;
    commentary.log.push({ key: pack + ':' + it.key, rate: rate, at: Math.round((ctx ? ctx.currentTime : 0) * 100) / 100 });
    stats.voiceParts++;
    count('v:' + it.key);
    var done = false, wd = null;
    var firstPart = narr.curI === 0;
    /* 재생이 브라우저 정책(사용자 제스처 전) 등으로 막혔을 때 — 첫 클립이면 시퀀스를 무효 처리하고 onFail 로 알린다 */
    function failPart() {
      if (done || narr.cur !== req) return;
      done = true;
      clearTimeout(wd);
      if (firstPart && req.onFail) {
        var cb = req.onFail; req.onFail = null; req.onDone = null;
        narr.cur = null; narr.curI = 0;
        commentary.currentEl = null; commentary.currentKey = null; commentary.curEnd = 0;
        duck(false);
        try { cb({ blocked: true, tag: req.tag }); } catch (e) {}
        return;
      }
      narr.curI++;
      if (narr.curI >= req.items.length) { finishSeq(); return; }
      var g0 = it.gap || 0;
      if (g0 > 0) { narr.gapTimer = setTimeout(playNextPart, Math.round(g0 * 1000)); }
      else playNextPart();
    }
    function advance() {
      if (done || narr.cur !== req) return;
      done = true;
      clearTimeout(wd);
      narr.curI++;
      if (narr.curI >= req.items.length) { finishSeq(); return; }
      var g = it.gap || 0;
      if (g > 0) { narr.gapTimer = setTimeout(playNextPart, Math.round(g * 1000)); }
      else playNextPart();
    }
    el.onended = advance;
    el.onerror = advance;
    wd = setTimeout(advance, Math.max(450, Math.round(dur * 1000) + 800));
    try {
      var p = el.play();
      if (p && p.catch) p.catch(function () { failPart(); });
    } catch (e) { failPart(); }
  }

  function drainQueue() {
    while (narr.queue.length) {
      var nx = narr.queue.shift();
      if (nx.expireAt && Date.now() > nx.expireAt) { narr.log.push({ dropped: nx.tag || '', at: Math.round(Date.now()) }); continue; }
      narr.cur = null;
      if (startSeq(nx)) return;
    }
    narr.cur = null; narr.curI = 0;
    commentary.currentEl = null; commentary.currentKey = null; commentary.curEnd = 0;
    duck(false);
    maybeEndAfterResult();
  }
  function finishSeq() {
    if (narr.gapTimer) { clearTimeout(narr.gapTimer); narr.gapTimer = null; }
    var doneReq = narr.cur;
    narr.cur = null; narr.curI = 0;
    if (doneReq && doneReq.onDone) { var cb = doneReq.onDone; doneReq.onDone = null; doneReq.onFail = null; try { cb({ interrupted: false, tag: doneReq.tag }); } catch (e) {} }
    drainQueue();
    if (!narr.cur) maybeEndAfterResult();
  }
  function stopSeq(silent) {
    if (narr.gapTimer) { clearTimeout(narr.gapTimer); narr.gapTimer = null; }
    if (narr.cur) {
      var stopReq = narr.cur;
      narr.cur = null; narr.curI = 0;
      commentary.currentEl = null; commentary.currentKey = null; commentary.curEnd = 0;
      for (var id in narr.els) { try { narr.els[id].el.pause(); } catch (e) {} }
      if (stopReq.onDone) { var cb2 = stopReq.onDone; stopReq.onDone = null; try { cb2({ interrupted: true, tag: stopReq.tag }); } catch (e) {} }
      stopReq.onFail = null;
    }
    narr.queue.length = 0;
    if (!silent) { duck(false); maybeEndAfterResult(); }
  }
  /* 해설 시퀀스 예상 재생 길이(초) — 예시장 소개 창 길이 계산용 */
  function narrEstimate(tokens, opts) {
    opts = opts || {};
    var rate = opts.rate || 1, dg = opts.gap != null ? opts.gap : 0.055, tot = 0, i;
    for (i = 0; i < tokens.length; i++) {
      var tk = tokens[i], gap = dg;
      if (tk && typeof tk === 'object') { gap = tk.gap != null ? tk.gap : dg; tk = tk.t; }
      var key = tokKey(String(tk));
      var buf = buffers['v_' + narr.pack + '_' + key];
      var d = (buf && buf.duration) ? buf.duration : (key.charAt(0) === 'n' ? 0.85 : key.charAt(0) === 'j' ? 1.15 : 1.0);
      tot += d / rate + (i < tokens.length - 1 ? gap : 0);
    }
    return tot;
  }
  function stopVoice(silent) { stopSeq(silent); }

  function setCommentary(b) {
    commentary.enabled = !!b;
    if (!commentary.enabled) { stopSeq(false); }
  }
  function isCommentary() { return commentary.enabled; }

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
    wakeMaster();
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
    clearResultEnd();
    live.phase = 'paddock'; live.running = false; live.progress = 0;
    pdk.elapsed = 0; pdk.ambAt = 0.9;
    wakeMaster();
    stopVoice(true);
    startCrowd(c.currentTime + 0.05);
    setCrowdLevel(0.12, 0.25);
    if (pdk.timer) clearInterval(pdk.timer);
    pdk.timer = setInterval(paddockTick, 200);
    stats.paddockStarts++;
  }

  function paddockTick() {
    if (live.phase !== 'paddock' || !ctx) return;
    pdk.elapsed += 0.2;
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
      var at = t0 + 0.25 + Math.random() * 3.0;
      play(kd, at, kd === 'snort' ? 0.80 : 0.72, 0.93 + Math.random() * 0.16, (Math.random() - 0.5) * 1.3);
    }
    stats.neighs += n;
    if (!live.crowdSrc) startCrowd(t0 + 0.02);
    setCrowdLevel(0.17, 0.35, t0);
    stats.preStart++;
    narrSay(['ph:ready'], { rate: 1.0, tag: 'ready', interrupt: true, expireAt: Date.now() + 3200 });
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
    narrSay(['ph:start'], { rate: 1.05, tag: 'start', interrupt: true, expireAt: Date.now() + 2500 });
  }

  function raceUpdate(progress) {
    live.progress = clamp(progress || 0, 0, 1);
    if (!ctx) return;
    var now = ctx.currentTime;
    if (live.lastCrowdAt < 0 || now - live.lastCrowdAt > 0.09) {
      live.lastCrowdAt = now;
      setCrowdLevel(crowdLevel('racing', live.progress), 0.18);
    }
  }

  function firstFinish() {
    live.phase = 'finished'; live.running = false;
    if (live.timer) { clearInterval(live.timer); live.timer = null; }
    if (!ctx) return;
    play('shutter', ctx.currentTime + 0.005, 1.0, 1, 0); stats.shutter++; count('shutter');
    setCrowdLevel(crowdLevel('finished', 1), 0.1);
  }

  function replayStart() {
    live.phase = 'replay'; live.running = false;
    if (live.timer) { clearInterval(live.timer); live.timer = null; }
    clearResultEnd();
    if (!ctx) return;
    wakeMaster();
    /* 결과 확정 후 루프를 닫아 두었으니, 다시 보기에서는 관중 루프를 새로 켠다 */
    if (!live.crowdSrc) startCrowd(ctx.currentTime + 0.03);
    setCrowdLevel(crowdLevel('replay', 1), 0.25);
  }

  function replayFlash(gain) {
    if (!ctx || !enabled) return;
    var g = Math.round(clamp(gain == null ? 1 : gain, 0.2, 1) * 20) / 20;
    play('shutter', ctx.currentTime + 0.005, 0.5 + 0.5 * g, 1, 0); stats.shutter++; count('shutter');
  }

  function result(kind) {
    live.phase = 'result'; live.running = false;
    clearResultEnd();
    if (live.timer) { clearInterval(live.timer); live.timer = null; }
    if (pdk.timer) { clearInterval(pdk.timer); pdk.timer = null; }
    if (!ctx) return;
    wakeMaster();
    var now = ctx.currentTime;
    setCrowdLevel(crowdLevel('result', 1), 0.5);
    var r = narrSay(['ph:result'], { rate: 1.0, tag: 'result', expireAt: Date.now() + 4200 });
    var tail = 0.5;
    if (kind === 'win') { play('celebrate', now + 0.03, 0.95, 1, 0); stats.celebrate++; count('celebrate'); }
    else if (kind === 'lose') { ui('lose'); tail = 0.8; }
    else { play('celebrate', now + 0.03, 0.5, 1, 0); stats.celebrate++; count('celebrate'); }
    if (kind !== 'lose') tail = Math.max(tail, (buffers.celebrate ? buffers.celebrate.duration : 2.4) + 0.3);
    var narrDur = 0;
    var rbuf = buffers['v_' + narr.pack + '_p_result'];
    if (rbuf && rbuf.duration) narrDur = rbuf.duration / 1.0;
    live.resultEndAt = now + Math.max(tail, narrDur + 0.35);
    /* 마지막 해설이 나오지 않는 경우(해설 꺼짐·만료 등)에도 같은 시각에 무음 정리 */
    if (r !== 'now' && r !== 'queued') scheduleResultSilence(Math.max(0.05, live.resultEndAt - ctx.currentTime));
  }

  function reset() {
    clearResultEnd();
    live.running = false; live.phase = 'idle'; live.progress = 0;
    if (live.timer) { clearInterval(live.timer); live.timer = null; }
    if (pdk.timer) { clearInterval(pdk.timer); pdk.timer = null; }
    stopVoice();
    stopCrowd(0.12);
    commentary.played = {}; commentary.pending = null; commentary.log = []; stats.cues = [];
    narr.played = []; narr.log = [];
  }

  function state() {
    var vkeys = Object.keys(buffers).filter(function (k) { return k.indexOf('v_') === 0; });
    return {
      supported: !!(window.AudioContext || window.webkitAudioContext),
      ctxState: ctx ? ctx.state : null, unlocked: unlocked, enabled: enabled,
      loaded: loadedCount, loadErrors: loadErrors, bufferNames: Object.keys(buffers),
      phase: live.phase, running: live.running, strides: stats.strides, hoofHits: stats.hoofHits,
      plays: JSON.parse(JSON.stringify(stats.plays)), crowdActive: !!live.crowdSrc, roarActive: !!live.roarSrc,
      preStart: stats.preStart, bugle: stats.bugle, neighs: stats.neighs, walk: stats.walk, paddockStarts: stats.paddockStarts,
      silent: live.silent, ducked: live.ducked, paused: live.paused,
      masterGain: master ? Math.round(master.gain.value * 10000) / 10000 : null,
      sfxGain: sfxBus ? Math.round(sfxBus.gain.value * 10000) / 10000 : null,
      activeOneShots: live.oneShots.length, narrating: !!narr.cur,
      commentary: {
        enabled: commentary.enabled, current: commentary.currentKey, pending: narrationPending(),
        played: Object.keys(commentary.played),
        playedTags: narr.played.slice(-40),
        viaElement: !!commentary.currentEl,
        preservesPitch: commentary.currentEl ? commentary.currentEl.preservesPitch : null,
        playbackRate: commentary.currentEl ? commentary.currentEl.playbackRate : null
      },
      voice: {
        raceNo: narr.raceNo, pack: narr.pack, speaker: PACK_INFO[narr.pack].name, voice: PACK_INFO[narr.pack].voice,
        packLoaded: { m: !!narr.packLoaded.m, f: !!narr.packLoaded.f },
        packOk: narr.loaded, packErrors: narr.errors,
        decodedClips: vkeys.length, partsPlayed: stats.voiceParts,
        queue: narr.queue.length, current: narr.cur ? (narr.cur.tag || ('seq' + narr.cur.id)) : null,
        currentTokens: narr.cur ? narr.cur.items.map(function (x) { return x.key; }) : null,
        log: narr.log.slice(-40), seqLog: stats.cues.slice(-24)
      },
      cues: stats.cues.slice(), log: commentary.log.slice()
    };
  }
  function narrationPending() {
    if (!narr.queue.length) return null;
    return narr.queue[0].tag || 'queued';
  }
  /* 지금 나오는 해설 자막 텍스트 (app.js 해설 자막 바) */
  function nowText() {
    if (!narr.cur || !narr.cur.text) return null;
    return { speaker: PACK_INFO[narr.pack].name, text: narr.cur.text, tag: narr.cur.tag || null };
  }

  /* ============================================================
     오프라인 믹스 (미리보기 영상 오디오 트랙)
     tl = { duration, fps, frames:[{phase, ls}...], paddockEnd, preStartT, startT,
            finishT, replayT, podiumT:[..], resultT, pack:'m', voiceCues:[{t, tokens:[..], rate, gap}] }
     ============================================================ */
  function renderTimeline(tl) {
    var pack = tl.pack === 'f' ? 'f' : 'm';
    return Promise.all([preload(), loadPack(pack)]).then(function () {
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

      /* ---- v4 모듈형 해설: voiceCues = [{t, tokens, rate, gap}] ---- */
      var vcues = tl.voiceCues || [];
      var spans = [];
      for (var ci = 0; ci < vcues.length; ci++) {
        var cue = vcues[ci];
        var tcur = cue.t;
        var rate = cue.rate || 1, gap = cue.gap != null ? cue.gap : 0.055;
        for (var pi = 0; pi < cue.tokens.length; pi++) {
          var tk = cue.tokens[pi];
          var g2 = gap;
          if (tk && typeof tk === 'object') { g2 = tk.gap != null ? tk.gap : gap; tk = tk.t; }
          if (pi > 0) { /* gap added before current part */ }
          var key = tokKey(String(tk));
          var buf = buffers['v_' + pack + '_' + key];
          if (!buf) continue;
          var d = buf.duration / rate;
          if (tcur + d > dur) break;
          var vsrc = oc.createBufferSource(); vsrc.buffer = buf; vsrc.playbackRate.value = rate;
          var vg = oc.createGain(); vg.gain.value = 1.0;
          vsrc.connect(vg); vg.connect(ovoice);
          vsrc.start(tcur);
          spans.push({ key: key, t: Math.round(tcur * 1000) / 1000, end: Math.round((tcur + d) * 1000) / 1000 });
          tcur += d + (pi < cue.tokens.length - 1 ? g2 : 0);
        }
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
    preload: preload, loadPack: loadPack, setRace: setRace, setVoicePack: setVoicePack,
    narrSay: narrSay, narrEstimate: narrEstimate, isUnlocked: isUnlocked, isReady: isReady, nowText: nowText,
    unlock: unlock, setEnabled: setEnabled, isEnabled: isEnabled,
    ui: ui,
    paddockStart: paddockStart, paddockStop: paddockStop,
    preStart: preStart, raceStart: raceStart, raceUpdate: raceUpdate, firstFinish: firstFinish,
    replayStart: replayStart, replayFlash: replayFlash, result: result, reset: reset,
    settleResult: settleResult, stopAll: stopAll, pauseAll: pauseAll, resumeAll: resumeAll,
    setCommentary: setCommentary, isCommentary: isCommentary,
    state: state, renderTimeline: renderTimeline, FILES: FILES, CUE_AT: CUE_AT,
    PACK_INFO: PACK_INFO, V_KEYS: V_KEYS
  };
})();
