/* ============================================================================
 * REDMA RESORT · 바카라 v12 — audio.js
 * One clean Web Audio API graph for the SFX, plus one ambient BGM bed.
 *
 *   [voices] → busGain → lowpass(safety) → compressor(limiter) → masterGain → out
 *
 *  · Lazy unlock on the first user gesture (AudioContext is created on demand).
 *  · Single shared noise buffer generated once.
 *  · Every voice has a soft attack/decay envelope and low peak gain, routed
 *    through a compressor so overlapping sounds never clip.
 *  · Mute toggle persisted in localStorage (`redmaresort_baccarat_muted`).
 *
 * v12 — ambient BGM (B안 · Velvet Noir, 72 BPM, 147 s loop, 120 kbps MP3):
 *  · A single <audio id="bgmAudio"> element (`attachBgm`), loop = true.
 *  · Plays ONLY on the live table (`setBgmZone('live')`); it waits while the
 *    opening film is on (`setBgmZone('intro')`), so the two never overlap.
 *  · Fades in for 1.5 s up to BGM_VOLUME (0.24) — a quiet bed under the SFX.
 *  · Follows the top-bar 🔊 mute instantly (fade out → pause, fade back in),
 *    and has its own menu switch persisted as `redmaresort_bgm_v1` (default ON).
 * ========================================================================== */

const MUTE_KEY = 'redmaresort_baccarat_muted';
const BGM_KEY = 'redmaresort_bgm_v1';
export const BGM_VOLUME = 0.24; // 은은한 배경 레벨 (0.22–0.28) — SFX를 덮지 않는 선
export const BGM_FADE_IN = 1.5; // s
export const BGM_FADE_OUT = 0.25; // s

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
    // v12 — ambient BGM bed
    this.bgm = null;
    this.bgmZone = 'intro'; // 'intro' = opening film (BGM waits) · 'live' = table (BGM plays)
    this.bgmEnabled = true;
    try {
      this.bgmEnabled = this.storage ? this.storage.getItem(BGM_KEY) !== '0' : true;
    } catch (_e) {
      this.bgmEnabled = true;
    }
    this._bgmFadeTimer = null;
    this._bgmGestureBound = false;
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
    this._syncBgm();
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
        if (this._bgmWanted() && this.bgm && this.bgm.paused) this._bgmPlay(BGM_FADE_IN);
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
    return {
      enabled: this.bgmEnabled,
      zone: this.bgmZone,
      muted: this.muted,
      playing: !!(el && !el.paused && !el.ended),
      paused: el ? !!el.paused : true,
      loop: el ? !!el.loop : false,
      volume: el ? Number(el.volume.toFixed(3)) : 0,
      currentTime: el ? Number(el.currentTime.toFixed(2)) : 0,
      duration: el && Number.isFinite(el.duration) ? Number(el.duration.toFixed(2)) : 0,
      readyState: el ? el.readyState : 0,
    };
  }

  _bgmWanted() {
    return this.bgmZone === 'live' && this.bgmEnabled && !this.muted;
  }

  _syncBgm() {
    if (!this.bgm) return;
    if (this._bgmWanted()) this._bgmPlay(BGM_FADE_IN);
    else this._bgmStop(BGM_FADE_OUT);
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
    // v12 — a real gesture unlocks the BGM bed too (autoplay policy)
    if (this.bgm && this._bgmWanted() && this.bgm.paused) this._bgmPlay(BGM_FADE_IN);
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
