/* ============================================================================
 * REDMA RESORT · 바카라 v13 — audio.js
 * One clean Web Audio API graph for the SFX, plus the BGM bed.
 *
 *   [voices] → busGain → lowpass(safety) → compressor(limiter) → masterGain → out
 *
 *  · Lazy unlock on the first user gesture (AudioContext is created on demand).
 *  · Single shared noise buffer generated once.
 *  · Every voice has a soft attack/decay envelope and low peak gain, routed
 *    through a compressor so overlapping sounds never clip.
 *  · Mute toggle persisted in localStorage (`redmaresort_baccarat_muted`).
 *
 * v13 — BGM track: 적토마 0단계 '미스틱 사이버 루프' (mystic-bgm.js) is the new
 * default bed (75 BPM · 12 bars · 38.4 s D dorian, live Web Audio synthesis, the
 * exact sound of redmaslot stage 0). It shares this AudioContext, runs its own
 * master (0.22) → analyser → destination, and fades in 1.5 s on the live table.
 *  · The v12 Velvet Noir MP3 (<audio id="bgmAudio">) stays as the second track.
 *  · Plays ONLY on the live table (`setBgmZone('live')`); waits while the
 *    opening film is on (`setBgmZone('intro')`), so the two never overlap.
 *  · Follows the top-bar 🔊 mute (fade out → fully stopped, fade back in),
 *    menu BGM on/off (`redmaresort_bgm_v1`) and menu track choice
 *    (`redmaresort_bgm_track_v1` = 'mystic' default | 'velvet').
 * ========================================================================== */

import { MysticBgm, MYSTIC_BGM } from './mystic-bgm.js?v=27';

const MUTE_KEY = 'redmaresort_baccarat_muted';
const BGM_KEY = 'redmaresort_bgm_v1';
const BGM_TRACK_KEY = 'redmaresort_bgm_track_v1';
export const BGM_VOLUME = 0.24; // 벨벳 느와르 배경 레벨 (0.22–0.28) — SFX를 덮지 않는 선
export const MYSTIC_VOLUME = MYSTIC_BGM.volume; // 0.22 — 적토마 미스틱 배경 레벨
export const BGM_FADE_IN = 1.5; // s
export const BGM_FADE_OUT = 0.25; // s
export const BGM_TRACKS = [
  { id: 'mystic', label: '적토마 미스틱', sub: '기본 · 75 BPM · 12마디 38.4초 미스틱 사이버 루프' },
  { id: 'velvet', label: '벨벳 느와르 재즈', sub: '72 BPM · 147초 앰비언트 재즈' },
];
/* v13 — 내추럴 승리 음성 ("내추럴! 플레이어 윈!" / "내추럴! 뱅커 윈!")
   + 짧은 축하 팡파레(Web Audio 합성, ~2.0초) — 목소리를 덮지 않는 배경 레벨 */
export const NATURAL_VOICE = {
  player: { src: 'assets/natural-player-win.mp3', gain: 0.95 },
  banker: { src: 'assets/natural-banker-win.mp3', gain: 0.95 },
};
export const NATURAL_FANFARE = {
  volume: 0.21,     // master(0.9) 통과 → 실효 ~0.19 (0.18~0.22) — 목소리(~0.85)를 덮지 않는 선
  durSec: 2.05,     // 약 2초 팡파레/차임
  duckMul: 0.5,     // 재생 중 BGM은 잠시 0.5배로 덕킹
  duckHoldMs: 1500,
};
/* v23 — JACKPOT MISSION ×10 : 확정 말 울음(1번 · "이이잉-!") + Web Audio 합성 전기 지지직 스파크 */
export const JACKPOT_NEIGH = {
  src: 'assets/jackpot-horse-neigh.mp3',
  gain: 0.92,        // master(0.9) 통과 → 실효 ~0.83
  duckMul: 0.5,
  duckHoldMs: 1700,
};
export const JACKPOT_SPARK = {
  durSec: 1.5,       // 등장 순간의 은은한 전기 지지직(1.5초)
  humPeak: 0.04,
  cracklePeak: 0.075,
};
/* v25 — REDMA JACKPOT MISSION ×10 이벤트 BGM (stage4-green.mp3 · 37.26 s 루프 · 1,492,900 B)
   이벤트 시작 → 평상시 mystic-bgm 0.4 s 페이드아웃 → 이벤트 BGM 0.4 s 페이드인 (loop · volume 0.28 · master 경유 → 🔊 음소거 연동)
   그 판 정산 / 슈 셔플 → 이벤트 BGM 0.8 s 페이드아웃 정지 + 평상시 mystic-bgm 0.8 s 페이드인 복귀 */
export const EVENT_BGM = {
  src: 'assets/jackpot-event-bgm.mp3?v=27',
  volume: 0.28,      // master(0.9) 통과 → 실효 ~0.25 — 말 울음(0.92)이 또렷하게 위에 겹치는 선
  fadeIn: 0.4,       // s — 이벤트 시작 페이드 인 (+ 평상시 BGM 페이드 아웃)
  fadeOut: 0.8,      // s — 정산/셔플 시 페이드 아웃
  returnFade: 0.8,   // s — 평상시 mystic-bgm 복귀 페이드 인
  duckMul: 0.5,      // 말 울음·내추럴 팡파레 동안 잠시 0.5배
  duckHoldMs: 1700,
};
export function normalizeBgmTrack(id) {
  return id === 'velvet' ? 'velvet' : 'mystic';
}

