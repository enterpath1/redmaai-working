/* ============================================================
   📜 레드마 AI · 게임 로그 (W 어드민) — 독립 모듈 JS (v1)
   파일: assets/game-logs-admin.js · assets/game-logs-admin.css

   ■ 구조
     · 이 파일 하나가 어드민 좌측 메뉴 버튼(#gameLogsBtn) · 탭 섹션(#atab-16) ·
       스타일 링크를 스스로 확인하고 없으면 만든다(기존 코드 의존 0).
     · 실DB(redma_game_logs · admin_list_game_logs RPC)가 있으면 자동으로 실DB 모드,
       아직 없으면(game_logs_v1.sql 실행 전) "game_logs_v1.sql 실행 전 — 실행 즉시
       실DB 실시간 조회 시작" 배너 모드를 표시한다(없는 테이블을 조회하지 않아 콘솔 에러 0).
     · 기록(INSERT)은 public.log_game_round(...) RPC · 조회는 public.admin_list_game_logs(...) RPC.
       조회는 관리자만 가능하고, 로그는 불변(수정·삭제 UI 없음).
     · 상단 요약 4장(오늘 총 판수 · 총 베팅 · 총 지급 · 순손익(하우스)) ·
       필터(게임 · 결과 · 유저 · 날짜 범위) · 조회 · CSV 내려받기 ·
       행 클릭 → 상세 증거 모달(베팅 내역 · 실제 결과 · 잔액 변화 식 · 복사).

   ■ 오리지날(redmaai.com) 이관 방법 (기존 경마/결제/로그인 코드 수정 0)
     1) assets/game-logs-admin.js · assets/game-logs-admin.css 복사
     2) index.html 의 </head> 앞에 아래 한 줄:
          <link rel="stylesheet" href="assets/game-logs-admin.css?v=1">
        </body> 앞에 아래 한 줄:
          <script src="assets/game-logs-admin.js?v=1"></script>
     3) switchAdminTab(n) 끝에 한 줄:
          if(n === 16 && window.GameLogsAdmin) GameLogsAdmin.onOpen();
        + openAdmin/switchAdminTab 의 탭 상한 Math.min(15, …) → Math.min(16, …)
     · 환경(env)은 호스트로 자동 판별: redmaai.com → 'prod' / 그 외(working) → 'working'
   ============================================================ */
