/* 레드마 고스톱 · 고(GO) 질주 연출 — 레드마리오 3D 경주마+기수 스프라이트 갤럽 (Canvas 2D · 60fps) */
(function (root) {
  'use strict';

  let canvas = null, ctx = null;
  let raf = null;
  let running = false;
  let dpr = 1, W = 0, H = 0;

  // ---- 3D 말+기수 스프라이트 (전신 확장 / 갤럽 수축 2프레임 사이클) ----
  const SPR = { a: null, b: null };
  function loadSprites() {
    if (SPR._p) return SPR._p;
    const mk = src => new Promise(res => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = () => res(null);
      im.src = src;
    });
    SPR._p = Promise.all([mk('assets/gallop/horse_a.webp'), mk('assets/gallop/horse_b.webp')]).then(([a, b]) => {
      SPR.a = a; SPR.b = b; return !!(a && b);
    });
    return SPR._p;
  }
  loadSprites();

  function ensureCanvas() {
    if (canvas) return true;
    canvas = document.getElementById('gallopCanvas');
    if (!canvas) return false;
    ctx = canvas.getContext('2d');
    resize();
    return true;
  }
  function resize() {
    if (!canvas) return;
    dpr = Math.min(1.5, root.devicePixelRatio || 1);
    W = root.innerWidth; H = root.innerHeight;
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
  }

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;

  // ---- 파티클 ----
  function emitDust(ps, x, y, scale, lv, count) {
    for (let i = 0; i < count; i++) {
      ps.push({
        kind: 'dust', x: x + (Math.random() - 0.5) * 34 * scale, y: y + (Math.random() - 0.5) * 8 * scale,
        vx: -(90 + Math.random() * 150) * scale, vy: -(20 + Math.random() * 80) * scale,
        life: 0, max: 0.42 + Math.random() * 0.3, r: (6 + Math.random() * 10) * scale,
        col: lv >= 3 ? '255,214,120' : '224,202,164'
      });
    }
    if (lv >= 2) {
      for (let i = 0; i < count; i++) {
        ps.push({
          kind: 'spark', x: x + (Math.random() - 0.5) * 24 * scale, y: y,
          vx: -(140 + Math.random() * 320) * scale, vy: -(70 + Math.random() * 220) * scale,
          life: 0, max: 0.24 + Math.random() * 0.26, r: (2.2 + Math.random() * 2.6) * scale,
          col: lv >= 3 ? '255,228,140' : '255,156,66'
        });
      }
    }
  }
  function updateParticles(ps, dt) {
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i]; p.life += dt;
      if (p.life >= p.max) { ps.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.kind === 'dust') { p.vy += 44 * dt; p.vx *= 0.96; }
      else { p.vy += 560 * dt; }
    }
  }
  function drawParticles(ps) {
    for (const p of ps) {
      const a = 1 - p.life / p.max;
      if (p.kind === 'dust') {
        ctx.fillStyle = `rgba(${p.col},${(a * 0.5).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1 + (1 - a) * 1.7), 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = `rgba(${p.col},${Math.min(1, a * 1.6).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0.4, p.r * a), 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = `rgba(${p.col},${(a * 0.7).toFixed(3)})`; ctx.lineWidth = p.r * 0.8; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); ctx.stroke();
      }
    }
  }

  // ---- 장면 설정 ----
  function makeScene(lv) {
    const sprH = clamp(Math.min(H * 0.44, W * 0.62), 168, 400) * (1 + (lv - 1) * 0.045);
    const sprW = sprH * (611 / 400);
    const groundY = H * 0.72;
    const startX = -sprW * 0.62 - 40;
    const endX = W + sprW * 0.62 + 40;
    const strideDur = 320 - lv * 8;           // 한 갤럽 사이클(a→b→a)
    const duration = 1000 + lv * 55;
    return { lv, sprH, sprW, groundY, startX, endX, strideDur, duration };
  }

  function progressOf(sc, elapsed) {
    const p = clamp(elapsed / sc.duration, 0, 1);
    return { p, frac: 0.5 - 0.5 * Math.cos(Math.PI * Math.pow(p, 0.82)) };
  }

  // 스프라이트 한 장 그리기 (bob·피치·스트레치 포함)
  function drawSprite(x, groundY, w, h, frame, u, lv, ghost) {
    const img = frame === 0 ? SPR.a : SPR.b;
    if (!img) return;
    const amp = h * 0.045;
    const rise = frame === 0 ? -amp * Math.sin(Math.PI * u) : amp * 0.55 * Math.sin(Math.PI * u);
    const pitch = (frame === 0 ? -0.032 : 0.028) * Math.sin(Math.PI * u);
    const stretch = frame === 0 ? 1 + 0.035 * Math.sin(Math.PI * u) : 1 - 0.025 * Math.sin(Math.PI * u);
    ctx.save();
    ctx.translate(x, groundY + rise);
    ctx.rotate(pitch);
    ctx.scale(stretch, 1 / Math.sqrt(stretch));
    ctx.drawImage(img, -w / 2, -h + h * 0.035, w, h);
    ctx.restore();
  }

  function drawScene(sc, elapsed, particles) {
    const { lv, sprH: h, sprW: w, groundY, startX, endX, strideDur, duration } = sc;
    const { p, frac } = progressOf(sc, elapsed);
    const horseX = lerp(startX, endX, frac);
    const half = strideDur / 2;
    const frame = Math.floor(elapsed / half) % 2;
    const u = (elapsed % half) / half;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // ---- 속도선 ----
    const alpha = 0.08 + 0.24 * Math.sin(Math.PI * p);
    for (let i = 0; i < 18; i++) {
      const ly = groundY - h * 0.92 + ((i * 0.37) % 1) * h * 0.95;
      const speed = 1000 + (i % 5) * 300;
      const lx = ((i * 197 + elapsed * speed / 1000 * (0.82 + (i % 3) * 0.14)) % (W + 560)) - 280;
      const len = (80 + (i % 4) * 56) * (h / 300) * (0.45 + 0.7 * Math.sin(Math.PI * p));
      ctx.strokeStyle = lv >= 3 ? `rgba(255,224,150,${(alpha * 1.5).toFixed(3)})` : `rgba(236,242,252,${alpha.toFixed(3)})`;
      ctx.lineWidth = 1.6 + (i % 3) * 1.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx - len, ly); ctx.stroke();
    }
    // 지면 먼지 띠
    const gg = ctx.createLinearGradient(0, groundY - h * 0.06, 0, groundY + h * 0.2);
    gg.addColorStop(0, 'rgba(226,200,150,0)');
    gg.addColorStop(0.45, `rgba(226,200,150,${(0.24 * Math.sin(Math.PI * p)).toFixed(3)})`);
    gg.addColorStop(1, 'rgba(226,200,150,0)');
    ctx.fillStyle = gg;
    ctx.fillRect(horseX - w * 0.9, groundY - h * 0.06, w * 0.9, h * 0.28);

    // 바닥 그림자
    const crouch = frame === 0 ? -Math.sin(Math.PI * u) * 0.05 : Math.sin(Math.PI * u) * 0.03;
    ctx.fillStyle = `rgba(0,0,0,${(0.32 - crouch * 1.2).toFixed(3)})`;
    ctx.beginPath(); ctx.ellipse(horseX - w * 0.02, groundY + h * 0.03, w * 0.36, h * 0.05, 0, 0, Math.PI * 2); ctx.fill();

    // ---- 3고+ 금빛 오라 ----
    if (lv >= 3) {
      const cxg = horseX, cyg = groundY - h * 0.42;
      const grd = ctx.createRadialGradient(cxg, cyg, 20, cxg, cyg, w * 0.62);
      grd.addColorStop(0, `rgba(255,214,120,${(0.36 * Math.sin(Math.PI * p)).toFixed(3)})`);
      grd.addColorStop(0.55, `rgba(255,150,60,${(0.15 * Math.sin(Math.PI * p)).toFixed(3)})`);
      grd.addColorStop(1, 'rgba(255,150,60,0)');
      ctx.fillStyle = grd;
      ctx.fillRect(cxg - w * 0.7, cyg - h * 0.75, w * 1.4, h * 1.35);
    }

    // ---- 3고+ 잔상 (편대 질주) ----
    if (lv >= 3) {
      for (let gI = 2; gI >= 1; gI--) {
        ctx.save();
        ctx.globalAlpha = 0.15 - gI * 0.05;
        const gf = Math.floor((elapsed - gI * 45) / half) % 2;
        drawSprite(horseX - gI * w * 0.26, groundY, w, h, Math.max(0, gf), u, lv, true);
        ctx.restore();
      }
    }

    // ---- 스피드 스미어 ----
    ctx.save();
    ctx.globalAlpha = 0.22;
    drawSprite(horseX - w * 0.045, groundY, w, h, frame, u, lv, true);
    ctx.restore();

    // ---- 본체 ----
    drawSprite(horseX, groundY, w, h, frame, u, lv, false);

    // ---- 먼지/불꽃 ----
    drawParticles(particles);

    // ---- 3고+ 엣지 금빛 플래시 ----
    if (lv >= 3) {
      const a = 0.3 * Math.sin(Math.PI * p);
      const eg = ctx.createLinearGradient(0, 0, 0, H);
      eg.addColorStop(0, `rgba(255,200,90,${a.toFixed(3)})`);
      eg.addColorStop(0.24, 'rgba(255,200,90,0)');
      eg.addColorStop(0.76, 'rgba(255,200,90,0)');
      eg.addColorStop(1, `rgba(255,150,50,${a.toFixed(3)})`);
      ctx.fillStyle = eg; ctx.fillRect(0, 0, W, H);
    }
    return horseX;
  }

  // 프레임 전환(발굽 박차는 순간)마다 흙먼지/불꽃 분사
  function beatEmit(sc, elapsed, prevBeat, particles) {
    const half = sc.strideDur / 2;
    const beat = Math.floor(elapsed / half);
    if (beat !== prevBeat) {
      const { frac } = progressOf(sc, elapsed);
      const horseX = lerp(sc.startX, sc.endX, frac);
      const frame = beat % 2;
      const sc2 = sc.sprH / 300;
      // 뒷발(박차) → 앞발 착지
      if (frame === 0) emitDust(particles, horseX - sc.sprW * 0.24, sc.groundY + 3, sc2 * 1.1, sc.lv, sc.lv >= 3 ? 8 : 6);
      else emitDust(particles, horseX + sc.sprW * 0.22, sc.groundY + 3, sc2, sc.lv, sc.lv >= 3 ? 6 : 4);
      if (sc.lv >= 3) emitDust(particles, horseX - sc.sprW * 0.05, sc.groundY + 2, sc2 * 0.7, sc.lv, 3);
    }
    return beat;
  }

  // ---- 메인 연출 ----
  // opts: { duration, freezeAt(ms, 정지 캡처용) }
  function run(level, opts) {
    if (!ensureCanvas()) return Promise.resolve();
    opts = opts || {};
    const lv = Math.max(1, Math.min(5, level || 1));
    return loadSprites().then(() => {
      resize();
      canvas.style.display = 'block';
      const sc = makeScene(lv);
      if (opts.duration) sc.duration = opts.duration;

      // 정지 프레임 모드: freezeAt 시점을 미리 시뮬레이션해 한 프레임만 그림
      if (opts.freezeAt != null) {
        const particles = [];
        let prevBeat = -1;
        const step = 16;
        for (let e = 0; e <= opts.freezeAt; e += step) {
          prevBeat = beatEmit(sc, e, prevBeat, particles);
          updateParticles(particles, step / 1000);
        }
        beatEmit(sc, opts.freezeAt, prevBeat, particles);
        drawScene(sc, opts.freezeAt, particles);
        running = false;
        return;
      }

      running = true;
      const particles = [];
      let prevBeat = -1;
      let last = performance.now(), t0 = last;
      return new Promise(resolve => {
        function frame(now) {
          if (!running) { resolve(); return; }
          const elapsed = now - t0;
          const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000)); last = now;
          prevBeat = beatEmit(sc, elapsed, prevBeat, particles);
          updateParticles(particles, dt);
          drawScene(sc, elapsed, particles);
          if (elapsed >= sc.duration) {
            running = false;
            canvas.style.display = 'none';
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, W, H);
            resolve(); return;
          }
          raf = requestAnimationFrame(frame);
        }
        raf = requestAnimationFrame(frame);
      });
    });
  }

  function stop() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    if (canvas && ctx) { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H); canvas.style.display = 'none'; }
  }

  root.GostopGallop = { run, stop, resize };
})(typeof window !== 'undefined' ? window : this);