export class BaccaratAudio {
  constructor({ storage = null, bgm = null } = {}) {
    this.storage = storage;
    this.ctx = null;
    this.master = null;
    this.limiter = null;
    this.bus = null;
    this.noiseBuffer = null;
    this.muted = false;
    try {
      this.muted = this.storage ? this.storage.getItem(MUTE_KEY) === '1' : false;
    } catch (_e) {
      this.muted = false;
    }
    // v12/v13 — ambient BGM bed
    this.bgm = null;
    this.bgmZone = 'intro'; // 'intro' = opening film (BGM waits) · 'live' = table (BGM plays)
    this.bgmEnabled = true;
    try {
      this.bgmEnabled = this.storage ? this.storage.getItem(BGM_KEY) !== '0' : true;
    } catch (_e) {
      this.bgmEnabled = true;
    }
    // v13 — track choice (default: 적토마 미스틱)
    this.bgmTrack = 'mystic';
    try {
      this.bgmTrack = this.storage ? normalizeBgmTrack(this.storage.getItem(BGM_TRACK_KEY)) : 'mystic';
    } catch (_e) {
      this.bgmTrack = 'mystic';
    }
    this.mystic = new MysticBgm({ volume: MYSTIC_VOLUME });
    this._bgmFadeTimer = null;
    this._bgmGestureBound = false;
    // v13 — natural win voice (Web Audio buffers, routed through this.master so 🔊 mute applies)
    this.voiceBuffers = {};
    this.voicePromise = {};
    this.voiceSource = null;
    this.voiceGain = null;
    this.voicePlaying = null;
    this.voicePlays = { player: 0, banker: 0 };
    this.voiceMutedBlocked = 0;
    this.fanfareGain = null;
    this.fanfarePlaying = false;
    this.fanfarePlays = 0;
    this.fanfareTimer = null;
    this.bgmDuck = 1;
    this._duckTimer = null;
    // v23 — JACKPOT MISSION audio (horse neigh buffer + synthesized electric spark)
    this.neighBuffer = null;
    this.neighPromise = null;
    this.neighSource = null;
    this.neighGain = null;
    this.jackpot = {
      neighPlays: 0,
      neighBlocked: 0,
      neighPlaying: false,
      sparkPlays: 0,
      sparkBlocked: 0,
      lastEvent: null,
    };
    // v25 — REDMA JACKPOT MISSION ×10 이벤트 BGM (loop · Web Audio buffer → master → 🔊 음소거 연동)
    this.eventBgm = {
      buffer: null,
      promise: null,
      source: null,
      gain: null,
      wanted: false,      // 이벤트 진행 중 (정산/셔플 전까지)
      playing: false,
      pendingStart: false,
      plays: 0,
      blocked: 0,
      starts: 0,
      stops: 0,
      _stopTimer: null,
      lastEvent: null,
    };
    if (bgm) this.attachBgm(bgm);
  }

  isMuted() {
    return this.muted;
  }

