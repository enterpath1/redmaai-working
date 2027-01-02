/* ============================================================
   v41 — 야인시대(html[data-machine="yain"]) 전용 날씨 연출
   · 비 오는 느와르 뒷배경: 얇고 은은한 사선 빗줄기 + 가끔 바닥 잔물결 + 느린 물안개
     (번쩍임·번개·강한 글로우 없음 · 눈이 편안한 저대비)
   · 60초 연속 사인파 낮↔밤 자동 전환: 밤 → 푸른 여명 → 흐린 낮 → 어스름 노을 → 밤
     (매 프레임 조금씩 연속 보간 — 계단식 전환 없음. CSS 변수 --yw-day · --yw-dawn · --yw-dusk)
   · .app(z1) 아래(z0) · pointer-events:none · 30fps 상한 · 숨김 탭에서는 정지
   · prefers-reduced-motion 이면 빗줄기 정지 화면 1장만 그림
   · 다른 머신(redma·poseidon·casino)에서는 즉시 종료 — 세 머신 무영향
   ============================================================ */
(function () {
  'use strict';

  function boot() {
    var root = document.documentElement;
    if (root.getAttribute('data-machine') !== 'yain') return;
    var cv = document.getElementById('ywRain');
    var box = document.getElementById('yainWeather');
    if (!cv || !box || cv.__yw) return;
    var ctx = cv.getContext && cv.getContext('2d');
    if (!ctx) return;
    cv.__yw = true;

    var reduce = false;
    try { reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) {}

    var W = 1, H = 1, DPR = 1;
    var drops = [], rings = [], ringT = 0;
    var last = 0, raf = 0, running = false, t0 = 0;
    var CYCLE = 60000;                       /* 60초에 한 번 밤 ↔ 낮 (연속 사인파) */
    var state = { t: 0, day: 0, dawn: 0, dusk: 0, drops: 0, rings: 0, running: false };

    function rand(a, b) { return a + Math.random() * (b - a); }

    function newDrop(z, anywhere) {
      if (z === undefined) z = Math.random();
      var len = (W < 620 ? 11 : 14) + z * (W < 620 ? 17 : 27);
      return {
        x: rand(-0.10 * W, 1.12 * W), y: anywhere ? rand(-len, H) : rand(-len * 2.4, -len * 0.4),
        len: len, sp: 420 + z * 560, a: 0.075 + z * 0.165, w: 0.6 + z * 0.62
      };
    }

    function seedDrops() {
      var n = Math.max(62, Math.min(200, Math.round(W * H / 4600)));
      drops = [];
      for (var i = 0; i < n; i++) drops.push(newDrop(undefined, true));
      rings = []; ringT = 0;
    }

    function spawnRing() {
      if (rings.length >= 16) return;
      rings.push({
        x: rand(0, W), y: rand(H * 0.80, H * 0.985),
        r1: rand(3.2, 8.2) * (W < 620 ? 1 : 1.25), age: 0, dur: rand(620, 1100)
      });
    }

    function resize() {
      var w = window.innerWidth || root.clientWidth || 390;
      var h = window.innerHeight || root.clientHeight || 844;
      DPR = Math.min(2, window.devicePixelRatio || 1);
      W = w; H = h;
      cv.width = Math.max(1, Math.round(w * DPR));
      cv.height = Math.max(1, Math.round(h * DPR));
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      seedDrops();
      if (reduce) draw(0);
    }

    /* 60초 연속 사인파 — 어느 순간에도 값이 확 바뀌지 않는다
       day  : 0(밤) → 1(한낮) → 0(밤)   · 0.5 - 0.5 cos(θ)
       dawn : 0~30초 상승 구간(여명)에서만 서서히 솟았다가 사라짐 · max(0, sin θ)
       dusk : 30~60초 하강 구간(노을)에서만 서서히 번졌다가 사라짐 · max(0, -sin θ) */
    function lightAt(el) {
      var th = (el % CYCLE) / CYCLE * Math.PI * 2;
      var day = 0.5 - 0.5 * Math.cos(th);
      var s = Math.sin(th);
      var dawn = s > 0 ? Math.pow(s, 1.15) : 0;
      var dusk = s < 0 ? Math.pow(-s, 1.15) : 0;
      state.t = el; state.day = day; state.dawn = dawn; state.dusk = dusk;
      try {
        root.style.setProperty('--yw-day', day.toFixed(4));
        root.style.setProperty('--yw-dawn', (dawn * 0.94).toFixed(4));
        root.style.setProperty('--yw-dusk', (dusk * 0.92).toFixed(4));
      } catch (e) {}
    }

    function step(dt) {
      var i, d, dy;
      for (i = 0; i < drops.length; i++) {
        d = drops[i];
        dy = d.sp * dt / 1000;
        d.y += dy; d.x -= dy * 0.20;                  /* 사선: 아래로 내리며 왼쪽으로 아주 조금 */
        if (d.y - d.len > H + 6) drops[i] = newDrop(undefined, false);
      }
      ringT += dt;
      if (rings.length < 16) {
        while (ringT > 120) { ringT -= 120; if (Math.random() < 0.7) spawnRing(); }
      } else ringT = 0;
      for (i = rings.length - 1; i >= 0; i--) {
        rings[i].age += dt;
        if (rings[i].age >= rings[i].dur) rings.splice(i, 1);
      }
    }

    function draw(el) {
      lightAt(el);
      var day = state.day;
      ctx.clearRect(0, 0, W, H);

      /* 1) 얇고 은은한 사선 빗줄기 — 꼬리는 위쪽(오른쪽 위)으로 흐리게 */
      /* 빗줄기 색: 밤엔 푸른 회백(198,216,234) · 낮엔 밝은 골목 위에서도 읽히도록 차분한 슬레이트 블루(118,138,158) 로 연속 보간 */
      var r = Math.round(200 - 130 * day), g = Math.round(218 - 126 * day), b = Math.round(236 - 122 * day);
      ctx.strokeStyle = 'rgb(' + r + ',' + g + ',' + b + ')';
      ctx.lineCap = 'round';
      for (var i = 0; i < drops.length; i++) {
        var d = drops[i];
        ctx.globalAlpha = Math.min(0.85, d.a * (0.95 + 0.18 * (1 - day)) * (1 + 0.95 * day));
        ctx.lineWidth = d.w;
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x + d.len * 0.20, d.y - d.len);
        ctx.stroke();
      }

      /* 2) 가끔 바닥에 번지는 잔물결 — 아주 옅은 타원 링 */
      ctx.strokeStyle = 'rgb(214,228,240)';
      for (var k = 0; k < rings.length; k++) {
        var rg = rings[k], p = rg.age / rg.dur;
        var rr = rg.r1 * (0.22 + 0.78 * p);
        ctx.globalAlpha = (1 - p) * (1 - p) * 0.26;
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.ellipse(rg.x, rg.y, rr, rr * 0.34, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      state.drops = drops.length; state.rings = rings.length;
    }

    function tick(ts) {
      if (!running) return;
      raf = requestAnimationFrame(tick);
      if (ts - last < 32) return;                     /* 30fps 상한 — 발열·배터리 부담 최소 */
      var dt = last ? Math.min(70, ts - last) : 16;
      last = ts;
      if (!t0) t0 = ts;
      step(dt);
      draw(ts - t0);
    }
    function start() {
      if (running || reduce) return;
      running = true; state.running = true; last = 0;
      if (!t0) t0 = performance.now();
      raf = requestAnimationFrame(tick);
    }
    function stop() { running = false; state.running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }

    var rzT = null;
    window.addEventListener('resize', function () { if (rzT) clearTimeout(rzT); rzT = setTimeout(resize, 140); });
    window.addEventListener('orientationchange', function () { if (rzT) clearTimeout(rzT); rzT = setTimeout(resize, 220); });
    document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); else start(); });

    c_boot();
    function c_boot() {
      resize();
      try { cv.__ywState = state; } catch (e) {}
      if (!reduce) start(); else lightAt(0);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
