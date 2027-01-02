/* ============================================================
   v39 — 레드마 슬롯 대기 창(lobby.html) · 멀티 슬롯(multi.html) 사이버틱 우주 배경
   v40 — 적토마(index.html, html[data-machine="redma"] 다크 테마) 배경으로도 적용
   v41 — 적토마 다크 전용: 작고 은은한 인공위성 1기 추가 (천천히 완만한 대각선 궤도로 50초 횡단 · 가장자리 페이드 인/아웃 · 작은 비콘 점멸)
   · Canvas 2D 하나로: 다층 별빛(반짝임 + 아주 느린 패럴랙스 이동) · 가끔 지나가는 은은한 유성 · 떠도는 빛 입자
   · 30fps 상한 · 숨김 탭에서는 정지 · prefers-reduced-motion 이면 움직임 없이 1장만 그림
   · 포세이돈·야인시대·카지노 로열(data-machine=poseidon|yain|casino)에서는 마운트하지 않는다 · 적토마 라이트 테마에서는 정지·숨김
   · 인공위성은 html[data-machine="redma"] 일 때만 그린다 (lobby.html·multi.html 은 data-machine 이 없어 미표시 = 적토마 게임 뒷배경 전용)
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

    /* ---------------- v41 · 적토마 다크 전용 인공위성 1기 ----------------
       · machine === 'redma' 일 때만 그린다 (lobby·multi 는 data-machine 없음 → 미표시, 다른 3개 머신은 애초에 마운트 안 함)
       · 아주 작고 섬세한 실루엣(작은 본체 + 양옆 얇은 태양광 패널) · 은은한 실버/블루그레이 · 최대 불투명도 0.50~0.56
       · 아주 작은 비콘 램프(시안, 2.1초 주기 점멸) + 더 흐린 레드 표시등 — 과한 발광·글로우 없음
       · 50초에 걸쳐 완만한 대각선 곡선 궤도로 화면을 여유롭게 횡단 → 6초 쉬었다가 반대편 끝에서 다시 페이드 인(무한 반복) */
    var HAS_SAT = (machine === 'redma');
    var SAT = { on: HAS_SAT, P0: null, P1: null, P2: null, s: 1, TRAVEL: 50000, REST: 6000, CYCLE: 56000,
      x: 0, y: 0, ang: 0, env: 0, u: 0, active: false, beacon: 0 };
    var SAT_G = null;

    function sstep(a, b, x) { var t = (x - a) / (b - a); t = t < 0 ? 0 : (t > 1 ? 1 : t); return t * t * (3 - 2 * t); }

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

    /* v41 — 인공위성 궤도: 화면 모양에 맞는 완만한 곡선(2차 베지어)을 고른다
       · 폰(아래쪽에 열린 하늘 띠가 있으면): 그 띠를 따라 완만한 대각선 아크 (카드 뒤로 숨지 않고 쭉 보임)
       · 폰(짧은 화면): 위쪽 하늘 띠를 따라 완만한 아크
       · PC·가로 화면: 왼쪽 아래 → 오른쪽 위 대각선 아크 (슬롯판 뒤를 지나며 양옆 하늘을 횡단) */
    function satBuild() {
      if (!HAS_SAT) return;
      var p0, p1, p2, s = 0.95, free = 0;
      try { var sb = document.querySelector('.spin-btn'); if (sb) free = H - sb.getBoundingClientRect().bottom; } catch (e) {}
      if (W < 820 && free >= 90) {
        var yt = H - free + 8, yb = H - 12, hh = Math.max(24, yb - yt);
        p0 = [-0.09 * W, yb - hh * 0.20];
        p1 = [0.50 * W, yb - hh * 0.82];
        p2 = [1.09 * W, yb - hh * 0.52];
        s = 0.95;
      } else if (W < 820) {
        p0 = [-0.09 * W, 0.112 * H];
        p1 = [0.50 * W, 0.032 * H];
        p2 = [1.09 * W, 0.118 * H];
        s = 0.95;
      } else {
        p0 = [-0.07 * W, 0.865 * H];
        p1 = [0.44 * W, 0.40 * H];
        p2 = [1.07 * W, 0.10 * H];
        s = Math.max(1.05, Math.min(1.3, W / 1100));
      }
      SAT.P0 = p0; SAT.P1 = p1; SAT.P2 = p2; SAT.s = s;
    }

    function satPose(now) {
      if (!SAT.on || !SAT.P0) return null;
      var u, k = 0, tm;
      if (reduce) { u = 0.57; }
      else {
        tm = now % SAT.CYCLE; if (tm < 0) tm += SAT.CYCLE;
        if (tm > SAT.TRAVEL) return null;                 /* 한 번 횡단한 뒤 6초 숨 고르는 구간 */
        u = tm / SAT.TRAVEL;
        k = Math.floor(now / SAT.CYCLE);
      }
      var P0 = SAT.P0, P1 = SAT.P1, P2 = SAT.P2, om = 1 - u;
      var x = om * om * P0[0] + 2 * om * u * P1[0] + u * u * P2[0];
      var y = om * om * P0[1] + 2 * om * u * P1[1] + u * u * P2[1];
      var dx = 2 * om * (P1[0] - P0[0]) + 2 * u * (P2[0] - P1[0]);
      var dy = 2 * om * (P1[1] - P0[1]) + 2 * u * (P2[1] - P1[1]);
      var ang = Math.atan2(dy, dx);
      /* 통과할 때마다 궤도 높이를 아주 조금씩 달리해 기계적으로 보이지 않게 (결정적 변화) */
      var vary = (((k * 37) % 7) - 3) / 3;
      y += vary * 0.012 * H * Math.sin(Math.PI * u);
      if (!reduce) {
        y += Math.sin(now * 0.00046 + 1.1) * 2.8;                       /* 아주 느린 상하 유영 (약 13.6초 주기) */
        ang += Math.sin(now * 0.00052 + 0.4) * 0.055 + vary * 0.03;     /* ±3° 정도 천천히 기울며 유영 */
      }
      /* 화면 양 끝에서 부드럽게 페이드 인/아웃 — 갑자기 튀어나오지 않는다 */
      var eIn = reduce ? 1 : sstep(-0.065 * W, 0.025 * W, x);
      var eOut = reduce ? 1 : 1 - sstep(0.975 * W, 1.065 * W, x);
      SAT.x = x; SAT.y = y; SAT.ang = ang; SAT.u = u; SAT.env = Math.min(eIn, eOut);
      return SAT;
    }

    function rr(x, y, w, h, r) {
      r = Math.min(r, w * 0.5, h * 0.5);
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function satDraw(now) {
      if (!SAT.on) return;
      var p = satPose(now);
      if (!p || p.env <= 0.004) { SAT.active = false; return; }
      if (!SAT_G) {
        SPR['125,211,252'] = SPR['125,211,252'] || sprite('125,211,252');
        SPR['248,113,113'] = SPR['248,113,113'] || sprite('248,113,113');
        var pg = ctx.createLinearGradient(0, -2.25, 0, 2.25);
        pg.addColorStop(0, 'rgba(198,216,238,1)'); pg.addColorStop(0.55, 'rgba(132,158,192,1)'); pg.addColorStop(1, 'rgba(86,110,144,1)');
        var bg2 = ctx.createLinearGradient(0, -3.3, 0, 3.3);
        bg2.addColorStop(0, 'rgba(238,244,250,1)'); bg2.addColorStop(0.55, 'rgba(178,194,214,1)'); bg2.addColorStop(1, 'rgba(104,124,150,1)');
        SAT_G = { panel: pg, body: bg2, cyan: SPR['125,211,252'], red: SPR['248,113,113'] };
      }
      var env = p.env, s = SAT.s || 1;
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.lineCap = 'round';
      ctx.translate(p.x, p.y);
      ctx.rotate(p.ang);
      ctx.scale(s, s);

      /* 1) 양옆 얇은 태양광 패널 — 은은한 블루그레이 */
      ctx.fillStyle = SAT_G.panel;
      ctx.globalAlpha = env * 0.50;
      rr(-15.2, -2.25, 10.3, 4.5, 0.85); ctx.fill();
      rr(4.9, -2.25, 10.3, 4.5, 0.85); ctx.fill();
      /* 패널 격자 — 아주 가는 저대비 실선 */
      ctx.globalAlpha = env * 0.22;
      ctx.strokeStyle = 'rgba(14,24,40,1)';
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.moveTo(-11.75, -2.1); ctx.lineTo(-11.75, 2.1);
      ctx.moveTo(-8.3, -2.1); ctx.lineTo(-8.3, 2.1);
      ctx.moveTo(8.35, -2.1); ctx.lineTo(8.35, 2.1);
      ctx.moveTo(11.8, -2.1); ctx.lineTo(11.8, 2.1);
      ctx.moveTo(-15.0, 0); ctx.lineTo(-5.0, 0);
      ctx.moveTo(5.0, 0); ctx.lineTo(15.0, 0);
      ctx.stroke();
      /* 패널 위쪽 모서리 얇은 빛 */
      ctx.globalAlpha = env * 0.30;
      ctx.strokeStyle = 'rgba(226,238,250,1)';
      ctx.lineWidth = 0.55;
      ctx.beginPath(); ctx.moveTo(-14.4, -1.75); ctx.lineTo(-5.4, -1.75); ctx.moveTo(5.6, -1.75); ctx.lineTo(14.6, -1.75); ctx.stroke();

      /* 2) 패널 연결 암 */
      ctx.globalAlpha = env * 0.52;
      ctx.fillStyle = 'rgba(152,170,194,1)';
      ctx.fillRect(-4.9, -0.75, 1.4, 1.5);
      ctx.fillRect(3.5, -0.75, 1.4, 1.5);

      /* 3) 본체 — 작은 은회색 상자 (최대 불투명도 0.56) */
      ctx.globalAlpha = env * 0.56;
      ctx.fillStyle = SAT_G.body;
      rr(-3.5, -3.3, 7, 6.6, 1.3); ctx.fill();
      ctx.globalAlpha = env * 0.26;
      ctx.strokeStyle = 'rgba(18,30,48,1)';
      ctx.lineWidth = 0.45;
      ctx.beginPath(); ctx.moveTo(-2.7, 0.9); ctx.lineTo(2.7, 0.9); ctx.moveTo(1.2, -2.6); ctx.lineTo(1.2, 2.6); ctx.stroke();

      /* 4) 안테나 마스트 */
      ctx.globalAlpha = env * 0.5;
      ctx.strokeStyle = 'rgba(198,212,230,1)';
      ctx.lineWidth = 0.6;
      ctx.beginPath(); ctx.moveTo(0.9, -3.25); ctx.lineTo(1.9, -5.35); ctx.stroke();

      /* 5) 비콘 램프 — 아주 작은 시안 점멸 (2.1초 주기) · 과한 글로우 없음 */
      var ph = reduce ? 0.72 : ((now % 2100) / 2100);
      var b1 = 0.5 - 0.5 * Math.cos(ph * Math.PI * 2);
      var core1 = 0.14 + 0.72 * b1 * b1 * b1;
      ctx.globalAlpha = env * core1;
      ctx.drawImage(SAT_G.cyan, 1.9 - 3.4, -5.55 - 3.4, 6.8, 6.8);
      ctx.fillStyle = 'rgba(190,235,255,1)';
      ctx.beginPath(); ctx.arc(1.9, -5.55, 0.78, 0, Math.PI * 2); ctx.fill();

      /* 6) 아주 작은 레드 표시등 — 비콘과 반대 위상, 더 흐리게 */
      var ph2 = (ph + 0.5) % 1;
      var b2 = 0.5 - 0.5 * Math.cos(ph2 * Math.PI * 2);
      var core2 = 0.08 + 0.44 * b2 * b2 * b2;
      ctx.globalAlpha = env * core2;
      ctx.drawImage(SAT_G.red, -1.9 - 2.2, 2.55 - 2.2, 4.4, 4.4);
      ctx.fillStyle = 'rgba(255,150,140,1)';
      ctx.beginPath(); ctx.arc(-1.9, 2.55, 0.55, 0, Math.PI * 2); ctx.fill();

      ctx.restore();
      SAT.active = true;
      SAT.beacon = core1;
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
      satBuild();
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

      /* 4) v41 — 인공위성 1기 (적토마 다크 전용 · 은은한 저대비) */
      satDraw(now);
      ctx.globalAlpha = 1;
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
    try { cv.__rsbSat = SAT; } catch (e) {}
    if (!reduce && enabled()) start();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
