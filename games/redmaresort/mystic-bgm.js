/* ============================================================================
 * REDMA RESORT · 바카라 v13 — mystic-bgm.js
 *
 * 적토마(redmaslot) `0단계 — 미스틱 사이버 루프` 이식 모듈
 *   · 75 BPM · 12마디(38.4초) D 도리안 · Web Audio 실시간 합성(외부 음원 0)
 *   · 원본: enterpath1/redmaai-working games/redmaslot/app.js `var Bgm` 0단계
 *     (M_BEAT · M_CHORDS · mysticPlan · mysticPad · mysticBell · emitMystic ·
 *      makeIR · createStrip · STAGES[0] 수치)을 그대로 옮겼다 — 음색·화성·
 *      리버브(3초)·딜레이(점8분 0.6s · 2300Hz 컷 · fb 0.34 · out 0.30)·리듬
 *      패턴 수치 변경 0.
 *   · BaccaratAudio 의 AudioContext 를 공유한다. 자체 그래프
 *       strip.out → master(0.22, 1.5s 페이드인) → analyser → destination
 *     로 SFX 리미터/마스터와 독립적으로 재생된다.
 *   · start(fade) : 무한 루프 시작(페이드인) · stop(fade) : 페이드아웃 후 완전 정지
 * ========================================================================== */

export const MYSTIC_BGM = Object.freeze({
  id: 'mystic',
  label: '적토마 미스틱',
  sub: '75 BPM · 12마디 38.4초 · D 도리안 미스틱 사이버 루프',
  bpm: 75,
  beat: 0.8,
  bars: 12,
  stepsPerBar: 16,
  loopSec: 38.4,
  volume: 0.22,   // 은은한 배경 레벨 (0.20~0.24) — SFX·스퀴즈 소리를 덮지 않는 선
  fadeIn: 1.5,
  fadeOut: 0.25,
});

/* ============================================================
   적토마 0단계 — 미스틱 사이버 루프 (원본 그대로)
   ============================================================ */
var SPS = 16;                 /* 마디당 16스텝(16분음표) */

