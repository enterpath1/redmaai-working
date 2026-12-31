/* ============================================================================
   🏆 레드겜 7종 공용 '오늘(KST) 종합 랭킹' — games/_shared/daily-ranking.js
   ----------------------------------------------------------------------------
   · 모든 레드겜(01~07)이 이 파일 하나를 <script> 로 불러 같은 위젯·같은 순위를 쓴다.
   · 게임 상단 헤더에 슬림 배지 '🏆 오늘 랭킹' 을 자동 삽입.
       - PC(마우스 호버 가능): 커서를 올리면(mouseenter) / 키보드 focus 시 즉시
         오늘 종합 Top 10 드롭다운 팝오버 표시 (벗어나면 220ms 유예 후 닫힘)
       - 모바일·터치: 탭하면 열림/닫힘 토글
   · 데이터 소스 (가짜 기록 0건 — 실제 기록만):
       1) 기존 Supabase 테이블 public.redma_game_scores →
          RPC public.redma_game_leaderboard(p_date null, p_game null)
          = 오늘(KST) 전 유저 5게임(레드마컵·낱말퍼즐·사다리·레드마리오·질주조각) 합산 TOP 10 + 내 순위
       2) 이 기기 공용 localStorage 'redgame_daily_rank_v1' = 7개 게임 오늘 합산
          (고스톱·슬롯은 기존 DB game_key 제약(5종)에 없어 이 기기 기록으로만 합산·표시)
   · 점수 적립 훅: window.RedgameRank.addScore(gameId, pts, { score })
   · DB 스키마 변경 없음(테이블·RPC 무수정). 오늘 기록이 없으면
     "오늘 첫 기록의 주인공이 되어 보세요!" 만 표시한다.
   ============================================================================ */
