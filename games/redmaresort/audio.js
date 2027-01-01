/* ============================================================================
 * REDMA RESORT · 바카라 v1 — audio.js
 * One clean Web Audio API graph. No `new Audio()` elements, no stray timers.
 *
 *   [voices] → busGain → lowpass(safety) → compressor(limiter) → masterGain → out
 *
 *  · Lazy unlock on the first user gesture (AudioContext is created on demand).
 *  · Single shared noise buffer generated once.
 *  · Every voice has a soft attack/decay envelope and low peak gain, routed
 *    through a compressor so overlapping sounds never clip.
 *  · Mute toggle persisted in localStorage (`redmaresort_baccarat_muted`).
 * ========================================================================== */

const MUTE_KEY = 'redmaresort_baccarat_muted';

export class BaccaratAudio {
  constructor({ storage = null } = {}) {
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