function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
function lcg(seed) {
  var s = ((seed + 1) * 2654435761) >>> 0;
  return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
/* exponentialRamp 안전 가드 — 0 이하·NaN 값, 과거 시각은 조용히 보정 */
function eRamp(param, value, time, ctx) {
  try {
    var v = Number(value);
    if (!isFinite(v) || v <= 0) v = 0.0001;
    var t = Number(time);
    if (!isFinite(t)) return;
    var now = ctx && isFinite(ctx.currentTime) ? ctx.currentTime : 0;
    if (t < now) t = now;
    param.exponentialRampToValueAtTime(v, t);
  } catch (e) {}
}

var M_BEAT = 0.8;             /* 75 BPM */
var M_BAR = M_BEAT * 4;       /* 3.2초 */
var M_CHORDS = [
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
var M_PLANS = {};
function mysticPlan(bar) {
  if (M_PLANS[bar]) return M_PLANS[bar];
  var ch = M_CHORDS[bar], pool = [], i, m;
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
  M_PLANS[bar] = out;
  return out;
}
function mysticPad(c, st, ch, t) {
  var dur = M_BAR + 1.7;
  var f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.7;
  f.frequency.setValueAtTime(600, t);
  f.frequency.linearRampToValueAtTime(1550, t + M_BAR * 0.55);
  f.frequency.linearRampToValueAtTime(720, t + dur);
  var g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.155, t + 1.25);
  g.gain.setValueAtTime(0.155, t + M_BAR - 0.35);
  eRamp(g.gain, 0.0005, t + dur, c);
  f.connect(g); g.connect(st.dry); g.connect(st.wetIn);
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
  bg.gain.setValueAtTime(0.26, t + M_BAR - 0.25);
  eRamp(bg.gain, 0.0005, t + M_BAR + 0.9, c);
  bg.connect(st.dry); bg.connect(st.wetIn);
  var b1 = c.createOscillator(); b1.type = 'sine'; b1.frequency.value = bf;
  var b2 = c.createOscillator(); b2.type = 'triangle'; b2.frequency.value = bf * 2;
  var b2g = c.createGain(); b2g.gain.value = 0.18;
  b1.connect(bg); b2.connect(b2g); b2g.connect(bg);
  b1.start(t); b2.start(t); b1.stop(t + M_BAR + 0.95); b2.stop(t + M_BAR + 0.95);
}
function mysticBell(c, st, midi, t, vel) {
  var fr = mtof(midi), v = 0.21 * vel;
  var o1 = c.createOscillator(); o1.type = 'sine'; o1.frequency.value = fr;
  var o2 = c.createOscillator(); o2.type = 'sine'; o2.frequency.value = fr * 2.01;
  var o3 = c.createOscillator(); o3.type = 'triangle'; o3.frequency.value = fr * 3.0;
  var g1 = c.createGain(); g1.gain.setValueAtTime(0.0001, t);
  eRamp(g1.gain, v, t + 0.012, c);
  eRamp(g1.gain, 0.0003, t + 2.0, c);
  var g2 = c.createGain(); g2.gain.setValueAtTime(0.0001, t);
  eRamp(g2.gain, v * 0.30, t + 0.01, c);
  eRamp(g2.gain, 0.0003, t + 0.85, c);
  var g3 = c.createGain(); g3.gain.setValueAtTime(0.0001, t);
  eRamp(g3.gain, v * 0.11, t + 0.008, c);
  eRamp(g3.gain, 0.0003, t + 0.38, c);
  o1.connect(g1); o2.connect(g2); o3.connect(g3);
  g1.connect(st.bellBus); g2.connect(st.bellBus); g3.connect(st.bellBus);
  o1.start(t); o2.start(t); o3.start(t);
  o1.stop(t + 2.05); o2.stop(t + 0.9); o3.stop(t + 0.42);
}
function emitMystic(c, st, def, bar, s, t) {
  if (s === 0) mysticPad(c, st, def.chords[bar], t);
  var plan = mysticPlan(bar);
  for (var i = 0; i < plan.length; i++) if (plan[i].s === s) mysticBell(c, st, plan[i].midi, t, plan[i].vel);
}

/* 적토마 STAGES[0] 정의 (수치 그대로) */
var MYSTIC_DEF = {
  id: 0, bpm: 75, beat: M_BEAT, bars: 12, chords: M_CHORDS, emit: emitMystic,
  wetGain: 0.52, dlyCut: 2300, dlyFb: 0.34, dlyOut: 0.30,
};
MYSTIC_DEF.s16 = MYSTIC_DEF.beat / 4;     /* 0.2초 */
MYSTIC_DEF.bar = MYSTIC_DEF.beat * 4;     /* 3.2초 */
MYSTIC_DEF.loopSec = MYSTIC_DEF.bar * MYSTIC_DEF.bars;   /* 38.4초 */

/* 신비로운 잔향 — 노이즈 감쇠 임펄스로 만든 3초 리버브 (원본 그대로) */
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
/* 채널 스트립 — 드라이 + 리버브 + 벨 에코(딜레이) (원본 그대로) */
function createStrip(c, outNode, ir) {
  var def = MYSTIC_DEF;
  var st = { def: def, plans: {}, retiring: false };
  st.out = c.createGain(); st.out.gain.value = 1; st.out.connect(outNode);
  st.dry = c.createGain(); st.dry.gain.value = 1; st.dry.connect(st.out);
  st.conv = c.createConvolver(); st.conv.buffer = ir;
  st.wetIn = c.createGain(); st.wetIn.gain.value = 1; st.wetIn.connect(st.conv);
  st.wet = c.createGain(); st.wet.gain.value = def.wetGain == null ? 0.52 : def.wetGain; st.conv.connect(st.wet); st.wet.connect(st.out);
  st.bellBus = c.createGain(); st.bellBus.gain.value = 1; st.bellBus.connect(st.dry); st.bellBus.connect(st.wetIn);
  /* 크리스탈 벨 에코 — 점8분 딜레이 + 피드백 + 저역 컷 */
  st.dly = c.createDelay(1.5); st.dly.delayTime.value = def.beat * 0.75;
  st.dlyLp = c.createBiquadFilter(); st.dlyLp.type = 'lowpass'; st.dlyLp.frequency.value = def.dlyCut || 2300;
  st.dlyFb = c.createGain(); st.dlyFb.gain.value = def.dlyFb == null ? 0.34 : def.dlyFb;
  st.dlyOut = c.createGain(); st.dlyOut.gain.value = def.dlyOut == null ? 0.30 : def.dlyOut;
  st.bellBus.connect(st.dly); st.dly.connect(st.dlyLp); st.dlyLp.connect(st.dlyFb); st.dlyFb.connect(st.dly);
  st.dlyLp.connect(st.dlyOut); st.dlyOut.connect(st.out); st.dlyOut.connect(st.wetIn);
  return st;
}
function disconnectStrip(st) {
  if (!st || st.dead) return;
  st.dead = true;
  var nodes = [st.out, st.dry, st.wetIn, st.conv, st.wet, st.bellBus, st.dly, st.dlyLp, st.dlyFb, st.dlyOut];
  for (var i = 0; i < nodes.length; i++) { try { if (nodes[i]) nodes[i].disconnect(); } catch (e) {} }
}

/* ============================================================================
 * MysticBgm — BaccaratAudio 가 소유한 AudioContext 위에서 재생/정지/상태
 * ========================================================================== */
export class MysticBgm {
  constructor({ volume = MYSTIC_BGM.volume } = {}) {
    this.volume = volume;
    this.ctx = null;
    this.master = null;
    this.masterCtx = null;
    this.duckGain = null;
    this.duckValue = 1;
    this.duckUntil = 0;
    this._duckTimer = null;
    this.analyser = null;
    this.ir = null;
    this.cur = null;
    this.timer = null;
    this.n16 = 0;
    this.nextT = 0;
    this.active = false;
    this._resumeN16 = 0;
    this._resetOnStart = true;
    this._stale = [];
    this.starts = 0;
    this.stops = 0;
    this.loopsDone = 0;
    this.scheduleCalls = 0;
    this.notes = 0;
  }

  /** BaccaratAudio.unlock() 이 만든 SFX AudioContext 를 공유한다. */
  attach(ctx) {
    if (!ctx || ctx === this.ctx) return;
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    this._killStale();
    if (this.cur) { disconnectStrip(this.cur); this.cur = null; }
    this.master = null; this.masterCtx = null; this.duckGain = null; this.duckValue = 1; this.duckUntil = 0; this.analyser = null; this.ir = null; this.ctx = ctx;
  }

  isAttached() { return !!(this.ctx && this.ctx.state !== 'closed'); }

  _build(c) {
    this.master = c.createGain();
    this.master.gain.value = 0.0001;
    this.duckGain = c.createGain();
    this.duckGain.gain.value = 1;
    this.analyser = c.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0;
    this.master.connect(this.duckGain);
    this.duckGain.connect(this.analyser);
    this.analyser.connect(c.destination);
    this.ir = makeIR(c);
    this._meterBuf = new Float32Array(this.analyser.fftSize);
  }

  /** v13 — 내추럴 승리 음성/팡파레 동안 BGM을 잠시 mul배(0.5)로 덕킹한 뒤 복귀. */
  duck(mul, sec) {
    var c = this.ctx;
    if (!c || !this.duckGain) return;
    var m = Math.max(0.05, Math.min(1, Number(mul) || 0.5));
    var dur = Math.max(0.2, Number(sec) || 1.5);
    var now = c.currentTime;
    try {
      var g = this.duckGain.gain;
      g.cancelScheduledValues(now);
      g.setValueAtTime(Math.max(0.001, Number(g.value) || 0.001), now);
      g.linearRampToValueAtTime(m, now + 0.12);
      g.setValueAtTime(m, now + dur);
      g.linearRampToValueAtTime(1, now + dur + 0.5);
    } catch (e) {}
    this.duckValue = m;
    this.duckUntil = (typeof performance !== 'undefined' ? performance.now() : Date.now()) + (dur + 0.55) * 1000;
    var self = this;
    clearTimeout(this._duckTimer);
    this._duckTimer = setTimeout(function () { self.duckValue = 1; }, (dur + 0.55) * 1000);
  }

  unduck() {
    var c = this.ctx;
    if (!c || !this.duckGain) return;
    var now = c.currentTime;
    try {
      var g = this.duckGain.gain;
      g.cancelScheduledValues(now);
      g.setValueAtTime(Math.max(0.001, Number(g.value) || 0.001), now);
      g.linearRampToValueAtTime(1, now + 0.45);
    } catch (e) {}
    this.duckValue = 1;
    this.duckUntil = 0;
    clearTimeout(this._duckTimer);
  }

  _killStale() {
    for (var i = 0; i < this._stale.length; i++) disconnectStrip(this._stale[i].st);
    this._stale.length = 0;
  }
  _retireStrip(st, sec) {
    if (!st || st.retiring) return;
    st.retiring = true;
    var self = this;
    var ms = Math.round(Math.max(0, sec) * 1000) + 140;
    var rec = { st: st };
    this._stale.push(rec);
    setTimeout(function () {
      disconnectStrip(st);
      var i = self._stale.indexOf(rec);
      if (i >= 0) self._stale.splice(i, 1);
    }, ms);
  }

  schedule() {
    var c = this.ctx; if (!c || !this.active || !this.cur || this.cur.retiring) return;
    var st = this.cur, def = st.def;
    var now = c.currentTime;
    if (!isFinite(this.nextT) || this.nextT < now - 0.08) this.nextT = now + 0.06;
    var horizon = now + 0.32;
    var guard = 0;
    this.scheduleCalls++;
    while (this.nextT < horizon && guard++ < 64) {
      var bar = Math.floor(this.n16 / SPS) % def.bars;
      var s = this.n16 % SPS;
      try { def.emit(c, st, def, bar, s, this.nextT); } catch (e) {}
      this.notes++;
      this.n16++;
      this.nextT += def.s16;
      if (!isFinite(this.nextT)) { this.nextT = now + 0.06; this.n16 = 0; }
      if (this.n16 > 0 && this.n16 % (SPS * def.bars) === 0) this.loopsDone++;
    }
  }

  /** 무한 루프 시작 · fadeSec 동안 master 0 → volume 페이드인. (이미 켜져 있으면 그대로 둔다 — 페이드 재시작 0) */
  start(fadeSec) {
    var c = this.ctx;
    if (!c || c.state === 'closed') return false;
    if (c.state === 'suspended') { try { c.resume().catch(function () {}); } catch (e) {} }
    if (this.active && this.cur && !this.cur.retiring) return true;
    if (!this.master || this.masterCtx !== c) { this._build(c); this.masterCtx = c; }
    if (this.duckGain && (typeof performance !== 'undefined' ? performance.now() : Date.now()) >= this.duckUntil) {
      try { this.duckGain.gain.cancelScheduledValues(0); this.duckGain.gain.setValueAtTime(1, c.currentTime); } catch (e) {}
      this.duckValue = 1;
    }
    var fade = Math.max(0.02, Number(fadeSec) || MYSTIC_BGM.fadeIn);
    this._killStale();
    var now = c.currentTime;
    if (!this.cur || this.cur.retiring) {
      this.cur = createStrip(c, this.master, this.ir);
      if (this._resetOnStart) { this.n16 = 0; this._resetOnStart = false; }
      else this.n16 = this._resumeN16;
    }
    this.active = true;
    try {
      var from = Math.max(0.0001, Number(this.master.gain.value) || 0.0001);
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setValueAtTime(from, now);
      this.master.gain.linearRampToValueAtTime(Math.max(0.0001, this.volume), now + fade);
    } catch (e) {}
    this.nextT = now + 0.12;
    if (this.timer) clearInterval(this.timer);
    var self = this;
    this.timer = setInterval(function () { self.schedule(); }, 60);
    this.schedule();
    this.starts++;
    return true;
  }

  /** 페이드아웃 후 완전 정지. reset=true 면 다음 start 는 처음(0마디)부터. */
  stop(fadeSec, { reset = false } = {}) {
    this.active = false;
    this._resumeN16 = this.n16;
    if (reset) { this._resetOnStart = true; this._resumeN16 = 0; }
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    var c = this.ctx;
    var fade = Math.max(0.02, Number(fadeSec) || MYSTIC_BGM.fadeOut);
    this.stops++;
    if (!c || c.state === 'closed' || !this.master) {
      if (this.cur) { disconnectStrip(this.cur); this.cur = null; }
      return;
    }
    var now = c.currentTime;
    try {
      var from = Math.max(0.0001, Number(this.master.gain.value) || 0.0001);
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setValueAtTime(from, now);
      this.master.gain.linearRampToValueAtTime(0.0001, now + fade);
    } catch (e) {}
    if (this.cur) { this._retireStrip(this.cur, fade); this.cur = null; }
  }

  /** 현재 출력 레벨 실측 (master 뒤 AnalyserNode). */
  meter() {
    var a = this.analyser;
    if (!a || !this.ctx || this.ctx.state === 'closed') return { rms: 0, peak: 0 };
    var arr = this._meterBuf || (this._meterBuf = new Float32Array(a.fftSize));
    try { a.getFloatTimeDomainData(arr); } catch (e) { return { rms: 0, peak: 0 }; }
    var s = 0, pk = 0;
    for (var i = 0; i < arr.length; i++) { var x = arr[i]; s += x * x; var ax = x < 0 ? -x : x; if (ax > pk) pk = ax; }
    return { rms: +Math.sqrt(s / arr.length).toFixed(6), peak: +pk.toFixed(5) };
  }

  getState() {
    var c = this.ctx;
    var ctxState = c ? c.state : 'none';
    var live = !!(this.cur && !this.cur.dead && !this.cur.retiring);
    var playing = !!(this.active && ctxState === 'running' && live);
    var def = MYSTIC_DEF;
    return {
      engine: 'mystic-synth',
      active: !!this.active,
      running: playing,
      playing: playing,
      ctxState: ctxState,
      attached: !!(c && c.state !== 'closed'),
      volume: this.master ? +Number(this.master.gain.value).toFixed(4) : 0,
      targetVolume: this.volume,
      duck: this.duckGain ? +Number(this.duckGain.gain.value).toFixed(4) : 1,
      duckTarget: this.duckValue,
      n16: this.n16,
      bar: Math.floor(this.n16 / SPS) % def.bars,
      step: this.n16 % SPS,
      posSec: +((this.n16 % (SPS * def.bars)) * def.s16).toFixed(2),
      loopIndex: Math.floor(this.n16 / (SPS * def.bars)),
      loopsDone: this.loopsDone,
      bpm: def.bpm,
      bars: def.bars,
      stepsPerBar: SPS,
      beat: def.beat,
      barSec: +def.bar.toFixed(3),
      loopSec: +def.loopSec.toFixed(3),
      chords: def.chords.length,
      wetGain: def.wetGain,
      dlySec: +(def.beat * 0.75).toFixed(3),
      dlyCut: def.dlyCut,
      dlyFb: def.dlyFb,
      dlyOut: def.dlyOut,
      starts: this.starts,
      stops: this.stops,
      notes: this.notes,
      meter: this.meter(),
    };
  }

  /** 검증용 오프라인 렌더 — 원본 redmaslot Bgm.renderOffline(0, …) 와 같은 통계. */
  renderOffline(seconds, sr) {
    var OAC = (typeof window !== 'undefined') && (window.OfflineAudioContext || window.webkitOfflineAudioContext);
    if (!OAC) return Promise.reject(new Error('OfflineAudioContext unavailable'));
    var def = MYSTIC_DEF;
    var rate = sr || 44100;
    var dur = Math.max(1, seconds || 8);
    var oc = new OAC(2, Math.ceil(rate * dur), rate);
    var out = oc.createGain(); out.gain.value = 1; out.connect(oc.destination);
    var ir = makeIR(oc);
    var st = createStrip(oc, out, ir);
    var steps = Math.floor(dur / def.s16);
    for (var i = 0; i < steps; i++) {
      def.emit(oc, st, def, Math.floor(i / SPS) % def.bars, i % SPS, i * def.s16 + 0.03);
    }
    return oc.startRendering().then(function (buf) {
      var L = buf.getChannelData(0), R = buf.getChannelData(1), n = L.length;
      var peak = 0, sum = 0, dc = 0, maxDelta = 0, zc = 0, prev = 0, nan = 0, clipped = 0;
      var lp = 0, sa = 1 - Math.exp(-2 * Math.PI * 150 / rate), lowSum = 0;
      var hop = Math.max(1, Math.round(rate * 0.01)), env = [], es = 0, ec = 0;
      for (var i2 = 0; i2 < n; i2++) {
        var x = (L[i2] + R[i2]) * 0.5, y = (L[i2] - R[i2]) * 0.5;
        if (!isFinite(x) || !isFinite(y)) { nan++; continue; }
        var a = Math.max(Math.abs(L[i2]), Math.abs(R[i2]));
        if (a > peak) peak = a;
        if (a >= 0.999) clipped++;
        sum += x * x; dc += x;
        var d = Math.abs(x - prev); if (d > maxDelta) maxDelta = d;
        if ((x >= 0) !== (prev >= 0)) zc++;
        prev = x;
        lp += sa * (x - lp); lowSum += lp * lp;
        es += x * x; ec++;
        if (ec >= hop) { env.push(Math.sqrt(es / ec)); es = 0; ec = 0; }
      }
      var rms = Math.sqrt(sum / n);
      return {
        stage: 0, bpm: def.bpm, bars: def.bars, loopSec: def.loopSec, seconds: dur,
        peak: peak, rms: rms, crest: rms > 0 ? peak / rms : 0, maxDelta: maxDelta,
        zcr: zc / dur, lowRatio: rms > 0 ? Math.sqrt(lowSum / n) / rms : 0,
        dc: dc / n, nan: nan, clipped: clipped, env: env,
      };
    });
  }
}

export default MysticBgm;
