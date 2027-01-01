/* ============================================================
   🏆 레드마컵 경마 — 진짜 3D (Three.js r147 · WebGL)
   경기장(더트 트랙 · 입체 펜스 · 잔디 · 관중석 · 조명탑 · 결승 아치 · 전광판 · 나무 · 하늘)
   + 관절 경주마 10두(큰 보폭 4박자 갤럽) + 크라우치 기수 + 시네마틱 중계 카메라 디렉터
   + 결승선 SLOW 0.25x 사진 판정 카메라
   - games/redmacup/vendor/three.min.js 로컬 포함 (외부 CDN 0)
   - window.REDMA_CUP_3D = { isSupported, create }
   ============================================================ */
(function () {
  'use strict';

  if (!window.THREE) {
    window.REDMA_CUP_3D = { isSupported: function () { return false; }, create: function () { return null; } };
    return;
  }
  var THREE = window.THREE;

  var TRACK = { L: 70, R: 34, HW: 9.5 };
  var T_CENTER = 4 * TRACK.L + 2 * Math.PI * TRACK.R;

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function smoothstep(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function frac(x) { return x - Math.floor(x); }
  /* 출전 두수(7~12)에 맞춰 12레인 폭(±8.3) 안에 고르게 배치 — 12두여도 레일 밖으로 넘치지 않는다 */
  var fieldN = 10;
  function laneStep(n) { return 16.6 / (Math.max(2, n || fieldN) - 1); }
  function laneOff(no) { return -8.3 + (no - 1) * laneStep(fieldN); }

  /* ---------- 타원 트랙 경로 (app.js와 동일한 기하) ---------- */
  function pathPoint(s, off) {
    var L = TRACK.L, R = TRACK.R, Tc = T_CENTER;
    var d = ((s % 1) + 1) % 1 * Tc;
    var rr = R + off;
    if (d < L) return { x: d, z: R + off };
    d -= L;
    if (d < Math.PI * R) { var phi = Math.PI / 2 - d / R; return { x: L + rr * Math.cos(phi), z: rr * Math.sin(phi) }; }
    d -= Math.PI * R;
    if (d < 2 * L) return { x: L - d, z: -(R + off) };
    d -= 2 * L;
    if (d < Math.PI * R) { var phi2 = -Math.PI / 2 - d / R; return { x: -L + rr * Math.cos(phi2), z: rr * Math.sin(phi2) }; }
    d -= Math.PI * R;
    return { x: -L + d, z: R + off };
  }
  function pathDir(s, off) {
    var e = 0.0022;
    var a = pathPoint(s - e, off), b = pathPoint(s + e, off);
    var dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
    return { x: dx / l, z: dz / l };
  }
  /* 코너(트랙 양 끝 커브) 구간 여부 — s 는 바퀴 기준 0..1 */
  function pathInCorner(s) {
    var L = TRACK.L, R = TRACK.R, Tc = T_CENTER;
    var d = ((s % 1) + 1) % 1 * Tc - L;
    if (d < 0) return false;
    if (d < Math.PI * R) return true;
    d -= Math.PI * R;
    if (d < 2 * L) return false;
    d -= 2 * L;
    return d < Math.PI * R;
  }

  /* ---------- 캔버스 · 텍스처 유틸 ---------- */
  function makeCanvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function shadeHex(hex, f) {
    var n = parseInt(String(hex).replace('#', ''), 16);
    var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    function ch(c) { return clamp(Math.round(f >= 0 ? c + (255 - c) * f : c * (1 + f)), 0, 255); }
    return '#' + ('000000' + ((ch(r) << 16) | (ch(g) << 8) | ch(b)).toString(16)).slice(-6);
  }

  function makeDirtTextures() {
    var c = makeCanvas(1024, 512), g = c.getContext('2d');
    g.fillStyle = '#C1915F'; g.fillRect(0, 0, 1024, 512);
    var i, x, y, w;
    for (i = 0; i < 46; i++) {
      x = Math.random() * 1024; w = 30 + Math.random() * 180;
      var a = 0.04 + Math.random() * 0.07;
      g.fillStyle = Math.random() < 0.5 ? 'rgba(92,62,32,' + a + ')' : 'rgba(255,236,204,' + a + ')';
      g.fillRect(x, 0, w, 512);
    }
    for (i = 0; i < 15000; i++) {
      var px = Math.random() * 1024, py = Math.random() * 512, s = 1 + Math.random() * 2.2;
      g.fillStyle = Math.random() < 0.5 ? 'rgba(70,45,20,' + (0.05 + Math.random() * 0.17) + ')' : 'rgba(255,240,215,' + (0.05 + Math.random() * 0.14) + ')';
      g.fillRect(px, py, s, s);
    }
    for (i = 0; i < 70; i++) {
      y = Math.random() * 512; var len = 80 + Math.random() * 320, sx = Math.random() * 1024;
      g.fillStyle = 'rgba(80,52,26,' + (0.04 + Math.random() * 0.06) + ')';
      g.fillRect(sx, y, len, 2 + Math.random() * 3);
    }
    /* 차선 구분선 (트랙 폭 방향 10등분) */
    for (var k = 1; k < 10; k++) {
      var ly = (k / 10) * 512;
      g.fillStyle = 'rgba(255,255,255,0.36)'; g.fillRect(0, ly - 2, 1024, 4);
      g.fillStyle = 'rgba(90,60,30,0.20)'; g.fillRect(0, ly + 2, 1024, 2);
    }
    g.fillStyle = 'rgba(255,255,255,0.58)'; g.fillRect(0, 0, 1024, 6); g.fillRect(0, 506, 1024, 6);
    var map = new THREE.CanvasTexture(c);
    map.wrapS = THREE.RepeatWrapping; map.wrapT = THREE.ClampToEdgeWrapping;
    map.encoding = THREE.sRGBEncoding; map.anisotropy = 8;

    var b = makeCanvas(512, 256), bg = b.getContext('2d');
    bg.fillStyle = '#808080'; bg.fillRect(0, 0, 512, 256);
    for (i = 0; i < 11000; i++) {
      var v = Math.floor(84 + Math.random() * 92);
      bg.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')';
      bg.fillRect(Math.random() * 512, Math.random() * 256, 2, 2);
    }
    var bump = new THREE.CanvasTexture(b);
    bump.wrapS = THREE.RepeatWrapping; bump.wrapT = THREE.ClampToEdgeWrapping;
    return { map: map, bump: bump };
  }

  function makeGrassTexture(stripes) {
    var c = makeCanvas(256, 256), g = c.getContext('2d');
    g.fillStyle = '#5E8E52'; g.fillRect(0, 0, 256, 256);
    if (stripes) {
      for (var k = 0; k < 4; k++) {
        g.fillStyle = k % 2 === 0 ? 'rgba(255,255,255,0.085)' : 'rgba(0,0,0,0.075)';
        g.fillRect(k * 64, 0, 64, 256);
      }
    }
    for (var i = 0; i < 3800; i++) {
      g.fillStyle = Math.random() < 0.5 ? 'rgba(20,50,20,' + (0.05 + Math.random() * 0.12) + ')' : 'rgba(190,225,150,' + (0.04 + Math.random() * 0.10) + ')';
      g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2 + Math.random() * 3);
    }
    var t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
    return t;
  }

  function makeCheckerTexture() {
    var c = makeCanvas(512, 128), g = c.getContext('2d');
    var cols = 16, rows = 3, cw = 512 / cols, rh = 128 / rows;
    for (var y = 0; y < rows; y++) for (var x = 0; x < cols; x++) {
      g.fillStyle = (x + y) % 2 === 0 ? '#F7F3E8' : '#1C1915';
      g.fillRect(x * cw, y * rh, cw, rh);
    }
    var t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
    return t;
  }

  function makeSkyTexture(dark) {
    var c = makeCanvas(64, 512), g = c.getContext('2d');
    var gr = g.createLinearGradient(0, 0, 0, 512);
    if (dark) {
      gr.addColorStop(0, '#040915'); gr.addColorStop(0.42, '#0B1730'); gr.addColorStop(0.62, '#1B2C4E'); gr.addColorStop(0.78, '#33456A'); gr.addColorStop(1, '#3B4C6E');
    } else {
      gr.addColorStop(0, '#4F8FD0'); gr.addColorStop(0.40, '#8BBBE4'); gr.addColorStop(0.68, '#D3E6EF'); gr.addColorStop(0.86, '#F4ECD8'); gr.addColorStop(1, '#F4E7CC');
    }
    g.fillStyle = gr; g.fillRect(0, 0, 64, 512);
    if (!dark) {
      /* 옅은 구름 띠 (좌우 감김 이음매 없이 타일링) */
      g.fillStyle = 'rgba(255,255,255,0.35)';
      for (var i = 0; i < 14; i++) {
        var yy = 150 + Math.random() * 230, ww = 18 + Math.random() * 34, hh = 5 + Math.random() * 8, xx = Math.random() * 64;
        for (var ci = -1; ci <= 1; ci++) {
          g.beginPath(); g.ellipse(xx + ci * 64, yy, ww, hh, 0, 0, Math.PI * 2); g.fill();
        }
      }
    }
    var t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
    return t;
  }

  function ribbonGeo(offA, offB, y, segS, segV, uMul) {
    var pos = [], uv = [], idx = [];
    for (var i = 0; i <= segS; i++) {
      var s = i / segS;
      for (var j = 0; j <= segV; j++) {
        var off = offA + (offB - offA) * (j / segV);
        var p = pathPoint(s, off);
        pos.push(p.x, y, p.z);
        uv.push(s * uMul, j / segV);
      }
    }
    for (i = 0; i < segS; i++) for (var j2 = 0; j2 < segV; j2++) {
      var a = i * (segV + 1) + j2, b = a + 1, c = a + (segV + 1), d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  function makeInfieldGeometry() {
    var pts = [], N = 140, i;
    for (i = 0; i < N; i++) {
      var p = pathPoint(i / N, -TRACK.HW - 0.10);
      pts.push(new THREE.Vector2(p.x, -p.z));
    }
    var g = new THREE.ShapeGeometry(new THREE.Shape(pts));
    g.rotateX(-Math.PI / 2);
    var pos = g.attributes.position, uv = g.attributes.uv;
    for (i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) * 0.125, pos.getZ(i) * 0.125);
    uv.needsUpdate = true;
    return g;
  }

  /* ---------- 재질 / 지오 캐시 ---------- */
  var matCache = {};
  function stdMat(color, rough, metal) {
    var key = color + '|' + rough + '|' + (metal || 0);
    if (!matCache[key]) matCache[key] = new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: rough, metalness: metal || 0 });
    return matCache[key];
  }
  var geoCache = {};
  function capGeo(r, len, radial) {
    var key = 'c|' + r + '|' + len + '|' + (radial || 10);
    if (!geoCache[key]) geoCache[key] = new THREE.CapsuleGeometry(r, len, 4, radial || 10);
    return geoCache[key];
  }
  function sphGeo() {
    if (!geoCache.unitSphere) geoCache.unitSphere = new THREE.SphereGeometry(1, 16, 12);
    return geoCache.unitSphere;
  }
  function coneGeo(r, h) {
    var key = 'k|' + r + '|' + h;
    if (!geoCache[key]) geoCache[key] = new THREE.ConeGeometry(r, h, 7);
    return geoCache[key];
  }
  function torusGeo(r, t) {
    var key = 't|' + r + '|' + t;
    if (!geoCache[key]) geoCache[key] = new THREE.TorusGeometry(r, t, 6, 20);
    return geoCache[key];
  }
  function boxGeo(w, h, d) {
    var key = 'b|' + w + '|' + h + '|' + d;
    if (!geoCache[key]) geoCache[key] = new THREE.BoxGeometry(w, h, d);
    return geoCache[key];
  }
  /* ============================================================
     지오메트리 공구 — 단면 로프트(몸통·목·머리) · 파츠 병합 · 절차적 털결
  ============================================================ */
  function cylGeo(rTop, rBot, len, radial) {
    var key = 'cy|' + rTop.toFixed(3) + '|' + rBot.toFixed(3) + '|' + len.toFixed(3) + '|' + (radial || 9);
    if (!geoCache[key]) geoCache[key] = new THREE.CylinderGeometry(rTop, rBot, len, radial || 9, 1, false);
    return geoCache[key];
  }

  /* X축을 따라 단면(위·아래 높이, 옆 반지름)을 쌓은 곡면 — 몸통 */
  function loftX(st, radial) {
    var n = st.length, R = radial || 16, pos = [], uv = [], idx = [], i, j, acc = 0;
    for (i = 0; i < n; i++) {
      var x = st[i][0], top = st[i][1], bot = st[i][2], rz = st[i][3];
      var cy = (top + bot) * 0.5, hh = (top - bot) * 0.5;
      if (i > 0) acc += Math.abs(x - st[i - 1][0]);
      for (j = 0; j < R; j++) {
        var a = j / R * Math.PI * 2;
        pos.push(x, cy + Math.cos(a) * hh, Math.sin(a) * rz);
        uv.push(j / R * 1.7, acc * 1.0);
      }
    }
    for (i = 0; i < n - 1; i++) for (j = 0; j < R; j++) {
      var a0 = i * R + j, a1 = i * R + (j + 1) % R, b0 = a0 + R, b1 = a1 + R;
      idx.push(a0, a1, b0, a1, b1, b0);
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }

  /* X축 단면 호(arc) — 안장포 (등 위에서 양옆구리로 감싸는 띠) */
  function loftXArc(st, radial, a0, a1) {
    var n = st.length, R = radial || 12, pos = [], uv = [], idx = [], i, j, acc = 0;
    var total = Math.max(0.001, Math.abs(st[n - 1][0] - st[0][0]));
    for (i = 0; i < n; i++) {
      var x = st[i][0], top = st[i][1], bot = st[i][2], rz = st[i][3];
      var cy = (top + bot) * 0.5, hh = (top - bot) * 0.5;
      if (i > 0) acc += Math.abs(x - st[i - 1][0]);
      for (j = 0; j <= R; j++) {
        var a = a0 + (a1 - a0) * j / R;
        pos.push(x, cy + Math.cos(a) * hh, Math.sin(a) * rz);
        uv.push(j / R, acc / total);
      }
    }
    for (i = 0; i < n - 1; i++) for (j = 0; j < R; j++) {
      var p0 = i * (R + 1) + j, p1 = p0 + 1, q0 = p0 + (R + 1), q1 = q0 + 1;
      idx.push(p0, p1, q0, p1, q1, q0);
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }

  /* Y축을 따라 단면(cx 오프셋 · 앞뒤 두께 · 옆 폭)을 쌓은 곡면 — 목·머리 */
  function loftY(st, radial) {
    var n = st.length, R = radial || 14, pos = [], uv = [], idx = [], i, j, acc = 0;
    for (i = 0; i < n; i++) {
      var y = st[i][0], cx = st[i][1], rx = st[i][2], rz = st[i][3];
      if (i > 0) acc += Math.hypot(y - st[i - 1][0], cx - st[i - 1][1]);
      for (j = 0; j < R; j++) {
        var a = j / R * Math.PI * 2;
        pos.push(cx + Math.cos(a) * rx, y, Math.sin(a) * rz);
        uv.push(j / R * 1.5, acc * 1.0);
      }
    }
    for (i = 0; i < n - 1; i++) for (j = 0; j < R; j++) {
      var a0 = i * R + j, a1 = i * R + (j + 1) % R, b0 = a0 + R, b1 = a1 + R;
      idx.push(a0, b0, a1, a1, b0, b1);
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }

  /* 파츠(지오 + 행렬) → 한 메시로 병합 (드로우콜 절감) */
  var _e1 = new THREE.Euler(), _q1 = new THREE.Quaternion(), _v1 = new THREE.Vector3(), _s1 = new THREE.Vector3();
  function P(geo, x, y, z, rx, ry, rz, sx, sy, sz) {
    _e1.set(rx || 0, ry || 0, rz || 0, 'XYZ');
    _q1.setFromEuler(_e1);
    var a = sx == null ? 1 : sx;
    _s1.set(a, sy == null ? a : sy, sz == null ? a : sz);
    _v1.set(x || 0, y || 0, z || 0);
    return { g: geo, m: new THREE.Matrix4().compose(_v1, _q1, _s1) };
  }
  function rodP(a, b, rTop, rBot, radial) {
    var va = new THREE.Vector3(a[0], a[1], a[2]), vb = new THREE.Vector3(b[0], b[1], b[2]);
    var d = vb.clone().sub(va), len = Math.max(0.012, d.length());
    var q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    var mid = va.clone().add(vb).multiplyScalar(0.5);
    return { g: cylGeo(rTop, rBot == null ? rTop : rBot, Math.round(len * 1000) / 1000, radial || 8), m: new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1)) };
  }
  function mergeParts(list) {
    var pos = [], norm = [], uv = [], i, k;
    var v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();
    for (i = 0; i < list.length; i++) {
      var p = list[i], pg = p.g;
      var g = pg.index ? pg.toNonIndexed() : pg;
      var pa = g.attributes.position, na = g.attributes.normal, ua = g.attributes.uv;
      var m = p.m, own = g !== pg;
      if (m) nm.getNormalMatrix(m);
      for (k = 0; k < pa.count; k++) {
        v.fromBufferAttribute(pa, k); if (m) v.applyMatrix4(m);
        pos.push(v.x, v.y, v.z);
        n.fromBufferAttribute(na, k); if (m) n.applyMatrix3(nm).normalize();
        norm.push(n.x, n.y, n.z);
        if (ua) uv.push(ua.getX(k), ua.getY(k)); else uv.push(0, 0);
      }
      if (own) g.dispose();
    }
    var out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
    out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return out;
  }
  function mesh(parent, mat, list, cast, recv) {
    var m = new THREE.Mesh(mergeParts(list), mat);
    if (cast) m.castShadow = true;
    if (recv) m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  /* ---------- 절차적 털결 텍스처 (map + bump 공용, coat 색을 곱해 씀) ---------- */
  var furTexCache = null;
  function makeFurTextures() {
    if (furTexCache) return furTexCache;
    var S = 256, cm = makeCanvas(S, S), gm = cm.getContext('2d'), cb = makeCanvas(S, S), gb = cb.getContext('2d');
    gm.fillStyle = '#f4f2ef'; gm.fillRect(0, 0, S, S);
    gb.fillStyle = '#808080'; gb.fillRect(0, 0, S, S);
    var seed = 987654321;
    function rnd() { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }
    var i, k;
    for (i = 0; i < 3000; i++) {
      var x = rnd() * S, y0 = rnd() * S, len = 6 + rnd() * 16, bend = (rnd() - 0.5) * 4;
      var light = rnd() > 0.45, a = 0.045 + rnd() * 0.085, lw = 0.7 + rnd() * 1.1;
      gm.strokeStyle = light ? 'rgba(255,255,255,' + a.toFixed(3) + ')' : 'rgba(46,34,22,' + (a * 0.85).toFixed(3) + ')';
      gm.lineWidth = lw; gm.beginPath(); gm.moveTo(x, y0); gm.lineTo(x + bend, y0 + len); gm.stroke();
      gb.strokeStyle = light ? 'rgba(255,255,255,' + Math.min(1, a * 2.6).toFixed(3) + ')' : 'rgba(0,0,0,' + Math.min(1, a * 2.1).toFixed(3) + ')';
      gb.lineWidth = lw; gb.beginPath(); gb.moveTo(x, y0); gb.lineTo(x + bend, y0 + len); gb.stroke();
    }
    for (k = 0; k < 1500; k++) {
      var px = rnd() * S, py = rnd() * S, rr = 0.6 + rnd() * 1.8;
      gm.fillStyle = rnd() > 0.5 ? 'rgba(58,40,24,0.055)' : 'rgba(255,255,255,0.055)';
      gm.beginPath(); gm.arc(px, py, rr, 0, Math.PI * 2); gm.fill();
      gb.fillStyle = rnd() > 0.5 ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.07)';
      gb.beginPath(); gb.arc(px, py, rr, 0, Math.PI * 2); gb.fill();
    }
    var map = new THREE.CanvasTexture(cm); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.encoding = THREE.sRGBEncoding; map.anisotropy = 4;
    var bump = new THREE.CanvasTexture(cb); bump.wrapS = bump.wrapT = THREE.RepeatWrapping; bump.anisotropy = 2;
    furTexCache = { map: map, bump: bump };
    return furTexCache;
  }
  var coatMatCache = {};
  function coatMaterial(color, rough) {
    var fur = makeFurTextures();
    var r = rough == null ? 0.62 : rough;
    var key = color + '|' + r;
    if (!coatMatCache[key]) {
      coatMatCache[key] = new THREE.MeshStandardMaterial({
        color: new THREE.Color(color), map: fur.map, bumpMap: fur.bump, bumpScale: 0.022,
        roughness: r, metalness: 0.0
      });
    }
    return coatMatCache[key];
  }
  function hairMaterial(color) {
    var fur = makeFurTextures();
    var key = 'hair|' + color;
    if (!coatMatCache[key]) {
      coatMatCache[key] = new THREE.MeshStandardMaterial({
        color: new THREE.Color(color), map: fur.map, bumpMap: fur.bump, bumpScale: 0.024,
        roughness: 0.9, metalness: 0.0
      });
    }
    return coatMatCache[key];
  }

  /* ---------- 모색 분류 (밤색·흑마·적갈·회색·백마 → 갈기·아래다리·발굽 색) ---------- */
  var COAT_CHESTNUT = { '#6B2F12': 1, '#7A3414': 1, '#8F4A1D': 1 };
  var COAT_GREY = { '#6C6C6A': 1, '#7E7C78': 1 };
  var COAT_WHITE = { '#CFC6B6': 1 };
  var COAT_BLACK = { '#0E0C0B': 1, '#161310': 1, '#131110': 1 };
  function coatStyle(hex) {
    var k = String(hex).toUpperCase();
    if (COAT_WHITE[k]) return { mane: shadeHex(hex, 0.10), leg: shadeHex(hex, -0.12), hoof: '#3B342C', muzzle: '#B5A594' };
    if (COAT_GREY[k]) return { mane: shadeHex(hex, -0.42), leg: shadeHex(hex, -0.26), hoof: '#2A2520', muzzle: '#5E5952' };
    if (COAT_BLACK[k]) return { mane: shadeHex(hex, -0.25), leg: hex, hoof: '#14100C', muzzle: shadeHex(hex, 0.22) };
    if (COAT_CHESTNUT[k]) return { mane: shadeHex(hex, -0.40), leg: shadeHex(hex, -0.12), hoof: '#231A13', muzzle: shadeHex(hex, -0.18) };
    return { mane: shadeHex(hex, -0.66), leg: shadeHex(hex, -0.48), hoof: '#19130F', muzzle: shadeHex(hex, -0.22) };  /* 밤색 계열: 검은 갈기·다크 포인트 */
  }

  /* ---------- 몸통 · 목 · 머리 · 발굽 · 안장포 스테이션 ---------- */
  var TORSO_ST = [
    [-0.925, 1.300, 1.255, 0.012],
    [-0.885, 1.405, 1.140, 0.110],
    [-0.825, 1.470, 1.030, 0.188],
    [-0.740, 1.505, 0.975, 0.226],
    [-0.620, 1.525, 0.945, 0.248],
    [-0.480, 1.522, 0.935, 0.252],
    [-0.340, 1.505, 0.945, 0.238],
    [-0.200, 1.488, 0.925, 0.226],
    [-0.040, 1.482, 0.895, 0.222],
    [ 0.120, 1.492, 0.868, 0.230],
    [ 0.280, 1.520, 0.860, 0.236],
    [ 0.420, 1.542, 0.878, 0.228],
    [ 0.540, 1.535, 0.915, 0.205],
    [ 0.640, 1.500, 0.975, 0.175],
    [ 0.730, 1.440, 1.050, 0.135],
    [ 0.800, 1.360, 1.140, 0.085],
    [ 0.845, 1.270, 1.200, 0.036],
    [ 0.862, 1.250, 1.220, 0.008]
  ];
  var NECK_LO = [
    [-0.28, 0.030, 0.208, 0.152],
    [-0.14, 0.022, 0.218, 0.166],
    [ 0.00, 0.016, 0.214, 0.162],
    [ 0.12, 0.010, 0.200, 0.148],
    [ 0.24, 0.004, 0.182, 0.130],
    [ 0.34, 0.000, 0.170, 0.118],
    [ 0.42, -0.004, 0.150, 0.104]
  ];
  var NECK_UP = [
    [-0.20, 0.000, 0.200, 0.140],
    [-0.08, 0.000, 0.182, 0.118],
    [ 0.04, 0.000, 0.162, 0.104],
    [ 0.16, -0.002, 0.146, 0.094],
    [ 0.27, -0.004, 0.128, 0.088],
    [ 0.36, -0.010, 0.110, 0.082],
    [ 0.42, -0.022, 0.082, 0.064]
  ];
  var HEAD_ST = [
    [-0.055, -0.020, 0.085, 0.072],
    [ 0.030, -0.010, 0.118, 0.094],
    [ 0.110, 0.026, 0.148, 0.100],
    [ 0.190, 0.024, 0.122, 0.086],
    [ 0.270, 0.006, 0.090, 0.070],
    [ 0.350, 0.000, 0.075, 0.062],
    [ 0.430, 0.004, 0.070, 0.061],
    [ 0.490, 0.014, 0.066, 0.064],
    [ 0.535, 0.022, 0.046, 0.050],
    [ 0.570, 0.024, 0.020, 0.026]
  ];
  function sampleTorso(x) {
    var st = TORSO_ST, i;
    if (x <= st[0][0]) return [st[0][1], st[0][2], st[0][3]];
    for (i = 0; i < st.length - 1; i++) {
      if (x >= st[i][0] && x <= st[i + 1][0]) {
        var f = (x - st[i][0]) / (st[i + 1][0] - st[i][0]);
        return [lerp(st[i][1], st[i + 1][1], f), lerp(st[i][2], st[i + 1][2], f), lerp(st[i][3], st[i + 1][3], f)];
      }
    }
    var l = st[st.length - 1];
    return [l[1], l[2], l[3]];
  }
  function torsoGeo() {
    if (!geoCache.torso) geoCache.torso = loftX(TORSO_ST, 18);
    return geoCache.torso;
  }
  function neckLoGeo() {
    if (!geoCache.neckLo) geoCache.neckLo = loftY(NECK_LO, 14);
    return geoCache.neckLo;
  }
  function neckUpGeo() {
    if (!geoCache.neckUp) geoCache.neckUp = loftY(NECK_UP, 14);
    return geoCache.neckUp;
  }
  function headGeo() {
    if (!geoCache.head) geoCache.head = loftY(HEAD_ST, 14);
    return geoCache.head;
  }
  /* 목 덧등을 따라 흐르는 갈기 밑단(ridge) */
  function crestRidge(stList, radial) {
    var st = [], i;
    for (i = 0; i < stList.length; i++) {
      var y = stList[i][0], cx = stList[i][1], rx = stList[i][2], rz = stList[i][3];
      st.push([y, cx - rx + 0.030, 0.046, Math.min(0.052, rz * 0.52)]);
    }
    return loftY(st, radial || 8);
  }
  function clothGeo() {
    if (geoCache.cloth) return geoCache.cloth;
    var xs = [-0.40, -0.32, -0.24, -0.16, -0.08, 0.00, 0.08, 0.16, 0.24, 0.31, 0.36], st = [], i;
    for (i = 0; i < xs.length; i++) {
      var s = sampleTorso(xs[i]);
      st.push([xs[i], s[0] + 0.010, s[1] - 0.010, s[2] + 0.010]);
    }
    geoCache.cloth = loftXArc(st, 12, -1.72, 1.72);
    return geoCache.cloth;
  }
  function girthGeo() {
    if (geoCache.girth) return geoCache.girth;
    var st = [], i, xs = [0.225, 0.285];
    for (i = 0; i < xs.length; i++) {
      var s = sampleTorso(xs[i]);
      st.push([xs[i], s[0] + 0.013, s[1] - 0.013, s[2] + 0.013]);
    }
    geoCache.girth = loftX(st, 16);
    return geoCache.girth;
  }
  function hoofGeo() {
    if (geoCache.hoof) return geoCache.hoof;
    geoCache.hoof = mergeParts([
      P(new THREE.CylinderGeometry(0.056, 0.088, 0.16, 12), 0, -0.08, 0),
      P(torusGeo(0.06, 0.014), 0, -0.004, 0, Math.PI / 2),
      P(sphGeo(), 0, -0.148, 0.006, 0, 0, 0, 0.080, 0.024, 0.086)
    ]);
    return geoCache.hoof;
  }

  /* ============================================================
     3D 경주마 + 기수 모델 (서러브레드 체형 · 다관절 밀착 · 털결 텍스처)
  ============================================================ */
  /* 마번 칩·이름표 숫자 잉크 — 실크가 밝으면 검은 숫자 + 흰 테두리, 어두우면 흰 숫자 + 검은 테두리 */
  function chipInk(hex) {
    var m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || '');
    if (!m) return { fill: '#FFFFFF', edge: 'rgba(7,10,18,0.95)' };
    var r = parseInt(m[1], 16), g = parseInt(m[2], 16), b = parseInt(m[3], 16);
    var L = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    if (L > 0.52) return { fill: '#0B1220', edge: 'rgba(255,255,255,0.92)' };
    return { fill: '#FFFFFF', edge: 'rgba(7,10,18,0.95)' };
  }
  function paintChip(g, rec) {
    g.clearRect(0, 0, 128, 128);
    g.beginPath(); g.arc(64, 64, 53, 0, Math.PI * 2);
    g.fillStyle = rec.hi ? '#FFD166' : 'rgba(255,255,255,0.96)'; g.fill();
    g.beginPath(); g.arc(64, 64, 46, 0, Math.PI * 2);
    g.fillStyle = rec.bodyColor; g.fill();
    if (rec.hi) { g.lineWidth = 6; g.strokeStyle = '#FF3B30'; g.beginPath(); g.arc(64, 64, 49, 0, Math.PI * 2); g.stroke(); }
    var ink = chipInk(rec.bodyColor);
    g.font = '900 64px "Pretendard Variable", Pretendard, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineJoin = 'round'; g.lineWidth = 7; g.strokeStyle = ink.edge;
    g.strokeText(String(rec.no), 64, 68);
    g.fillStyle = ink.fill;
    g.fillText(String(rec.no), 64, 68);
  }
  function makeChipTexture(no, bodyColor, hi) {
    var c = makeCanvas(128, 128), g = c.getContext('2d');
    var rec = { canvas: c, ctx: g, tex: null, hi: hi, no: no, bodyColor: bodyColor };
    paintChip(g, rec);
    var t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
    rec.tex = t;
    return rec;
  }
  /* 마번 원형 칩 옆에 붙는 캡슐 이름표 (경주마 이름만) — PC 주행·결승 리플레이 전용.
     v59: 마번은 헬멧 위 원형 칩 하나만 남긴다 — 이름표 안에 같은 번호가 또 있어 공간만 차지하던 번호 원을 삭제하고,
     캡슐 폭도 이름 길이에 맞춰 줄인다(이름은 캡슐 가운데 정렬). */
  function makeNamePlateTexture(no, name, bodyColor) {
    var H = 144, FONT = 64, padX = 38;
    var probe = makeCanvas(16, 16).getContext('2d');
    probe.font = '900 ' + FONT + 'px "Pretendard Variable", Pretendard, sans-serif';
    var tw = 0;
    try { tw = probe.measureText(String(name)).width || 0; } catch (e) { tw = 0; }
    if (!tw) tw = String(name).length * FONT;
    var W = Math.max(168, Math.min(420, Math.ceil(tw + padX * 2)));
    var fs = FONT;
    if (tw + padX * 2 > W) fs = Math.max(40, Math.floor(FONT * (W - padX * 2) / tw));
    var c = makeCanvas(W, H), g = c.getContext('2d');
    var rec = { canvas: c, ctx: g, tex: null, no: no, name: name, bodyColor: bodyColor, w: W, h: H };
    /* 월드 크기 — 예전 400×144 캡슐(1.55 × 0.56)과 같은 픽셀 밀도(1px = 1.55/400 월드) 유지 */
    rec.worldW = W * (1.55 / 400); rec.worldH = H * (1.55 / 400);
    function pill(x, y, w, h, r) {
      g.beginPath();
      g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
      g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
      g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
    }
    function draw() {
      g.clearRect(0, 0, W, H);
      pill(7, 12, W - 14, H - 24, (H - 24) / 2);
      g.fillStyle = 'rgba(9,15,28,0.88)'; g.fill();
      g.lineWidth = 7; g.strokeStyle = bodyColor || '#FFFFFF'; g.stroke();
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '900 ' + fs + 'px "Pretendard Variable", Pretendard, sans-serif';
      g.lineJoin = 'round'; g.lineWidth = 8; g.strokeStyle = 'rgba(9,15,28,0.92)';
      g.strokeText(name, W / 2, H / 2 + 4);
      g.fillStyle = '#FFFFFF';
      g.fillText(name, W / 2, H / 2 + 4);
      if (rec.tex) rec.tex.needsUpdate = true;
    }
    draw();
    var t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
    rec.tex = t; rec.draw = draw;
    return rec;
  }

  function drawChip(rec) {
    paintChip(rec.ctx, rec);
    rec.tex.needsUpdate = true;
  }
  /* 안장포 — u: 등 위에서 양옆구리로 감기는 방향, v: 꼬리→가슴 방향 */
  function makeClothTexture(no, bodyColor) {
    var W = 256, H = 256;
    var c = makeCanvas(W, H), g = c.getContext('2d');
    var rec = { canvas: c, ctx: g, tex: null, no: no, bodyColor: bodyColor };
    function num(x, y, rot, size) {
      g.save(); g.translate(x, y); g.rotate(rot);
      g.fillStyle = '#FFFFFF';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '900 ' + size + 'px "Pretendard Variable", Pretendard, sans-serif';
      g.fillText(String(no), 0, 0);
      g.restore();
    }
    function draw() {
      g.fillStyle = bodyColor; g.fillRect(0, 0, W, H);
      g.strokeStyle = '#FFFFFF'; g.lineWidth = 10; g.strokeRect(5, 5, W - 10, H - 10);
      g.strokeStyle = 'rgba(255,255,255,0.82)'; g.lineWidth = 4; g.strokeRect(16, 16, W - 32, H - 32);
      /* 양옆구리에서 정면으로 읽히도록: 왼쪽(-Z) +90°, 오른쪽(+Z) -90°
         v 0.30(=캔버스 y 0.70H)은 기수 다리 뒤쪽 옆구리 — 등자·장딴지에 가리지 않는 자리 */
      num(W * 0.25, H * 0.80, Math.PI / 2, 84);
      num(W * 0.75, H * 0.80, -Math.PI / 2, 84);
      num(W * 0.5, H * 0.80, 0, 40);
    }
    draw();
    var t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
    rec.tex = t; rec.draw = draw;
    return rec;
  }

  function buildHorse(e, redraws) {
    var coat = e.horse.coat, silk = e.horse.silk;
    var cst = coatStyle(coat);
    var coatMat = coatMaterial(coat, 0.62);
    var pointMat = coatMaterial(cst.leg, 0.58);
    var maneMat = hairMaterial(cst.mane);
    var muzzleMat = coatMaterial(cst.muzzle, 0.66);
    var hoofMat = stdMat(cst.hoof, 0.42, 0.0);
    var darkMat = stdMat('#0A0705', 0.18, 0.0);
    var silkMat = stdMat(silk.body, 0.58, 0.02);
    var sleeveMat = stdMat(silk.sleeve, 0.58, 0.02);
    var capMat = stdMat(silk.cap, 0.52, 0.02);
    var skinMat = stdMat('#E7B48C', 0.75, 0.0);
    var pantsMat = stdMat('#F2EEE3', 0.7, 0.0);
    var bootMat = stdMat('#16171B', 0.4, 0.05);
    var leatherMat = stdMat('#33241A', 0.58, 0.02);
    var ironMat = stdMat('#C9CCD2', 0.32, 0.72);

    var root = new THREE.Group();
    var body = new THREE.Group();
    root.add(body);

    /* ---- 몸통: 깊은 흉곽 · 잘록한 옆구리 · 둥근 엉덩이 (로프트 곡면) ---- */
    var torsoList = [P(torsoGeo())];
    [-1, 1].forEach(function (sd) {
      torsoList.push(P(sphGeo(), 0.455, 1.16, sd * 0.150, 0, 0, 0, 0.185, 0.265, 0.112));   /* 어깨 근육 */
    });
    mesh(body, coatMat, torsoList, true, true);

    /* ---- 목 (아래·위 두 마디 — 겹쳐 이어지는 곡선) ---- */
    var neck = new THREE.Group();
    neck.position.set(0.575, 1.385, 0);
    neck.rotation.z = -0.52;
    body.add(neck);
    mesh(neck, coatMat, [P(neckLoGeo())], true);

    /* 목 뒤 갈기 — 덧등 라인을 따라 겹겹이 휘어 흐르는 갈기 다발 */
    function crestAt(stList, yy) {
      var k;
      for (k = 0; k < stList.length - 1; k++) {
        if (yy >= stList[k][0] && yy <= stList[k + 1][0]) {
          var f2 = (yy - stList[k][0]) / (stList[k + 1][0] - stList[k][0]);
          return { cx: lerp(stList[k][1], stList[k + 1][1], f2), rx: lerp(stList[k][2], stList[k + 1][2], f2), rz: lerp(stList[k][3], stList[k + 1][3], f2) };
        }
      }
      var l = stList[stList.length - 1];
      return { cx: l[1], rx: l[2], rz: l[3] };
    }
    function maneList(stList, n, y0, y1, r0, h0) {
      var list = [], m;
      for (m = 0; m < n; m++) {
        var tt = n === 1 ? 0.5 : m / (n - 1);
        var yy = lerp(y0, y1, tt);
        var cr = crestAt(stList, yy);
        var bx = cr.cx - cr.rx + 0.030;
        var zoff = (m % 2 === 0 ? 1 : -1) * (0.014 + 0.020 * frac(m * 0.37));
        var ang = 1.90 + 0.52 * frac(m * 0.618) + (m % 3 === 0 ? 0.06 : 0);
        var hh = h0 * (0.78 + 0.44 * frac(m * 0.271));
        var rr = r0 * (0.85 + 0.30 * frac(m * 0.413));
        var dx = -Math.sin(ang) * hh * 0.40, dy = Math.cos(ang) * hh * 0.40;
        list.push(P(coneGeo(Math.round(rr * 1000) / 1000, Math.round(hh * 1000) / 1000), bx + dx, yy + dy, zoff, 0, 0, ang, 0.62, 1, 1.0));
      }
      return list;
    }
    mesh(neck, maneMat, [P(crestRidge(NECK_LO))].concat(maneList(NECK_LO, 12, -0.12, 0.40, 0.060, 0.28)), false);

    var neckUp = new THREE.Group();
    neckUp.position.set(0, 0.30, 0);
    neckUp.rotation.z = 0.22;
    neck.add(neckUp);
    mesh(neckUp, coatMat, [P(neckUpGeo())], true);
    mesh(neckUp, maneMat, [P(crestRidge(NECK_UP))].concat(maneList(NECK_UP, 12, -0.20, 0.38, 0.054, 0.25)), false);

    /* ---- 머리 (날렵한 두개골 · 볼 · 주둥이 · 귀 · 눈 · 콧구멍 · 굴레) ---- */
    var head = new THREE.Group();
    head.position.set(0, 0.36, 0);
    head.rotation.z = -1.72;
    neckUp.add(head);

    var headCoat = [
      P(headGeo()),
      P(coneGeo(0.036, 0.15), -0.052, -0.005, 0.048, 0.16, 0, 1.80, 1.12, 1, 0.72),   /* 왼 귀 */
      P(coneGeo(0.036, 0.15), -0.052, -0.005, -0.048, -0.16, 0, 1.80, 1.12, 1, 0.72)   /* 오른 귀 */
    ];
    mesh(head, coatMat, headCoat, true);
    mesh(head, muzzleMat, [P(sphGeo(), 0.024, 0.535, 0, 0, 0, 0, 0.048, 0.040, 0.047)], false);
    mesh(head, darkMat, [
      P(sphGeo(), 0.0, 0.128, 0.090, 0, 0, 0, 0.021, 0.024, 0.016),
      P(sphGeo(), 0.0, 0.128, -0.090, 0, 0, 0, 0.021, 0.024, 0.016),
      P(sphGeo(), 0.055, 0.497, 0.030, 0, 0, 0, 0.015, 0.018, 0.012),
      P(sphGeo(), 0.055, 0.497, -0.030, 0, 0, 0, 0.015, 0.018, 0.012)
    ], false);
    var bridle = [
      P(torusGeo(1, 0.1), 0.020, 0.090, 0, Math.PI / 2, 0, 0, 0.140, 0.100, 0.085),      /* 이마띠 */
      P(torusGeo(1, 0.1), 0.005, 0.415, 0, Math.PI / 2, 0, 0, 0.075, 0.064, 0.085),      /* 코띠 */
      rodP([0.030, 0.090, 0.094], [0.008, 0.415, 0.058], 0.007, 0.007, 5),
      rodP([0.030, 0.090, -0.094], [0.008, 0.415, -0.058], 0.007, 0.007, 5)
    ];
    mesh(head, leatherMat, bridle, false);
    mesh(head, ironMat, [
      P(torusGeo(0.030, 0.0075), 0.022, 0.455, 0.070),
      P(torusGeo(0.030, 0.0075), 0.022, 0.455, -0.070)
    ], false);
    /* 앞머리 갈기 — 귀 사이에서 이마 위로 흘러내림 */
    mesh(head, maneMat, [
      P(coneGeo(0.042, 0.18), -0.076, 0.085, 0.0, 0, 0, -0.52, 0.62, 1, 0.95),
      P(coneGeo(0.040, 0.16), -0.080, 0.078, 0.024, 0, 0, -0.44, 0.62, 1, 0.9),
      P(coneGeo(0.040, 0.16), -0.080, 0.078, -0.024, 0, 0, -0.60, 0.62, 1, 0.9)
    ], false);

    /* ---- 꼬리 (꼬리뿌리 + 흩날리는 다발) ---- */
    var tail = new THREE.Group();
    tail.position.set(-0.845, 1.315, 0);
    tail.rotation.z = 2.42;
    body.add(tail);
    mesh(tail, coatMat, [P(sphGeo(), 0, 0.0, 0, 0, 0, 0, 0.060, 0.10, 0.056), rodP([0, 0.02, 0], [0, 0.22, 0], 0.046, 0.040, 7)], true);
    var tail2 = new THREE.Group(); tail2.position.set(0, 0.19, 0); tail2.rotation.z = 0.20; tail.add(tail2);
    var tail3 = new THREE.Group(); tail3.position.set(0, 0.20, 0); tail3.rotation.z = 0.24; tail2.add(tail3);
    function tailLocks(n, len, r, spread) {
      var list = [], m;
      for (m = 0; m < n; m++) {
        var tt = n <= 1 ? 0 : m / (n - 1) - 0.5;
        var ang = tt * spread;
        var h2 = len * (0.86 + 0.28 * frac(m * 0.37));
        var zz = tt * 0.075;
        list.push(P(coneGeo(Math.round(r * 1000) / 1000, Math.round(h2 * 1000) / 1000), tt * 0.012, h2 * 0.40, zz, 0, 0, -ang, 0.9, 1, 1.0));
      }
      return list;
    }
    mesh(tail2, maneMat, tailLocks(6, 0.40, 0.072, 0.34).concat([P(coneGeo(0.080, 0.40), 0, 0.16, 0, 0, 0, 0, 0.9, 1, 1.0)]), false);
    mesh(tail3, maneMat, tailLocks(7, 0.58, 0.062, 0.62), false);

    /* ---- 4다리: 어깨/엉덩이 → 무릎·비절 → 구절(fetlock) → 발목(pastern) → 발굽 ----
       모든 마디가 관절 구로 겹쳐 들어가 어떤 각도에서도 틈이 생기지 않음 */
    var legs = [];
    function buildLeg(front, side) {
      var hip = new THREE.Group();
      if (front) hip.position.set(0.42, 1.10, side * 0.150);
      else hip.position.set(-0.46, 1.24, side * 0.155);
      body.add(hip);

      var knee = new THREE.Group();
      var fet = new THREE.Group();
      var hoofGrp = new THREE.Group();
      var hoof;

      if (front) {
        /* 상완+전완 (어깨 관절 덮개와 함께 코트색) */
        mesh(hip, coatMat, [
          rodP([0.005, 0.17, 0], [0.0, -0.48, 0], 0.110, 0.060, 10),
          P(sphGeo(), 0.0, 0.05, 0, 0, 0, 0, 0.100, 0.125, 0.078)
        ], true);
        knee.position.set(0, -0.48, 0);
        hip.add(knee);
        mesh(knee, coatMat, [P(sphGeo(), 0, 0, 0, 0, 0, 0, 0.070, 0.068, 0.054)], true);          /* 무릎 관절 */
        mesh(knee, pointMat, [rodP([0, -0.01, 0], [0, -0.335, 0], 0.046, 0.040, 9)], true);        /* 정강이(원통골) */
        fet.position.set(0, -0.335, 0);
        knee.add(fet);
        mesh(fet, pointMat, [
          P(sphGeo(), 0, 0, 0, 0, 0, 0, 0.059, 0.054, 0.047),                                       /* 구절(fetlock) */
          rodP([0, 0, 0], [0.088, -0.130, 0], 0.040, 0.046, 9)                                       /* 발목(pastern) */
        ], true);
        hoofGrp.position.set(0.088, -0.130, 0);
        hoofGrp.rotation.z = 0.30;
        fet.add(hoofGrp);
        hoof = mesh(hoofGrp, hoofMat, [P(hoofGeo())], true);
      } else {
        /* 대퇴부 근육 + 하퇴 → 비절(hock) */
        mesh(hip, coatMat, [
          P(sphGeo(), 0.030, -0.15, 0, 0, 0, 0, 0.158, 0.272, 0.140),
          rodP([0.030, 0.04, 0], [-0.06, -0.62, 0], 0.108, 0.054, 10)
        ], true);
        knee.position.set(-0.06, -0.62, 0);
        hip.add(knee);
        mesh(knee, coatMat, [
          P(sphGeo(), 0, 0, 0, 0, 0, 0, 0.068, 0.066, 0.052),                                        /* 비절 관절 */
          P(sphGeo(), -0.054, 0.028, 0, 0, 0, 0, 0.040, 0.055, 0.034)                                /* 비절 뒤 돌출(종골) */
        ], true);
        mesh(knee, pointMat, [rodP([0, -0.01, 0], [0, -0.335, 0], 0.044, 0.039, 9)], true);
        fet.position.set(0, -0.335, 0);
        knee.add(fet);
        mesh(fet, pointMat, [
          P(sphGeo(), 0, 0, 0, 0, 0, 0, 0.057, 0.052, 0.046),
          rodP([0, 0, 0], [0.080, -0.120, 0], 0.038, 0.044, 9)
        ], true);
        hoofGrp.position.set(0.080, -0.120, 0);
        hoofGrp.rotation.z = 0.28;
        fet.add(hoofGrp);
        hoof = mesh(hoofGrp, hoofMat, [P(hoofGeo())], true);
      }
      return { hip: hip, knee: knee, fet: fet, hoof: hoof, front: front, side: side };
    }
    legs.push(buildLeg(true, -1), buildLeg(true, 1), buildLeg(false, -1), buildLeg(false, 1));
    legs[0].off = 0.44; legs[1].off = 0.56; legs[2].off = 0.0; legs[3].off = 0.10;
    legs.forEach(function (L) { L.prevU = frac(-L.off); });

    /* ---- 안장 · 안장포 · 고삐띠 · 등자 ---- */
    mesh(body, leatherMat, [
      P(sphGeo(), 0.03, 1.500, 0, 0, 0, 0.05, 0.200, 0.055, 0.150),                     /* 안장 좌판 */
      P(sphGeo(), -0.05, 1.522, 0, 0, 0, 0, 0.075, 0.050, 0.112)                        /* 안장 뒤 아치 */
    ], false);
    var flapList = [];
    [-1, 1].forEach(function (sd) {
      flapList.push(P(sphGeo(), 0.065, 1.355, sd * 0.230, 0, 0, 0.06, 0.120, 0.160, 0.030));            /* 안장 날개 */
      flapList.push(rodP([0.02, 1.46, sd * 0.224], [0.085, 1.075, sd * 0.292], 0.011, 0.011, 5));      /* 등자 가죽 */
    });
    mesh(body, leatherMat, flapList, false);
    mesh(body, ironMat, [
      P(torusGeo(0.046, 0.012), 0.095, 1.018, 0.295, 0, 0, 0),
      P(torusGeo(0.046, 0.012), 0.095, 1.018, -0.295, 0, 0, 0)
    ], false);
    mesh(body, leatherMat, [P(girthGeo())], false);

    var clothRec = makeClothTexture(e.no, silk.body);
    var clothMat = new THREE.MeshStandardMaterial({ map: clothRec.tex, roughness: 0.78, metalness: 0.0, side: THREE.DoubleSide });
    var cloth = new THREE.Mesh(clothGeo(), clothMat);
    cloth.receiveShadow = true;
    body.add(cloth);
    redraws.push(function () { clothRec.draw(); });

    /* ---- 3D 기수 (크라우치 자세 · 실크 · 헬멧 + 고글) ---- */
    var jockey = new THREE.Group();
    jockey.position.set(0.02, 1.50, 0);
    body.add(jockey);

    var jPants = [P(sphGeo(), 0, 0, 0, 0, 0, 0, 0.145, 0.115, 0.150)];
    var jSilk = [
      rodP([0.0, 0.06, 0], [0.27, 0.27, 0], 0.125, 0.105, 10),
      rodP([0.17, 0.16, 0], [0.30, 0.30, 0], 0.112, 0.100, 10),
      P(sphGeo(), 0.30, 0.31, 0, 0, 0, 0, 0.115, 0.105, 0.145)
    ];
    var jSkin = [
      rodP([0.31, 0.34, 0], [0.39, 0.42, 0], 0.050, 0.048, 7),
      P(sphGeo(), 0.425, 0.465, 0, 0, 0, 0, 0.095, 0.102, 0.092)
    ];
    var jCap = [P(sphGeo(), 0.415, 0.49, 0, 0, 0, 0, 0.118, 0.105, 0.112)];
    var jBoot = [
      P(boxGeo(0.13, 0.022, 0.155), 0.536, 0.472, 0, 0, 0, -0.38),
      P(boxGeo(0.045, 0.048, 0.15), 0.512, 0.432, 0)
    ];
    [-1, 1].forEach(function (sd) {
      var sh = [0.285, 0.31, sd * 0.145], el = [0.44, 0.21, sd * 0.215], hd = [0.575, 0.19, sd * 0.125];
      jSilk.push(P(sphGeo(), sh[0], sh[1], sh[2], 0, 0, 0, 0.060, 0.058, 0.056));
      jSilk.push(rodP(sh, el, 0.054, 0.046, 7), P(sphGeo(), el[0], el[1], el[2], 0, 0, 0, 0.050));
      jSilk.push(rodP(el, hd, 0.046, 0.040, 7));
      jBoot.push(P(sphGeo(), hd[0], hd[1], hd[2], 0, 0, 0, 0.048, 0.045, 0.048));
    });
    [-1, 1].forEach(function (sd) {
      var hp = [0.0, -0.02, sd * 0.135], kn = [0.30, -0.23, sd * 0.30], bt = [0.17, -0.37, sd * 0.305], toe = [0.075, -0.46, sd * 0.30];
      jPants.push(rodP(hp, kn, 0.072, 0.056, 8), P(sphGeo(), kn[0], kn[1], kn[2], 0, 0, 0, 0.060));
      jPants.push(rodP(kn, bt, 0.056, 0.050, 8));
      jBoot.push(rodP(bt, toe, 0.056, 0.052, 8));
    });
    mesh(jockey, pantsMat, jPants, true);
    mesh(jockey, silkMat, jSilk, true);
    mesh(jockey, skinMat, jSkin, false);
    mesh(jockey, capMat, jCap, true);
    mesh(jockey, bootMat, jBoot, false);

    /* ---- 고삐: 손 ↔ 물고리(rein) 사이를 매 프레임 연결 ---- */
    var hands = [], bits = [], reins = [], UP = new THREE.Vector3(0, 1, 0);
    [-1, 1].forEach(function (sd) {
      var h = new THREE.Object3D(); h.position.set(0.575, 0.19, sd * 0.125); jockey.add(h); hands.push(h);
      var b = new THREE.Object3D(); b.position.set(0.022, 0.455, sd * 0.070); head.add(b); bits.push(b);
      var rm = new THREE.Mesh(cylGeo(0.009, 0.009, 1, 5), leatherMat);
      rm.frustumCulled = false;
      root.add(rm); reins.push(rm);
    });
    var _ra = new THREE.Vector3(), _rb = new THREE.Vector3(), _rd = new THREE.Vector3();
    function updateReins() {
      for (var s = 0; s < 2; s++) {
        hands[s].getWorldPosition(_ra);
        bits[s].getWorldPosition(_rb);
        root.worldToLocal(_ra); root.worldToLocal(_rb);
        _rd.copy(_rb).sub(_ra);
        var len = Math.max(0.05, _rd.length());
        var m = reins[s];
        m.position.copy(_ra).add(_rb).multiplyScalar(0.5);
        m.scale.set(1, len, 1);
        m.quaternion.setFromUnitVectors(UP, _rd.normalize());
      }
    }

    /* ---- 마번 원형 칩 (Billboard) ---- */
    var chipLo = makeChipTexture(e.no, silk.body, false);
    var chipHi = makeChipTexture(e.no, silk.body, true);
    var chipMat = new THREE.SpriteMaterial({ map: chipLo.tex, transparent: true, depthWrite: false });
    var chip = new THREE.Sprite(chipMat);
    chip.position.set(0, 2.76, 0);
    chip.scale.set(0.74, 0.74, 1);
    root.add(chip);
    redraws.push(function () { drawChip(chipLo); drawChip(chipHi); });

    /* ---- 결승 프리즈 — 1·2·3착 지면 링 + 말 위 배지 (프리즈 때 차례로 등장) ---- */
    /* ---- 캡슐 이름표 (경주마 이름만 — 번호는 헬멧 위 원형 칩 하나만) — PC 전용, 겹치면 자동 생략 ---- */
    var plateRec = makeNamePlateTexture(e.no, e.horse.name, silk.body);
    var plateMat = new THREE.SpriteMaterial({ map: plateRec.tex, transparent: true, depthWrite: false, fog: false });
    var plate = new THREE.Sprite(plateMat);
    plate.position.set(0, 2.76, 0);
    plate.scale.set(plateRec.worldW, plateRec.worldH, 1);
    plate.visible = false;
    root.add(plate);
    redraws.push(function () { try { plateRec.draw(); } catch (err) {} });

    /* ---- 결승 프리즈 — 1·2·3착 지면 링 + 말 위 배지 (프리즈 때 차례로 등장) ---- */
    var ringMat = new THREE.MeshBasicMaterial({ color: 0xFFD166, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false, fog: false });
    var ring = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.085, 8, 44), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.12, 0);
    ring.visible = false;
    root.add(ring);
    var badgeMat = new THREE.SpriteMaterial({ map: null, transparent: true, depthWrite: false, fog: false });
    var badge = new THREE.Sprite(badgeMat);
    badge.position.set(0, 3.75, 0);
    badge.scale.set(0, 0, 1);
    badge.visible = false;
    root.add(badge);

    return {
      root: root, body: body, neck: neck, neckUp: neckUp, head: head,
      tail: tail, tail2: tail2, tail3: tail3, maneTufts: [], legs: legs,
      jockey: jockey, cloth: cloth, clothMat: clothMat, clothTex: clothRec.tex,
      chip: chip, chipMat: chipMat, chipTexLo: chipLo.tex, chipTexHi: chipHi.tex, chipTexLoRec: chipLo, chipTexHiRec: chipHi,
      ring: ring, ringMat: ringMat, badge: badge, badgeMat: badgeMat, ringOn: -1,
      plate: plate, plateMat: plateMat, plateRec: plateRec, plateOn: false,
      reins: reins, updateReins: updateReins,
      gait: Math.random() * 6.28, seed: Math.random() * 6.28, chipHiOn: false
    };
  }

  /* ---------- 갤럽 · 걷기(예시장) · 정지 자세 ---------- */
  function updateHorsePose(hm, dt, time, info) {
    var walk = info.mode === 'walk';
    if (walk) {
      /* 예시장 천천히 걷기 — 4박자 걷기, 목·머리 끄덕임 */
      hm.gait += dt * 4.4 * (info.rate || 1);
      var gt = frac(hm.gait / (Math.PI * 2));
      var ws = 2 * Math.PI * gt;
      hm.body.position.y = 0.012 * Math.sin(2 * ws);
      hm.body.rotation.z = 0.012 * Math.sin(ws + 0.4);
      hm.body.rotation.x = 0.008 * Math.sin(ws);
      for (var wi = 0; wi < 4; wi++) {
        var WL = hm.legs[wi];
        var wu = frac(gt - WL.off);
        var wq = wu < 0.55 ? wu / 0.55 : (wu - 0.55) / 0.45;
        var wsw = Math.sin(Math.PI * wq);
        var wh, wk, wf;
        if (wu < 0.55) {
          wh = WL.front ? lerp(0.40, -0.32, wq) : lerp(0.28, -0.38, wq);
          wk = WL.front ? -0.04 - 0.12 * wsw : 0.10 + 0.12 * wsw;
          wf = WL.front ? 0.12 - 0.08 * wsw : 0.12 - 0.05 * wsw;
        } else {
          wh = WL.front ? lerp(-0.32, 0.40, smoothstep(0, 1, wq)) : lerp(-0.38, 0.28, smoothstep(0, 1, wq));
          wk = WL.front ? -0.04 - 0.72 * wsw : 0.10 + 0.46 * wsw;
          wf = WL.front ? 0.12 + 0.46 * wsw : 0.12 + 0.26 * wsw;
        }
        WL.hip.rotation.z = wh; WL.knee.rotation.z = wk; WL.fet.rotation.z = wf;
      }
      hm.neck.rotation.z = -0.58 + 0.07 * Math.sin(ws);
      hm.neckUp.rotation.z = 0.24 + 0.03 * Math.sin(ws + 0.5);
      hm.head.rotation.z = -1.66 + 0.05 * Math.sin(ws + 0.9);
      hm.tail.rotation.z = 2.36 + 0.10 * Math.sin(time * 1.6 + hm.seed);
      hm.tail2.rotation.z = 0.20 + 0.07 * Math.sin(time * 1.9 + hm.seed + 0.5);
      hm.tail3.rotation.z = 0.24 + 0.09 * Math.sin(time * 2.1 + hm.seed + 1.0);
      for (var wm = 0; wm < hm.maneTufts.length; wm++) {
        hm.maneTufts[wm].rotation.z = hm.maneTufts[wm].userData.base + 0.05 * Math.sin(time * 1.4 + wm);
      }
      hm.jockey.position.y = 1.50 + 0.006 * Math.sin(2 * ws);
      hm.jockey.rotation.z = 0.02 * Math.sin(ws);
      hm.chip.scale.set(0.74, 0.74, 1);
      hm.chip.position.y = 2.76;
      if (hm.chipHiOn) { hm.chipHiOn = false; hm.chipMat.map = hm.chipTexLo; hm.chipMat.needsUpdate = true; }
      return;
    }
    var run = info.mode === 'gallop';
    if (run) hm.gait += dt * 17 * info.rate;
    var g = hm.gait;
    var t = frac(g / (Math.PI * 2));
    var amp = info.amp;
    var w = 4 * Math.PI * t;

    if (run) {
      /* 공중 체공 → 착지 → 밀어차기 (한 스트라이드에 2회 바운드) */
      hm.body.position.y = (0.070 + 0.095 * Math.sin(w - 1.82)) * amp;
      hm.body.rotation.z = 0.095 * Math.sin(2 * Math.PI * t + 0.5) * amp;
      hm.body.rotation.x = 0.032 * Math.sin(2 * Math.PI * t) * amp;
    } else {
      hm.body.position.y = 0.004 + 0.006 * Math.sin(time * 1.7 + hm.seed);
      hm.body.rotation.z = 0.010 * Math.sin(time * 1.1 + hm.seed);
      hm.body.rotation.x = 0.007 * Math.sin(time * 0.8 + hm.seed * 1.7);
    }

    for (var i = 0; i < 4; i++) {
      var L = hm.legs[i];
      if (!run) {
        if (L.front) { L.hip.rotation.z = i === 1 ? 0.05 : 0.01; L.knee.rotation.z = -0.03; L.fet.rotation.z = 0.06; }
        else { L.hip.rotation.z = i === 2 ? 0.10 : 0.05; L.knee.rotation.z = 0.14; L.fet.rotation.z = 0.10; }
        continue;
      }
      var u = frac(t - L.off);
      var sf = L.front ? 0.30 : 0.27;
      var hip, knee, fet;
      if (u < sf) {
        /* 착지 ~ 밀어차기 (스탠스) */
        var q = u / sf;
        var arc = Math.sin(q * Math.PI);
        if (L.front) {
          hip = lerp(0.86, -0.62, q) + 0.04 * arc;
          knee = -0.05 - 0.20 * arc;
          fet = 0.28 - 0.20 * arc;
        } else {
          hip = lerp(0.55, -0.85, q);
          knee = 0.12 + 0.26 * arc;
          fet = 0.16 - 0.08 * arc;
        }
      } else {
        /* 스윙 — 다리를 크게 접었다가 앞으로 쭉 뻗으며 착지 */
        var q2 = (u - sf) / (1 - sf);
        var fold = Math.pow(Math.sin(Math.PI * Math.pow(q2, 0.82)), 1.9);
        if (L.front) {
          hip = lerp(-0.62, 0.86, smoothstep(0, 1, q2)) + 0.16 * fold;
          knee = -0.05 - 1.62 * fold;
          fet = 0.28 + 0.88 * fold;
        } else {
          hip = lerp(-0.85, 0.55, smoothstep(0, 1, q2)) + 0.22 * fold;
          knee = 0.12 + 1.25 * fold;
          fet = 0.16 + 0.70 * fold;
        }
      }
      L.hip.rotation.z = hip;
      L.knee.rotation.z = knee;
      L.fet.rotation.z = fet;
    }

    if (run) {
      /* 질주 중 — 목을 앞으로 길게 뻗고 머리·목 상하 펌핑 */
      hm.neck.rotation.z = -0.96 + 0.16 * Math.sin(2 * Math.PI * t + 1.15) * amp;
      hm.neckUp.rotation.z = 0.34 + 0.08 * Math.sin(2 * Math.PI * t + 0.55) * amp;
      hm.head.rotation.z = -1.16 - 0.07 * Math.sin(2 * Math.PI * t + 0.95) * amp;
      hm.tail.rotation.z = 1.62 + 0.14 * amp + 0.07 * Math.sin(w) * amp;
      hm.tail2.rotation.z = 0.12 + 0.12 * Math.sin(w + 0.9) * amp;
      hm.tail3.rotation.z = 0.16 + 0.14 * Math.sin(w + 1.7) * amp;
    } else {
      hm.neck.rotation.z = -0.52 + 0.018 * Math.sin(time * 1.3 + hm.seed);
      hm.neckUp.rotation.z = 0.22 + 0.012 * Math.sin(time * 1.6 + hm.seed);
      hm.head.rotation.z = -1.72 + 0.03 * Math.sin(time * 1.9 + hm.seed * 0.7);
      hm.tail.rotation.z = 2.42 + 0.07 * Math.sin(time * 1.2 + hm.seed);
      hm.tail2.rotation.z = 0.20 + 0.06 * Math.sin(time * 1.5 + hm.seed + 0.5);
      hm.tail3.rotation.z = 0.24 + 0.08 * Math.sin(time * 1.7 + hm.seed + 1.0);
    }

    for (var m = 0; m < hm.maneTufts.length; m++) {
      var mt = hm.maneTufts[m];
      mt.rotation.z = mt.userData.base + (run ? 0.22 * Math.sin(w + m * 0.9) * amp : 0.05 * Math.sin(time * 1.4 + m));
    }

    /* 기수 — 말 바운스에 맞춘 충격 흡수 */
    if (run) {
      hm.jockey.position.y = 1.50 - 0.035 * Math.sin(w - 0.6) * amp;
      hm.jockey.rotation.z = 0.03 * Math.sin(2 * Math.PI * t + 0.2) * amp;
    } else {
      hm.jockey.position.y = 1.50 + 0.004 * Math.sin(time * 1.7 + hm.seed);
      hm.jockey.rotation.z = 0;
    }

    /* 마번 칩 — 과도하게 크지 않게, 판정 하이라이트는 크고 선명하게 */
    var cs = 0.74;
    if (info.replayHi) cs = 1.5 + 0.07 * Math.sin(time * 12);
    else if (info.selected) cs = 0.88;
    hm.chip.scale.set(cs, cs, 1);
    hm.chip.position.y = run ? 2.72 : 2.76;
    if (hm.chipHiOn !== !!info.replayHi) {
      hm.chipHiOn = !!info.replayHi;
      hm.chipMat.map = info.replayHi ? hm.chipTexHi : hm.chipTexLo;
      hm.chipMat.needsUpdate = true;
    }
  }

  /* ============================================================
     Three.js 씬 팩토리
  ============================================================ */
  function create(canvas) {
    var renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    } catch (e) { return null; }
    renderer.setPixelRatio(1);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    var scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xdde8ee, 240, 700);
    var camera = new THREE.PerspectiveCamera(45, 2.5, 0.2, 1700);

    var W = 640, H = 260, narrow = false, mobile = false;
    var redrawList = [];   /* 폰트 로드 후 텍스트 캔버스 다시 그리기 */
    var PLACE_COLORS = [0xFFD166, 0xD7DEEA, 0xE2A97E];
    var placeTex = [];
    (function () {
      var cols = [['#FFD166', '#3A2603'], ['#D7DEEA', '#1D2634'], ['#E2A97E', '#3A2110']];
      var labels = ['1착', '2착', '3착'];
      for (var k = 0; k < 3; k++) {
        var pc = makeCanvas(256, 96), pg = pc.getContext('2d');
        pg.clearRect(0, 0, 256, 96);
        var r = 40;
        pg.beginPath();
        pg.moveTo(r, 6); pg.lineTo(256 - r, 6); pg.quadraticCurveTo(250, 6, 250, r);
        pg.lineTo(250, 96 - r); pg.quadraticCurveTo(250, 90, 256 - r, 90);
        pg.lineTo(r, 90); pg.quadraticCurveTo(6, 90, 6, 96 - r);
        pg.lineTo(6, r); pg.quadraticCurveTo(6, 6, r, 6);
        pg.closePath();
        pg.fillStyle = cols[k][0]; pg.fill();
        pg.lineWidth = 6; pg.strokeStyle = 'rgba(255,255,255,0.92)'; pg.stroke();
        pg.fillStyle = cols[k][1];
        pg.font = '900 54px "Pretendard Variable", Pretendard, sans-serif';
        pg.textAlign = 'center'; pg.textBaseline = 'middle';
        pg.fillText(labels[k], 128, 52);
        var t = new THREE.CanvasTexture(pc); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
        placeTex.push(t);
      }
    })();

    /* ---------- 조명 ---------- */
    var hemi = new THREE.HemisphereLight(0xcfe4ff, 0x7a9a66, 0.70);
    scene.add(hemi);

    var sun = new THREE.DirectionalLight(0xfff1d6, 1.08);
    sun.position.set(-58, 92, 62);
    sun.target.position.set(0, 0, 0);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -118; sun.shadow.camera.right = 118;
    sun.shadow.camera.top = 118; sun.shadow.camera.bottom = -118;
    sun.shadow.camera.near = 20; sun.shadow.camera.far = 420;
    sun.shadow.bias = -0.0009;
    sun.shadow.normalBias = 0.03;
    sun.shadow.camera.updateProjectionMatrix();
    scene.add(sun); scene.add(sun.target);

    var fillLight = new THREE.DirectionalLight(0xbfd4ff, 0.18);
    fillLight.position.set(46, 40, -70);
    scene.add(fillLight);

    var spotA = new THREE.SpotLight(0xffe2b0, 0, 300, 0.66, 0.7, 1.1);
    spotA.position.set(-62, 36, -30); spotA.target.position.set(-18, 0, 16);
    scene.add(spotA); scene.add(spotA.target);
    var spotB = new THREE.SpotLight(0xffe2b0, 0, 300, 0.66, 0.7, 1.1);
    spotB.position.set(62, 36, -30); spotB.target.position.set(18, 0, 16);
    scene.add(spotB); scene.add(spotB.target);
    var spotC = new THREE.SpotLight(0xffe9c0, 0, 360, 0.72, 0.75, 1.0);
    spotC.position.set(-34, 42, 34); spotC.target.position.set(-4, 0, 32);
    scene.add(spotC); scene.add(spotC.target);
    var spotD = new THREE.SpotLight(0xffe9c0, 0, 360, 0.72, 0.75, 1.0);
    spotD.position.set(34, 42, 34); spotD.target.position.set(4, 0, 34);
    scene.add(spotD); scene.add(spotD.target);

    /* ---------- 하늘 돔 · 해/달 · 별 ---------- */
    var skyDayTex = makeSkyTexture(false), skyNightTex = makeSkyTexture(true);
    var skyDome = new THREE.Mesh(new THREE.SphereGeometry(860, 32, 18), new THREE.MeshBasicMaterial({ map: skyDayTex, side: THREE.BackSide, fog: false, depthWrite: false }));
    skyDome.renderOrder = -10;
    scene.add(skyDome);

    var sunDisc = new THREE.Mesh(new THREE.SphereGeometry(24, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff3cf, fog: false }));
    var sunDir = new THREE.Vector3(-58, 92, 62).normalize();
    sunDisc.position.copy(sunDir.clone().multiplyScalar(790));
    scene.add(sunDisc);

    var moonDisc = new THREE.Mesh(new THREE.SphereGeometry(17, 16, 12), new THREE.MeshBasicMaterial({ color: 0xdfe8ff, fog: false }));
    moonDisc.position.set(0.42, 0.58, 0.70).normalize().multiplyScalar(790);
    moonDisc.visible = false;
    scene.add(moonDisc);

    var starGeo = new THREE.BufferGeometry();
    (function () {
      var sp = [];
      for (var i = 0; i < 750; i++) {
        var a = Math.random() * Math.PI * 2, el = Math.random() * 0.95 + 0.1, rr = 800;
        sp.push(Math.cos(a) * Math.cos(el) * rr, Math.sin(el) * rr, Math.sin(a) * Math.cos(el) * rr);
      }
      starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    })();
    var stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xdfe8ff, size: 2.0, sizeAttenuation: false, transparent: true, opacity: 0.9, fog: false }));
    stars.visible = false;
    scene.add(stars);

    /* ---------- 땅 · 잔디 인필드 · 더트 트랙 ---------- */
    var groundTex = makeGrassTexture(false); groundTex.repeat.set(70, 70);
    var ground = new THREE.Mesh(new THREE.PlaneGeometry(1000, 1000), new THREE.MeshStandardMaterial({ map: groundTex, roughness: 1, metalness: 0 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.07;
    ground.receiveShadow = true;
    scene.add(ground);

    var infieldTex = makeGrassTexture(true);
    var infield = new THREE.Mesh(makeInfieldGeometry(), new THREE.MeshStandardMaterial({ map: infieldTex, roughness: 1, metalness: 0 }));
    infield.position.y = 0.03;
    infield.receiveShadow = true;
    scene.add(infield);

    /* 중앙 원 엠블럼 (캔버스 텍스트) */
    var emblemCanvas = makeCanvas(512, 512), emblemTex = null;
    var emblemPlane = null;
    (function () {
      var g = emblemCanvas.getContext('2d');
      function draw() {
        g.clearRect(0, 0, 512, 512);
        g.strokeStyle = 'rgba(255,255,255,0.80)'; g.lineWidth = 12;
        g.beginPath(); g.arc(256, 256, 222, 0, Math.PI * 2); g.stroke();
        g.strokeStyle = 'rgba(243,198,119,0.9)'; g.lineWidth = 6;
        g.beginPath(); g.arc(256, 256, 190, 0, Math.PI * 2); g.stroke();
        g.fillStyle = 'rgba(255,255,255,0.90)';
        g.font = '900 112px "Pretendard Variable", Pretendard, sans-serif';
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText('레드마컵', 256, 246);
        g.fillStyle = 'rgba(243,198,119,0.95)';
        g.font = '900 52px "Pretendard Variable", Pretendard, sans-serif';
        g.fillText('REDMA CUP', 256, 344);
        if (emblemTex) emblemTex.needsUpdate = true;
      }
      draw();
      emblemTex = new THREE.CanvasTexture(emblemCanvas); emblemTex.encoding = THREE.sRGBEncoding; emblemTex.anisotropy = 4;
      var m = new THREE.MeshBasicMaterial({ map: emblemTex, transparent: true, depthWrite: false });
      emblemPlane = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), m);
      emblemPlane.rotation.x = -Math.PI / 2;
      emblemPlane.position.set(0, 0.06, 0);
      scene.add(emblemPlane);
      redrawList.push(draw);
    })();

    var dirt = makeDirtTextures();
    var trackMat = new THREE.MeshStandardMaterial({ map: dirt.map, bumpMap: dirt.bump, bumpScale: 0.07, roughness: 0.96, metalness: 0.0 });
    var trackMesh = new THREE.Mesh(ribbonGeo(-TRACK.HW, TRACK.HW, 0.02, 220, 4, 16), trackMat);
    trackMesh.receiveShadow = true;
    scene.add(trackMesh);

    /* 결승선 체커 (직선 구간 x=0, z=24.5..43.5) */
    var checkerTex = makeCheckerTexture();
    var finishChecker = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 19), new THREE.MeshStandardMaterial({ map: checkerTex, roughness: 0.85 }));
    finishChecker.rotation.x = -Math.PI / 2;
    finishChecker.position.set(0, 0.048, TRACK.R);
    finishChecker.receiveShadow = true;
    scene.add(finishChecker);

    /* 결승 판정 라인 (리플레이 전용 — 붉은/금색 얇은 레이저) */
    var finishLineGroup = new THREE.Group();
    var flPulse = [];
    (function () {
      var core = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 19), new THREE.MeshBasicMaterial({ color: 0xFF3B30, transparent: true, opacity: 0.95, fog: false }));
      core.rotation.x = -Math.PI / 2; core.position.set(0, 0.085, TRACK.R);
      finishLineGroup.add(core); flPulse.push(core.material);
      [-0.25, 0.25].forEach(function (dx) {
        var g = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 19), new THREE.MeshBasicMaterial({ color: 0xFFD166, transparent: true, opacity: 0.95, fog: false }));
        g.rotation.x = -Math.PI / 2; g.position.set(dx, 0.086, TRACK.R);
        finishLineGroup.add(g); flPulse.push(g.material);
      });
      var wall = new THREE.Mesh(new THREE.PlaneGeometry(19, 1.15), new THREE.MeshBasicMaterial({ color: 0xFF5A3C, transparent: true, opacity: 0.26, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      wall.rotation.y = Math.PI / 2; wall.position.set(0, 0.6, TRACK.R);
      finishLineGroup.add(wall); flPulse.push(wall.material);
    })();
    finishLineGroup.visible = false;
    scene.add(finishLineGroup);

    /* ---------- 입체 흰 펜스 (안쪽 · 바깥쪽) ---------- */
    var railMat = new THREE.MeshStandardMaterial({ color: 0xF5F2EA, roughness: 0.5, metalness: 0.05 });
    (function () {
      function railTube(off, y, r) {
        var pts = [], i;
        for (i = 0; i < 110; i++) { var p = pathPoint(i / 110, off); pts.push(new THREE.Vector3(p.x, y, p.z)); }
        var curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.5);
        var m = new THREE.Mesh(new THREE.TubeGeometry(curve, 220, r, 5, true), railMat);
        m.castShadow = false;
        scene.add(m);
      }
      [-1, 1].forEach(function (sgn) {
        var off = sgn * (TRACK.HW + 0.55);
        railTube(off, 1.12, 0.065);
        railTube(off, 0.62, 0.05);
      });
      /* 펜스 기둥 (InstancedMesh) */
      var count = 240, posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.06, 1.26, 6), railMat, count);
      var d = new THREE.Object3D(), idx = 0;
      [-1, 1].forEach(function (sgn) {
        var off = sgn * (TRACK.HW + 0.55);
        for (var i = 0; i < 120; i++) {
          var p = pathPoint(i / 120, off);
          d.position.set(p.x, 0.63, p.z); d.updateMatrix();
          posts.setMatrixAt(idx++, d.matrix);
        }
      });
      posts.instanceMatrix.needsUpdate = true;
      scene.add(posts);
    })();

    /* ---------- 관중석 (계단식 좌석 + 지붕 + 움직이는 관중 + 카메라 플래시) ---------- */
    var gz0 = -53, gx = 78;
    var crowdMesh = null, crowdCount = 0, crowdX, crowdY, crowdZ, crowdPh, crowdSp, crowdSc;
    var flashMat = null;
    /* 테마별로 색이 바뀌는 관중석 재질 (applyTrackTheme 에서 색 교체) */
    var standMat = stdMat('#D9CEBB', 0.85, 0.0);
    var standMatDark = stdMat('#B9AC95', 0.85, 0.0);
    var roofMat = stdMat('#8A3B22', 0.7, 0.05);
    var colMat = stdMat('#ECE6D8', 0.7, 0.02);
    (function () {
      for (var i = 0; i < 10; i++) {
        var step = new THREE.Mesh(boxGeo(gx * 2, 1.15, 4.0), i % 2 === 0 ? standMat : standMatDark);
        step.position.set(0, 0.75 + i * 1.12, gz0 - 2.2 - i * 3.9);
        scene.add(step);
      }
      /* 관중 — 10열 × 150명 = 1,500명, 경주 중 들썩임(InstancedMesh) */
      var perRow = 150, rowsN = 10;
      crowdCount = perRow * rowsN;
      crowdMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.62, 0.9, 0.5), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), crowdCount);
      crowdMesh.frustumCulled = false;
      crowdX = new Float32Array(crowdCount); crowdY = new Float32Array(crowdCount); crowdZ = new Float32Array(crowdCount);
      crowdPh = new Float32Array(crowdCount); crowdSp = new Float32Array(crowdCount); crowdSc = new Float32Array(crowdCount);
      var d = new THREE.Object3D(), col = new THREE.Color();
      var palette = ['#C8102E', '#1D4ED8', '#F3C677', '#FFFFFF', '#0F766E', '#374151', '#EA580C', '#7C3AED', '#F1C9A5', '#CA8A04', '#BE185D', '#0E7490'];
      for (var row = 0; row < rowsN; row++) {
        for (var cc = 0; cc < perRow; cc++) {
          var c = row * perRow + cc;
          var bx = -((gx - 2) * 2) * ((cc + 0.5 + (Math.random() - 0.5) * 0.7) / perRow) + (gx - 2) - (gx - 2);
          bx = (Math.random() * 2 - 1) * (gx - 2);
          var by = 0.75 + row * 1.12 + 0.45;
          var bz = gz0 - 2.2 - row * 3.9 - 0.5 + Math.random() * 1.2;
          crowdX[c] = bx; crowdY[c] = by; crowdZ[c] = bz;
          crowdPh[c] = Math.random() * 6.283; crowdSp[c] = 0.75 + Math.random() * 0.85; crowdSc[c] = 0.85 + Math.random() * 0.35;
          d.position.set(bx, by, bz); d.scale.set(crowdSc[c], crowdSc[c], crowdSc[c]); d.updateMatrix();
          crowdMesh.setMatrixAt(c, d.matrix);
          col.set(palette[Math.floor(Math.random() * palette.length)]);
          crowdMesh.setColorAt(c, col);
        }
      }
      crowdMesh.instanceMatrix.needsUpdate = true;
      if (crowdMesh.instanceColor) crowdMesh.instanceColor.needsUpdate = true;
      scene.add(crowdMesh);

      /* 카메라 플래시 — 관중석 점멸(쉐이더) · 막판 직선~결승에서 폭발 */
      var FN = 460;
      var fp = new Float32Array(FN * 3), fph = new Float32Array(FN), fsd = new Float32Array(FN);
      for (var f = 0; f < FN; f++) {
        var frow = Math.floor(Math.random() * rowsN);
        fp[f * 3] = (Math.random() * 2 - 1) * (gx - 4);
        fp[f * 3 + 1] = 0.75 + frow * 1.12 + 0.85 + Math.random() * 0.5;
        fp[f * 3 + 2] = gz0 - 2.2 - frow * 3.9 - 0.2 + Math.random() * 1.4;
        fph[f] = Math.random() * 100; fsd[f] = Math.random();
      }
      var fgeo = new THREE.BufferGeometry();
      fgeo.setAttribute('position', new THREE.BufferAttribute(fp, 3));
      fgeo.setAttribute('aPhase', new THREE.BufferAttribute(fph, 1));
      fgeo.setAttribute('aSeed', new THREE.BufferAttribute(fsd, 1));
      flashMat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
        uniforms: { uTime: { value: 0 }, uLevel: { value: 0 }, uScale: { value: 500 } },
        vertexShader: [
          'attribute float aPhase; attribute float aSeed; varying float vA; uniform float uTime; uniform float uLevel; uniform float uScale;',
          'float hash(float n){ return fract(sin(n * 127.1) * 43758.5453123); }',
          'void main(){',
          '  float tick = floor(uTime * (7.0 + aSeed * 9.0) + aPhase * 13.0);',
          '  float on = step(1.0 - clamp(uLevel, 0.0, 1.0), hash(tick + aPhase));',
          '  vA = on;',
          '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
          '  gl_PointSize = (0.9 + aSeed * 2.4) * (uScale / max(1.0, -mv.z)) * (0.5 + 0.5 * on);',
          '  gl_Position = projectionMatrix * mv;',
          '}'
        ].join('\n'),
        fragmentShader: [
          'varying float vA;',
          'void main(){ if (vA < 0.5) discard;',
          '  vec2 d = gl_PointCoord - vec2(0.5); float r = length(d); if (r > 0.5) discard;',
          '  float a = smoothstep(0.5, 0.0, r);',
          '  gl_FragColor = vec4(1.0, 0.97, 0.86, a); }'
        ].join('\n')
      });
      var flashes = new THREE.Points(fgeo, flashMat);
      flashes.frustumCulled = false;
      scene.add(flashes);

      /* 지붕 (경사 슬랩) */
      var roof = new THREE.Mesh(boxGeo(gx * 2 + 10, 0.7, 30), roofMat);
      roof.position.set(0, 20.5, gz0 - 20);
      roof.rotation.x = 0.10;
      roof.castShadow = true;
      scene.add(roof);
      var fascia = new THREE.Mesh(boxGeo(gx * 2 + 10, 1.5, 0.8), stdMat('#F3EFE4', 0.6, 0.0));
      fascia.position.set(0, 19.3, gz0 - 4.8);
      scene.add(fascia);      /* 기둥 */
      for (var cx = -gx; cx <= gx; cx += 26) {
        var colm = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 19, 8), colMat);
        colm.position.set(cx, 9.5, gz0 - 3);
        scene.add(colm);
      }
      /* 뒤쪽 벽 */
      var wallM = new THREE.Mesh(boxGeo(gx * 2, 14, 1.2), standMatDark);
      wallM.position.set(0, 7, gz0 - 42.5);
      scene.add(wallM);
    })();

    /* ---------- 조명탑 4기 ---------- */
    var lampMat = new THREE.MeshStandardMaterial({ color: 0xfff3cf, emissive: 0xffe2a0, emissiveIntensity: 0, roughness: 0.4 });
    var poleMat = stdMat('#8E8A80', 0.55, 0.35);
    [[-90, -46], [90, -46], [-90, 52], [90, 52]].forEach(function (p) {
      var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 34, 8), poleMat);
      pole.position.set(p[0], 17, p[1]);
      pole.castShadow = true;
      scene.add(pole);
      var head = new THREE.Mesh(boxGeo(7.5, 1.7, 2.2), stdMat('#39424F', 0.6, 0.3));
      head.position.set(p[0], 34.6, p[1]);
      scene.add(head);
      for (var k = 0; k < 5; k++) {
        var lamp = new THREE.Mesh(boxGeo(1.15, 1.0, 0.35), lampMat);
        lamp.position.set(p[0] - 2.8 + k * 1.4, 34.4, p[1] + (p[1] < 0 ? 1.2 : -1.2));
        scene.add(lamp);
      }
    });

    /* ---------- 야간 조명 빔(4기 → 트랙) + 스탠드 조명 ---------- */
    var beamGroup = new THREE.Group();
    var beamMat = new THREE.MeshBasicMaterial({ color: 0xfff0c8, transparent: true, opacity: 0.085, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    [[-90, -46], [90, -46], [-90, 52], [90, 52]].forEach(function (p) {
      var from = new THREE.Vector3(p[0], 34.1, p[1]);
      var to = new THREE.Vector3(p[0] * 0.30, 0, p[1] < 0 ? -8 : 32);
      var len = from.distanceTo(to);
      var coneGeo = new THREE.ConeGeometry(12, len, 22, 1, true);
      coneGeo.translate(0, -len / 2, 0);
      var cone = new THREE.Mesh(coneGeo, beamMat);
      cone.position.copy(from);
      cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), to.clone().sub(from).normalize());
      beamGroup.add(cone);
    });
    beamGroup.visible = false;
    scene.add(beamGroup);

    var standLightMat = new THREE.MeshBasicMaterial({ color: 0xffe8b0, fog: false, transparent: true, opacity: 0.92 });
    var standLights = new THREE.Group();
    for (var slx = -72; slx <= 72; slx += 12) {
      var sl = new THREE.Mesh(boxGeo(6.4, 0.34, 0.34), standLightMat);
      sl.position.set(slx, 18.9, gz0 - 4.5);
      standLights.add(sl);
    }
    for (var srow = 0; srow < 10; srow += 3) {
      var sband = new THREE.Mesh(boxGeo(gx * 2 - 6, 0.16, 0.16), standLightMat);
      sband.position.set(0, 0.75 + srow * 1.12 + 0.12, gz0 - 2.2 - srow * 3.9 + 2.05);
      standLights.add(sband);
    }
    standLights.visible = false;
    scene.add(standLights);

    /* ============================================================
       경주장 비주얼 포인트 5벌 (디렉터 바 테마 배지로 전환 · 기본 ④ ⚡ 사이버 스타디움)
       0 서울 클래식 · 1 부경 오션 브리즈 · 2 제주 에메랄드 · 3 그랑프리 골드 · 4 ⚡ 사이버 스타디움
    ============================================================ */
    var THEMES = [
      {
        name: '서울 클래식', short: '서울', ico: '🏟', classic: true,
        banner: 'SEOUL CLASSIC · 서울 클래식', bannerBg: '#141C2B', bannerFg: '#F6F1E4', bannerTrim: '#D9A441',
        rail: '#F5F2EA', arch: '#F7F3EA', archGold: '#D9A441',
        standA: '#D9CEBB', standB: '#B9AC95', roof: '#8A3B22', col: '#ECE6D8', fascia: '#F3EFE4',
        dirtDay: 0xffffff, dirtNight: 0x9c8c7c,
        groundDay: 0xffffff, groundNight: 0x77806f,
        infieldDay: 0xc9ead9, infieldNight: 0x86907f,
        hemiDay: 0xcfe4ff, hemiGroundDay: 0x7a9a66, hemiNight: 0x4a5a92, hemiGroundNight: 0x1b2334,
        sunDay: 0xfff1d6, sunDisc: 0xfff3cf,
        fogDay: 0xdde8ee, fogNight: 0x0d1728,
        skyDay: 0xffffff, skyNight: 0xffffff,
        scoreLine: 'SEOUL CLASSIC · REDMA CUP'
      },
      {
        name: '부경 오션 브리즈', short: '부경', ico: '🌊',
        banner: 'OCEAN BREEZE · 부경 오션 브리즈', bannerBg: '#0B3A50', bannerFg: '#EAF8FF', bannerTrim: '#4FC3E8',
        rail: '#63C7E3', arch: '#EAF7FB', archGold: '#2BA3C4',
        standA: '#CFE0E8', standB: '#A9C4D2', roof: '#1F6C8E', col: '#E8F4F8', fascia: '#DDF2FA',
        dirtDay: 0xffd7c4, dirtNight: 0x9c8474,
        groundDay: 0xd9f2ee, groundNight: 0x5f7d79,
        infieldDay: 0x9be0e6, infieldNight: 0x6f9488,
        hemiDay: 0xcdeeff, hemiGroundDay: 0x6fa8a0, hemiNight: 0x46598f, hemiGroundNight: 0x1a2a3a,
        sunDay: 0xffffff, sunDisc: 0xfff8e0,
        fogDay: 0xcfe9f3, fogNight: 0x0b1a2c,
        skyDay: 0xffffff, skyNight: 0xe6f2ff,
        scoreLine: 'OCEAN BREEZE · REDMA CUP'
      },
      {
        name: '제주 에메랄드', short: '제주', ico: '🌿',
        banner: 'JEJU EMERALD · 제주 에메랄드', bannerBg: '#123B24', bannerFg: '#F6FFE9', bannerTrim: '#F59E0B',
        rail: '#F6E8B8', arch: '#FFF7E2', archGold: '#F97316',
        standA: '#E2E6CF', standB: '#C2CBA8', roof: '#2E7D4F', col: '#F4F6E4', fascia: '#FFF7E0',
        dirtDay: 0xf5e8cf, dirtNight: 0x928a72,
        groundDay: 0xd8f0c2, groundNight: 0x62805a,
        infieldDay: 0x8fdd82, infieldNight: 0x55805c,
        hemiDay: 0xd8f5e0, hemiGroundDay: 0x6aa05c, hemiNight: 0x3f5a52, hemiGroundNight: 0x15261c,
        sunDay: 0xfff7dc, sunDisc: 0xfff0b8,
        fogDay: 0xdff0dc, fogNight: 0x0c1a14,
        skyDay: 0xffffff, skyNight: 0xffffff,
        scoreLine: 'JEJU EMERALD · REDMA CUP'
      },
      {
        name: '그랑프리 골드', short: '골드', ico: '🏆',
        banner: 'GRAND PRIX GOLD · 그랑프리 골드', bannerBg: '#3A0B12', bannerFg: '#FFE7A3', bannerTrim: '#F5B700',
        rail: '#F1D48A', arch: '#1B1408', archGold: '#F5B700',
        standA: '#D9C9A8', standB: '#B8A47E', roof: '#6B1420', col: '#F3E3BC', fascia: '#F7DFA0',
        dirtDay: 0xffe7c2, dirtNight: 0xa48e6a,
        groundDay: 0xf0e2c4, groundNight: 0x7a6a52,
        infieldDay: 0xcfe6a8, infieldNight: 0x7d8a64,
        hemiDay: 0xffe9c4, hemiGroundDay: 0x8a8a5c, hemiNight: 0x5a4a6e, hemiGroundNight: 0x241a2a,
        sunDay: 0xffd9a0, sunDisc: 0xffd27a,
        fogDay: 0xf3e2c2, fogNight: 0x1a0f1e,
        skyDay: 0xffe3bd, skyNight: 0xd9c8ff,
        scoreLine: 'GRAND PRIX GOLD · REDMA CUP'
      },
      {
        /* ⑤ ⚡ 사이버 스타디움 — 젖은 다크 슬레이트/네이비 트랙 · 네온 시안/크림슨 레일 · 밤하늘 스타디움 조명 */
        name: '사이버 스타디움', short: '사이버', ico: '⚡', cyber: true,
        banner: 'CYBER STADIUM · 사이버 스타디움', bannerBg: '#050A18', bannerFg: '#E6FBFF', bannerTrim: '#22D3EE',
        rail: '#22D3EE', arch: '#16213E', archGold: '#F43F5E',
        standA: '#1A2238', standB: '#101728', roof: '#070B16', col: '#243352', fascia: '#0B1224',
        dirtDay: 0x3D5FE0, dirtNight: 0x243FAE,
        groundDay: 0x060D1E, groundNight: 0x04091A,
        infieldDay: 0x06202E, infieldNight: 0x05192A,
        hemiDay: 0x9CC8FF, hemiGroundDay: 0x12203C, hemiNight: 0x86B4FF, hemiGroundNight: 0x0B1428,
        sunDay: 0xE9F7FF, sunDisc: 0xA5F3FC,
        fogDay: 0x0B1226, fogNight: 0x050912,
        skyDay: 0x8EA4E0, skyNight: 0x4F63A8,
        scoreLine: 'CYBER STADIUM · REDMA CUP'
      }
    ];
    var themeIdx = 0, themeApplied = false, themeDirty = true, decoGroups = [];

    /* ---------- 결승선 아치 + 배너 ---------- */
    var archMat = stdMat('#F7F3EA', 0.45, 0.08);
    var archGoldMat = stdMat('#D9A441', 0.55, 0.55);
    var bannerCanvas = makeCanvas(1024, 128), bannerTex = null, bannerTheme = 0;
    function drawBannerTheme(ti) {
      var T = THEMES[ti] || THEMES[0];
      var g = bannerCanvas.getContext('2d');
      g.fillStyle = T.bannerBg; g.fillRect(0, 0, 1024, 128);
      g.strokeStyle = T.bannerTrim; g.lineWidth = 8; g.strokeRect(8, 8, 1008, 112);
      g.fillStyle = T.bannerFg; g.font = '900 54px "Pretendard Variable", Pretendard, sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(T.banner, 512, 68);
      if (bannerTex) bannerTex.needsUpdate = true;
    }
    (function () {
      var zA = TRACK.R - 11.4, zB = TRACK.R + 11.4, h = 7.8;
      [zA, zB].forEach(function (zz) {
        var pil = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.46, h, 10), archMat);
        pil.position.set(0, h / 2, zz);
        pil.castShadow = true;
        scene.add(pil);
        var base = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.76, 1.25, 10), archGoldMat);
        base.position.set(0, 0.62, zz);
        scene.add(base);
        var cap = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.40, 0.5, 10), archGoldMat);
        cap.position.set(0, h + 0.25, zz);
        scene.add(cap);
      });
      var beam = new THREE.Mesh(boxGeo(0.7, 1.6, zB - zA + 1.2), archMat);
      beam.position.set(0, h + 0.8, (zA + zB) / 2);
      beam.castShadow = true;
      scene.add(beam);
      /* 금색 트림띠 (아치 상·하단) */
      [h + 0.08, h + 1.56].forEach(function (yy) {
        var trim = new THREE.Mesh(boxGeo(0.80, 0.16, zB - zA + 1.5), archGoldMat);
        trim.position.set(0, yy, (zA + zB) / 2);
        scene.add(trim);
      });

      drawBannerTheme(0);
      redrawList.push(function () { drawBannerTheme(bannerTheme); });
      bannerTex = new THREE.CanvasTexture(bannerCanvas); bannerTex.encoding = THREE.sRGBEncoding; bannerTex.anisotropy = 8;
      var bMat = new THREE.MeshBasicMaterial({ map: bannerTex });
      [-0.40, 0.40].forEach(function (dx) {
        var pl = new THREE.Mesh(new THREE.PlaneGeometry(zB - zA - 1, 1.35), bMat);
        pl.position.set(dx, h + 0.8, (zA + zB) / 2);
        pl.rotation.y = dx > 0 ? Math.PI / 2 : -Math.PI / 2;
        scene.add(pl);
      });
    })();

    /* ---------- 전광판 ---------- */
    var scoreCanvas = makeCanvas(1024, 464), scoreTex = null, scoreRaceNo = 0;
    var scoreThemeLine = 'SEOUL CLASSIC · REDMA CUP';
    var scoreboard = new THREE.Group();
    (function () {
      function drawScore(raceNo) {
        var g = scoreCanvas.getContext('2d');
        g.fillStyle = '#0B1322'; g.fillRect(0, 0, 1024, 464);
        g.strokeStyle = '#D9A441'; g.lineWidth = 10; g.strokeRect(10, 10, 1004, 444);
        g.fillStyle = '#F3C677'; g.font = '900 54px "Pretendard Variable", Pretendard, sans-serif';
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText('🏆 레드마컵 경마', 512, 78);
        g.fillStyle = '#FFFFFF'; g.font = '900 150px "Pretendard Variable", Pretendard, sans-serif';
        g.fillText('제 ' + raceNo + ' 경주', 512, 218);
        g.fillStyle = '#F3C677'; g.font = '800 56px "Pretendard Variable", Pretendard, sans-serif';
        g.fillText('10두 · 5분 × 10경주 · 1,000,000 레드', 512, 352);
        g.fillStyle = '#9FB0C8'; g.font = '800 38px "Pretendard Variable", Pretendard, sans-serif';
        g.fillText(scoreThemeLine + ' · R' + raceNo + '/10', 512, 416);
        if (scoreTex) scoreTex.needsUpdate = true;
      }
      drawScore(1);
      scoreTex = new THREE.CanvasTexture(scoreCanvas); scoreTex.encoding = THREE.sRGBEncoding; scoreTex.anisotropy = 8;
      var board = new THREE.Mesh(new THREE.PlaneGeometry(24, 10.9), new THREE.MeshBasicMaterial({ map: scoreTex }));
      board.position.set(0, 15.2, -50.5);
      scoreboard.add(board);
      var frame = new THREE.Mesh(boxGeo(25.4, 12.2, 0.8), stdMat('#202836', 0.6, 0.25));
      frame.position.set(0, 15.2, -51.0);
      scoreboard.add(frame);
      [-8.5, 8.5].forEach(function (dx) {
        var leg = new THREE.Mesh(boxGeo(0.9, 9.6, 0.9), stdMat('#39424F', 0.6, 0.3));
        leg.position.set(dx, 4.8, -51);
        scoreboard.add(leg);
      });
      scene.add(scoreboard);
      scoreboard.userData.drawScore = drawScore;
      redrawList.push(function () { drawScore(scoreRaceNo || 1); });
    })();

    /* ============================================================
       🚪 출발 게이트 v53 — 실제 한국마사회(KRA) 스타트 게이트 구조
       - 1마리씩 개별 스톨: 스틸 포스트 + 3단 패딩 칸막이 + 뒷문 패널
       - 스톨 위 마번 번호판(KRA 번호 색) · 상단 중앙 간판 · 경광등(적→녹)
       - 앞문 = 좌·우 힌지 양개형 2짝 철문(문틀 + 철제 격자 + 하단 패널 + 걸쇠·힌지 배럴)
         → 탕! 순간 모든 스톨의 좌·우 문이 바깥(+x)으로 동시에 활짝 열린다
       - 테마별 외형(구조·개방 애니메이션은 동일):
           🏟 서울 클래식   = 스틸/화이트 철제 격자 + 흰 바탕 KRA 번호판
           ⚡ 사이버 스타디움 = 다크 카본/티타늄 + 시안·레드 네온 라인
       ============================================================ */
    var gates = new THREE.Group();
    var gateDoors = [], gateLampMat = null, gateAnimT = 0, gateArmed = false, gateBuiltN = 0, gateBuiltCyber = null;
    var GATE_DOOR_OPEN_SEC = 0.42;      /* 탕! → 문이 활짝 열릴 때까지 */
    var GATE_DOOR_ANGLE = 1.92;         /* 열림 각도 ≈ 110° (활짝) */
    var gateFirstOpenPerf = 0;          /* 문이 처음 움직인 프레임의 performance.now() (ms) */
    /* 출전 두수(7~12)에 맞춰 칸 수가 바뀐다 — 게이트가 레일 밖으로 나가지 않게 12레인 폭(±8.3) 안에 맞춤 */
    function buildGates(NST, force) {
      NST = Math.max(2, NST || fieldN);
      var isCyberG = !!(THEMES[themeIdx] && THEMES[themeIdx].cyber);
      if (!force && gateBuiltN === NST && gateBuiltCyber === isCyberG) return;
      gateBuiltN = NST; gateBuiltCyber = isCyberG;
      gateDoors.length = 0;
      while (gates.children.length) gates.remove(gates.children[0]);
      var STALL = laneStep(NST);                     /* 12두 1.509 · 10두 1.844 · 7두 2.767 */
      var HS = STALL / 2;
      var Z0 = TRACK.R - 8.3 - HS;                   /* 첫 칸 중심 = laneOff(1) */
      var Z1 = Z0 + STALL * NST;
      var ZC = (Z0 + Z1) / 2;
      var XF = 1.50, XR = -1.56;                     /* 앞문 · 뒷문 평면 (말이 게이트 안에 완전히 들어감) */
      var H = 3.02;

      /* ---------- 테마별 재질 ---------- */
      var steel, steelMid, steelDark, doorFrameMat, doorBarMat, doorPanelMat, latchMat;
      var padDeep, padBlue, padGrey;
      var neonCyan = null, neonRed = null;
      if (isCyberG) {
        /* ⚡ 사이버 스타디움 — 다크 카본/티타늄 + 시안·레드 네온 */
        steel = stdMat('#4B5D80', 0.34, 0.72);
        steelMid = stdMat('#354764', 0.40, 0.66);
        steelDark = stdMat('#18233A', 0.46, 0.55);
        doorFrameMat = stdMat('#2D3F60', 0.32, 0.72);
        doorBarMat = stdMat('#7189B4', 0.28, 0.78);
        doorPanelMat = stdMat('#0C1424', 0.50, 0.42);
        latchMat = stdMat('#93A5C4', 0.28, 0.82);
        padDeep = stdMat('#0B1528', 0.86, 0.15);
        padBlue = stdMat('#12293F', 0.80, 0.25);
        padGrey = stdMat('#1D2D47', 0.84, 0.20);
        neonCyan = new THREE.MeshBasicMaterial({ color: 0x7FF3FF });
        neonRed = new THREE.MeshBasicMaterial({ color: 0xFF5C7A });
      } else {
        /* 🏟 서울 클래식 — 스틸/화이트 철제 격자 */
        steel = stdMat('#D9E0E9', 0.34, 0.60);
        steelMid = stdMat('#AEB8C6', 0.42, 0.50);
        steelDark = stdMat('#6C7686', 0.50, 0.42);
        doorFrameMat = stdMat('#F5F7FA', 0.36, 0.32);
        doorBarMat = stdMat('#BCC5D3', 0.30, 0.72);
        doorPanelMat = stdMat('#E6EBF2', 0.42, 0.24);
        latchMat = stdMat('#525E70', 0.36, 0.76);
        padDeep = stdMat('#14213D', 0.94, 0.0);
        padBlue = stdMat('#1D4ED8', 0.90, 0.0);
        padGrey = stdMat('#5B6675', 0.94, 0.0);
      }
      var rubber = stdMat('#1A1E25', 0.92, 0.03);
      var KRA_NO_COL = ['#FFFFFF', '#FACC15', '#DC2626', '#111827', '#2563EB', '#16A34A', '#92400E', '#F472B6', '#7C3AED', '#38BDF8', '#F97316', '#14B8A6'];

      /* 1) 스틸 트러스 프레임 — 스톨 경계마다 앞·뒤 기둥 + 상단 크로스 빔 + 대각 보강재(X) */
      var frame = [], k, z;
      for (k = 0; k <= NST; k++) {
        z = Z0 + k * STALL;
        frame.push(P(boxGeo(0.15, H, 0.15), XF + 0.05, H / 2, z));
        frame.push(P(boxGeo(0.13, H, 0.13), XR - 0.04, H / 2, z));
        frame.push(P(boxGeo(XF - XR + 0.2, 0.12, 0.11), (XF + XR) / 2, H - 0.04, z));
        if (k < NST) {
          frame.push(rodP([XF + 0.05, H - 0.14, z], [XF + 0.05, 2.24, z + STALL], 0.030, 0.030, 6));
          frame.push(rodP([XF + 0.05, 2.24, z], [XF + 0.05, H - 0.14, z + STALL], 0.030, 0.030, 6));
          frame.push(rodP([XR - 0.04, H - 0.14, z], [XR - 0.04, 0.42, z + STALL], 0.026, 0.026, 6));
        }
      }
      [XF + 0.05, XR - 0.04].forEach(function (xx) {
        frame.push(P(boxGeo(0.15, 0.16, Z1 - Z0 + 0.18), xx, 2.24, ZC));   /* 문 위 가로 레일 */
        frame.push(P(boxGeo(0.16, 0.18, Z1 - Z0 + 0.18), xx, 0.30, ZC));   /* 하단 레일 */
        frame.push(P(boxGeo(0.14, 0.15, Z1 - Z0 + 0.18), xx, H - 0.04, ZC));
      });
      mesh(gates, steel, frame, true, false);

      /* 2) 스톨 칸막이 패딩 (아래 그레이 → 가운데 블루 → 위 네이비 3단) — 스톨 경계마다 1마리씩 분리 */
      var wGrey = [], wBlue = [], wDeep = [];
      var WX = (XF + XR) / 2, WL = (XF - XR) - 0.20;
      for (k = 0; k <= NST; k++) {
        z = Z0 + k * STALL;
        wGrey.push(P(boxGeo(WL, 0.62, 0.10), WX, 0.62, z));
        wBlue.push(P(boxGeo(WL, 0.60, 0.10), WX, 1.23, z));
        wDeep.push(P(boxGeo(WL, 0.64, 0.10), WX, 1.85, z));
      }
      mesh(gates, padGrey, wGrey, false, false);
      mesh(gates, padBlue, wBlue, false, false);
      mesh(gates, padDeep, wDeep, false, false);

      /* 3) 뒷문 (고정 패널 + 손잡이 바) */
      var rear = [], rearBars = [];
      for (k = 0; k < NST; k++) {
        var zc0 = Z0 + HS + k * STALL;
        rear.push(P(boxGeo(0.07, 1.80, STALL - 0.16), XR - 0.02, 1.22, zc0));
        rearBars.push(P(boxGeo(0.05, 0.08, Math.min(0.80, STALL - 0.5)), XR - 0.08, 1.22, zc0));
      }
      mesh(gates, steelMid, rear, true, false);
      mesh(gates, steelDark, rearBars, false, false);

      /* 4) 앞문 — 스톨마다 좌·우 힌지 양개형 2짝 철문 (문틀 + 하단 패널 + 철제 격자 + 걸쇠·힌지 배럴)
            + 스톨 위 마번 번호판 */
      var LW = HS - 0.05;                          /* 문짝 1개 폭 — 가운데 5cm 틈으로 좌·우 문이 갈라진다 */
      var DOOR_H = 1.94, DOOR_Y = 0.15;
      var PANEL_H = 0.74;
      for (k = 0; k < NST; k++) {
        var zc = Z0 + HS + k * STALL;
        var noCol = KRA_NO_COL[k] || '#FFFFFF';
        var stripeMat = stdMat(noCol, 0.5, 0.08);
        [-1, 1].forEach(function (sd) {
          var hz = zc + sd * HS;
          var grp = new THREE.Group();
          grp.position.set(XF, DOOR_Y, hz);
          var lz = -sd;                            /* 잎이 뻗는 방향(스톨 중앙 쪽) */
          var zcL = lz * LW / 2;
          /* 문틀: 힌지 쪽 세로대 · 걸쇠 쪽 세로대 · 상/중/하 가로대 */
          var fr = [];
          fr.push(P(boxGeo(0.065, DOOR_H, 0.07), 0, DOOR_H / 2, lz * 0.035));
          fr.push(P(boxGeo(0.065, DOOR_H, 0.07), 0, DOOR_H / 2, lz * (LW - 0.035)));
          fr.push(P(boxGeo(0.065, 0.08, LW), 0, DOOR_H - 0.04, zcL));
          fr.push(P(boxGeo(0.06, 0.06, LW), 0, PANEL_H + 0.06, zcL));
          fr.push(P(boxGeo(0.065, 0.08, LW), 0, 0.04, zcL));
          /* 철제 격자 — 세로살 4개 · 가로살 2개 (위쪽 절반) */
          var gi;
          for (gi = 1; gi <= 4; gi++) fr.push(P(boxGeo(0.036, DOOR_H - PANEL_H - 0.16, 0.036), 0, (DOOR_H + PANEL_H + 0.09) / 2, lz * LW * gi / 5));
          fr.push(P(boxGeo(0.04, 0.04, LW - 0.08), 0, PANEL_H + 0.44, zcL));
          fr.push(P(boxGeo(0.04, 0.04, LW - 0.08), 0, PANEL_H + 0.78, zcL));
          var frMesh = new THREE.Mesh(mergeParts(fr), doorFrameMat);
          frMesh.castShadow = true;
          grp.add(frMesh);
          /* 하단 철판 패널 */
          var pnMesh = new THREE.Mesh(mergeParts([P(boxGeo(0.036, PANEL_H, LW - 0.06), 0, 0.08 + PANEL_H / 2, zcL)]), doorPanelMat);
          pnMesh.castShadow = true;
          grp.add(pnMesh);
          /* 걸쇠(중앙) · 걸쇠 볼트 · 힌지 배럴(바깥 기둥 쪽) */
          var lh = [];
          lh.push(P(boxGeo(0.09, 0.24, 0.08), 0, 1.02, lz * (LW - 0.05)));
          lh.push(P(boxGeo(0.045, 0.05, 0.22), 0, 1.02, lz * (LW - 0.16)));
          lh.push(P(cylGeo(0.05, 0.05, 0.16, 8), 0, 0.30, -lz * 0.03));
          lh.push(P(cylGeo(0.05, 0.05, 0.16, 8), 0, 1.02, -lz * 0.03));
          lh.push(P(cylGeo(0.05, 0.05, 0.16, 8), 0, 1.74, -lz * 0.03));
          var lhMesh = new THREE.Mesh(mergeParts(lh), latchMat);
          lhMesh.castShadow = true;
          grp.add(lhMesh);
          if (isCyberG) {
            /* ⚡ 사이버 네온 라인 — 힌지 쪽 시안 · 걸쇠 쪽 레드 · 가로대 시안 */
            var nC = [];
            nC.push(P(boxGeo(0.08, DOOR_H - 0.16, 0.026), 0, DOOR_H / 2, lz * 0.035));
            nC.push(P(boxGeo(0.076, 0.03, LW - 0.10), 0, PANEL_H + 0.06, zcL));
            nC.push(P(boxGeo(0.074, 0.03, LW - 0.08), 0, DOOR_H - 0.04, zcL));
            nC.push(P(boxGeo(0.052, 0.032, LW - 0.16), 0, 0.66, zcL));
            var ncMesh = new THREE.Mesh(mergeParts(nC), neonCyan);
            grp.add(ncMesh);
            var nR = [];
            nR.push(P(boxGeo(0.08, DOOR_H - 0.16, 0.026), 0, DOOR_H / 2, lz * (LW - 0.035)));
            var nrMesh = new THREE.Mesh(mergeParts(nR), neonRed);
            grp.add(nrMesh);
          } else {
            /* 🏟 서울 클래식 — 번호별 KRA 색 스트라이프 (하단 패널 위) */
            var stMesh = new THREE.Mesh(mergeParts([P(boxGeo(0.05, 0.11, LW - 0.08), 0, 0.69, zcL)]), stripeMat);
            grp.add(stMesh);
          }
          gates.add(grp);
          gateDoors.push({ grp: grp, sd: sd, k: k });
        });

        /* 스톨 위 마번 번호판 — 클래식: 흰 바탕 + KRA 번호 색 테두리 / 사이버: 다크 + 시안 네온 */
        var pcv = makeCanvas(256, 180), pg = pcv.getContext('2d');
        if (isCyberG) {
          pg.fillStyle = '#050B18'; pg.fillRect(0, 0, 256, 180);
          pg.fillStyle = '#F43F5E'; pg.fillRect(0, 0, 256, 14); pg.fillRect(0, 166, 256, 14);
          pg.shadowColor = '#22D3EE'; pg.shadowBlur = 20;
          pg.strokeStyle = '#3BD9F2'; pg.lineWidth = 9; pg.strokeRect(6, 6, 244, 168);
          pg.fillStyle = '#E9FBFF'; pg.font = '900 108px "Pretendard Variable", Pretendard, sans-serif';
          pg.textAlign = 'center'; pg.textBaseline = 'middle';
          pg.shadowBlur = 22;
          pg.fillText(String(k + 1), 128, 96);
        } else {
          pg.fillStyle = '#FFFFFF'; pg.fillRect(0, 0, 256, 180);
          pg.fillStyle = noCol === '#FFFFFF' ? '#D1D5DB' : noCol;
          pg.fillRect(0, 0, 256, 46); pg.fillRect(0, 148, 256, 32); pg.fillRect(0, 0, 20, 180); pg.fillRect(236, 0, 20, 180);
          pg.strokeStyle = '#111827'; pg.lineWidth = 6; pg.strokeRect(3, 3, 250, 174);
          pg.fillStyle = '#111827'; pg.font = '900 108px "Pretendard Variable", Pretendard, sans-serif';
          pg.textAlign = 'center'; pg.textBaseline = 'middle';
          pg.fillText(String(k + 1), 128, 98);
        }
        var ptex = new THREE.CanvasTexture(pcv); ptex.encoding = THREE.sRGBEncoding; ptex.anisotropy = 4;
        var plate = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.60), new THREE.MeshBasicMaterial({ map: ptex }));
        plate.position.set(XF + 0.16, 2.62, zc);
        plate.rotation.y = Math.PI / 2;
        gates.add(plate);
        var plateBack = new THREE.Mesh(boxGeo(0.06, 0.66, 0.92), steelDark);
        plateBack.position.set(XF + 0.10, 2.62, zc);
        gates.add(plateBack);
      }

      /* 5) 상단 중앙 간판 `레드마컵 경주 · REDMA CUP START` + 경광등 (v53: LET'S RUN → 레드마컵 경주) */
      var sc = makeCanvas(1024, 160), sg = sc.getContext('2d');
      if (isCyberG) {
        sg.fillStyle = '#04070F'; sg.fillRect(0, 0, 1024, 160);
        sg.shadowColor = '#22D3EE'; sg.shadowBlur = 22;
        sg.strokeStyle = '#36D7F0'; sg.lineWidth = 10; sg.strokeRect(6, 6, 1012, 148);
        sg.fillStyle = '#E9FBFF'; sg.font = '900 86px "Pretendard Variable", Pretendard, "Malgun Gothic", sans-serif';
        sg.textAlign = 'center'; sg.textBaseline = 'middle';
        sg.fillText('레드마컵 경주', 512, 62);
        sg.shadowBlur = 0;
        sg.fillStyle = '#FF5C7A'; sg.font = '800 30px "Pretendard Variable", Pretendard, "Malgun Gothic", sans-serif';
        sg.fillText('REDMA CUP · START', 512, 126);
      } else {
        sg.fillStyle = '#0B1B3A'; sg.fillRect(0, 0, 1024, 160);
        sg.strokeStyle = '#F3C677'; sg.lineWidth = 10; sg.strokeRect(6, 6, 1012, 148);
        sg.fillStyle = '#FFE7A3'; sg.font = '900 86px "Pretendard Variable", Pretendard, "Malgun Gothic", sans-serif';
        sg.textAlign = 'center'; sg.textBaseline = 'middle';
        sg.fillText('레드마컵 경주', 512, 62);
        sg.fillStyle = '#FFFFFF'; sg.font = '800 30px "Pretendard Variable", Pretendard, "Malgun Gothic", sans-serif';
        sg.fillText('REDMA CUP · START', 512, 126);
      }
      var gateSignTex = new THREE.CanvasTexture(sc); gateSignTex.encoding = THREE.sRGBEncoding; gateSignTex.anisotropy = 8;
      var signMat = new THREE.MeshBasicMaterial({ map: gateSignTex });
      var signW = 8.6, signH = 1.34;
      var signBoard = new THREE.Mesh(boxGeo(0.14, signH, signW), stdMat(isCyberG ? '#050A16' : '#101A33', 0.6, 0.2));
      signBoard.position.set(XF + 0.02, H + 0.86, ZC);
      gates.add(signBoard);
      [-1, 1].forEach(function (sd) {
        var face = new THREE.Mesh(new THREE.PlaneGeometry(signW - 0.08, signH - 0.10), signMat);
        face.position.set(XF + 0.095, H + 0.86, ZC);
        face.rotation.y = Math.PI / 2 * sd;
        gates.add(face);
      });
      [-3.2, 3.2].forEach(function (dz) {
        var leg = new THREE.Mesh(boxGeo(0.10, 0.34, 0.10), steelDark);
        leg.position.set(XF + 0.02, H + 0.15, ZC + dz);
        gates.add(leg);
      });
      gateLampMat = new THREE.MeshBasicMaterial({ color: 0xE11D48 });
      var lampHouse = new THREE.Mesh(boxGeo(0.16, 0.30, 1.5), stdMat('#111827', 0.6, 0.2));
      lampHouse.position.set(XF + 0.12, H + 0.06, ZC);
      gates.add(lampHouse);
      [-0.5, 0, 0.5].forEach(function (dz) {
        var lamp = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 8), gateLampMat);
        lamp.position.set(XF + 0.20, H + 0.06, ZC + dz);
        gates.add(lamp);
      });

      /* 6) 하부 바퀴 12개 · 견인 프레임 */
      var wheels = [], hubs = [];
      for (k = 0; k < 6; k++) {
        var wz = Z0 + 0.7 + k * ((Z1 - Z0 - 1.4) / 5);
        [-1, 1].forEach(function (sd) {
          wheels.push(P(new THREE.CylinderGeometry(0.245, 0.245, 0.16, 16), sd * 0.98, 0.245, wz, Math.PI / 2, 0, 0));
          hubs.push(P(new THREE.CylinderGeometry(0.10, 0.10, 0.18, 10), sd * 0.98, 0.245, wz, Math.PI / 2, 0, 0));
        });
      }
      mesh(gates, rubber, wheels, true, false);
      mesh(gates, steelMid, hubs, false, false);
      var tow = [];
      tow.push(rodP([-0.9, 0.34, Z0], [0, 0.30, Z0 - 2.1], 0.05, 0.045, 6));
      tow.push(rodP([0.9, 0.34, Z0], [0, 0.30, Z0 - 2.1], 0.05, 0.045, 6));
      tow.push(P(cylGeo(0.09, 0.09, 0.3, 8), 0, 0.30, Z0 - 2.1));
      mesh(gates, steelDark, tow, true, false);

      scene.add(gates);
    }
    buildGates(10);

    /* ---------- 나무 ---------- */
    var treeTrunkMat = stdMat('#6B4E35', 0.9, 0.0);
    var treeLeafMat = stdMat('#4E8250', 0.9, 0.0);
    var treeLeafMat2 = stdMat('#3E6E43', 0.9, 0.0);
    (function () {
      var trunkMat = treeTrunkMat;
      var leafMat = treeLeafMat;
      var leafMat2 = treeLeafMat2;
      var spots = [
        [-128, 26, 1.2], [-140, -6, 1.05], [-130, -38, 1.25], [-118, -66, 1.0],
        [128, 28, 1.15], [142, -4, 1.05], [132, -40, 1.25], [118, -68, 1.0],
        [-74, -78, 1.1], [-30, -80, 0.95], [30, -80, 1.05], [74, -78, 1.0],
        [-112, 58, 1.1], [112, 60, 1.15], [-64, 66, 1.0], [66, 68, 0.95], [0, 70, 0.9]
      ];
      spots.forEach(function (t) {
        var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 4.6 * t[2], 7), trunkMat);
        trunk.position.set(t[0], 2.3 * t[2], t[1]);
        trunk.castShadow = true;
        scene.add(trunk);
        var f1 = new THREE.Mesh(new THREE.IcosahedronGeometry(2.9 * t[2], 1), leafMat);
        f1.position.set(t[0], 6.4 * t[2], t[1]); f1.scale.set(1, 0.86, 1); f1.castShadow = true;
        scene.add(f1);
        var f2 = new THREE.Mesh(new THREE.IcosahedronGeometry(2.3 * t[2], 1), leafMat2);
        f2.position.set(t[0] + 1.4 * t[2], 5.2 * t[2], t[1] + 0.8 * t[2]); f2.castShadow = true;
        scene.add(f2);
      });
    })();

    /* ============================================================
       경주장 테마 5벌 — 인필드 연출 · 깃발 · 레일 포인트 (테마별 그룹 하나씩 보임)
    ============================================================ */
    (function buildDecoGroups() {
      var k;
      function addGroup(idx) { var g = new THREE.Group(); g.visible = false; scene.add(g); decoGroups[idx] = g; return g; }
      function flagRow(group, colA, colB, off, n, phase) {
        var mA = new THREE.MeshStandardMaterial({ color: colA, roughness: 0.75, metalness: 0.02, side: THREE.DoubleSide });
        var mB = new THREE.MeshStandardMaterial({ color: colB, roughness: 0.75, metalness: 0.02, side: THREE.DoubleSide });
        var poles = [], fa = [], fb = [];
        for (var i = 0; i < n; i++) {
          var ss = ((i + (phase || 0)) / n) % 1;
          var pt = pathPoint(ss, off), dr = pathDir(ss, off);
          var yy = 4.1;
          poles.push(P(cylGeo(0.045, 0.06, yy, 6), pt.x, yy / 2, pt.z));
          poles.push(P(sphGeo(), pt.x, yy + 0.09, pt.z, 0, 0, 0, 0.1, 0.1, 0.1));
          var part = P(boxGeo(1.34, 0.78, 0.035), pt.x + dr.x * 0.72, yy - 0.52, pt.z + dr.z * 0.72, 0, Math.atan2(-dr.z, dr.x), 0);
          (i % 2 === 0 ? fa : fb).push(part);
        }
        mesh(group, stdMat('#D8DCE3', 0.4, 0.55), poles, true, false);
        mesh(group, mA, fa, false, false);
        mesh(group, mB, fb, false, false);
      }
      function flatDisc(group, rx, rz, y, color, rough, metal, opacity) {
        var m = new THREE.Mesh(new THREE.CircleGeometry(1, 44), new THREE.MeshStandardMaterial({ color: color, roughness: rough == null ? 0.5 : rough, metalness: metal == null ? 0.05 : metal, transparent: opacity != null, opacity: opacity == null ? 1 : opacity }));
        m.rotation.x = -Math.PI / 2; m.scale.set(rx, rz, 1); m.position.set(0, y, 0);
        group.add(m); return m;
      }
      function rndSeed(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

      /* ① 서울 클래식 — 네이비/화이트 깃발 · 회양목 헤지 · 흰 꽃 띠 */
      var g0 = addGroup(0);
      flagRow(g0, '#1E3A8A', '#F8FAFC', 12.4, 22, 0.02);
      var hpts = [];
      for (k = 0; k < 110; k++) { var hp = pathPoint(k / 110, -10.9); hpts.push(new THREE.Vector3(hp.x, 0.55, hp.z)); }
      var hcurve = new THREE.CatmullRomCurve3(hpts, true, 'catmullrom', 0.5);
      var hedge = new THREE.Mesh(new THREE.TubeGeometry(hcurve, 220, 0.55, 7, true), new THREE.MeshStandardMaterial({ color: 0x2C6A3A, roughness: 0.95 }));
      hedge.castShadow = true; g0.add(hedge);
      var wFl = [];
      var wrng = rndSeed(101);
      for (k = 0; k < 90; k++) {
        var wb = [[-34, 8, 8, 3], [34, -8, 8, 3]][k % 2];
        var wa = wrng() * Math.PI * 2, wrad = Math.sqrt(wrng());
        var ws = 0.16 + wrng() * 0.10;
        wFl.push(P(sphGeo(), wb[0] + Math.cos(wa) * wb[2] * wrad, 0.16, wb[1] + Math.sin(wa) * wb[3] * wrad, 0, 0, 0, ws, ws * 0.8, ws));
      }
      mesh(g0, new THREE.MeshStandardMaterial({ color: 0xF8FAFC, roughness: 0.8 }), wFl, false, false);

      /* ② 부경 오션 브리즈 — 청록/스카이 깃발 · 인필드 호수 · 파란 링 */
      var g1 = addGroup(1);
      flagRow(g1, '#0E7490', '#7DD3FC', 12.4, 22, 0.02);
      var pond = flatDisc(g1, 13.5, 9.6, 0.055, 0x1E86C8, 0.18, 0.15); pond.position.set(-36, 0.055, 0);
      var pond2 = flatDisc(g1, 9.2, 6.4, 0.062, 0x4FB6E8, 0.15, 0.1); pond2.position.set(-38, 0.062, -1);
      var rim = new THREE.Mesh(new THREE.RingGeometry(0.84, 1.0, 56), new THREE.MeshStandardMaterial({ color: 0xF3EEDD, roughness: 0.9 }));
      rim.rotation.x = -Math.PI / 2; rim.scale.set(13.5, 9.6, 1); rim.position.set(-36, 0.05, 0); g1.add(rim);
      [3.6, 1.9, 0.2].forEach(function (wz, q) {
        var w = flatDisc(g1, 7.5 - q * 1.9, 0.28, 0.066, 0xBFE9FA, 0.2, 0.0, 0.75);
        w.position.set(-37 + q * 1.2, 0.066, wz + 2.0);
      });
      var blueRing = new THREE.Mesh(new THREE.RingGeometry(21.2, 22.8, 72), new THREE.MeshStandardMaterial({ color: 0x38BDF8, roughness: 0.4, metalness: 0.1 }));
      blueRing.rotation.x = -Math.PI / 2; blueRing.position.set(0, 0.05, 0); g1.add(blueRing);

      /* ③ 제주 에메랄드 — 오렌지/옐로우 깃발 · 현무암 돌담 · 오름 2기 · 꽃밭 */
      var g2 = addGroup(2);
      flagRow(g2, '#F97316', '#FACC15', 12.4, 22, 0.02);
      var rocks = [], rrng = rndSeed(4242);
      for (k = 0; k < 64; k++) {
        var rs = k / 64;
        var rp = pathPoint(rs, 13.0 + rrng() * 0.5);
        var sc = 0.75 + rrng() * 0.9;
        rocks.push(P(new THREE.DodecahedronGeometry(1, 0), rp.x, 0.42 * sc, rp.z, rrng() * 3, rrng() * 3, rrng() * 3, sc * 1.15, sc * 0.85, sc * 1.05));
      }
      mesh(g2, stdMat('#2B2B31', 0.95, 0.02), rocks, true, false);
      var hill1 = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 14), new THREE.MeshStandardMaterial({ color: 0x1A5531, roughness: 0.97 }));
      hill1.scale.set(13, 3.3, 9); hill1.position.set(39, -0.9, -2); hill1.castShadow = true; g2.add(hill1);
      var hill2 = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), new THREE.MeshStandardMaterial({ color: 0x1E5C37, roughness: 0.97 }));
      hill2.scale.set(9, 2.6, 6.5); hill2.position.set(-39, -0.7, 5); hill2.castShadow = true; g2.add(hill2);
      var fl = [[], [], []], fcols = [0xF472B6, 0xFDE047, 0xFFFFFF], frng = rndSeed(777);
      var beds = [[22, 12, 7.5, 3.2], [-21, -12.5, 7.5, 3.0], [46, 10.5, 5.2, 2.4], [-48, -9.5, 4.8, 2.2]];
      for (k = 0; k < 260; k++) {
        var bd = beds[k % beds.length];
        var fa2 = frng() * Math.PI * 2, frad = Math.sqrt(frng());
        var fx = bd[0] + Math.cos(fa2) * bd[2] * frad, fz = bd[1] + Math.sin(fa2) * bd[3] * frad;
        var fsz = 0.20 + frng() * 0.14;
        fl[k % 3].push(P(sphGeo(), fx, 0.18, fz, 0, 0, 0, fsz, fsz * 0.8, fsz));
      }
      [0, 1, 2].forEach(function (ci) { mesh(g2, new THREE.MeshStandardMaterial({ color: fcols[ci], roughness: 0.8 }), fl[ci], false, false); });

      /* ④ 그랑프리 골드 — 레드/골드 깃발 · 결승선 레드카펫 · 금색 기둥 4기 · 골드 링 */
      var g3 = addGroup(3);
      flagRow(g3, '#C8102E', '#F5B700', 12.4, 22, 0.02);
      var carpet = new THREE.Mesh(new THREE.PlaneGeometry(13, 18.5), new THREE.MeshStandardMaterial({ color: 0xB3122A, roughness: 0.86 }));
      carpet.rotation.x = -Math.PI / 2; carpet.position.set(-4, 0.036, TRACK.R); carpet.receiveShadow = true; g3.add(carpet);
      var goldTrimMat = new THREE.MeshStandardMaterial({ color: 0xF5B700, roughness: 0.32, metalness: 0.7 });
      [-9.3, 9.3].forEach(function (dz) {
        var tr = new THREE.Mesh(new THREE.PlaneGeometry(13, 0.36), goldTrimMat);
        tr.rotation.x = -Math.PI / 2; tr.position.set(-4, 0.042, TRACK.R + dz); g3.add(tr);
      });
      [-10.4, 2.4].forEach(function (dx) {
        var tr = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 18.6), goldTrimMat);
        tr.rotation.x = -Math.PI / 2; tr.position.set(dx, 0.042, TRACK.R); g3.add(tr);
      });
      [[-11.2, TRACK.R - 10.7], [-11.2, TRACK.R + 10.7], [3.4, TRACK.R - 10.7], [3.4, TRACK.R + 10.7]].forEach(function (pp) {
        var col = new THREE.Mesh(boxGeo(0.55, 4.6, 0.55), goldTrimMat);
        col.position.set(pp[0], 2.3, pp[1]); col.castShadow = true; g3.add(col);
        var ball = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), goldTrimMat);
        ball.position.set(pp[0], 4.85, pp[1]); g3.add(ball);
        var bn = new THREE.Mesh(boxGeo(0.06, 1.15, 1.75), new THREE.MeshStandardMaterial({ color: 0xC8102E, roughness: 0.8, side: THREE.DoubleSide }));
        bn.position.set(pp[0], 3.9, pp[1] + (pp[1] > TRACK.R ? -1.15 : 1.15)); g3.add(bn);
      });
      var gRing = new THREE.Mesh(new THREE.RingGeometry(21.2, 22.4, 72), goldTrimMat);
      gRing.rotation.x = -Math.PI / 2; gRing.position.set(0, 0.05, 0); g3.add(gRing);

      /* ⑤ ⚡ 사이버 스타디움 — 네온 시안/크림슨 레일 라인 · 인필드 네온 링 · 홀로그램 파일런 */
      var g4 = addGroup(4);
      function neonTube(off, y, r, color) {
        var pts = [];
        for (var i = 0; i < 110; i++) { var p = pathPoint(i / 110, off); pts.push(new THREE.Vector3(p.x, y, p.z)); }
        var curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.5);
        var m = new THREE.Mesh(new THREE.TubeGeometry(curve, 220, r, 5, true), new THREE.MeshBasicMaterial({ color: color, fog: false }));
        g4.add(m); return m;
      }
      neonTube(-(TRACK.HW + 0.55), 1.30, 0.060, 0x22D3EE);   /* 안쪽 레일 — 네온 시안 */
      neonTube((TRACK.HW + 0.55), 1.30, 0.060, 0xF43F5E);    /* 바깥 레일 — 네온 크림슨 */
      neonTube(-(TRACK.HW + 0.55), 0.50, 0.030, 0x9AF3FF, 0.8);
      neonTube((TRACK.HW + 0.55), 0.50, 0.030, 0xFF7A96, 0.8);

      var nRingA = new THREE.Mesh(new THREE.RingGeometry(19.3, 19.9, 110), new THREE.MeshBasicMaterial({ color: 0x22D3EE, fog: false }));
      nRingA.rotation.x = -Math.PI / 2; nRingA.position.set(0, 0.072, 0); g4.add(nRingA);
      var nRingB = new THREE.Mesh(new THREE.RingGeometry(16.9, 17.2, 110), new THREE.MeshBasicMaterial({ color: 0xF43F5E, fog: false }));
      nRingB.rotation.x = -Math.PI / 2; nRingB.position.set(0, 0.076, 0); g4.add(nRingB);
      /* 인필드 스캔 라인 (가로 네온 띠 2줄) */
      [[-52, 0.06, 0x22D3EE], [-40, 0.06, 0x22D3EE], [40, 0.06, 0xF43F5E], [52, 0.06, 0xF43F5E]].forEach(function (q) {
        var ln = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 26), new THREE.MeshBasicMaterial({ color: q[2], transparent: true, opacity: 0.85, fog: false }));
        ln.rotation.x = -Math.PI / 2; ln.position.set(q[0], q[1], 0); g4.add(ln);
      });
      /* 홀로그램 파일런 — 인필드 둘레 6기 (시안 4 · 크림슨 2) */
      var pyl = [[-44, 11, 0x7DF9FF], [-44, -11, 0x7DF9FF], [0, 16.5, 0x7DF9FF], [0, -16.5, 0x7DF9FF], [44, 11, 0xFF5B7A], [44, -11, 0xFF5B7A]];
      pyl.forEach(function (q) {
        var bar = new THREE.Mesh(boxGeo(0.26, 5.6, 0.26), new THREE.MeshBasicMaterial({ color: q[2], fog: false }));
        bar.position.set(q[0], 2.8, q[1]); g4.add(bar);
        var cap = new THREE.Mesh(sphGeo(), new THREE.MeshBasicMaterial({ color: q[2], fog: false }));
        cap.position.set(q[0], 5.7, q[1]); cap.scale.set(0.42, 0.42, 0.42); g4.add(cap);
      });
    })();

    /* ---------- 흙먼지 파티클 ---------- */
    var DUST_MAX = 520;
    var dust = {
      pos: new Float32Array(DUST_MAX * 3), vel: new Float32Array(DUST_MAX * 3),
      life: new Float32Array(DUST_MAX), maxLife: new Float32Array(DUST_MAX),
      base: new Float32Array(DUST_MAX), size: new Float32Array(DUST_MAX), alpha: new Float32Array(DUST_MAX)
    };
    var dustNext = 0;
    var dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dust.pos, 3));
    dustGeo.setAttribute('aSize', new THREE.BufferAttribute(dust.size, 1));
    dustGeo.setAttribute('aAlpha', new THREE.BufferAttribute(dust.alpha, 1));
    var dustMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uScale: { value: 600 }, uColor: { value: new THREE.Color(0.90, 0.82, 0.68) } },
      vertexShader: [
        'attribute float aSize; attribute float aAlpha; varying float vA; uniform float uScale;',
        'void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0);',
        ' gl_PointSize = aSize * (uScale / max(1.0, -mv.z));',
        ' gl_Position = projectionMatrix * mv; vA = aAlpha; }'
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 uColor; varying float vA;',
        'void main(){ vec2 d = gl_PointCoord - vec2(0.5); float r = length(d); if (r > 0.5) discard;',
        ' float a = smoothstep(0.5, 0.08, r) * vA; gl_FragColor = vec4(uColor, a); }'
      ].join('\n')
    });
    var dustPoints = new THREE.Points(dustGeo, dustMat);
    dustPoints.frustumCulled = false;
    scene.add(dustPoints);

    function dustBurst(wp, dir, n) {
      for (var k = 0; k < n; k++) {
        var idx = dustNext; dustNext = (dustNext + 1) % DUST_MAX;
        dust.pos[idx * 3] = wp.x + (Math.random() - 0.5) * 0.28;
        dust.pos[idx * 3 + 1] = Math.max(0.05, wp.y - 0.02 + Math.random() * 0.14);
        dust.pos[idx * 3 + 2] = wp.z + (Math.random() - 0.5) * 0.28;
        var sp = 1.0 + Math.random() * 2.2;
        dust.vel[idx * 3] = -dir.x * sp + (Math.random() - 0.5) * 1.2;
        dust.vel[idx * 3 + 1] = 0.55 + Math.random() * 1.3;
        dust.vel[idx * 3 + 2] = -dir.z * sp + (Math.random() - 0.5) * 1.2;
        dust.maxLife[idx] = dust.life[idx] = 0.45 + Math.random() * 0.42;
        dust.base[idx] = 0.20 + Math.random() * 0.17;
      }
    }
    function stepDust(dt) {
      for (var i = 0; i < DUST_MAX; i++) {
        if (dust.life[i] <= 0) { dust.alpha[i] = 0; dust.size[i] = 0; continue; }
        dust.life[i] -= dt;
        if (dust.life[i] <= 0) { dust.alpha[i] = 0; dust.size[i] = 0; continue; }
        var k3 = i * 3;
        dust.pos[k3] += dust.vel[k3] * dt;
        dust.pos[k3 + 1] += dust.vel[k3 + 1] * dt;
        dust.pos[k3 + 2] += dust.vel[k3 + 2] * dt;
        dust.vel[k3 + 1] -= 1.5 * dt;
        dust.vel[k3] *= (1 - 1.4 * dt);
        dust.vel[k3 + 2] *= (1 - 1.4 * dt);
        var age = 1 - dust.life[i] / dust.maxLife[i];
        dust.alpha[i] = Math.sin(Math.min(1, age * 2.2) * Math.PI * 0.5) * (1 - age) * 0.55;
        dust.size[i] = dust.base[i] * (1 + age * 2.8);
      }
      dustGeo.attributes.position.needsUpdate = true;
      dustGeo.attributes.aSize.needsUpdate = true;
      dustGeo.attributes.aAlpha.needsUpdate = true;
    }

    /* ---------- 경주마 그룹 ---------- */
    var horsesGroup = new THREE.Group();
    scene.add(horsesGroup);
    var horses = [];
    var prevPhase = '';

    /* ============================================================
       ⚡ 사이버 스타디움 — AI 말·기수 스프라이트(per-horse 캔버스 합성) + 안장·헬멧 마번 각인
       sprites/*.webp 투명 아틀라스 · 흑·갈·백 × walk / run / corner(3/4 대각선 코너 질주)
       · 말마다 자기 캔버스에 현재 프레임을 그리고, 프레임별 앵커(안장클로스·헬멧)에 마번을 합성
       · 좌우 반전(flipX) 시에도 숫자는 항상 정방향 · 원본 픽셀 명암/하이라이트를 그대로 먹여 일체화
    ============================================================ */
    var CYBER_COATS = ['black', 'bay', 'white'];
    var CYBER_H = { walk: 2.62, run: 2.78, corner: 2.78, front: 2.78, front225: 2.78, frontq: 2.78, side675: 2.78, side1125: 2.78, rearq: 2.78, rear1575: 2.78, rear: 2.78 };   /* 월드 높이 */
    /* 다각도 질주 클립 9방향 — 카메라 정면 기준 각도(도): 0 · 22.5 · 45 · 67.5 · 90 · 112.5 · 135 · 157.5 · 180
       구간 경계는 각 클립의 중간(11.25° 간격) → 최대 오차 ±11.25° (v4.5 의 ±28° 에서 축소) */
    var ANG_KINDS = ['front', 'front225', 'frontq', 'side675', 'run', 'side1125', 'rearq', 'rear1575', 'rear'];
    var ANG_CENTER = [0, 22.5, 45, 67.5, 90, 112.5, 135, 157.5, 180];
    var ANG_BOUNDS = [11.25, 33.75, 56.25, 78.75, 101.25, 123.75, 146.25, 168.75];
    var ANG_HYS = 2.0;   /* 경계 히스테리시스(°) — 3.5° 는 후방 171~172° 말이 157.5° 클립에 눌러앉아 180° 로 안 넘어갔다(v4.7 축소) */
    /* 🏟 서울 클래식 전용 각도 구간 — 실사 아틀라스 그림의 '실제' 방향에 맞춘다.
       실측 그림 방향(0=정면 · 90=정측면 · 180=정후면): front 0 · front225 22.5 · frontq 45 · side675 70 · run 90 · side1125 112 · rearq 132 · rear1575 148 · rear 180.
       (v58: front225·frontq 정각도 재제작 — 옛 front225(≈55°)·frontq(≈70°)를 진짜 22.5°·45° 로 교체, 구간 경계도 11.25/33.75/57.5 로 맞춤)
       rear1575 그림이 157.5°보다 더 돌아가 있어(뒤 3/4에 가까움) 후미 추격(직선·완만한 코너, 150°↑)에서 옆으로 뛰는 것처럼 보였다.
       → 왼쪽(≤140°) 구간은 rearq, 140~152° 만 rear1575, 152° 이상은 완전 정후면(rear) 을 쓴다. (사이버 상수는 그대로) */
    var CLASSIC_ANG_CENTER = [0, 22.5, 45, 70, 90, 112, 132, 148, 180];
    var CLASSIC_ANG_BOUNDS = [11.25, 33.75, 57.5, 80, 101, 122, 140, 152];
    /* 🏟 서울 클래식 질주·걷기 속도 동기화 — 클립별로 생성 영상의 보폭 주기가 달라(1.0~1.83초) '프레임/초' 대신 보폭 주기(초)를 공통 목표로 맞춘다.
       트랙 T_CENTER = 4×70 + 2π×34 = 493.6 유닛 / RACE_DUR 27초 → 평균 18.3 유닛/s(1유닛≈0.81m → 14.8m/s).
       0.50초/보폭 → 9.2유닛 ≈ 7.4m/보폭(실제 경주마 6.5~7.5m) · 초당 2보폭. 예시장 걷기는 기존 9.5fps × 1.5 → 16f/1.12초(걸음 1.1초). */
    var CLASSIC_RACE_CYCLE = 0.50;
    var CLASSIC_WALK_MUL = 1.5;
    /* 🏁 v61 마지막 직선 다리 스퍼트 — 경기장 진행(위치·경주 시간·물리)은 그대로 두고, 마지막 직선 주로(마지막 커브 종료 → 결승선)에서
       말 스프라이트의 다리 프레임 진행만 1.0× → 1.45× 로 램프 인해 결승선까지 유지하고, 결승선 통과 뒤(runout) 1.0× 로 식는다.
       트랙 L=70 · T_CENTER=4L+2πR=493.6 → 마지막 직선 = 한 바퀴의 마지막 L/T_CENTER(≈14.18%) 구간(2바퀴면 pos 0.9291~1.0). 서울 클래식·사이버 스타디움 공통 */
    var SPURT_MUL = 1.45;
    var SPURT_RAMP = 0.55;          /* 직선 진입 뒤 이 비율(55%)까지 1.0× → 1.45× 램프 인, 결승선까지 최대 배율 유지 */
    var SPURT_FADE_RUNOUT = 0.012;  /* 골인 뒤 runout 이 이 값에 이르면 배율 1.0× (대략 1.6초) */
    function pickAngleKindBy(bounds, center, hys, v, cur) {
      var idx = 0;
      while (idx < bounds.length && v >= bounds[idx]) idx++;
      var ci = ANG_KINDS.indexOf(cur);
      if (ci >= 0 && Math.abs(center[ci] - v) <= 34) {
        var lo = ci === 0 ? 0 : bounds[ci - 1], hi = ci === ANG_KINDS.length - 1 ? 180 : bounds[ci];
        if (v >= lo - hys && v <= hi + hys) idx = ci;  /* ±2° 히스테리시스 — 경계에서 떨림 방지 */
      }
      return ANG_KINDS[idx];
    }
    function pickAngleKind(v, cur) { return pickAngleKindBy(ANG_BOUNDS, ANG_CENTER, ANG_HYS, v, cur); }
    function pickAngleKindFor(set, v, cur) {
      return (set === classicSet) ? pickAngleKindBy(CLASSIC_ANG_BOUNDS, CLASSIC_ANG_CENTER, ANG_HYS, v, cur) : pickAngleKind(v, cur);
    }
    /* 로드된 스프라이트 세트에 그 방향 클립이 없으면(구버전 캐시 5방향 아틀라스 등) 가장 가까운 '있는' 방향으로 대체.
       기존에는 무조건 정측면(run 90°)으로 떨어져 후미 추격 등에서 말이 옆으로 뛰는 것처럼 보였다. */
    function nearestCyberKind(set, cy, ang, skip) {
      var best = null, bestD = 1e9, bestC = -1;
      var center = (set === classicSet) ? CLASSIC_ANG_CENTER : ANG_CENTER;
      for (var i = 0; i < ANG_KINDS.length; i++) {
        var k = ANG_KINDS[i];
        if (k === skip) continue;
        var key = cy.coat + '_' + k;
        if (!set.meta || !set.meta.clips[key] || !set.tex[key]) continue;
        var d = Math.abs(center[i] - ang);
        if (d < bestD - 0.01 || (Math.abs(d - bestD) <= 0.01 && center[i] > bestC)) { bestD = d; bestC = center[i]; best = k; }
      }
      return best;
    }
    var CYBER_NUM = {
      black: [255, 72, 88],     /* 흑마 — 크림슨 레드 네온 */
      bay:   [255, 202, 78],    /* 갈색마 — 앰버 골드 */
      white: [126, 232, 255]    /* 백마 — 아이스 시안 */
    };
    var cyberGroup = new THREE.Group(); scene.add(cyberGroup);
    var cyberShadowGroup = new THREE.Group(); scene.add(cyberShadowGroup);
    var cyberPlaneGeo = new THREE.PlaneGeometry(1, 1);
    var cyberDummyMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0 });
    var cyber = { ready: false, loading: false, failed: false, meta: null, tex: {}, mtex: {}, loaded: 0 };
    /* 🏟 서울 클래식 — 실사 경주마·기수 스프라이트 세트. 지연 로딩: 서울 클래식 테마를 골랐을 때만 불러온다 */
    var classicSet = { ready: false, loading: false, failed: false, meta: null, tex: {}, mtex: {}, loaded: 0 };
    var cyberShadowTex = (function () {
      var cv = makeCanvas(128, 128), g = cv.getContext('2d');
      var gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
      gr.addColorStop(0, 'rgba(255,255,255,0.78)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.40)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
      return new THREE.CanvasTexture(cv);
    })();
    var cyberShadowMat = new THREE.MeshBasicMaterial({ map: cyberShadowTex, transparent: true, depthWrite: false, color: 0x02060F, opacity: 0.88, fog: false });
    /* 🏟 서울 클래식 — 낮 자연광용 부드러운 발밑 그림자(네온 청록 대신 따뜻한 흙빛 반투명) */
    var classicShadowMat = new THREE.MeshBasicMaterial({ map: cyberShadowTex, transparent: true, depthWrite: false, color: 0x1B150E, opacity: 0.42, fog: false });

    /* 스프라이트 자산 버전 — 클립 세트가 바뀌면 함께 올린다. URL 에 붙여 구버전(5방향) 아틀라스 캐시를 무효화한다(v4.7) */
    var CYBER_SPRITE_VER = 'v48';
    var CLASSIC_SPRITE_VER = 'c5';   /* c5 — front225·frontq 정각도(22.5°·45°) 재제작 아틀라스·마스크(안장포 조각 보강) · c4 = 클립별 footPad 메타 · c3 = 실크 마스크 · c2 = 헬멧·안장포 */
    /* 🐛 발굽 착지 보정 — 아틀라스 프레임은 말 그림 아래에 투명 여백이 남아 있어(서울 클래식 전 클립 16px, 사이버 방향 클립 11px),
       빌보드 바닥을 지면에 그대로 두면 그 여백만큼 말 전체가 공중에 뜬다(낮은 인필드 카메라에서 발굽이 외곽 레일·잔디 위로 보임).
       클립의 footPad(px)만큼 빌보드를 내려 발굽 최하단이 모래 트랙(y=0)에 닿게 한다. */
    var CYBER_FOOT_PAD = { walk: 1, run: 0, front: 11, front225: 11, frontq: 11, side675: 11, side1125: 11, rearq: 11, rear1575: 11, rear: 11 };
    function clipFootPad(set, clip) {
      if (clip && typeof clip.footPad === 'number') return clip.footPad;
      if (set === cyber) return CYBER_FOOT_PAD[clip && clip.kind] || 0;
      return 0;
    }
    function loadSpriteSet(set, dir, ver) {
      if (set.loading || set.ready || set.failed) return;
      set.loading = true;
      try {
        fetch(dir + 'sprites.json?ver=' + ver, { cache: 'force-cache' }).then(function (r) {
          if (!r.ok) throw new Error('sprites.json ' + r.status);
          return r.json();
        }).then(function (meta) {
          var clips = (meta && meta.clips) || {};
          var keys = Object.keys(clips);
          if (!keys.length) throw new Error('empty sprites.json');
          set.meta = meta;
          var masks = (meta && meta.masks) || {};
          var mkeys = Object.keys(masks);
          set.mtex = set.mtex || {};
          var total = keys.length + mkeys.length;
          var loader = new THREE.TextureLoader();
          keys.forEach(function (k) {
            loader.load(dir + clips[k].file + '?ver=' + ver, function (t) {
              t.encoding = THREE.sRGBEncoding;
              t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter;
              t.generateMipmaps = false;
              t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
              set.tex[k] = t; set.loaded++;
              if (set.loaded === total) set.ready = true;
            }, undefined, function () { set.failed = true; });
          });
          /* 🏟 서울 클래식 마스크 — RGB=실사 음영(그레이) · A=헬멧+안장포+기수 상의(실크) 영역. 같은 아틀라스 격자(frameW·frameH·pad)를 쓴다 */
          mkeys.forEach(function (mk) {
            loader.load(dir + masks[mk] + '?ver=' + ver, function (t) {
              t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter;
              t.generateMipmaps = false;
              t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
              set.mtex[mk] = t; set.loaded++;
              if (set.loaded === total) set.ready = true;
            }, undefined, function () { set.failed = true; });
          });
        }).catch(function () { set.failed = true; });
      } catch (e) { set.failed = true; }
    }
    function loadCyberSprites() { loadSpriteSet(cyber, 'sprites/', CYBER_SPRITE_VER); }
    function loadClassicSprites() { loadSpriteSet(classicSet, 'sprites/classic/', CLASSIC_SPRITE_VER); }
    loadCyberSprites();

    /* ---------- 마번 각인용 스크래치 캔버스 ---------- */
    var _numCv = null, _numCtx = null, _numW = 0, _numH = 0;
    function getNumScratch(w, h) {
      if (!_numCv) _numCv = document.createElement('canvas');
      if (_numW !== w || _numH !== h) { _numCv.width = w; _numCv.height = h; _numW = w; _numH = h; }
      if (!_numCtx) _numCtx = _numCv.getContext('2d');
      return _numCtx;
    }

    /* 안장클로스·등·가슴·헬멧에 마번을 '인쇄' 합성 (v4.6)
       · 흰 글씨 본체 + 짙은 테두리(어느 모색·배경에서도 또렷) + 표면 명암(L) 반영
       · 앵커 박스(기울어진 사각형) 안으로 잘라 클로스·상의 밖으로 새지 않는다 */
    var NUM_STYLE = {
      saddle: { h: 0.74, w: 0.86, ch: 0.60 },
      back:   { h: 0.52, w: 0.72, ch: 0.60 },
      chest:  { h: 0.50, w: 0.70, ch: 0.60 },
      helmet: { h: 0.46, w: 0.78, ch: 0.60 }
    };
    function stampCyberNumber(g, W, H, anchor, txt, accent, flip, tier) {
      if (!anchor) return;
      var cx = flip ? (W - anchor[0]) : anchor[0];
      var cy = anchor[1];
      var aw = anchor[2], ah = anchor[3];
      var ang = ((anchor[4] || 0) * Math.PI / 180) * (flip ? -1 : 1);
      var n = txt.length;
      var st = NUM_STYLE[tier] || NUM_STYLE.saddle;
      var size = Math.min(ah * st.h, aw * st.w / (st.ch * n));
      size = Math.max(8, Math.round(size));
      var sc = getNumScratch(W, H);
      function drawGlyph(mode) {
        sc.setTransform(1, 0, 0, 1, 0, 0);
        sc.clearRect(0, 0, W, H);
        sc.save();
        sc.translate(cx, cy);
        sc.rotate(ang);
        sc.transform(1, 0, -0.14, 1, 0, 0);            /* 레이싱 이탤릭 스큐 */
        sc.textAlign = 'center'; sc.textBaseline = 'middle';
        sc.font = '900 ' + size + 'px "Pretendard Variable", Pretendard, sans-serif';
        if (mode === 'edge') {
          sc.lineJoin = 'round'; sc.miterLimit = 2;
          sc.lineWidth = Math.max(1.6, size * 0.075);
          sc.strokeStyle = '#070a12';
          sc.strokeText(txt, 0, 0);
        } else {
          sc.fillStyle = '#ffffff';
          sc.fillText(txt, 0, 0);
        }
        sc.restore();
      }
      var reach = Math.max(aw, ah, size * (0.62 * n + 0.7)) * 0.75 + 6;
      var bx0 = Math.max(0, Math.floor(cx - reach)), by0 = Math.max(0, Math.floor(cy - reach));
      var bx1 = Math.min(W, Math.ceil(cx + reach)), by1 = Math.min(H, Math.ceil(cy + reach));
      var bw = bx1 - bx0, bh = by1 - by0;
      if (bw <= 0 || bh <= 0) return;
      drawGlyph('edge');
      var edge = sc.getImageData(bx0, by0, bw, bh).data;
      drawGlyph('fill');
      var core = sc.getImageData(bx0, by0, bw, bh).data;
      var base = g.getImageData(bx0, by0, bw, bh);
      var bd = base.data;
      var ar = accent[0], ag = accent[1], ab = accent[2];
      var ca0 = Math.cos(-ang), sa0 = Math.sin(-ang);
      var hw = aw * 0.5 + 1.0, hh = ah * 0.5 + 1.0;
      var tr = 255 * 0.94 + ar * 0.06, tg = 255 * 0.94 + ag * 0.06, tb = 255 * 0.94 + ab * 0.06;   /* 흰 본체 + 모색 색조 6% */
      for (var y = 0; y < bh; y++) {
        var py = by0 + y - cy;
        for (var x = 0; x < bw; x++) {
          var i4 = (y * bw + x) * 4;
          var ea = edge[i4 + 3] / 255, ca = core[i4 + 3] / 255;
          if (ea <= 0.02 && ca <= 0.02) continue;
          if (bd[i4 + 3] < 24) continue;                 /* 말·기수 실루엣 밖으로는 새지 않게 */
          var px = bx0 + x - cx;
          var u = px * ca0 - py * sa0, v = px * sa0 + py * ca0;   /* 앵커 박스 좌표 */
          if (u < -hw || u > hw || v < -hh || v > hh) continue;
          var L = (0.299 * bd[i4] + 0.587 * bd[i4 + 1] + 0.114 * bd[i4 + 2]) / 255;
          if (ea > 0.02) {
            /* 짙은 테두리 — 밑그림을 어둡게 눌러 글씨 대비를 보장 */
            var da = Math.min(0.92, ea);
            bd[i4]     = bd[i4]     * (1 - da) + 7  * da;
            bd[i4 + 1] = bd[i4 + 1] * (1 - da) + 10 * da;
            bd[i4 + 2] = bd[i4 + 2] * (1 - da) + 18 * da;
          }
          if (ca > 0.02) {
            var sh = 0.78 + 0.30 * L;
            var nr = Math.min(255, tr * sh), ng = Math.min(255, tg * sh), nb = Math.min(255, tb * sh);
            var aa = Math.min(1, ca);
            bd[i4]     = bd[i4]     * (1 - aa) + nr * aa;
            bd[i4 + 1] = bd[i4 + 1] * (1 - aa) + ng * aa;
            bd[i4 + 2] = bd[i4 + 2] * (1 - aa) + nb * aa;
          }
        }
      }
      g.putImageData(base, bx0, by0);
    }

    function cyberView(set, cy, kind) {
      var vk = (set === classicSet ? 'c:' : 'x:') + kind;
      if (cy.views[vk]) return cy.views[vk];
      var key = cy.coat + '_' + kind;
      var clip = set.meta && set.meta.clips[key];
      var src = set.tex[key];
      if (!clip || !src) return null;
      var view = { kind: kind, clip: clip, set: set, frame: -1, flip: null, tint: null, ss: 1, cv: null, g: null, tex: null, mat: null };
      function makeSurface(ss) {
        var cv = document.createElement('canvas');
        cv.width = clip.frameW * ss; cv.height = clip.frameH * ss;
        var g = cv.getContext('2d');
        var tex = new THREE.CanvasTexture(cv);
        tex.encoding = THREE.sRGBEncoding;
        tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter;
        tex.generateMipmaps = false;
        tex.wrapS = THREE.ClampToEdgeWrapping; tex.wrapT = THREE.ClampToEdgeWrapping;
        var mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, alphaTest: 0.015, side: THREE.DoubleSide, fog: false });
        return { cv: cv, g: g, tex: tex, mat: mat };
      }
      /* v59 ⛶ 최대화 대응 — 화면에 그려지는 말이 스프라이트 원본 픽셀보다 커지면(확대율 > 1) 합성 캔버스를 2배(초해상도)로
         다시 잡는다. 전에는 238~251px 프레임 텍스처를 WebGL 이 최대 2.7~3.4배로 늘려 그려 가장자리가 블록·계단으로 깨졌다.
         배율이 바뀔 때는 캔버스 크기를 바꿔 재사용하지 않고 새 캔버스·새 텍스처·새 머티리얼로 통째로 교체한다
         (캔버스 크기를 바꿔 같은 텍스처를 갱신하면 Chrome 캔버스→텍스처 경로가 옛 크기에 복사하려다 GL 오류·탭 크래시). */
      view.setSs = function (s) {
        s = (s >= 2) ? 2 : 1;
        if (view.cv && view.ss === s) return;
        var oldMat = view.mat, oldTex = view.tex;
        var sf = makeSurface(s);
        view.ss = s; view.cv = sf.cv; view.g = sf.g; view.tex = sf.tex; view.mat = sf.mat;
        view.frame = -1; view.flip = null; view.tint = null;   /* 새 캔버스는 비어 있으니 다음 표시 때 다시 합성 */
        if (oldMat) { try { oldMat.dispose(); } catch (e) {} }
        if (oldTex) { try { oldTex.dispose(); } catch (e2) {} }
      };
      view.setSs(1);
      cy.views[vk] = view;
      return view;
    }

    /* 🏟 서울 클래식 — 헬멧(모자)+안장포+기수 상의(실크)를 배지색으로 착색하는 스크래치 캔버스(공용)
       마스크frame: RGB=실사 음영(그레이) · A=영역 → [마스크 그리기] → [배지색 multiply] → [destination-in 마스크] → [본 캔버스에 흄] */
    var _tintCv = null, _tintCtx = null, _tintW = 0, _tintH = 0;
    function getTintScratch(w, h) {
      if (!_tintCv) _tintCv = document.createElement('canvas');
      if (_tintW !== w || _tintH !== h) { _tintCv.width = w; _tintCv.height = h; _tintW = w; _tintH = h; }
      if (!_tintCtx) _tintCtx = _tintCv.getContext('2d');
      return _tintCtx;
    }

    function drawCyberView(view, frame, flip, no, coat, tint) {
      var clip = view.clip, g = view.g, W = clip.frameW, H = clip.frameH;
      var S = view.ss || 1;                       /* v59: 초해상도 배율(1 또는 2) — 논리 좌표는 그대로, 캔버스 픽셀만 S배 */
      var src = view.set.tex[clip.coat + '_' + clip.kind];
      var img = src && src.image;
      g.setTransform(S, 0, 0, S, 0, 0);
      g.globalCompositeOperation = 'source-over';
      g.clearRect(0, 0, W, H);
      if (img) {
        var cellW = clip.frameW + clip.pad * 2, cellH = clip.frameH + clip.pad * 2;
        var col = frame % clip.cols, row = Math.floor(frame / clip.cols);
        g.save();
        if (flip) { g.translate(W, 0); g.scale(-1, 1); }
        g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
        g.drawImage(img, col * cellW + clip.pad, row * cellH + clip.pad, clip.frameW, clip.frameH, 0, 0, W, H);
        g.restore();
        /* 🏟 서울 클래식 전용 — 해당 말 번호의 마번 배지 색(실크 색)으로 헬멧·안장포·기수 상의 착색 */
        var mtec = view.set.mtex && view.set.mtex[clip.kind];
        var mimg = mtec && mtec.image;
        if (tint && mimg) {
          var tg = getTintScratch(W * S, H * S);
          var sx = col * cellW + clip.pad, sy = row * cellH + clip.pad;
          tg.setTransform(S, 0, 0, S, 0, 0);
          tg.globalCompositeOperation = 'source-over';
          tg.clearRect(0, 0, W, H);
          tg.save();
          if (flip) { tg.translate(W, 0); tg.scale(-1, 1); }
          tg.imageSmoothingEnabled = true; tg.imageSmoothingQuality = 'high';
          tg.drawImage(mimg, sx, sy, clip.frameW, clip.frameH, 0, 0, W, H);
          tg.restore();
          tg.globalCompositeOperation = 'multiply';
          tg.fillStyle = tint;
          tg.fillRect(0, 0, W, H);
          tg.globalCompositeOperation = 'destination-in';
          tg.save();
          if (flip) { tg.translate(W, 0); tg.scale(-1, 1); }
          tg.imageSmoothingEnabled = true; tg.imageSmoothingQuality = 'high';
          tg.drawImage(mimg, sx, sy, clip.frameW, clip.frameH, 0, 0, W, H);
          tg.restore();
          tg.globalCompositeOperation = 'source-over';
          g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(tg.canvas, 0, 0); g.restore();   /* 착색 스크래치는 이미 W×S 픽셀 */
        }
      }
      /* v4.7 — 말 몸통·기수 헬멧에 찍던 마번 각인 제거(원본 아트 그대로). 마번은 머리 위 원형 배지·이름표에만 표기 */
      view.tex.needsUpdate = true;
      view.frame = frame; view.flip = flip; view.no = no; view.tint = tint || null;
    }

    function makeCyberHorse(hm, e, set) {
      set = set || cyber;
      var coat = CYBER_COATS[(e.no - 1) % CYBER_COATS.length];
      if (!set.meta || !set.meta.clips[coat + '_walk'] || !set.tex[coat + '_walk']) { hm.cyber = null; return null; }
      var mesh = new THREE.Mesh(cyberPlaneGeo, cyberDummyMat);
      mesh.renderOrder = 6; mesh.frustumCulled = false; mesh.visible = false;
      cyberGroup.add(mesh);
      var shadow = new THREE.Mesh(cyberPlaneGeo, set === classicSet ? classicShadowMat : cyberShadowMat);
      shadow.rotation.order = 'YXZ'; shadow.renderOrder = 2; shadow.visible = false;
      cyberShadowGroup.add(shadow);
      var cy = {
        set: set,
        coat: coat, views: {}, mesh: mesh, shadow: shadow,
        cyc: (e.no * 7.3) % 24, frame: 0, clip: 'walk', flip: false, visible: false, side: 1, kind: 'walk'
      };
      hm.cyber = cy;
      hm.disposeCyber = function () {
        cyberGroup.remove(mesh); cyberShadowGroup.remove(shadow);
        for (var k in cy.views) { try { cy.views[k].mat.dispose(); cy.views[k].tex.dispose(); } catch (er) {} }
      };
      return cy;
    }

    var _cyRight = new THREE.Vector3();
    var _ssNDC = new THREE.Vector3();
    var _cyFwd = new THREE.Vector3();
    var _cyMat = new THREE.Matrix4(), _cyX = new THREE.Vector3(), _cyY = new THREE.Vector3(), _cyZ = new THREE.Vector3();
    var CYBER_TOP_PITCH = 30;      /* 이보다 높게 내려다보는 카메라(전체 조망 ≈54° · 헬기 부감 ≈75°)는 지면 눕힘 모드 */
    var CYBER_FLAT_ACROSS = 0.52;  /* 눕힘 모드에서 말 몸통 너비(위에서 본 실제 비율에 가깝게) */
    var CYBER_FLAT_POSE_TILT = 10 * Math.PI / 180;  /* run 클립 갤럽 자세(등뼈가 앞쪽으로 솟은 그림)만큼 접선에서 보정 — 눕혔을 때 등뼈가 차선과 나란히 */
    var hdrmPhase = '', hdrmSubj = null, hdrmPadIdx = -1;      /* 헤드룸 가드가 볼 말 — 예시장은 소개 중인 1두만 */
    function updateCyberBillboards(phase, poseDt, dtRaw, rpSpeed, leadP, snapAngles, laps) {
      hdrmPhase = phase; hdrmSubj = null;
      /* 테마별 스프라이트 세트 — ⚡ 사이버 스타디움=cyber, 🏟 서울 클래식=classicSet (고른 테마의 묶음만 사용) */
      var _TT = THEMES[themeIdx] || {};
      var SET = _TT.cyber ? cyber : (_TT.classic ? classicSet : null);
      var isClassic = (SET === classicSet);
      var active = !!(SET && SET.ready);
      lastCyber = [];
      if (!active) {
        for (var q = 0; q < horses.length; q++) {
          var hq = horses[q].hm;
          if (hq.cyber) { hq.cyber.mesh.visible = false; hq.cyber.shadow.visible = false; hq.cyber.visible = false; }
          hq._cyTop = false;
          hq.body.visible = true;
          if (hq.reins) { hq.reins[0].visible = true; hq.reins[1].visible = true; }
        }
        return false;
      }
      camera.updateMatrixWorld();
      _cyRight.setFromMatrixColumn(camera.matrixWorld, 0);
      _cyFwd.setFromMatrixColumn(camera.matrixWorld, 2); _cyFwd.x = -_cyFwd.x; _cyFwd.y = -_cyFwd.y; _cyFwd.z = -_cyFwd.z;
      var camPitch = Math.asin(clamp(-_cyFwd.y, -1, 1)) * 180 / Math.PI;      /* 카메라 내려다보기 각도(°) */
      var topMode = camPitch > CYBER_TOP_PITCH;
      for (var i = 0; i < horses.length; i++) {
        var HH = horses[i], hm = HH.hm, e = HH.e;
        if (hm.cyber && hm.cyber.set !== SET) { try { hm.disposeCyber(); } catch (e0) {} hm.cyber = null; }
        var cy = hm.cyber || makeCyberHorse(hm, e, SET);
        if (!cy) { hm.body.visible = true; continue; }
        hm.body.visible = false;
        if (hm.reins) { hm.reins[0].visible = false; hm.reins[1].visible = false; }
        var mode = hm._cyMode || 'walk';
        if (phase === 'paddock' && e.idx === hdrmPadIdx) hdrmSubj = hm;
        /* 주행 중 각도 — 카메라 '시선(카메라→이 말)' 벡터와 말의 진행 접선 사이의 실제 각도(정면 0° · 정측면 90° · 뒷모습 180°).
           카메라 광축(camForward) 기준이면 화면 가장자리 말이 실제 원근과 어긋나므로 말마다 시선 벡터로 계산한다. */
        var sLat = hm._cyDx * _cyRight.x + hm._cyDz * _cyRight.z;                     /* 화면 오른쪽(+) 진행 성분 → flipX */
        var _vx = hm.root.position.x - camera.position.x, _vz = hm.root.position.z - camera.position.z;
        var _vl = Math.sqrt(_vx * _vx + _vz * _vz) || 1;
        var fAway = (hm._cyDx * _vx + hm._cyDz * _vz) / _vl;                          /* 카메라에서 멀어지는(+) 성분 */
        var sSide = (hm._cyDx * _vz - hm._cyDz * _vx) / _vl;                          /* 시선 대비 좌우 성분 */
        var viewDeg = Math.atan2(Math.abs(sSide), -fAway) * 180 / Math.PI;            /* 0=정면 · 90=정측면 · 180=뒷모습 */
        /* v54: 출발 게이트에서 문 닫힌 채 서 있는 대기(idle — betting·gate)도 말은 진행 방향(+x = 출발 문 쪽)을 똑바로 보고 선다.
           질주(run)와 같은 시선각 기준 9방향 클립을 쓴다 — 게이트 정면 사선 카메라에서는 front/front225/frontq 로 보인다(예시장 걷기 walk 만 예외). */
        var facingFwd = (mode === 'run' || mode === 'idle');
        if (facingFwd) {
          if (snapAngles || hm._cyAng == null) {
            /* 카메라 컷 전환 순간 — 이전 컷 각도 스무딩·히스테리시스 잔재를 즉시 버리고 새 컷의 목표 각도로 스냅 */
            hm._cyAng = viewDeg;
            hm._cyKind = pickAngleKindFor(SET, viewDeg, null);
          } else {
            hm._cyAng += (viewDeg - hm._cyAng) * (1 - Math.exp(-(dtRaw || 0.016) * 24));
            hm._cyKind = pickAngleKindFor(SET, hm._cyAng, hm._cyKind);
          }
        } else {
          hm._cyAng = null; hm._cyKind = null;
        }
        /* 고각도(전체 조망·헬기 부감)에서는 정측면 클립을 지면에 눕혀 접선 방향으로 회전하고, 그 외에는 9방향 각도 클립 */
        var kind = facingFwd ? (topMode ? 'run' : (hm._cyKind || 'run')) : 'walk';
        var view = cyberView(SET, cy, kind);
        if (!view && kind !== 'run' && kind !== 'walk') {
          var altKind = nearestCyberKind(SET, cy, hm._cyAng == null ? 90 : hm._cyAng, kind);   /* 미로드 방향 클립 → 가장 가까운 방향으로 대체 */
          if (altKind) view = cyberView(SET, cy, altKind);
        }
        if (!view && kind !== 'run') view = cyberView(SET, cy, 'run');
        if (!view) view = cyberView(SET, cy, 'walk');
        if (!view) { hm.body.visible = true; cy.mesh.visible = false; cy.shadow.visible = false; cy.visible = false; continue; }
        kind = view.kind;
        var m = view.clip;
        var angKind = (kind !== 'run' && kind !== 'walk');
        var spurt = 1;
        /* 프레임 진행 — 예시장 천천히 걷기 / 주행 질주 (선두가 살짝 더 빠르게) / 각도 클립은 클립 fps 로 */
        if (mode === 'run') {
          var f = 1;
          if (phase === 'racing') {
            var ep = e.sim ? (e.sim.finished ? 1 : e.sim.pos) : 0;
            f = 1 + 0.10 * clamp(1 - (leadP - ep) * 14, 0, 1);
            if (e.sim && e.sim.finished) f = 0.38;
          } else if (phase === 'replay') f = (rpSpeed != null ? rpSpeed : 0.25) / 1;
          else if (phase === 'result') f = 0.34;
          /* 🏟 서울 클래식은 클립별 자연 주기가 제각각(1.0~1.83초)이라 m.fps 대신 보폭 주기(초)를 공통 목표로 맞춘다 */
          var framesPerSec = isClassic ? (m.frames / CLASSIC_RACE_CYCLE) : (angKind ? (m.fps || 24) : 24);
          /* v61 🏁 마지막 직선 — 물리(pos)는 그대로, 다리 프레임 진행 속도만 1.0× → 1.45× (결승선 통과 뒤 1.0× 로 복귀) */
          if (e.sim && (phase === 'racing' || phase === 'replay')) {
            if (e.sim.finished) {
              spurt = 1 + (SPURT_MUL - 1) * (1 - smoothstep(0, SPURT_FADE_RUNOUT, e.sim.runout || 0));
            } else {
              var _laps = Math.max(1, laps || 1);
              var _strFrac = TRACK.L / T_CENTER;                                     /* 마지막 직선 길이 비율 ≈ 0.1418 */
              var _k = ((e.sim.pos || 0) * _laps - (_laps - _strFrac)) / _strFrac;    /* 마지막 직선 안 진행 0..1 */
              if (_k > 0) spurt = 1 + (SPURT_MUL - 1) * smoothstep(0, SPURT_RAMP, _k);
            }
          }
          cy.cyc += poseDt * framesPerSec * f * (kind === 'corner' ? 1.18 : 1) * spurt;
        } else if (mode === 'walk') {
          cy.cyc += poseDt * 9.5 * (isClassic ? CLASSIC_WALK_MUL : 1);
        } else {
          cy.cyc += poseDt * 2.4;
        }
        if (cy.cyc > 1e6) cy.cyc = cy.cyc % 24;
        var frame = Math.floor(cy.cyc + (mode === 'run' ? 0 : (e.no * 1.7))) % m.frames;
        if (frame < 0) frame += m.frames;
        /* 좌우 반전 — 말이 화면 오른쪽(+)으로 달리면 원본, 왼쪽(−)이면 UV flipX (숫자는 캔버스에서 정방향 재합성) */
        var flip = topMode ? false : (sLat < 0);
        /* 🏟 서울 클래식 — 글자 그대로 現 마번 배지 색(e.horse.silk.body · 출전표 번호 칩과 같은 색)을 헬멧·안장포·기수 상의(실크)에 착색 */
        var tintHex = (isClassic && e.horse && e.horse.silk) ? e.horse.silk.body : null;
        /* v59 ⛶ 최대화 대응 — 화면에 그려질 말의 높이(px)가 스프라이트 원본 프레임 높이보다 크면(확대율 ≥ 1.25)
           합성 캔버스를 2배(초해상도)로 바꾸고, 1.0배 아래로 내려가면 원본 크기로 되돌린다.
           경계에서 매 프레임 1↔2 를 오가지 않도록 히스테리시스 + 전환 최소 간격(1.2s)을 둔다.
           한 마리에 한 종류(현재 표시 중인 클립)만 초해상도로 유지해 텍스처 메모리를 아낀다. */
        var ssCur = view.ss || 1, ssWant = ssCur;
        {
          var ssH = (CYBER_H[kind] || CYBER_H.run) * (topMode ? CYBER_FLAT_ACROSS : 1);
          var ssDep = (hm.root.position.x - camera.position.x) * _cyFwd.x + (ssH * 0.5 - camera.position.y) * _cyFwd.y + (hm.root.position.z - camera.position.z) * _cyFwd.z;
          if (ssDep > 0.5) {
            var ssPxH = ssH * (H / 2) / (Math.tan(camera.fov * Math.PI / 360) * ssDep);
            var ssRatio = ssPxH / (m.frameH || 238);
            /* 화면 안에 보이는 말만 — 카메라 옆·뒤에 있어 화면 밖인 말(투영 높이만 큰)까지 초해상도로 만들지 않는다 */
            _ssNDC.set(hm.root.position.x, ssH * 0.5, hm.root.position.z).project(camera);
            var ssOn = _ssNDC.x > -1.15 && _ssNDC.x < 1.15 && _ssNDC.y > -1.15 && _ssNDC.y < 1.15;
            if (ssOn) {
              if (ssCur < 2 && ssRatio >= 1.25) ssWant = 2;
              else if (ssCur === 2 && ssRatio < 1.0) ssWant = 1;
            }
          }
        }
        if (ssWant !== ssCur) {
          var ssNow = (window.performance && performance.now) ? performance.now() : Date.now();
          if (ssNow - (cy._ssAt || 0) < 1200) ssWant = ssCur;      /* 전환 최소 간격 1.2s — 잦은 재할당 방지 */
          else { cy._ssAt = ssNow; view.setSs(ssWant); }
        }
        for (var ssK in cy.views) { var ssV = cy.views[ssK]; if (ssV !== view && ssV.setSs && ssV.ss !== 1) ssV.setSs(1); }
        if (view.frame !== frame || view.flip !== flip || view.no !== e.no || view.tint !== tintHex) drawCyberView(view, frame, flip, e.no, cy.coat, tintHex);
        if (cy.mesh.material !== view.mat) cy.mesh.material = view.mat;
        /* 🏟 서울 클래식 — 야간 경주에서는 조명 아래처럼 살짝 어둡고 서늘하게(낮 경주는 원색 그대로) */
        if (isClassic) { if (curDark) view.mat.color.setRGB(0.74, 0.78, 0.88); else view.mat.color.setRGB(1, 1, 1); }
        var hWorld = CYBER_H[kind] || CYBER_H.run;
        var wWorld = hWorld * (m.frameW / m.frameH);
        var footWorld = hWorld * (clipFootPad(SET, m) / (m.frameH || 1));   /* 발굽 아래 투명 여백 → 월드 높이 보정 */
        var rx = hm.root.position.x, rz = hm.root.position.z;
        if (topMode) {
          /* 고각도 — 스프라이트를 트랙 지면에 눕혀 말의 진행 접선 방향으로 정확히 회전 (옆으로 미끄러짐 0)
             run 클립의 갤럽 자세(등뼈가 앞쪽으로 기운 그림)만큼 접선에서 −10° 보정해 등뼈·머리가 차선과 나란해진다 */
          var _dtx = hm._cyDx, _dtz = hm._cyDz;
          var _ct = Math.cos(-CYBER_FLAT_POSE_TILT), _st = Math.sin(-CYBER_FLAT_POSE_TILT);
          _cyX.set(_dtx * _ct + _dtz * _st, 0, -_dtx * _st + _dtz * _ct);
          _cyY.set(_dtz * _ct - _dtx * _st, 0, -_dtz * _st - _dtx * _ct);
          _cyZ.set(0, 1, 0);
          _cyMat.makeBasis(_cyX, _cyY, _cyZ);
          cy.mesh.quaternion.setFromRotationMatrix(_cyMat);
          cy.mesh.position.set(rx, 0.06, rz);
          cy.mesh.scale.set(wWorld, hWorld * CYBER_FLAT_ACROSS, 1);
          if (hm.chip) hm.chip.position.y = 1.25;      /* 머리 위 마번 배지가 말 옆에 뜨지 않게 낮춘다 */
        } else {
          if (hm.chip) hm.chip.position.y = 3.06;
          cy.mesh.position.set(rx, hWorld * 0.5 + 0.01 - footWorld, rz);   /* 발굽 최하단이 지면(y=0)에 닿도록 footPad 만큼 내린다 */
          cy.mesh.quaternion.copy(camera.quaternion);
          if (kind === 'corner') cy.mesh.rotateZ((flip ? 1 : -1) * 0.11);   /* 코너 안쪽 뱅크 기울기 */
          cy.mesh.scale.set(wWorld, hWorld, 1);
        }
        cy.mesh.visible = true;
        hm._cyTop = !!topMode;
        /* 지면 타원 그림자 — 진행 방향으로 길게 */
        cy.shadow.position.set(rx, 0.04, rz);
        cy.shadow.rotation.set(-Math.PI / 2, Math.atan2(-hm._cyDz, hm._cyDx), 0);
        if (isClassic) cy.shadow.scale.set(wWorld * 0.88, wWorld * 0.34, 1);
        else cy.shadow.scale.set(wWorld * 0.78, wWorld * 0.40, 1);
        cy.shadow.visible = (mode === 'run' || mode === 'walk');
        cy.frame = frame; cy.clip = kind; cy.flip = flip; cy.visible = true;
        lastCyber.push({ no: e.no, coat: cy.coat, silk: (e.horse && e.horse.silk) ? e.horse.silk.body : '', clip: kind, frame: frame, flip: flip, ang: Math.round(viewDeg), sang: Math.round(hm._cyAng != null ? hm._cyAng : viewDeg), top: topMode ? 1 : 0, pitch: Math.round(camPitch * 10) / 10, x: Math.round(rx * 10) / 10, z: Math.round(rz * 10) / 10, footY: topMode ? 0.06 : Math.round((hWorld * 0.5 + 0.01 - footWorld - hWorld * 0.5) * 1000) / 1000, footPad: clipFootPad(SET, m), bodyHidden: !hm.body.visible, spurt: Math.round(spurt * 1000) / 1000, cyc: Math.round(cy.cyc * 1000) / 1000, pos: e.sim ? Math.round(e.sim.pos * 10000) / 10000 : null });
      }
      return true;
    }

    function clearHorses() {
      for (var i = 0; i < horses.length; i++) {
        var hm = horses[i].hm;
        if (hm.disposeCyber) { try { hm.disposeCyber(); } catch (e) {} }
        if (hm.chipMat) { if (hm.chipMat.map) hm.chipMat.map.dispose(); hm.chipMat.dispose(); }
        if (hm.chipTexLo) hm.chipTexLo.dispose();
        if (hm.chipTexHi) hm.chipTexHi.dispose();
        if (hm.plateMat) { if (hm.plateMat.map) hm.plateMat.map.dispose(); hm.plateMat.dispose(); }
        if (hm.clothMat) { if (hm.clothMat.map) hm.clothMat.map.dispose(); hm.clothMat.dispose(); }
      }
      while (horsesGroup.children.length) horsesGroup.remove(horsesGroup.children[0]);
      horses.length = 0;
    }

    function setField(field, raceNo, themeIdxOpt) {
      clearHorses();
      fieldN = Math.max(2, field.length);
      buildGates(fieldN);          /* 출전 두수만큼 게이트 칸 수를 맞춘다 */
      scoreRaceNo = raceNo || 1;
      /* 테마: 앱에서 고른 테마(없으면 ⚡ 사이버 스타디움 = 마지막 테마) */
      applyTrackTheme(themeIdxOpt != null ? themeIdxOpt : (THEMES.length - 1));
      if (scoreboard.userData.drawScore) scoreboard.userData.drawScore(scoreRaceNo);
      for (var i = 0; i < field.length; i++) {
        var hm = buildHorse(field[i], redrawList);
        horsesGroup.add(hm.root);
        horses.push({ e: field[i], hm: hm });
      }
      cam.ready = false;
    }

    /* ---------- 테마 ---------- */
    var curDark = null;
    function applyTheme(dark) {
      if (dark === curDark && !themeDirty) return;
      themeDirty = false;
      curDark = dark;
      var T = THEMES[themeIdx] || THEMES[0];
      var cyber = !!T.cyber;
      /* ⚡ 사이버 스타디움은 주·야간 모두 야간 조명 모델(밤하늘·조명탑·빔) — 주간은 밝은 네온 둔황, 야간은 깊은 미드나이트 */
      var night = dark || cyber;
      skyDome.material.map = night ? skyNightTex : skyDayTex;
      skyDome.material.color.set(dark ? T.skyNight : T.skyDay);
      skyDome.material.needsUpdate = true;
      sunDisc.visible = !night;
      moonDisc.visible = night;
      stars.visible = night;
      sunDisc.material.color.set(T.sunDisc);
      hemi.color.set(dark ? T.hemiNight : T.hemiDay);
      hemi.groundColor.set(dark ? T.hemiGroundNight : T.hemiGroundDay);
      hemi.intensity = dark ? 0.74 : (cyber ? 0.86 : 0.70);
      sun.color.set(dark ? (cyber ? 0x9FD8FF : 0xa9bcff) : T.sunDay);
      sun.intensity = dark ? 0.66 : (cyber ? 0.92 : 1.08);
      sun.position.set(dark ? -40 : -58, dark ? 86 : 92, dark ? 50 : 62);
      fillLight.intensity = dark ? 0.12 : (cyber ? 0.16 : 0.18);
      fillLight.color.set(cyber ? 0x5FD7FF : 0xbfd4ff);
      spotA.intensity = dark ? 1.25 : 0;
      spotB.intensity = dark ? 1.25 : 0;
      spotC.intensity = dark ? 1.15 : 0;
      spotD.intensity = dark ? 1.15 : 0;
      if (cyber) {
        spotA.color.set(0x8FE9FF); spotB.color.set(0xB6F2FF); spotC.color.set(0xFF6B8A); spotD.color.set(0x8FE9FF);
        if (!dark) { spotA.intensity = 0.58; spotB.intensity = 0.58; spotC.intensity = 0.46; spotD.intensity = 0.46; }
      } else {
        spotA.color.set(0xffe2b0); spotB.color.set(0xffe2b0); spotC.color.set(0xffe9c0); spotD.color.set(0xffe9c0);
      }
      lampMat.emissiveIntensity = dark ? 2.6 : (cyber ? 2.0 : 0);
      beamGroup.visible = night;
      standLights.visible = night;
      renderer.toneMappingExposure = dark ? 1.0 : (cyber ? 1.02 : 0.95);
      scene.fog.color.set(dark ? T.fogNight : T.fogDay);
      scene.fog.near = dark ? 160 : (cyber ? 190 : 240);
      scene.fog.far = dark ? 620 : (cyber ? 660 : 700);
      trackMat.color.set(dark ? T.dirtNight : T.dirtDay);
      infield.material.color.set(dark ? T.infieldNight : T.infieldDay);
      ground.material.color.set(dark ? T.groundNight : T.groundDay);
      /* ④ 그랑프리 골드 — 낮에도 황혼 골드 스포트라이트로 화려하게 */
      if (themeIdx === 3 && !dark) { spotA.intensity = 0.30; spotB.intensity = 0.30; lampMat.emissiveIntensity = 0.9; }
      else if (!dark && !cyber) { lampMat.emissiveIntensity = 0; }
    }

    /* 테마 적용 — 색·배너·전광판·인필드 연출·깃발·레일을 한번에 교체 */
    function applyTrackTheme(ti, skipSpriteLoad) {
      var NT = THEMES.length;
      ti = ((ti % NT) + NT) % NT;
      if (ti === themeIdx && themeApplied) return;
      themeApplied = true;
      themeIdx = ti;
      var T = THEMES[ti];
      var isCyber = !!T.cyber;
      /* 🚪 출발 게이트 v53 — 테마(서울 클래식/사이버 스타디움)에 맞춰 게이트 외형 교체 */
      try { if (gateBuiltN) buildGates(gateBuiltN, true); } catch (eG) {}
      /* 테마별 지연 로딩 — 고른 테마의 스프라이트 묶음만 불러온다 (초기 셰이더 예열 호출은 skipSpriteLoad) */
      if (!skipSpriteLoad) {
        if (T.cyber) { try { loadCyberSprites(); } catch (e0) {} }
        else if (T.classic) { try { loadClassicSprites(); } catch (e1) {} }
      }
      for (var k = 0; k < decoGroups.length; k++) if (decoGroups[k]) decoGroups[k].visible = (k === ti);
      railMat.color.set(T.rail);
      railMat.emissive.set(isCyber ? '#0B7E8F' : '#000000'); railMat.emissiveIntensity = isCyber ? 0.5 : 1;
      archMat.color.set(T.arch);
      archMat.emissive.set(isCyber ? '#0A1230' : '#000000'); archMat.emissiveIntensity = isCyber ? 0.6 : 1;
      archGoldMat.color.set(T.archGold);
      archGoldMat.emissive.set(isCyber ? '#8F1B33' : '#000000'); archGoldMat.emissiveIntensity = isCyber ? 0.8 : 1;
      standMat.color.set(T.standA);
      standMatDark.color.set(T.standB);
      roofMat.color.set(T.roof);
      colMat.color.set(T.col);
      stdMat('#F3EFE4', 0.6, 0.0).color.set(T.fascia);
      /* ⚡ 사이버 스타디움 — 젖은 다크 슬레이트 트랙(은은한 반사광) · 네온 조명 */
      trackMat.roughness = isCyber ? 0.33 : 0.96;
      trackMat.metalness = isCyber ? 0.22 : 0.0;
      trackMat.bumpScale = isCyber ? 0.025 : 0.07;
      infield.material.roughness = isCyber ? 0.55 : 1;
      ground.material.roughness = isCyber ? 0.62 : 1;
      lampMat.color.set(isCyber ? '#9FF2FF' : '#fff3cf'); lampMat.emissive.set(isCyber ? '#39D7FF' : '#ffe2a0');
      beamMat.color.set(isCyber ? '#4FD8FF' : '#fff0c8');
      standLightMat.color.set(isCyber ? '#39E6FF' : '#ffe8b0');
      treeTrunkMat.color.set(isCyber ? '#14203A' : '#6B4E35');
      treeLeafMat.color.set(isCyber ? '#0E3448' : '#4E8250');
      treeLeafMat2.color.set(isCyber ? '#0B2A3C' : '#3E6E43');
      if (dustMat.uniforms && dustMat.uniforms.uColor) {
        if (isCyber) dustMat.uniforms.uColor.value.setRGB(0.38, 0.86, 1.0); else dustMat.uniforms.uColor.value.setRGB(0.90, 0.82, 0.68);
      }
      bannerTheme = ti;
      drawBannerTheme(ti);
      scoreThemeLine = T.scoreLine;
      if (scoreboard.userData.drawScore) scoreboard.userData.drawScore(scoreRaceNo || 1);
      themeDirty = true;
      applyTheme(curDark === null ? false : curDark);
    }
    function themeName() { return (THEMES[themeIdx] || THEMES[0]).name; }


    /* ============================================================
       카메라 디렉터 v3 — 4벌 세트 · 2바퀴 · 예시장 · 게이트 클로즈업 · 프리즈
    ============================================================ */
    var cam = { pos: new THREE.Vector3(0, 28, 96), tgt: new THREE.Vector3(0, 1, 20), fov: 46, ready: false };
    var lastShotKey = '';

    function shot(pos, tgt, fov) { return { pos: pos, tgt: tgt, fov: fov }; }
    function mixShot(a, b, k) {
      return {
        pos: [lerp(a.pos[0], b.pos[0], k), lerp(a.pos[1], b.pos[1], k), lerp(a.pos[2], b.pos[2], k)],
        tgt: [lerp(a.tgt[0], b.tgt[0], k), lerp(a.tgt[1], b.tgt[1], k), lerp(a.tgt[2], b.tgt[2], k)],
        fov: lerp(a.fov, b.fov, k)
      };
    }
    function offs(base, f, o, a, b, y) {
      return [base.x + f.x * a + o.x * b, y, base.z + f.z * a + o.z * b];
    }

    /* 예시장 걷기 구간 — 최종 직선(x -62 → -8)을 천천히 */
    var PADDOCK_S = 0.874, PADDOCK_SPAN = 0.116;

    function shotBetting(time) {
      if (narrow) {
        var a = Math.sin(time * 0.14) * 0.22;
        return shot([Math.sin(a) * 44, 12.5, 22 + Math.cos(a) * 44], [0, 1.4, 23], 47);
      }
      var a2 = Math.sin(time * 0.12) * 0.16;
      return shot([Math.sin(a2) * 64, 16.5, 12 + Math.cos(a2) * 64], [0, 1.2, 18], 43);
    }
    /* v53 게이트 전용 FOV 보정 — 최대화(16:9)·좁은 가로 화면에서도 기본 무대(가로 2.45:1)와 같은
       가로 시야가 나오게 세로 FOV 를 넓힌다 (기본 무대·모바일은 변화 0 — 모바일은 뒤의 1.5:1 보정을 그대로 씀) */
    function gateFovFit(f) {
      if (narrow) return f;
      var asp = (camera && camera.aspect) ? camera.aspect : 2.45;
      if (asp >= 2.45) return f;
      var k = Math.min(1.6, 2.45 / asp);
      return 2 * Math.atan(Math.tan(f * Math.PI / 360) * k) * 180 / Math.PI;
    }
    /* 게이트 클로즈업 — 출발 직전 천천히 밀고 들어가는 로우 앵글 (KRA 게이트 전면 · 간판·번호판까지 보이게) */
    function shotGate(k, time) {
      k = clamp(k, 0, 1);
      var sway = Math.sin(time * 1.3) * 0.10;
      if (narrow) {
        return shot([lerp(9.2, 5.9, k), lerp(2.6, 1.82, k), lerp(41.2, 37.9, k)],
          [0.7 + sway, lerp(1.55, 1.78, k), TRACK.R + 0.5], gateFovFit(lerp(54, 40, k)));
      }
      return shot([lerp(11.6, 7.7, k), lerp(2.9, 2.1, k), lerp(43.4, 39.7, k)],
        [0.7 + sway, lerp(1.5, 1.85, k), TRACK.R + 0.6], gateFovFit(lerp(46, 36, k)));
    }
    /* v53 출발 게이트 개방 + 폭발적 출발 — 탕! 직후 문이 열리며 말들이 뛰쳐나오는 장면을
       게이트 클로즈업의 마지막 구도에서 이어받아, 선두보다 8~12m 앞에서 뒤로 물러나며 정면 추적으로 잡는다 */
    var GATE_BURST_SEC = 1.18;
    function shotGateBurst(c, t, time) {
      var k = clamp(t / GATE_BURST_SEC, 0, 1);
      var s = k * k * (3 - 2 * k);                 /* 카메라 확대 */
      var sG = smoothstep(0, 0.30, k);             /* 선두와의 간격은 앞부분에서 빠르게 확보 */
      var sZ = smoothstep(0, 0.28, k);             /* 게이트 대각 → 트랙 중앙 정면으로 이동 */
      var s2 = smoothstep(0, 0.32, k);             /* 시선도 앞부분에서 빠르게 선두 무리로 */
      var sF = smoothstep(0, 0.40, k);             /* 망원 → 와이드 */
      var lead = c.lead || { x: 0, z: TRACK.R };
      var pc = c.packAll || { x: 0, z: TRACK.R };
      var lx = Math.max(0, lead.x);
      var packX = Math.max(0, pc.x * 0.7 + lx * 0.3);
      var sway = Math.sin(time * 1.3) * 0.10;
      if (narrow) {
        return shot([lx + lerp(5.9, 10.5, sG), lerp(1.82, 2.45, s), lerp(37.9, 35.2, sZ)],
          [lerp(0.7 + sway, packX, s2), lerp(1.78, 1.30, s), TRACK.R + 0.2], gateFovFit(lerp(40, 48, sF)));
      }
      return shot([lx + lerp(7.7, 12.5, sG), lerp(2.1, 2.65, s), lerp(39.7, 35.2, sZ)],
        [lerp(0.7 + sway, packX, s2), lerp(1.85, 1.3, s), lerp(TRACK.R + 0.6, TRACK.R + 0.2, s)], gateFovFit(lerp(36, 46, sF)));
    }
    /* 예시장(파독) v4 — 3초마다 1두씩 단독 클로즈업 추적 (해설 `N번 ○○○, ○○○ 기수` 와 동기) */
    function shotPaddockSolo(c, el, narrow2, kw) {
      /* 정측면(트랙 접선과 정확히 90°) — 카메라를 말의 진행 접선에 수직인 바깥 방향에만 둔다.
         레일이 화면 가로와 평행해지고 말의 걸음이 트랙 방향과 100% 일치한다. */
      var s = c.padSubj || c.lead;
      var o = { x: -s.dz, z: s.dx };                   /* 바깥(+z) 방향 = 접선에 수직 */
      var k = clamp(kw != null ? kw : ((((el % 3) + 3) % 3) / 3), 0, 1);   /* 현재 소개 창 안 진행률 (창 길이 가변) */
      var v = ((s.no || 1) - 1) % 3;
      /* [FOV 시작, FOV 끝, 카메라 높이 시작, 높이 끝] — 3가지 거리/렌즈 변주 모두 정측면 */
      var fovA = [27.0, 32.0, 23.0][v], fovB = [24.5, 29.0, 21.0][v];
      var yyA = [1.95, 1.55, 2.35][v], yyB = [1.80, 1.42, 2.20][v];
      var fov = lerp(fovA, fovB, k) + (narrow2 ? 1.0 : 0.0);
      /* 말(헬멧 2.63m) + 머리 위 원형 마번 배지 꼭대기(3.06+0.37=3.43m)까지 상단 12% 여유로 들어오는 세로 반높이 */
      var hh = 2.06 * (narrow2 ? 1.10 : 1.0);
      var ao = hh / Math.tan(fov * Math.PI / 360);
      var yy = lerp(yyA, yyB, k);
      var ty = 3.43 - 0.76 * hh;
      var px = s.x + o.x * ao, pz = s.z + o.z * ao;
      return shot([px, yy, pz], [s.x, ty, s.z], fov);
    }
    /* (v3 예시장 파독 3단 연출 — 참고용 보존) */
    function shotPaddock(c, el, narrow2) {
      var lead = c.padLead || c.lead;
      var pc = c.packAll || c.lead;              /* 10두 무리 중심 */
      var f = c.padFwd || c.fwd, o = c.padOut || c.out;
      if (el < 10) {
        /* ① 바깥 원경 — 줄지어 걷는 10두 + 관중석·결승 아치 배경 */
        var d1 = clamp(el / 10, 0, 1);
        var pos = narrow2 ? [pc.x - 4 + d1 * 9, 4.4, 46.5 - d1 * 2] : [pc.x - 8 + d1 * 12, 5.4, 49.5 - d1 * 3];
        return shot(pos, [pc.x + 3.0, 1.2, pc.z + 0.5], narrow2 ? 50 : 42);
      }
      if (el < 20) {
        /* ② 선두 밀착 트래킹 — 바깥에서 나란히 따라가며 걷는 다리·기수 */
        var d2 = (el - 10) / 10;
        var pos2 = narrow2 ? offs(lead, f, o, 1.4 + d2 * 1.4, 4.6, 1.45) : offs(lead, f, o, 2.2 + d2 * 1.8, 6.6, 1.6);
        return shot(pos2, [lead.x + f.x * 0.5, 1.5, lead.z + f.z * 0.5], narrow2 ? 36 : 31);
      }
      /* ③ 결승 아치 아래 정면 — 다가오는 행렬을 맞이하는 컷 */
      var d3 = (el - 20) / 10;
      var pos3 = narrow2 ? [9.6 - d3 * 1.4, 2.45, 35.8] : [11.4 - d3 * 1.8, 2.6, 36.4];
      return shot(pos3, [pc.x + 2.0, 1.55, pc.z], narrow2 ? 44 : 36);
    }

    /* ---------- 질주 기본 샷 ---------- */
    /* 선두의 현재 트랙 오프셋(±8.3)을 경로 좌표에서 구한다 — 카메라를 선두 '자기 레인' 기준으로 배치하기 위해 */
    function trackOffsetOf(pt, s) {
      var ctr = pathPoint(s || 0, 0);
      var ox = -pt.dz, oz = pt.dx;
      return (pt.x - ctr.x) * ox + (pt.z - ctr.z) * oz;
    }
    function shotSideLow(c, narrow2) {
      /* 바깥 레일 안쪽 띠(off 9.0~9.5)에서 선두보다 살짝 앞서 따라가는 측면 로우 —
         선두가 가장 앞이므로 카메라가 선두 속도로 도망가면 뒤따르는 말들이 카메라 앞으로 들어오지 않는다 */
      var t = c.top3;
      var sL = (c.lead && c.lead.s) || 0;
      var cp = pathPoint(sL + (narrow2 ? 0.007 : 0.010), narrow2 ? 9.0 : 9.5);
      return shot([cp.x, narrow2 ? 1.5 : 1.72, cp.z], [t.x + c.fwd.x * 0.3, 1.45, t.z + c.fwd.z * 0.3], narrow2 ? 33 : 27);
    }
    function shotChase(c, narrow2) {
      /* 후미 추격 — 선두의 '제 레인 바로 뒤'에 바짝 따라붙어 무리를 향해 달린다.
         (구 v4.6 은 선두 레인과 무관하게 바깥 띠 off 9.3 에 고정돼, 안쪽 레인 선두면 카메라가 옆으로 12m 벗어나
          선두가 후미 추격인데도 옆모습으로 보였다) */
      var lead = c.lead;
      var sL = (lead && lead.s) || 0;
      var leadOff = trackOffsetOf(lead, sL);
      var camOff = clamp(leadOff + (narrow2 ? 1.5 : 1.9), -TRACK.HW + 0.7, TRACK.HW - 0.55);
      var cp = pathPoint(sL - (narrow2 ? 0.017 : 0.023), camOff);
      return shot([cp.x, narrow2 ? 2.7 : 3.5, cp.z], [lead.x + c.fwd.x * 6, 1.25, lead.z + c.fwd.z * 6], narrow2 ? 44 : 38);
    }
    function shotWide(c, narrow2) {
      var pc = c.packAll || c.pack;
      return narrow2
        ? shot(offs(pc, c.fwd, c.out, -6, -16, 28), [pc.x + c.fwd.x * 2, 0.4, pc.z + c.fwd.z * 2], 52)
        : shot(offs(pc, c.fwd, c.out, -8, -24, 36), [pc.x + c.fwd.x * 2, 0.4, pc.z + c.fwd.z * 2], 48);
    }
    function shotCornerClose(c, narrow2, time) {
      /* 인필드 안쪽 펜스 밀착 — 선두를 가까이 붙어 따라간다.
         카메라를 안쪽 레일(-(HW+0.55))에서 최소 3.4m 더 안쪽 인필드로 물리고 높이를 올려
         레일·펜스가 화면 앞을 가로막지 않게 한다(구 v4.6 은 펜스 바로 뒤 1.5m 높이에서 레일이 화면 절반을 덮었다) */
      var lead = c.lead;
      var drift = Math.sin((time || 0) * 0.45) * 0.9;
      var ahead = narrow2 ? (1.6 + drift * 0.4) : (2.2 + drift * 0.5);
      var offBase = narrow2 ? -9.6 : -12.0;
      var ctr = pathPoint(lead.s || 0, 0);
      var ox = -lead.dz, oz = lead.dx;                       /* 바깥쪽 법선 */
      var leadOff = (lead.x - ctr.x) * ox + (lead.z - ctr.z) * oz;   /* 선두의 트랙 오프셋(±8.3) */
      var camOff = Math.min(leadOff + offBase, -(TRACK.HW + 0.55 + 3.4));
      var cp = pathPoint((lead.s || 0) + ahead / T_CENTER, camOff);
      return shot([cp.x, narrow2 ? 2.85 : 2.6, cp.z], [lead.x + c.fwd.x * 0.5, 1.45, lead.z + c.fwd.z * 0.5], narrow2 ? 31 : 27);
    }
    function shotStraightZoom(c, narrow2, k) {
      /* 인필드 펜스 안쪽 직선 카메라 — 다가오는 선두를 롱렌즈로 급줌(배경에 관중석·조명탑) */
      var lead = c.lead;
      k = clamp(k, 0, 1);
      var a = narrow2 ? lerp(17, 8.5, k) : lerp(25, 11.5, k);
      var b = narrow2 ? lerp(-9.2, -8.2, k) : lerp(-10.6, -9.8, k);
      var y = narrow2 ? lerp(2.7, 1.35, k) : lerp(3.0, 1.5, k);
      var fov = narrow2 ? lerp(38, 22.5, k) : lerp(35, 20.5, k);
      return shot(offs(lead, c.fwd, c.out, a, b, y), [lead.x + c.fwd.x * 0.7, 1.42, lead.z + c.fwd.z * 0.7], fov);
    }
    function shotAerialHigh(c, narrow2) {
      /* 헬기 부감 — 인필드 상공에서 내려다보는 와이드 */
      var pc = c.packAll || c.pack;
      return narrow2
        ? shot(offs(pc, c.fwd, c.out, -10, -4, 46), [pc.x + c.fwd.x * 1.5, 0.2, pc.z + c.fwd.z * 1.5], 46)
        : shot(offs(pc, c.fwd, c.out, -14, -6, 56), [pc.x + c.fwd.x * 1.5, 0.2, pc.z + c.fwd.z * 1.5], 42);
    }
    function shotFrontLow(c, narrow2) {
      /* 정면 로우 — 선두가 카메라를 향해 돌진 */
      var lead = c.lead;
      return narrow2
        ? shot(offs(lead, c.fwd, c.out, 13, 2.2, 1.35), [lead.x, 1.35, lead.z], 34)
        : shot(offs(lead, c.fwd, c.out, 18, 3.0, 1.5), [lead.x, 1.3, lead.z], 30);
    }

    /* ---------- ① 다각도 TV 중계 — 모든 경주 공통 (2바퀴 · 앞/뒤/옆/위를 고루, 위는 짧은 호흡으로만) ----------
       v4.6 은 경주 번호 4교대(setIdx)마다 카메라 세트가 고정돼 3경주는 대회 내내 헬기 부감뿐이었다 →
       모든 경주가 같은 다각도 일정표를 쓰고, 경주 홀짝으로 두 변주(A/B)만 번갈아 쓴다. */
    var TV_SETS = [
      /* A — 표준 다각도 중계 */
      [[0.000, 'side'], [0.070, 'chase'], [0.170, 'straight'], [0.250, 'corner'],
       [0.345, 'chase'], [0.425, 'wide'], [0.472, 'straight'], [0.560, 'side'],
       [0.640, 'corner'], [0.715, 'chase'], [0.772, 'aerial'], [0.806, 'straight'],
       [0.878, 'side'], [0.930, 'corner']],
      /* B — 후미·측면·정면 순서 변주 */
      [[0.000, 'chase'], [0.082, 'side'], [0.170, 'corner'], [0.250, 'straight'],
       [0.335, 'chase'], [0.412, 'aerial'], [0.452, 'corner'], [0.532, 'side'],
       [0.612, 'straight'], [0.690, 'chase'], [0.758, 'wide'], [0.798, 'corner'],
       [0.880, 'straight'], [0.936, 'side']]
    ];
    var TV_NAMES = { side: '선두 측면 로우', chase: '후미 추격', wide: '전체 조망', corner: '코너 밀착', straight: '직선 줌', aerial: '헬기 부감', front: '정면 로우' };
    var tvVariant = 0;
    function tvSeg(p, variant) {
      var cuts = TV_SETS[(((variant | 0) % TV_SETS.length) + TV_SETS.length) % TV_SETS.length];
      tvVariant = TV_SETS.indexOf(cuts);
      var idx = 0;
      for (var i = 0; i < cuts.length; i++) if (p >= cuts[i][0]) idx = i;
      return { idx: idx, kind: cuts[idx][1], st0: cuts[idx][0], st1: (idx + 1 < cuts.length) ? cuts[idx + 1][0] : 0.984 };
    }
    function tvShot(seg, p, c, narrow2, time) {
      var kind = seg.kind;
      if (kind === 'side') return shotSideLow(c, narrow2);
      if (kind === 'chase') return shotChase(c, narrow2);
      if (kind === 'wide') return shotWide(c, narrow2);
      if (kind === 'aerial') return shotAerialHigh(c, narrow2);
      if (kind === 'corner') return shotCornerClose(c, narrow2, time);
      if (kind === 'front') return shotFrontLow(c, narrow2);
      /* straight — 컷 구간 안에서 급줌 */
      var k = clamp((p - seg.st0) / Math.max(0.02, (seg.st1 - seg.st0) * 0.88), 0, 1);
      return shotStraightZoom(c, narrow2, k);
    }

    function raceShot(st, c, p, narrow2, time, setIdx) {
      var mode = st.camMode || 'auto';
      var tt = p * (st.raceDur || 27);
      /* 결승선 진입(막판 6.5%)부터는 결승선 고정 카메라 — 1·2·3착이 어느 레인에 있든 함께 들어와 나란히 결승선을 통과 */
      if (mode === 'auto' && p >= 0.984) return { s: finishLineShot(narrow2), name: '결승선 고정', key: 'finish-line' };
      if (mode === 'full') return { s: shotWide(c, narrow2), name: '전체 조망', key: 'm:full' };
      if (mode === 'corner') return { s: shotCornerClose(c, narrow2, time), name: '코너 밀착', key: 'm:corner' };
      if (mode === 'straight') {
        var kk = Math.pow(0.5 - 0.5 * Math.cos(((tt % 4.2) / 4.2) * Math.PI * 2), 1.0);
        return { s: shotStraightZoom(c, narrow2, kk), name: '직선 줌', key: 'm:straight' };
      }
      /* ① 다각도 중계 — 모든 경주 공통 일정표(앞·뒤·옆·위 고루, 위는 짧게). 경주마다 A/B 변주만 교대 */
      var seg = tvSeg(p, setIdx % 2);
      return { s: tvShot(seg, p, c, narrow2, time), name: TV_NAMES[seg.kind], key: 'tv:' + tvVariant + ':' + seg.idx };
    }

    /* 결승선 고정 카메라 — 홈스트레이트(+x 진행)의 결승선(x=0 · z=TRACK.R)을 바깥쪽에서 넓게 고정.
       1·2·3착이 어느 레인(±8.3)에 있든 결승선 전후에서 한 프레임에 함께 들어온다. */
    function finishLineShot(narrow2) {
      /* 홈스트레이트(+x 진행) 결승선을 바라보는 정측면 고정 카메라 — 레일·트랙이 화면 가로와 평행
         fx를 결승선보다 살짝 뒤(진행 반대쪽)에 두어 결승 아치 기둥이 1·2·3착 통과 지점을 가리지 않게 했고,
         모든 레인(±8.3)의 1·2·3착이 결승선 전후에서 한 프레임에 들어온다. */
      var fx = narrow2 ? -3.5 : -4.2;       /* 프레임 가로 중심(결승선 살짝 앞 = 진행 방향) */
      var dd = narrow2 ? 20.0 : 21.0;       /* 바깥 거리 (z = TRACK.R + dd) */
      var yy = narrow2 ? 4.9 : 4.8;
      var fov = narrow2 ? 38 : 26;
      return shot([fx, yy, TRACK.R + dd], [fx, 1.5, TRACK.R], fov);
    }
    function stageReplay(c, narrow2, u, frozen) {
      /* 결승 판정 · 프리즈 확정 모두 결승선 고정 카메라 — 1·2·3착 3두가 늘 함께 보인다 */
      return finishLineShot(narrow2);
    }
    function stageResult(c, narrow2) {
      var tg = c.pod;
      var rr = narrow2 ? 9.5 : 12.5;
      return shot(offs(tg, tg.fwd, tg.out, 3.2, rr, narrow2 ? 2.2 : 2.8), [tg.x, 1.3, tg.z], narrow2 ? 36 : 34);
    }

    function getShot(st, c, time, extra) {
      var phase = st.phase || 'betting';
      var p = extra.p;
      /* 검증·테마 쇼케이스용 카메라 오버라이드 (state._showcase 가 있을 때만) */
      if (st._showcase && st._showcase.pos) {
        var sc = st._showcase;
        return { s: shot(sc.pos, sc.tgt, sc.fov || 40), name: sc.name || '테마 쇼케이스', key: 'showcase:' + (sc.id || 0), cut: true };
      }
      if (phase === 'paddock') {
        var el = st.paddockElapsed || 0;
        var pN = (st.field && st.field.length) || 10;
        var pidx = (st.padIdx != null) ? st.padIdx : (Math.floor(el / 3) % pN);
        var kw = (st.padK != null) ? st.padK : (((el % 3) + 3) % 3) / 3;
        return { s: shotPaddockSolo(c, el, narrow, kw), name: '단독 클로즈업 ' + ((c.padSubj && c.padSubj.no) || '') + '번', key: 'pad:' + pidx, cut: true };
      }
      if (phase === 'betting') return { s: shotBetting(time), name: '게이트 대기', key: 'bet', cut: false };
      if (phase === 'gate') {
        var gk = st.gateK != null ? st.gateK : clamp(1 - (st.endsAt - Date.now()) / 5000, 0, 1);
        return { s: shotGate(gk, time), name: '게이트 클로즈업', key: 'gate', cut: false };
      }
      /* v53: 탕! 직후 — 좌·우 문이 동시에 활짝 열리며 말들이 뛰쳐나오는 장면을 게이트 앞에서 추적 */
      if (phase === 'racing' && gateAnimT >= 0 && gateAnimT < GATE_BURST_SEC) {
        return { s: shotGateBurst(c, gateAnimT, time), name: '출발 게이트 개방', key: 'gate-burst', cut: true };
      }
      if (phase === 'replay') {
        var rp = st.replay;
        var u = rp ? clamp((st.replaySimT - rp.tStart) / Math.max(0.001, rp.tEnd - rp.tStart), 0, 1) : 0;
        var frz = !!st.replayFrozen;
        return { s: stageReplay(c, narrow, u, frz), name: frz ? '포토피니시 · 확정' : '포토피니시', key: frz ? 'replay-f' : 'replay', cut: true };
      }
      if (phase === 'result') return { s: stageResult(c, narrow), name: '공식 결과', key: 'result', cut: true };
      var setIdx = ((st.raceNo || 1) - 1) % 4;
      var r = raceShot(st, c, p, narrow, time, setIdx);
      r.cut = true;
      return r;
    }

    /* ---------- 메인 업데이트 ---------- */
    var camName = 'betting';
    var tmpV = new THREE.Vector3();
    var lastDebug = null;
    var lastPlates = [];
    var lastChips = [];
    var lastCyber = [];
    var _dummy = new THREE.Object3D();
    var _npA = new THREE.Vector3(), _npB = new THREE.Vector3();

    /* 이름표 캡슐 — PC 전에만 · 마명만(v59: 번호 원 삭제 — 마번은 헬멧 위 칩 하나만).
       경주 중에는 상위 5두 후보, 결승 리플레이·결과는 1·2·3착 후보, 예시장(v61)은 지금 단독 소개 중인 말 1두.
       화면에 투영한 사각형이 겹치거나 화면 밖으로 나가면 자동으로 생략(겹침 0). */
    function updateNamePlates(st, phase, list, podArr, padFocusIdx) {
      var shown = [];
      var cand = {};
      var showPhase = (phase === 'racing' || phase === 'replay' || phase === 'result' || phase === 'paddock');
      if (!narrow && showPhase) {
        if (phase === 'racing') {
          for (var i = 0; i < list.length && i < 5; i++) cand[list[i].idx] = true;   /* 상위 5두 (밀집하면 겹침 검사에서 3두 안쪽만 남는다) */
        } else if (phase === 'paddock') {
          /* v61 🏟 예시장 — 헬멧 위 원형 번호 칩은 그대로 두고, 그 옆에 마명 캡슐(번호 없음)을 단독 소개 중인 말에 붙인다 */
          if (padFocusIdx != null) cand[padFocusIdx] = true;
        } else {
          for (var p = 0; p < podArr.length && p < 3; p++) cand[podArr[p].idx] = true;   /* 1·2·3착 */
        }
      }
      camera.updateMatrixWorld();
      var rects = [];
      var tanH = Math.tan(camera.fov * Math.PI / 360);
      var PLATE_W = 1.55, PLATE_H = 0.56, GAP = 0.10;   /* PLATE_W·PLATE_H 는 기본값 — 실제 캡슐 폭·높이는 말별 이름 길이에 맞춘 hm.plateRec.worldW/worldH(v59) */
      /* 모든 말의 마번 원형 칩 화면 위치 — 이름표가 다른 말의 마번을 가리지 않게 */
      var chipRects = [];
      for (var hc = 0; hc < horses.length; hc++) {
        var hhm = horses[hc].hm;
        var c0 = hhm.chip.scale.x;
        _npA.set(hhm.root.position.x, hhm.chip.position.y, hhm.root.position.z);
        _npB.copy(_npA).applyMatrix4(camera.matrixWorldInverse);
        var d0 = -_npB.z;
        if (d0 <= 0.5) { chipRects.push(null); continue; }
        _npB.copy(_npA).project(camera);
        var cx0 = (_npB.x * 0.5 + 0.5) * W, cy0 = (-_npB.y * 0.5 + 0.5) * H;
        var rr0 = c0 * ((H / 2) / (tanH * d0)) / 2;
        chipRects.push(rr0 >= 3 ? { x: cx0, y: cy0, r: rr0, hm: hhm, no: horses[hc].e.no } : null);
      }
      lastChips = [];
      for (var cd = 0; cd < chipRects.length; cd++) if (chipRects[cd]) lastChips.push({ no: chipRects[cd].no, x: Math.round(chipRects[cd].x), y: Math.round(chipRects[cd].y), r: Math.round(chipRects[cd].r) });
      for (var h = 0; h < horses.length; h++) {
        var HH = horses[h], hm = HH.hm, e = HH.e;
        if (!hm.plate) continue;
        var rect = null;
        if (cand[e.idx]) {
          var cs = hm.chip.scale.x;
          _npA.set(hm.root.position.x, hm.chip.position.y, hm.root.position.z);
          _npB.copy(_npA).applyMatrix4(camera.matrixWorldInverse);
          var depth = -_npB.z;
          if (depth > 0.5) {
            _npB.copy(_npA).project(camera);
            var sx = (_npB.x * 0.5 + 0.5) * W, sy = (-_npB.y * 0.5 + 0.5) * H;
            var pxw = (H / 2) / (tanH * depth);
            var chipPx = cs * pxw;
            var psc = (phase === 'replay' || phase === 'result') ? 1.4 : 1;   /* 결승 리플레이·결과는 더 선명하게 */
            var baseW = (hm.plateRec && hm.plateRec.worldW) || PLATE_W;
            var baseH = (hm.plateRec && hm.plateRec.worldH) || PLATE_H;
            var pw = baseW * psc * pxw, ph = baseH * psc * pxw;
            if (ph >= 9.5) {
              var gapPx = GAP * pxw;
              /* 오른쪽 우선 → 넘치면 왼쪽 → 그래도 안 되면 반대쪽 재시도 */
              var preferRight = !(sx + chipPx / 2 + gapPx + pw > W - 4);
              var sideOrder = preferRight ? [1, -1] : [-1, 1];
              var top = sy - ph / 2;
              for (var so = 0; so < 2 && !rect; so++) {
                var side = sideOrder[so];
                var left = side > 0 ? (sx + chipPx / 2 + gapPx) : (sx - chipPx / 2 - gapPx - pw);
                if (left < 4 || left + pw > W - 4 || top < 2 || top + ph > H - 2) continue;
                var r = { l: left - 2, t: top - 2, r: left + pw + 2, b: top + ph + 2 };
                var hit = false;
                for (var q = 0; q < rects.length; q++) {
                  var o = rects[q];
                  if (r.l < o.r && r.r > o.l && r.t < o.b && r.b > o.t) { hit = true; break; }
                }
                if (!hit) {
                  for (var cq = 0; cq < chipRects.length; cq++) {
                    var cr = chipRects[cq];
                    if (!cr || cr.hm === hm) continue;
                    if (cr.r < 6) continue;   /* 멀리 있는 작은 마번 점은 피하지 않는다 */
                    var nx = Math.max(r.l, Math.min(cr.x, r.r)), ny = Math.max(r.t, Math.min(cr.y, r.b));
                    if (Math.hypot(cr.x - nx, cr.y - ny) < cr.r + 3) { hit = true; break; }
                  }
                }
                if (hit) continue;
                rects.push(r);
                var off = (chipPx / 2 + gapPx + pw / 2) / pw;
                hm.plate.center.x = side > 0 ? (0.5 - off) : (0.5 + off);
                hm.plate.position.set(0, hm.chip.position.y, 0);
                hm.plate.scale.set(baseW * psc, baseH * psc, 1);
                rect = { no: e.no, name: e.horse.name, l: Math.round(left), t: Math.round(top), r: Math.round(left + pw), b: Math.round(top + ph), side: side };
              }
            }
          }
        }
        hm.plate.visible = !!rect;
        hm.plateOn = !!rect;
        if (rect) shown.push(rect);
      }
      lastPlates = shown;
      return shown;
    }

    /* ---------- 기수 헬멧 + 머리 위 원형 마번 배지 상단 여유 가드 ----------
       화면 안에 보이는 사이버 말의 헬멧 꼭대기와 머리 위 원형 마번 배지(칩)·이름표·착순 배지 꼭대기가
       캔버스 상단에서 11.5% 미만으로 붙으면 카메라 FOV를 필요한 만큼만 넓혀(줌아웃) 상단 여유를 100% 보장한다. */
    var CYBER_HEADROOM = 0.115;
    var lastHeadroom = null;
    var _hrV = new THREE.Vector3();
    function applyCyberHeadroom() {
      camera.updateMatrixWorld();
      camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
      var tanV = Math.tan(camera.fov * Math.PI / 360);
      var aspect = camera.aspect || 1;
      var worst = -1e9, worstNo = 0;
      for (var i = 0; i < horses.length; i++) {
        var hm = horses[i].hm, cy = hm.cyber;
        if (!cy || !cy.mesh.visible) continue;
        if (hm._cyTop) continue;                                /* 고각도 눕힘 모드 — 상단 잘림 개념이 없고, 먼 말의 옆면까지 맞추면 FOV 가 튄다 */
        if (hdrmPhase === 'paddock' && hdrmSubj && hm !== hdrmSubj) continue;   /* 예시장 단독 클로즈업 — 소개 중인 말만 기준 */
        /* 빌보드(스프라이트)는 카메라 평면에 정렬돼 있으므로 꼭대기 NDC = 중심 NDC + 반높이/(깊이·tanV) 로 정확히 계산한다 */
        var items = [
          [cy.mesh.position.y, cy.mesh.scale.y * 0.5]            /* 말+기수 스프라이트(헬멧 꼭대기) */
        ];
        /* 머리 위 원형 마번 배지 — 수직 빌보드(주행·예시장)일 때는 항상 포함해 배지 꼭대기까지 상단 11.5% 여유를 보장한다.
           (고각도 눕힘 모드에서는 배지가 말 옆에 낮게 떠서 화면 끝 먼 말의 배지까지 맞추면 FOV 가 튀므로 제외) */
        if (!hm._cyTop) {
          items.push([hm.chip.position.y, hm.chip.scale.y * 0.5]);
        }
        if (hm.plate && hm.plate.visible) items.push([hm.plate.position.y, hm.plate.scale.y * 0.5]);
        if (hm.badge && hm.badge.visible) items.push([hm.badge.position.y, hm.badge.scale.y * 0.5]);
        for (var it = 0; it < items.length; it++) {
          _hrV.set(hm.root.position.x, items[it][0], hm.root.position.z);
          _hrV.applyMatrix4(camera.matrixWorldInverse);
          var d = -_hrV.z;
          if (d < 0.4) continue;
          var nx = (_hrV.x / d) / (tanV * aspect);
          if (nx < -1.02 || nx > 1.02) continue;         /* 화면 가로 밖 말은 제외 */
          var ny = (_hrV.y / d) / tanV + items[it][1] / (d * tanV);
          if (ny > worst) { worst = ny; worstNo = horses[i].e.no; }
        }
      }
      var limit = 1 - 2 * CYBER_HEADROOM;
      var fovBefore = camera.fov;
      if (worst > limit) {
        var k = worst / limit;
        var nf = 2 * Math.atan(tanV * k) * 180 / Math.PI;
        if (nf > 84) nf = 84;
        camera.fov = nf;
        camera.updateProjectionMatrix();
      }
      var topPct0 = worst > -1e8 ? Math.round((0.5 - worst * 0.5) * 1000) / 10 : null;
      lastHeadroom = {
        topPct: topPct0,
        topPctAfter: topPct0 === null ? null : (worst > limit ? Math.round((0.5 - 0.5 * limit) * 1000) / 10 : topPct0),
        fovBefore: Math.round(fovBefore * 10) / 10, fov: Math.round(camera.fov * 10) / 10, no: worstNo
      };
    }

    function update(dt, time, st) {
      /* 테마 — 앱이 고른 테마(st.trackTheme) 우선, 없으면 경주 번호 로테이션 */
      var wantTheme;
      if (st.trackTheme != null) wantTheme = (((st.trackTheme | 0) % THEMES.length) + THEMES.length) % THEMES.length;
      else wantTheme = ((((st.raceNo || 1) - 1) % THEMES.length) + THEMES.length) % THEMES.length;
      if (wantTheme !== themeIdx) applyTrackTheme(wantTheme);
      applyTheme(st.lighting === 'night');
      var _VT = THEMES[themeIdx] || {};
      var cyberVehicle = (cyber.ready && !!_VT.cyber) || (classicSet.ready && !!_VT.classic);
      var phase = st.phase || 'betting';
      var F = st.field || [];
      var i, e, sim;
      var laps = st.raceLaps || 1;
      var frozen = phase === 'replay' && !!st.replayFrozen;
      var poseDt = frozen ? 0 : dt;
      var pdkEl = st.paddockElapsed || 0;
      var walkBase = PADDOCK_S + clamp(pdkEl / (st.paddockTotal || 30), 0, 1) * PADDOCK_SPAN;

      /* 1) 말 월드 좌표 · 카메라용 목록 */
      var vPrev = st._v3dPrev || (st._v3dPrev = {});
      var phaseChanged = prevPhase !== phase;
      if (phaseChanged) { vPrev = {}; st._v3dPrev = vPrev; }
      /* 0) 출발 게이트 문 열림 애니메이션 — v4.8: 출발(LAUNCH) 전 'gate' 단계에서는 닫힘 유지(st._gateOpenSec=0),
            'racing' 진입(출발과 정확히 같은 순간)부터 0.40초에 걸쳐 열린다 (상태값 연동만 변경 · 렌더 로직 그대로) */
      var gateOpenSec = 0;
      if (phase === 'gate') {
        gateAnimT = 0; gateArmed = false; gateFirstOpenPerf = 0;
        gateOpenSec = (st._gateOpenSec != null) ? Math.max(0, st._gateOpenSec) : 0;
      } else if (phase === 'racing') {
        var gs0 = st.gateSeq;
        if (!gateArmed) {
          gateArmed = true; gateAnimT = 0; gateFirstOpenPerf = 0;
          /* v53: 문 열림 시작을 '탕!' 예약 시각(tLaunchPerf)에 맞춘다 — 첫 프레임이 그 뒤에 그려지면 그만큼 보정 */
          if (gs0 && gs0.tLaunchPerf != null) gateAnimT = Math.max(0, (time * 1000 - gs0.tLaunchPerf) / 1000);
        } else {
          gateAnimT += dt;
          /* v53: 실시간 루프([st._manual] 이 아닐 때)에서는 벽시계로 보정 — 프레임이 느려 dt 가 잘려도
                 문은 탕! 소리와 같은 시각 기준으로 열린다 (검증용 수동 stepFrame 은 dt 누적만) */
          if (!st._manual && gs0 && gs0.tLaunchPerf != null) gateAnimT = Math.max(gateAnimT, (time * 1000 - gs0.tLaunchPerf) / 1000);
        }
        gateOpenSec = gateAnimT;
        if (gateAnimT > 0 && !gateFirstOpenPerf) gateFirstOpenPerf = time * 1000;
      } else { gateAnimT = 0; gateArmed = false; gateFirstOpenPerf = 0; gateOpenSec = 0; }
      var gateOpenK = gateOpenSec > 0 ? clamp(gateOpenSec / GATE_DOOR_OPEN_SEC, 0, 1) : 0;
      var gateAngle = (1 - Math.pow(1 - gateOpenK, 3)) * GATE_DOOR_ANGLE;   /* easeOutCubic → 약 110° */
      for (var gdi = 0; gdi < gateDoors.length; gdi++) gateDoors[gdi].grp.rotation.y = -gateDoors[gdi].sd * gateAngle;
      if (gateLampMat) gateLampMat.color.set((phase === 'racing' || gateOpenSec > 0) ? 0x22C55E : 0xE11D48);
      var gateElapsed = (phase === 'racing') ? gateAnimT : -1;
      var tau = phase === 'racing' ? 0.085 : 0.0;   /* 카메라 스무딩 지연 보정 — kk=12(시상수 0.083s)와 짝을 맞춰 선두가 늘 프레임 가운데에 오게 */
      var list = [];
      for (i = 0; i < F.length; i++) {
        e = F[i];
        var off0 = laneOff(e.no);
        if (phase === 'paddock') {
          var sW = walkBase - (e.idx || 0) * 0.0072;
          var pW = pathPoint(sW, off0), dW = pathDir(sW, off0);
          list.push({ idx: e.idx, no: e.no, s: sW, raceP: sW, x: pW.x, z: pW.z, dx: dW.x, dz: dW.z });
          continue;
        }
        if (phase === 'betting' || phase === 'gate') {
          var pG = pathPoint(0, off0), dG = pathDir(0, off0);
          list.push({ idx: e.idx, no: e.no, s: 0, raceP: 0, x: pG.x, z: pG.z, dx: dG.x, dz: dG.z });
          continue;
        }
        sim = e.sim;
        if (!sim) continue;
        var sRaw = (sim.finished ? 1 + (sim.runout || 0) : sim.pos) * laps;
        var pv = vPrev[e.idx];
        var vel = 0;
        if (pv != null && dt > 0.0001 && phase === 'racing' && !phaseChanged) vel = clamp((sRaw - pv) / dt, 0, 60);
        if (phase === 'replay' || phase === 'result') vel = 0;
        var sp = sRaw + vel * tau;
        var sMod = ((sp % 1) + 1) % 1;
        var pt = pathPoint(sMod, off0), dir = pathDir(sMod, off0);
        vPrev[e.idx] = sRaw;
        list.push({ idx: e.idx, no: e.no, s: sMod, raceP: sim.finished ? 1 + (sim.runout || 0) : sim.pos, x: pt.x, z: pt.z, dx: dir.x, dz: dir.z });
      }
      list.sort(function (a, b) { return (b.raceP != null ? b.raceP : 0) - (a.raceP != null ? a.raceP : 0); });

      function centroid(arr) {
        if (!arr.length) return { x: 0, z: 0 };
        var sx = 0, sz = 0;
        for (var k = 0; k < arr.length; k++) { sx += arr[k].x; sz += arr[k].z; }
        return { x: sx / arr.length, z: sz / arr.length };
      }
      var lead = list[0] || { x: 0, z: TRACK.R, dx: 1, dz: 0, s: 0, raceP: 0 };
      var near = [lead];
      for (i = 1; i < list.length && near.length < 3; i++) {
        var gapL = Math.hypot(list[i].x - lead.x, list[i].z - lead.z);
        if (gapL <= (near.length === 1 ? 9.5 : 14)) near.push(list[i]); else break;
      }
      var packC = centroid(list);
      var ctx = {
        lead: { x: lead.x, z: lead.z, dx: lead.dx, dz: lead.dz, s: lead.s },
        top2: centroid(near.slice(0, 2)),
        top3: centroid(near),
        pack: { x: lead.x * 0.45 + packC.x * 0.55, z: lead.z * 0.45 + packC.z * 0.55 },
        packAll: { x: packC.x, z: packC.z },
        fwd: { x: lead.dx, z: lead.dz },
        out: { x: -lead.dz, z: lead.dx },
        padLead: { x: lead.x, z: lead.z }, padFwd: { x: lead.dx, z: lead.dz }, padOut: { x: -lead.dz, z: lead.dx }
      };
      var byIdx = {};
      for (i = 0; i < list.length; i++) byIdx[list[i].idx] = list[i];
      var podArr = [];
      if (st.replay && st.replay.podium) {
        for (i = 0; i < st.replay.podium.length; i++) { var pe = byIdx[st.replay.podium[i]]; if (pe) podArr.push(pe); }
      }
      if (!podArr.length) podArr = list.slice(0, 3);
      var podC = centroid(podArr);
      var podLead = podArr[0] || lead;
      ctx.pod = { x: podC.x, z: podC.z, fwd: { x: podLead.dx, z: podLead.dz }, out: { x: -podLead.dz, z: podLead.dx } };
      var act = podArr[0] || lead;
      if (phase === 'replay' && st.replay && st.replaySimT != null) {
        for (i = 0; i < st.replay.podium.length; i++) {
          var pai = st.replay.podium[i];
          if (byIdx[pai] && st.replaySimT >= st.replay.times[pai] - 0.06) act = byIdx[pai];
        }
      }
      ctx.podT = { x: act.x, z: act.z };
      /* 1착(포디움 0번) 말 위치 — 프리즈 확정 컷의 구도 기준 */
      var firstP = (st.replay && st.replay.podium && byIdx[st.replay.podium[0]]) || podLead || lead;
      ctx.podFirst = { x: firstP.x, z: firstP.z };
      /* 예시장 단독 클로즈업 대상 — 한 번에 1두(3초 창, app.js 소개 카드·해설과 같은 순서) */
      var padSubj = null;
      if (phase === 'paddock' && list.length) {
        var pWant = (st.padIdx != null) ? (st.padIdx % list.length) : (Math.floor(pdkEl / 3) % list.length);
        for (i = 0; i < list.length; i++) if (list[i].idx === pWant) { padSubj = list[i]; break; }
        if (!padSubj) padSubj = list[0];
      }
      ctx.padSubj = padSubj;
      var raceP = clamp(lead.raceP != null ? lead.raceP : 0, 0, 1.05);

      /* 2) 게이트 · 판정 라인 표시 */
      gates.visible = (phase === 'betting' || phase === 'gate') || (phase === 'racing' && gateElapsed >= 0 && gateElapsed < 1.85);
      finishLineGroup.visible = phase === 'replay';
      if (phase === 'replay') {
        for (i = 0; i < flPulse.length; i++) flPulse[i].opacity = (i < 3 ? 0.78 + 0.2 * Math.sin(time * 9) : 0.22 + 0.08 * Math.sin(time * 6));
      }

      /* 3) 경주마 포즈 · 위치 */
      var replayHiIdx = {};
      if (phase === 'replay' && st.replay) {
        for (i = 0; i < st.replay.podium.length; i++) {
          var pidx = st.replay.podium[i];
          var hi = frozen ? !!(st.rpFlash && st.rpFlash[i]) : (st.replaySimT >= st.replay.times[pidx]);
          if (hi) replayHiIdx[pidx] = true;
        }
      }
      if (prevPhase !== phase) {
        if (phase === 'racing') {
          for (i = 0; i < horses.length; i++) {
            var hmr = horses[i].hm;
            hmr.gait = 0;
            for (var lg = 0; lg < 4; lg++) hmr.legs[lg].prevU = frac(-hmr.legs[lg].off);
          }
        }
      }
      prevPhase = phase;
      var rp = st.replay;
      for (i = 0; i < horses.length; i++) {
        var HH = horses[i], e2 = HH.e, hm = HH.hm;   /* H(캔버스 높이)와 이름 충돌 금지 */
        var off2 = laneOff(e2.no);
        var mode = 'idle', rate = 1, amp = 1;
        var inCornerNow = false;
        var p2, d2;
        if (phase === 'paddock') {
          var sW2 = walkBase - (e2.idx || 0) * 0.0072;
          p2 = pathPoint(sW2, off2); d2 = pathDir(sW2, off2);
          mode = 'walk';
        } else if (phase === 'betting' || phase === 'gate' || !e2.sim) {
          p2 = pathPoint(0, off2); d2 = pathDir(0, off2);
          mode = 'idle';
        } else {
          var sRaw2 = (e2.sim.finished ? 1 + (e2.sim.runout || 0) : e2.sim.pos) * laps;
          var sMod2 = ((sRaw2 % 1) + 1) % 1;
          p2 = pathPoint(sMod2, off2); d2 = pathDir(sMod2, off2);
          inCornerNow = pathInCorner(sMod2);
          if (phase === 'racing') { mode = 'gallop'; rate = e2.sim.finished ? 0.36 : 1; amp = e2.sim.finished ? 0.5 : 1; }
          else if (phase === 'replay') { mode = 'gallop'; rate = frozen ? 0 : (rp ? rp.speed : 0.25); amp = 1; }
          else if (phase === 'result') { mode = 'gallop'; rate = 0.34; amp = 0.5; }
        }
        hm.root.position.set(p2.x, 0, p2.z);
        hm.root.rotation.y = Math.atan2(-d2.z, d2.x);
        hm._cyMode = (mode === 'gallop') ? 'run' : (mode === 'walk' ? 'walk' : 'idle');
        hm._cyDx = d2.x; hm._cyDz = d2.z;
        hm._cyCorner = (mode === 'gallop') && inCornerNow;

        updateHorsePose(hm, poseDt, time, {
          mode: mode, rate: rate, amp: amp,
          selected: (st.selected || []).indexOf(e2.idx) >= 0,
          replayHi: !!replayHiIdx[e2.idx]
        });
        /* ⚡ 사이버 스타디움 — 말·기수는 스프라이트 빌보드로 띄우므로 3D 조립 말 몸통은 숨긴다(마번 칩·이름표·링·배지는 유지) */
        if (cyberVehicle && hm.cyber) hm.chip.position.y = 3.06;
        hm.root.updateMatrixWorld(true);
        if (hm.updateReins) hm.updateReins();

        /* 결승 프리즈 — 1·2·3착 링·배지 순차 등장 */
        var placeK = -1;
        if (phase === 'replay' && st.rpFlash && st.replay && st.replay.podium) {
          for (var pk = 0; pk < 3; pk++) if (st.rpFlash[pk] && st.replay.podium[pk] === e2.idx) placeK = pk;
        }
        if (placeK >= 0) {
          if (hm.ringOn !== placeK) {
            hm.ringOn = placeK;
            hm.ring.visible = true;
            hm.ringMat.color.setHex(PLACE_COLORS[placeK]);
            hm.badge.visible = true;
            hm.badgeMat.map = placeTex[placeK];
            hm.badgeMat.needsUpdate = true;
          }
          var pulse = 1 + 0.06 * Math.sin(time * 9);
          hm.ring.scale.set(pulse, pulse, 1);
          hm.badge.scale.set(1.75, 0.66, 1);
          hm.badge.position.y = 3.62 + 0.05 * Math.sin(time * 4);
        } else if (hm.ringOn !== -1) {
          hm.ringOn = -1;
          hm.ring.visible = false;
          hm.badge.visible = false;
        }

        /* 발굽 타이밍 흙먼지 — 뒷다리 밀어차기 순간 */
        if (mode === 'gallop' && !frozen && (phase === 'racing' || phase === 'replay')) {
          var tt2 = frac(hm.gait / (Math.PI * 2));
          for (var l = 2; l < 4; l++) {
            var L2 = hm.legs[l];
            var u2 = frac(tt2 - L2.off);
            var sf2 = 0.28;
            if (L2.prevU < sf2 && u2 >= sf2) {
              L2.hoof.getWorldPosition(tmpV);
              dustBurst(tmpV, { x: d2.x, z: d2.z }, 6);
            }
            L2.prevU = u2;
          }
        }
      }

      /* 4) 카메라 — 컷 전환은 하드 컷 */
      var res = getShot(st, ctx, time, { p: raceP });
      camName = res.name;
      var want = res.s;
      var camCut = phaseChanged || res.key !== lastShotKey;
      var cut = camCut || (res.cut && phaseChanged);
      lastShotKey = res.key;
      if (cut) cam.ready = false;
      if (phaseChanged) cam.ready = false;
      if (!cam.ready) {
        cam.pos.set(want.pos[0], want.pos[1], want.pos[2]);
        cam.tgt.set(want.tgt[0], want.tgt[1], want.tgt[2]);
        cam.fov = want.fov;
        cam.ready = true;
      } else {
        var kk = 1 - Math.exp(-dt * (phase === 'betting' ? 1.5 : phase === 'paddock' ? 14.0 : phase === 'replay' ? 5.2 : phase === 'result' ? 2.2 : 12.0));
        cam.pos.x += (want.pos[0] - cam.pos.x) * kk;
        cam.pos.y += (want.pos[1] - cam.pos.y) * kk;
        cam.pos.z += (want.pos[2] - cam.pos.z) * kk;
        cam.tgt.x += (want.tgt[0] - cam.tgt.x) * kk;
        cam.tgt.y += (want.tgt[1] - cam.tgt.y) * kk;
        cam.tgt.z += (want.tgt[2] - cam.tgt.z) * kk;
        cam.fov += (want.fov - cam.fov) * kk;
      }
      if (cam.pos.y < 0.75) cam.pos.y = 0.75;
      camera.position.copy(cam.pos);
      if (Math.abs(camera.fov - cam.fov) > 0.005) { camera.fov = cam.fov; camera.updateProjectionMatrix(); }
      camera.lookAt(cam.tgt);

      /* 세로가 긴 최대화(모바일 세로 전체화면 등 aspect<1.5)에서도 가로 화면(1.5:1)과 같은 가로 시야가 나오게
         세로 FOV를 넓혀 말·기수가 가로로 잘리지 않게 한다 (일반 화면은 aspect≥1.5 라 변화 없음) */
      if (camera.aspect < 1.49) {
        var fitFov = 2 * Math.atan(Math.tan(camera.fov * Math.PI / 360) * (1.5 / camera.aspect)) * 180 / Math.PI;
        if (fitFov > camera.fov) { camera.fov = fitFov; camera.updateProjectionMatrix(); }
      }

      /* 4-b) ⚡ 사이버 스타디움 — 말·기수 스프라이트 빌보드 갱신 (카메라 확정 후) */
      hdrmPadIdx = (phase === 'paddock' && st.padIdx != null) ? st.padIdx : -1;
      cyberVehicle = updateCyberBillboards(phase, poseDt, dt, rp ? rp.speed : 0.25, raceP, camCut, laps);
      if (cyberVehicle) applyCyberHeadroom();

      /* 5) 하늘 돔은 카메라를 따라 */
      skyDome.position.set(cam.pos.x, 0, cam.pos.z);

      /* 6) 흙먼지 · 카메라 플래시 · 관중 들썩임 */
      stepDust(poseDt);
      var pr = renderer.getPixelRatio();
      var uSc = (H * pr) / (2 * Math.tan(camera.fov * Math.PI / 360));
      dustMat.uniforms.uScale.value = uSc;
      var fl = 0.012;
      if (phase === 'racing') fl = 0.02 + 0.58 * smoothstep(0.70, 0.97, raceP);
      else if (phase === 'replay') {
        if (frozen) {
          var ft = st.freezeT || 0;
          fl = Math.max(0, 0.95 * Math.exp(-ft * 0.95));
          if (ft >= 1.35) fl = Math.max(fl, 0.85 * Math.max(0, 1 - (ft - 1.35) / 0.5));
        } else fl = 0.22;
      } else if (phase === 'result') fl = 0.008;
      else if (phase === 'gate') fl = 0.06;
      else if (phase === 'paddock') fl = 0.02;
      if (flashMat) {
        flashMat.uniforms.uTime.value = time;
        flashMat.uniforms.uLevel.value = fl;
        flashMat.uniforms.uScale.value = uSc;
      }
      if (crowdMesh && !frozen) {
        var excite = 0.08;
        if (phase === 'racing') excite = 0.10 + 0.78 * smoothstep(0.55, 0.95, raceP) + (raceP > 0.94 ? 0.22 : 0);
        else if (phase === 'replay') excite = frozen ? 0.9 : 0.35;
        else if (phase === 'result') excite = 0.22;
        else if (phase === 'gate') excite = 0.14;
        else if (phase === 'paddock') excite = 0.07;
        var ampC = 0.03 + 0.40 * excite;
        var spdC = 3.4 + 5.2 * excite;
        for (var ci = 0; ci < crowdCount; ci++) {
          var bob = Math.abs(Math.sin(time * spdC * crowdSp[ci] + crowdPh[ci]));
          var sc2 = crowdSc[ci];
          _dummy.position.set(crowdX[ci] + Math.sin(time * 1.6 * crowdSp[ci] + crowdPh[ci]) * 0.06, crowdY[ci] + bob * ampC * (0.4 + 0.6 * sc2), crowdZ[ci]);
          _dummy.scale.set(sc2, sc2, sc2);
          _dummy.updateMatrix();
          crowdMesh.setMatrixAt(ci, _dummy.matrix);
        }
        crowdMesh.instanceMatrix.needsUpdate = true;
      }

      /* 6-b) 이름표 캡슐 (PC 전용 · 주행 상위 5두 / 리플레이·결과 1·2·3착 / 예시장 단독 소개 1두, 겹치면 자동 생략) */
      updateNamePlates(st, phase, list, podArr, ctx.padSubj ? ctx.padSubj.idx : null);

      var ss2Views = 0;
      for (var ssi = 0; ssi < horses.length; ssi++) {
        var ssv = horses[ssi].hm && horses[ssi].hm.cyber && horses[ssi].hm.cyber.views;
        for (var ssk in ssv) if (ssv[ssk].ss === 2) ss2Views++;
      }
      lastDebug = {
        phase: phase, stage: camName, p: Math.round(raceP * 1000) / 1000,
        camMode: st.camMode || 'auto', camSet: themeIdx, lighting: st.lighting || 'day',
        cam: [Math.round(cam.pos.x * 10) / 10, Math.round(cam.pos.y * 10) / 10, Math.round(cam.pos.z * 10) / 10],
        tgt: [Math.round(cam.tgt.x * 10) / 10, Math.round(cam.tgt.y * 10) / 10, Math.round(cam.tgt.z * 10) / 10],
        fov: Math.round(camera.fov * 10) / 10,
        lead: [Math.round(lead.x * 10) / 10, Math.round(lead.z * 10) / 10],
        podT: ctx.podT ? [Math.round(ctx.podT.x * 10) / 10, Math.round(ctx.podT.z * 10) / 10] : null,
        pod: [Math.round(ctx.pod.x * 10) / 10, Math.round(ctx.pod.z * 10) / 10, Math.round(ctx.pod.fwd.x * 100) / 100, Math.round(ctx.pod.fwd.z * 100) / 100],
        dist: Math.round(Math.hypot(cam.pos.x - lead.x, cam.pos.z - lead.z) * 10) / 10,
        calls: renderer.info.render.calls, tris: renderer.info.render.triangles,
        horses: horses.length, finishLine: finishLineGroup.visible, dark: !!curDark, narrow: narrow,
        frozen: frozen, flashLevel: Math.round(fl * 100) / 100, crowd: crowdCount, stages: horses.length,
        theme: themeIdx, themeName: (THEMES[themeIdx] || THEMES[0]).name,
        gateVisible: gates.visible, gateOpen: Math.round(gateOpenK * 100) / 100, gateAngle: Math.round(gateAngle * 100) / 100,
        gateOpenSec: Math.round(gateOpenSec * 1000) / 1000, gateOpenAtPerf: gateFirstOpenPerf ? Math.round(gateFirstOpenPerf * 10) / 10 : 0,
        gateLaunchPerf: (st.gateSeq && st.gateSeq.tLaunchPerf) ? Math.round(st.gateSeq.tLaunchPerf * 10) / 10 : 0,
        gateLeaves: gateDoors.length, gateTheme: gateBuiltCyber ? 'cyber' : 'classic',
        padSubj: ctx.padSubj ? { idx: ctx.padSubj.idx, no: ctx.padSubj.no } : null,
        fieldN: fieldN, plates: lastPlates.slice(), gateN: gateBuiltN, plateChips: lastChips.slice(),
        themeCount: THEMES.length, cyberTheme: !!(THEMES[themeIdx] && THEMES[themeIdx].cyber),
        ss2Views: ss2Views,
        classicTheme: !!(THEMES[themeIdx] && THEMES[themeIdx].classic),
        headroom: lastHeadroom,
        cyberSprite: { loaded: cyber.ready, count: cyber.loaded, failed: !!cyber.failed, active: !!(cyberVehicle && THEMES[themeIdx] && THEMES[themeIdx].cyber), horses: lastCyber },
        classicSprite: { loaded: classicSet.ready, count: classicSet.loaded, failed: !!classicSet.failed, masks: Object.keys(classicSet.mtex || {}).length, active: !!(classicSet.ready && THEMES[themeIdx] && THEMES[themeIdx].classic) }
      };

      renderer.render(scene, camera);
      return lastDebug;
    }

    function resize(w, h, dpr) {
      W = Math.max(1, Math.round(w)); H = Math.max(1, Math.round(h));
      renderer.setPixelRatio(Math.min(dpr || 1, 2));
      renderer.setSize(W, H, false);
      camera.aspect = W / H;
      camera.updateProjectionMatrix();
      narrow = (W / H) < 1.72 || (window.innerWidth <= 768);
      mobile = window.innerWidth <= 768;
    }

    /* 첫 표시 전에 주간·야간 셰이더·텍스처를 모두 컴파일(주야간 첫 전환 때 멈칫함 방지)
       — 이 예열 호출은 스프라이트를 불러오지 않는다(지연 로딩: 고른 테마의 묶음만) */
    try { applyTrackTheme(0, true); } catch (e) {}
    try {
      applyTheme(true);
      renderer.render(scene, camera);
      applyTheme(false);
      renderer.render(scene, camera);
    } catch (e) {}

    /* 폰트 로드 완료 후 텍스트 캔버스 텍스처 다시 그리기 */
    if (document.fonts && document.fonts.ready && document.fonts.ready.then) {
      try {
        document.fonts.ready.then(function () {
          for (var i = 0; i < redrawList.length; i++) { try { redrawList[i](); } catch (e) {} }
          /* v53: 웹폰트 로드 후 게이트 간판(`레드마컵 경주`)·번호판 텍스처를 다시 그린다 */
          try { if (gateBuiltN) buildGates(gateBuiltN, true); } catch (e2) {}
        });
      } catch (e) {}
    }

    return {
      resize: resize,
      setField: setField,
      update: update,
      cameraName: function () { return camName; },
      cameraPos: function () { return [cam.pos.x, cam.pos.y, cam.pos.z, cam.fov]; },
      debug: function () { return lastDebug; },
      info: function () { return { renderer: renderer.info.render, narrow: narrow, mobile: mobile, dark: curDark }; },
      themeName: themeName,
      themeIndex: function () { return themeIdx; },
      themeCount: function () { return THEMES.length; },
      cyberInfo: function () { return { ready: cyber.ready, failed: !!cyber.failed, count: cyber.loaded, active: !!(cyber.ready && THEMES[themeIdx] && THEMES[themeIdx].cyber), horses: lastCyber.slice() }; },
      classicInfo: function () { return { ready: classicSet.ready, loading: !!classicSet.loading, failed: !!classicSet.failed, count: classicSet.loaded, masks: Object.keys(classicSet.mtex || {}).length, active: !!(classicSet.ready && THEMES[themeIdx] && THEMES[themeIdx].classic), horses: lastCyber.slice() }; },
      /* 검증용 — 서울 클래식: 각도 클립별로 실제 drawCyberView 경로(마스크 착색 포함)로 그려 dataURL 반환 */
      classicProof: function (opts) {
        opts = opts || {};
        if (!classicSet.meta) return null;
        var coat = opts.coat || 'bay', no = opts.no || 1, fr = opts.frame || 0;
        var tint = opts.tint || '#1D4ED8';
        var out = { kinds: {}, tint: tint, masks: Object.keys(classicSet.mtex || {}) };
        var list = ['walk'].concat(ANG_KINDS);
        for (var ki = 0; ki < list.length; ki++) {
          var kk = list[ki];
          var cy2 = { coat: coat, views: {} };
          var vv = cyberView(classicSet, cy2, kk);
          if (!vv) { out.kinds[kk] = null; continue; }
          drawCyberView(vv, fr % vv.clip.frames, !!opts.flip, no, coat, tint);
          out.kinds[kk] = { url: vv.cv.toDataURL('image/png'), w: vv.clip.frameW, h: vv.clip.frameH };
          try { vv.mat.dispose(); vv.tex.dispose(); } catch (e) {}
        }
        var rec = makeChipTexture(no, tint, false);
        out.chip = rec.canvas.toDataURL('image/png');
        try { rec.tex.dispose(); } catch (e) {}
        return out;
      },
      /* 검증용: 각도 클립별 마번 합성 결과(실제 drawCyberView 경로 그대로) + 머리 위 배지 텍스처를 dataURL 로 반환 */
      cyberProof: function (opts) {
        opts = opts || {};
        if (!cyber.meta) return null;
        var coat = opts.coat || 'black', no = opts.no || 1, fr = opts.frame || 0;
        var out = { kinds: {}, chip: {} };
        var list = ['walk'].concat(ANG_KINDS);
        for (var ki = 0; ki < list.length; ki++) {
          var kk = list[ki];
          var cy2 = { coat: coat, views: {} };
          var vv = cyberView(cyber, cy2, kk);
          if (!vv) { out.kinds[kk] = null; continue; }
          drawCyberView(vv, fr % vv.clip.frames, false, no, coat);
          out.kinds[kk] = { url: vv.cv.toDataURL('image/png'), w: vv.clip.frameW, h: vv.clip.frameH };
          try { vv.mat.dispose(); vv.tex.dispose(); } catch (e) {}
        }
        var bcol = opts.bodyColor || '#1D4ED8';
        out.chipInk = chipInk(bcol);
        [false, true].forEach(function (hi) {
          var rec = makeChipTexture(no, bcol, hi);
          out.chip[hi ? 'hi' : 'lo'] = rec.canvas.toDataURL('image/png');
          try { rec.tex.dispose(); } catch (e) {}
        });
        return out;
      },
      setTheme: function (i) { applyTrackTheme(i); },
      renderer: renderer,
      scene: scene,
      camera: camera
    };
  }

  window.REDMA_CUP_3D = {
    isSupported: function () {
      try {
        if (!window.THREE) return false;
        var c = document.createElement('canvas');
        return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl') || c.getContext('experimental-webgl')));
      } catch (e) { return false; }
    },
    create: create
  };
})();
