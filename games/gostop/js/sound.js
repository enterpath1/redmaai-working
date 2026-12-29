/* 레드마 고스톱 · WebAudio 효과음 (찰진 화투음 · 고 임팩트 + 말굽 갤럽) */
(function (root) {
  'use strict';
  let ctx = null;
  let master = null;
  let enabled = true;
  let unlocked = false;

  /* ---- 말울음 효과음 (CC0 실제 말 녹음 MP3 · WebAudio 버퍼) ----
     첫 사용자 제스처(unlock) 때 미리 fetch + decodeAudioData 해 둔다.
     로딩 실패·미지원이면 버퍼가 비어 있는 채로 남고, 호출부가 기존 WebAudio 합성음으로 폴백한다. */
  const HORSE_FILES = {
    goNeigh: 'assets/sfx/go-neigh.mp3',        /* GO! 1고~3고+ · 5광/고도리/홍단·청단·초단 */
    shortWhinny: 'assets/sfx/short-whinny.mp3', /* 싹쓸이 · 따닥 · 폭탄 */
    ppukSnort: 'assets/sfx/ppuk-snort.mp3',     /* 뻑! (playbackRate 0.85) */
    stopWin: 'assets/sfx/stop-win.mp3',         /* 스톱! 승리 / 판 승리 */
    entryBugle: 'assets/sfx/entry-bugle.mp3'    /* 입장 나팔 — 경마장 Call to the Post (CC0) */
  };
  const horseBuf = {};
  const horseFailed = {};
  const horsePlays = { goNeigh: 0, shortWhinny: 0, ppukSnort: 0, stopWin: 0, entryBugle: 0 };
  let horseLoading = false;

  /* 입장 나팔 — HTMLAudioElement 자동재생 즉시 시도 (제스처 없이 허용되는 환경/허브 iframe).
     자동재생이 막히면 Promise<false> → 호출부가 기존 WebAudio(unlock 후) 경로로 폴백한다. */
  let entryAudioEl = null;
  let entryAudioBusy = false;
  let entryAudioPlays = 0;
  /* WebAudio 버퍼로 재생 중인 입장 나팔 노드 — stopEntryBugle() 이 즉시 끊을 수 있게 보관 */
  let entrySrc = null;
  let entrySrcGain = null;
  let entryStops = 0;
  function playEntryBugleImmediate() {
    if (!enabled) return Promise.resolve(false);
    if (entryAudioBusy) return Promise.resolve(false);
    try {
      if (!entryAudioEl) {
        entryAudioEl = new Audio('assets/sfx/entry-bugle.mp3');
        entryAudioEl.preload = 'auto';
        entryAudioEl.volume = 0.95;
      }
      try { entryAudioEl.currentTime = 0; } catch (e) { /* noop */ }
      entryAudioBusy = true;
      const p = entryAudioEl.play();
      if (!p || typeof p.then !== 'function') { entryAudioBusy = false; entryAudioPlays++; return Promise.resolve(true); }
      return p.then(() => { entryAudioBusy = false; entryAudioPlays++; return true; })
        .catch(() => { entryAudioBusy = false; return false; });
    } catch (e) { entryAudioBusy = false; return Promise.resolve(false); }
  }
  function stopEntryAudio() {
    let wasPlaying = false;
    try {
      if (entryAudioEl && !entryAudioEl.paused) { wasPlaying = true; entryAudioEl.pause(); }
      if (entryAudioEl) entryAudioEl.currentTime = 0;
    } catch (e) { /* noop */ }
    entryAudioBusy = false;
    return wasPlaying;
  }
  /* 입장 나팔 완전 정지 — HTMLAudio 재생분 + WebAudio 버퍼 노드 모두 즉시 끊는다 (그만하기·화면 이탈 시) */
  function stopEntryBugle() {
    if (stopEntryAudio()) entryStops++;
    const s = entrySrc, g = entrySrcGain;
    entrySrc = null; entrySrcGain = null;
    if (s) {
      try { s.onended = null; } catch (e) { /* noop */ }
      try { s.stop(0); } catch (e) { /* noop */ }
      try { s.disconnect(); } catch (e) { /* noop */ }
      entryStops++;
    }
    if (g) { try { g.disconnect(); } catch (e) { /* noop */ } }
  }

  function ensure() {
    if (!unlocked) return null;
    if (!ctx) {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { ctx = new AC(); }
      master = ctx.createGain();
      master.gain.value = 0.9;
      /* 여러 겹의 타격음을 찰지게 유지하되 찌그러지지 않도록 리미터 컴프레서 */
      try {
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -9; comp.knee.value = 14; comp.ratio.value = 4;
        comp.attack.value = 0.002; comp.release.value = 0.14;
        master.connect(comp); comp.connect(ctx.destination);
      } catch (e) { master.connect(ctx.destination); }
    }
    if (ctx.state !== 'running') { try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* noop */ } }
    return ctx;
  }

  function now() { return ctx.currentTime; }

  function tone(freq, dur, type, gain, slideTo, when, dest) {
    if (!ensure()) return;
    const t0 = (when == null ? now() : when);
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain || 0.2), t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(dest || master);
    o.start(t0); o.stop(t0 + dur + 0.03);
  }

  function noise(dur, freq, q, gain, when, type, dest) {
    if (!ensure()) return;
    const t0 = (when == null ? now() : when);
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.4);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = type || 'bandpass'; f.frequency.value = freq || 1200; f.Q.value = q || 1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain || 0.25, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(dest || master);
    src.start(t0);
  }

  function loadHorseBuffers() {
    if (horseLoading) return;
    const c = ensure();
    if (!c || typeof fetch !== 'function' || typeof c.decodeAudioData !== 'function') return;
    horseLoading = true;
    Object.keys(HORSE_FILES).forEach(key => {
      if (horseBuf[key] !== undefined || horseFailed[key]) return;
      horseBuf[key] = null;   /* 로딩 중 표시 */
      try {
        fetch(HORSE_FILES[key], { cache: 'force-cache' })
          .then(r => { if (!r || !r.ok) throw new Error('http ' + (r && r.status)); return r.arrayBuffer(); })
          .then(ab => new Promise((res, rej) => {
            let done = false;
            const ok = buf => { if (!done) { done = true; res(buf); } };
            const no = () => { if (!done) { done = true; rej(new Error('decode')); } };
            try { const p = c.decodeAudioData(ab, ok, no); if (p && p.then) p.then(ok, no); } catch (e) { no(); }
          }))
          .then(buf => { if (buf) horseBuf[key] = buf; else { horseBuf[key] = null; horseFailed[key] = true; } })
          .catch(() => { horseBuf[key] = null; horseFailed[key] = true; });
      } catch (e) { horseBuf[key] = null; horseFailed[key] = true; }
    });
  }

  function playHorse(key, gain, rate) {
    if (!enabled) return false;
    if (!ensure()) return false;
    const buf = horseBuf[key];
    if (!buf) return false;
    try {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      if (rate && src.playbackRate) src.playbackRate.value = rate;
      const g = ctx.createGain();
      g.gain.value = gain == null ? 0.92 : gain;
      src.connect(g); g.connect(master);
      if (key === 'entryBugle') {
        /* 이전에 남아 있던 입장 나팔 노드는 먼저 끊고 새 노드를 추적한다 */
        const old = entrySrc, oldG = entrySrcGain;
        if (old) { try { old.onended = null; old.stop(0); old.disconnect(); } catch (e) { /* noop */ } }
        if (oldG) { try { oldG.disconnect(); } catch (e) { /* noop */ } }
        entrySrc = src; entrySrcGain = g;
        src.onended = () => { if (entrySrc === src) { entrySrc = null; entrySrcGain = null; } };
      }
      src.start(0);
      horsePlays[key] = (horsePlays[key] || 0) + 1;
      return true;
    } catch (e) { return false; }
  }

  const SFX = {
    click() { tone(720, 0.05, 'triangle', 0.08, 520); },
    select() { tone(880, 0.06, 'triangle', 0.09, 1100); },
    flip() { noise(0.09, 2400, 0.8, 0.12, null, 'highpass'); tone(420, 0.05, 'sine', 0.05, 300); },
    /* 화투장 내리치기 — 딱! / 쫙! (짧은 bandpass 크랙 + 낮은 우드 쿵 + 클릭 트랜지언트) */
    slap() {
      if (!ensure()) return;
      const t0 = now();
      // 딱! — 날카로운 클릭 트랜지언트
      noise(0.018, 5400, 0.7, 0.55, t0, 'highpass');
      tone(2900, 0.012, 'square', 0.22, 1400, t0);
      // 쫙! — 플라스틱 화투가 매트를 때리는 밴드패스 크랙
      noise(0.06, 2300, 1.1, 0.66, t0, 'bandpass');
      noise(0.15, 1150, 0.6, 0.44, t0 + 0.012, 'bandpass');
      // 묵직한 우드 쿵
      tone(155, 0.17, 'sine', 0.58, 56, t0);
      tone(250, 0.07, 'triangle', 0.22, 110, t0);
      // 카드가 살짝 튀는 두 번째 미세 타격
      noise(0.03, 3600, 1.4, 0.24, t0 + 0.05, 'bandpass');
    },
    place() { SFX.slap(); },
    /* 같은 그림 맞았을 때 — 경쾌하고 찰진 쪽! / 짝! (피치 슬라이드 팝 + 밝은 더블 클릭 + 고음 포인트) */
    match() {
      if (!ensure()) return;
      const t0 = now();
      // 짝! — 첫 타격
      noise(0.022, 4400, 0.9, 0.5, t0, 'highpass');
      tone(560, 0.095, 'triangle', 0.5, 1080, t0);
      tone(940, 0.07, 'sine', 0.28, 1560, t0);
      // 쪽! — 살짝 늦게 오는 두 번째 팝
      noise(0.028, 3500, 1.0, 0.44, t0 + 0.078, 'highpass');
      tone(1280, 0.085, 'triangle', 0.32, 1820, t0 + 0.078);
      // 살짝 울리는 고음 포인트
      tone(2093, 0.24, 'sine', 0.15, 2637, t0 + 0.09);
      tone(1568, 0.16, 'triangle', 0.1, null, t0 + 0.11);
    },
    capture() { SFX.match(); },
    /* 쪽 룰(빈 바닥 짝 + 더미 뒤집기 짝) — 한층 더 강렬한 쪽!! */
    jjeok() {
      if (!ensure()) return;
      const t0 = now();
      // 묵직한 임팩트
      tone(165, 0.2, 'sine', 0.62, 60, t0);
      noise(0.026, 5400, 0.8, 0.58, t0, 'highpass');
      // 쪽! — 강렬한 피치 슬라이드 팝
      tone(520, 0.11, 'triangle', 0.6, 1260, t0 + 0.01);
      tone(790, 0.1, 'square', 0.2, 1580, t0 + 0.01);
      // 쪽-쪽! — 두 번째 팝과 고음 울림
      noise(0.03, 3900, 1.0, 0.5, t0 + 0.09, 'highpass');
      tone(1120, 0.11, 'triangle', 0.42, 1800, t0 + 0.09);
      tone(2093, 0.34, 'sine', 0.2, 3136, t0 + 0.12);
      tone(1760, 0.2, 'triangle', 0.14, null, t0 + 0.14);
    },
    ddadak() {
      for (let i = 0; i < 3; i++) { noise(0.045, 2800 + i * 500, 2.0, 0.3, now() + i * 0.075); tone(520 + i * 180, 0.08, 'triangle', 0.12, null, now() + i * 0.075); }
    },
    ppuk() {
      tone(150, 0.22, 'sine', 0.38, 55);
      noise(0.16, 500, 0.8, 0.3);
      noise(0.1, 1600, 1.2, 0.14, now() + 0.06);
    },
    jappuk() {
      tone(170, 0.24, 'sine', 0.4, 60);
      noise(0.14, 700, 0.8, 0.3);
      tone(520, 0.16, 'triangle', 0.16, 780, now() + 0.1);
      tone(780, 0.2, 'triangle', 0.16, 1040, now() + 0.2);
    },
    sweep() {
      if (!ensure()) return;
      const t0 = now();
      noise(0.3, 900, 0.6, 0.28, t0, 'bandpass');
      tone(300, 0.3, 'sawtooth', 0.08, 1400, t0);
      noise(0.1, 3000, 1.5, 0.24, t0 + 0.26);
    },
    shake() {
      for (let i = 0; i < 6; i++) { noise(0.045, 1800 + (i % 2) * 900, 1.4, 0.22, now() + i * 0.055); tone(210 + i * 20, 0.05, 'square', 0.07, 160, now() + i * 0.055); }
      tone(330, 0.4, 'triangle', 0.14, 660, now() + 0.3);
    },
    bomb() {
      if (!ensure()) return;
      const t0 = now();
      tone(110, 0.6, 'sine', 0.55, 34, t0);
      noise(0.5, 300, 0.5, 0.5, t0, 'lowpass');
      noise(0.2, 2200, 1, 0.3, t0);
      tone(220, 0.3, 'sawtooth', 0.12, 80, t0 + 0.04);
    },
    godori() {
      if (!ensure()) return;
      const t0 = now();
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((f, i) => {
        tone(f, 0.22, 'triangle', 0.2, null, t0 + i * 0.085);
        tone(f * 2, 0.16, 'sine', 0.07, null, t0 + i * 0.085);
      });
      tone(1568, 0.5, 'triangle', 0.18, 2093, t0 + 0.45);
    },
    go(level) {
      if (!ensure()) return;
      const t0 = now();
      const lv = Math.max(1, Math.min(5, level || 1));
      // 쿵! 하는 임팩트
      tone(120 - lv * 8, 0.55, 'sine', 0.5 + lv * 0.04, 36, t0);
      noise(0.35, 260 + lv * 60, 0.5, 0.4, t0, 'lowpass');
      // 우렁찬 금관 화음 (고 레벨일수록 화음이 두터움)
      const rootN = 196 * Math.pow(2, (lv - 1) / 12);
      [1, 1.25, 1.5, 2].slice(0, lv >= 3 ? 4 : 3).forEach((m, i) => {
        tone(rootN * m, 0.55 + lv * 0.08, 'sawtooth', 0.07 + lv * 0.012, rootN * m * 1.02, t0 + 0.03 + i * 0.03);
        tone(rootN * m * 2, 0.45, 'triangle', 0.06, null, t0 + 0.05 + i * 0.03);
      });
      if (lv >= 3) {
        tone(1568, 0.35, 'triangle', 0.14, 2349, t0 + 0.28);
        tone(2349, 0.5, 'triangle', 0.12, null, t0 + 0.42);
      }
      tone(300, 0.25, 'square', 0.09, 900, t0 + 0.16);
    },
    gallop(durMs, level) {
      if (!ensure()) return;
      const t0 = now();
      const dur = (durMs || 1050) / 1000;
      const lv = Math.max(1, Math.min(5, level || 1));
      // 바람 가르는 소리
      noise(dur, 600, 0.4, 0.22 + lv * 0.03, t0, 'bandpass');
      noise(dur * 0.8, 1800, 0.6, 0.1 + lv * 0.02, t0 + 0.08, 'highpass');
      // 말굽 다그닥 — 갤럽 4박자(다-다-다-다그닥) 반복, 점점 빨라짐
      let t = 0.04;
      let beat = 0;
      const pattern = [0.062, 0.062, 0.062, 0.115];
      while (t < dur - 0.05) {
        const speedUp = 1 - 0.18 * (t / dur);
        const gap = pattern[beat % 4] * speedUp;
        const strong = beat % 4 === 3 || beat % 4 === 0;
        // 말굽 소리: 낮은 탄성 + 딱딱한 클릭
        tone(150 + (beat % 3) * 14, 0.06, 'sine', strong ? 0.3 : 0.2, 70, t0 + t);
        noise(0.035, strong ? 1400 : 1900, 1.2, strong ? 0.24 : 0.15, t0 + t, 'bandpass');
        if (lv >= 3 && beat % 4 === 3) tone(1750, 0.08, 'triangle', 0.07, 2100, t0 + t);
        t += gap; beat++;
      }
      // 도착지의 울림
      noise(0.25, 300, 0.5, 0.22, t0 + dur - 0.06, 'lowpass');
    },
    stop() {
      if (!ensure()) return;
      const t0 = now();
      [392, 523.25, 659.25, 783.99].forEach((f, i) => tone(f, 0.9, 'triangle', 0.16, null, t0 + i * 0.05));
      tone(1046.5, 0.9, 'triangle', 0.14, null, t0 + 0.22);
    },
    win() {
      if (!ensure()) return;
      const t0 = now();
      const seq = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
      seq.forEach((f, i) => {
        tone(f, 0.34, 'triangle', 0.2, null, t0 + i * 0.11);
        tone(f / 2, 0.3, 'sine', 0.1, null, t0 + i * 0.11);
      });
      [1046.5, 1318.5, 1567.98, 2093].forEach(f => tone(f, 0.9, 'triangle', 0.1, null, t0 + 0.72));
      noise(0.4, 5000, 0.8, 0.12, t0 + 0.68, 'highpass');
    },
    lose() {
      if (!ensure()) return;
      const t0 = now();
      [440, 392, 329.63, 261.63].forEach((f, i) => tone(f, 0.45, 'triangle', 0.16, null, t0 + i * 0.17));
    },
    nagari() {
      if (!ensure()) return;
      const t0 = now();
      tone(330, 0.35, 'triangle', 0.16, 294, t0);
      tone(294, 0.5, 'triangle', 0.14, 247, t0 + 0.28);
    },
    coin() {
      if (!ensure()) return;
      const t0 = now();
      tone(1318.5, 0.12, 'triangle', 0.16, null, t0);
      tone(1760, 0.22, 'triangle', 0.16, null, t0 + 0.07);
      tone(2093, 0.3, 'triangle', 0.12, null, t0 + 0.14);
    }
  };

  function fire(name, a, b) {
    if (!enabled) return;
    try { if (SFX[name]) SFX[name](a, b); } catch (e) { /* audio must never break the game */ }
  }

  root.GostopSound = {
    play(name, a, b) { fire(name, a, b); },
    playSlap() { fire('slap'); },
    playMatch() { fire('match'); },
    playJjok() { fire('jjeok'); },
    unlock() {
      unlocked = true;
      const c = ensure();
      if (!c) return;
      loadHorseBuffers();
      if (c.state !== 'running') { try { const p = c.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* noop */ } }
      /* 무음 버퍼를 한 번 흘려보내 Android/iOS 오디오 파이프라인을 확실히 깨운다 */
      try {
        const b = c.createBuffer(1, 1, 22050);
        const s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); s.start(0);
      } catch (e) { /* noop */ }
    },
    isUnlocked() { return unlocked; },
    state() { return ctx ? ctx.state : 'none'; },
    /* 말울음 MP3 훅 — 재생했으면 true, 로딩 실패/꺼짐이면 false (호출부가 합성음으로 폴백) */
    playGoNeigh() { return playHorse('goNeigh', 0.92, 1); },
    playShortWhinny() { return playHorse('shortWhinny', 0.9, 1); },
    playPpukSnort() { return playHorse('ppukSnort', 0.95, 0.85); },
    playStopWin() { return playHorse('stopWin', 0.95, 1); },
    /* 입장 나팔 훅 — 소리 OFF·미로딩이면 조용히 false */
    playEntryBugle() { return playHorse('entryBugle', 0.95, 1); },
    /* 입장 나팔 HTMLAudioElement 즉시 재생 시도 — Promise<boolean> */
    playEntryBugleImmediate,
    /* 입장 나팔 정지 — 그만하기·복귀·화면 이탈 시 즉시 끊는다 */
    stopEntryBugle,
    entryAudioBusy() { return entryAudioBusy; },
    entryBuglePlaying() {
      const a = !!(entryAudioEl && !entryAudioEl.paused && !entryAudioEl.ended);
      return a || !!entrySrc;
    },
    horseState() {
      const o = {};
      Object.keys(HORSE_FILES).forEach(k => { o[k] = !!horseBuf[k]; });
      return { loaded: o, failed: Object.keys(horseFailed), plays: Object.assign({}, horsePlays), audioPlays: entryAudioPlays, stops: entryStops };
    },
    preloadHorse() { loadHorseBuffers(); },
    setEnabled(v) { enabled = !!v; if (!enabled) stopEntryBugle(); },
    isEnabled() { return enabled; }
  };
})(typeof window !== 'undefined' ? window : this);