(function () {
  'use strict';
  if (window.GameLogsAdmin && window.GameLogsAdmin.version) return; // 중복 로드 방지

  var VERSION = '1.0.0';
  var TAB_NO = 16;
  var CSS_HREF = 'assets/game-logs-admin.css?v=1';
  var ENV = /(^|\.)redmaai\.com$/i.test(location.hostname) ? 'prod' : 'working';
  var LIST_LIMIT = 500;
  var CSV_LIMIT = 5000;

  var GAMES = [
    { key: 'all', label: '전체' },
    { key: 'baccarat', label: '바카라' },
    { key: 'slot', label: '슬롯' },
    { key: 'redmacup', label: '레드마컵' },
    { key: 'gostop', label: '고스톱' }
  ];
  var GAME_LABEL = { baccarat: '바카라', slot: '슬롯', redmacup: '레드마컵', gostop: '고스톱' };
  var OUTCOMES = ['WIN', 'LOSE', 'PUSH', 'TIE', 'JACKPOT'];
  var ENV_LABEL = { working: '테스트', prod: '운영' };
  var RESULT_KEY_LABEL = {
    playerCards: '플레이어 카드', bankerCards: '뱅커 카드', winner: '승자',
    note: '메모', playerTotal: '플레이어 합', bankerTotal: '뱅커 합',
    reels: '릴', symbols: '심볼', lines: '라인', line: '라인',
    rank: '순위', horse: '경주마', horses: '경주마', race: '경주',
    multiplier: '배수', jackpot: '잭팟', round: '라운드', ref: '참조'
  };

  var state = {
    mounted: false,
    started: false,
    loading: false,
    mode: 'checking',        // checking | waiting | live | error
    errorText: '',
    game: 'all',
    outcome: 'all',
    user: '',
    from: '',
    to: '',
    rows: [],
    summary: null,
    totalCount: 0,
    rangeLabel: '',
    modal: null,             // row object
    modalErr: '',
    loadSeq: 0,
    toastTimer: null
  };

  /* ---------------- 공통 유틸 ---------------- */
  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function escAttr(v) { return esc(v); }
  function fmt(n) {
    var x = Math.round(Number(n) || 0);
    try { return x.toLocaleString('ko-KR'); } catch (e) { return String(x); }
  }
  function fmtSigned(n) {
    var x = Math.round(Number(n) || 0);
    if (x > 0) return '+' + fmt(x);
    if (x < 0) return '−' + fmt(Math.abs(x));
    return '0';
  }
  function kstParts(d) {
    var parts = new Intl.DateTimeFormat('ko-KR', {
      timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
    }).formatToParts(d);
    var o = {};
    parts.forEach(function (p) { o[p.type] = p.value; });
    return o;
  }
  function fmtDateTime(iso) {
    if (!iso) return '-';
    var d = iso instanceof Date ? iso : new Date(iso);
    if (isNaN(d.getTime())) return '-';
    try {
      var o = kstParts(d);
      return o.year + '.' + o.month + '.' + o.day + ' ' + o.hour + ':' + o.minute + ':' + o.second;
    } catch (e) {
      return d.toISOString().slice(0, 19).replace('T', ' ');
    }
  }
  function fmtDateTimeCsv(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    try {
      var o = kstParts(d);
      return o.year + '-' + o.month + '-' + o.day + ' ' + o.hour + ':' + o.minute + ':' + o.second;
    } catch (e) { return d.toISOString(); }
  }
  function todayKstStr() {
    var o = kstParts(new Date());
    return o.year + '-' + o.month + '-' + o.day;
  }
  function isoFromDate(s) {
    if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
    var d = new Date(s + 'T00:00:00+09:00');
    return isNaN(d.getTime()) ? null : d.toISOString();
  }
  function isoToDateExclusive(s) {
    if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
    var d = new Date(s + 'T00:00:00+09:00');
    if (isNaN(d.getTime())) return null;
    return new Date(d.getTime() + 86400000).toISOString();
  }
  function rangeLabel() {
    var today = todayKstStr();
    var f = state.from || '', t = state.to || '';
    var fd = f ? f.replace(/-/g, '.') : '';
    var td = t ? t.replace(/-/g, '.') : '';
    if (f && t) {
      if (f === today && t === today) return '오늘 (' + fd + ' KST)';
      return fd + ' ~ ' + td + ' (KST)';
    }
    if (f) return fd + ' 이후 (KST)';
    if (t) return td + ' 까지 (KST)';
    return '전체 기간 (KST)';
  }
  function getClient() {
    if (window.sb) return window.sb;
    try { if (typeof sb !== 'undefined' && sb) return sb; } catch (e) {}
    return null;
  }
  function isAdmin() {
    var S = window.SUPA;
    if (!S) return false;
    if (S.isAdmin) return true;
    return !!(S.profile && S.profile.role === 'admin');
  }
  function isMissingObject(err) {
    if (!err) return false;
    var code = String(err.code || '');
    var s = String(err.message || '') + ' ' + String(err.hint || '') + ' ' + String(err.details || '');
    return code === 'PGRST202' || code === 'PGRST205' || code === '42P01' || code === '42883' ||
      /Could not find the (table|function)|does not exist|schema cache/i.test(s);
  }
  function friendlyError(e) {
    var raw = '';
    if (e) {
      raw = String(e.message || e.msg || e.details || e.hint || e);
      if (e.code) raw += ' ' + e.code;
    }
    var map = [
      ['not_authenticated', '로그인이 만료되었습니다. 다시 로그인해 주세요.'],
      ['admin_only', '관리자만 게임 로그를 조회할 수 있습니다.'],
      ['invalid_env', '허용되지 않는 환경 값입니다.'],
      ['invalid_outcome', '허용되지 않는 결과 값입니다.'],
      ['PGRST202', '게임 로그 조회 RPC(admin_list_game_logs)가 아직 설치되지 않았습니다. supabase/game_logs_v1.sql을 실행해 주세요.'],
      ['admin_list_game_logs', '게임 로그 조회 RPC(admin_list_game_logs)를 찾을 수 없습니다. supabase/game_logs_v1.sql을 실행해 주세요.'],
      ['PGRST205', '게임 로그 테이블이 아직 없습니다. supabase/game_logs_v1.sql을 실행해 주세요.'],
      ['Failed to fetch', '서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.'],
      ['not_connected', '서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.']
    ];
    for (var i = 0; i < map.length; i++) {
      if (raw.indexOf(map[i][0]) >= 0) return map[i][1];
    }
    return raw.length > 200 ? raw.slice(0, 200) : (raw || '처리하지 못했습니다.');
  }
  function emptySummary() {
    return { rounds: 0, bet_total: 0, payout_total: 0, net_delta: 0, house_net: 0 };
  }
  function normalizeSummary(s, rows) {
    var out = emptySummary();
    if (s && typeof s === 'object') {
      out.rounds = Number(s.rounds) || 0;
      out.bet_total = Number(s.bet_total) || 0;
      out.payout_total = Number(s.payout_total) || 0;
      out.net_delta = Number(s.net_delta) || 0;
      out.house_net = (s.house_net != null) ? (Number(s.house_net) || 0) : (out.bet_total - out.payout_total);
      return out;
    }
    (rows || []).forEach(function (r) {
      out.rounds += 1;
      out.bet_total += Number(r.bet_total) || 0;
      out.payout_total += Number(r.payout_total) || 0;
      out.net_delta += Number(r.net_delta) || 0;
    });
    out.house_net = out.bet_total - out.payout_total;
    return out;
  }
  function gameLabel(g) {
    var k = String(g || '').toLowerCase();
    return GAME_LABEL[k] || (g ? String(g) : '-');
  }
  function gameClass(g) {
    var k = String(g || '').toLowerCase();
    return (k === 'baccarat' || k === 'slot' || k === 'redmacup' || k === 'gostop') ? k : 'etc';
  }
  function outcomeClass(o) {
    var k = String(o || 'INFO').toLowerCase();
    return (k === 'win' || k === 'lose' || k === 'push' || k === 'tie' || k === 'jackpot') ? k : 'info';
  }
  function outcomeBadge(o, big) {
    var raw = String(o || 'INFO').toUpperCase();
    var k = outcomeClass(raw);
    return '<span class="gl-oc is-' + k + (big ? ' is-big' : '') + '">' + esc(raw) + '</span>';
  }
  function netClass(n) {
    var x = Number(n) || 0;
    return x > 0 ? 'is-plus' : (x < 0 ? 'is-minus' : 'is-zero');
  }
  function prettyJson(v) {
    try { return JSON.stringify(v == null ? {} : v, null, 2); } catch (e) { return String(v); }
  }
  function isEmptyObj(v) {
    if (v == null) return true;
    if (Array.isArray(v)) return v.length === 0;
    if (typeof v === 'object') return Object.keys(v).length === 0;
    return false;
  }

  /* ---------------- 마운트 (버튼 · 섹션 · CSS 자동 보장) ---------------- */
  var SKELETON = [
    '<div class="gl-wrap" id="gameLogsRoot">',
    '  <div class="a-head gl-head">',
    '    <div>',
    '      <h2 id="gameLogsTitle">📜 게임 로그</h2>',
    '      <p>바카라 · 슬롯 · 레드마컵 · 고스톱 — <b>전 게임 통합 판 기록</b> · 베팅·결과·전/후 잔액 증거 (불변 · 수정·삭제 불가)</p>',
    '    </div>',
    '    <div class="a-head-actions">',
    '      <span class="gl-mode-chip is-checking" id="glModeChip"><span class="gl-dot"></span><span id="glModeText">확인 중…</span></span>',
    '      <button type="button" class="btn btn-dark btn-sm" data-gl-action="refresh" id="glRefreshBtn">🔄 새로고침</button>',
    '    </div>',
    '  </div>',
    '  <div class="gl-banner" id="glBanner" role="note" hidden></div>',
    '  <div class="gl-kpis" id="glKpis" aria-label="게임 로그 요약">',
    '    <div class="gl-kpi gl-kpi-rounds">',
    '      <div class="gl-kpi-label">오늘 총 판수</div>',
    '      <div class="gl-kpi-val"><strong id="glKpiRounds">0</strong><span>판</span></div>',
    '      <div class="gl-kpi-sub" id="glKpiSubRounds">집계 구간 확인 중…</div>',
    '    </div>',
    '    <div class="gl-kpi gl-kpi-bet">',
    '      <div class="gl-kpi-label">총 베팅</div>',
    '      <div class="gl-kpi-val"><strong id="glKpiBet">0</strong><span>레드</span></div>',
    '      <div class="gl-kpi-sub">전체 베팅 합계</div>',
    '    </div>',
    '    <div class="gl-kpi gl-kpi-payout">',
    '      <div class="gl-kpi-label">총 지급</div>',
    '      <div class="gl-kpi-val"><strong id="glKpiPayout">0</strong><span>레드</span></div>',
    '      <div class="gl-kpi-sub">전체 지급 합계</div>',
    '    </div>',
    '    <div class="gl-kpi gl-kpi-house" id="glKpiHouseCard">',
    '      <div class="gl-kpi-label">순손익(하우스)</div>',
    '      <div class="gl-kpi-val"><strong id="glKpiHouse">0</strong><span>레드</span></div>',
    '      <div class="gl-kpi-sub">총 베팅 − 총 지급</div>',
    '    </div>',
    '  </div>',
    '  <div class="panel gl-filter">',
    '    <div class="gl-filter-row">',
    '      <div class="gl-fgroup">',
    '        <span class="gl-flabel">게임</span>',
    '        <div class="gl-chips" id="glGameChips" role="group" aria-label="게임 필터">',
    GAMES.map(function (g) {
      return '          <button type="button" class="gl-chip' + (g.key === 'all' ? ' active' : '') + '" data-gl-game="' + g.key + '" aria-pressed="' + (g.key === 'all' ? 'true' : 'false') + '">' + esc(g.label) + '</button>';
    }).join('\n'),
    '        </div>',
    '      </div>',
    '      <div class="gl-fgroup">',
    '        <span class="gl-flabel">결과</span>',
    '        <div class="gl-chips" id="glOutcomeChips" role="group" aria-label="결과 필터">',
    '          <button type="button" class="gl-chip active" data-gl-outcome="all" aria-pressed="true">전체</button>',
    OUTCOMES.map(function (o) {
      return '          <button type="button" class="gl-chip gl-chip-oc is-' + o.toLowerCase() + '" data-gl-outcome="' + o + '" aria-pressed="false"><i class="gl-chip-dot" aria-hidden="true"></i>' + o + '</button>';
    }).join('\n'),
    '        </div>',
    '      </div>',
    '    </div>',
    '    <div class="gl-filter-row gl-filter-row2">',
    '      <div class="gl-fgroup gl-fg-user">',
    '        <label class="gl-flabel" for="glUser">유저</label>',
    '        <input class="gl-input gl-user" id="glUser" type="search" placeholder="아이디 · 닉네임 검색" autocomplete="off" aria-label="유저 아이디·닉네임 검색">',
    '      </div>',
    '      <div class="gl-fgroup gl-fg-date">',
    '        <span class="gl-flabel">날짜</span>',
    '        <input class="gl-input gl-date" id="glFrom" type="date" aria-label="시작일 (KST)">',
    '        <span class="gl-date-sep" aria-hidden="true">~</span>',
    '        <input class="gl-input gl-date" id="glTo" type="date" aria-label="종료일 (KST)">',
    '      </div>',
    '      <div class="gl-fbtns">',
    '        <button type="button" class="btn btn-primary btn-sm" id="glSearchBtn" data-gl-action="search">🔍 조회</button>',
    '        <button type="button" class="btn btn-dark btn-sm" id="glCsvBtn" data-gl-action="csv">⬇ CSV 내려받기</button>',
    '      </div>',
    '    </div>',
    '  </div>',
    '  <div class="panel gl-logs">',
    '    <div class="panel-head">',
    '      <div>',
    '        <div class="panel-title">🧾 판 기록 <small class="gl-count" id="glCount"></small></div>',
    '        <div class="panel-sub">행을 클릭하면 그 판의 <b>베팅 내역 · 실제 결과 · 잔액 변화</b> 증거가 열립니다.</div>',
    '      </div>',
    '    </div>',
    '    <div class="table-wrap gl-table-wrap">',
    '      <table class="admin-table gl-table">',
    '        <thead><tr>',
    '          <th>시각</th><th>게임</th><th>유저</th><th>방/판</th>',
    '          <th class="gl-th-num">베팅</th><th>결과</th>',
    '          <th class="gl-th-bal">전 잔액 → 후 잔액</th><th class="gl-th-num">손익</th>',
    '        </tr></thead>',
    '        <tbody id="glBody"></tbody>',
    '      </table>',
    '    </div>',
    '  </div>',
    '  <div class="gl-modal-layer" id="glModalLayer" hidden></div>',
    '  <div class="gl-toast" id="glToast" role="status" aria-live="polite" hidden></div>',
    '</div>'
  ].join('\n');

  function ensureMounted() {
    try {
      if (!document.querySelector('link[href*="game-logs-admin.css"]')) {
        var l = document.createElement('link');
        l.rel = 'stylesheet'; l.href = CSS_HREF; l.id = 'glCssLink';
        document.head.appendChild(l);
      }
    } catch (e) {}

    var sec = document.getElementById('atab-16');
    if (!sec) {
      var body = document.querySelector('#adminView .admin-body');
      if (!body) return false;
      sec = document.createElement('section');
      sec.className = 'atab'; sec.id = 'atab-16';
      sec.setAttribute('aria-labelledby', 'gameLogsTitle');
      body.appendChild(sec);
    }

    if (!document.getElementById('gameLogsBtn')) {
      var afterBtn = document.getElementById('redLedgerBtn') || document.getElementById('redgameAdminBtn');
      var beforeBtn = document.getElementById('custTreeBtn');
      if (afterBtn && afterBtn.parentNode) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'side-btn'; b.id = 'gameLogsBtn';
        b.setAttribute('data-atab', String(TAB_NO));
        b.setAttribute('onclick', 'GameLogsAdmin.open()');
        b.innerHTML = '<span class="num">📜</span>게임 로그';
        afterBtn.parentNode.insertBefore(b, afterBtn.nextSibling);
      } else if (beforeBtn && beforeBtn.parentNode) {
        var b2 = document.createElement('button');
        b2.type = 'button'; b2.className = 'side-btn'; b2.id = 'gameLogsBtn';
        b2.setAttribute('data-atab', String(TAB_NO));
        b2.setAttribute('onclick', 'GameLogsAdmin.open()');
        b2.innerHTML = '<span class="num">📜</span>게임 로그';
        beforeBtn.parentNode.insertBefore(b2, beforeBtn);
      }
    }

    if (!document.getElementById('gameLogsRoot')) {
      sec.innerHTML = SKELETON;
      var root = document.getElementById('gameLogsRoot');
      root.addEventListener('click', onRootClick);
      root.addEventListener('input', onRootInput);
      root.addEventListener('change', onRootChange);
      root.addEventListener('keydown', onRootKey);
      var layer = document.getElementById('glModalLayer');
      if (layer) layer.addEventListener('click', function (e) { if (e.target === layer) closeModal(); });
      if (!window.__glDocKeyBound) {
        window.__glDocKeyBound = true;
        document.addEventListener('keydown', onDocKey);
      }
      // 기본 날짜 범위 = 오늘(KST) — 입력칸에도 반영
      if (!state.from) state.from = todayKstStr();
      if (!state.to) state.to = todayKstStr();
      var fEl = document.getElementById('glFrom'), tEl = document.getElementById('glTo');
      if (fEl) fEl.value = state.from;
      if (tEl) tEl.value = state.to;
    }
    state.mounted = true;
    return true;
  }

  /* ---------------- 데이터 로드 ---------------- */
  function buildFilterArgs(limit) {
    return {
      p_env: ENV,
      p_game: (state.game && state.game !== 'all') ? state.game : null,
      p_outcome: (state.outcome && state.outcome !== 'all') ? state.outcome : null,
      p_user: (String(state.user || '').trim() || null),
      p_from: isoFromDate(state.from),
      p_to: isoToDateExclusive(state.to),
      p_limit: limit
    };
  }

  async function loadAll(showToast) {
    ensureMounted();
    var client = getClient();
    if (!client) {
      state.mode = 'error';
      state.errorText = '서버 클라이언트를 찾을 수 없습니다. 페이지를 새로고침해 주세요.';
      renderAll();
      return;
    }
    if (!isAdmin()) {
      state.mode = 'error';
      state.errorText = '관리자 로그인 후 사용할 수 있습니다.';
      renderAll();
      return;
    }
    var seq = ++state.loadSeq;
    state.loading = true;
    setLoadingUI(true);
    if (state.mode === 'checking' || state.mode === 'error') {
      state.mode = 'checking'; state.errorText = '';
      renderAll();
    }
    try {
      // 1) 마이그레이션 표식 확인 (redma_site_settings.game_logs_v1)
      //    · 늘 있는 설정 테이블만 조회하므로, SQL 미적용 상태에서도 404 를 만들지 않는다(콘솔 에러 0).
      var flagRes = await client.from('redma_site_settings').select('key,value').eq('key', 'game_logs_v1').limit(1);
      if (seq !== state.loadSeq) return;
      if (flagRes && flagRes.error) throw flagRes.error;
      var flagRow = (flagRes && Array.isArray(flagRes.data) && flagRes.data.length) ? flagRes.data[0] : null;
      var fv = flagRow ? flagRow.value : null;
      var applied = !!(flagRow && (fv === true || fv === 'true' || (fv && typeof fv === 'object' && fv.applied === true)));
      if (!applied) {
        state.mode = 'waiting';
        state.rows = [];
        state.summary = emptySummary();
        state.totalCount = 0;
        state.rangeLabel = rangeLabel();
        renderAll();
        if (showToast) toast('🔄 game_logs_v1.sql 실행 전입니다 — 실행 즉시 실DB 조회가 시작됩니다.');
        return;
      }

      // 2) 실DB 모드 — 관리자 조회 RPC (필터 + 요약 + 행 목록)
      state.mode = 'live';
      var res = await client.rpc('admin_list_game_logs', buildFilterArgs(LIST_LIMIT));
      if (seq !== state.loadSeq) return;
      if (res && res.error) throw res.error;
      var data = (res && res.data) || {};
      if (data && data.ok === false) throw new Error(data.message || 'admin_list_game_logs failed');
      state.rows = Array.isArray(data.rows) ? data.rows : [];
      state.summary = normalizeSummary(data.summary, state.rows);
      state.totalCount = (data.total_count != null) ? (Number(data.total_count) || 0) : state.rows.length;
      state.rangeLabel = rangeLabel();
      renderAll();
      if (showToast) toast('🔄 게임 로그를 새로고침했습니다.');
    } catch (e) {
      if (seq !== state.loadSeq) return;
      console.warn('[game-logs] load failed', e);
      if (isMissingObject(e)) {
        // 표식은 있지만 테이블/RPC 가 일부만 적용된 경우 → 안전하게 '실행 전' 배너로 내려간다.
        state.mode = 'waiting';
        state.rows = [];
        state.summary = emptySummary();
        state.totalCount = 0;
        state.rangeLabel = rangeLabel();
        renderAll();
        return;
      }
      state.mode = 'error';
      state.errorText = friendlyError(e);
      renderAll();
    } finally {
      if (seq === state.loadSeq) { state.loading = false; setLoadingUI(false); renderCsvState(); }
    }
  }

  /* ---------------- 렌더 ---------------- */
  function setLoadingUI(on) {
    var btn = document.getElementById('glRefreshBtn');
    if (btn) { btn.disabled = !!on; btn.textContent = on ? '불러오는 중…' : '🔄 새로고침'; }
    var sBtn = document.getElementById('glSearchBtn');
    if (sBtn) { sBtn.disabled = !!on; sBtn.textContent = on ? '조회 중…' : '🔍 조회'; }
  }
  function setText(id, text) {
    var el = document.getElementById(id);
    if (el) el.textContent = text;
  }
  function renderAll() {
    renderMode();
    renderChips();
    renderKpis();
    renderTable();
    renderCsvState();
  }
  function renderMode() {
    var chip = document.getElementById('glModeChip');
    if (chip) {
      var mode = state.mode;
      chip.className = 'gl-mode-chip ' + (mode === 'live' ? 'is-live' : mode === 'waiting' ? 'is-waiting' : mode === 'error' ? 'is-error' : 'is-checking');
      var label = mode === 'live' ? '실DB 연결됨 · redma_game_logs'
        : mode === 'waiting' ? 'SQL 적용 대기'
        : mode === 'error' ? '연결 오류' : '확인 중…';
      setText('glModeText', label);
    }
    var banner = document.getElementById('glBanner');
    if (!banner) return;
    if (state.mode === 'waiting') {
      banner.hidden = false; banner.className = 'gl-banner';
      banner.innerHTML =
        '<div class="gl-banner-ico" aria-hidden="true">📜</div>' +
        '<div class="gl-banner-txt"><b>game_logs_v1.sql 실행 전 — 실행 즉시 실DB 실시간 조회 시작</b> ' +
        '<span><code>redma_game_logs</code> 테이블과 <code>admin_list_game_logs</code> RPC가 아직 설치되지 않았습니다. Supabase SQL Editor에서 <code>supabase/game_logs_v1.sql</code>을 실행한 뒤 <b>🔄 새로고침</b>을 누르면 바로 실DB 게임 로그가 표시됩니다.</span></div>';
    } else if (state.mode === 'error') {
      banner.hidden = false; banner.className = 'gl-banner is-error';
      banner.innerHTML =
        '<div class="gl-banner-ico" aria-hidden="true">⚠️</div>' +
        '<div class="gl-banner-txt"><b>게임 로그를 불러오지 못했습니다.</b> <span>' + esc(state.errorText || '잠시 후 다시 시도해 주세요.') + '</span></div>';
    } else {
      banner.hidden = true; banner.innerHTML = '';
    }
  }
  function renderChips() {
    var gw = document.getElementById('glGameChips');
    if (gw) {
      Array.prototype.forEach.call(gw.querySelectorAll('[data-gl-game]'), function (b) {
        var on = b.getAttribute('data-gl-game') === state.game;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }
    var ow = document.getElementById('glOutcomeChips');
    if (ow) {
      Array.prototype.forEach.call(ow.querySelectorAll('[data-gl-outcome]'), function (b) {
        var on = b.getAttribute('data-gl-outcome') === state.outcome;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }
  }
  function renderKpis() {
    var s = state.summary || emptySummary();
    setText('glKpiRounds', fmt(s.rounds));
    setText('glKpiBet', fmt(s.bet_total));
    setText('glKpiPayout', fmt(s.payout_total));
    var house = Number(s.house_net) || 0;
    setText('glKpiHouse', (house < 0 ? '−' : '') + fmt(Math.abs(house)));
    var card = document.getElementById('glKpiHouseCard');
    if (card) {
      card.classList.toggle('is-neg', house < 0);
      card.classList.toggle('is-pos', house > 0);
    }
    var rl = state.rangeLabel || rangeLabel();
    setText('glKpiSubRounds', state.mode === 'live' ? ('집계 구간 · ' + rl) : (state.mode === 'waiting' ? 'SQL 실행 후 집계' : '집계 구간 · ' + rl));
  }
  function renderTable() {
    var body = document.getElementById('glBody');
    if (!body) return;
    var countEl = document.getElementById('glCount');
    if (state.mode === 'checking') {
      body.innerHTML = '<tr class="gl-table-empty"><td colspan="8">게임 로그를 불러오는 중입니다…</td></tr>';
      if (countEl) countEl.textContent = '';
      return;
    }
    if (state.mode === 'waiting') {
      body.innerHTML = '<tr class="gl-table-empty"><td colspan="8">game_logs_v1.sql 실행 전입니다 — 실행 즉시 이 곳에 실DB 게임 로그가 표시됩니다.</td></tr>';
      if (countEl) countEl.textContent = '실행 대기';
      return;
    }
    if (state.mode === 'error') {
      body.innerHTML = '<tr class="gl-table-empty"><td colspan="8">' + esc(state.errorText || '게임 로그를 불러오지 못했습니다.') + '</td></tr>';
      if (countEl) countEl.textContent = '';
      return;
    }
    var rows = state.rows || [];
    if (countEl) {
      var total = Number(state.totalCount) || rows.length;
      countEl.textContent = rows.length
        ? ('총 ' + fmt(total) + '건' + (total > rows.length ? ' · 최신 ' + fmt(rows.length) + '건 표시' : '') + ' · 최신순')
        : '실DB';
    }
    if (!rows.length) {
      var filtered = (state.game !== 'all') || (state.outcome !== 'all') || !!String(state.user || '').trim() || rangeLabel() !== '오늘 (' + todayKstStr().replace(/-/g, '.') + ' KST)';
      body.innerHTML = '<tr class="gl-table-empty"><td colspan="8">' +
        (filtered ? '선택한 조건의 게임 로그가 없습니다.' : '아직 기록된 게임 로그가 없습니다. 게임에서 판이 끝나면 이곳에 자동으로 쌓입니다.') +
        '</td></tr>';
      return;
    }
    body.innerHTML = rows.map(function (r) {
      var idAttr = escAttr(String(r.id == null ? '' : r.id));
      var nick = String(r.nickname || '').trim();
      var ukey = String(r.user_key || '').trim();
      var whoName = nick || ukey || '-';
      var whoSub = (nick && ukey && nick !== ukey) ? '<small>' + esc(ukey) + '</small>' : '';
      var room = String(r.room_code || '').trim();
      var rnd = String(r.round_ref || '').trim();
      var roomHtml = '';
      if (room && rnd) roomHtml = '<span class="gl-roomref"><b>' + esc(room) + '</b><small>' + esc(rnd) + '</small></span>';
      else if (room) roomHtml = '<span class="gl-roomref"><b>' + esc(room) + '</b></span>';
      else if (rnd) roomHtml = '<span class="gl-roomref"><small>' + esc(rnd) + '</small></span>';
      else roomHtml = '<span class="gl-dim">—</span>';
      var net = Number(r.net_delta) || 0;
      return '<tr class="gl-row" data-gl-id="' + idAttr + '" tabindex="0" role="button" aria-label="' + escAttr(whoName + ' ' + gameLabel(r.game) + ' 판 상세 증거 보기') + '">' +
        '<td class="gl-td-date">' + esc(fmtDateTime(r.created_at)) + '</td>' +
        '<td><span class="gl-game is-' + gameClass(r.game) + '">' + esc(gameLabel(r.game)) + '</span></td>' +
        '<td><span class="gl-usercell"><b>' + esc(whoName) + '</b>' + whoSub + '</span></td>' +
        '<td class="gl-td-room">' + roomHtml + '</td>' +
        '<td class="gl-td-num">' + fmt(r.bet_total) + '</td>' +
        '<td>' + outcomeBadge(r.outcome) + '</td>' +
        '<td class="gl-td-bal"><span class="gl-balflow">' + fmt(r.balance_before) + '<i>→</i>' + fmt(r.balance_after) + '</span></td>' +
        '<td class="gl-td-num"><span class="gl-net ' + netClass(net) + '">' + esc(fmtSigned(net)) + '</span></td>' +
      '</tr>';
    }).join('');
  }
  function renderCsvState() {
    var btn = document.getElementById('glCsvBtn');
    if (!btn) return;
    if (state.loading) { btn.disabled = true; return; }
    btn.disabled = (state.mode !== 'live');
    btn.title = (state.mode === 'live') ? '현재 필터 결과를 CSV 파일로 내려받습니다' : 'game_logs_v1.sql 실행 후 사용할 수 있습니다';
  }

  /* ---------------- 상세 증거 모달 ---------------- */
  function findRowById(id) {
    for (var i = 0; i < state.rows.length; i++) {
      if (String(state.rows[i].id) === String(id)) return state.rows[i];
    }
    return null;
  }
  function openModal(row) {
    if (!row) return;
    state.modal = row;
    state.modalErr = '';
    renderModal();
    setTimeout(function () {
      var x = document.querySelector('#glModalLayer .gl-modal-x');
      if (x) { try { x.focus(); } catch (e) {} }
    }, 40);
  }
  function closeModal() {
    state.modal = null;
    renderModal();
  }
  function detailValueText(v) {
    if (v == null) return '—';
    if (Array.isArray(v)) {
      if (!v.length) return '—';
      return v.map(function (x) {
        if (x == null) return '—';
        if (typeof x === 'object') return JSON.stringify(x);
        return String(x);
      }).join(' · ');
    }
    if (typeof v === 'object') return JSON.stringify(v);
    if (typeof v === 'number') return fmt(v);
    if (typeof v === 'boolean') return v ? '예' : '아니오';
    return String(v);
  }
  function renderBetDetail(d) {
    if (isEmptyObj(d)) return '<div class="gl-ev-none">기록된 베팅 상세가 없습니다.</div>';
    var chips = [];
    if (Array.isArray(d)) {
      d.forEach(function (x) { chips.push('<span class="gl-bet-chip">' + esc(detailValueText(x)) + '</span>'); });
    } else {
      Object.keys(d).forEach(function (k) {
        var v = d[k];
        var label = /^[a-z0-9_]+$/i.test(k) ? k.toUpperCase().replace(/_/g, ' ') : k;
        var val = (typeof v === 'number') ? fmt(v) : detailValueText(v);
        chips.push('<span class="gl-bet-chip"><b>' + esc(label) + '</b><em>' + esc(val) + '</em></span>');
      });
    }
    return '<div class="gl-bet-chips">' + chips.join('') + '</div>';
  }
  function renderResultDetail(d) {
    if (isEmptyObj(d)) return '<div class="gl-ev-none">기록된 결과 상세가 없습니다.</div>';
    var rows = [];
    if (Array.isArray(d)) {
      d.forEach(function (x, i) {
        rows.push('<div><dt>' + esc('#' + (i + 1)) + '</dt><dd>' + esc(detailValueText(x)) + '</dd></div>');
      });
    } else {
      var keys = Object.keys(d);
      // 알려진 결과 키를 먼저(카드 → 승자 → 메모 순), 나머지는 원래 순서대로
      var order = ['playerCards', 'bankerCards', 'playerTotal', 'bankerTotal', 'winner', 'note'];
      keys.sort(function (a, b) {
        var ia = order.indexOf(a), ib = order.indexOf(b);
        if (ia < 0) ia = 99; if (ib < 0) ib = 99;
        return ia - ib;
      });
      keys.forEach(function (k) {
        var label = RESULT_KEY_LABEL[k] || k;
        var v = d[k];
        var isCards = (k === 'playerCards' || k === 'bankerCards') && Array.isArray(v);
        var valHtml;
        if (isCards) {
          valHtml = v.map(function (c) { return '<span class="gl-card">' + esc(c) + '</span>'; }).join('');
        } else {
          valHtml = esc(detailValueText(v));
        }
        rows.push('<div><dt>' + esc(label) + '</dt><dd>' + valHtml + '</dd></div>');
      });
    }
    return '<dl class="gl-kv">' + rows.join('') + '</dl>';
  }
  function renderModal() {
    var layer = document.getElementById('glModalLayer');
    if (!layer) return;
    if (!state.modal) { layer.hidden = true; layer.innerHTML = ''; return; }
    var r = state.modal;
    var before = Number(r.balance_before) || 0;
    var after = Number(r.balance_after) || 0;
    var net = Number(r.net_delta) || 0;
    var expectAfter = before + net;
    var eqOk = (expectAfter === after);
    var nick = String(r.nickname || '').trim();
    var ukey = String(r.user_key || '').trim();
    var who = nick ? (nick + (ukey && ukey !== nick ? ' · ' + ukey : '')) : (ukey || '-');
    var betJson = prettyJson(r.bet_detail && !isEmptyObj(r.bet_detail) ? r.bet_detail : {});
    var resJson = prettyJson(r.result_detail && !isEmptyObj(r.result_detail) ? r.result_detail : {});
    var room = String(r.room_code || '').trim() || '-';
    var rnd = String(r.round_ref || '').trim() || '-';
    var env = String(r.env || 'working');

    layer.innerHTML =
      '<div class="gl-modal" role="dialog" aria-modal="true" aria-labelledby="glModalTitle">' +
        '<div class="gl-modal-head">' +
          '<h3 id="glModalTitle">🧾 판 상세 증거 ' + outcomeBadge(r.outcome, true) + '</h3>' +
          '<button type="button" class="gl-modal-x" data-gl-action="modal-close" aria-label="닫기">✕</button>' +
        '</div>' +
        '<div class="gl-modal-body">' +
          '<div class="gl-ev-top">' +
            '<div class="gl-ev-id"><span>판 ID</span><b>#' + esc(String(r.id == null ? '-' : r.id)) + '</b></div>' +
            '<div class="gl-ev-id"><span>환경</span><b><span class="gl-envtag is-' + (env === 'prod' ? 'prod' : 'working') + '">' + esc(ENV_LABEL[env] || env) + ' (' + esc(env) + ')</span></b></div>' +
          '</div>' +
          '<dl class="gl-kv gl-kv-meta">' +
            '<div><dt>시각</dt><dd>' + esc(fmtDateTime(r.created_at)) + ' <small>(KST)</small></dd></div>' +
            '<div><dt>게임</dt><dd><span class="gl-game is-' + gameClass(r.game) + '">' + esc(gameLabel(r.game)) + '</span></dd></div>' +
            '<div><dt>유저</dt><dd>' + esc(who) + '</dd></div>' +
            '<div><dt>방 / 판</dt><dd>' + esc(room) + ' / ' + esc(rnd) + '</dd></div>' +
            '<div><dt>베팅 합계</dt><dd>' + fmt(r.bet_total) + ' 레드</dd></div>' +
            '<div><dt>지급 합계</dt><dd>' + fmt(r.payout_total) + ' 레드</dd></div>' +
            '<div><dt>손익</dt><dd><span class="gl-net ' + netClass(net) + '">' + esc(fmtSigned(net)) + '</span> 레드</dd></div>' +
          '</dl>' +
          '<section class="gl-ev-sec">' +
            '<div class="gl-ev-title"><span>🎯 베팅 내역</span><button type="button" class="gl-copy-mini" data-gl-action="copy-bet">복사</button></div>' +
            renderBetDetail(r.bet_detail) +
            '<pre class="gl-json" aria-label="베팅 내역 JSON">' + esc(betJson) + '</pre>' +
          '</section>' +
          '<section class="gl-ev-sec">' +
            '<div class="gl-ev-title"><span>🃏 실제 결과</span><button type="button" class="gl-copy-mini" data-gl-action="copy-result">복사</button></div>' +
            renderResultDetail(r.result_detail) +
            '<pre class="gl-json" aria-label="실제 결과 JSON">' + esc(resJson) + '</pre>' +
          '</section>' +
          '<section class="gl-ev-sec">' +
            '<div class="gl-ev-title"><span>💰 잔액 변화 식</span></div>' +
            '<div class="gl-eq">' +
              '<span class="gl-eq-item"><small>전 잔액</small><b>' + fmt(before) + '</b></span>' +
              '<span class="gl-eq-op">' + (net >= 0 ? '+' : '−') + '</span>' +
              '<span class="gl-eq-item"><small>손익</small><b class="' + netClass(net) + '">' + esc(fmtSigned(net)) + '</b></span>' +
              '<span class="gl-eq-op">=</span>' +
              '<span class="gl-eq-item"><small>후 잔액</small><b>' + fmt(after) + '</b></span>' +
            '</div>' +
            '<div class="gl-eq-check ' + (eqOk ? 'is-ok' : 'is-bad') + '">' +
              (eqOk
                ? '✓ 전 잔액 + 손익 = 후 잔액 일치 (' + fmt(before) + ' + ' + esc(fmtSigned(net)) + ' = ' + fmt(expectAfter) + ')'
                : '⚠ 전 잔액 + 손익 ≠ 후 잔액 (차이 ' + esc(fmtSigned(after - expectAfter)) + ') — 원본 기록 그대로 표시') +
            '</div>' +
          '</section>' +
          '<div class="gl-err" id="glModalErr" role="alert" hidden></div>' +
        '</div>' +
        '<div class="gl-modal-foot">' +
          '<button type="button" class="btn btn-dark btn-sm" data-gl-action="copy-json">📋 증거 JSON 복사</button>' +
          '<button type="button" class="btn btn-primary btn-sm" data-gl-action="modal-close">닫기</button>' +
        '</div>' +
      '</div>';
    layer.hidden = false;
  }

  /* ---------------- 복사 · CSV ---------------- */
  function copyText(text, okMsg) {
    function done(ok) { toast(ok ? okMsg : '⚠️ 클립보드에 복사하지 못했습니다.', !ok); }
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed'; ta.style.left = '-9999px'; ta.style.top = '0';
        document.body.appendChild(ta);
        ta.select();
        var ok = false;
        try { ok = document.execCommand('copy'); } catch (e) {}
        document.body.removeChild(ta);
        done(!!ok);
      } catch (e) { done(false); }
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { done(true); }).catch(function () { fallback(); });
        return;
      }
    } catch (e) {}
    fallback();
  }
  function csvCell(v) {
    var s = (v == null) ? '' : String(v);
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }
  function buildCsv(rows) {
    var head = ['시각(KST)', '게임', '유저키', '닉네임', '방', '판', '결과',
      '베팅합계', '지급합계', '손익', '전잔액', '후잔액', '베팅상세', '결과상세', '환경', 'ID'];
    var lines = [head.map(csvCell).join(',')];
    rows.forEach(function (r) {
      lines.push([
        fmtDateTimeCsv(r.created_at), gameLabel(r.game), r.user_key || '', r.nickname || '',
        r.room_code || '', r.round_ref || '', r.outcome || '',
        Number(r.bet_total) || 0, Number(r.payout_total) || 0, Number(r.net_delta) || 0,
        Number(r.balance_before) || 0, Number(r.balance_after) || 0,
        JSON.stringify(r.bet_detail == null ? {} : r.bet_detail),
        JSON.stringify(r.result_detail == null ? {} : r.result_detail),
        r.env || '', (r.id == null ? '' : r.id)
      ].map(csvCell).join(','));
    });
    return '\ufeff' + lines.join('\r\n') + '\r\n';
  }
  function csvFilename() {
    var o = kstParts(new Date());
    return 'redma-game-logs_' + o.year + o.month + o.day + '_' + o.hour + o.minute + '.csv';
  }
  async function exportCsv() {
    if (state.mode !== 'live') {
      toast('⚠️ game_logs_v1.sql 실행 전에는 내려받을 기록이 없습니다.', true);
      return;
    }
    if (state.loading) return;
    var btn = document.getElementById('glCsvBtn');
    var oldTxt = btn ? btn.textContent : '';
    if (btn) { btn.disabled = true; btn.textContent = '내보내는 중…'; }
    try {
      var rows = state.rows || [];
      // 현재 필터 결과를 최대 CSV_LIMIT 건까지 다시 받아 내보낸다(목록은 500건까지만 보여주므로).
      try {
        var client = getClient();
        if (client) {
          var res = await client.rpc('admin_list_game_logs', buildFilterArgs(CSV_LIMIT));
          if (res && !res.error && res.data && Array.isArray(res.data.rows) && res.data.rows.length >= rows.length) {
            rows = res.data.rows;
          }
        }
      } catch (e) { console.warn('[game-logs] csv fetch', e); }
      if (!rows.length) {
        toast('⚠️ 내려받을 게임 로그가 없습니다.', true);
        return;
      }
      var blob = new Blob([buildCsv(rows)], { type: 'text/csv;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = csvFilename();
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        try { document.body.removeChild(a); } catch (e) {}
        try { URL.revokeObjectURL(url); } catch (e) {}
      }, 400);
      toast('⬇ CSV를 내려받았습니다 · ' + fmt(rows.length) + '건');
    } catch (e) {
      console.warn('[game-logs] csv failed', e);
      toast('⚠️ CSV를 내려받지 못했습니다. 잠시 후 다시 시도해 주세요.', true);
    } finally {
      if (btn) { btn.textContent = oldTxt || '⬇ CSV 내려받기'; }
      renderCsvState();
    }
  }

  /* ---------------- 이벤트 ---------------- */
  function onRootClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var layer = document.getElementById('glModalLayer');
    if (layer && !layer.hidden && t === layer) { closeModal(); return; }

    var gm = t.closest('#glGameChips [data-gl-game]');
    if (gm) {
      var g = gm.getAttribute('data-gl-game');
      if (g !== state.game) {
        state.game = g;
        renderChips();
        if (state.mode === 'live') loadAll(false); else renderAll();
      }
      return;
    }
    var oc = t.closest('#glOutcomeChips [data-gl-outcome]');
    if (oc) {
      var o = oc.getAttribute('data-gl-outcome');
      if (o !== state.outcome) {
        state.outcome = o;
        renderChips();
        if (state.mode === 'live') loadAll(false); else renderAll();
      }
      return;
    }
    var actEl = t.closest('[data-gl-action]');
    if (actEl) {
      var act = actEl.getAttribute('data-gl-action');
      if (act === 'refresh') { if (!state.loading) loadAll(true); return; }
      if (act === 'search') { if (!state.loading) loadAll(state.mode === 'live'); return; }
      if (act === 'csv') { exportCsv(); return; }
      if (act === 'modal-close') { closeModal(); return; }
      if (act === 'copy-json') {
        if (state.modal) copyText(prettyJson(state.modal), '📋 이 판 증거 JSON을 복사했습니다.');
        return;
      }
      if (act === 'copy-bet') {
        if (state.modal) copyText(prettyJson(state.modal.bet_detail == null ? {} : state.modal.bet_detail), '📋 베팅 내역 JSON을 복사했습니다.');
        return;
      }
      if (act === 'copy-result') {
        if (state.modal) copyText(prettyJson(state.modal.result_detail == null ? {} : state.modal.result_detail), '📋 실제 결과 JSON을 복사했습니다.');
        return;
      }
      return;
    }
    var row = t.closest('#glBody tr.gl-row');
    if (row) {
      var found = findRowById(row.getAttribute('data-gl-id'));
      if (found) openModal(found);
      return;
    }
  }
  function onRootInput(e) {
    var t = e.target;
    if (!t) return;
    if (t.id === 'glUser') { state.user = t.value || ''; return; }
    if (t.id === 'glFrom') { state.from = t.value || ''; return; }
    if (t.id === 'glTo') { state.to = t.value || ''; return; }
  }
  function onRootChange(e) {
    var t = e.target;
    if (!t) return;
    if (t.id === 'glFrom') { state.from = t.value || ''; return; }
    if (t.id === 'glTo') { state.to = t.value || ''; return; }
  }
  function onRootKey(e) {
    var t = e.target;
    if (!t) return;
    if (e.key === 'Enter') {
      if (t.id === 'glUser' || t.id === 'glFrom' || t.id === 'glTo') {
        e.preventDefault();
        if (!state.loading) loadAll(state.mode === 'live');
        return;
      }
      if (t.classList && t.classList.contains('gl-row')) {
        e.preventDefault();
        var found = findRowById(t.getAttribute('data-gl-id'));
        if (found) openModal(found);
      }
    }
  }
  function onDocKey(e) {
    if (!state.modal) return;
    if (e.key === 'Escape') { e.preventDefault(); closeModal(); }
  }
  function toast(msg, bad) {
    var el = document.getElementById('glToast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'gl-toast' + (bad ? ' is-bad' : '');
    el.hidden = false;
    if (state.toastTimer) clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(function () { el.hidden = true; }, 3400);
  }

  /* ---------------- 공개 API ---------------- */
  function open() {
    ensureMounted();
    if (typeof window.openAdmin === 'function') { window.openAdmin(TAB_NO); return; }
    try { if (typeof switchAdminTab === 'function') { switchAdminTab(TAB_NO); return; } } catch (e) {}
  }
  function onOpen() {
    if (!ensureMounted()) return;
    state.started = true;
    if (!isAdmin()) {
      state.mode = 'error';
      state.errorText = '관리자 로그인 후 사용할 수 있습니다.';
      renderAll();
      return;
    }
    loadAll(false);
  }

  window.GameLogsAdmin = {
    version: VERSION,
    env: ENV,
    tab: TAB_NO,
    open: open,
    onOpen: onOpen,
    refresh: function () { return loadAll(true); }
  };
})();