  setMuted(m) {
    this.muted = !!m;
    try {
      if (this.storage) this.storage.setItem(MUTE_KEY, this.muted ? '1' : '0');
    } catch (_e) {
      /* ignore */
    }
    if (this.master && this.ctx) {
      const t = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.9, t, 0.02);
    }
    if (this.muted) this.stopVoice();
    if (this.muted) this._stopNeighSource();
    this._syncBgm();
  }

  /* ------------------------------------------------- v13 natural voice ---- */
  _loadVoice(kind, ctx = this.ctx) {
    const cfg = NATURAL_VOICE[kind];
    if (!cfg || !ctx || ctx.state === 'closed') return null;
    if (this.voiceBuffers[kind]) return Promise.resolve(this.voiceBuffers[kind]);
    if (this.voicePromise[kind]) return this.voicePromise[kind];
    const p = fetch(cfg.src)
      .then((r) => { if (!r.ok) throw new Error('http ' + r.status); return r.arrayBuffer(); })
      .then((ab) => new Promise((res, rej) => {
        try {
          const pr = ctx.decodeAudioData(ab, (b) => res(b), (e) => rej(e || new Error('decode')));
          if (pr && pr.then) pr.then(res, rej);
        } catch (e) { rej(e); }
      }))
      .then((buf) => {
        if (this.ctx === ctx) this.voiceBuffers[kind] = buf;
        delete this.voicePromise[kind];
        return buf;
      }, (err) => { delete this.voicePromise[kind]; throw err; });
    this.voicePromise[kind] = p;
    return p;
  }

  /** v13 — play "내추럴! 플레이어/뱅커 윈!" + short congratulatory fanfare (muted → blocked · mute mid-play → stopped). */
  playNaturalWin(winner) {
    const kind = winner === 'banker' ? 'banker' : 'player';
    if (this.muted) { this.voiceMutedBlocked++; return false; }
    if (!this.unlock()) return false;
    const ctx = this.ctx;
    if (!ctx || ctx.state === 'closed') return false;
    const start = (buf) => {
      if (!buf || this.muted || !this.master || this.ctx !== ctx) return false;
      this._stopVoiceSource();
      try {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const g = ctx.createGain();
        g.gain.value = NATURAL_VOICE[kind].gain;
        src.connect(g); g.connect(this.master);
        src.onended = () => { if (this.voiceSource === src) { this.voiceSource = null; this.voiceGain = null; this.voicePlaying = null; } };
        src.start();
        this.voiceSource = src;
        this.voiceGain = g;
        this.voicePlaying = kind;
        this.voicePlays[kind] = (this.voicePlays[kind] || 0) + 1;
        return true;
      } catch (_e) { return false; }
    };
    // the short fanfare + BGM duck start together with the voice
    this.playNaturalFanfare(kind);
    this.duckBgm(NATURAL_FANFARE.duckMul, NATURAL_FANFARE.duckHoldMs);
    if (this.voiceBuffers[kind]) return start(this.voiceBuffers[kind]);
    this._loadVoice(kind, ctx).then(start).catch(() => {});
    return true;
  }

  /** v13 — 짧은 축하 팡파레/차임 (Web Audio 합성, ~2.0초). master를 통해 🔊 음소거에 그대로 연동. */
  playNaturalFanfare(winner = 'player') {
    if (this.muted) return false;
    const ctx = this.ctx;
    if (!ctx || ctx.state === 'closed' || !this.master) return false;
    this.stopFanfare();
    const t0 = ctx.currentTime + 0.02;
    const out = ctx.createGain();
    out.gain.value = NATURAL_FANFARE.volume;
    out.connect(this.master);
    this.fanfareGain = out;
    this.fanfarePlaying = true;
    this.fanfarePlays += 1;
    const bright = winner === 'banker' ? 1.06 : 1; // player D major · banker a hair brighter
    const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12) * bright;
    const bell = (midi, when, dur, vol, type = 'sine') => {
      try {
        const fr = mtof(midi);
        const o1 = ctx.createOscillator(); o1.type = type; o1.frequency.value = fr;
        const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = fr * 2.01;
        const o3 = ctx.createOscillator(); o3.type = 'triangle'; o3.frequency.value = fr * 3.0;
        const g1 = ctx.createGain(); g1.gain.setValueAtTime(0.0001, when); g1.gain.linearRampToValueAtTime(vol, when + 0.014); g1.gain.exponentialRampToValueAtTime(0.0003, when + dur);
        const g2 = ctx.createGain(); g2.gain.setValueAtTime(0.0001, when); g2.gain.linearRampToValueAtTime(vol * 0.28, when + 0.012); g2.gain.exponentialRampToValueAtTime(0.0003, when + dur * 0.5);
        const g3 = ctx.createGain(); g3.gain.setValueAtTime(0.0001, when); g3.gain.linearRampToValueAtTime(vol * 0.1, when + 0.01); g3.gain.exponentialRampToValueAtTime(0.0003, when + dur * 0.28);
        o1.connect(g1); o2.connect(g2); o3.connect(g3); g1.connect(out); g2.connect(out); g3.connect(out);
        o1.start(when); o2.start(when); o3.start(when);
        o1.stop(when + dur + 0.05); o2.stop(when + dur * 0.52 + 0.05); o3.stop(when + dur * 0.3 + 0.05);
      } catch (_e) { /* ignore */ }
    };
    const brass = (midi, when, dur, vol) => {
      try {
        const fr = mtof(midi);
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.8;
        f.frequency.setValueAtTime(520, when);
        f.frequency.linearRampToValueAtTime(2300, when + 0.16);
        f.frequency.linearRampToValueAtTime(900, when + dur);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, when);
        g.gain.linearRampToValueAtTime(vol, when + 0.07);
        g.gain.linearRampToValueAtTime(vol * 0.72, when + dur * 0.55);
        g.gain.exponentialRampToValueAtTime(0.0003, when + dur + 0.18);
        f.connect(g); g.connect(out);
        const specs = [[-7, 0.42], [6, 0.42], [0, 0.36]];
        for (const [det, lv] of specs) {
          const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr;
          o.detune.value = det;
          const og = ctx.createGain(); og.gain.value = lv;
          o.connect(og); og.connect(f);
          o.start(when); o.stop(when + dur + 0.22);
        }
      } catch (_e) { /* ignore */ }
    };
    // 1) rising bell arpeggio — D5 F#5 A5 D6 (bright, quick)
    const arp = [74, 78, 81, 86];
    arp.forEach((m, i) => bell(m, t0 + i * 0.105, 0.62, 0.5));
    // 2) warm brass swell under it — D4 A4 D5 F#5
    [62, 69, 74, 78].forEach((m, i) => brass(m, t0 + 0.06 + i * 0.02, 1.42, 0.14));
    // 3) peak sparkle cluster — D6 A6 F#7 + high shimmer notes
    bell(86, t0 + 0.52, 1.15, 0.55);
    bell(93, t0 + 0.56, 1.05, 0.42);
    bell(102, t0 + 0.6, 0.85, 0.3);
    [98, 102, 105, 110].forEach((m, i) => bell(m, t0 + 0.78 + i * 0.09, 0.5, 0.16, 'triangle'));
    // 4) closing warm chord — D4 A4 D5
    [62, 69, 74].forEach((m, i) => brass(m, t0 + 0.92 + i * 0.018, 0.95, 0.1));
    this.fanfareTimer = setTimeout(() => {
      this.fanfarePlaying = false;
      this.fanfareTimer = null;
      try { out.disconnect(); } catch (_e) { /* ignore */ }
      if (this.fanfareGain === out) this.fanfareGain = null;
    }, 2300);
    return true;
  }

  /** v26 — PAIR / TIE 적중 축하 차임 (Web Audio 합성, ~1.1초) — master 경유 🔊 음소거 연동. */
  playSideHitChime(kind = 'pair') {
    if (this.muted) return false;
    if (!this.unlock()) return false;
    const ctx = this.ctx;
    if (!ctx || ctx.state === 'closed' || !this.master) return false;
    if (!this.sideHit) this.sideHit = { plays: { pair: 0, tie: 0 }, last: null };
    const t0 = ctx.currentTime + 0.012;
    const out = ctx.createGain();
    out.gain.value = kind === 'tie' ? 0.5 : 0.56;
    out.connect(this.master);
    const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
    const bell = (midi, when, dur, vol, type = 'sine') => {
      try {
        const fr = mtof(midi);
        const o1 = ctx.createOscillator(); o1.type = type; o1.frequency.value = fr;
        const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = fr * 2.01;
        const g1 = ctx.createGain(); g1.gain.setValueAtTime(0.0001, when); g1.gain.linearRampToValueAtTime(vol, when + 0.01); g1.gain.exponentialRampToValueAtTime(0.0003, when + dur);
        const g2 = ctx.createGain(); g2.gain.setValueAtTime(0.0001, when); g2.gain.linearRampToValueAtTime(vol * 0.24, when + 0.009); g2.gain.exponentialRampToValueAtTime(0.0003, when + dur * 0.5);
        o1.connect(g1); o2.connect(g2); g1.connect(out); g2.connect(out);
        o1.start(when); o2.start(when);
        o1.stop(when + dur + 0.05); o2.stop(when + dur * 0.52 + 0.05);
      } catch (_e) { /* ignore */ }
    };
    if (kind === 'tie') {
      // 에메랄드 차임 — E5 G#5 B5 E6 상승 + 반짝이는 고음
      [76, 80, 83, 88].forEach((m, i) => bell(m, t0 + i * 0.072, 0.44, 0.4, 'sine'));
      bell(95, t0 + 0.3, 0.5, 0.2, 'triangle');
      bell(100, t0 + 0.36, 0.42, 0.15, 'triangle');
    } else {
      // 골드 차임 — D6 F#6 A6 D7 빠른 아르페지오 + 반짝임
      [86, 90, 93, 98].forEach((m, i) => bell(m, t0 + i * 0.062, 0.4, 0.4, 'sine'));
      bell(105, t0 + 0.27, 0.46, 0.19, 'triangle');
    }
    this.sideHit.plays[kind] = (this.sideHit.plays[kind] || 0) + 1;
    this.sideHit.last = kind;
    setTimeout(() => {
      try { out.disconnect(); } catch (_e) { /* ignore */ }
    }, 1500);
    return true;
  }

  getSideHitState() {
    if (!this.sideHit) return { plays: { pair: 0, tie: 0 }, last: null };
    return { plays: { ...this.sideHit.plays }, last: this.sideHit.last };
  }

  stopFanfare() {
    if (this.fanfareTimer) { clearTimeout(this.fanfareTimer); this.fanfareTimer = null; }
    const g = this.fanfareGain;
    this.fanfareGain = null;
    this.fanfarePlaying = false;
    if (g && this.ctx && this.ctx.state !== 'closed') {
      try {
        const t = this.ctx.currentTime;
        g.gain.cancelScheduledValues(t);
        g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), t);
        g.gain.linearRampToValueAtTime(0.0001, t + 0.06);
      } catch (_e) { /* ignore */ }
      const node = g;
      setTimeout(() => { try { node.disconnect(); } catch (_e) { /* ignore */ } }, 140);
    }
  }

  /** v13 — 내추럴 승리 음성/팡파레·말 울음 동안 BGM을 잠시 mul배(0.5)로 덕킹한 뒤 복귀. */
  duckBgm(mul = 0.5, holdMs = 1500) {
    const m = Math.max(0.1, Math.min(1, Number(mul) || 0.5));
    this.bgmDuck = m;
    if (this.eventBgm.playing && this.eventBgm.gain && this.ctx) {
      // v25 — 이벤트 BGM 재생 중이면 그쪽을 살짝 덕킹한다 (말 울음이 위에 또렷하게)
      try {
        const now = this.ctx.currentTime;
        const g = this.eventBgm.gain.gain;
        g.cancelScheduledValues(now);
        g.setValueAtTime(Math.max(0.0001, Number(g.value) || 0.0001), now);
        g.linearRampToValueAtTime(Math.max(0.0001, EVENT_BGM.volume * m), now + 0.12);
        g.setValueAtTime(Math.max(0.0001, EVENT_BGM.volume * m), now + holdMs / 1000);
        g.linearRampToValueAtTime(EVENT_BGM.volume, now + holdMs / 1000 + 0.45);
      } catch (_e) { /* ignore */ }
    } else if (this.bgmTrack === 'mystic' && this.mystic) {
      this.mystic.duck(m, holdMs / 1000);
    } else if (this.bgm && !this.bgm.paused) {
      this._fadeBgmTo(BGM_VOLUME * m, 0.12);
    }
    if (this._duckTimer) clearTimeout(this._duckTimer);
    this._duckTimer = setTimeout(() => {
      this._duckTimer = null;
      this.bgmDuck = 1;
      if (this.eventBgm.playing && this.eventBgm.gain && this.ctx) {
        try {
          const now = this.ctx.currentTime;
          const g = this.eventBgm.gain.gain;
          g.cancelScheduledValues(now);
          g.setValueAtTime(Math.max(0.0001, Number(g.value) || 0.0001), now);
          g.linearRampToValueAtTime(EVENT_BGM.volume, now + 0.45);
        } catch (_e) { /* ignore */ }
      } else if (this.bgmTrack === 'mystic' && this.mystic) this.mystic.unduck();
      else if (this.bgm && !this.bgm.paused && this._bgmWanted()) this._fadeBgmTo(BGM_VOLUME, 0.45);
    }, holdMs);
  }

  _stopVoiceSource() {
    const src = this.voiceSource;
    this.voiceSource = null;
    this.voiceGain = null;
    this.voicePlaying = null;
    if (src) {
      try { src.onended = null; src.stop(); } catch (_e) { /* ignore */ }
      try { src.disconnect(); } catch (_e) { /* ignore */ }
    }
  }

  stopVoice() {
    this._stopVoiceSource();
    this.stopFanfare();
  }

  getVoiceState(ctx = this.ctx) {
    const dur = (kind) => {
      if (!ctx || !this.voiceBuffers[kind]) return 0;
      return Number(this.voiceBuffers[kind].duration.toFixed(2));
    };
    return {
      playing: !!this.voiceSource,
      winner: this.voicePlaying,
      plays: { ...this.voicePlays },
      mutedBlocked: this.voiceMutedBlocked,
      decoded: Object.keys(this.voiceBuffers),
      duration: { player: dur('player'), banker: dur('banker') },
      files: { player: NATURAL_VOICE.player.src, banker: NATURAL_VOICE.banker.src },
      voiceGain: NATURAL_VOICE.player.gain,
      fanfare: {
        playing: this.fanfarePlaying,
        plays: this.fanfarePlays,
        volume: NATURAL_FANFARE.volume,
        effVolume: Number((NATURAL_FANFARE.volume * 0.9).toFixed(3)),
        durSec: NATURAL_FANFARE.durSec,
      },
      bgmDuck: this.bgmDuck,
    };
  }

  /* ------------------------------------------------- v23 JACKPOT audio --- */
  _loadNeigh(ctx = this.ctx) {
    if (!ctx || ctx.state === 'closed') return Promise.reject(new Error('no-ctx'));
    if (this.neighBuffer) return Promise.resolve(this.neighBuffer);
    if (this.neighPromise) return this.neighPromise;
    const p = fetch(JACKPOT_NEIGH.src)
      .then((r) => { if (!r.ok) throw new Error('http ' + r.status); return r.arrayBuffer(); })
      .then((ab) => new Promise((res, rej) => {
        try {
          const pr = ctx.decodeAudioData(ab, (b) => res(b), (e) => rej(e || new Error('decode')));
          if (pr && pr.then) pr.then(res, rej);
        } catch (e) { rej(e); }
      }))
      .then((buf) => {
        if (this.ctx === ctx) this.neighBuffer = buf;
        this.neighPromise = null;
        return buf;
      }, (err) => { this.neighPromise = null; throw err; });
    this.neighPromise = p;
    return p;
  }

  /** v23 — 확정 1번 말 울음 ("이이잉-"). 🔊 음소거·BGM 설정 준수, 자동재생 차단 시 무에러 통과. */
  playJackpotNeigh() {
    this.jackpot.lastEvent = 'neigh';
    if (this.muted) { this.jackpot.neighBlocked++; return false; }
    if (!this.unlock()) { this.jackpot.neighBlocked++; return false; }
    const ctx = this.ctx;
    if (!ctx || ctx.state === 'closed') { this.jackpot.neighBlocked++; return false; }
    const start = (buf) => {
      if (!buf || this.muted || !this.master || this.ctx !== ctx) return false;
      this._stopNeighSource();
      try {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const g = ctx.createGain();
        g.gain.value = JACKPOT_NEIGH.gain;
        src.connect(g); g.connect(this.master);
        src.onended = () => {
          if (this.neighSource === src) {
            this.neighSource = null; this.neighGain = null; this.jackpot.neighPlaying = false;
          }
        };
        src.start();
        this.neighSource = src;
        this.neighGain = g;
        this.jackpot.neighPlaying = true;
        this.jackpot.neighPlays++;
        this.jackpot.lastEvent = 'neigh-start';
        return true;
      } catch (_e) { return false; }
    };
    this.duckBgm(JACKPOT_NEIGH.duckMul, JACKPOT_NEIGH.duckHoldMs);
    if (this.neighBuffer) return start(this.neighBuffer);
    this._loadNeigh(ctx).then(start).catch(() => { this.jackpot.neighBlocked++; });
    return true;
  }

  _stopNeighSource() {
    const src = this.neighSource;
    this.neighSource = null;
    this.neighGain = null;
    this.jackpot.neighPlaying = false;
    if (src) {
      try { src.onended = null; src.stop(); } catch (_e) { /* ignore */ }
      try { src.disconnect(); } catch (_e) { /* ignore */ }
    }
  }

  /** v23 — Web Audio API 합성 전기 '지지직-' 스파크 (등장 순간, 은은하게 ~1.5초). */
  playJackpotSpark(durSec = JACKPOT_SPARK.durSec) {
    this.jackpot.lastEvent = 'spark';
    if (this.muted) { this.jackpot.sparkBlocked++; return false; }
    if (!this.unlock()) { this.jackpot.sparkBlocked++; return false; }
    const ctx = this.ctx;
    if (!ctx || ctx.state === 'closed' || !this.bus) { this.jackpot.sparkBlocked++; return false; }
    const dur = Math.max(0.4, Math.min(4, Number(durSec) || JACKPOT_SPARK.durSec));
    const t0 = this._now() + 0.02;
    // 1) low electric hum — 62Hz saw through bandpass, swelling then dying away
    try {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(60, t0);
      osc.frequency.linearRampToValueAtTime(94, t0 + dur * 0.32);
      osc.frequency.linearRampToValueAtTime(56, t0 + dur);
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass'; f.frequency.value = 210; f.Q.value = 0.9;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(JACKPOT_SPARK.humPeak, t0 + 0.16);
      g.gain.setValueAtTime(JACKPOT_SPARK.humPeak, t0 + dur * 0.55);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(f); f.connect(g); g.connect(this.bus);
      osc.start(t0); osc.stop(t0 + dur + 0.08);
    } catch (_e) { /* ignore */ }
    // 2) crackle bursts — tiny high-pass noise ticks + occasional zap chirps
    const n = 24;
    for (let i = 0; i < n; i++) {
      const p = i / n;
      const tt = t0 + Math.pow(p, 0.9) * dur + Math.random() * 0.03;
      const amp = (0.045 + Math.random() * 0.04) * (1 - p * 0.55);
      try {
        this._noise(tt, 0.016 + Math.random() * 0.03, {
          type: 'highpass', freq: 2600 + Math.random() * 3200, q: 0.8, peak: amp, attack: 0.002,
        });
        if (i % 4 === 0) {
          this._tone(tt, 1700 + Math.random() * 1500, 0.05, {
            type: 'square', peak: 0.016, attack: 0.002, freqEnd: 620 + Math.random() * 320,
          });
        }
      } catch (_e) { /* ignore */ }
    }
    this.jackpot.sparkPlays++;
    this.jackpot.lastEvent = 'spark-start';
    return true;
  }

  getJackpotState() {
    const dur = this.neighBuffer ? Number(this.neighBuffer.duration.toFixed(2)) : 0;
    return {
      neigh: {
        plays: this.jackpot.neighPlays,
        blocked: this.jackpot.neighBlocked,
        playing: !!this.jackpot.neighPlaying,
        decoded: !!this.neighBuffer,
        duration: dur,
        src: JACKPOT_NEIGH.src,
        gain: JACKPOT_NEIGH.gain,
      },
      spark: {
        plays: this.jackpot.sparkPlays,
        blocked: this.jackpot.sparkBlocked,
        durSec: JACKPOT_SPARK.durSec,
      },
      muted: this.muted,
      ctxState: this.ctx ? this.ctx.state : 'none',
      lastEvent: this.jackpot.lastEvent,
      eventBgmPlaying: this.eventBgm.playing,
      eventBgm: this.getEventBgmState(),
    };
  }

  /* ------------------------------------------ v25 JACKPOT event BGM ---- */
  getEventBgmState() {
    const ev = this.eventBgm;
    return {
      src: EVENT_BGM.src,
      wanted: ev.wanted,
      playing: ev.playing,
      pendingStart: ev.pendingStart,
      bufferReady: !!ev.buffer,
      duration: ev.buffer ? Number(ev.buffer.duration.toFixed(2)) : 0,
      volume: EVENT_BGM.volume,
      fadeIn: EVENT_BGM.fadeIn,
      fadeOut: EVENT_BGM.fadeOut,
      returnFade: EVENT_BGM.returnFade,
      gain: ev.gain ? Number(Number(ev.gain.gain.value).toFixed(4)) : 0,
      loop: true,
      plays: ev.plays,
      stops: ev.stops,
      blocked: ev.blocked,
      lastEvent: ev.lastEvent,
      normalBgmWanted: this._bgmWanted(),
      mystic: this.mystic ? this.mystic.getState() : null,
    };
  }

  _loadEventBgm(ctx = this.ctx) {
    if (!ctx || ctx.state === 'closed') return Promise.reject(new Error('no-ctx'));
    if (this.eventBgm.buffer) return Promise.resolve(this.eventBgm.buffer);
    if (this.eventBgm.promise) return this.eventBgm.promise;
    const p = fetch(EVENT_BGM.src)
      .then((r) => { if (!r.ok) throw new Error('http ' + r.status); return r.arrayBuffer(); })
      .then((ab) => new Promise((res, rej) => {
        try {
          const pr = ctx.decodeAudioData(ab, (b) => res(b), (e) => rej(e || new Error('decode')));
          if (pr && pr.then) pr.then(res, rej);
        } catch (e) { rej(e); }
      }))
      .then((buf) => {
        if (this.ctx === ctx) this.eventBgm.buffer = buf;
        this.eventBgm.promise = null;
        return buf;
      }, (err) => { this.eventBgm.promise = null; throw err; });
    this.eventBgm.promise = p;
    return p;
  }

  /** v25 — 이벤트 시작: 평상시 BGM 0.4s 페이드아웃 → 이벤트 BGM 0.4s 페이드인 (loop · master 경유). */
  startEventBgm() {
    const ev = this.eventBgm;
    if (ev.wanted) { this._syncEventBgm(); return ev.playing; }
    ev.wanted = true;
    ev.lastEvent = 'wanted';
    // 1) 평상시 BGM (mystic / velvet)을 0.4 s 부드럽게 페이드아웃
    if (this.bgmTrack === 'mystic') this._mysticStop(EVENT_BGM.fadeIn, false);
    else if (this.bgm && !this.bgm.paused) this._bgmStop(EVENT_BGM.fadeIn);
    this._syncEventBgm();
    return ev.playing;
  }

  /** v25 — 정산/셔플: 이벤트 BGM 0.8s 페이드아웃 정지 + 평상시 BGM 0.8s 페이드인 복귀. */
  stopEventBgm(fadeSec = EVENT_BGM.fadeOut) {
    const ev = this.eventBgm;
    const wasActive = ev.wanted || ev.playing || ev.pendingStart || !!ev.source;
    ev.wanted = false;
    ev.pendingStart = false;
    if (!wasActive) return false;
    ev.lastEvent = 'stop';
    ev.stops++;
    this._fadeEventOut(fadeSec);
    this._resumeNormalBgm(EVENT_BGM.returnFade);
    return true;
  }

  _resumeNormalBgm(fade = EVENT_BGM.returnFade) {
    const wanted = this.bgmZone === 'live' && this.bgmEnabled && !this.muted;
    if (!wanted) return;
    if (this.bgmTrack === 'mystic') this._mysticStart(fade);
    else if (this.bgm) this._bgmPlay(fade);
  }

  _syncEventBgm() {
    const ev = this.eventBgm;
    const want = ev.wanted && this.bgmZone === 'live' && this.bgmEnabled && !this.muted;
    if (!want) {
      if (ev.playing || ev.source || ev.pendingStart) this._fadeEventOut(EVENT_BGM.fadeIn);
      return;
    }
    if (ev.playing || ev.pendingStart) return;
    if (!this.ctx) this.unlock();
    const ctx = this.ctx;
    if (!ctx || ctx.state === 'closed') { ev.blocked++; return; }
    if (ev.buffer) { this._startEventSource(ctx, ev.buffer); return; }
    ev.pendingStart = true;
    this._loadEventBgm(ctx)
      .then((buf) => {
        ev.pendingStart = false;
        if (!ev.wanted || this.muted || this.ctx !== ctx) return;
        this._startEventSource(ctx, buf);
      })
      .catch(() => { ev.pendingStart = false; ev.blocked++; ev.lastEvent = 'blocked'; });
  }

  _startEventSource(ctx, buf) {
    const ev = this.eventBgm;
    if (!buf || !this.master || this.ctx !== ctx || !ev.wanted || this.muted) return false;
    this._stopEventSource();
    try {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const g = ctx.createGain();
      const now = ctx.currentTime;
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(EVENT_BGM.volume, now + EVENT_BGM.fadeIn);
      src.connect(g);
      g.connect(this.master);
      src.onended = () => {
        if (ev.source === src) {
          ev.source = null;
          ev.gain = null;
          ev.playing = false;
        }
      };
      src.start(now);
      ev.source = src;
      ev.gain = g;
      ev.playing = true;
      ev.plays++;
      ev.starts++;
      ev.lastEvent = 'start';
      return true;
    } catch (_e) {
      ev.blocked++;
      return false;
    }
  }

  _fadeEventOut(fadeSec, done) {
    const ev = this.eventBgm;
    const src = ev.source;
    const g = ev.gain;
    const ctx = this.ctx;
    clearTimeout(ev._stopTimer);
    ev._stopTimer = null;
    if (!src || !g || !ctx || ctx.state === 'closed') {
      this._stopEventSource();
      if (done) done();
      return;
    }
    const fade = Math.max(0.02, Number(fadeSec) || EVENT_BGM.fadeOut);
    const now = ctx.currentTime;
    try {
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(Math.max(0.0001, Number(g.gain.value) || 0.0001), now);
      g.gain.linearRampToValueAtTime(0.0001, now + fade);
    } catch (_e) { /* ignore */ }
    ev.lastEvent = 'fading';
    ev._stopTimer = setTimeout(() => {
      ev._stopTimer = null;
      if (ev.source === src) this._stopEventSource();
      if (done) done();
    }, Math.round(fade * 1000) + 40);
  }

  _stopEventSource() {
    const ev = this.eventBgm;
    clearTimeout(ev._stopTimer);
    ev._stopTimer = null;
    const src = ev.source;
    ev.source = null;
    ev.gain = null;
    ev.playing = false;
    if (src) {
      try { src.onended = null; src.stop(); } catch (_e) { /* ignore */ }
      try { src.disconnect(); } catch (_e) { /* ignore */ }
    }
  }

  /* --------------------------------------------------------- v12 BGM ----- */
  attachBgm(el) {
    if (!el) return;
    this.bgm = el;
    try {
      el.loop = true;
      el.preload = 'auto';
      el.volume = 0;
      el.muted = false;
    } catch (_e) {
      /* ignore */
    }
    if (!this._bgmGestureBound) {
      this._bgmGestureBound = true;
      const retry = () => {
        if (!this._bgmWanted()) return;
        this.unlock();
        this._syncBgm();
      };
      const opts = { passive: true };
      window.addEventListener('pointerdown', retry, opts);
      window.addEventListener('touchstart', retry, opts);
      window.addEventListener('keydown', retry, opts);
    }
  }

  isBgmEnabled() {
    return this.bgmEnabled;
  }

  /** Menu switch — persisted (default ON). */
  setBgmEnabled(on) {
    this.bgmEnabled = !!on;
    try {
      if (this.storage) this.storage.setItem(BGM_KEY, this.bgmEnabled ? '1' : '0');
    } catch (_e) {
      /* ignore */
    }
    this._syncBgm();
    return this.bgmEnabled;
  }

  /** v13 — BGM track: 'mystic' (적토마 미스틱 · default) | 'velvet' (벨벳 느와르 재즈). */
  getBgmTrack() {
    return this.bgmTrack;
  }

  setBgmTrack(id) {
    const next = normalizeBgmTrack(id);
    if (next !== this.bgmTrack) {
      this.bgmTrack = next;
      try {
        if (this.storage) this.storage.setItem(BGM_TRACK_KEY, next);
      } catch (_e) {
        /* ignore */
      }
      this._syncBgm();
    }
    return this.bgmTrack;
  }

  /** 'intro' while the opening film is on (BGM waits) · 'live' on the table (BGM plays). */
  setBgmZone(zone) {
    const next = zone === 'live' ? 'live' : 'intro';
    if (this.bgmZone === next) {
      this._syncBgm();
      return;
    }
    this.bgmZone = next;
    this._syncBgm();
  }

  getBgmState() {
    const el = this.bgm;
    const track = this.bgmTrack;
    const m = this.mystic ? this.mystic.getState() : null;
    const velvet = {
      playing: !!(el && !el.paused && !el.ended),
      paused: el ? !!el.paused : true,
      volume: el ? Number(el.volume.toFixed(3)) : 0,
      currentTime: el ? Number(el.currentTime.toFixed(2)) : 0,
    };
    if (track === 'mystic') {
      return {
        engine: 'mystic-synth',
        track,
        tracks: BGM_TRACKS.map((t) => t.id),
        enabled: this.bgmEnabled,
        zone: this.bgmZone,
        muted: this.muted,
        active: !!(m && m.active),
        running: !!(m && m.running),
        playing: !!(m && m.playing),
        paused: !(m && m.playing),
        loop: true,
        ctxState: m ? m.ctxState : 'none',
        volume: m ? m.volume : 0,
        targetVolume: MYSTIC_VOLUME,
        currentTime: m ? m.posSec : 0,
        duration: MYSTIC_BGM.loopSec,
        readyState: m && m.active ? 4 : 0,
        mystic: m,
        velvet,
      };
    }
    const playing = !!(el && !el.paused && !el.ended);
    return {
      engine: 'velvet-mp3',
      track,
      tracks: BGM_TRACKS.map((t) => t.id),
      enabled: this.bgmEnabled,
      zone: this.bgmZone,
      muted: this.muted,
      active: playing,
      running: playing,
      playing,
      paused: el ? !!el.paused : true,
      loop: el ? !!el.loop : false,
      volume: el ? Number(el.volume.toFixed(3)) : 0,
      targetVolume: BGM_VOLUME,
      currentTime: el ? Number(el.currentTime.toFixed(2)) : 0,
      duration: el && Number.isFinite(el.duration) ? Number(el.duration.toFixed(2)) : 0,
      readyState: el ? el.readyState : 0,
      mystic: m,
      velvet,
    };
  }

  _bgmWanted() {
    return this.bgmZone === 'live' && this.bgmEnabled && !this.muted && !this.eventBgm.wanted;
  }

  _syncBgm() {
    const wanted = this._bgmWanted();
    const mysticTrack = this.bgmTrack === 'mystic';
    if (mysticTrack) {
      // the MP3 element is not used on this track — make sure it is silent
      if (this.bgm && !this.bgm.paused) this._bgmStop(BGM_FADE_OUT);
      if (wanted) this._mysticStart(BGM_FADE_IN);
      else this._mysticStop(BGM_FADE_OUT, this.bgmZone === 'intro');
    } else {
      // velvet noir MP3 track
      this._mysticStop(BGM_FADE_OUT, this.bgmZone === 'intro');
      if (this.bgm) {
        if (wanted) this._bgmPlay(BGM_FADE_IN);
        else this._bgmStop(BGM_FADE_OUT);
      }
    }
    // v25 — JACKPOT 이벤트 BGM은 mute/bgmEnabled/zone 변화를 따라간다
    this._syncEventBgm();
  }

  _mysticStart(fade = BGM_FADE_IN) {
    if (!this.mystic) return;
    if (!this.ctx) this.unlock();
    if (!this.ctx || this.ctx.state === 'closed') return;
    this.mystic.attach(this.ctx);
    this.mystic.start(fade);
  }

  _mysticStop(fade = BGM_FADE_OUT, reset = false) {
    if (!this.mystic) return;
    this.mystic.stop(fade, { reset });
  }

  _bgmPlay(fade = BGM_FADE_IN) {
    const el = this.bgm;
    if (!el) return;
    if (!el.paused) {
      this._fadeBgmTo(BGM_VOLUME, fade);
      return;
    }
    let p = null;
    try {
      p = el.play();
    } catch (_e) {
      p = null;
    }
    if (p && typeof p.then === 'function') {
      p.then(() => {
        if (this._bgmWanted()) this._fadeBgmTo(BGM_VOLUME, fade);
        else this._bgmStop(BGM_FADE_OUT);
      }).catch(() => {
        /* autoplay blocked before the first gesture → the gesture retry starts it */
      });
    } else {
      this._fadeBgmTo(BGM_VOLUME, fade);
    }
  }

  _bgmStop(fade = BGM_FADE_OUT) {
    const el = this.bgm;
    if (!el) return;
    if (el.paused) {
      this._fadeCancel();
      try {
        el.volume = 0;
      } catch (_e) {
        /* ignore */
      }
      return;
    }
    this._fadeBgmTo(0, fade, () => {
      try {
        el.pause();
      } catch (_e) {
        /* ignore */
      }
    });
  }

  _fadeBgmTo(target, seconds, done) {
    const el = this.bgm;
    if (!el) return;
    this._fadeCancel();
    const to = Math.max(0, Math.min(1, target));
    let from = 0;
    try {
      from = Number(el.volume) || 0;
    } catch (_e) {
      from = 0;
    }
    if (!(seconds > 0) || Math.abs(to - from) < 0.001) {
      try {
        el.volume = to;
      } catch (_e) {
        /* ignore */
      }
      if (done) done();
      return;
    }
    const t0 = Date.now();
    const dur = seconds * 1000;
    this._bgmFadeTimer = setInterval(() => {
      const k = Math.min(1, (Date.now() - t0) / dur);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; // easeInOutQuad
      try {
        el.volume = Math.max(0, Math.min(1, from + (to - from) * e));
      } catch (_e) {
        /* ignore */
      }
      if (k >= 1) {
        this._fadeCancel();
        if (done) done();
      }
    }, 30);
  }

  _fadeCancel() {
    if (this._bgmFadeTimer) {
      clearInterval(this._bgmFadeTimer);
      this._bgmFadeTimer = null;
    }
  }

  toggle() {
    this.setMuted(!this.muted);
    if (!this.muted) this.unlock();
    return this.muted;
  }

  /** Must be called from (or after) a user gesture. Safe to call repeatedly. */
  unlock() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    if (!this.ctx) {
      try {
        this.ctx = new AC({ latencyHint: 'interactive' });
      } catch (_e) {
        return false;
      }
      const ctx = this.ctx;

      // Shared noise buffer (1.2 s, mono).
      const len = Math.floor(ctx.sampleRate * 1.2);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buf;

      // Graph: voices → bus → limiter (compressor) → master → destination
      this.bus = ctx.createGain();
      this.bus.gain.value = 0.85;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 12000;
      lp.Q.value = 0.4;

      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -14;
      limiter.knee.value = 12;
      limiter.ratio.value = 12;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.16;
      this.limiter = limiter;

      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;

      this.bus.connect(lp);
      lp.connect(limiter);
      limiter.connect(this.master);
      this.master.connect(ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    // v13 — the BGM engines share this AudioContext
    if (this.mystic) this.mystic.attach(this.ctx);
    // v13 — warm the natural-win voice buffers (tiny 1.4–1.8 s MP3s) so the first natural win speaks instantly
    try { this._loadVoice('player', this.ctx).catch(() => {}); this._loadVoice('banker', this.ctx).catch(() => {}); } catch (_e) { /* ignore */ }
    // v23 — warm the JACKPOT horse neigh buffer (tiny 1.6 s MP3)
    try { this._loadNeigh(this.ctx).catch(() => {}); } catch (_e) { /* ignore */ }
    // v25 — warm the JACKPOT event BGM buffer (stage4-green·37 s loop) so the mission starts instantly
    try { this._loadEventBgm(this.ctx).catch(() => {}); } catch (_e) { /* ignore */ }
    // a real gesture unlocks the BGM bed too (autoplay policy)
    if (this._bgmWanted()) this._syncBgm();
    return true;
  }

  /* -------------------------------------------------------- primitives -- */
  _now() {
    return this.ctx.currentTime;
  }

  _env(gainNode, t0, peak, attack, decay) {
    const g = gainNode.gain;
    g.cancelScheduledValues(t0);
    g.setValueAtTime(0.0001, t0);
    g.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + attack);
    g.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
  }

  _noise(t0, dur, { type = 'bandpass', freq = 1200, freqEnd = null, q = 1.2, peak = 0.16, attack = 0.004 } = {}) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filt = ctx.createBiquadFilter();
    filt.type = type;
    filt.frequency.setValueAtTime(freq, t0);
    if (freqEnd != null) filt.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + dur);
    filt.Q.value = q;
    const g = ctx.createGain();
    this._env(g, t0, peak, attack, dur);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.bus);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  _tone(t0, freq, dur, { type = 'sine', peak = 0.14, attack = 0.006, freqEnd = null } = {}) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (freqEnd != null) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), t0 + dur);
    const g = ctx.createGain();
    this._env(g, t0, peak, attack, dur);
    osc.connect(g);
    g.connect(this.bus);
    osc.start(t0);
    osc.stop(t0 + dur + 0.06);
  }

  /* ------------------------------------------------------------ voices -- */
  play(name) {
    if (this.muted) return;
    if (!this.unlock()) return;
    const ctx = this.ctx;
    if (!ctx || ctx.state === 'closed') return;
    const t = this._now() + 0.005;

    switch (name) {
      case 'chip': {
        // Clay chip clack: bright transient + tiny resonant blip.
        this._noise(t, 0.035, { type: 'bandpass', freq: 2400, freqEnd: 1500, q: 2.2, peak: 0.2, attack: 0.002 });
        this._tone(t, 1650, 0.045, { type: 'triangle', peak: 0.07, freqEnd: 900 });
        this._noise(t + 0.045, 0.03, { type: 'bandpass', freq: 1900, freqEnd: 1300, q: 2.4, peak: 0.11, attack: 0.002 });
        break;
      }
      case 'chipStack': {
        this._noise(t, 0.03, { type: 'bandpass', freq: 2300, freqEnd: 1500, q: 2.2, peak: 0.15, attack: 0.002 });
        this._tone(t, 1520, 0.04, { type: 'triangle', peak: 0.055, freqEnd: 880 });
        break;
      }
      case 'card': {
        // Card sliding onto felt: soft airy hiss sweep.
        this._noise(t, 0.24, { type: 'bandpass', freq: 700, freqEnd: 2600, q: 0.9, peak: 0.085, attack: 0.03 });
        this._noise(t + 0.16, 0.05, { type: 'lowpass', freq: 900, q: 0.6, peak: 0.05, attack: 0.004 });
        break;
      }
      case 'flip': {
        this._noise(t, 0.14, { type: 'bandpass', freq: 1500, freqEnd: 3200, q: 0.8, peak: 0.085, attack: 0.01 });
        this._tone(t + 0.1, 520, 0.05, { type: 'sine', peak: 0.03, freqEnd: 380 });
        break;
      }
      case 'squeeze': {
        // Paper tension tick while peeling a corner.
        this._noise(t, 0.07, { type: 'highpass', freq: 1800, q: 0.5, peak: 0.035, attack: 0.006 });
        this._tone(t, 240, 0.09, { type: 'sine', peak: 0.03, freqEnd: 300 });
        break;
      }
      case 'win': {
        // Natural / win fanfare: warm arpeggio chime.
        const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
        notes.forEach((f, i) => {
          const tt = t + i * 0.07;
          this._tone(tt, f, 0.55, { type: 'triangle', peak: 0.09, attack: 0.008 });
          this._tone(tt, f * 2, 0.3, { type: 'sine', peak: 0.025, attack: 0.006 });
        });
        this._noise(t + 0.28, 0.4, { type: 'highpass', freq: 5200, q: 0.7, peak: 0.03, attack: 0.05 });
        break;
      }
      case 'lose': {
        // Soft low thud — never harsh.
        this._tone(t, 130, 0.26, { type: 'sine', peak: 0.16, attack: 0.008, freqEnd: 62 });
        this._noise(t, 0.08, { type: 'lowpass', freq: 420, q: 0.5, peak: 0.07, attack: 0.004 });
        break;
      }
      case 'tie': {
        this._tone(t, 659.25, 0.3, { type: 'sine', peak: 0.085, attack: 0.01 });
        this._tone(t + 0.12, 659.25, 0.36, { type: 'sine', peak: 0.07, attack: 0.01 });
        break;
      }
      case 'shuffle': {
        // Riffle: quick cascade of soft noise bursts.
        for (let i = 0; i < 9; i++) {
          const tt = t + i * 0.042;
          this._noise(tt, 0.035, { type: 'bandpass', freq: 1400 + (i % 3) * 500, freqEnd: 900, q: 1.1, peak: 0.06, attack: 0.003 });
        }
        this._noise(t + 0.38, 0.12, { type: 'bandpass', freq: 900, freqEnd: 500, q: 0.9, peak: 0.06, attack: 0.01 });
        break;
      }
      case 'click': {
        this._tone(t, 880, 0.035, { type: 'sine', peak: 0.035, attack: 0.003, freqEnd: 660 });
        break;
      }
      case 'error': {
        this._tone(t, 190, 0.09, { type: 'square', peak: 0.03, freqEnd: 150 });
        this._tone(t + 0.11, 190, 0.09, { type: 'square', peak: 0.03, freqEnd: 150 });
        break;
      }
      case 'reveal': {
        this._noise(t, 0.2, { type: 'bandpass', freq: 1200, freqEnd: 4200, q: 0.8, peak: 0.08, attack: 0.02 });
        this._tone(t + 0.06, 784, 0.22, { type: 'triangle', peak: 0.06, attack: 0.006 });
        break;
      }
      case 'tick': {
        // v8 — betting countdown tick (last 5 seconds): crisp clock blip.
        this._tone(t, 1480, 0.045, { type: 'square', peak: 0.028, attack: 0.002, freqEnd: 1180 });
        this._noise(t, 0.02, { type: 'highpass', freq: 3200, q: 0.6, peak: 0.02, attack: 0.002 });
        break;
      }
      case 'timeup': {
        // v8 — betting closed: two-tone low bell.
        this._tone(t, 660, 0.16, { type: 'triangle', peak: 0.07, attack: 0.004 });
        this._tone(t + 0.12, 440, 0.3, { type: 'triangle', peak: 0.075, attack: 0.004 });
        break;
      }
      default:
        break;
    }
  }
}
