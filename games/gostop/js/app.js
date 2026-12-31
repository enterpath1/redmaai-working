/* 레드마 고스톱 · UI 컨트롤러 */
(function () {
  'use strict';
  const D = window.GostopDeck, E = window.GostopEngine, AI = window.GostopAI, Art = window.GostopArt, Snd = window.GostopSound;
  const $ = id => document.getElementById(id);
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  /* 전체 템포 — 한 곳에서 관리 */
  const TIMING = {
    aiThink: 780,      /* 내 턴 종료 → AI 낼 패 결정 */
    aiSelect: 620,     /* AI 바닥 2장 중 선택 */
    aiDecide: 650,     /* AI 고/스톱 고민 */
    playFly: 390,      /* 손패(또는 AI 손패) → 바닥 */
    pinchIn: 95,       /* 내 패 클릭 → 엄지·검지 손끝이 휙 날아와 집기 */
    pinchFly: 235,     /* 집은 채 카드와 함께 바닥으로 */
    handExit: 135,     /* 도착 후 손끝이 튕겨 퇴장 */
    flip: 340,         /* 중앙 더미 3D 뒤집기 */
    flipHold: 400,     /* 앞면 확인 정지 */
    drawnFly: 300,     /* 뒤집은 패 → 바닥 짝 */
    matchHold: 560,    /* 짝 금본 하이라이트 정지 */
    captureFly: 860,   /* 먹은 패 곡선 비행 */
    stripPulse: 560,   /* 먹은 패 구역 도착 펄스 */
    banner: 720        /* 이벤트 배너 */
  };

  const DIFF_BASE = { 초급: 20, 중급: 35, 고급: 50, 프로: 80 };
  const DIFF_DESC = {
    초급: '초급 — 가끔 엉뚱한 패를 냅니다. 승리 +20P',
    중급: '중급 — 무난하게 점수를 챙깁니다. 승리 +35P',
    고급: '고급 — 수읽기와 견제가 들어갑니다. 승리 +50P',
    프로: '프로 — 남은 패를 세고 최선수를 고릅니다. 승리 +80P'
  };
  const DAILY_CAP = 150;
  const PTS_KEY = 'redma_gostop_points_v1';
  const SET_KEY = 'redma_gostop_settings_v1';
  /* 레드겜 허브(iframe) 연결: 테마 동기화(?embed=1&theme=) · ← 레드겜 목록 / 그만하기 복귀 (crossword · ladder · mario 동일 패턴) */
  const IS_EMBED = (function () { try { return window.parent !== window; } catch (e) { return false; } })();
  const URL_THEME = (function () { try { const t = new URLSearchParams(location.search).get('theme'); return (t === 'light' || t === 'dark') ? t : null; } catch (e) { return null; } })();
  /* 허브 iframe 이 "플레이 하기" 클릭 직후 직접 재생한 나팔(?bugle=played) — 첫 입장 나팔만 중복 생략된다 */
  const URL_BUGLE_PLAYED = (function () { try { return new URLSearchParams(location.search).get('bugle') === 'played'; } catch (e) { return false; } })();
  let entryBugleSuppressOnce = URL_BUGLE_PLAYED;

  let state = null;
  let difficulty = '중급';
  let soundOn = true;
  let theme = (document.body.dataset.theme === 'light') ? 'light' : 'dark';
  let meta = { starter: 'user', round: 0, nagariCarry: false };
  let scoredResult = null;
  let aiLock = false;
  let pendingDiffStart = false;
  /* 입장 나팔(경마장 Call to the Post) — 입장 · 새 판 시작 때 1회.
     브라우저 자동재생 제한으로 아직 AudioContext가 잠겨 있으면 entryBuglePending에 걸어 두고
     첫 클릭/터치(unlock) 순간 버퍼 로딩을 기다렸다가 딱 1회 재생한다. */
  let entryBuglePending = false;
  let entryBugleWaiting = false;

  /* ===== 유저 대전 (온라인 1:1 · Supabase Realtime Broadcast + Presence) ===== */
  let mode = 'ai';   /* 'ai' | 'online' */
  let online = freshOnline();
  function freshOnline() {
    return {
      active: false, role: null, code: '', myNick: '', oppNick: '', oppCid: null,
      accountKey: '', oppAccountKey: '', presence: [],
      seq: 0, gameId: 0, queue: [], applying: false, sending: false, ended: false,
      session: null, lobby: null, joinTimer: null, ackTimer: null, startInfo: null, acked: false,
      round: 0, timerKey: '', deadline: 0, timeoutFired: false, turnTimer: null,
      rematchMe: false, rematchOpp: false, syncReqAt: 0,
      goneTimer: null, goneDeadline: 0, goneTick: null, matchToken: 0,
      lastOppSeen: 0, hbTimer: null, hostWaitTimer: null
    };
  }
  const TURN_MS = 30000;      /* 유저 대전 턴 제한 — 초과 시 자동 진행 */
  const NICK_KEY = 'redma_gostop_nick_v1';
  function escHTML(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function oppName() { return mode === 'online' ? (online.oppNick || '상대') : '레드마 AI'; }
  function onlineLogText(t) {
    if (mode !== 'online' || !t) return t;
    const me = online.myNick || '나', opp = online.oppNick || '상대';
    return String(t).replace(/레드마 AI/g, opp).replace(/(^|· )나(?= ·| 승리| 3뻑|가 | 10장)/g, (m, p) => p + me);
  }

  // ---------- localStorage ----------
  function todayStr() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function loadPoints() {
    try {
      const o = JSON.parse(localStorage.getItem(PTS_KEY) || 'null');
      if (o && o.date === todayStr()) return o;
    } catch (e) { /* noop */ }
    return { date: todayStr(), earned: 0, streak: 0, games: 0 };
  }
  function savePoints(p) { try { localStorage.setItem(PTS_KEY, JSON.stringify(p)); } catch (e) { /* noop */ } }
  function loadSettings() {
    try {
      const o = JSON.parse(localStorage.getItem(SET_KEY) || 'null');
      if (o) {
        if (o.difficulty && DIFF_BASE[o.difficulty]) difficulty = o.difficulty;
        if (typeof o.soundOn === 'boolean') soundOn = o.soundOn;
        if (o.theme === 'light' || o.theme === 'dark') theme = o.theme;
      }
    } catch (e) { /* noop */ }
    if (URL_THEME) theme = URL_THEME;   /* 허브 테마(?embed=1&theme=)가 저장값보다 우선 */
  }
  function saveSettings() { try { localStorage.setItem(SET_KEY, JSON.stringify({ difficulty, soundOn, theme })); } catch (e) { /* noop */ } }

  // ---------- 카드 캐시 ----------
  const htmlCache = new Map();
  function cardInner(id) {
    if (!htmlCache.has(id)) htmlCache.set(id, Art.cardHTML(D.byId[id]));
    return htmlCache.get(id);
  }
  let backHTML = null;
  function backInner() { if (!backHTML) backHTML = Art.backSVG(); return backHTML; }

  // ---------- 정렬 ----------
  const KIND_ORDER = { gwang: 0, yeolk: 1, tti: 2, pi: 3, dpi: 3 };
  function sortCards(ids) {
    return ids.slice().sort((a, b) => {
      const A = D.byId[a], B = D.byId[b];
      if (A.month !== B.month) return A.month - B.month;
      if (KIND_ORDER[A.kind] !== KIND_ORDER[B.kind]) return KIND_ORDER[A.kind] - KIND_ORDER[B.kind];
      return a.localeCompare(b);
    });
  }

  // ---------- 렌더 ----------
  /* 먹은 패 족보별 고정 칸 (나 · 레드마 AI 공통) — 빈 칸도 자리를 잡아 두어 어디로 들어오는지 바로 보인다 */
  const CAP_SLOTS = [
    { key: 'gwang', label: '광' },
    { key: 'godori', label: '고도리' },
    { key: 'yeolk', label: '열끗' },
    { key: 'hong', label: '홍단' },
    { key: 'cheong', label: '청단' },
    { key: 'cho', label: '초단' },
    { key: 'bi', label: '기타띠' },
    { key: 'pi', label: '피' }
  ];
  function capGroupOf(id, who) {
    const c = D.byId[id];
    if (c.kind === 'gwang') return 'gwang';
    if (c.kind === 'yeolk') {
      if (id === 'm09-yeolk' && state.gukjiniAsPi[who]) return 'pi';
      return c.godori ? 'godori' : 'yeolk';
    }
    if (c.kind === 'tti') return c.sub === 'hong' ? 'hong' : c.sub === 'cheong' ? 'cheong' : c.sub === 'cho' ? 'cho' : 'bi';
    return 'pi';   /* 피 · 쌍피 */
  }
  let slotPulseUntil = { user: {}, ai: {} };
  let justInUntil = {};   /* 방금 합류한 먹은 패 → renderAll 뒤에도 강조 스케일 유지 */
  function pulseSlot(who, key) {
    slotPulseUntil[who][key] = Date.now() + TIMING.stripPulse + 120;
    const slotsEl = who === 'user' ? $('myCapSlots') : $('aiCapSlots');
    const el = slotsEl && slotsEl.querySelector(`.cap-slot[data-slot="${key}"]`);
    if (el) el.classList.add('slot-pulse');
    const until = slotPulseUntil[who][key];
    setTimeout(() => {
      if (slotPulseUntil[who][key] === until) delete slotPulseUntil[who][key];
      document.querySelectorAll(`.cap-slot[data-slot="${key}"].slot-pulse`).forEach(e => { if (Date.now() >= until) e.classList.remove('slot-pulse'); });
    }, TIMING.stripPulse + 150);
  }
  function capSlotsHTML(who) {
    const ev = E.evaluate(state, who);
    const groups = {};
    CAP_SLOTS.forEach(s => { groups[s.key] = []; });
    state.captured[who].forEach(id => { const g = capGroupOf(id, who); if (groups[g]) groups[g].push(id); });
    const doneMap = { gwang: ev.gwangScore > 0, godori: ev.godori, hong: ev.hongdan, cheong: ev.cheongdan, cho: ev.chodan, pi: ev.piScore > 0 };
    return CAP_SLOTS.map(s => {
      const ids = sortCards(groups[s.key]);
      const done = !!doneMap[s.key] && ids.length > 0;
      let cnt;
      if (s.key === 'pi') cnt = ev.piCount + '장';
      else if (s.key === 'godori' || s.key === 'hong' || s.key === 'cheong' || s.key === 'cho') cnt = Math.min(ids.length, 3) + '/3';
      else cnt = String(ids.length);
      const pulsing = !!(slotPulseUntil[who][s.key] && Date.now() < slotPulseUntil[who][s.key]);
      const cls = 'cap-slot ' + s.key + (done ? ' done' : '') + (ids.length ? '' : ' empty') + (pulsing ? ' slot-pulse' : '');
      const tnow = Date.now();
      const thumbs = ids.map(id => `<div class="thumb${(justInUntil[id] && justInUntil[id] > tnow) ? ' just-in' : ''}" data-id="${id}" title="${D.byId[id].name}">${cardInner(id)}</div>`).join('');
      return `<div class="${cls}" data-slot="${s.key}">` +
        `<div class="slot-head"><span class="slot-lbl">${s.label}</span></div>` +
        `<b class="slot-cnt"${ids.length ? '' : ' hidden'}>${cnt}</b>` +
        `<div class="slot-strip" data-slot-strip="${s.key}">${ids.length ? thumbs : '<span class="slot-ph"></span>'}</div>` +
        `</div>`;
    }).join('');
  }

  function goTagsHTML(who) {
    const t = [];
    const g = state.goCount[who];
    if (g > 0) t.push(`<span class="go-tag">${g}고</span>`);
    const sh = state.shakes[who];
    if (sh > 0) t.push(`<span class="go-tag soft">흔들기 ×${Math.pow(2, sh)}</span>`);
    if (state.bombTurns[who] > 0) t.push(`<span class="go-tag soft">빈 턴 ×${state.bombTurns[who]}</span>`);
    if (state.goCount[who === 'user' ? 'ai' : 'user'] > 0) t.push(`<span class="go-tag soft">상대 고박 주의</span>`);
    return t.join('');
  }

  /* 상대 손패 — 남은 장수를 실제 화투 뒷면 패 뭉치처럼 겹쳐 보여 준다 (최대 7장).
     맨 앞(마지막) 장은 반듯하게 두어, 집어 낼 때 그 패의 위치를 그대로 기준으로 삼는다. */
  const AI_HAND_MAX = 7;
  function aiHandHTML(n) {
    const mob = !!(window.matchMedia && window.matchMedia('(max-width: 900px)').matches);
    const vis = Math.max(0, Math.min(n, mob ? 5 : AI_HAND_MAX));
    let out = '';
    for (let i = 0; i < vis; i++) {
      const front = i === vis - 1;
      const t = vis > 1 ? (i / (vis - 1)) * 2 - 1 : 0;
      const style = front ? '' : ` style="--rot:${(t * 10).toFixed(1)}deg;--dy:${(Math.abs(t) * 2.2).toFixed(1)}px"`;
      out += `<div class="back"${style}>${backInner()}</div>`;
    }
    return out;
  }

  function renderAI() {
    const ev = E.evaluate(state, 'ai');
    $('aiHand').innerHTML = aiHandHTML(state.hands.ai.length);
    const hn = $('aiHandN'); if (hn) hn.textContent = state.hands.ai.length;
    $('aiCapSlots').innerHTML = capSlotsHTML('ai');
    const g = state.goCount.ai;
    $('aiScoreText').innerHTML = '기본 <b>' + ev.basic + '</b>점' + (g ? ' · ' + g + '고' : '') + (state.shakes.ai ? ' · ×' + Math.pow(2, state.shakes.ai) : '');
    $('aiGoTags').innerHTML = goTagsHTML('ai');
    $('aiDiffTag').textContent = state.difficulty;
    $('aiDiffTag').hidden = (mode === 'online');
    const oppEl = $('oppName'); if (oppEl) oppEl.textContent = oppName();
  }

  function renderMe() {
    const ev = E.evaluate(state, 'user');
    $('myCapSlots').innerHTML = capSlotsHTML('user');
    const g = state.goCount.user;
    const bd = ev.breakdown.map(b => `<span class="bd">${b.label} <b>+${b.pts}</b></span>`).join('');
    const myTurn = state.phase === 'user-turn' || state.phase === 'user-select' || state.phase === 'user-decide';
    $('scorePanel').innerHTML =
      `${myTurn ? '<span class="turn-badge me on" id="myTurnBadge">내 차례</span>' : ''}<div class="score-main"><span class="lbl">기본</span><b>${ev.basic}</b><span class="unit">점</span>${g ? `<span class="go-add">${g}고${g === 1 ? ' +1' : g === 2 ? ' +2' : ' +3'}</span>` : ''}${state.shakes.user ? `<span class="go-add">흔들기 ×${Math.pow(2, state.shakes.user)}</span>` : ''}</div>
       <div class="bd-list">${bd || '<span class="bd none">아직 모은 족보 없음</span>'}</div>`;
  }

  function renderFloor() {
    const ids = sortCards(state.floor);
    $('floor').innerHTML = ids.map(id => `<div class="card" data-floor="${id}" aria-label="${D.byId[id].name}">${cardInner(id)}</div>`).join('');
    fitFloor();
  }
  /* 바닥 패가 2줄 이상으로 늘어나도 #turnHint 위 · 상대 구역 아래에 온전히 들어오도록 카드 폭을 자동 축소 */
  function fitFloor() {
    const floor = $('floor');
    if (!floor) return;
    floor.style.removeProperty('--floor-w');
    const n = floor.children.length;
    if (!n) return;
    const cs = getComputedStyle(floor);
    const base = parseFloat(cs.getPropertyValue('--floor-w')) || 78;
    const gap = parseFloat(cs.columnGap) || 8;
    const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
    const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
    const availH = floor.clientHeight - padY;
    const availW = floor.clientWidth - padX;
    if (availH <= 0 || availW <= 0) return;
    let w = base;
    for (let guard = 0; guard < 30; guard++) {
      const perRow = Math.max(1, Math.floor((availW + gap) / (w + gap)));
      const rows = Math.ceil(n / perRow);
      const h = w * 1.5;
      if (rows * h + (rows - 1) * gap <= availH + 0.5) break;
      w -= 2;
      if (w <= 30) { w = 30; break; }
    }
    if (w < base) floor.style.setProperty('--floor-w', w + 'px');
  }

  function renderDeck() {
    $('deckCount').textContent = state.deck.length;
    ['deckBack1', 'deckBack2', 'deckBack3'].forEach((id, i) => {
      $(id).style.opacity = state.deck.length > i ? '1' : '0';
    });
  }

  /* AI 대전 초급·중급 — 내 차례(선택 대기)에만 바닥 같은 월을 먹을 수 있는 손패를 살짝 올려 표시 */
  const HINT_DIFFS = { '초급': true, '중급': true };
  function handMatchMonths() {
    if (mode !== 'ai') return null;                       /* 유저 대전(online) 제외 */
    if (!HINT_DIFFS[difficulty]) return null;             /* 고급·프로 제외 */
    if (!state || state.turn !== 'user' || state.phase !== 'user-turn') return null;
    const months = new Set();
    state.floor.forEach(id => { const c = D.byId[id]; if (c) months.add(c.month); });
    return months.size ? months : null;
  }

  function renderHand() {
    const locked = state.phase !== 'user-turn';
    const ids = sortCards(state.hands.user);
    const matchMonths = ids.length ? handMatchMonths() : null;
    const handEl = $('myHand');
    if (!ids.length) { handEl.classList.remove('has-match'); handEl.innerHTML = '<div class="hand-empty">손에 남은 패가 없습니다</div>'; return; }
    let anyMatch = false;
    handEl.innerHTML = ids.map(id => {
      const canMatch = !!(matchMonths && matchMonths.has(D.byId[id].month));
      if (canMatch) anyMatch = true;
      return `<button type="button" class="card ${locked ? 'locked' : ''}${canMatch ? ' can-match' : ''}" data-card="${id}" aria-label="${D.byId[id].name} — 눌러서 내기"${locked ? ' disabled' : ''}>${cardInner(id)}</button>`;
    }).join('');
    handEl.classList.toggle('has-match', anyMatch);
  }

  function renderActionBar() {
    const bar = $('actionBar');
    if (state.phase !== 'user-turn') {
      bar.innerHTML = (state.phase === 'ai-turn' || state.phase === 'ai-select' || state.phase === 'ai-decide')
        ? '<span class="turn-hint ai">' + escHTML(oppName()) + ' 차례입니다…</span>' : '';
      return;
    }
    const info = E.legalInfo(state, 'user');
    const btns = [];
    info.canShake.forEach(m => btns.push(`<button type="button" class="act-btn gold" data-shake="${m}">흔들기 · ${m}월 <span class="cnt">×2</span></button>`));
    info.canBomb.forEach(m => btns.push(`<button type="button" class="act-btn warn" data-bomb="${m}">폭탄! · ${m}월 <span class="cnt">×2</span></button>`));
    if (info.canBombTurn) btns.push(`<button type="button" class="act-btn" data-bombturn="1">폭탄 패 (빈 턴) <span class="cnt">×${state.bombTurns.user}</span></button>`);
    if (info.canToggleGukjini) btns.push(`<button type="button" class="act-btn small" data-gukjini="1">9월 국진 → ${info.gukjiniAsPi ? '열끗으로' : '쌍피로'}</button>`);
    bar.innerHTML = btns.join('');
  }

  /* 폭탄 패(빈 턴) 안내 — 손패 없이 더미만 뒤집는 턴 동안 가운데 상태 줄에 잠깐 표시 */
  let bombTurnNotice = null;   // { actor: 'user' | 'ai' }
  function setBombTurnNotice(actor) { bombTurnNotice = { actor: actor === 'ai' ? 'ai' : 'user' }; renderTurnHint(); }
  function clearBombTurnNotice() { bombTurnNotice = null; }

  function renderTurnHint() {
    const el = $('turnHint');
    let text = '', ai = false, extra = '';
    if (bombTurnNotice) {
      text = '폭탄 빈 턴 · 더미 뽑기';
      ai = bombTurnNotice.actor === 'ai';
      extra = ' bomb-turn';
    } else {
      switch (state.phase) {
        case 'user-turn': text = state.hands.user.length ? '내 차례 — 낼 패를 누르세요' : '내 차례 — 뒤집기만 진행'; break;
        case 'user-select': text = '가져올 패를 고르세요'; break;
        case 'user-decide': text = '고! 아니면 스톱!'; break;
        case 'ai-turn': text = mode === 'online' ? oppName() + ' 차례 — 패 고르는 중…' : '레드마 AI가 패를 고르는 중…'; ai = true; break;
        case 'ai-select': text = mode === 'online' ? oppName() + ' 차례 — 패 고르는 중…' : '레드마 AI가 패를 고르는 중…'; ai = true; break;
        case 'ai-decide': text = mode === 'online' ? oppName() + ' 고/스톱 고민 중…' : '🤔 레드마 AI가 고/스톱 고민 중…'; ai = true; break;
        case 'gameover': text = '판 종료'; ai = true; break;
        default: text = '';
      }
      if (state.deck.length === 0 && state.phase !== 'gameover') text += ' · 마지막 패';
    }
    el.textContent = text;
    el.className = 'turn-hint' + (ai ? ' ai' : '') + extra + (!bombTurnNotice && state.phase === 'ai-decide' && mode !== 'online' ? ' thinking' : '');
    const ab = $('aiTurnBadge');
    if (ab) {
      ab.classList.toggle('on', ai && state.phase !== 'gameover');
      if (mode === 'online') {
        ab.textContent = oppName() + ' 차례';
        ab.classList.toggle('low', (state.phase === 'ai-turn' || state.phase === 'ai-select' || state.phase === 'ai-decide') && onlineSeconds() > 0 && onlineSeconds() <= 10);
      } else {
        ab.textContent = '레드마 AI 차례';
        ab.classList.remove('low');
      }
    }
  }

  function renderStatus() {
    const p = loadPoints();
    $('todayPts').textContent = p.earned + 'P';
    const mc = $('todayPtsChip'); if (mc) mc.innerHTML = '오늘 <b>' + p.earned + 'P</b>/150P';
    const last = state.log.length ? state.log[state.log.length - 1] : null;
    $('logLine').textContent = last ? onlineLogText(last.text) : '';
  }

  function renderAll() {
    if (!state) return;
    renderAI(); renderMe(); renderFloor(); renderDeck(); renderHand(); renderActionBar(); renderTurnHint(); renderStatus();
    fitLayout();
  }

  // ---------- 오버레이 ----------
  function openOverlay(id) { const mp = $('menuPop'); if (mp) mp.hidden = true; const mb = $('btnMenu'); if (mb) mb.setAttribute('aria-expanded', 'false'); $(id).classList.add('open'); }
  function closeOverlay(id) { $(id).classList.remove('open'); }
  function closeAllOverlays() { ['ovSelect', 'ovDecide', 'ovResult', 'ovRule', 'ovDiff', 'ovQuit', 'ovBye', 'ovLobby', 'ovLeft'].forEach(closeOverlay); }

  function toast(msg, ms) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('show'), ms || 1900);
  }

  // ---------- 배너 / 흔들림 ----------
  function bannerHTML(html, ms, cls) {
    return new Promise(res => {
      const el = $('banner');
      el.className = '';
      el.innerHTML = html;
      void el.offsetWidth;
      el.className = ('show ' + (cls || '')).trim();
      setTimeout(() => { el.className = ''; el.innerHTML = ''; res(); }, ms);
    });
  }

  function shakeTable(level) {
    const t = $('table');
    t.classList.remove('shake-1', 'shake-2', 'shake-3');
    void t.offsetWidth;
    const dur = level >= 3 ? 760 : level === 2 ? 620 : 470;
    t.classList.add('shake-' + Math.min(3, level));
    setTimeout(() => t.classList.remove('shake-1', 'shake-2', 'shake-3'), dur);
  }

  function edgeFlash() {
    const e = $('edgeFlash');
    e.classList.remove('on'); void e.offsetWidth; e.classList.add('on');
    setTimeout(() => e.classList.remove('on'), 820);
  }

  // ---------- 먹은 패 수집 애니메이션 (원본 화투 앞면 그대로 · 곡선 비행) ----------
  const REDUCED_MOTION = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  let animBusy = false;
  let stagedDrawn = null;   // 바닥 2장 중 선택 대기 중인 뒤집은 패 (플로팅)

  function visSnapshot() {
    return {
      hands: { user: state.hands.user.slice(), ai: state.hands.ai.slice() },
      floor: state.floor.slice(),
      captured: { user: state.captured.user.slice(), ai: state.captured.ai.slice() },
      bombTurns: { user: state.bombTurns.user, ai: state.bombTurns.ai },
      deckLen: state.deck.length,
      deckTop: state.deck[0] || null
    };
  }
  function r2(r) { return { left: r.left, top: r.top, width: r.width, height: r.height }; }
  function animLayerEl() { return $('animLayer'); }
  function clearAnimLayer() { const l = animLayerEl(); if (l) l.innerHTML = ''; stagedDrawn = null; }

  function makeFloatCard(id, rect, back) {
    const el = document.createElement('div');
    el.className = 'float-card';
    el.dataset.card = id;
    el.style.left = rect.left + 'px';
    el.style.top = rect.top + 'px';
    el.style.width = rect.width + 'px';
    el.style.height = rect.height + 'px';
    el.innerHTML = back
      ? `<div class="flip3d"><div class="face back"><div class="card">${backInner()}</div></div><div class="face front"><div class="card">${cardInner(id)}</div></div></div>`
      : `<div class="card">${cardInner(id)}</div>`;
    animLayerEl().appendChild(el);
    return el;
  }

  function reanchor(el) {
    const r = el.getBoundingClientRect();
    el.getAnimations().forEach(a => { try { a.cancel(); } catch (e) {} });
    el.querySelectorAll('.flip3d').forEach(c => c.getAnimations().forEach(a => { try { a.cancel(); } catch (e) {} }));
    el.style.left = r.left + 'px'; el.style.top = r.top + 'px';
    el.style.width = r.width + 'px'; el.style.height = r.height + 'px';
    return r2(r);
  }

  function arcFrames(dx, dy, arc, rot, scale) {
    return [
      { transform: 'translate(0px,0px) rotate(0deg) scale(1)', offset: 0, easing: 'cubic-bezier(.25,.05,.35,1)' },
      { transform: `translate(${(dx * 0.5).toFixed(1)}px, ${(dy * 0.5 - arc).toFixed(1)}px) rotate(${(rot * 0.55).toFixed(1)}deg) scale(${(1 + (scale - 1) * 0.5).toFixed(3)})`, offset: 0.5, easing: 'cubic-bezier(.4,0,.6,1)' },
      { transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) rotate(${rot}deg) scale(${scale.toFixed(3)})`, offset: 1 }
    ];
  }

  async function animateFloat(el, to, o) {
    o = o || {};
    const from = reanchor(el);
    const dx = to.left - from.left, dy = to.top - from.top;
    const scale = to.width ? (to.width / from.width) : 1;
    const arc = (o.arc != null) ? o.arc : Math.min(110, Math.max(26, Math.abs(dx) * 0.1 + Math.abs(dy) * 0.2));
    const rot = o.rot || 0;
    const dur = o.duration || 280;
    const anim = el.animate(arcFrames(dx, dy, arc, rot, scale), { duration: dur, fill: 'forwards' });
    try { await anim.finished; } catch (e) { /* noop */ }
    return r2(el.getBoundingClientRect());
  }

  // ---------- 손 PNG 핀치 (패를 집어서 던지기) — 손 사진 표시 제거 ----------
  /* 손 사진(hand_real.png / hand_left.png)은 화면에 그리지 않는다.
     호출부(handIn · hand.animate · handOut)와 카드 비행 타이밍은 그대로 두고,
     화면에 붙지 않는 빈 요소만 돌려준다. */
  function makePinchHand(anchor, kind) {
    return document.createElement('div');
  }

  function handIn(hand, fromTop) {
    const from = fromTop
      ? 'translate(12px,-84px) rotate(7deg) scale(.9)'
      : 'translate(14px,86px) rotate(-7deg) scale(.9)';
    const a = hand.animate([
      { transform: from, opacity: 0, offset: 0, easing: 'cubic-bezier(.2,.8,.3,1)' },
      { transform: 'translate(0px,0px) rotate(0deg) scale(1.05)', opacity: 1, offset: .78, easing: 'cubic-bezier(.3,.1,.4,1)' },
      { transform: 'translate(-1px,1px) rotate(1deg) scale(.97)', opacity: 1, offset: 1 }
    ], { duration: TIMING.pinchIn, fill: 'forwards' });
    return a.finished.catch(() => {});
  }

  function handOut(hand, fromTop) {
    reanchor(hand);
    const to = fromTop
      ? 'translate(12px,-78px) rotate(-10deg) scale(.86)'
      : 'translate(14px,84px) rotate(10deg) scale(.86)';
    const ex = hand.animate([
      { transform: 'translate(0px,0px) rotate(0deg) scale(1)', opacity: 1, offset: 0, easing: 'cubic-bezier(.35,0,.8,.5)' },
      { transform: to, opacity: 0, offset: 1 }
    ], { duration: TIMING.handExit, fill: 'forwards' });
    const kill = () => { try { hand.remove(); } catch (e) { /* noop */ } };
    try { ex.finished.then(kill).catch(kill); } catch (e) { kill(); }
  }

  /* 한 스텝의 카드 이동을 처음부터 끝까지 연속으로 보여 준다.
     손패 → 바닥(착!) → 더미 3D 뒤집기(확인) → 짝 하이라이트(쪽!) → 먹은 패 구역으로 곡선 비행(쏙!) */
  async function playStepAnimation(actor, vis, capsBefore) {
    const info = { matchSounded: false, preSounded: new Set(), landedIds: [], actor: actor, keepEl: null };
    if (!state) return info;
    const other = actor === 'user' ? 'ai' : 'user';
    const evTypes = state.lastEvents.map(e => e.type);
    const handLost = vis.hands[actor].filter(id => !state.hands[actor].includes(id));
    const gainedAll = state.captured[actor].slice(capsBefore[actor]);
    const stolen = gainedAll.filter(id => vis.captured[other].includes(id));
    const capturedNow = gainedAll.filter(id => !vis.captured[other].includes(id));
    const finalHas = id => state.captured[actor].includes(id) || state.captured[other].includes(id) || state.floor.includes(id) ||
      !!(state.pending && (state.pending.drawn === id || (state.pending.options || []).includes(id)));
    const drawnId = (vis.deckTop && vis.deckLen > 0 && finalHas(vis.deckTop) && !vis.floor.includes(vis.deckTop) && !vis.hands[actor].includes(vis.deckTop) && !vis.hands[other].includes(vis.deckTop)) ? vis.deckTop : null;
    const pendingNow = (state.pending && state.pending.kind === 'selectFloor' && state.phase === (actor === 'user' ? 'user-select' : 'ai-select')) ? state.pending : null;
    const pendingGroup = pendingNow ? [pendingNow.drawn, ...pendingNow.options] : null;
    /* 폭탄 패(빈 턴) — 빈 턴 카드를 써서 손패 없이 더미만 뒤집는 턴 */
    const bombTurn = !!(vis.bombTurns && (vis.bombTurns[actor] || 0) > (state.bombTurns[actor] || 0));
    if (bombTurn) setBombTurnNotice(actor);

    if (REDUCED_MOTION) {
      if (stagedDrawn) clearAnimLayer();
      if (handLost.length) Snd.playSlap();
      if (bombTurn) await sleep(750);
      return info;
    }

    const floorEl = $('floor');
    const floats = new Map();
    if (stagedDrawn && stagedDrawn.el) floats.set(stagedDrawn.id, stagedDrawn.el);

    // 1) 손패(또는 AI 손패) → 바닥 : 실제 앞면 이미지 그대로 날아와 착!
    if (handLost.length) {
      const srcEls = [];
      if (actor === 'user') {
        handLost.forEach(id => { const e = document.querySelector(`#myHand .card[data-card="${id}"]`); if (e) srcEls.push(e); });
      } else {
        const backs = Array.from(document.querySelectorAll('#aiHand .back'));
        for (let i = 0; i < handLost.length; i++) { const e = backs[backs.length - 1 - i]; if (e) srcEls.push(e); }
      }
      const srcRects = srcEls.map(e => r2(e.getBoundingClientRect()));
      const flRect = floorEl.getBoundingClientRect();
      const floorCards = Array.from(floorEl.querySelectorAll('.card'));
      const firstC = floorCards[0] ? floorCards[0].getBoundingClientRect() : null;
      const lastC = floorCards.length ? floorCards[floorCards.length - 1].getBoundingClientRect() : null;
      const cw = firstC ? firstC.width : 78, ch = firstC ? firstC.height : 117;
      const gap = 8;
      const items = [];
      for (let i = 0; i < handLost.length; i++) {
        const id = handLost[i];
        if (!srcRects[i]) continue;
        const el = makeFloatCard(id, srcRects[i], false);   // 플로팅 카드를 먼저 같은 틱에 만든 뒤 원본 숨김 → 깜빡임 0
        floats.set(id, el);
        const same = vis.floor.find(fid => D.byId[fid].month === D.byId[id].month);
        const sameEl = same ? floorEl.querySelector(`.card[data-floor="${same}"]`) : null;
        let to;
        if (sameEl && handLost.length === 1) {
          const r = sameEl.getBoundingClientRect();
          to = { left: r.left + 8, top: r.top - 5, width: cw, height: ch };
        } else if (lastC) {
          let left = lastC.right + gap + i * (cw + gap);
          let top = lastC.top;
          if (left + cw > flRect.right - 6) { left = (firstC ? firstC.left : flRect.left) + i * (cw + gap); top = lastC.bottom + gap; }
          to = { left, top, width: cw, height: ch };
        } else {
          to = { left: flRect.left + flRect.width / 2 - cw / 2 + (i - (handLost.length - 1) / 2) * (cw * 0.7), top: flRect.top + flRect.height / 2 - ch / 2, width: cw, height: ch };
        }
        el.style.zIndex = String(30 + i);
        items.push({ id, el, to, i });
      }
      srcEls.forEach(e => e.classList.add('leaving'));
      if (items.length === 1) {
        /* 한 장만 낼 때(내 손 · 상대 손 모두): 손이 패 우측 하단(상대는 우측 상단)을 휙 집어(95ms)
           → 집은 채 함께 바닥으로(235ms) 착! → 손이 아래(상대는 위)로 튕겨 퇴장(135ms) */
        const cardEl = items[0].el, to = items[0].to;
        const sr = srcRects[0];
        const isAi = actor !== 'user';
        const hand = makePinchHand({ x: sr.left + sr.width * 0.69, y: sr.top + sr.height * (isAi ? 0.02 : 0.88) }, isAi ? 'ai' : 'user');
        await handIn(hand, isAi);
        const from = reanchor(cardEl);
        const dx = to.left - from.left, dy = to.top - from.top;
        const scale = to.width / from.width;
        const arc = 26, rot = 4;
        const ca = cardEl.animate(arcFrames(dx, dy, arc, rot, scale), { duration: TIMING.pinchFly, fill: 'forwards' });
        const ha = hand.animate(arcFrames(dx, dy, arc, rot, 1), { duration: TIMING.pinchFly, fill: 'forwards' });
        try { await Promise.all([ca.finished, ha.finished]); } catch (e) { /* noop */ }
        Snd.playSlap();
        reanchor(cardEl);
        handOut(hand, isAi);
      } else {
        const jobs = items.map(it => (async () => { if (it.i) await sleep(it.i * 70); await animateFloat(it.el, it.to, { duration: TIMING.playFly, arc: 30 + it.i * 6, rot: (it.i % 2 ? -7 : 7) }); })());
        await Promise.all(jobs);
        Snd.playSlap();
      }
    }

    // 2) 중앙 더미 3D 뒤집기(rotateY 180→0) → 앞면 확인 → 바닥으로 이동
    if (drawnId) {
      const deckEl = $('deck');
      const dr = deckEl.getBoundingClientRect();
      const el = makeFloatCard(drawnId, r2(dr), true);
      floats.set(drawnId, el);
      el.style.zIndex = '36';
      /* 더미에서 패 뽑기: 손이 더미 위로 다가와(내 손=아래 / 상대 손=위) → 패를 집은 채 뒤집기·확인 → 바닥까지 함께 휙 내려놓고 퇴장 */
      const isAiDraw = actor !== 'user';
      const dhand = makePinchHand({ x: dr.left + dr.width * 0.69, y: dr.top + dr.height * (isAiDraw ? 0.02 : 0.88) }, isAiDraw ? 'ai' : 'user');
      await handIn(dhand, isAiDraw);
      const flip = el.querySelector('.flip3d');
      if (flip) {
        const fa = flip.animate([{ transform: 'rotateY(180deg)' }, { transform: 'rotateY(0deg)' }], { duration: TIMING.flip, easing: 'cubic-bezier(.3,.1,.4,1)', fill: 'forwards' });
        try { await fa.finished; } catch (e) { /* noop */ }
      } else { await sleep(200); }
      Snd.play('flip');
      await sleep(TIMING.flipHold);   // 앞면 확인 정지
      const flRect = floorEl.getBoundingClientRect();
      const floorCards = Array.from(floorEl.querySelectorAll('.card:not(.leaving)'));
      const firstC = floorCards[0] ? floorCards[0].getBoundingClientRect() : null;
      const lastC = floorCards.length ? floorCards[floorCards.length - 1].getBoundingClientRect() : null;
      const cw = firstC ? firstC.width : 78, ch = firstC ? firstC.height : 117;
      const same = vis.floor.find(fid => D.byId[fid].month === D.byId[drawnId].month && floorEl.querySelector(`.card[data-floor="${fid}"]:not(.leaving)`));
      const pf = handLost.length ? floats.get(handLost[0]) : null;
      let to;
      if (same) {
        const r = floorEl.querySelector(`.card[data-floor="${same}"]`).getBoundingClientRect();
        to = { left: r.left + 8, top: r.top - 6, width: cw, height: ch };
      } else if (pf && D.byId[handLost[0]].month === D.byId[drawnId].month) {
        const r = pf.getBoundingClientRect();
        to = { left: r.left + 8, top: r.top - 6, width: cw, height: ch };
      } else {
        const base = pf ? r2(pf.getBoundingClientRect()) : (lastC ? r2(lastC) : null);
        if (base) {
          let left = base.left + base.width + 8, top = base.top;
          if (left + cw > flRect.right - 6) { left = (firstC ? firstC.left : flRect.left) + 8; top = base.top + base.height + 8; }
          to = { left, top, width: cw, height: ch };
        } else {
          to = { left: flRect.left + flRect.width / 2 - cw / 2 + 14, top: flRect.top + flRect.height / 2 - ch / 2, width: cw, height: ch };
        }
      }
      el.style.zIndex = '38';
      const dFrom = reanchor(el);
      const ddx = to.left - dFrom.left, ddy = to.top - dFrom.top;
      const dScale = to.width / dFrom.width, dArc = 46, dRot = 6;
      const dca = el.animate(arcFrames(ddx, ddy, dArc, dRot, dScale), { duration: TIMING.drawnFly, fill: 'forwards' });
      const dha = dhand.animate(arcFrames(ddx, ddy, dArc, dRot, 1), { duration: TIMING.drawnFly, fill: 'forwards' });
      try { await Promise.all([dca.finished, dha.finished]); } catch (e) { /* noop */ }
      reanchor(el);
      handOut(dhand, isAiDraw);
    }

    // 3) 짝 맞음 : 밝은 금빛 테두리 + 살짝 확대(1.12)로 ~420ms 정지 + 쪽!/짝!
    const highlightIds = (pendingGroup && pendingGroup.length >= 2) ? pendingGroup.slice()
      : (capturedNow.length >= 2 && !evTypes.some(t => t === 'shake' || t === 'bomb') ? capturedNow.slice() : []);
    const hlSet = new Set(highlightIds);
    if (hlSet.size) {
      await sleep(140);
      hlSet.forEach(id => {
        const fl = floats.get(id);
        if (fl) fl.classList.add('match-glow');
        else { const dc = floorEl.querySelector(`.card[data-floor="${id}"]`); if (dc) dc.classList.add('match-glow'); }
      });
      if (evTypes.includes('jjeok')) { Snd.playJjok(); info.preSounded.add('jjeok'); info.matchSounded = true; }
      else if (evTypes.includes('ddadak')) { Snd.playMatch(); info.preSounded.add('ddadak'); info.matchSounded = true; }
      else if (pendingGroup) { Snd.playMatch(); info.matchSounded = true; }
      else if (!evTypes.some(t => t === 'jappuk' || t === 'ppeokTake')) { Snd.playMatch(); info.matchSounded = true; }
      await sleep(TIMING.matchHold);
    }

    // 4) 먹은 패(2~4장 + 뺏은 피) → 족보별 제 칸(광/고도리/열끗/홍단/청단/초단/기타띠/피)으로 곡선 비행 → 쏙!
    const flyOrder = capturedNow.concat(stolen);
    if (flyOrder.length) {
      const slotsEl = actor === 'user' ? $('myCapSlots') : $('aiCapSlots');
      const sr0 = slotsEl.getBoundingClientRect();
      const cs = getComputedStyle(document.documentElement);
      const tw = parseFloat(cs.getPropertyValue('--cap-w')) || 34;
      const th = tw * 1.5;
      const seenInSlot = {};
      const jobs = [];
      flyOrder.forEach((id, i) => {
        let el = floats.get(id);
        if (!el) {
          const dc = floorEl.querySelector(`.card[data-floor="${id}"]`);
          let src = null;
          if (dc) { src = r2(dc.getBoundingClientRect()); dc.classList.add('leaving'); }
          else if (vis.captured[other].includes(id)) {
            const os = (other === 'user' ? $('myCapSlots') : $('aiCapSlots')).getBoundingClientRect();
            src = { left: os.left + 8, top: os.top + (os.height - th) / 2, width: tw, height: th };
          }
          if (!src) return;
          el = makeFloatCard(id, src, false);
          floats.set(id, el);
        }
        el.classList.remove('match-glow');
        el.style.zIndex = String(50 + i);
        const key = capGroupOf(id, actor);
        const slotEl = slotsEl.querySelector(`.cap-slot[data-slot="${key}"]`);
        const slotStrip = slotEl ? slotEl.querySelector('.slot-strip') : null;
        const sr = slotStrip ? slotStrip.getBoundingClientRect() : sr0;
        const existing = slotStrip ? slotStrip.querySelectorAll('.thumb').length : 0;
        const k = seenInSlot[key] || 0;
        seenInSlot[key] = k + 1;
        const maxLeft = Math.max(sr.left, sr.right - tw - 1);
        let left = sr.left + (existing + k) * (tw * 0.86);
        if (left > maxLeft) left = Math.max(sr.left, maxLeft - Math.min(k, 2) * (tw * 0.4));
        const to = { left, top: sr.top + Math.max(0, (sr.height - th) / 2), width: tw, height: th };
        jobs.push((async () => {
          if (i) await sleep(i * 70);
          await animateFloat(el, to, { duration: TIMING.captureFly, arc: 90 + i * 16, rot: (i % 2 ? -12 : 12) });
        })());
      });
      await Promise.all(jobs);
      Snd.play('select');
      info.landedIds = flyOrder.slice();
    }

    // 바닥 2장 중 선택 대기 : 뒤집은 패만 바닥에 남겨 두고 나머지 플로팅은 정리
    if (pendingGroup) {
      floats.forEach((el, id) => { if (id !== drawnId) el.remove(); });
      const kept = drawnId ? floats.get(drawnId) : null;
      if (kept) { stagedDrawn = { id: drawnId, el: kept, rect: r2(kept.getBoundingClientRect()) }; info.keepEl = kept; }
    }
    return info;
  }

  function cleanupAnim(anim) {
    const layer = animLayerEl(); if (!layer) return;
    const keep = anim && anim.keepEl;
    Array.from(layer.children).forEach(ch => { if (ch !== keep) ch.remove(); });
    if (!keep) stagedDrawn = null;
    else layer.appendChild(keep);
    document.querySelectorAll('.leaving').forEach(e => e.classList.remove('leaving'));
    document.querySelectorAll('.match-glow').forEach(e => e.classList.remove('match-glow'));
  }

  function markLanded(anim) {
    const end = Date.now() + 900;
    anim.landedIds.forEach(id => { justInUntil[id] = end; });
    anim.landedIds.forEach(id => {
      document.querySelectorAll(`.thumb[data-id="${id}"]`).forEach(el => {
        el.classList.remove('just-in'); void el.offsetWidth; el.classList.add('just-in');
      });
    });
    setTimeout(() => { anim.landedIds.forEach(id => { if (justInUntil[id] === end) delete justInUntil[id]; }); }, 940);
    const sp = anim.actor === 'user' ? $('scorePanel') : $('aiScoreText');
    if (sp) { sp.classList.remove('bump'); void sp.offsetWidth; sp.classList.add('bump'); setTimeout(() => sp.classList.remove('bump'), 700); }
  }

  /* 점수 변화 시 "+N점" 살짝 팝 */
  function showScorePop(actor, delta) {
    if (!delta) return;
    const anchor = actor === 'user' ? $('scorePanel') : $('aiScoreText');
    if (!anchor) return;
    const r = anchor.getBoundingClientRect();
    const el = document.createElement('div');
    el.className = 'score-pop ' + (actor === 'user' ? 'me' : 'ai');
    el.textContent = '+' + delta + '점';
    el.style.left = Math.round(r.left + r.width / 2) + 'px';
    el.style.top = Math.round(actor === 'user' ? r.top - 4 : r.bottom + 18) + 'px';
    document.body.appendChild(el);
    setTimeout(() => { try { el.remove(); } catch (e) { /* noop */ } }, 1150);
  }

  // ---------- 고(GO) 연출 ----------
  async function playGoSpectacle(level, actor, opts) {
    opts = opts || {};
    const lv = Math.max(1, Math.min(5, level));
    const bCls = 'go-' + Math.min(4, lv);
    shakeTable(lv >= 3 ? 3 : lv === 2 ? 2 : 1);
    if (lv >= 3) edgeFlash();
    Snd.play('go', lv);
    Snd.playGoNeigh();   /* GO! 말울음 — 버퍼가 없으면 위 go() 합성음이 그대로 폴백 */
    const small = lv === 1 ? '+1점' : lv === 2 ? '+2점' : '×' + Math.pow(2, lv - 2) + '배';
    const lead = lv === 1 ? '1 GO!' : lv === 2 ? '2 GO!' : lv >= 3 && lv <= 4 ? lv + ' GO' + (lv === 3 ? '!!' : '!!!') : lv + ' GO!!!!';
    const text = `${lead}<small>${small}</small>`;
    const dur = opts.duration || (980 + lv * 55);
    const bannerP = bannerHTML(text, Math.max(900, dur + 140), bCls);
    if (!opts.noGallop) {
      Snd.play('gallop', dur, lv);
      await Promise.all([bannerP, window.GostopGallop.run(lv, { duration: dur, freezeAt: opts.freezeAt })]);
    } else {
      await bannerP;
    }
  }

  // ---------- 이벤트 연출 ----------
  function evalAll() { return { user: E.evaluate(state, 'user'), ai: E.evaluate(state, 'ai') }; }
  function capCounts() { return { user: state.captured.user.length, ai: state.captured.ai.length }; }

  async function presentEvents(events, preSounded) {
    const simple = {
      jjeok: ['쪽!', 'jjeok'], ddadak: ['따닥!', 'ddadak'], ppuk: ['뻑!', 'ppuk'],
      jappuk: ['자뻑!', 'jappuk'], ppeokTake: ['뻑 먹기!', 'ppuk'], sweep: ['싹쓸이!', 'sweep'],
      shake: ['흔들기!', 'shake'], bomb: ['폭탄!', 'bomb'], godori: ['고도리! +5점', 'godori']
    };
    for (const ev of events) {
      if (ev.type === 'go') { await playGoSpectacle(ev.level, ev.actor); continue; }
      if (ev.type === 'bigjunk') {
        /* 5광 · 홍단/청단/초단 큰 족보 — 말울음 (버퍼 실패 시 고도리 합성 팡파레 폴백) */
        if (!Snd.playGoNeigh()) Snd.play('godori');
        await bannerHTML(ev.text, TIMING.banner, 'small go-2');
        continue;
      }
      const m = simple[ev.type];
      if (!m) continue;
      if (!preSounded || !preSounded.has(ev.type)) Snd.play(m[1]);
      if (ev.type === 'bomb') { shakeTable(2); }
      /* 말울음 훅 — 소리 OFF·로딩 실패면 위 기존 합성음이 그대로 폴백 */
      if (ev.type === 'godori') Snd.playGoNeigh();
      else if (ev.type === 'sweep' || ev.type === 'ddadak' || ev.type === 'bomb') Snd.playShortWhinny();
      else if (ev.type === 'ppuk') Snd.playPpukSnort();
      await bannerHTML(m[0], TIMING.banner, ev.type === 'godori' ? 'small go-2' : 'small');
    }
  }

  async function afterStep(beforeEval, capsBefore, anim) {
    const events = state.lastEvents.slice();
    const after = evalAll();
    ['user', 'ai'].forEach(who => {
      if (after[who].godori && !beforeEval[who].godori) events.push({ type: 'godori', actor: who });
    });
    /* 5광 · 홍단/청단/초단 완성 — 큰 족보 말울음 (고도리와 같이 나면 한 번만) */
    if (!events.some(e => e.type === 'godori')) {
      const big = [];
      ['user', 'ai'].forEach(who => {
        if (after[who].gwangCount === 5 && beforeEval[who].gwangCount < 5) big.push('5광! +15점');
        if (after[who].hongdan && !beforeEval[who].hongdan) big.push('홍단! +3점');
        if (after[who].cheongdan && !beforeEval[who].cheongdan) big.push('청단! +3점');
        if (after[who].chodan && !beforeEval[who].chodan) big.push('초단! +3점');
      });
      if (big.length) events.push({ type: 'bigjunk', text: big[0] });
    }
    clearBombTurnNotice();
    renderAll();
    cleanupAnim(anim);
    if (anim && anim.landedIds && anim.landedIds.length) {
      /* 도착한 카드가 들어간 족보 칸(광/고도리/열끗/홍단/청단/초단/기타띠/피)에 골드·에메랄드 펄스 */
      new Set(anim.landedIds.map(id => capGroupOf(id, anim.actor))).forEach(key => pulseSlot(anim.actor, key));
      markLanded(anim);
    }
    if (anim && anim.actor) {
      const delta = after[anim.actor].basic - beforeEval[anim.actor].basic;
      if (delta > 0) {
        if (!(anim.landedIds && anim.landedIds.length)) markLanded(anim);
        showScorePop(anim.actor, delta);
      }
    }
    /* 같은 그림 맞음(일반 획득) — 애니메이션이 이미 쪽!/짝! 소리를 냈으면 건너뛴다 */
    if (capsBefore && !(anim && anim.matchSounded)) {
      const gained = state.captured.user.length > capsBefore.user || state.captured.ai.length > capsBefore.ai;
      const ownSfx = events.some(e => e.type === 'jjeok' || e.type === 'ddadak' || e.type === 'ppuk' || e.type === 'jappuk' || e.type === 'ppeokTake' || e.type === 'shake' || e.type === 'bomb');
      if (gained && !ownSfx) Snd.playMatch();
    }
    await presentEvents(events, anim && anim.preSounded);
    await drive();
  }

  async function performAction(actor, fn) {
    if (!state) return;
    const vis = visSnapshot();
    const before = evalAll();
    const capsBefore = capCounts();
    let ok = true;
    try { fn(); } catch (err) { console.error(err); ok = false; }
    if (!ok) { animBusy = false; renderAll(); return; }
    await finishStep(actor, vis, before, capsBefore);
  }

  async function finishStep(actor, vis, before, capsBefore) {
    animBusy = true;
    let anim = null;
    try { anim = await playStepAnimation(actor, vis, capsBefore); }
    catch (err) { console.error(err); cleanupAnim(null); }
    animBusy = false;
    await afterStep(before, capsBefore, anim);
  }

  // ---------- 턴 진행 ----------
  async function drive() {
    if (!state) return;
    renderAll();
    if (state.phase === 'gameover') { await onGameOver(); return; }
    if (mode === 'online') {
      onlineTouchTimer();
      if (state.phase === 'user-select') { showSelectModal(); return; }
      if (state.phase === 'user-decide') { showDecideModal(); return; }
      return;
    }
    if (aiLock) return;
    if (state.phase === 'ai-turn') { await aiTurn(); return; }
    if (state.phase === 'ai-select') { await aiSelect(); return; }
    if (state.phase === 'ai-decide') { await aiDecide(); return; }
    if (state.phase === 'user-select') { showSelectModal(); return; }
    if (state.phase === 'user-decide') { showDecideModal(); return; }
  }

  async function aiTurn() {
    aiLock = true;
    renderAll();
    await sleep(TIMING.aiThink);
    if (!state || state.phase !== 'ai-turn') { aiLock = false; return; }
    const mv = AI.chooseMove(state);
    if (!mv) { aiLock = false; return; }
    const vis = visSnapshot();
    const before = evalAll();
    const capsBefore = capCounts();
    try {
      if (mv.type === 'card') E.playCard(state, 'ai', mv.cardId);
      else if (mv.type === 'bomb') E.declareBomb(state, 'ai', mv.month);
      else if (mv.type === 'shake') E.declareShake(state, 'ai', mv.month);
      else if (mv.type === 'bombTurn') E.playBombTurn(state, 'ai');
    } catch (err) { console.error(err); }
    aiLock = false;
    await finishStep('ai', vis, before, capsBefore);
  }

  async function aiSelect() {
    aiLock = true;
    await sleep(TIMING.aiSelect);
    const pick = AI.chooseFloor(state);
    const vis = visSnapshot();
    const before = evalAll();
    const capsBefore = capCounts();
    try { E.chooseFloorCard(state, pick); } catch (err) { console.error(err); }
    aiLock = false;
    await finishStep('ai', vis, before, capsBefore);
  }

  async function aiDecide() {
    aiLock = true;
    renderAll();   /* 상단 상태 배지: 🤔 레드마 AI가 고/스톱 고민 중… (펄스 강조) */
    /* 3점 기준 고/스톱 고민 — 최소 ~1초(950~1100ms)는 고민 배지를 보여 준다 (TIMING 값은 그대로) */
    await sleep(Math.max(TIMING.aiDecide, 1000));
    if (!state || state.phase !== 'ai-decide') { aiLock = false; return; }
    const choice = AI.chooseGoStop(state);
    const before = evalAll();
    try { E.decideGoStop(state, 'ai', choice); } catch (err) { console.error(err); }
    aiLock = false;
    if (choice === 'stop') {
      /* AI 스톱! — 배너 후 결과 모달 */
      Snd.play('stop');
      await bannerHTML('스톱!', TIMING.banner, 'small');
    }
    /* AI 가 고를 골랐으면 lastEvents의 go 이벤트 → presentEvents → playGoSpectacle(level, 'ai') */
    await afterStep(before);
  }

  // ---------- 사용자 조작 (원클릭 즉시 내기) ----------
  function onHandClick(cardId) {
    if (!state || animBusy || state.phase !== 'user-turn') return;
    if (!state.hands.user.includes(cardId)) return;
    if (mode === 'online') { onlineAction('play', { cardId }); return; }
    performAction('user', () => E.playCard(state, 'user', cardId));
  }

  async function doShake(month) {
    if (animBusy || state.phase !== 'user-turn') return;
    if (mode === 'online') { onlineAction('shake', { month }); return; }
    await performAction('user', () => E.declareShake(state, 'user', month));
  }
  async function doBomb(month) {
    if (animBusy || state.phase !== 'user-turn') return;
    if (mode === 'online') { onlineAction('bomb', { month }); return; }
    await performAction('user', () => E.declareBomb(state, 'user', month));
  }
  async function doBombTurn() {
    if (animBusy || state.phase !== 'user-turn') return;
    if (mode === 'online') { onlineAction('bombturn', {}); return; }
    await performAction('user', () => E.playBombTurn(state, 'user'));
  }
  function doToggleGukjini() {
    if (state.phase !== 'user-turn') return;
    if (mode === 'online') { onlineAction('gukjini', {}); return; }
    try { E.toggleGukjini(state, 'user'); Snd.play('click'); } catch (err) { console.error(err); }
    renderAll();
  }

  // ---------- 바닥 선택 모달 ----------
  function showSelectModal() {
    const p = state.pending; if (!p) return;
    const row = $('selRow');
    const drawn = D.byId[p.drawn];
    row.innerHTML = `<div class="sel-drawn"><div class="card">${cardInner(p.drawn)}</div><div class="sel-label">${drawn.name}</div></div><span class="sel-plus">+</span>` +
      p.options.map(id => `<div class="sel-card" data-opt="${id}" role="button" tabindex="0"><div class="card">${cardInner(id)}</div><div class="sel-label">${D.byId[id].name}</div></div>`).join('');
    row.querySelectorAll('.sel-card').forEach(el => {
      el.addEventListener('click', async () => {
        const id = el.dataset.opt;
        if (animBusy || state.phase !== 'user-select') return;
        closeOverlay('ovSelect');
        if (mode === 'online') { onlineAction('select', { cardId: id }); return; }
        await performAction('user', () => E.chooseFloorCard(state, id));
      });
    });
    openOverlay('ovSelect');
  }

  // ---------- 고/스톱 모달 ----------
  /* 팝업 안 상대(레드마 AI) 요약 카드 — 흐린 배경 뒤 상대 상태 + 박 위험 배지 */
  function decideOppHTML(me) {
    if (!state) return '';
    const op = E.evaluate(state, 'ai');
    const goN = state.goCount.ai;
    const line = `상대(${escHTML(oppName())}): ${op.basic}점 · 광 ${op.gwangCount} · 열 ${op.yeolkCount} · 띠 ${op.ttiCount} · 피 ${op.piCount}장` + (goN ? ` · ${goN}고` : '');
    const risks = [];
    if (me.gwangScore > 0 && op.gwangCount === 0) risks.push('광박 가능');
    if (me.piScore > 0 && op.piCount >= 1 && op.piCount <= 7) risks.push('피박 가능');
    if (goN > 0) risks.push('고박 주의');
    return `<div class="opp-line">${line}</div>` +
      (risks.length ? `<div class="opp-risk">${risks.map(r => `<span class="opp-badge">${r}</span>`).join('')}</div>` : '');
  }

  function showDecideModal() {
    const ev = E.evaluate(state, 'user');
    const g = state.goCount.user;
    $('decideScore').textContent = ev.basic;
    $('decideBd').innerHTML = ev.breakdown.map(b => `<span class="bd">${b.label} <b>+${b.pts}</b></span>`).join('') || '<span class="bd none">족보 없음</span>';
    $('decideOppInfo').innerHTML = decideOppHTML(ev);
    $('decideTitle').textContent = g === 0 ? '고! 아니면 스톱!' : g + '고! — 또 갈까요, 이번에 스톱?';
    const nextG = g + 1;
    const nextBonus = Math.min(nextG, 3);
    const nextMult = nextG >= 3 ? ' · ×' + Math.pow(2, nextG - 2) + '배' : '';
    $('btnGo').innerHTML = `고! <small>${nextG}고 · +${nextBonus}점${nextMult}</small>`;
    const stopTotal = (ev.basic + Math.min(g, 3)) * (g >= 3 ? Math.pow(2, g - 2) : 1);
    $('btnStop').innerHTML = `스톱! <small>지금 이기면 ${stopTotal}점${g ? ' (' + g + '고 반영)' : ''}</small>`;
    $('decideNote').textContent = g === 0
      ? '기본 3점 이상이면 고/스톱! 스톱하면 바로 승리합니다. 고를 부르면 배수·가산이 커지지만, 한 번 더 점수를 올려야 다시 고/스톱을 고를 수 있습니다.'
      : '기본 3점 이상 · 지금 기본점수가 직전 고(' + state.lastGoBase.user + '점)보다 높아야 다시 고/스톱을 고를 수 있습니다. 상대가 먼저 스톱하면 고박 ×2!';
    openOverlay('ovDecide');
  }

  $('btnGo').addEventListener('click', async () => {
    if (!state || state.phase !== 'user-decide') return;
    closeOverlay('ovDecide');
    if (mode === 'online') { onlineAction('decide', { choice: 'go' }); return; }
    const before = evalAll();
    try { E.decideGoStop(state, 'user', 'go'); } catch (err) { console.error(err); }
    await afterStep(before);
  });
  $('btnStop').addEventListener('click', async () => {
    if (!state || state.phase !== 'user-decide') return;
    closeOverlay('ovDecide');
    if (mode === 'online') { onlineAction('decide', { choice: 'stop' }); return; }
    const before = evalAll();
    try { E.decideGoStop(state, 'user', 'stop'); } catch (err) { console.error(err); }
    await afterStep(before);
  });

  // ---------- 포인트 정산 ----------
  function awardPoints(result) {
    const p = loadPoints();
    const lines = [];
    let gained = 0;
    if (result.winner === 'user') {
      p.streak += 1; p.games += 1;
      const base = DIFF_BASE[difficulty] || 35;
      lines.push({ label: '기본 승리 (' + difficulty + ')', pts: base });
      gained += base;
      const ew = result.evalWinner;
      if (ew.gwangCount === 5) { lines.push({ label: '명장면 · 5광 승리', pts: 50 }); gained += 50; }
      if (ew.godori) { lines.push({ label: '명장면 · 고도리 승리', pts: 30 }); gained += 30; }
      if (result.goCount >= 3) { lines.push({ label: '명장면 · 3고 이상 승리', pts: 40 }); gained += 40; }
      if (p.streak > 0 && p.streak % 3 === 0) { lines.push({ label: '명장면 · ' + p.streak + '연승 달성', pts: 20 }); gained += 20; }
    } else if (result.winner === 'ai') {
      p.streak = 0; p.games += 1;
    } else {
      p.games += 1;
    }
    const remain = Math.max(0, DAILY_CAP - p.earned);
    const awarded = Math.min(gained, remain);
    p.earned += awarded;
    savePoints(p);
    try { if (window.RedgameRank) window.RedgameRank.addScore('gostop', awarded, { score: awarded }); } catch (e) { /* noop */ }
    return { lines, raw: gained, awarded, capped: gained - awarded, earnedToday: p.earned, streak: p.streak, remain: Math.max(0, DAILY_CAP - p.earned) };
  }

  async function onGameOver() {
    renderAll();
    const r = state.result;
    if (!r) return;
    if (mode === 'online') {
      if (meta._scoredFor !== r) {
        meta._scoredFor = r;
        if (r.nagari) { meta.nagariCarry = true; } else { meta.starter = r.winner; meta.nagariCarry = false; }
        if (r.nagari) Snd.play('nagari');
        else if (r.winner === 'user') { if (!Snd.playStopWin()) Snd.play('win'); } else Snd.play('lose');
      }
      stopTurnTimer();
      if (online.goneTimer) { clearTimeout(online.goneTimer); online.goneTimer = null; }
      if (online.goneDeadline) { online.goneDeadline = 0; stopGoneTick(); }
      $('mpReconnect').hidden = true;
      renderStatus();
      await sleep(480);
      if (!online.ended) showResultModal(r, null);
      return;
    }
    if (meta._scoredFor !== r) {
      meta._scoredFor = r;
      if (r.nagari) { meta.nagariCarry = true; }
      else { meta.starter = r.winner; meta.nagariCarry = false; }
      meta._pts = awardPoints(r);
      if (!r.nagari) {
        /* 스톱! 승리 / 판 승리 — 벨+말울음 (버퍼 실패 시 기존 win 합성음 폴백), 패배는 기존 lose */
        if (r.winner === 'user') { if (!Snd.playStopWin()) Snd.play('win'); } else Snd.play('lose');
      } else Snd.play('nagari');
      if (meta._pts.awarded > 0) setTimeout(() => Snd.play('coin'), 650);
    }
    renderStatus();
    await sleep(480);
    showResultModal(r, meta._pts);
  }

  function resLine(label, pts) { return `<div class="res-line"><span>${label}</span><b>+${pts}</b></div>`; }

  function showResultModal(r, pts) {
    const meWin = r.winner === 'user';
    const titleCls = r.nagari ? 'draw' : meWin ? 'win' : 'lose';
    const title = r.nagari ? '나가리' : meWin ? '승리!' : '패배';
    const evW = r.evalWinner, evL = r.evalLoser;
    let head = `<div class="res-title ${titleCls}">${title}</div>`;
    if (!r.nagari) {
      const who = meWin ? '나' : (mode === 'online' ? escHTML(oppName()) : '레드마 AI');
      const multText = r.mults.length ? ' · ' + r.mults.map(m => m.name + ' ×' + m.mult).join(' · ') : '';
      const goText = r.goCount ? ` + ${r.goBonus} (${r.goCount}고)` : '';
      const goMult = r.goMult > 1 ? ' · 고 배수 ×' + r.goMult : '';
      const reason = r.reason === 'threeppeok' ? '3뻑 승리' : (r.goCount ? r.goCount + '고 후 스톱' : '스톱');
      head += `<div class="res-score">${who} <b>${r.total}</b>점</div>
        <div class="res-formula">${reason} · 기본 ${r.base}${goText}${goMult}${multText}</div>`;
    } else {
      head += `<div class="res-formula">아무도 스톱하지 못했습니다. 다음 판은 판돈 ×2가 적용됩니다.</div>`;
    }

    let scoreBox, oppBox;
    if (!r.nagari) {
      const rows = r.breakdown.map(b => resLine(b.label, b.pts)).join('') || '<div class="res-line"><span>족보 없음</span><b>0</b></div>';
      const mults = r.mults.map(m => `<span class="mult">${m.name} ×${m.mult}<small> ${m.note}</small></span>`).join('');
      scoreBox = `<div class="res-box"><h4>${meWin ? '내' : (mode === 'online' ? escHTML(oppName()) : '레드마 AI')} 점수 내역</h4>
        ${rows}
        <div class="res-line total"><span>기본 점수</span><b>${r.base}</b></div>
        ${r.goCount ? resLine(r.goCount + '고 가산', r.goBonus) : ''}
        ${r.goMult > 1 ? `<div class="res-line"><span>고 배수</span><b>×${r.goMult}</b></div>` : ''}
        ${mults ? `<div class="res-mults">${mults}</div>` : ''}
        <div class="res-line total"><span>최종</span><b>${r.total}점</b></div></div>`;
      oppBox = `<div class="res-box"><h4>상대 기록</h4>
        <div class="res-line"><span>광</span><b>${evL.gwangCount}장</b></div>
        <div class="res-line"><span>열끗</span><b>${evL.yeolkCount}장${evL.godori ? ' · 고도리' : ''}</b></div>
        <div class="res-line"><span>띠</span><b>${evL.ttiCount}장</b></div>
        <div class="res-line"><span>피</span><b>${evL.piCount}장</b></div>
        <div class="res-line"><span>기본 점수</span><b>${evL.basic}점</b></div>
        <div class="res-line"><span>고</span><b>${r.loser === 'user' ? state.goCount.user : state.goCount.ai}회</b></div>
      </div>`;
    } else {
      scoreBox = `<div class="res-box"><h4>내 기록</h4>
        <div class="res-line"><span>기본 점수</span><b>${E.evaluate(state, 'user').basic}점</b></div>
        <div class="res-line"><span>고</span><b>${state.goCount.user}회</b></div></div>`;
      oppBox = `<div class="res-box"><h4>${mode === 'online' ? escHTML(oppName()) : '레드마 AI'} 기록</h4>
        <div class="res-line"><span>기본 점수</span><b>${E.evaluate(state, 'ai').basic}점</b></div>
        <div class="res-line"><span>고</span><b>${state.goCount.ai}회</b></div></div>`;
    }

    // 포인트 box
    let ptsBox = '';
    if (pts) {
      const pLines = pts.lines.length ? pts.lines.map(l => `<div class="pts-line"><span>${l.label}</span><b>+${l.pts}P</b></div>`).join('') : '<div class="pts-line"><span>이번 판 승리 포인트 없음</span><b>0P</b></div>';
      ptsBox = `<div class="res-box"><h4>포인트 정산</h4>
        ${pLines}
        ${pts.capped > 0 ? `<div class="pts-line cap"><span>일일 상한(150P) 초과</span><b>-${pts.capped}P</b></div>` : ''}
        <div class="pts-awarded"><span>이번 판 적립</span><b>+${pts.awarded}P</b></div>
        <div class="pts-bar"><i style="width:${Math.min(100, pts.earnedToday / DAILY_CAP * 100).toFixed(1)}%"></i></div>
        <div class="pts-note">오늘 적립 ${pts.earnedToday}P / 150P · 연속 승리 ${pts.streak}판<br>1P = 1원 가치 · 현금 환전 불가 · 구독 전용</div>
      </div>`;
    } else if (mode === 'online') {
      ptsBox = `<div class="res-box"><h4>대전 정보</h4>
        <div class="res-line"><span>모드</span><b>유저 대전</b></div>
        <div class="res-line"><span>방 코드</span><b>${escHTML(online.code)}</b></div>
        <div class="res-line"><span>상대</span><b>${escHTML(oppName())}</b></div>
        <div class="res-line"><span>결과</span><b>${r.nagari ? '나가리' : (meWin ? '승리' : '패배')}</b></div>
      </div>`;
    }

    const m = $('resultModal');
    m.innerHTML = `<div class="res-head">${head}</div>
      <div class="res-cols">${scoreBox}${ptsBox}</div>
      <div class="res-cols" style="margin-top:8px">${oppBox}<div class="res-box"><h4>다음 판</h4>
        <div class="res-line"><span>선 (먼저 패 내기)</span><b>${meta.starter === 'user' ? '나' : (mode === 'online' ? escHTML(oppName()) : '레드마 AI')}</b></div>
        ${mode === 'online' ? '<div class="res-line"><span>모드</span><b>유저 대전 · 방 ' + escHTML(online.code) + '</b></div>' : `<div class="res-line"><span>난이도</span><b>${difficulty} (승리 +${DIFF_BASE[difficulty]}P)</b></div>`}
        <div class="res-line"><span>오늘 남은 한도</span><b>${Math.max(0, DAILY_CAP - loadPoints().earned)}P</b></div>
      </div></div>
      <div class="res-actions">
        <button type="button" class="act-btn primary" id="btnAgain">다시 한 판</button>
        ${mode === 'online' ? '' : '<button type="button" class="act-btn" id="btnChangeDiff">난이도 바꾸기</button>'}
        <button type="button" class="act-btn warn" id="btnResultQuit">그만하기</button>
      </div>
      ${mode === 'online' ? '<div class="res-rematch" id="resRematchHint"></div>' : ''}`;
    $('btnAgain').addEventListener('click', () => { if (mode === 'online') { requestRematch(); return; } closeOverlay('ovResult'); startRound(); });
    if ($('btnChangeDiff')) $('btnChangeDiff').addEventListener('click', () => { openDiff(true); });
    $('btnResultQuit').addEventListener('click', () => { closeOverlay('ovResult'); openQuit(); });
    openOverlay('ovResult');
    if (mode === 'online') updateRematchUI();
  }

  // ---------- 난이도 ----------
  function updateDiffUI() {
    document.querySelectorAll('#diffSeg button').forEach(b => b.classList.toggle('on', b.dataset.diff === difficulty));
    $('aiDiffTag').textContent = difficulty;
  }
  function setDifficulty(d) {
    if (!DIFF_BASE[d]) return;
    difficulty = d;
    if (state && state.phase !== 'gameover') {
      state.difficulty = d;
      if (state.phase === 'user-turn') renderHand();   /* 난이도 변경 즉시 먹을 패 힌트 갱신 */
    }
    updateDiffUI(); saveSettings();
  }
  function openDiff(startAfter) {
    pendingDiffStart = !!startAfter;
    $('diffPick').innerHTML = ['초급', '중급', '고급', '프로'].map(d =>
      `<button type="button" class="diff-card ${d === difficulty ? 'on' : ''}" data-d="${d}"><b>${d}</b><span>승리 +${DIFF_BASE[d]}P</span></button>`).join('');
    $('diffDesc').textContent = DIFF_DESC[difficulty];
    /* 한 번 클릭/탭 = 바로 선택·적용·닫기 (결과 화면에서 열렸으면 그 난이도로 새 판 시작) */
    $('diffPick').querySelectorAll('.diff-card').forEach(b => {
      b.addEventListener('click', () => {
        const d = b.dataset.d;
        setDifficulty(d);
        Snd.play('click');
        closeOverlay('ovDiff');
        const startNow = pendingDiffStart;
        pendingDiffStart = false;
        if (startNow && state) { closeOverlay('ovResult'); startRound(); }
        toast('난이도 ' + difficulty + ' · 승리 +' + DIFF_BASE[difficulty] + 'P');
      });
    });
    openOverlay('ovDiff');
  }
  $('btnDiffCancel').addEventListener('click', () => {
    closeOverlay('ovDiff');
    if (pendingDiffStart && state) { openOverlay('ovResult'); }
    pendingDiffStart = false;
  });

  // ---------- 규칙 모달 ----------
  function buildRules() {
    $('ruleModal').innerHTML = `
      <h2>레드마 고스톱 규칙</h2>
      <div class="rules-grid">
        <section>
          <h3>한 판의 흐름</h3>
          <ul>
            <li>정통 2인 맞고 · 화투 48장(광 5 · 열끗 9 · 띠 10 · 피 24). 피 24장에는 11월 쌍피 1장·12월 쌍피 1장이 들어 있고, 쌍피는 피 2장으로 셉니다.</li>
            <li>나 10장 · 레드마 AI 10장 · 바닥 8장 · 더미 20장으로 시작합니다. 내 턴에 손패 1장을 내고(바닥 같은 월이 2장이면 가져올 1장을 고릅니다) 더미 1장을 뒤집습니다.</li>
            <li>바닥 같은 월 3장이 한꺼번에 모이면 뻑으로 남고, 남은 4번째 패를 가져가는 사람이 4장을 모두 획득합니다.</li>
            <li>기본 점수 <b>3점 이상</b>이면 턴이 끝날 때마다 <b>고</b>(계속) 또는 <b>스톱</b>(승리)을 고릅니다. 더미와 손패가 모두 떨어지면 마지막 행동자의 점수가 3점 이상일 때만 승리, 아니면 나가리(다음 판 ×2)입니다.</li>
          </ul>
        </section>
        <section>
          <h3>점수표</h3>
          <table class="rule-table">
            <tr><td>광 5장</td><td>15점</td></tr>
            <tr><td>광 4장</td><td>4점</td></tr>
            <tr><td>광 3장 (비광 없음)</td><td>3점</td></tr>
            <tr><td>비 3광 (12월 비광 포함)</td><td>2점</td></tr>
            <tr><td>고도리 (2월 꾀꼬리 · 4월 두견새 · 8월 기러기)</td><td>+5점</td></tr>
            <tr><td>열끗 5장부터</td><td>장수 − 4점</td></tr>
            <tr><td>띠 5장부터</td><td>장수 − 4점</td></tr>
            <tr><td>홍단(1·2·3) · 청단(6·9·10) · 초단(4·5·7)</td><td>각 +3점</td></tr>
            <tr><td>피 10장부터 (쌍피 = 2장)</td><td>피 수 − 9점</td></tr>
            <tr><td>9월 국진</td><td>열끗 ↔ 쌍피(2장) 전환</td></tr>
          </table>
        </section>
        <section>
          <h3>특수 규칙</h3>
          <ul>
            <li><span class="kbd">쪽</span> 바닥 같은 월 2장에 손패 1장을 붙여 3장을 한꺼번에 먹거나, 바닥에 그 월이 없는데 낸 패와 뒤집은 패가 같은 월이 되면 <b>상대 피 1장을 뺏습니다.</b></li>
            <li><span class="kbd">뻑</span> 바닥 1장 + 손패 1장으로 먹은 뒤 뒤집은 패가 같은 월이면 3장을 바닥에 남깁니다. <span class="kbd">자뻑</span>은 뻑을 낸 사람이 그 4번째 패를 가져가 <b>피 2장</b>, 남이 가져가면(<span class="kbd">뻑 먹기</span>) <b>피 1장</b>을 뺏습니다. 뻑을 3번 내면 <b>3뻑 승리</b>(기본 7점)입니다.</li>
            <li><span class="kbd">따닥</span> 바닥 2장 + 손패 1장(쪽)에 이어 뒤집은 패까지 같은 월이면 4장 모두 가져오고 <b>피 1장을 더 뺏습니다.</b></li>
            <li><span class="kbd">싹쓸이</span> 내 차례에 바닥을 모두 비우면 <b>상대 피 1장</b>을 더 뺏습니다.</li>
            <li><span class="kbd">흔들기</span> 손에 같은 월 3장이 있고 바닥에 그 월이 없을 때 선언 → 3장을 모두 내 획득 패로 가져오고(뒤집기 없이 턴 종료) 승리 시 <b>×2</b>.</li>
            <li><span class="kbd">폭탄</span> 손에 같은 월 3장 + 바닥에 그 월 1장 → 4장을 한꺼번에 가져오고 <b>×2</b>, 빈 턴 카드 <b>2장</b>을 받습니다. 빈 턴 카드는 뒤집기만 하는 턴입니다.</li>
            <li><span class="kbd">국진</span> 9월 열끗을 가진 사람은 자기 차례에 열끗 ↔ 쌍피(피 2장)로 바꿀 수 있습니다.</li>
          </ul>
        </section>
        <section>
          <h3>고 · 스톱과 박</h3>
          <ul>
            <li>기본 <b>3점 이상</b>부터 턴이 끝날 때마다 고/스톱을 고르며, 1고 <b>+1점</b> · 2고 <b>+2점</b> · 3고 이상 <b>+3점</b>에 <b>×2^(고−2)</b> (3고 ×2 · 4고 ×4 · 5고 ×8).</li>
            <li>고를 부른 뒤에는 직전 고 때보다 기본 점수가 <b>더 높아야</b> 다시 고/스톱을 고를 수 있고, 상대가 먼저 스톱하면 <b>고박 ×2</b>.</li>
            <li><b>피박 ×2</b> 피로 점수를 냈고 상대 피가 1~7장 · <b>광박 ×2</b> 광 점수가 있고 상대 광이 0장 · <b>멍박 ×2</b> 열끗 7장 이상.</li>
            <li><b>흔들기/폭탄 ×2</b>(횟수만큼) · <b>고박 ×2</b> · <b>나가리 이월 ×2</b>. 모든 배수는 곱합니다.</li>
          </ul>
        </section>
        <section style="grid-column:1/-1">
          <h3>포인트 안내</h3>
          <ul>
            <li><b>기본 승리 포인트</b> — 초급 +20P · 중급 +35P · 고급 +50P · 프로 +80P</li>
            <li><b>명장면 보너스</b> — 5광 달성 승리 +50P · 고도리 달성 승리 +30P · 3고 이상 달성 승리 +40P · 3연승 달성 +20P</li>
            <li><b>일일 상한 150P</b> — 하루 합계 150P까지 적립되며, 초과분은 이월되지 않습니다. 1P = 1원 가치 · 현금 환전 불가 · 구독 전용입니다. 포인트는 현금 베팅에 쓰지 않습니다.</li>
          </ul>
        </section>
      </div>
      <p class="rule-credit">화투 패 일러스트: Louie Mantia, Jr. · Marcus Richert · Spenĉjo — Wikimedia Commons Category:SVG Hwatu (CC BY-SA 4.0)</p>
      <div class="actions"><button type="button" class="act-btn primary" id="btnRuleClose">확인</button></div>`;
    $('btnRuleClose').addEventListener('click', () => { closeOverlay('ovRule'); Snd.play('click'); });
  }

  // ---------- 전체화면 / 원래대로(ESC) ----------
  /* 진짜 Fullscreen API 우선 — 미지원(아이폰 Safari 등)이나 iframe 권한 없음이면 CSS 풀스크린 fallback */
  let fsFallback = false;
  function fsEl() { return document.fullscreenElement || document.webkitFullscreenElement || null; }
  function isFsActive() { return !!fsEl() || fsFallback; }
  function applyFsUI() {
    const b = $('btnFs'); if (!b) return;
    const on = isFsActive();
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.setAttribute('aria-label', on ? '전체화면 해제' : '전체화면');
    b.setAttribute('title', on ? '원래대로 (ESC)' : '전체화면');
  }
  function setFsFallback(on) {
    fsFallback = !!on;
    document.body.classList.toggle('is-fs-fallback', fsFallback);
    applyFsUI();
  }
  function exitFs() {
    if (fsEl()) {
      try {
        const ex = document.exitFullscreen || document.webkitExitFullscreen;
        if (ex) { const r = ex.call(document); if (r && r.catch) r.catch(() => {}); }
      } catch (e) { /* noop */ }
    }
    if (fsFallback) setFsFallback(false);
    applyFsUI();
  }
  function enterFs() {
    const el = document.documentElement;
    const req = el.requestFullscreen || el.webkitRequestFullscreen;
    const enabled = document.fullscreenEnabled !== false && document.webkitFullscreenEnabled !== false;
    if (typeof req === 'function' && enabled) {
      let p = null;
      try { p = req.call(el); } catch (e) { setFsFallback(true); return; }
      if (p && typeof p.then === 'function') {
        p.then(() => applyFsUI()).catch(() => setFsFallback(true));
      } else {
        setTimeout(() => { if (!fsEl() && !fsFallback) setFsFallback(true); applyFsUI(); }, 260);
      }
      return;
    }
    setFsFallback(true);   /* 미지원/iframe 제한 → CSS 풀스크린 */
  }
  function toggleFs() { if (isFsActive()) exitFs(); else enterFs(); }
  ['fullscreenchange', 'webkitfullscreenchange'].forEach(ev => document.addEventListener(ev, () => {
    if (!fsEl() && fsFallback) setFsFallback(false);   /* ESC 등으로 API 전체화면 해제 → 상태 동기화 */
    applyFsUI();
  }));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && fsFallback) { e.preventDefault(); exitFs(); }   /* fallback에서도 ESC로 원래대로 */
  });

  // ---------- 그만하기 / 작별 ----------
  /* 나가기·그만하기 계열 버튼 — 이걸 첫 클릭하면 입장 나팔을 울리지 않고 즉시 취소한다 */
  const QUIT_CANCEL_SEL = '#btnQuit, #btnBackHub, #btnQuitConfirm, #btnQuitCancel, #ovQuit, #btnLeaveRoom, #btnResultQuit, #menuQuit, #menuPop';
  function cancelEntryBugle() {
    entryBuglePending = false;
    entryBugleWaiting = false;
    try { if (Snd.stopEntryBugle) Snd.stopEntryBugle(); } catch (e) { /* noop */ }
  }
  function leaveToHub() {
    cancelEntryBugle();
    exitFs();
    try { window.GostopGallop.stop(); } catch (e) {}
    try { window.parent.postMessage({ source: 'redgame-gostop', type: 'rg-back' }, '*'); } catch (e) {}
    /* 허브로 복귀 + 다음 입장 때 새 판이 준비되도록 게임 화면 초기화 */
    setTimeout(() => { try { location.replace(location.pathname + location.search); } catch (e) { try { location.reload(); } catch (e2) {} } }, 60);
  }
  function openQuit() {
    cancelEntryBugle();
    const p = loadPoints();
    if (mode === 'online' && online.active && !online.ended) {
      $('quitMsg').textContent = '대전에서 나가면 상대가 승리로 처리됩니다. 방을 나갈까요?';
      openOverlay('ovQuit'); return;
    }
    if (mode === 'online') {
      $('quitMsg').textContent = '유저 대전 로비를 나갔다 돌아오겠습니다.';
      openOverlay('ovQuit'); return;
    }
    $('quitMsg').textContent = state && state.phase !== 'gameover'
      ? '진행 중인 판은 저장되지 않습니다. 오늘 적립 ' + p.earned + 'P는 그대로 남아 있습니다.'
      : '오늘 적립 ' + p.earned + 'P는 그대로 남아 있습니다.';
    openOverlay('ovQuit');
  }
  $('btnQuitCancel').addEventListener('click', () => { closeOverlay('ovQuit'); Snd.play('click'); });
  $('btnQuitConfirm').addEventListener('click', () => {
    cancelEntryBugle();
    exitFs();
    closeAllOverlays();
    window.GostopGallop.stop();
    if (mode === 'online') { quitOnline(); return; }
    if (IS_EMBED) { leaveToHub(); return; }   /* 허브 안에서는 그만하기 → 레드겜 목록 복귀 */
    const p = loadPoints();
    $('byeMsg').textContent = '오늘 적립 ' + p.earned + 'P';
    $('byeSub').textContent = '1P = 1원 가치 · 현금 환전 불가 · 구독 전용 · 내일 다시 도전하세요!';
    openOverlay('ovBye');
  });
  $('btnRestart').addEventListener('click', () => {
    closeOverlay('ovBye');
    meta = { starter: 'user', round: 0, nagariCarry: false };
    startRound();
  });

  // ---------- 버튼 바인딩 ----------
  $('myHand').addEventListener('click', e => {
    const el = e.target.closest('.card[data-card]');
    if (el) onHandClick(el.dataset.card);
  });
  $('actionBar').addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.shake) { doShake(Number(t.dataset.shake)); return; }
    if (t.dataset.bomb) { doBomb(Number(t.dataset.bomb)); return; }
    if (t.dataset.bombturn) { doBombTurn(); return; }
    if (t.dataset.gukjini) { doToggleGukjini(); return; }
  });
  $('floor').addEventListener('click', e => {
    const el = e.target.closest('.card[data-floor]');
    if (el) {
      const c = D.byId[el.dataset.floor];
      toast(c.name + ' · ' + (c.kind === 'gwang' ? '광' : c.kind === 'yeolk' ? (c.bird ? '고도리(열끗)' : '열끗') : c.kind === 'tti' ? c.short : c.kind === 'dpi' ? '쌍피' : '피'));
    }
  });
  $('diffSeg').addEventListener('click', e => {
    const b = e.target.closest('button[data-diff]'); if (!b) return;
    setDifficulty(b.dataset.diff);
    Snd.play('click');
    toast('난이도 ' + difficulty + ' · 승리 +' + DIFF_BASE[difficulty] + 'P');
    if (state && state.phase !== 'gameover') { renderAI(); renderTurnHint(); }
  });
  $('btnRule').addEventListener('click', () => { buildRules(); openOverlay('ovRule'); Snd.play('click'); });
  $('btnTheme').addEventListener('click', () => {
    Snd.play('click');
    if (IS_EMBED) { try { window.parent.postMessage({ source: 'redgame-gostop', type: 'rg-toggle-theme' }, '*'); } catch (e) {} return; }
    theme = theme === 'dark' ? 'light' : 'dark';
    applyTheme(); saveSettings();
  });
  const backHub = $('btnBackHub');
  if (backHub) backHub.addEventListener('click', (ev) => {
    cancelEntryBugle();
    exitFs();
    if (!IS_EMBED) return;                      /* 단독 페이지: ../../index.html#redgame 로 바로 이동 */
    ev.preventDefault();
    leaveToHub();
  });
  $('btnFs').addEventListener('click', () => { Snd.play('click'); toggleFs(); });
  window.addEventListener('message', (ev) => {
    const d = ev.data;
    if (!d || typeof d !== 'object') return;
    if (d.type === 'rg-theme' && (d.theme === 'dark' || d.theme === 'light')) {
      theme = d.theme;
      applyTheme();
    }
  });
  $('btnSound').addEventListener('click', () => {
    soundOn = !soundOn;
    Snd.setEnabled(soundOn);
    if (!soundOn) entryBuglePending = false;   /* 소리 OFF — 대기 중인 입장 나팔도 취소 */
    applySoundUI(); saveSettings();
    if (soundOn) Snd.play('click');
  });
  $('btnQuit').addEventListener('click', () => { cancelEntryBugle(); openQuit(); Snd.play('click'); });

  // ---------- ☰ 메뉴 (모바일·폴드: 테마 · 규칙 · 그만하기) ----------
  function setMenuOpen(open) {
    const mp = $('menuPop'), mb = $('btnMenu');
    if (mp) mp.hidden = !open;
    if (mb) mb.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  $('btnMenu').addEventListener('click', (e) => {
    e.stopPropagation();
    Snd.play('click');
    setMenuOpen($('menuPop').hidden);
  });
  $('menuTheme').addEventListener('click', () => { setMenuOpen(false); $('btnTheme').click(); });
  $('menuRule').addEventListener('click', () => { setMenuOpen(false); $('btnRule').click(); });
  $('menuQuit').addEventListener('click', () => { setMenuOpen(false); cancelEntryBugle(); openQuit(); Snd.play('click'); });
  document.addEventListener('pointerdown', (e) => {
    const mp = $('menuPop'), mb = $('btnMenu');
    if (!mp || mp.hidden) return;
    if (mp.contains(e.target) || (mb && mb.contains(e.target))) return;
    setMenuOpen(false);
  });
  document.addEventListener('keydown', (e) => { const mp = $('menuPop'); if (e.key === 'Escape' && mp && !mp.hidden) setMenuOpen(false); });

  // ---------- 화면 높이 맞춤 (모바일·폴드·짧은 화면) ----------
  /* 좌석/바닥/손패가 서로 겹치거나 잘리지 않도록 컴팩트 치수를 단계적으로 줄이고,
     그래도 안 들어가면 is-scroll 로 자연 스크롤(모든 패 온전히 표시)로 전환한다. */
  const FIT_VARS = ['--cap-w', '--hand-w', '--floor-w', '--gap-hand', '--gap-floor'];
  function layoutFits() {
    const table = $('table'), ai = $('aiZone'), me = $('myZone'), floorEl = $('floor'), hint = $('turnHint'), center = document.querySelector('.center');
    if (!table || !ai || !me || !floorEl || !hint || !center) return true;
    const R = el => el.getBoundingClientRect();
    const a = R(ai), m = R(me), f = R(floorEl), h = R(hint), c = R(center), t = R(table);
    if (a.bottom > c.top + 0.5) return false;
    if (f.top < c.top - 0.5 || h.bottom > c.bottom + 0.5) return false;
    if (f.bottom > h.top + 0.5) return false;
    if (h.bottom > m.top + 0.5) return false;
    if (a.bottom > m.top + 0.5) return false;
    if (floorEl.scrollHeight > floorEl.clientHeight + 1) return false;
    if (table.scrollHeight > table.clientHeight + 1) return false;
    const cards = floorEl.querySelectorAll('.card');
    for (let i = 0; i < cards.length; i++) {
      const r = R(cards[i]);
      if (r.top < f.top - 0.6 || r.bottom > f.bottom + 0.6 || r.left < f.left - 0.6 || r.right > f.right + 0.6) return false;
    }
    return true;
  }
  function applyWmSize() {
    const centerEl = document.querySelector('.center');
    const wm = centerEl && centerEl.querySelector('.wm-inner');
    if (!centerEl || !wm) return;
    const ch = centerEl.clientHeight, cw = centerEl.clientWidth;
    if (ch <= 0) return;
    const w = Math.max(72, Math.min(340, Math.round(Math.min(ch * 0.62, cw * 0.42))));
    wm.style.setProperty('--wm-w', w + 'px');
  }
  function fitLayout() {
    const root = document.documentElement;
    if (!$('table')) return;
    document.body.classList.remove('is-scroll');
    FIT_VARS.forEach(v => root.style.removeProperty(v));
    const compact = window.matchMedia('(max-width: 900px), (max-height: 760px)').matches;
    if (compact) {
      const cs = getComputedStyle(root);
      const base = {};
      FIT_VARS.forEach(v => { base[v] = parseFloat(cs.getPropertyValue(v)); });
      fitFloor();
      if (!layoutFits()) {
        let ok = false;
        for (let k = 0.96; k >= 0.70 - 1e-9; k -= 0.04) {
          FIT_VARS.forEach(v => {
            const b = base[v]; if (!isFinite(b)) return;
            const isGap = (v === '--gap-hand' || v === '--gap-floor');
            root.style.setProperty(v, (isGap ? Math.max(2, Math.round(b * k)) : Math.round(b * k)) + 'px');
          });
          fitFloor();
          if (layoutFits()) { ok = true; break; }
        }
        if (!ok) {
          /* 극단적으로 공간이 부족 — 겹침/잘림 대신 자연 스크롤 */
          FIT_VARS.forEach(v => root.style.removeProperty(v));
          document.body.classList.add('is-scroll');
          fitFloor();
        }
      }
    } else {
      fitFloor();
    }
    applyWmSize();
  }

  function applyTheme() {
    document.body.dataset.theme = theme;
    const b = $('btnTheme');
    b.querySelector('.ic').textContent = theme === 'dark' ? '🌙' : '☀️';
    b.querySelector('.lbl').textContent = theme === 'dark' ? '다크' : '라이트';
    const mi = $('menuThemeIc'), mt = $('menuThemeTxt');
    if (mi) mi.textContent = theme === 'dark' ? '☀️' : '🌙';
    if (mt) mt.textContent = theme === 'dark' ? '라이트 모드' : '다크 모드';
    document.querySelector('meta[name="theme-color"]').setAttribute('content', theme === 'dark' ? '#04100b' : '#ecdfc6');
  }
  function applySoundUI() {
    const b = $('btnSound');
    b.querySelector('.ic').textContent = soundOn ? '🔊' : '🔇';
    b.querySelector('.lbl').textContent = soundOn ? '소리' : '꺼짐';
    b.classList.toggle('off', !soundOn);
  }

  // ---------- 라운드 시작 ----------
  function startRound() {
    closeAllOverlays();
    window.GostopGallop.stop();
    const el = $('banner'); el.className = ''; el.innerHTML = '';
    meta.round++;
    scoredResult = null;
    animBusy = false;
    clearAnimLayer();
    meta._scoredFor = null; meta._pts = null;
    const seed = (Date.now() ^ (meta.round * 7919) ^ Math.floor(Math.random() * 1e9)) & 0x7fffffff;
    state = E.newGame({ starter: meta.starter, difficulty, seed, nagariCarry: meta.nagariCarry });
    renderAll();
    Snd.play('flip');
    playEntryBugleOnce();
    drive();
  }

  // ---------- 입장 나팔 ----------
  function playEntryBugleOnce() {
    if (!soundOn) { entryBuglePending = false; return; }
    /* 허브가 이미 재생(?bugle=played) → 이번 입장 나팔 1회만 겹침 방지 (다음 판부터는 정상 재생) */
    if (entryBugleSuppressOnce) { entryBugleSuppressOnce = false; entryBuglePending = false; return; }
    if (Snd.isUnlocked() && Snd.horseState().loaded.entryBugle && Snd.playEntryBugle()) { entryBuglePending = false; return; }
    /* 아직 AudioContext 잠김·버퍼 미로딩 → HTMLAudioElement 자동재생을 즉시 시도하고,
       차단되면 기존처럼 첫 클릭/터치(unlock) 때 WebAudio 버퍼로 폴백 */
    entryBuglePending = true;
    const p = Snd.playEntryBugleImmediate ? Snd.playEntryBugleImmediate() : null;
    if (p && typeof p.then === 'function') {
      p.then(ok => {
        if (ok) { entryBuglePending = false; entryBugleWaiting = false; return; }
        if (!entryBuglePending || !soundOn) return;
        waitEntryBugleUnlock();
      });
    } else {
      waitEntryBugleUnlock();
    }
  }
  function waitEntryBugleUnlock() {
    if (!entryBuglePending || entryBugleWaiting) return;
    if (!soundOn) { entryBuglePending = false; return; }
    if (!Snd.isUnlocked()) return;   /* 아직 잠김 — 첫 클릭/터치에서 다시 불린다 */
    entryBugleWaiting = true;
    let tries = 0;
    (function tick() {
      tries++;
      if (!entryBuglePending) { entryBugleWaiting = false; return; }
      if (!soundOn) { entryBuglePending = false; entryBugleWaiting = false; return; }
      if (Snd.entryAudioBusy && Snd.entryAudioBusy()) {
        if (tries > 100) { entryBugleWaiting = false; return; }
        setTimeout(tick, 40); return;
      }
      if (Snd.horseState().loaded.entryBugle) {
        if (Snd.playEntryBugle()) entryBuglePending = false;
        entryBugleWaiting = false;
        return;
      }
      if (tries > 100) { entryBugleWaiting = false; entryBuglePending = false; return; }   /* 로딩 실패 → 조용히 포기 */
      setTimeout(tick, 40);
    })();
  }

  // ==================== 유저 대전 (온라인 1:1) ====================
  function defaultNick() {
    let n = '';
    try { n = localStorage.getItem(NICK_KEY) || ''; } catch (e) { /* noop */ }
    if (!n) {
      try {
        const tk = localStorage.getItem('sb-ggblsbarjqlquujqvfdw-auth-token');
        if (tk) {
          const o = JSON.parse(tk);
          const u = (o && o.user) || {};
          n = (u.user_metadata && (u.user_metadata.nickname || u.user_metadata.name)) || (u.email ? String(u.email).split('@')[0] : '');
        }
      } catch (e) { /* noop */ }
    }
    if (!n) {
      try {
        if (IS_EMBED && window.parent && window.parent !== window) {
          const p = window.parent.SUPA && window.parent.SUPA.profile;
          if (p && p.nickname) n = p.nickname;
        }
      } catch (e) { /* noop */ }
    }
    return window.GostopNet ? window.GostopNet.sanitizeNick(n) : String(n || '').slice(0, 12);
  }
  function ensureNickInput() {
    const el = $('lobbyNick');
    let v = window.GostopNet.sanitizeNick(el.value);
    if (!v) {
      v = defaultNick() || ('플레이어' + Math.floor(1000 + Math.random() * 9000));
      el.value = v;
    }
    return v;
  }
  function readNick() {
    const v = ensureNickInput();
    try { localStorage.setItem(NICK_KEY, v); } catch (e) { /* noop */ }
    return v;
  }

  /* ===== 계정 식별 키 (온라인 1:1 — 같은 계정으로 접속한 두 기기의 자기 대전 차단) =====
     우선순위: 로그인 고유 ID(user.id) → 이메일(email) → (비로그인) 정규화한 닉네임/아이디.
     - 닉네임은 앞뒤·연속 공백과 대소문자를 정리해 비교한다 (' EnterPath1 ' == 'enterpath1').
     - '손님'·'guest' 같은 공용 기본값은 계정으로 보지 않는다 — 서로 다른 두 사람이 막히지 않게. */
  const GENERIC_NICKS = { '': 1, '손님': 1, '게스트': 1, 'guest': 1, '플레이어': 1, 'player': 1, '익명': 1, 'anonymous': 1, 'unknown': 1 };
  const ACCOUNT_BLOCK_MSG = '같은 계정끼리는 대전할 수 없어요. 다른 계정으로 접속해 주세요.';
  function normalizeNickKey(n) {
    return String(n == null ? '' : n).replace(/\s+/g, ' ').trim().toLowerCase();
  }
  function readAuthAccount() {
    let uid = '', email = '';
    const take = (u, e) => {
      if (!uid && u) uid = String(u).trim();
      if (!email && e) email = String(e).trim().toLowerCase();
    };
    /* 1) 허브(redmaai.com) 부모 창이 들고 있는 로그인 세션/프로필 */
    try {
      if (IS_EMBED && window.parent && window.parent !== window) {
        const S = window.parent.SUPA;
        if (S) {
          const u = S.session && S.session.user;
          if (u) take(u.id, u.email);
          if (S.profile) take(S.profile.user_id, S.profile.email);
        }
      }
    } catch (e) { /* noop */ }
    /* 2) 같은 출처 localStorage 의 Supabase auth 토큰 (단독 접속·새로고침 뒤에도 동일) */
    try {
      const keys = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && /^sb-.*-auth-token$/.test(k)) keys.push(k);
      }
      const known = 'sb-ggblsbarjqlquujqvfdw-auth-token';
      keys.sort((a, b) => (a === known ? -1 : 0) - (b === known ? -1 : 0));
      for (let i = 0; i < keys.length && !uid && !email; i++) {
        try {
          const o = JSON.parse(localStorage.getItem(keys[i]) || 'null');
          const u = o && o.user;
          if (u) take(u.id, u.email);
        } catch (e) { /* noop */ }
      }
    } catch (e) { /* noop */ }
    if (uid) return 'id:' + uid;
    if (email) return 'email:' + email;
    return '';
  }
  /* 계정 키는 공개 채널(presence·broadcast)로 오가므로 이메일·user.id 원문 대신 단방향 해시만 싣는다 */
  function hashAccountRaw(raw) {
    let h1 = 2166136261, h2 = 5381;
    for (let i = 0; i < raw.length; i++) {
      const c = raw.charCodeAt(i);
      h1 ^= c; h1 = Math.imul(h1, 16777619);
      h2 = (Math.imul(h2, 33) ^ c) >>> 0;
    }
    return 'g1-' + (h1 >>> 0).toString(36) + '-' + (h2 >>> 0).toString(36);
  }
  function myAccountKey() {
    const auth = readAuthAccount();
    if (auth) return hashAccountRaw(auth);
    const n = normalizeNickKey(readNick());
    if (GENERIC_NICKS[n]) return '';
    return hashAccountRaw('nick:' + n);
  }
  function sameAccountKey(a, b) {
    a = String(a || '').trim(); b = String(b || '').trim();
    return !!(a && b && a === b);
  }

  function lobbyMsg(text, cls) {
    const el = $('lobbyMsg');
    if (!el) return;
    el.textContent = text || '';
    el.className = 'mp-lobby-msg' + (cls ? ' ' + cls : '');
  }

  async function copyText(t) {
    try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(t); return true; } } catch (e) { /* noop */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy'); ta.remove(); return ok;
    } catch (e) { return false; }
  }
  function inviteLink(code) {
    try { const u = new URL(location.href); u.searchParams.set('room', code); u.hash = ''; return u.toString(); }
    catch (e) { return location.pathname + '?room=' + code; }
  }

  function renderOnlineInfo() {
    const info = $('mpInfo');
    if (!info) return;
    if (mode === 'online' && online.active && !online.ended) {
      info.hidden = false;
      info.textContent = '방 ' + online.code + ' · ' + (online.myNick || '나') + ' vs ' + (online.oppNick || '상대');
      const rc = $('roomChip'); if (rc) { rc.hidden = false; rc.textContent = '방 ' + online.code; }
    } else if (mode === 'online' && online.code && online.role === 'host' && online.session) {
      info.hidden = false;
      info.textContent = '방 ' + online.code + ' · 입장 대기 중';
      const rc = $('roomChip'); if (rc) { rc.hidden = false; rc.textContent = '방 ' + online.code; }
    } else {
      info.hidden = true; info.textContent = '';
      const rc = $('roomChip'); if (rc) { rc.hidden = true; rc.textContent = ''; }
    }
    const bt = $('btnLobbyTxt');
    if (bt) bt.textContent = (mode === 'online' && online.code) ? ('방 ' + online.code) : '방·매칭';
  }

  function syncModeUI() {
    document.body.classList.toggle('mode-online', mode === 'online');
    document.querySelectorAll('#modeSeg button, #modeSegModal button').forEach(b => b.classList.toggle('on', b.dataset.mode === mode));
    $('diffSeg').hidden = (mode === 'online');
    $('btnLobby').hidden = (mode !== 'online');
    const op = $('oppName'); if (op) op.textContent = oppName();
    const dt = $('aiDiffTag'); if (dt) dt.hidden = (mode === 'online');
    renderOnlineInfo();
  }

  function renderLobbyDiff() {
    const box = $('lobbyDiffPick'); if (!box) return;
    box.innerHTML = ['초급', '중급', '고급', '프로'].map(d =>
      `<button type="button" class="diff-card ${d === difficulty ? 'on' : ''}" data-d="${d}"><b>${d}</b><span>승리 +${DIFF_BASE[d]}P</span></button>`).join('');
    box.querySelectorAll('.diff-card').forEach(b => b.addEventListener('click', () => {
      setDifficulty(b.dataset.d); Snd.play('click'); renderLobbyDiff();
      toast('난이도 ' + difficulty + ' · 승리 +' + DIFF_BASE[difficulty] + 'P');
    }));
  }

  function syncLobbyPanes() {
    document.querySelectorAll('#modeSegModal button').forEach(b => b.classList.toggle('on', b.dataset.mode === mode));
    const isAi = mode !== 'online';
    $('lobbyAiPane').hidden = !isAi;
    $('lobbyOnlinePane').hidden = isAi;
    if (isAi) renderLobbyDiff();
    const inRoom = mode === 'online' && online.active && !online.ended && !!online.session;
    $('lobbyInRoom').hidden = !inRoom;
    $('lobbyOnlineSteps').hidden = inRoom;
    if (inRoom) {
      $('inRoomCode').textContent = online.code;
      $('inRoomWait').textContent = '대전 중 · ' + (online.oppNick || '상대');
    }
  }

  function openLobby() {
    const el = $('lobbyNick');
    if (!el.value) el.value = online.myNick || defaultNick() || ('플레이어' + Math.floor(1000 + Math.random() * 9000));
    syncLobbyPanes();
    openOverlay('ovLobby');
  }

  function setMode(next) {
    if (next !== 'ai' && next !== 'online') return;
    if (next === mode) { syncModeUI(); syncLobbyPanes(); return; }
    if (mode === 'online') {
      leaveAllOnline();
      online = freshOnline();
      document.body.classList.remove('mp-idle');
      $('mpStandby').hidden = true;
    }
    mode = next;
    if (mode === 'online') {
      online.myNick = readNick();
      state = null;                       /* AI 판은 내려 두고 로비 화면 */
      document.body.classList.add('mp-idle');
      $('mpStandby').hidden = false;
      $('logLine').textContent = '';
      const ab0 = $('aiTurnBadge'); if (ab0) ab0.classList.remove('on');
      lobbyMsg('');
      syncModeUI();
      openLobby();
    } else {
      document.body.classList.remove('mp-idle');
      $('mpStandby').hidden = true;
      closeOverlay('ovLobby');
      syncModeUI();
      startRound();
      toast('AI 대전 · ' + difficulty);
    }
  }

  function stopJoinTimer() { if (online.joinTimer) { clearInterval(online.joinTimer); online.joinTimer = null; } }
  function stopAckTimer() { if (online.ackTimer) { clearInterval(online.ackTimer); online.ackTimer = null; } }
  function stopTurnTimer() { if (online.turnTimer) { clearInterval(online.turnTimer); online.turnTimer = null; } }
  function stopGoneTick() { if (online.goneTick) { clearInterval(online.goneTick); online.goneTick = null; } }
  function stopHeartbeat() { if (online.hbTimer) { clearInterval(online.hbTimer); online.hbTimer = null; } }
  /* 앱 레벨 생존 신호 — 2초마다 서로 hb 브로드캐스트, 5.5초 넘게 상대 소식이 없으면 끊김으로 간주 */
  function startHeartbeat() {
    stopHeartbeat();
    online.lastOppSeen = Date.now();
    online.hbTimer = setInterval(() => {
      if (!online.active || online.ended || !online.session) { stopHeartbeat(); return; }
      online.session.send('hb', { gameId: online.gameId });
    }, 2000);
  }
  function touchOppAlive() {
    online.lastOppSeen = Date.now();
    if (online.goneTimer || online.goneDeadline) onOppPresenceBack();
  }
  function stopMatch() {
    online.matchToken++;
    const l = online.lobby; online.lobby = null;
    if (l) { try { l.leave(); } catch (e) { /* noop */ } }
    $('matchStatus').hidden = true; $('matchActions').hidden = true;
  }

  async function leaveRoomSession() {
    stopJoinTimer(); stopAckTimer(); stopTurnTimer(); stopGoneTick(); stopHeartbeat();
    if (online.hostWaitTimer) { clearTimeout(online.hostWaitTimer); online.hostWaitTimer = null; }
    if (online.goneTimer) { clearTimeout(online.goneTimer); online.goneTimer = null; }
    online.goneDeadline = 0;
    $('mpReconnect').hidden = true;
    const s = online.session; online.session = null;
    if (s) { try { await s.leave(); } catch (e) { /* noop */ } }
  }
  async function leaveAllOnline() {
    stopMatch();
    await leaveRoomSession();
    online.active = false; online.ended = false; online.session = null;
    online.code = ''; online.role = null; online.gameId = 0; online.queue = [];
    online.applying = false; online.sending = false;
  }

  /* ---------- 방 만들기 / 코드 입장 ---------- */
  async function hostCreateRoom(code, opts) {
    if (!window.GostopNet) return;
    opts = opts || {};
    await leaveRoomSession();
    online.role = 'host'; online.code = code; online.myNick = readNick(); online.oppNick = ''; online.oppCid = null;
    online.accountKey = myAccountKey(); online.oppAccountKey = ''; online.presence = [];
    online.acked = false; online.startInfo = null; online.gameId = 0; online.active = false; online.ended = false;
    $('roomCodeText').textContent = code;
    $('roomWaitText').textContent = '상대 입장 대기 중…';
    $('roomBox').hidden = false;
    $('lobbyCodeInput').value = '';
    lobbyMsg('방 연결 중…');
    syncLobbyPanes(); renderOnlineInfo();
    const sess = await window.GostopNet.openRoom({
      code, role: 'host', nick: online.myNick, cid: window.GostopNet.getCid(), accountKey: online.accountKey,
      onMessage: handleRoomMessage, onPresence: handleRoomPresence,
      onStatus: (st) => { if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') lobbyMsg('방 연결에 실패했습니다 — 다시 시도해 주세요.', 'err'); }
    });
    if (!sess) {
      if (online.code === code) { online.code = ''; online.role = null; $('roomBox').hidden = true; }
      lobbyMsg('방을 열지 못했습니다 — 잠시 후 다시 시도해 주세요.', 'err');
      syncLobbyPanes(); renderOnlineInfo();
      return;
    }
    if (online.role !== 'host' || online.code !== code) { try { sess.leave(); } catch (e) {} return; }
    online.session = sess;
    if (opts.quick) {
      online.hostWaitTimer = setTimeout(() => {
        online.hostWaitTimer = null;
        if (!online.active && online.session && online.code === code) {
          cancelWaitingRoom();
          lobbyMsg('상대가 입장하지 않았습니다 — 다시 빠른 매칭을 눌러 주세요.', 'err');
        }
      }, 10000);
    }
    lobbyMsg('방 코드 ' + code + ' — 상대가 입장하면 바로 시작합니다.', 'ok');
    syncLobbyPanes(); renderOnlineInfo();
  }

  async function guestJoinRoom(rawCode) {
    if (!window.GostopNet) return;
    const code = window.GostopNet.normalizeCode(rawCode);
    if (!window.GostopNet.validCode(code)) { lobbyMsg('영문·숫자 4자리 방 코드를 입력해 주세요.', 'err'); return; }
    await leaveRoomSession();
    online.role = 'guest'; online.code = code; online.myNick = readNick(); online.oppNick = ''; online.oppCid = null;
    online.accountKey = myAccountKey(); online.oppAccountKey = ''; online.presence = [];
    online.active = false; online.ended = false; online.gameId = 0; online.queue = [];
    lobbyMsg('방 ' + code + ' 에 입장하는 중…');
    const sess = await window.GostopNet.openRoom({
      code, role: 'guest', nick: online.myNick, cid: window.GostopNet.getCid(), accountKey: online.accountKey,
      onMessage: handleRoomMessage, onPresence: handleRoomPresence
    });
    if (!sess) {
      if (online.code === code) { online.code = ''; online.role = null; }
      lobbyMsg('방 연결에 실패했습니다 — 코드를 확인해 주세요.', 'err');
      renderOnlineInfo();
      return;
    }
    if (online.role !== 'guest' || online.code !== code) { try { sess.leave(); } catch (e) {} return; }
    online.session = sess;
    /* ① 같은 계정(다른 기기)이 방 주인이면 입장 즉시 차단 — 방 상태는 건드리지 않고 게스트만 로비로 복귀 */
    const hostNow = (sess.presence ? sess.presence() : []);
    if (hostNow.some(e => sameAccountKey(e.accountKey, online.accountKey))) { blockSameAccountJoin(); return; }
    let tries = 0;
    stopJoinTimer();
    const sendJoin = () => { if (online.session && online.code === code) online.session.send('join', { nick: online.myNick, cid: window.GostopNet.getCid(), accountKey: online.accountKey }); };
    sendJoin();
    online.joinTimer = setInterval(() => {
      if (online.active || !online.session || online.code !== code) { stopJoinTimer(); return; }
      tries++;
      sendJoin();
      if (tries === 5) lobbyMsg('방 주인을 찾는 중… 코드를 확인해 주세요.');
      if (tries >= 20) { stopJoinTimer(); lobbyMsg('방을 찾을 수 없습니다 — 코드를 확인해 주세요.', 'err'); }
    }, 700);
    lobbyMsg('방 ' + code + ' 에 입장 — 상대 시작을 기다리는 중…');
    renderOnlineInfo(); syncLobbyPanes();
  }

  /* 같은 계정 차단 — 게스트는 방에서 빠져나와 안내 문구를 띄우고 로비로 복귀 (호스트의 방·대기 상태는 유지) */
  async function blockSameAccountJoin() {
    if (online.role !== 'guest' || online.active) return;
    stopJoinTimer();
    await leaveRoomSession();
    online.role = null; online.code = ''; online.oppNick = ''; online.oppCid = null; online.oppAccountKey = ''; online.presence = [];
    lobbyMsg(ACCOUNT_BLOCK_MSG, 'err');
    toast(ACCOUNT_BLOCK_MSG);
    renderOnlineInfo(); syncLobbyPanes();
  }

  async function cancelWaitingRoom() {
    const code = online.code;
    if (online.hostWaitTimer) { clearTimeout(online.hostWaitTimer); online.hostWaitTimer = null; }
    online.code = ''; online.role = null;
    await leaveRoomSession();
    $('roomBox').hidden = true;
    $('roomWaitText').textContent = '상대 입장 대기 중…';
    lobbyMsg(code ? '방 ' + code + ' 을 닫았습니다.' : '');
    renderOnlineInfo(); syncLobbyPanes();
  }

  /* ---------- 판 시작 (호스트가 seed·starter 를 정해 브로드캐스트) ---------- */
  function hostStartNewRound(opts) {
    if (online.role !== 'host' || !online.session) return;
    opts = opts || {};
    const seed = (Date.now() ^ Math.floor(Math.random() * 1e9)) & 0x7fffffff;
    const gameId = (online.gameId || 0) + 1;
    const info = {
      type: 'start', gameId, seed,
      starter: opts.starter || 'host',
      nagariCarry: !!opts.nagariCarry,
      hostNick: online.myNick || '호스트', guestNick: online.oppNick || '게스트',
      hostAccountKey: online.accountKey || '', guestAccountKey: online.oppAccountKey || ''
    };
    online.startInfo = info; online.acked = false;
    online.session.send('start', info);
    stopAckTimer();
    let n = 0;
    online.ackTimer = setInterval(() => {
      if (online.acked || !online.session) { stopAckTimer(); return; }
      n++;
      if (n > 10) { stopAckTimer(); return; }
      online.session.send('start', online.startInfo || info);
    }, 700);
    startOnlineRound(info);
  }

  function startOnlineRound(info) {
    if (online.hostWaitTimer) { clearTimeout(online.hostWaitTimer); online.hostWaitTimer = null; }
    closeAllOverlays();
    window.GostopGallop.stop();
    const el = $('banner'); el.className = ''; el.innerHTML = '';
    clearAnimLayer();
    animBusy = false; aiLock = false;
    document.body.classList.remove('mp-idle');
    $('mpStandby').hidden = true;
    online.active = true; online.ended = false;
    online.gameId = info.gameId; online.seq = 0; online.queue = []; online.applying = false; online.sending = false;
    online.rematchMe = false; online.rematchOpp = false;
    online.round = (online.round || 0) + 1;
    if (online.role === 'host') online.oppNick = window.GostopNet.sanitizeNick(info.guestNick) || online.oppNick || '게스트';
    else online.oppNick = window.GostopNet.sanitizeNick(info.hostNick) || online.oppNick || '호스트';
    online.starterRole = info.starter === 'guest' ? 'guest' : 'host';
    const localStarter = (online.starterRole === online.role) ? 'user' : 'ai';
    meta = { starter: localStarter, round: online.round, nagariCarry: !!info.nagariCarry };
    meta._scoredFor = null; meta._pts = null;
    /* 같은 seed 로 같은 셔플 → 호스트는 그대로, 게스트는 자리를 맞바꿔(mirror) 로컬 'user' = 내 손패 */
    let fresh = E.newGame({ starter: online.starterRole === 'host' ? 'user' : 'ai', difficulty: '유저 대전', seed: info.seed, nagariCarry: !!info.nagariCarry, autoGukjini: false });
    if (online.role === 'guest') fresh = mirrorState(fresh);
    state = fresh;
    online.timerKey = ''; online.timeoutFired = false; online.deadline = Date.now() + TURN_MS;
    startHeartbeat();
    syncModeUI();
    renderAll();
    Snd.play('flip');
    playEntryBugleOnce();
    startTurnTimer();
    renderOnlineInfo();
    toast('대전 시작 — ' + oppName() + ' · 방 ' + online.code);
    drive();
  }

  /* ---------- 방 메시지 / 프레즌스 ---------- */
  function handleRoomMessage(msg) {
    if (!msg || typeof msg !== 'object' || !window.GostopNet) return;
    const t = msg.type;
    if (msg.from && msg.from !== online.role && online.active) touchOppAlive();
    if (t === 'hb') return;
    if (t === 'start') {
      if (online.role !== 'guest' || !online.session) return;
      if (online.active && online.gameId === msg.gameId) { online.session.send('ack', { gameId: msg.gameId }); return; }
      if (typeof msg.seed !== 'number' || !msg.gameId) return;
      /* ③ 게스트 이중 방어 — 방 주인이 같은 계정이면 시작을 받지 않는다 */
      if (!online.active && sameAccountKey(msg.hostAccountKey, online.accountKey)) { blockSameAccountJoin(); return; }
      online.oppNick = window.GostopNet.sanitizeNick(msg.hostNick) || online.oppNick || '호스트';
      online.oppAccountKey = msg.hostAccountKey || online.oppAccountKey || '';
      online.session.send('ack', { gameId: msg.gameId });
      startOnlineRound(msg);
      return;
    }
    if (t === 'ack') {
      if (online.role === 'host' && msg.gameId === online.gameId) { online.acked = true; stopAckTimer(); }
      return;
    }
    if (t === 'join') {
      if (online.role === 'host' && !online.active && online.session) {
        /* ③ 호스트 이중 방어 — 같은 계정의 join 은 즉시 거절(join_reject)하고 방·대기 상태는 그대로 둔다 */
        const gKey = String(msg.accountKey || ((online.presence || []).find(e => e.cid === msg.cid) || {}).accountKey || '');
        if (sameAccountKey(gKey, online.accountKey)) {
          online.session.send('join_reject', { reason: 'same_account', toCid: msg.cid || '', gameId: 0 });
          lobbyMsg(ACCOUNT_BLOCK_MSG, 'err');
          return;
        }
        const n = window.GostopNet.sanitizeNick(msg.nick);
        if (n) online.oppNick = n;
        if (msg.cid) online.oppCid = msg.cid;
        online.oppAccountKey = gKey;
        if (!online.active) hostStartNewRound({ starter: 'host' });
      }
      return;
    }
    if (t === 'join_reject') {
      if (online.role !== 'guest' || online.active) return;
      if (msg.toCid && msg.toCid !== window.GostopNet.getCid()) return;
      if (msg.reason === 'same_account') blockSameAccountJoin();
      return;
    }
    if (t === 'action') { handleRemoteAction(msg); return; }
    if (t === 'rematch') {
      if (msg.gameId !== online.gameId || msg.actor === online.role) return;
      online.rematchOpp = true;
      updateRematchUI();
      hostMaybeStartRematch();
      return;
    }
    if (t === 'bye') {
      if (msg.actor !== online.role && online.active && !online.ended) opponentLeft(true);
      return;
    }
    if (t === 'sync_req') { sendSyncState(); return; }
    if (t === 'sync_state') { applySyncState(msg); return; }
  }

  function handleRoomPresence(list) {
    if (!online.session || !window.GostopNet) return;
    const others = (list || []).filter(e => e.cid !== window.GostopNet.getCid());
    online.presence = others;
    /* ① 게스트 대기 중 — 방 주인이 같은 계정이면 입장 즉시 차단 */
    if (online.role === 'guest' && !online.active) {
      if (others.some(e => sameAccountKey(e.accountKey, online.accountKey))) blockSameAccountJoin();
      return;
    }
    if (online.role === 'host' && !online.active) {
      if (others.length) {
        /* ③ 같은 계정의 다른 기기는 거절 — 방은 그대로 열어 두고 다른 계정의 입장을 계속 기다린다 */
        const sameOnes = others.filter(e => sameAccountKey(e.accountKey, online.accountKey));
        const okOnes = others.filter(e => !sameAccountKey(e.accountKey, online.accountKey));
        if (sameOnes.length) {
          sameOnes.forEach(g => { if (online.session) online.session.send('join_reject', { reason: 'same_account', toCid: g.cid, gameId: 0 }); });
          lobbyMsg(ACCOUNT_BLOCK_MSG, 'err');
        }
        if (!okOnes.length) return;
        const g = okOnes[0];
        online.oppNick = window.GostopNet.sanitizeNick(g.nick) || online.oppNick || '게스트';
        online.oppCid = g.cid;
        online.oppAccountKey = g.accountKey || '';
        $('roomWaitText').textContent = online.oppNick + ' 입장 — 시작합니다!';
        hostStartNewRound({ starter: 'host' });
      }
      return;
    }
    if (!online.active || online.ended) return;
    if (others.length > 0) { online.lastOppSeen = Date.now(); onOppPresenceBack(); }
    else onOppPresenceGone();
  }

  /* ---------- 액션 동기화 (seq 검증 · 결정론적 양쪽 적용) ---------- */
  function handleRemoteAction(msg) {
    if (!online.active || online.ended || !state) return;
    if (msg.gameId !== online.gameId || msg.actor === online.role) return;
    const seq = Number(msg.seq) | 0;
    if (seq <= 0) return;
    const expected = online.seq + online.queue.length + 1;
    if (seq < expected) return;                  /* 중복 — 무시 */
    if (seq > expected) { requestSync(); return; }   /* 빠진 액션 — 상대에게 상태 재요청 */
    online.queue.push(msg);
    drainOnlineQueue();
  }

  async function drainOnlineQueue() {
    if (online.applying) return;
    online.applying = true;
    try {
      while (online.queue.length && online.active && !online.ended) {
        const m = online.queue.shift();
        if (m.seq <= online.seq) continue;
        online.seq = m.seq;
        const actorLocal = (m.actor === online.role) ? 'user' : 'ai';
        await applyOnlineAction(actorLocal, m.action, m.payload);
      }
    } finally { online.applying = false; }
  }

  function applyEngineAction(action, actor, payload) {
    payload = payload || {};
    if (action === 'play') return E.playCard(state, actor, String(payload.cardId));
    if (action === 'select') return E.chooseFloorCard(state, String(payload.cardId));
    if (action === 'decide') return E.decideGoStop(state, actor, payload.choice === 'go' ? 'go' : 'stop');
    if (action === 'shake') return E.declareShake(state, actor, Number(payload.month));
    if (action === 'bomb') return E.declareBomb(state, actor, Number(payload.month));
    if (action === 'bombturn') return E.playBombTurn(state, actor);
    if (action === 'gukjini') return E.toggleGukjini(state, actor);
    throw new Error('알 수 없는 액션입니다');
  }

  async function applyOnlineAction(actorLocal, action, payload) {
    if (!state || online.ended) return;
    if (!['play', 'select', 'decide', 'shake', 'bomb', 'bombturn', 'gukjini'].includes(action)) return;
    if (action === 'gukjini') {
      try { E.toggleGukjini(state, actorLocal); } catch (err) { console.error(err); }
      renderAll(); drive(); return;
    }
    const vis = visSnapshot(); const before = evalAll(); const capsBefore = capCounts();
    let ok = true;
    try { applyEngineAction(action, actorLocal, payload); } catch (err) { console.error(err); ok = false; }
    if (!ok) { animBusy = false; renderAll(); return; }
    await finishStep(actorLocal, vis, before, capsBefore);
  }

  async function onlineAction(action, payload) {
    if (mode !== 'online' || !online.active || online.ended || !online.session || !state) return false;
    if (state.turn !== 'user') return false;
    if (online.applying || online.sending || animBusy || online.queue.length) return false;
    const ph = state.phase;
    if (action === 'play' && ph !== 'user-turn') return false;
    if (action === 'select' && ph !== 'user-select') return false;
    if (action === 'decide' && ph !== 'user-decide') return false;
    if ((action === 'shake' || action === 'bomb' || action === 'bombturn' || action === 'gukjini') && ph !== 'user-turn') return false;
    online.sending = true;
    const seq = online.seq + 1;
    let ok = false;
    try { ok = await online.session.send('action', { seq, actor: online.role, action, payload: payload || {}, gameId: online.gameId }); }
    catch (e) { ok = false; }
    online.sending = false;
    if (!ok) { toast('전송에 실패했습니다 — 다시 시도해 주세요'); return false; }
    if (!online.active || online.ended) return false;
    online.seq = seq;
    await applyOnlineAction('user', action, payload || {});
    return true;
  }

  /* ---------- 30초 턴 타이머 ---------- */
  function onlineStateKey() {
    if (!state) return '';
    const p = state.pending;
    return [state.phase, state.turnNo, state.hands.user.length, state.hands.ai.length, state.floor.length,
      state.captured.user.length, state.captured.ai.length, p ? p.drawn : '-'].join('|');
  }
  function onlineSeconds() {
    if (!online.active || online.ended || !online.deadline) return -1;
    return Math.max(0, Math.ceil((online.deadline - Date.now()) / 1000));
  }
  function applyTurnTimerText() {
    if (mode !== 'online' || !online.active || online.ended || !state) return;
    const rem = onlineSeconds();
    const sec = rem >= 0 ? ' · ' + rem + 's' : '';
    const oppTurn = state.phase === 'ai-turn' || state.phase === 'ai-select' || state.phase === 'ai-decide';
    const ab = $('aiTurnBadge');
    if (ab) { ab.textContent = oppName() + ' 차례' + (oppTurn ? sec : ''); ab.classList.toggle('low', rem >= 0 && rem <= 10 && oppTurn); }
    const mb = $('myTurnBadge');
    if (mb) { mb.textContent = '내 차례' + sec; mb.classList.toggle('low', rem >= 0 && rem <= 10); }
  }
  function onlineTouchTimer() {
    if (mode !== 'online' || !online.active || online.ended) return;
    const k = onlineStateKey();
    if (k !== online.timerKey) {
      online.timerKey = k; online.timeoutFired = false;
      online.deadline = Date.now() + TURN_MS;
    }
    startTurnTimer();
    applyTurnTimerText();
  }
  function startTurnTimer() { if (!online.turnTimer) online.turnTimer = setInterval(turnTimerTick, 200); }
  function turnTimerTick() {
    if (mode !== 'online' || !online.active || online.ended || !state) return;
    applyTurnTimerText();
    /* 생존 신호 끊김 감지 — 상대가 5.5초 넘게 조용하면 재접속 대기로 */
    if (online.lastOppSeen && Date.now() - online.lastOppSeen > 5500) onOppPresenceGone();
    const rem = onlineSeconds();
    if (rem > 0 || online.timeoutFired) return;
    if (state.phase === 'gameover' || state.turn !== 'user') return;   /* 상대 차례는 상대 쪽에서 자동 진행 */
    if (animBusy || online.applying || online.sending || online.queue.length) return;
    online.timeoutFired = true;
    autoActOnTimeout();
  }
  async function autoActOnTimeout() {
    if (!state) return;
    let sent = false;
    if (state.phase === 'user-decide') { toast('30초 초과 — 자동 스톱'); sent = await onlineAction('decide', { choice: 'stop' }); }
    else if (state.phase === 'user-select' && state.pending) { toast('30초 초과 — 자동 선택'); sent = await onlineAction('select', { cardId: state.pending.options[0] }); }
    else if (state.phase === 'user-turn') {
      const cards = sortCards(state.hands.user);
      if (cards.length) { toast('30초 초과 — 자동으로 패를 냅니다'); sent = await onlineAction('play', { cardId: cards[0] }); }
    }
    if (!sent && online.active && !online.ended) { online.timeoutFired = false; online.deadline = Date.now() + 5000; }
  }

  /* ---------- 연결 끊김 / 나감 ---------- */
  function onOppPresenceGone() {
    if (online.goneTimer || online.goneDeadline) return;
    online.goneTimer = setTimeout(() => {
      online.goneTimer = null;
      if (!online.active || online.ended || !online.session) return;
      online.goneDeadline = Date.now() + 15000;
      $('mpReconnectName').textContent = oppName();
      $('mpReconnectSec').textContent = '15';
      $('mpReconnect').hidden = false;
      startGoneTick();
    }, 1200);
  }
  function onOppPresenceBack() {
    if (online.goneTimer) { clearTimeout(online.goneTimer); online.goneTimer = null; }
    if (online.goneDeadline) {
      online.goneDeadline = 0; stopGoneTick();
      $('mpReconnect').hidden = true;
      toast(oppName() + ' 다시 연결되었습니다');
    }
  }
  function startGoneTick() {
    stopGoneTick();
    online.goneTick = setInterval(() => {
      if (!online.goneDeadline) { stopGoneTick(); return; }
      const rem = Math.max(0, Math.ceil((online.goneDeadline - Date.now()) / 1000));
      $('mpReconnectSec').textContent = String(rem);
      if (rem <= 0) {
        stopGoneTick(); online.goneDeadline = 0;
        $('mpReconnect').hidden = true;
        opponentLeft(false);
      }
    }, 200);
  }
  function opponentLeft(byBye) {
    if (online.ended) return;
    online.ended = true; online.active = false;
    stopTurnTimer(); stopGoneTick(); stopJoinTimer(); stopAckTimer();
    if (online.goneTimer) { clearTimeout(online.goneTimer); online.goneTimer = null; }
    online.goneDeadline = 0;
    $('mpReconnect').hidden = true;
    closeOverlay('ovSelect'); closeOverlay('ovDecide'); closeOverlay('ovResult');
    $('leftTitle').textContent = byBye ? '상대가 방을 나갔습니다' : '상대가 나갔습니다';
    $('leftSub').textContent = (oppName() || '상대') + ' 님' + (byBye ? '이 대전을 그만두었습니다.' : '이 15초 안에 돌아오지 않았습니다.') + ' 승리로 처리되었습니다.';
    $('leftTitleBig').textContent = '승리!';
    openOverlay('ovLeft');
    Snd.play('win');
    renderOnlineInfo();
  }

  /* ---------- 다시 한 판 합의 ---------- */
  function requestRematch() {
    if (mode !== 'online' || !online.active || online.ended || !online.session) return;
    if (online.rematchMe || !state || state.phase !== 'gameover') return;
    online.rematchMe = true;
    updateRematchUI();
    online.session.send('rematch', { gameId: online.gameId, actor: online.role });
    hostMaybeStartRematch();
  }
  function hostMaybeStartRematch() {
    if (online.role !== 'host' || !online.session) return;
    if (!online.rematchMe || !online.rematchOpp) return;
    if (!state || state.phase !== 'gameover' || online.ended) return;
    const r = state.result || {};
    let starter = online.startInfo ? online.startInfo.starter : 'host';
    if (r.winner) starter = (r.winner === 'user') ? 'host' : 'guest';   /* 승자 선(先) */
    hostStartNewRound({ starter, nagariCarry: !!r.nagari });
  }
  function updateRematchUI() {
    if (mode !== 'online') return;
    const b = $('btnAgain');
    if (b) {
      b.disabled = !!online.rematchMe;
      b.textContent = online.rematchMe ? (online.rematchOpp ? '다시 한 판 시작 중…' : '상대 응답 대기 중…') : '다시 한 판';
    }
    const h = $('resRematchHint');
    if (h) h.textContent = online.rematchOpp && !online.rematchMe ? '상대가 다시 한 판을 원합니다!' : (online.rematchMe ? '양쪽 모두 누르면 승자 선(先)으로 다음 판이 시작됩니다.' : '');
  }

  /* ---------- 동기화 복구 (혹시 빠진 액션이 있을 때) ---------- */
  function swapSeat(s) { return s === 'user' ? 'ai' : s === 'ai' ? 'user' : s; }
  function swapPhase(p) {
    if (!p) return p;
    if (p.indexOf('user-') === 0) return 'ai-' + p.slice(5);
    if (p.indexOf('ai-') === 0) return 'user-' + p.slice(3);
    return p;
  }
  function swapLogText(t) {
    if (!t) return t;
    return String(t)
      .replace(/레드마 AI/g, '\u0000')
      .replace(/(^|· )나(?= ·| 승리| 3뻑|가 | 10장)/g, '$1\u0001')
      .replace(/\u0000/g, '나')
      .replace(/\u0001/g, '레드마 AI');
  }
  function mirrorState(s) {
    const c = JSON.parse(JSON.stringify(s));
    const sw = (o) => ({ user: o.ai, ai: o.user });
    c.hands = sw(c.hands); c.captured = sw(c.captured);
    c.goCount = sw(c.goCount); c.lastGoBase = sw(c.lastGoBase); c.shakes = sw(c.shakes); c.bombTurns = sw(c.bombTurns);
    c.gukjiniAsPi = sw(c.gukjiniAsPi); c.ppeokCount = sw(c.ppeokCount);
    c.ppeokOwner = {};
    Object.keys(s.ppeokOwner || {}).forEach(k => { c.ppeokOwner[k] = swapSeat(s.ppeokOwner[k]); });
    c.turn = swapSeat(c.turn); c.starter = swapSeat(c.starter); c.phase = swapPhase(c.phase);
    if (c.pending && c.pending.actor) c.pending.actor = swapSeat(c.pending.actor);
    if (c.result) {
      if (c.result.winner) c.result.winner = swapSeat(c.result.winner);
      if (c.result.loser) c.result.loser = swapSeat(c.result.loser);
      const ew = c.result.evalWinner, el = c.result.evalLoser;
      c.result.evalWinner = el; c.result.evalLoser = ew;
    }
    (c.log || []).forEach(l => { if (l) { if (l.actor) l.actor = swapSeat(l.actor); l.text = swapLogText(l.text); } });
    (c.lastEvents || []).forEach(e => { if (e && e.actor) e.actor = swapSeat(e.actor); });
    return c;
  }
  function requestSync() {
    if (!online.session || !online.active) return;
    if (online.syncReqAt && Date.now() - online.syncReqAt < 1500) return;
    online.syncReqAt = Date.now();
    online.session.send('sync_req', { from: online.role, seq: online.seq });
  }
  function sendSyncState() {
    if (!online.session || !state) return;
    const light = Object.assign({}, state, { log: state.log.slice(-10), history: [], lastEvents: [] });
    online.session.send('sync_state', { seq: online.seq, gameId: online.gameId, state: JSON.stringify(light), meta: { starter: meta.starter, round: meta.round, nagariCarry: meta.nagariCarry } });
  }
  function applySyncState(msg) {
    if (!online.active || !msg || msg.gameId !== online.gameId) return;
    let s = null;
    try { s = JSON.parse(msg.state); } catch (e) { return; }
    if (!s || !s.hands) return;
    state = mirrorState(s);
    state.autoGukjini = false;
    online.seq = Number(msg.seq) | 0;
    online.queue = []; online.applying = false; online.sending = false;
    if (msg.meta) {
      meta.starter = swapSeat(msg.meta.starter); meta.round = online.round;
      meta.nagariCarry = !!msg.meta.nagariCarry; meta._scoredFor = null;
    }
    clearAnimLayer(); animBusy = false;
    renderAll();
    drive();
  }

  /* ---------- 나가기 / 로비 ---------- */
  async function quitOnline() {
    if (mode !== 'online') return;
    closeAllOverlays();
    stopTurnTimer();
    if (online.session && online.active && !online.ended) {
      try { await online.session.send('bye', { actor: online.role, gameId: online.gameId }); } catch (e) { /* noop */ }
    }
    await backToOnlineLobby();
  }
  async function backToOnlineLobby() {
    closeAllOverlays();
    const myNick = online.myNick;
    await leaveRoomSession();
    online = Object.assign(freshOnline(), { myNick });
    state = null;
    document.body.classList.add('mp-idle');
    $('mpStandby').hidden = false;
    $('logLine').textContent = '';
    const ab1 = $('aiTurnBadge'); if (ab1) ab1.classList.remove('on');
    $('roomBox').hidden = true; $('roomWaitText').textContent = '상대 입장 대기 중…';
    $('matchStatus').hidden = true; $('matchActions').hidden = true;
    renderAll(); syncModeUI(); syncLobbyPanes();
    lobbyMsg('');
    openLobby();
  }

  /* ---------- 빠른 매칭 ---------- */
  async function startQuickMatch() {
    if (mode !== 'online' || !window.GostopNet) return;
    if (online.active) return;
    stopMatch();
    online.myNick = readNick();
    online.accountKey = myAccountKey();
    const token = ++online.matchToken;
    lobbyMsg('빠른 매칭으로 상대를 찾는 중…');
    $('matchStatus').hidden = false; $('matchStatus').textContent = '상대를 찾는 중… (최대 15초)';
    $('matchActions').hidden = true;
    const lobby = await window.GostopNet.openLobby({
      nick: online.myNick, cid: window.GostopNet.getCid(), accountKey: online.accountKey, timeoutMs: 15000,
      onCount: (n, skipped) => { if (online.matchToken !== token) return;
        $('matchStatus').textContent = skipped
          ? ('같은 계정으로 접속한 다른 기기는 매칭에서 제외돼요 · 대기 ' + Math.max(1, n) + '명 (최대 15초)')
          : ('상대를 찾는 중… 대기 ' + Math.max(1, n) + '명 (최대 15초)'); },
      onPair: (p) => {
        if (online.matchToken !== token) return;
        online.matchToken++;
        online.lobby = null;
        $('matchStatus').hidden = true; $('matchActions').hidden = true;
        /* ② 이중 방어 — 같은 계정과는 절대 매칭하지 않는다 */
        if (sameAccountKey(p.oppAccountKey, online.accountKey)) {
          lobbyMsg(ACCOUNT_BLOCK_MSG, 'err');
          toast(ACCOUNT_BLOCK_MSG);
          return;
        }
        online.oppAccountKey = p.oppAccountKey || '';
        lobbyMsg('매칭 성공! 방 코드 ' + p.code + ' — 곧 시작합니다.', 'ok');
        if (p.role === 'host') hostCreateRoom(p.code, { quick: true });
        else guestJoinRoom(p.code);
      },
      onTimeout: () => {
        if (online.matchToken !== token) return;
        stopMatch();
        $('matchStatus').hidden = false; $('matchStatus').textContent = '15초 동안 상대를 찾지 못했습니다.';
        $('matchActions').hidden = false;
        lobbyMsg('AI 대전으로 전환하거나 다시 찾아보세요.');
      }
    });
    if (online.matchToken !== token) { if (lobby && !lobby.paired) { try { lobby.leave(); } catch (e) {} } return; }
    if (!lobby) {
      $('matchStatus').hidden = false; $('matchStatus').textContent = '매칭 서버에 연결하지 못했습니다.';
      $('matchActions').hidden = false;
      return;
    }
    online.lobby = lobby;
  }

  /* ---------- 로비 UI 바인딩 ---------- */
  function initOnlineUI() {
    const onModeClick = (e) => {
      const b = e.target.closest('button[data-mode]'); if (!b) return;
      Snd.play('click');
      const next = b.dataset.mode;
      if (next === mode) { syncLobbyPanes(); return; }
      if (next === 'online' && mode === 'ai') {
        setMode('online');
      } else {
        setMode(next);
      }
    };
    $('modeSeg').addEventListener('click', onModeClick);
    $('modeSegModal').addEventListener('click', onModeClick);
    $('btnMode').addEventListener('click', () => { Snd.play('click'); openLobby(); });
    $('btnLobby').addEventListener('click', () => { Snd.play('click'); openLobby(); });
    $('btnStandbyLobby').addEventListener('click', () => { Snd.play('click'); openLobby(); });
    $('btnLobbyClose').addEventListener('click', () => { closeOverlay('ovLobby'); Snd.play('click'); });
    $('btnLobbyAiStart').addEventListener('click', () => {
      Snd.play('click');
      if (mode === 'online') { setMode('ai'); return; }
      closeOverlay('ovLobby');
      if (!state || state.phase === 'gameover') startRound();
    });
    $('btnCreateRoom').addEventListener('click', () => {
      if (mode !== 'online' || online.active) return;
      Snd.play('click');
      hostCreateRoom(window.GostopNet.randomCode());
    });
    $('btnCancelRoom').addEventListener('click', () => { Snd.play('click'); cancelWaitingRoom(); });
    $('btnCopyCode').addEventListener('click', async () => {
      const ok = await copyText(online.code || '');
      toast(ok ? '방 코드 복사됨: ' + online.code : '복사에 실패했습니다 — 코드를 직접 알려 주세요');
      lobbyMsg(ok ? '방 코드 ' + online.code + ' 복사됨' : '방 코드: ' + online.code, ok ? 'ok' : '');
    });
    $('btnCopyCode2').addEventListener('click', async () => {
      const ok = await copyText(online.code || '');
      toast(ok ? '방 코드 복사됨: ' + online.code : '복사에 실패했습니다');
    });
    $('btnCopyLink').addEventListener('click', async () => {
      if (!online.code) return;
      const ok = await copyText(inviteLink(online.code));
      toast(ok ? '초대 링크 복사됨' : '복사에 실패했습니다');
      lobbyMsg(ok ? '초대 링크가 복사되었습니다 — 상대가 열면 바로 입장합니다.' : '초대 링크: ' + inviteLink(online.code), ok ? 'ok' : '');
    });
    $('btnCopyLink2').addEventListener('click', async () => {
      if (!online.code) return;
      const ok = await copyText(inviteLink(online.code));
      toast(ok ? '초대 링크 복사됨' : '복사에 실패했습니다');
    });
    $('btnJoinCode').addEventListener('click', () => {
      if (mode !== 'online' || online.active) return;
      Snd.play('click');
      guestJoinRoom($('lobbyCodeInput').value);
    });
    $('lobbyCodeInput').addEventListener('input', (e) => {
      const v = window.GostopNet.normalizeCode(e.target.value);
      if (e.target.value !== v) e.target.value = v;
    });
    $('lobbyCodeInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); $('btnJoinCode').click(); }
    });
    $('lobbyNick').addEventListener('change', () => { try { localStorage.setItem(NICK_KEY, readNick()); } catch (e) { /* noop */ } });
    $('btnQuickMatch').addEventListener('click', () => { if (mode === 'online' && !online.active) { Snd.play('click'); startQuickMatch(); } });
    $('btnQuickRetry').addEventListener('click', () => { if (mode === 'online' && !online.active) { Snd.play('click'); startQuickMatch(); } });
    $('btnToAi').addEventListener('click', () => { Snd.play('click'); setMode('ai'); });
    $('btnLeaveRoom').addEventListener('click', () => { closeOverlay('ovLobby'); openQuit(); });
    $('btnLeftLobby').addEventListener('click', () => { Snd.play('click'); backToOnlineLobby(); });
    $('btnLeftAi').addEventListener('click', () => { Snd.play('click'); closeOverlay('ovLeft'); setMode('ai'); });
  }

  function applyUrlParams() {
    try {
      const u = new URLSearchParams(location.search);
      const nk = window.GostopNet.sanitizeNick(u.get('nick') || '');
      if (nk) { $('lobbyNick').value = nk; try { localStorage.setItem(NICK_KEY, nk); } catch (e) {} }
      const rc = window.GostopNet.normalizeCode(u.get('room') || '');
      if (window.GostopNet.validCode(rc)) {
        $('lobbyCodeInput').value = rc;
        setMode('online');
        setTimeout(() => { if (mode === 'online' && !online.active && online.role !== 'host') guestJoinRoom(rc); }, 80);
      }
    } catch (e) { /* noop */ }
  }

  // ---------- 내부 검증/연출 트리거 ----------
  window.__triggerGoDemo = function (level, opts) { return playGoSpectacle(level || 1, 'user', opts || {}); };
  window.__game = {
    get state() { return state; },
    startRound, setDifficulty, playGoSpectacle, render: renderAll,
    get meta() { return meta; },
    get points() { return loadPoints(); },
    get entryBuglePending() { return entryBuglePending; },
    get fsActive() { return isFsActive(); },
    get fsFallback() { return fsFallback; },
    exitFs,
    awardPoints,
    get mode() { return mode; },
    get online() { return online; },
    get oppName() { return oppName(); },
    get accountKey() { return myAccountKey(); },
    get timing() { return TIMING; },
    get busy() { return !!animBusy; },
    setMode, openLobby, startQuickMatch,
    resetDemo() { window.GostopGallop.stop(); const el = $('banner'); el.className = ''; el.innerHTML = ''; },
    fitFloor, fitLayout, layoutFits
  };

  // ---------- 부팅 ----------
  loadSettings();
  Snd.setEnabled(soundOn);
  applyTheme(); applySoundUI(); updateDiffUI();
  initOnlineUI(); syncModeUI();
  const onFirstGesture = (ev) => {
    /* 입장 직후 그만하기·레드겜 목록·나가기 버튼을 바로 누르면 나팔을 울리지 않는다 */
    const t = ev && ev.target;
    if (t && t.closest && t.closest(QUIT_CANCEL_SEL)) { cancelEntryBugle(); return; }
    Snd.unlock(); waitEntryBugleUnlock();
  };
  document.addEventListener('pointerdown', onFirstGesture, { capture: true, passive: true });
  ['touchstart', 'mousedown', 'click', 'keydown'].forEach(ev =>
    document.addEventListener(ev, onFirstGesture, { capture: true, passive: true })
  );
  /* 페이지 이탈·백그라운드 전환 시 재생 중인 입장 나팔 즉시 정지 */
  window.addEventListener('pagehide', cancelEntryBugle);
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancelEntryBugle(); });
  window.addEventListener('resize', () => { if (window.GostopGallop) window.GostopGallop.resize(); fitLayout(); });
  window.addEventListener('orientationchange', () => setTimeout(fitLayout, 120));
  if (window.visualViewport) window.visualViewport.addEventListener('resize', fitLayout);
  window.addEventListener('load', fitLayout);
  try { if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitLayout); } catch (e) { /* noop */ }
  startRound();
  applyUrlParams();
})();
