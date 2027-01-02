/* ============================================================
   v39 — 레드마 슬롯 대기 창(lobby.html) · 멀티 슬롯(multi.html) 사이버틱 우주 배경
   v40 — 적토마(index.html, html[data-machine="redma"] 다크 테마) 배경으로도 적용
   · Canvas 2D 하나로: 다층 별빛(반짝임 + 아주 느린 패럴랙스 이동) · 가끔 지나가는 은은한 유성 · 떠도는 빛 입자
   · 30fps 상한 · 숨김 탭에서는 정지 · prefers-reduced-motion 이면 움직임 없이 1장만 그림
   · 포세이돈·야인시대·카지노 로열(data-machine=poseidon|yain|casino)에서는 마운트하지 않는다 · 적토마 라이트 테마에서는 정지·숨김
   ============================================================ */
(function () {
  'use strict';

  function boot() {
    var cv = document.getElementById('redmaSpaceSky');
    if (!cv || !cv.getContext || cv.__rsb) return;
    /* v40 — 머신 판별: html[data-machine] 이 있으면 적토마(redma)에서만 마운트. 포세이돈·야인시대·카지노 로열은 즉시 종료 */
    var root = document.documentElement;
    var machine = root.getAttribute('data-machine');
    if (machine && machine !== 'redma') return;
    function enabled() { return !(machine === 'redma' && root.getAttribute('data-theme') === 'light'); }
    cv.__rsb = true;
    var ctx = cv.getContext('2d');
    if (!ctx) return;

    var reduce = false;
    try { reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) {}

    var W = 1, H = 1, DPR = 1;
    var stars = [], motes = [], shoot = null, nextShoot = 0;
    var last = 0, raf = 0, running = false;

    /* 빛 점 스프라이트 — 매 프레임 그라디언트를 새로 만들지 않고 미리 그려 둔 것을 drawImage */
    var SPR = {};
    function sprite(rgb) {
      var s = document.createElement('canvas'); s.width = s.height = 32;
      var g = s.getContext('2d');
      var gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
      gr.addColorStop(0, 'rgba(' + rgb + ',1)');
      gr.addColorStop(0.26, 'rgba(' + rgb + ',.82)');
      gr.addColorStop(0.58, 'rgba(' + rgb + ',.22)');
      gr.addColorStop(1, 'rgba(' + rgb + ',0)');
      g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
      return s;
    }
    var STAR_C = ['255,255,255', '207,233,255', '165,243,252', '221,214,254', '253,230,138'];
    var MOTE_C = ['34,211,238', '139,92,246', '56,189,248', '217,70,239'];
    STAR_C.concat(MOTE_C).forEach(function (c) { SPR[c] = sprite(c); });

    function rand(a, b) { return a + Math.random() * (b - a); }
    function wrap01(v) { v = v % 1; return v < 0 ? v + 1 : v; }

    function seed() {
      /* 별 개수: 화면 넓이에 비례 (모바일 ~80 · PC ~170) */
      var n = Math.max(64, Math.min(190, Math.round(W * H / 3900)));
      stars = [];
      for (var i = 0; i < n; i++) {
        var z = Math.random() * Math.random() * Math.random() + 0.18;   /* 먼 별 많게 · 가까운 별 적게 */
        if (z > 1) z = 1;
        var c = Math.random();
        stars.push({
          x: Math.random(), y: Math.random(), z: z,
          size: 3.4 + z * 8.4,                       /* 스프라이트 표시 크기(px) — 중심 핵은 그 1/3 */
          tw: rand(0.0006, 0.0024), ph: rand(0, Math.PI * 2),
          a: 0.30 + z * 0.60,
          c: c < 0.6 ? STAR_C[0] : (c < 0.82 ? STAR_C[1] : (c < 0.92 ? STAR_C[2] : (c < 0.97 ? STAR_C[3] : STAR_C[4])))
        });
      }
      /* 떠도는 빛 입자 (사이버 네온 글로우) — 천천히 위로 */
      motes = [];
      var mn = W < 560 ? 6 : 10;
      for (var k = 0; k < mn; k++) {
        motes.push({
          x: Math.random(), y: Math.random(),
          r: rand(14, 34),
          vx: rand(-0.000006, 0.000006), vy: rand(-0.000013, -0.000005),
          ph: rand(0, Math.PI * 2), tw: rand(0.0004, 0.0009),
          a: rand(0.10, 0.26),
          c: MOTE_C[k % MOTE_C.length]
        });
      }
      shoot = null;
      nextShoot = 1500;
    }

    function resize() {
      var w = window.innerWidth || document.documentElement.clientWidth || 390;
      var h = window.innerHeight || document.documentElement.clientHeight || 844;
      DPR = Math.min(2, window.devicePixelRatio || 1);
      W = w; H = h;
      cv.width = Math.max(1, Math.round(w * DPR));
      cv.height = Math.max(1, Math.round(h * DPR));
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      seed();
      if (reduce) draw(0);
    }

    function spawnShoot(now) {
      var narrow = W < 620;                           /* 폰: 카드가 화면을 덮어 위쪽 여백(헤더 위·옆)을 얕게 가로지르게 */
      var fromLeft = Math.random() < 0.5;
      var dir = fromLeft ? 1 : -1;
      var ang = narrow ? rand(0.07, 0.19) : rand(0.26, 0.44);   /* 수평에서 아래로 기우는 각도 */
      var sx = fromLeft ? rand(-0.05, 0.25) * W : rand(0.75, 1.05) * W;
      var sy = narrow ? rand(0.012, 0.072) * H : rand(0.02, 0.60) * H;
      var L = narrow ? rand(0.62, 0.92) * W : rand(0.26, 0.40) * Math.max(W, H);
      shoot = {
        x0: sx, y0: sy,
        dx: dir * Math.cos(ang) * L, dy: Math.sin(ang) * L,
        len: Math.min(L * 0.44, 148),
        dur: rand(900, 1350), t0: now
      };
      nextShoot = now + rand(5200, 10500);
    }

    function step(dt, now) {
      var i, s, m;
      /* 별: 아주 느린 패럴랙스 이동 (가까운 별이 조금 더 빠르게) + 반짝임 위상은 draw 에서 시간으로 계산 */
      for (i = 0; i < stars.length; i++) {
        s = stars[i];
        s.x = wrap01(s.x - s.z * dt * 0.0000022);
        s.y = wrap01(s.y + s.z * dt * 0.0000008);
      }
      for (i = 0; i < motes.length; i++) {
        m = motes[i];
        m.x = wrap01(m.x + m.vx * dt);
        m.y = m.y + m.vy * dt;
        if (m.y < -0.12) { m.y = 1.12; m.x = Math.random(); }
      }
      if (!shoot && now >= nextShoot) spawnShoot(now);
      if (shoot && now - shoot.t0 > shoot.dur) { shoot = null; if (now >= nextShoot) nextShoot = now + rand(5200, 10500); }
    }

    function draw(now) {
      var i, s, m, px, py, tw, al;
      ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter';

      /* 1) 별빛 — 미세 반짝임 */
      for (i = 0; i < stars.length; i++) {
        s = stars[i];
        tw = 0.70 + 0.30 * Math.sin(now * s.tw + s.ph);
        al = s.a * tw;
        if (al <= 0.02) continue;
        px = s.x * W; py = s.y * H;
        ctx.globalAlpha = al;
        ctx.drawImage(SPR[s.c], px - s.size * 0.5, py - s.size * 0.5, s.size, s.size);
      }

      /* 2) 빛 입자 — 천천히 떠오르며 숨쉬듯 밝아짐 */
      for (i = 0; i < motes.length; i++) {
        m = motes[i];
        al = m.a * (0.72 + 0.28 * Math.sin(now * m.tw + m.ph));
        px = (m.x + Math.sin(now * m.tw * 0.6 + m.ph) * 0.012) * W; py = m.y * H;
        ctx.globalAlpha = al;
        ctx.drawImage(SPR[m.c], px - m.r, py - m.r, m.r * 2, m.r * 2);
      }

      /* 3) 유성 — 가끔 한 줄기, 꼬리는 뒤로 흐리게 */
      if (shoot) {
        var p = (now - shoot.t0) / shoot.dur;
        if (p < 0) p = 0; if (p > 1) p = 1;
        var e = 1 - (1 - p) * (1 - p);                 /* 살짝 감속하는 듯한 궤적 */
        var hx = shoot.x0 + shoot.dx * e, hy = shoot.y0 + shoot.dy * e;
        var d = Math.sqrt(shoot.dx * shoot.dx + shoot.dy * shoot.dy) || 1;
        var ux = shoot.dx / d, uy = shoot.dy / d;
        var tl = shoot.len * (0.45 + 0.55 * Math.min(1, p * 3));
        var tx = hx - ux * tl, ty = hy - uy * tl;
        var env = p < 0.16 ? p / 0.16 : (1 - p) / 0.84;
        if (env < 0) env = 0;
        var gr = ctx.createLinearGradient(hx, hy, tx, ty);
        gr.addColorStop(0, 'rgba(214,244,255,' + (0.82 * env).toFixed(3) + ')');
        gr.addColorStop(0.35, 'rgba(125,211,252,' + (0.34 * env).toFixed(3) + ')');
        gr.addColorStop(1, 'rgba(125,211,252,0)');
        ctx.globalAlpha = 1;
        ctx.strokeStyle = gr;
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(tx, ty); ctx.stroke();
        ctx.globalAlpha = 0.85 * env;
        ctx.drawImage(SPR[STAR_C[1]], hx - 8, hy - 8, 16, 16);
      }

      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    function tick(ts) {
      if (!running) return;
      raf = requestAnimationFrame(tick);
      if (ts - last < 32) return;                       /* 30fps 상한 — GPU·발열 부담 최소 */
      var dt = last ? Math.min(72, ts - last) : 16;
      last = ts;
      step(dt, ts);
      draw(ts);
    }
    function start() {
      if (running || reduce || !enabled()) return;
      running = true; last = 0; raf = requestAnimationFrame(tick);
    }
    function stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }

    var rzT = null;
    window.addEventListener('resize', function () { if (rzT) clearTimeout(rzT); rzT = setTimeout(resize, 140); });
    window.addEventListener('orientationchange', function () { if (rzT) clearTimeout(rzT); rzT = setTimeout(resize, 220); });
    document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); else start(); });

    /* v40 — 적토마 라이트/다크 전환 시 캔버스도 함께 정지·재개 */
    if (machine === 'redma' && window.MutationObserver) {
      try {
        new MutationObserver(function () {
          if (enabled()) { if (!reduce) start(); }
          else stop();
        }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
      } catch (e) {}
    }

    resize();
    if (!reduce && enabled()) start();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
