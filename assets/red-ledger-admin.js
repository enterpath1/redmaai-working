/* ============================================================
   🔴 레드마 AI · 레드 관리 (W 어드민) — 독립 모듈 JS (v1)
   파일: assets/red-ledger-admin.js · assets/red-ledger-admin.css

   ■ 구조
     · 이 파일 하나가 어드민 좌측 메뉴 버튼(#redLedgerBtn) · 탭 섹션(#atab-15) ·
       스타일 링크를 스스로 확인하고 없으면 만든다(기존 코드 의존 0).
     · 실DB(redma_red_wallets · redma_red_ledger · admin_adjust_red RPC)가 있으면
       자동으로 실DB 모드, 아직 없으면 'SQL 적용 대기 — 미리보기(로컬 시뮬레이션)' 모드.
       (미리보기 수치는 이 브라우저 localStorage 에만 저장 · 실제 잔액/DB 반영 없음)
     · 모든 지급/회수는 ① 금액+사유(필수) 입력 → ② 한 번 더 확인 → 원자적 RPC.
     · 감사 로그는 불변(수정·삭제 버튼 없음). 새 행만 누적된다.

   ■ 오리지날(redmaai.com) 이관 방법 (기존 경마/결제/로그인 코드 수정 0)
     1) assets/red-ledger-admin.js · assets/red-ledger-admin.css 복사
     2) index.html 의 </body> 앞에 아래 한 줄:
          <script src="assets/red-ledger-admin.js?v=1"></script>
     3) switchAdminTab(n) 끝에 한 줄:
          if(n === 15 && window.RedLedgerAdmin) RedLedgerAdmin.onOpen();
        + openAdmin/switchAdminTab 의 탭 상한 Math.min(14, …) → Math.min(15, …)
     · 환경(env)은 호스트로 자동 판별: redmaai.com → 'prod' / 그 외(working) → 'working'
   ============================================================ */