(function () {
  'use strict';
  if (window.RedgameRank && window.RedgameRank.__v) return;

  /* ---------------- 상수 ---------------- */
  var SUPA_URL = 'https://ggblsbarjqlquujqvfdw.supabase.co';
  var SUPA_KEY = 'sb_publishable_YtpeEnAt-GVlT-mRHctUHw_PeoYJaAT';
  var AUTH_KEY = 'sb-ggblsbarjqlquujqvfdw-auth-token';
  var LS_KEY = 'redgame_daily_rank_v1';
  var POLL_MS = 60000;
  var CLOSE_MS = 220;

  /* DB(redma_game_scores) game_key allowlist — 서버 RPC와 동일 */
  var SERVER_KEYS = ['blind-race', 'crossword', 'ladder', 'mario', 'jigsaw'];
  /* 게임별 일일 상한 — 서버 RPC 상한과 동일(고스톱·슬롯은 이 기기 합산 상한) */
  var CAPS = {
    'blind-race': 150, crossword: 300, ladder: 150, mario: 150, jigsaw: 150,
    gostop: 150, redmaslot: 150
  };
  var LABELS = {
    'blind-race': '레드마컵 경마', crossword: '경마 낱말퍼즐', ladder: '레드마 사다리',
    mario: '레드마리오', jigsaw: '경마 질주조각', gostop: '레드마 고스톱', redmaslot: '레드마 슬롯'
  };
  /* 기존 DB 테이블에 없는 게임 키(이 기기 기록으로만 합산) */
  var LOCAL_ONLY = ['gostop', 'redmaslot'];

  var scriptEl = document.currentScript || (function () {
    var list = document.querySelectorAll('script[src*="daily-ranking.js"]');
    return list.length ? list[list.length - 1] : null;
  })();
  var BASE = (function () {
    var src = scriptEl && scriptEl.src ? String(scriptEl.src) : '';
    return src.replace(/daily-ranking\.js([?#].*)?$/, '');
  })();

  var GAME_ID = (function () {
    var g = scriptEl && scriptEl.getAttribute ? (scriptEl.getAttribute('data-game') || '') : '';
    if (g) return g;
    var m = String(location.pathname || '').match(/\/games\/([a-z-]+)\//i);
    if (!m) return '';
    var seg = m[1].toLowerCase();
    if (seg === 'redmacup') return 'blind-race';
    if (seg === 'redmaslot') return 'redmaslot';
    if (seg === 'blind-race') return 'blind-race';
    return seg;
  })();

  /* ---------------- 유틸 ---------------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function fmt(n) { return num(n).toLocaleString('ko-KR'); }
  function kstDate() {
    /* KST(UTC+9, 서머타임 없음) 오늘 날짜 YYYY-MM-DD */
    return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  }
  function isEmbedded() { try { return window.parent && window.parent !== window; } catch (e) { return false; } }
  function safeStorageGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function safeStorageSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }

  /* ---------------- 이 기기 오늘 기록 (redgame_daily_rank_v1) ---------------- */
  function blankLocal(date) {
    return { v: 1, date: date, games: {}, updated: 0 };
  }
  function readLocal() {
    var today = kstDate();
    var o = null;
    try { o = JSON.parse(safeStorageGet(LS_KEY) || 'null'); } catch (e) { o = null; }
    if (!o || typeof o !== 'object' || o.v !== 1 || o.date !== today || !o.games || typeof o.games !== 'object') {
      return blankLocal(today);
    }
    return o;
  }
  function writeLocal(o) {
    o.date = kstDate(); o.v = 1; o.updated = Date.now();
    safeStorageSet(LS_KEY, JSON.stringify(o));
  }
  function localTotal(o) {
    var sum = 0, g = (o && o.games) || {};
    for (var k in g) if (Object.prototype.hasOwnProperty.call(g, k)) sum += num(g[k]);
    return sum;
  }
  function localExtra(o) {
    var sum = 0, g = (o && o.games) || {};
    for (var i = 0; i < LOCAL_ONLY.length; i++) sum += num(g[LOCAL_ONLY[i]]);
    return sum;
  }

  /* ---------------- Supabase (읽기: 리더보드 RPC / 단독 실행 시 제출) ---------------- */
  function getAccessToken(allowExpired) {
    var raw = safeStorageGet(AUTH_KEY);
    if (!raw) {
      /* supabase-js 가 큰 세션을 조각내 저장한 경우(.0/.1…) 대응 */
      var joined = '', part = '';
      try {
        for (var i = 0; i < 8; i++) {
          part = safeStorageGet(AUTH_KEY + '.' + i);
          if (part == null) break;
          joined += part;
        }
      } catch (e) {}
      if (!joined) return '';
      raw = joined;
    }
    try {
      var o = JSON.parse(raw);
      var t = o && o.access_token ? String(o.access_token) : '';
      if (!t) return '';
      if (!allowExpired && o.expires_at && num(o.expires_at) * 1000 < Date.now() + 15000) return '';
      return t;
    } catch (e) { return ''; }
  }

  function hasSession() { return !!getAccessToken(true); }

  function fetchLeaderboardFetch() {
    var headers = { 'apikey': SUPA_KEY, 'Content-Type': 'application/json' };
    var token = getAccessToken(false);
    headers['Authorization'] = 'Bearer ' + (token || SUPA_KEY);
    var body = JSON.stringify({ p_date: null, p_game: null });
    return fetch(SUPA_URL + '/rest/v1/rpc/redma_game_leaderboard', { method: 'POST', headers: headers, body: body })
      .then(function (r) { if (!r.ok) throw new Error('http_' + r.status); return r.json(); })
      .then(function (rows) {
        if (!Array.isArray(rows)) throw new Error('bad_payload');
        return { ok: true, rows: rows };
      })
      .catch(function () { return { ok: false, rows: null }; });
  }

  function fetchLeaderboard() {
    /* 허브(부모 창)의 로그인 세션을 그대로 쓰면 만료·갱신이 자동 — 같은 출처일 때만 */
    try {
      if (isEmbedded()) {
        var psb = window.parent.sb;
        if (psb && typeof psb.rpc === 'function') {
          return Promise.resolve(psb.rpc('redma_game_leaderboard', { p_date: null, p_game: null }))
            .then(function (res) {
              if (res && !res.error && Array.isArray(res.data)) return { ok: true, rows: res.data };
              return fetchLeaderboardFetch();
            })
            .catch(function () { return fetchLeaderboardFetch(); });
        }
      }
    } catch (e) {}
    return fetchLeaderboardFetch();
  }

  /* 단독 실행(허브 iframe 밖)일 때만 모듈이 직접 제출.
     허브 안에서는 각 게임의 기존 postMessage('rg-score') → 허브가 제출하므로 중복 제출 금지! */
  function submitDirect(gameId, score, points) {
    var token = getAccessToken(false);
    if (!token) return Promise.resolve({ ok: false, reason: 'not_authenticated' });
    var sc = Math.max(0, Math.min(1000000, Math.floor(num(score))));
    var pt = Math.max(0, Math.min(300, Math.floor(num(points))));
    if (pt <= 0) return Promise.resolve({ ok: false, reason: 'zero_points' });
    return fetch(SUPA_URL + '/rest/v1/rpc/redma_submit_game_score', {
      method: 'POST',
      headers: { 'apikey': SUPA_KEY, 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_game_key: gameId, p_score: sc, p_points: pt })
    }).then(function (r) {
      if (!r.ok) return { ok: false, reason: 'http_' + r.status };
      return r.json().then(function (j) { return { ok: true, result: j }; });
    }).catch(function () { return { ok: false, reason: 'network' }; });
  }

  function relayToParent(gameId, score, points) {
    try {
      if (!isEmbedded()) return;
      window.parent.postMessage({
        source: 'redgame-daily-rank', type: 'rg-score', game: gameId,
        score: Math.max(0, Math.floor(num(score))),
        points: Math.max(0, Math.floor(num(points)))
      }, '*');
    } catch (e) {}
  }

  /* ---------------- 점수 적립 훅 ---------------- */
  function addScore(gameId, pts, opts) {
    opts = opts || {};
    gameId = String(gameId || GAME_ID || '');
    if (!gameId) return null;
    pts = Math.max(0, Math.floor(num(pts)));

    var db = readLocal();
    var cap = CAPS[gameId] || 150;
    var already = num(db.games[gameId]);
    var award = Math.min(pts, Math.max(0, cap - already));
    if (award > 0) {
      db.games[gameId] = already + award;
      writeLocal(db);
    }
    /* 열려 있는 팝오버·내 기록 즉시 갱신 */
    if (state.open) render();

    /* 서버 제출 — 허브 안에서는 기존 rg-score 흐름(게임→허브 RPC)에 맡긴다(중복 금지).
       relay:true 는 기존 rg-score 를 보내지 않는 게임(예: 레드마컵)만 사용. */
    if (SERVER_KEYS.indexOf(gameId) !== -1 && !opts.noServer && pts > 0) {
      if (isEmbedded()) {
        if (opts.relay) relayToParent(gameId, opts.score != null ? opts.score : pts, pts);
      } else {
        submitDirect(gameId, opts.score != null ? opts.score : pts, pts).then(function (r) {
          if (r && r.ok && state.open) refresh(true);
        });
      }
    }
    return { game: gameId, requested: pts, added: award, todayTotal: localTotal(db) };
  }

  /* ---------------- DOM: CSS · 위젯 삽입 ---------------- */
  function ensureCss() {
    if (document.querySelector('link[data-rgrk-css]')) return;
    var href = (BASE || '../_shared/') + 'daily-ranking.css?v=1';
    if (document.querySelector('link[href*="daily-ranking.css"]')) return;
    var l = document.createElement('link');
    l.rel = 'stylesheet'; l.href = href; l.setAttribute('data-rgrk-css', '1');
    (document.head || document.documentElement).appendChild(l);
  }

  var root = null, btn = null, pop = null, bodyEl = null, footEl = null, dateEl = null;

  function buildWidget() {
    if (root) return true;
    var header = document.querySelector('header.topbar') || document.querySelector('.topbar') || document.querySelector('header');
    if (!header) return false;

    root = document.createElement('div');
    root.className = 'rgrk';
    root.id = 'rgrkRoot';
    root.setAttribute('data-game', GAME_ID);
    root.innerHTML =
      '<button type="button" class="rgrk-btn" id="rgrkBtn" aria-haspopup="dialog" aria-expanded="false" aria-controls="rgrkPop" title="오늘의 레드겜 종합 랭킹 — 커서를 올리면 TOP 10이 열립니다">' +
        '<span class="rgrk-ico" aria-hidden="true">🏆</span>' +
        '<span class="rgrk-lbl"><span class="rgrk-lbl-full">오늘 랭킹</span><span class="rgrk-lbl-short">랭킹</span></span>' +
        '<span class="rgrk-caret" aria-hidden="true">▼</span>' +
      '</button>';

    /* 배치: 헤더 우측 도구 묶음(.tb-right · .top-actions) 첫 자리 → 없으면 헤더 끝 */
    var group = header.querySelector('.tb-right') || header.querySelector('.top-actions');
    if (group) group.insertBefore(root, group.firstChild);
    else header.appendChild(root);

    btn = root.querySelector('.rgrk-btn');

    pop = document.createElement('div');
    pop.className = 'rgrk-pop';
    pop.id = 'rgrkPop';
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', '오늘의 레드겜 종합 랭킹');
    pop.hidden = true;
    pop.innerHTML =
      '<div class="rgrk-head">' +
        '<div class="rgrk-head-l">' +
          '<span class="rgrk-kicker">RED GAME · DAILY RANKING</span>' +
          '<span class="rgrk-title">🏆 오늘의 레드겜 랭킹</span>' +
          '<span class="rgrk-date"><span id="rgrkDate">' + kstDate() + ' (오늘)</span> · 7개 게임 통합</span>' +
        '</div>' +
        '<span class="rgrk-live" aria-hidden="true">LIVE</span>' +
      '</div>' +
      '<div class="rgrk-body" id="rgrkBody"></div>' +
      '<div class="rgrk-foot" id="rgrkFoot"></div>';
    document.body.appendChild(pop);
    bodyEl = pop.querySelector('#rgrkBody');
    footEl = pop.querySelector('#rgrkFoot');
    dateEl = pop.querySelector('#rgrkDate');
    bindEvents();
    return true;
  }

  /* ---------------- 상태 · 렌더링 ---------------- */
  var state = {
    open: false, pinned: false, mode: null, hovered: false,
    closeTimer: null, rows: null, loadedAt: 0, loading: false, seq: 0
  };

  function rankCell(n) {
    n = num(n);
    if (n === 1) return '🥇';
    if (n === 2) return '🥈';
    if (n === 3) return '🥉';
    return String(n);
  }
  function tableHtml(list) {
    var html = '<div class="rgrk-thead" aria-hidden="true"><span>순위</span><span>닉네임</span><span>포인트</span><span>판수</span></div>';
    for (var i = 0; i < list.length; i++) {
      var r = list[i], rk = num(r.rank), me = r.is_me === true;
      html += '<div class="rgrk-row' + (me ? ' is-me' : '') + '">' +
        '<span class="rgrk-rank' + (rk <= 3 ? ' medal' : '') + '" aria-label="' + rk + '위">' + rankCell(rk) + '</span>' +
        '<span class="rgrk-name"><span class="rgrk-name-t">' + esc(r.display_name || '회원***') + '</span>' +
          (me ? '<span class="rgrk-me-tag">나</span>' : '') + '</span>' +
        '<span class="rgrk-pts">+' + fmt(r.total_points) + 'P</span>' +
        '<span class="rgrk-plays">' + fmt(r.plays) + '판</span>' +
      '</div>';
    }
    return html;
  }
  function emptyHtml() {
    return '<div class="rgrk-empty">' +
      '<div class="rgrk-empty-ico" aria-hidden="true">🏆</div>' +
      '<b>오늘 첫 기록의 주인공이 되어 보세요!</b>' +
      '<span>오늘은 아직 올라온 기록이 없어요.<br>게임을 마치면 오늘의 순위에 올라갑니다.</span>' +
    '</div>';
  }
  function footHtml(rows) {
    var local = readLocal();
    var extra = localExtra(local);
    var ltot = localTotal(local);
    var me = null;
    if (rows) for (var i = 0; i < rows.length; i++) if (rows[i] && rows[i].is_me === true) { me = rows[i]; break; }
    var html = '';
    if (me) {
      html += '<div class="rgrk-me is-me">' +
        '<span class="rgrk-me-l">내 순위</span>' +
        '<span><b>' + num(me.rank) + '위</b></span>' +
        '<span class="rgrk-me-pts">+' + fmt(me.total_points) + 'P</span>' +
        '<span>' + fmt(me.plays) + '판</span>' +
      '</div>';
    } else if (ltot > 0) {
      html += '<div class="rgrk-me">' +
        '<span class="rgrk-me-l">내 오늘 기록</span>' +
        '<span><b>+' + fmt(ltot) + 'P</b> · 이 기기</span>' +
      '</div>';
    } else {
      html += '<div class="rgrk-me guest">' +
        '<span class="rgrk-me-l">내 순위</span>' +
        '<span>로그인하고 게임을 마치면 내 순위가 표시돼요</span>' +
      '</div>';
    }
    if (extra > 0) {
      html += '<div class="rgrk-extra">고스톱·슬롯 오늘 <b>+' + fmt(extra) + 'P</b> · 이 기기 기록 (서버 순위 반영은 준비 중)</div>';
    }
    return html;
  }

  function render() {
    if (!pop) return;
    if (dateEl) dateEl.textContent = kstDate() + ' (오늘)';
    var rows = state.rows;
    if (rows == null) {
      bodyEl.innerHTML = '<div class="rgrk-loading">' + (state.loading ? '오늘 순위를 불러오는 중…' : '순위를 불러오지 못했어요. 잠시 후 다시 열어 주세요.') + '</div>';
      footEl.innerHTML = footHtml(null);
      return;
    }
    var top = rows.filter(function (r) { return num(r.rank) >= 1 && num(r.rank) <= 10; })
      .sort(function (a, b) { return num(a.rank) - num(b.rank); });
    bodyEl.innerHTML = top.length ? tableHtml(top) : emptyHtml();
    footEl.innerHTML = footHtml(rows);
    positionPop();
  }

  function refresh(force) {
    if (state.loading && !force) return;
    if (!force && state.loadedAt && Date.now() - state.loadedAt < 8000) return;
    state.loading = true;
    var seq = ++state.seq;
    if (state.open && state.rows == null) render();
    fetchLeaderboard().then(function (res) {
      if (seq !== state.seq) return;
      state.loading = false;
      if (res && res.ok) {
        state.rows = res.rows;
        state.loadedAt = Date.now();
      } else if (!state.rows) {
        state.rows = null;
      }
      if (state.open) render(); else if (pop) { dateEl.textContent = kstDate() + ' (오늘)'; }
    });
  }

  /* ---------------- 위치 · 열기/닫기 ---------------- */
  function positionPop() {
    if (!pop || pop.hidden || !btn) return;
    var r = btn.getBoundingClientRect();
    var vw = window.innerWidth || document.documentElement.clientWidth;
    var vh = window.innerHeight || document.documentElement.clientHeight;
    pop.style.left = '0px'; pop.style.top = '0px'; pop.style.bottom = 'auto'; pop.style.maxHeight = '';
    var pw = pop.offsetWidth || 396;
    var left = Math.round(r.right - pw);
    if (left < 8) left = 8;
    if (left + pw > vw - 8) left = Math.max(8, vw - 8 - pw);
    var top = Math.round(r.bottom + 8);
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';
    var below = vh - top - 8;
    if (below < 210) {
      var above = Math.round(r.top - 8 - 8);
      if (above > below) {
        pop.style.top = 'auto';
        pop.style.bottom = Math.round(vh - r.top + 8) + 'px';
        pop.style.maxHeight = Math.max(180, Math.min(vh - 16, above)) + 'px';
        return;
      }
    }
    pop.style.maxHeight = Math.max(180, Math.min(vh - 16, below)) + 'px';
  }

  function clearClose() { if (state.closeTimer) { clearTimeout(state.closeTimer); state.closeTimer = null; } }
  function openPop(mode) {
    if (!root || !pop) return;
    clearClose();
    if (state.open) return;
    state.open = true; state.mode = mode || 'hover';
    btn.setAttribute('aria-expanded', 'true');
    root.classList.add('is-open');
    pop.hidden = false;
    render();
    positionPop();
    refresh(false);
  }
  function closePop() {
    clearClose();
    if (!state.open) return;
    state.open = false; state.pinned = false; state.mode = null;
    btn.setAttribute('aria-expanded', 'false');
    root.classList.remove('is-open');
    if (pop) { pop.hidden = true; pop.style.maxHeight = ''; }
  }
  function scheduleClose() {
    clearClose();
    state.closeTimer = setTimeout(function () { state.closeTimer = null; if (!state.pinned) closePop(); }, CLOSE_MS);
  }
  function canHover() {
    try { return !!(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches); } catch (e) { return false; }
  }

  function bindEvents() {
    root.addEventListener('mouseenter', function () {
      if (!canHover()) return;
      state.hovered = true; clearClose();
      if (!state.open) openPop('hover');
    });
    root.addEventListener('mouseleave', function () {
      if (!canHover()) return;
      state.hovered = false;
      if (state.open) scheduleClose();
    });
    pop.addEventListener('mouseenter', function () { if (canHover()) clearClose(); });
    pop.addEventListener('mouseleave', function () { if (canHover() && state.open) scheduleClose(); });

    btn.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      if (state.open) {
        if (state.pinned || !canHover()) { closePop(); return; }
        state.pinned = true;      /* 호버로 열려 있으면 클릭은 고정 */
        return;
      }
      state.pinned = true;
      openPop('click');
    });
    btn.addEventListener('focus', function () {
      try { if (btn.matches(':focus-visible') && !state.open) openPop('focus'); } catch (e) {}
    });
    root.addEventListener('focusout', function (e) {
      var to = e.relatedTarget;
      if (to && (root.contains(to) || (pop && pop.contains(to)))) return;
      if (!state.hovered) closePop();
    });
    document.addEventListener('pointerdown', function (e) {
      if (!state.open) return;
      var t = e.target;
      if (root && root.contains(t)) return;
      if (pop && pop.contains(t)) return;
      closePop();
    }, true);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' || e.key === 'Esc') { if (state.open) closePop(); }
    });
    window.addEventListener('resize', function () { if (state.open) positionPop(); });
    window.addEventListener('scroll', function () { if (state.open) positionPop(); }, true);
    window.addEventListener('storage', function (e) {
      if (e && e.key === LS_KEY && state.open) render();
    });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && state.open) refresh(true);
    });
    setInterval(function () {
      if (state.open && document.visibilityState !== 'hidden') refresh(true);
    }, POLL_MS);
  }

  /* ---------------- 부트 ---------------- */
  function boot() {
    if (!document.body) return;
    ensureCss();
    if (!buildWidget()) {
      /* 헤더가 아직 없으면 잠깐 기다렸다 다시 시도(동적 헤더 대비) */
      var tries = 0;
      var t = setInterval(function () {
        if (buildWidget() || ++tries > 40) clearInterval(t);
      }, 150);
    }
  }

  window.RedgameRank = {
    __v: '1.0.0',
    gameId: GAME_ID,
    addScore: addScore,
    refresh: function () { refresh(true); },
    open: function () { state.pinned = true; openPop('api'); },
    close: closePop,
    getTodayDate: kstDate,
    getLocalToday: function () { return readLocal(); },
    readLeaderboard: fetchLeaderboard
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