(function () {
  'use strict';
  if (window.RedLedgerAdmin && window.RedLedgerAdmin.version) return; // 중복 로드 방지

  var VERSION = '1.0.0';
  var TAB_NO = 15;
  var CSS_HREF = 'assets/red-ledger-admin.css?v=1';
  var PREVIEW_KEY = 'redma_red_ledger_preview_v1';
  var ENV = /(^|\.)redmaai\.com$/i.test(location.hostname) ? 'prod' : 'working';
  var MAX_AMOUNT = 1000000000;
  var LEDGER_LIMIT = 500;
  var LEDGER_SHOW = 300;
  var KINDS = { grant: '지급', revoke: '회수', game: '게임', refund: '환불' };
  var ENVS = { all: '전체', prod: '운영', working: '테스트' };
  var QUICK = [100, 500, 1000, 5000, 10000];

  var state = {
    mounted: false,
    started: false,
    loading: false,
    mode: 'checking',        // checking | preview | live | error
    errorText: '',
    env: 'all',              // all | prod | working
    search: '',
    sort: 'balance',         // balance | recent
    profiles: [],
    wallets: {},
    walletUpdated: {},
    ledger: [],
    preview: null,
    summaryByEnv: null,
    modal: null,             // { kind, userId, step, amount, reason, err }
    busy: false,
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
  function fmtDate(iso) {
    if (!iso) return '-';
    var d = iso instanceof Date ? iso : new Date(iso);
    if (isNaN(d.getTime())) return '-';
    try {
      var parts = new Intl.DateTimeFormat('ko-KR', {
        timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
      }).formatToParts(d);
      var o = {};
      parts.forEach(function (p) { o[p.type] = p.value; });
      return o.year + '.' + o.month + '.' + o.day + ' ' + o.hour + ':' + o.minute;
    } catch (e) {
      return d.toISOString().slice(0, 16).replace('T', ' ');
    }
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
  function actor() {
    var S = window.SUPA || {};
    var p = S.profile || {};
    var sid = (S.session && S.session.user && S.session.user.id) || null;
    return {
      id: p.user_id || sid || null,
      name: p.nickname || p.email || '관리자',
      email: p.email || ''
    };
  }
  function profileName(p) {
    if (!p) return '알 수 없는 회원';
    return p.nickname || String(p.email || '').split('@')[0] || String(p.user_id || '').slice(0, 8) || '회원';
  }
  function profileInitial(p) {
    var n = profileName(p);
    return String(n).charAt(0).toUpperCase();
  }
  function findProfile(userId) {
    for (var i = 0; i < state.profiles.length; i++) {
      if (String(state.profiles[i].user_id) === String(userId)) return state.profiles[i];
    }
    return null;
  }
  function isMissingTable(err) {
    if (!err) return false;
    var code = String(err.code || '');
    var s = String(err.message || '') + ' ' + String(err.hint || '') + ' ' + String(err.details || '');
    return code === 'PGRST205' || code === '42P01' || /Could not find the table|does not exist|schema cache/i.test(s);
  }
  function friendlyError(e) {
    var raw = '';
    if (e) {
      raw = String(e.message || e.msg || e.details || e.hint || e);
      if (e.code) raw += ' ' + e.code;
    }
    var map = [
      ['not_authenticated', '로그인이 만료되었습니다. 다시 로그인해 주세요.'],
      ['admin_only', '관리자만 레드를 조정할 수 있습니다.'],
      ['insufficient_red', '보유 레드보다 많이 회수할 수 없습니다.'],
      ['profile_not_found', '회원 정보를 찾을 수 없습니다.'],
      ['duplicate_ref_key', '이미 처리된 요청입니다. 새로고침 후 감사 로그를 확인해 주세요.'],
      ['invalid_sign', '금액을 확인해 주세요. (지급은 양수, 회수는 음수)'],
      ['delta_required_nonzero', '금액을 1 이상 입력해 주세요.'],
      ['delta_too_large', '한 번에 처리할 수 있는 금액을 넘었습니다.'],
      ['reason_required', '사유를 입력해 주세요.'],
      ['reason_too_long', '사유는 200자 이하로 입력해 주세요.'],
      ['invalid_kind', '허용되지 않는 처리 구분입니다.'],
      ['invalid_env', '허용되지 않는 환경 값입니다.'],
      ['PGRST202', '레드 원장 RPC(admin_adjust_red)가 아직 설치되지 않았습니다. supabase/red_ledger_v1.sql을 실행해 주세요.'],
      ['admin_adjust_red', '레드 원장 RPC(admin_adjust_red)를 찾을 수 없습니다. supabase/red_ledger_v1.sql을 실행해 주세요.'],
      ['PGRST205', '레드 원장 테이블이 아직 없습니다. supabase/red_ledger_v1.sql을 실행해 주세요.'],
      ['Failed to fetch', '서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.'],
      ['not_connected', '서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.']
    ];
    for (var i = 0; i < map.length; i++) {
      if (raw.indexOf(map[i][0]) >= 0) return map[i][1];
    }
    return raw.length > 200 ? raw.slice(0, 200) : (raw || '처리하지 못했습니다.');
  }

  /* ---------------- 미리보기(로컬 시뮬레이션) 저장소 ---------------- */
  function readPreview() {
    var out = { seq: 0, wallets: {}, ledger: [] };
    try {
      var raw = localStorage.getItem(PREVIEW_KEY);
      if (raw) {
        var p = JSON.parse(raw);
        if (p && typeof p === 'object') {
          out.seq = Number(p.seq) || 0;
          out.wallets = (p.wallets && typeof p.wallets === 'object') ? p.wallets : {};
          out.ledger = Array.isArray(p.ledger) ? p.ledger : [];
        }
      }
    } catch (e) {}
    return out;
  }
  function savePreview(p) {
    try { localStorage.setItem(PREVIEW_KEY, JSON.stringify(p)); } catch (e) {}
  }
  function computeSummary(rows) {
    var by = {};
    ['all', 'prod', 'working'].forEach(function (k) {
      var f = (k === 'all') ? (rows || []) : (rows || []).filter(function (r) { return r.env === k; });
      var issued = 0, circ = 0;
      f.forEach(function (r) {
        var d = Number(r.delta) || 0;
        if (d > 0) issued += d;
        circ += d;
      });
      by[k] = { issued: issued, circulation: circ, consumed: issued - circ, entries: f.length };
    });
    return by;
  }
  function getBalance(userId) {
    if (state.mode === 'preview') {
      var w = (state.preview && state.preview.wallets) || {};
      return Math.max(0, Math.floor(Number(w[userId]) || 0));
    }
    return Math.max(0, Math.floor(Number(state.wallets[userId]) || 0));
  }
  function allLedgerRaw() {
    if (state.mode === 'preview') {
      return ((state.preview && state.preview.ledger) || []).slice();
    }
    return (state.ledger || []).slice();
  }
  function getLedgerRows() {
    var rows;
    if (state.mode === 'preview') {
      rows = ((state.preview && state.preview.ledger) || []).slice();
      if (state.env !== 'all') rows = rows.filter(function (r) { return r.env === state.env; });
    } else {
      rows = (state.ledger || []).slice();
    }
    rows.sort(function (a, b) {
      var ta = Date.parse(a.created_at) || 0, tb = Date.parse(b.created_at) || 0;
      if (tb !== ta) return tb - ta;
      var sa = Number(a.seq != null ? a.seq : a.id) || 0, sb = Number(b.seq != null ? b.seq : b.id) || 0;
      return sb - sa;
    });
    return rows;
  }

  /* ---------------- 마운트 (버튼 · 섹션 · CSS 자동 보장) ---------------- */
  var SKELETON = [
    '<div class="rl-wrap" id="redLedgerRoot">',
    '  <div class="a-head rl-head">',
    '    <div>',
    '      <h2 id="redLedgerTitle">🔴 레드 관리</h2>',
    '      <p>회원별 <b>레드</b> 보유 현황 · 지급/회수 · <b>불변 감사 로그</b> (새 행만 누적 · 수정·삭제 불가)</p>',
    '    </div>',
    '    <div class="a-head-actions">',
    '      <span class="rl-mode-chip is-checking" id="rlModeChip"><span class="rl-dot"></span><span id="rlModeText">확인 중…</span></span>',
    '      <button type="button" class="btn btn-dark btn-sm" data-rl-action="refresh" id="rlRefreshBtn">🔄 새로고침</button>',
    '    </div>',
    '  </div>',
    '  <div class="rl-banner" id="rlBanner" role="note" hidden></div>',
    '  <div class="rl-kpis" id="rlKpis" aria-label="레드 요약">',
    '    <div class="rl-kpi rl-kpi-issued">',
    '      <div class="rl-kpi-label">총 발행 레드</div>',
    '      <div class="rl-kpi-val"><strong id="rlKpiIssued">0</strong><span>레드</span></div>',
    '      <div class="rl-kpi-sub">누적 지급·발행 합계</div>',
    '    </div>',
    '    <div class="rl-kpi rl-kpi-circulation">',
    '      <div class="rl-kpi-label">현재 유통 잔액</div>',
    '      <div class="rl-kpi-val"><strong id="rlKpiCirculation">0</strong><span>레드</span></div>',
    '      <div class="rl-kpi-sub">전 회원 보유 합계</div>',
    '    </div>',
    '    <div class="rl-kpi rl-kpi-consumed">',
    '      <div class="rl-kpi-label">누적 회수/소진 레드</div>',
    '      <div class="rl-kpi-val"><strong id="rlKpiConsumed">0</strong><span>레드</span></div>',
    '      <div class="rl-kpi-sub">총 발행 − 현재 유통</div>',
    '    </div>',
    '  </div>',
    '  <div class="rl-envbar">',
    '    <span class="rl-envlabel">환경 필터</span>',
    '    <div class="chip-row" id="rlEnvChips" role="group" aria-label="원장 환경 필터">',
    '      <button type="button" class="chip active" data-rl-env="all" aria-pressed="true">전체 <span class="rl-chip-n" data-rl-envcount="all">0</span></button>',
    '      <button type="button" class="chip" data-rl-env="prod" aria-pressed="false">운영 <span class="rl-chip-n" data-rl-envcount="prod">0</span></button>',
    '      <button type="button" class="chip" data-rl-env="working" aria-pressed="false">테스트 <span class="rl-chip-n" data-rl-envcount="working">0</span></button>',
    '    </div>',
    '    <span class="rl-envnote" id="rlEnvNote">요약 카드와 감사 로그가 선택한 환경 기준으로 표시됩니다.</span>',
    '  </div>',
    '  <div class="rl-grid">',
    '    <div class="panel rl-members">',
    '      <div class="panel-head">',
    '        <div>',
    '          <div class="panel-title">👥 회원별 보유 레드 <small class="rl-count" id="rlMemberCount"></small></div>',
    '          <div class="panel-sub">아이디·닉네임·이메일로 검색하고, 각 줄의 <b>+ 지급</b> / <b>− 회수</b>로 조정합니다.</div>',
    '        </div>',
    '      </div>',
    '      <div class="rl-tools">',
    '        <input class="rl-input rl-search" id="rlSearch" type="search" placeholder="아이디(이메일) · 닉네임 검색" autocomplete="off" aria-label="회원 검색">',
    '        <select class="rl-input rl-sort" id="rlSort" aria-label="정렬 기준">',
    '          <option value="balance">잔액순</option>',
    '          <option value="recent">최근변동순</option>',
    '        </select>',
    '      </div>',
    '      <div class="rl-member-list" id="rlMemberList" role="list" aria-label="회원별 보유 레드 목록"></div>',
    '    </div>',
    '    <div class="panel rl-ledger">',
    '      <div class="panel-head">',
    '        <div>',
    '          <div class="panel-title">📜 불변 감사 로그 <small class="rl-count" id="rlLedgerCount"></small></div>',
    '          <div class="panel-sub">새 행만 누적되며 <b>수정·삭제 불가</b>입니다. (수정·삭제 버튼 없음)</div>',
    '        </div>',
    '      </div>',
    '      <div class="table-wrap rl-table-wrap">',
    '        <table class="admin-table rl-table">',
    '          <thead><tr>',
    '            <th>일시</th><th>대상 회원</th><th>구분</th>',
    '            <th class="rl-th-num">변동액</th><th class="rl-th-num">변동 후 잔액</th>',
    '            <th>사유</th><th>처리 관리자</th><th>환경</th>',
    '          </tr></thead>',
    '          <tbody id="rlLedgerBody"></tbody>',
    '        </table>',
    '      </div>',
    '    </div>',
    '  </div>',
    '  <div class="rl-modal-layer" id="rlModalLayer" hidden></div>',
    '  <div class="rl-toast" id="rlToast" role="status" aria-live="polite" hidden></div>',
    '</div>'
  ].join('\n');

  function ensureMounted() {
    try {
      if (!document.querySelector('link[href*="red-ledger-admin.css"]')) {
        var l = document.createElement('link');
        l.rel = 'stylesheet'; l.href = CSS_HREF; l.id = 'rlCssLink';
        document.head.appendChild(l);
      }
    } catch (e) {}

    var sec = document.getElementById('atab-15');
    if (!sec) {
      var body = document.querySelector('#adminView .admin-body');
      if (!body) return false;
      sec = document.createElement('section');
      sec.className = 'atab'; sec.id = 'atab-15';
      sec.setAttribute('aria-labelledby', 'redLedgerTitle');
      body.appendChild(sec);
    }

    if (!document.getElementById('redLedgerBtn')) {
      var custBtn = document.getElementById('custTreeBtn');
      if (custBtn && custBtn.parentNode) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'side-btn'; b.id = 'redLedgerBtn';
        b.setAttribute('data-atab', String(TAB_NO));
        b.setAttribute('onclick', 'RedLedgerAdmin.open()');
        b.innerHTML = '<span class="num">🔴</span>레드 관리';
        custBtn.parentNode.insertBefore(b, custBtn);
      }
    }

    if (!document.getElementById('redLedgerRoot')) {
      sec.innerHTML = SKELETON;
      var root = document.getElementById('redLedgerRoot');
      root.addEventListener('click', onRootClick);
      root.addEventListener('input', onRootInput);
      root.addEventListener('change', onRootChange);
      var layer = document.getElementById('rlModalLayer');
      if (layer) layer.addEventListener('click', function (e) { if (e.target === layer) closeModal(); });
      if (!window.__rlDocKeyBound) {
        window.__rlDocKeyBound = true;
        document.addEventListener('keydown', onDocKey);
      }
    }
    state.mounted = true;
    return true;
  }

  /* ---------------- 데이터 로드 ---------------- */
  async function fetchProfiles(client) {
    var list = [];
    try {
      var res = await client.from('redma_profiles')
        .select('user_id,email,nickname,role,created_at,phone')
        .order('created_at', { ascending: false });
      if (res && !res.error && Array.isArray(res.data)) list = res.data;
    } catch (e) { console.warn('[red-ledger] profiles load', e); }
    if (!list.length) {
      try {
        if (typeof adminProfiles !== 'undefined' && Array.isArray(adminProfiles) && adminProfiles.length) list = adminProfiles.slice();
      } catch (e) {}
    }
    return list;
  }

  async function loadLedgerLive(client, seq) {
    var q = client.from('redma_red_ledger').select('*')
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(LEDGER_LIMIT);
    if (state.env && state.env !== 'all') q = q.eq('env', state.env);
    var res = await q;
    if (seq != null && seq !== state.loadSeq) return;
    if (res && res.error) throw res.error;
    state.ledger = (res && res.data) || [];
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
      // 1) 마이그레이션 표식 확인 (redma_site_settings.red_ledger_v1)
      //    · 기존에 늘 있는 설정 테이블을 조회하므로, SQL 미적용(미리보기) 상태에서도
      //      없는 테이블 404 를 만들지 않는다(콘솔 에러 0).
      var flagRes = await client.from('redma_site_settings').select('key,value').eq('key', 'red_ledger_v1').limit(1);
      if (seq !== state.loadSeq) return;
      if (flagRes && flagRes.error) throw flagRes.error;
      var flagRow = (flagRes && Array.isArray(flagRes.data) && flagRes.data.length) ? flagRes.data[0] : null;
      var fv = flagRow ? flagRow.value : null;
      var applied = !!(flagRow && (fv === true || fv === 'true' || (fv && typeof fv === 'object' && fv.applied === true)));
      if (!applied) {
        state.mode = 'preview';
        state.profiles = await fetchProfiles(client);
        if (seq !== state.loadSeq) return;
        state.preview = readPreview();
        state.wallets = {}; state.walletUpdated = {}; state.ledger = [];
        state.summaryByEnv = computeSummary(state.preview.ledger);
        renderAll();
        if (showToast) toast('🔄 미리보기 데이터를 새로고침했습니다.');
        return;
      }

      // 2) 실DB 모드 — 지갑 · 회원 · 요약 · 원장
      state.mode = 'live';
      var wRes = await client.from('redma_red_wallets').select('user_id,balance,updated_at').limit(5000);
      if (seq !== state.loadSeq) return;
      if (wRes && wRes.error) throw wRes.error;
      state.wallets = {}; state.walletUpdated = {};
      ((wRes && wRes.data) || []).forEach(function (w) {
        state.wallets[w.user_id] = Math.max(0, Math.floor(Number(w.balance) || 0));
        state.walletUpdated[w.user_id] = w.updated_at || null;
      });
      state.profiles = await fetchProfiles(client);
      if (seq !== state.loadSeq) return;
      var sRes = null;
      try { sRes = await client.rpc('redma_red_summary', { p_env: null }); } catch (eS) { console.warn('[red-ledger] summary', eS); }
      if (seq !== state.loadSeq) return;
      if (sRes && !sRes.error && sRes.data && sRes.data.by_env) state.summaryByEnv = sRes.data.by_env;
      else state.summaryByEnv = null;
      await loadLedgerLive(client, seq);
      if (seq !== state.loadSeq) return;
      if (!state.summaryByEnv) state.summaryByEnv = computeSummary(state.ledger);
      renderAll();
      if (showToast) toast('🔄 레드 현황을 새로고침했습니다.');
    } catch (e) {
      if (seq !== state.loadSeq) return;
      console.warn('[red-ledger] load failed', e);
      if (isMissingTable(e)) {
        // 표식은 있지만 테이블/RPC 가 일부만 적용된 경우 → 안전하게 미리보기로 내려간다.
        try { state.profiles = await fetchProfiles(client); } catch (e2) {}
        state.mode = 'preview';
        state.preview = readPreview();
        state.wallets = {}; state.walletUpdated = {}; state.ledger = [];
        state.summaryByEnv = computeSummary(state.preview.ledger);
        renderAll();
        return;
      }
      state.mode = 'error';
      state.errorText = friendlyError(e);
      renderAll();
    } finally {
      if (seq === state.loadSeq) { state.loading = false; setLoadingUI(false); }
    }
  }

  /* ---------------- 렌더 ---------------- */
  function setLoadingUI(on) {
    var btn = document.getElementById('rlRefreshBtn');
    if (btn) { btn.disabled = !!on; btn.textContent = on ? '불러오는 중…' : '🔄 새로고침'; }
  }
  function setText(id, text) {
    var el = document.getElementById(id);
    if (el) el.textContent = text;
  }
  function renderAll() {
    renderMode();
    renderEnvChips();
    renderKpis();
    renderMembers();
    renderLedger();
  }
  function renderMode() {
    var chip = document.getElementById('rlModeChip');
    if (!chip) return;
    var mode = state.mode;
    chip.className = 'rl-mode-chip ' + (mode === 'live' ? 'is-live' : mode === 'preview' ? 'is-preview' : mode === 'error' ? 'is-error' : 'is-checking');
    var label = mode === 'live' ? '실DB 연결됨 · redma_red_ledger'
      : mode === 'preview' ? 'SQL 적용 대기 · 미리보기'
      : mode === 'error' ? '연결 오류' : '확인 중…';
    setText('rlModeText', label);
    var banner = document.getElementById('rlBanner');
    if (!banner) return;
    if (mode === 'preview') {
      banner.hidden = false; banner.className = 'rl-banner';
      banner.innerHTML =
        '<div class="rl-banner-ico" aria-hidden="true">⚠️</div>' +
        '<div class="rl-banner-txt"><b>SQL 적용 대기 — 미리보기(로컬 시뮬레이션)</b> ' +
        '<span><code>redma_red_ledger</code>·<code>redma_red_wallets</code> 테이블이 아직 없습니다. 지금 보이는 수치와 지급·회수는 <b>이 브라우저에만 저장되는 테스트</b>이며 실제 회원 잔액·운영 DB에는 반영되지 않습니다. ' +
        '<code>supabase/red_ledger_v1.sql</code> 실행 후 새로고침하면 실DB 모드로 전환됩니다.</span></div>';
    } else if (mode === 'error') {
      banner.hidden = false; banner.className = 'rl-banner is-error';
      banner.innerHTML =
        '<div class="rl-banner-ico" aria-hidden="true">⚠️</div>' +
        '<div class="rl-banner-txt"><b>레드 원장을 불러오지 못했습니다.</b> <span>' + esc(state.errorText || '잠시 후 다시 시도해 주세요.') + '</span></div>';
    } else {
      banner.hidden = true; banner.innerHTML = '';
    }
  }
  function renderEnvChips() {
    var wrap = document.getElementById('rlEnvChips');
    if (!wrap) return;
    Array.prototype.forEach.call(wrap.querySelectorAll('[data-rl-env]'), function (b) {
      var on = b.getAttribute('data-rl-env') === state.env;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    ['all', 'prod', 'working'].forEach(function (k) {
      var el = wrap.querySelector('[data-rl-envcount="' + k + '"]');
      var n = 0;
      if (state.summaryByEnv && state.summaryByEnv[k] && state.summaryByEnv[k].entries != null) n = Number(state.summaryByEnv[k].entries) || 0;
      if (el) el.textContent = String(n);
    });
    var note = document.getElementById('rlEnvNote');
    if (note) {
      note.textContent = state.mode === 'preview'
        ? "미리보기 기록은 모두 '테스트(working)'로 저장됩니다."
        : '요약 카드와 감사 로그가 선택한 환경 기준으로 표시됩니다.';
    }
  }
  function renderKpis() {
    var s = (state.summaryByEnv && state.summaryByEnv[state.env]) || { issued: 0, circulation: 0, consumed: 0 };
    setText('rlKpiIssued', fmt(s.issued));
    setText('rlKpiCirculation', fmt(s.circulation));
    setText('rlKpiConsumed', fmt(s.consumed));
  }
  function renderMembers() {
    var list = document.getElementById('rlMemberList');
    if (!list) return;
    var countEl = document.getElementById('rlMemberCount');
    if (state.mode === 'checking') {
      list.innerHTML = '<div class="rl-empty">회원 정보를 불러오는 중입니다…</div>';
      if (countEl) countEl.textContent = '';
      return;
    }
    if (state.mode === 'error') {
      list.innerHTML = '<div class="rl-empty">레드 원장을 불러오면 회원 목록이 표시됩니다.</div>';
      if (countEl) countEl.textContent = '';
      return;
    }
    var profiles = state.profiles || [];
    var recent = {};
    allLedgerRaw().forEach(function (r) {
      var t = Date.parse(r.created_at) || 0;
      if (t && (!recent[r.user_id] || t > recent[r.user_id])) recent[r.user_id] = t;
    });
    if (state.mode === 'live') {
      Object.keys(state.walletUpdated || {}).forEach(function (u) {
        var t = Date.parse(state.walletUpdated[u]) || 0;
        if (t && (!recent[u] || t > recent[u])) recent[u] = t;
      });
    }
    var q = String(state.search || '').trim().toLowerCase();
    var items = profiles.map(function (p) {
      return { p: p, id: p.user_id, bal: getBalance(p.user_id), recent: recent[p.user_id] || 0, name: profileName(p) };
    });
    if (q) {
      items = items.filter(function (it) {
        var p = it.p;
        var hay = [p.nickname, p.email, String(p.email || '').split('@')[0], p.user_id, p.phone]
          .map(function (v) { return String(v == null ? '' : v).toLowerCase(); });
        for (var i = 0; i < hay.length; i++) if (hay[i].indexOf(q) >= 0) return true;
        return false;
      });
    }
    items.sort(function (a, b) {
      if (state.sort === 'recent') return (b.recent - a.recent) || (b.bal - a.bal) || a.name.localeCompare(b.name, 'ko');
      return (b.bal - a.bal) || a.name.localeCompare(b.name, 'ko');
    });
    if (countEl) countEl.textContent = '회원 ' + items.length + '명' + (q ? ' (전체 ' + profiles.length + '명)' : '') + (state.mode === 'preview' ? ' · 미리보기' : '');
    if (!items.length) {
      list.innerHTML = '<div class="rl-empty">' + (profiles.length ? '검색 결과가 없습니다.' : '표시할 회원이 없습니다.') + '</div>';
      return;
    }
    list.innerHTML = items.map(function (it) {
      var p = it.p;
      var idAttr = escAttr(it.id);
      var recentTxt = it.recent ? ('최근 변동 ' + fmtDate(new Date(it.recent).toISOString())) : '최근 변동 없음';
      return '<div class="rl-member" role="listitem" data-rl-user="' + idAttr + '">' +
        '<span class="rl-avatar" aria-hidden="true">' + esc(profileInitial(p)) + '</span>' +
        '<span class="rl-who"><b>' + esc(it.name) + '</b><small>' + esc(p.email || '-') + '</small></span>' +
        '<span class="rl-bal" title="' + escAttr(recentTxt) + '"><b class="' + (it.bal === 0 ? 'is-zero' : '') + '">' + fmt(it.bal) + '</b><small>레드</small></span>' +
        '<span class="rl-acts">' +
          '<button type="button" class="rl-btn rl-btn-grant" data-rl-action="grant" data-rl-user="' + idAttr + '" aria-label="' + escAttr(it.name) + '님에게 레드 지급">+ 지급</button>' +
          '<button type="button" class="rl-btn rl-btn-revoke" data-rl-action="revoke" data-rl-user="' + idAttr + '" aria-label="' + escAttr(it.name) + '님의 레드 회수">− 회수</button>' +
        '</span>' +
      '</div>';
    }).join('');
  }
  function renderLedger() {
    var body = document.getElementById('rlLedgerBody');
    if (!body) return;
    var countEl = document.getElementById('rlLedgerCount');
    if (state.mode === 'checking') {
      body.innerHTML = '<tr class="rl-table-empty"><td colspan="8">원장을 확인하는 중입니다…</td></tr>';
      if (countEl) countEl.textContent = '';
      return;
    }
    if (state.mode === 'error') {
      body.innerHTML = '<tr class="rl-table-empty"><td colspan="8">' + esc(state.errorText || '레드 원장을 불러오지 못했습니다.') + '</td></tr>';
      if (countEl) countEl.textContent = '';
      return;
    }
    var rows = getLedgerRows();
    if (countEl) {
      countEl.textContent = rows.length
        ? ('최근 ' + rows.length + '건 · ' + (state.mode === 'preview' ? '로컬 미리보기' : '실DB') + ' · ' + ENVS[state.env])
        : (state.mode === 'preview' ? '미리보기' : '실DB');
    }
    if (!rows.length) {
      var msg = state.env === 'prod' ? '운영(prod) 환경의 레드 원장 기록이 아직 없습니다.'
        : state.env === 'working' ? '테스트(working) 환경의 레드 원장 기록이 아직 없습니다.'
        : '아직 레드 원장 기록이 없습니다. 회원의 <b>+ 지급</b> / <b>− 회수</b>로 첫 기록을 남겨보세요.';
      body.innerHTML = '<tr class="rl-table-empty"><td colspan="8">' + msg + '</td></tr>';
      return;
    }
    var byId = {};
    state.profiles.forEach(function (p) { byId[p.user_id] = p; });
    body.innerHTML = rows.slice(0, LEDGER_SHOW).map(function (r) {
      var p = byId[r.user_id] || null;
      var name = p ? profileName(p) : ('회원 ' + String(r.user_id || '').slice(0, 8));
      var mail = (p && p.email) ? '<small>' + esc(p.email) + '</small>' : '';
      var kind = String(r.kind || '');
      var kLabel = KINDS[kind] || kind || '-';
      var kClass = (kind === 'grant' || kind === 'revoke' || kind === 'game' || kind === 'refund') ? kind : 'refund';
      var d = Number(r.delta) || 0;
      var plus = d >= 0;
      var env = String(r.env || 'working');
      var envClass = (env === 'prod') ? 'prod' : 'working';
      var envLabel = ENVS[envClass];
      var actorName = r.created_by_name || (r.created_by && byId[r.created_by] ? profileName(byId[r.created_by]) : '') || (r.created_by ? '관리자' : '시스템');
      return '<tr data-rl-entry="' + escAttr(String(r.id == null ? '' : r.id)) + '">' +
        '<td class="rl-td-date">' + esc(fmtDate(r.created_at)) + '</td>' +
        '<td><span class="rl-ledger-user"><b>' + esc(name) + '</b>' + mail + '</span></td>' +
        '<td><span class="rl-kind rl-kind-' + kClass + '">' + esc(kLabel) + '</span></td>' +
        '<td class="rl-td-num"><span class="rl-delta ' + (plus ? 'is-plus' : 'is-minus') + '">' + (plus ? '+' : '−') + fmt(Math.abs(d)) + '<span class="rl-unit">레드</span></span></td>' +
        '<td class="rl-td-num"><span class="rl-bal-after">' + fmt(Number(r.balance_after) || 0) + '<span class="rl-unit" style="font-size:11.5px;font-weight:700;opacity:.7;margin-left:2px">레드</span></span></td>' +
        '<td class="rl-td-reason">' + esc(r.reason || '-') + '</td>' +
        '<td class="rl-td-actor">' + esc(actorName) + '</td>' +
        '<td><span class="rl-envtag is-' + envClass + '">' + esc(envLabel) + '</span></td>' +
      '</tr>';
    }).join('');
  }

  /* ---------------- 환경 필터 / 정렬 / 검색 ---------------- */
  function setEnv(env) {
    if (env !== 'all' && env !== 'prod' && env !== 'working') return;
    if (state.env === env) return;
    state.env = env;
    if (state.mode === 'preview') { renderAll(); return; }
    if (state.mode === 'live') {
      renderEnvChips(); renderKpis();
      var client = getClient();
      if (!client) return;
      var seq = ++state.loadSeq;
      state.loading = true; setLoadingUI(true);
      loadLedgerLive(client, seq).then(function () {
        if (seq === state.loadSeq) renderLedger();
      }).catch(function (e) {
        console.warn('[red-ledger] env ledger', e);
        if (seq === state.loadSeq) toast('⚠️ ' + friendlyError(e), true);
      }).finally(function () {
        if (seq === state.loadSeq) { state.loading = false; setLoadingUI(false); }
      });
      return;
    }
    renderAll();
  }

  /* ---------------- 모달 (① 금액·사유 → ② 한 번 더 확인) ---------------- */
  function parseAmount(raw) {
    var s = String(raw == null ? '' : raw).trim().replace(/,/g, '');
    if (!/^[0-9]+$/.test(s)) return NaN;
    return Number(s);
  }
  function openModal(kind, userId) {
    if (kind !== 'grant' && kind !== 'revoke') return;
    var p = findProfile(userId);
    if (!p) { toast('⚠️ 회원 정보를 찾을 수 없습니다.', true); return; }
    state.modal = { kind: kind, userId: String(userId), step: 1, amount: '', reason: '', err: '' };
    renderModal();
    setTimeout(function () {
      var el = document.getElementById('rlAmount');
      if (el) { try { el.focus(); } catch (e) {} }
    }, 40);
  }
  function closeModal() {
    if (state.busy) return;
    state.modal = null;
    renderModal();
  }
  function setModalErr(text) {
    if (state.modal) state.modal.err = text || '';
    var el = document.getElementById('rlModalErr');
    if (el) { el.textContent = text || ''; el.hidden = !text; }
  }
  function updateModalCalc() {
    var el = document.getElementById('rlCalc');
    if (!el || !state.modal) return;
    var m = state.modal;
    var bal = getBalance(m.userId);
    var amt = parseAmount(m.amount);
    el.classList.remove('is-ok', 'is-bad');
    if (m.amount === '' || m.amount == null) {
      el.textContent = '금액을 입력하면 처리 후 잔액이 표시됩니다.';
      return;
    }
    if (isNaN(amt) || amt < 1) {
      el.textContent = '금액은 1 이상의 양의 정수로 입력해 주세요.';
      el.classList.add('is-bad');
      return;
    }
    if (amt > MAX_AMOUNT) {
      el.textContent = '한 번에 ' + fmt(MAX_AMOUNT) + ' 레드까지 처리할 수 있습니다.';
      el.classList.add('is-bad');
      return;
    }
    if (m.kind === 'revoke') {
      if (amt > bal) {
        el.textContent = '잔액 부족 — 보유 ' + fmt(bal) + ' 레드보다 많이 회수할 수 없습니다.';
        el.classList.add('is-bad');
      } else {
        el.textContent = '회수 −' + fmt(amt) + ' 레드 → 잔액 ' + fmt(bal) + ' → ' + fmt(bal - amt) + ' 레드';
        el.classList.add('is-ok');
      }
    } else {
      el.textContent = '지급 +' + fmt(amt) + ' 레드 → 잔액 ' + fmt(bal) + ' → ' + fmt(bal + amt) + ' 레드';
      el.classList.add('is-ok');
    }
  }
  function renderModal() {
    var layer = document.getElementById('rlModalLayer');
    if (!layer) return;
    if (!state.modal) { layer.hidden = true; layer.innerHTML = ''; return; }
    var m = state.modal;
    var p = findProfile(m.userId);
    if (!p) { state.modal = null; layer.hidden = true; layer.innerHTML = ''; return; }
    var isGrant = m.kind === 'grant';
    var bal = getBalance(p.user_id);
    var amt = parseAmount(m.amount);
    var targetHtml =
      '<div class="rl-target">' +
        '<span class="rl-avatar" aria-hidden="true">' + esc(profileInitial(p)) + '</span>' +
        '<span class="rl-target-who"><b>' + esc(profileName(p)) + '</b><small>' + esc(p.email || '-') + '</small></span>' +
        '<span class="rl-target-bal"><span>현재 보유</span><b>' + fmt(bal) + ' 레드</b></span>' +
      '</div>';

    if (m.step === 1) {
      layer.innerHTML =
        '<div class="rl-modal" role="dialog" aria-modal="true" aria-labelledby="rlModalTitle">' +
          '<div class="rl-modal-head"><h3 id="rlModalTitle">' + (isGrant ? '➕ 레드 지급' : '➖ 레드 회수') + '</h3>' +
            '<button type="button" class="rl-modal-x" data-rl-action="modal-close" aria-label="닫기">✕</button></div>' +
          '<div class="rl-modal-body">' +
            targetHtml +
            '<div class="rl-field"><label for="rlAmount">금액 (양의 정수) <span class="rl-req">필수</span></label>' +
              '<input class="rl-input rl-amt" id="rlAmount" type="number" inputmode="numeric" min="1" step="1" placeholder="예: 1000" value="' + escAttr(m.amount) + '" autocomplete="off"></div>' +
            '<div class="rl-quick" aria-label="빠른 금액">' +
              QUICK.map(function (n) {
                return '<button type="button" class="rl-quick-btn" data-rl-action="quick" data-rl-amt="' + n + '">' + fmt(n) + '</button>';
              }).join('') +
            '</div>' +
            '<div class="rl-field"><label for="rlReason">사유 (필수 입력) <span class="rl-req">필수</span></label>' +
              '<input class="rl-input rl-reason" id="rlReason" type="text" maxlength="200" placeholder="' + (isGrant ? '예: 이벤트 보너스 지급' : '예: 잘못 지급된 레드 회수') + '" value="' + escAttr(m.reason) + '" autocomplete="off"></div>' +
            '<div class="rl-calc" id="rlCalc"></div>' +
            '<div class="rl-err" id="rlModalErr" role="alert" hidden></div>' +
          '</div>' +
          '<div class="rl-modal-foot">' +
            '<button type="button" class="btn btn-dark btn-sm" data-rl-action="modal-close">취소</button>' +
            '<button type="button" class="btn btn-primary btn-sm" id="rlNextBtn" data-rl-action="modal-next">한 번 더 확인 →</button>' +
          '</div>' +
        '</div>';
      layer.hidden = false;
      updateModalCalc();
      if (m.err) setModalErr(m.err);
      return;
    }

    // ② 한 번 더 확인 단계
    var delta = isGrant ? (isNaN(amt) ? 0 : amt) : -(isNaN(amt) ? 0 : amt);
    var after = bal + delta;
    layer.innerHTML =
      '<div class="rl-modal" role="dialog" aria-modal="true" aria-labelledby="rlModalTitle">' +
        '<div class="rl-modal-head"><h3 id="rlModalTitle">⚠️ 한 번 더 확인 — 레드 ' + (isGrant ? '지급' : '회수') + '</h3>' +
          '<button type="button" class="rl-modal-x" data-rl-action="modal-close" aria-label="닫기">✕</button></div>' +
        '<div class="rl-modal-body">' +
          '<div class="rl-confirm-hero' + (isGrant ? ' is-grant' : '') + '"><span>' + (isGrant ? '지급 금액' : '회수 금액') + '</span><strong>' + (isGrant ? '+' : '−') + fmt(Math.abs(delta)) + ' 레드</strong></div>' +
          '<dl class="rl-confirm-list">' +
            '<div><dt>대상 회원</dt><dd>' + esc(profileName(p)) + ' · ' + esc(p.email || '-') + '</dd></div>' +
            '<div><dt>구분</dt><dd>' + esc(KINDS[m.kind]) + '</dd></div>' +
            '<div><dt>변동 전 → 후 잔액</dt><dd>' + fmt(bal) + ' → ' + fmt(after) + ' 레드</dd></div>' +
            '<div><dt>사유</dt><dd>' + esc(m.reason) + '</dd></div>' +
            '<div><dt>처리 관리자</dt><dd>' + esc(actor().name) + '</dd></div>' +
            '<div><dt>환경</dt><dd>' + esc(ENVS[ENV]) + ' (' + esc(ENV) + ')' + (state.mode === 'preview' ? ' · 미리보기(로컬)' : '') + '</dd></div>' +
          '</dl>' +
          '<p class="rl-warn">⚠️ 이 작업은 불변 감사 로그에 새 행으로 영구 기록되며, 기록은 수정·삭제할 수 없습니다.</p>' +
          '<div class="rl-err" id="rlModalErr" role="alert" hidden></div>' +
        '</div>' +
        '<div class="rl-modal-foot">' +
          '<button type="button" class="btn btn-dark btn-sm" id="rlCancel2" data-rl-action="modal-close">취소</button>' +
          '<button type="button" class="btn btn-primary btn-sm" id="rlConfirmBtn" data-rl-action="modal-confirm">' + (isGrant ? '지급 확정' : '회수 확정') + '</button>' +
        '</div>' +
      '</div>';
    layer.hidden = false;
    if (m.err) setModalErr(m.err);
    setTimeout(function () {
      var b = document.getElementById('rlConfirmBtn');
      if (b) { try { b.focus(); } catch (e) {} }
    }, 40);
  }
  function applyQuick(amt) {
    if (!state.modal || !(amt > 0)) return;
    state.modal.amount = String(amt);
    var el = document.getElementById('rlAmount');
    if (el) el.value = String(amt);
    setModalErr('');
    updateModalCalc();
  }
  function modalNext() {
    if (state.busy || !state.modal || state.modal.step !== 1) return;
    var m = state.modal;
    var p = findProfile(m.userId);
    if (!p) { setModalErr('회원 정보를 찾을 수 없습니다.'); return; }
    var raw = String(m.amount == null ? '' : m.amount).trim();
    if (!/^[0-9]+$/.test(raw)) {
      setModalErr('금액을 1 이상의 양의 정수로 입력해 주세요.');
      var a = document.getElementById('rlAmount'); if (a) { try { a.focus(); } catch (e) {} }
      return;
    }
    var amt = Number(raw);
    if (!isFinite(amt) || amt < 1) {
      setModalErr('금액을 1 이상의 양의 정수로 입력해 주세요.');
      return;
    }
    if (raw.replace(/^0+/, '').length > 12 || amt > MAX_AMOUNT) {
      setModalErr('한 번에 ' + fmt(MAX_AMOUNT) + ' 레드까지 처리할 수 있습니다.');
      return;
    }
    var bal = getBalance(p.user_id);
    if (m.kind === 'revoke' && amt > bal) {
      setModalErr('보유 레드(' + fmt(bal) + ')보다 많이 회수할 수 없습니다.');
      return;
    }
    var reason = String(m.reason == null ? '' : m.reason).trim();
    if (!reason) {
      setModalErr('사유를 입력해 주세요. (필수)');
      var r = document.getElementById('rlReason'); if (r) { try { r.focus(); } catch (e) {} }
      return;
    }
    if (reason.length > 200) {
      setModalErr('사유는 200자 이하로 입력해 주세요.');
      return;
    }
    m.amount = String(amt);
    m.reason = reason;
    m.step = 2;
    m.err = '';
    renderModal();
  }
  function updateBusyUI(busy) {
    var b = document.getElementById('rlConfirmBtn');
    if (b) {
      b.disabled = !!busy;
      if (state.modal) b.textContent = busy ? '처리 중…' : (state.modal.kind === 'grant' ? '지급 확정' : '회수 확정');
    }
    var c = document.getElementById('rlCancel2'); if (c) c.disabled = !!busy;
    var x = document.querySelector('#rlModalLayer .rl-modal-x'); if (x) x.disabled = !!busy;
  }
  function previewAdjust(kind, p, amt, reason, refKey) {
    var pv = readPreview();
    var bal = Math.max(0, Math.floor(Number(pv.wallets[p.user_id]) || 0));
    var delta = kind === 'grant' ? amt : -amt;
    var after = bal + delta;
    if (after < 0) throw new Error('insufficient_red');
    pv.seq = (Number(pv.seq) || 0) + 1;
    var a = actor();
    var entry = {
      id: 'pv-' + pv.seq, seq: pv.seq, created_at: new Date().toISOString(), user_id: p.user_id,
      kind: kind, delta: delta, balance_after: after, reason: reason,
      created_by: a.id, created_by_name: a.name, env: 'working', ref_key: refKey, preview: true
    };
    pv.wallets[p.user_id] = after;
    pv.ledger = [entry].concat(Array.isArray(pv.ledger) ? pv.ledger : []);
    savePreview(pv);
    return { ok: true, delta: delta, balance_after: after };
  }
  async function modalConfirm() {
    if (state.busy || !state.modal || state.modal.step !== 2) return;
    var m = state.modal;
    var p = findProfile(m.userId);
    if (!p) { setModalErr('회원 정보를 찾을 수 없습니다.'); return; }
    var amt = Number(m.amount);
    var reason = String(m.reason || '').trim();
    var kind = m.kind;
    var delta = kind === 'grant' ? amt : -amt;
    var bal = getBalance(p.user_id);
    if (!(amt > 0) || isNaN(amt)) { setModalErr('금액을 확인해 주세요.'); return; }
    if (kind === 'revoke' && amt > bal) { setModalErr('보유 레드(' + fmt(bal) + ')보다 많이 회수할 수 없습니다.'); return; }
    var refKey = 'admin_adjust_red:' + p.user_id + ':' + Date.now() + ':' + Math.random().toString(36).slice(2, 10);
    state.busy = true;
    updateBusyUI(true);
    try {
      var out;
      if (state.mode === 'preview') {
        out = previewAdjust(kind, p, amt, reason, refKey);
        var afterPv = Number(out.balance_after);
        state.busy = false;
        state.modal = null;
        renderModal();
        state.preview = readPreview();
        state.summaryByEnv = computeSummary(state.preview.ledger);
        if (state.env !== 'all' && state.env !== ENV) state.env = 'all';
        renderAll();
        toast('✅ ' + profileName(p) + '님 ' + (delta > 0 ? '+' : '−') + fmt(amt) + ' 레드 ' + (kind === 'grant' ? '지급' : '회수') + ' 완료 · 현재 잔액 ' + fmt(afterPv) + ' 레드 (미리보기)');
        return;
      }
      var client = getClient();
      if (!client) throw new Error('not_connected');
      var res = await client.rpc('admin_adjust_red', {
        p_target_user_id: p.user_id,
        p_delta: delta,
        p_kind: kind,
        p_reason: reason,
        p_ref_key: refKey,
        p_env: ENV
      });
      if (res && res.error) throw res.error;
      out = (res && res.data) || {};
      if (out && out.ok === false) throw new Error(out.message || 'failed');
      var after = (out && out.balance_after != null) ? Number(out.balance_after) : (bal + delta);
      state.busy = false;
      state.modal = null;
      renderModal();
      if (state.env !== 'all' && state.env !== ENV) state.env = 'all';
      await loadAll(false);
      toast('✅ ' + profileName(p) + '님 ' + (delta > 0 ? '+' : '−') + fmt(amt) + ' 레드 ' + (kind === 'grant' ? '지급' : '회수') + ' 완료 · 현재 잔액 ' + fmt(after) + ' 레드');
    } catch (e) {
      state.busy = false;
      updateBusyUI(false);
      var msg = friendlyError(e);
      setModalErr(msg);
      toast('⚠️ ' + msg, true);
    }
  }

  /* ---------------- 이벤트 ---------------- */
  function onRootClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var envBtn = t.closest('#rlEnvChips [data-rl-env]');
    if (envBtn) { setEnv(envBtn.getAttribute('data-rl-env')); return; }
    var el = t.closest('[data-rl-action]');
    if (!el) return;
    var act = el.getAttribute('data-rl-action');
    if (act === 'refresh') { if (state.loading) return; loadAll(true); return; }
    if (act === 'grant' || act === 'revoke') { openModal(act, el.getAttribute('data-rl-user')); return; }
    if (act === 'quick') { applyQuick(Number(el.getAttribute('data-rl-amt')) || 0); return; }
    if (act === 'modal-close') { closeModal(); return; }
    if (act === 'modal-next') { modalNext(); return; }
    if (act === 'modal-confirm') { modalConfirm(); return; }
  }
  function onRootInput(e) {
    var t = e.target;
    if (!t) return;
    if (t.id === 'rlSearch') { state.search = t.value || ''; renderMembers(); return; }
    if (t.id === 'rlAmount') {
      if (state.modal) { state.modal.amount = t.value; setModalErr(''); updateModalCalc(); }
      return;
    }
    if (t.id === 'rlReason') {
      if (state.modal) { state.modal.reason = t.value; setModalErr(''); }
      return;
    }
  }
  function onRootChange(e) {
    var t = e.target;
    if (t && t.id === 'rlSort') { state.sort = (t.value === 'recent') ? 'recent' : 'balance'; renderMembers(); }
  }
  function onDocKey(e) {
    if (!state.modal) return;
    if (e.key === 'Escape') { e.preventDefault(); closeModal(); return; }
    if (e.key === 'Enter') {
      var t = e.target || {};
      if (state.modal.step === 1 && (t.id === 'rlAmount' || t.id === 'rlReason')) { e.preventDefault(); modalNext(); }
    }
  }
  function toast(msg, bad) {
    var el = document.getElementById('rlToast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'rl-toast' + (bad ? ' is-bad' : '');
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

  window.RedLedgerAdmin = {
    version: VERSION,
    env: ENV,
    tab: TAB_NO,
    open: open,
    onOpen: onOpen,
    refresh: function () { return loadAll(true); }
  };
})();
