/* ============================================================
   🏆 레드마컵 경마 — 1단계 로컬 미리보기 (미커밋 · 미배포 · 실 DB 무접촉)
   - 30두 · 30기수 고정 DB(data.js)에서 매 경주 랜덤 7~12두(1~M번) 1:1 매칭 출주
   - 5분 × 10경주 미니 리그 · 전원 100,000 레드 시작 · 참가비 무료 (v65: 3게임 통일 레드 정책)
   - 승식: 단승 / 복승 / 쌍승 · 간편 금액(1K·5K·10K·50K·100K·전액)
   - 무료 리필: 보유 레드가 1,000 미만일 때 100,000으로 충전 (버튼은 항상 클릭 가능 · 바카라 v22와 동일 UX)
   - 실시간 예상 배당 · 3D 입체 트랙(Canvas 2D 원근) · 결승선 줌 · 누적 리더보드
   ============================================================ */
(function () {
  'use strict';

  var DATA = window.REDMA_CUP_DATA;
  if (!DATA) return;
  var META = DATA.meta;
  var HORSES = DATA.horses;
  var JOCKEYS = DATA.jockeys;
  var TOTAL_RACES = META.totalRaces;
  var ROUND_MS = META.raceIntervalMinutes * 60 * 1000;   /* 5분 라운드 */
  var START_RED = META.startRed;      /* v65: data.js meta.startRed = 100,000 */
  /* v65 — 3게임 통일 레드 정책 (바카라 v22와 100% 동일 UX) */
  var REFILL_TARGET = 100000;         /* 리필 시 잔액을 정확히 100,000으로 충전 */
  var REFILL_MIN_BALANCE = 1000;      /* 보유 레드가 최소 단위(1,000) 미만일 때만 리필 가능 */
  var MIN_BET = 1000;                 /* 최소 예측 금액 1,000 레드 */
  var DEFAULT_AMOUNT = 10000;         /* 기본 예측 금액 10,000 레드 */
  var RACE_DUR = 27;              /* 질주 본 경주(선두 골인 목표) ≈ 27~29초 — 결승 직선 완급 포함 */
  var COUNTDOWN_MS = ROUND_MS - 35000;   /* 라운드 시작(예시장 포함)+265초 → 남는 35초는 질주≈29s + 프리즈 리플레이≈6.6s */
  var PADDOCK_MS = 30000;         /* 예시장(파독) 기본 30초 — 말마다 소개 음성 끝까지(최소 3초 + 호흡 간격) 재생 후 다음 말로 (건너뛰기 가능) */
  var PADDOCK_WIN_MIN = 3000;     /* 말 1두 소개 카드 최소 노출(3초) */
  var PADDOCK_BREATH_MS = 460;    /* v5: 소개 음성 종료 후 다음 말로 넘어가기 전 여유 호흡 간격 */
  var PADDOCK_WIN_MAX = 13000;    /* v5: 음성이 재생되지 않는 경우(해설 꺼짐 등)에도 다음 말로 넘어가는 상한 */
  var PADDOCK_END_BUFFER_MS = 350;   /* v5: 게이트 입장(GATE_MS) 전 여유 */
  var PADDOCK_MIN_SEG_MS = 2600;     /* v5: 게이트까지 남은 시간이 이보다 짧으면 새 소개를 시작하지 않고 마무리 */
  var GATE_MS = 5000;             /* 게이트 진입/대기 5초 — 클로즈업 + 말울음·콧김 + 나팔 */
  /* 방송 오프닝 시퀀스 v2 — 예시장 진입 직전: 로고 글로우 인트로(3.0s) → 타이틀 카드(2.5s) → 예시장 페이드 */
  var OPENING_INTRO_MS = 3000;
  var OPENING_TITLE_MS = 2500;
  var OPENING_MS = OPENING_INTRO_MS + OPENING_TITLE_MS;   /* 5.5s */
  var OPENING_ROUND = (META && META.round) || 1;          /* 제{round}회 레드마컵 경마대회 */
  var RACE_LAPS = 2;              /* 질주 코스 = 트랙 2바퀴(체감 속도 유지하며 방속 시간 확보) */

  var IS_EMBED = (function () { try { return window.parent !== window; } catch (e) { return false; } })();
  var GO_BACK = '../../index.html#redgame';

  /* ============================================================
     ⏰ 레드마컵 대회 시간 고정 운영 (2026-12-31)
     · 단일 진실 소스: 어드민 '레드겜 관리 → 레드마컵 경마 ⚙ 설정' 값
       (부모 SUPA.settings.redmacup → Supabase 공개 REST → localStorage 순)
     · 대회 시작 시각(시작 시간) = 제1경주 라운드(예시장·예측 오픈) 시각, KST
     · 라운드 n = [시작 + (n-1)×간격, 시작 + n×간격) · 마지막 lead(기본 45초)가 출발·경주·판정 구간
     · 출발 15초 전 ~ 라운드 끝에 중간 입장한 화면은 영상·해설 없이 '경주 중입니다' 안내만
     · 설정 없음 / 대회 시간 고정 운영 OFF → 기존 v5 자유 흐름 그대로
     ============================================================ */
  var SCHED_LS_KEY = 'redma_redmacup_schedule_v1';
  var SCHED_REST_URL = 'https://ggblsbarjqlquujqvfdw.supabase.co/rest/v1/redma_site_settings?key=eq.redmacup&select=key,value';
  var SCHED_PUB_KEY = 'sb_publishable_YtpeEnAt-GVlT-mRHctUHw_PeoYJaAT';
  var SCHED_LEAD_MS = 45000;
  var SCHED_GATE_DRIFT_MS = 2190;   /* 기존 게이트 시나리오(나팔+정적)로 출발이 endsAt 보다 늦어지는 보정 */
  var SCHED_CUTOFF_MS = 15000;      /* 출발 15초 전부터는 중간 입장 대기 */
  var sched = { active: false, cfg: null, sig: 'off', ranRace: 0, timer: null, pollTimer: null, overlay: null, overlayVisible: false, overlayMode: '', lastInfo: null, testBypass: false, testBypassRace: 0 };
  var schedOrigChrome = null;

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmt(n) { return Math.round(Number(n) || 0).toLocaleString('ko-KR'); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function avg(arr) { var s = 0; for (var i = 0; i < arr.length; i++) s += arr[i]; return arr.length ? s / arr.length : 0; }
  function smoothstep(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function round1(v) { return Math.round(v * 10) / 10; }
  function range(n) { var a = []; for (var i = 0; i < n; i++) a.push(i); return a; }
  function shuffle(arr, rng) { for (var i = arr.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)); var t = arr[i]; arr[i] = arr[j]; arr[j] = t; } return arr; }

  /* ---------- seeded random ---------- */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashStr(s) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function gauss(rng) {
    var u = 0, v = 0;
    while (u === 0) u = rng();
    while (v === 0) v = rng();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  var nowDate = new Date();
  var DATE_KEY = '' + nowDate.getFullYear() + pad2(nowDate.getMonth() + 1) + pad2(nowDate.getDate());

  /* 매 경주 출전 두수 — 7~12두 중 매일 시드로 골고루 섞는다 (10경주 연속 같은 두수 없음) */
  var FIELD_COUNTS = [7, 8, 9, 10, 11, 12];
  var FIELD_MIN = 7, FIELD_MAX = 12;
  function buildRaceSizes() {
    var r = mulberry32(hashStr(DATE_KEY + '|fieldsizes'));
    var perm = FIELD_COUNTS.slice();
    shuffle(perm, r);
    var off = Math.floor(r() * perm.length);
    var out = [];
    for (var i = 0; i < TOTAL_RACES; i++) out.push(perm[(off + i) % perm.length]);
    return out;
  }
  var RACE_SIZES = buildRaceSizes();
  function raceSize(raceNo) {
    var i = ((Math.max(1, raceNo || 1) - 1) % RACE_SIZES.length + RACE_SIZES.length) % RACE_SIZES.length;
    return RACE_SIZES[i];
  }

  /* ============================================================
     상태
  ============================================================ */
  var state = {
    raceNo: 1,
    phase: 'betting',           /* opening | paddock | betting | gate | racing | replay | result */
    balance: START_RED,
    betType: 'win',
    selected: [],               /* field index 배열 */
    amount: DEFAULT_AMOUNT,
    bet: null,                  /* {type, picks:[idx], amount, odds, potential, won, payout} */
    field: [],
    baseOdds: null,
    market: [],
    analysis: [],
    bots: DATA.bots.map(function (b) { return { name: b.name, style: b.style, balance: START_RED, bet: null, prevRank: 0 }; }),
    rankBefore: null,
    results: null,
    leagueOver: false,
    endsAt: 0,
    nextMarketAt: 0,
    sound: true,
    lighting: 'day',            /* day | night — 홀수/짝수 경주 자동 교대 */
    lightOverride: null,
    trackTheme: 0,              /* v64: 경주장 테마 — 첫 진입은 🏟 서울 클래식(0), 배지 클릭으로 ⚡ 사이버 스타디움(4) 전환 */
    camMode: 'auto',            /* auto | full | corner | straight */
    preStart: false,
    commentary: true,
    /* 방송 오프닝 (opening) */
    openingStart: 0,
    /* 예시장(파독) */
    paddockStart: 0,
    paddockEnds: 0,
    paddockElapsed: 0,
    paddockIdx: -1,
    padIdx: -1,                 /* 현재 단독 소개 중인 말 idx (3D 카메라·소개 카드와 동기) */
    padSegI: -1,                /* v5 예시장 세그먼트 인덱스 */
    padPlan: [],                /* v5 예시장 세그먼트 플랜(소개+힌트 드립+관전 포인트) */
    padK: 0,                    /* 현재 소개 창 진행률 0..1 */
    paddockTotal: 30,           /* 예시장 전체 예상 길이(초) — 말별 소개 음성 길이 합 */
    /* 결승 드라마 3벌 순환 (raceNo%3): chase=추격 역전 / solo=독주 / pack=떼 골인 */
    finishDrama: 'chase',
    dramaArmed: false,
    drama: { hero: -1, pace: -1, g0: 0 },
    /* 질주 코스 */
    raceLaps: RACE_LAPS,
    raceDur: RACE_DUR,
    /* 결승 프리즈 + 여운 */
    replayFrozen: false,
    freezeT: 0,
    freezeStep: 0,
    freezeBurst: 0,
    /* 캔버스/카메라 */
    cw: 0, ch: 0, dpr: 1,
    camCur: null,
    raf: null, lastFrame: 0,
    leaderS: 0,
    simT: 0,
    firstFinish: null,
    /* v5 출발 시나리오 · 라이브 해설 디렉터 */
    gateSeq: null,
    startLog: null,
    racHist: [],
    cmtLog: [],
    cmtSeq: 0,
    ev: null,
    flashUntil: 0,
    rankSig: '',
    rankOrder: [],
    rankMode: 'predict',
    /* 결승선 슬로우모션 사진 판정 리플레이 */
    replay: null,
    replayFrames: [],
    replayT: 0,
    replaySimT: 0,
    replayPaused: false,
    finalSim: null,
    resultShown: false,
    rpShown: 0,
    rpFlash: [false, false, false]
  };

  var $app = $('#app');
  var $raceNo = $('#raceNoVal');
  var $countdown = $('#countdownVal');
  var $countLabel = $('#countLabel');
  var $balance = $('#balanceVal');
  var $refillBtn = $('#refillBtn');
  var $horseGrid = $('#horseGrid');
  var $betTypes = $('#betTypes');
  var $pickSlot = $('#pickSlot');
  var $amountInput = $('#amountInput');
  var $betPreview = $('#betPreview');
  var $betOdds = $('#betOdds'), $betOddsCap = $('#betOddsCap'), $betOddsVal = $('#betOddsVal'), $betOddsPay = $('#betOddsPay');
  var $registerBtn = $('#registerBtn');
  var $analysisList = $('#analysisList');
  var $anRace = $('#anRace');
  var $boardList = $('#boardList');
  var $liveRank = $('#liveRank');
  var $stagePill = $('#stagePill');
  var $stageWait = $('#stageWait');
  var $stageWaitTime = $('#stageWaitTime');
  var $stageWaitSub = $('#stageWaitSub');
  var $stageWaitLabel = $('#stageWaitLabel');
  var $stageResult = $('#stageResult');
  var $stageFlash = $('#stageFlash');
  var $startNowBtn = $('#startNowBtn');
  /* ⚡ 테스트 출발 버튼 노출 규칙 — 카운트다운·오프닝·예시장 대기 중 + 대회 시간 고정 대기 오버레이 위 */
  function testStartAllowed() {
    if (sched.overlayVisible) return true;
    return state.phase === 'opening' || state.phase === 'paddock' || state.phase === 'betting';
  }
  function updateStartBtn() {
    if (!$startNowBtn) return;
    $startNowBtn.hidden = !testStartAllowed();
    /* 오프닝은 전체 화면(z-index 12000) — 진행 중에도 테스트 출발 버튼을 누를 수 있게 위로 올린다 */
    $startNowBtn.classList.toggle('above-opening', state.phase === 'opening' && !sched.overlayVisible);
  }
  var $toast = $('#toast');
  var canvas = $('#trackCanvas');
  var $photoFlash = $('#photoFlash');
  var AUDIO = window.REDMA_CUP_AUDIO || null;
  /* 진짜 3D (Three.js · WebGL) — 미지원/실패 시 기존 Canvas 2D 안전 폴백 */
  var T3D = null;
  try {
    if (window.REDMA_CUP_3D && window.REDMA_CUP_3D.isSupported && window.REDMA_CUP_3D.isSupported()) T3D = window.REDMA_CUP_3D.create(canvas);
  } catch (e) { T3D = null; }
  var ctx = T3D ? null : canvas.getContext('2d');
  var $replayUi = $('#replayUi');
  var $replayPodium = $('#replayPodium');
  var $replayFlash = $('#replayFlash');
  var $replaySkipBtn = $('#replaySkipBtn');
  var $pdkUi = $('#pdkUi'), $pdkSkipBtn = $('#pdkSkipBtn'), $pdkCard = $('#pdkCard'), $pdkTime = $('#pdkTime');
  /* 방송 오프닝 v2 */
  var $opening = $('#opening'), $opIntro = $('#opIntro'), $opVideo = $('#opVideo'), $opTitle = $('#opTitle');
  var $opFlash = $('#opFlash'), $opSkipBtn = $('#opSkipBtn'), $opRound = $('#opRound'), $opRaceNo = $('#opRaceNo');
  var $rpOfficial = $('#rpOfficial'), $rpBadge = $('#rpBadge');
  var $camChips = $('#camChips'), $lightToggle = $('#lightToggle'), $commentaryBtn = $('#commentaryBtn');
  var $camTag = $('#camTag'), $camTagTxt = $('#camTagTxt'), $envBadge = $('#envBadge');
  var $trackBadge = $('#trackBadge');
  var $cmtSub = $('#cmtSub'), $cmtSubTxt = $('#cmtSubTxt');
  /* 경주장 비주얼 5벌 — 디렉터 바 테마 배지를 눌러 직접 전환 (기본 ⚡ 사이버 스타디움) */
  var TRACK_THEMES = [
    { name: '서울 클래식', short: '서울', ico: '🏟' },
    { name: '부경 오션 브리즈', short: '부경', ico: '🌊' },
    { name: '제주 에메랄드', short: '제주', ico: '🌿' },
    { name: '그랑프리 골드', short: '골드', ico: '🏆' },
    { name: '사이버 스타디움', short: '사이버', ico: '⚡' }
  ];
  var TRACK_THEME_CYBER = 4;
  /* 🏟⚡ 경주는 딱 두 곳에서만 — 서울 클래식(0) · 사이버 스타디움(4). 나머지 테마(부경·제주·골드)는 배지 순환에서 제거 */
  var TRACK_THEME_CYCLE = [0, 4];
  function normTrackTheme(i) {
    i = (i | 0);
    return TRACK_THEME_CYCLE.indexOf(i) >= 0 ? i : TRACK_THEME_CYCLE[0];
  }
  function nextTrackTheme(i) {
    var k = TRACK_THEME_CYCLE.indexOf(normTrackTheme(i));
    return TRACK_THEME_CYCLE[(k + 1) % TRACK_THEME_CYCLE.length];
  }

  /* ============================================================
     SFX — 방송 중계 사운드 엔진(audio.js) 위임
  ============================================================ */
  var SFX = {
    click: function () { if (AUDIO) AUDIO.ui('click'); },
    tick: function () { if (AUDIO) AUDIO.ui('tick'); },
    start: function () { if (AUDIO) AUDIO.raceStart(); },
    gate: function () { },
    finish: function () { if (AUDIO) AUDIO.firstFinish(); },
    win: function () { if (AUDIO) AUDIO.result('win'); },
    lose: function () { if (AUDIO) AUDIO.result('lose'); },
    err: function () { if (AUDIO) AUDIO.ui('err'); },
    shutter: function (gain) { if (AUDIO) AUDIO.replayFlash(gain == null ? 1 : gain); }
  };

  /* ============================================================
     테마 · 임베드(레드겜 허브) 연결
  ============================================================ */
  var themeBtn = $('#themeBtn'), soundBtn = $('#soundBtn');
  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    var dark = t === 'dark';
    $('#themeIco').textContent = dark ? '☀️' : '🌙';
    $('#themeTxt').textContent = dark ? '라이트' : '다크';
    themeBtn.setAttribute('aria-pressed', dark ? 'true' : 'false');
  }
  applyTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');
  themeBtn.addEventListener('click', function () {
    SFX.click();
    if (IS_EMBED) {
      try { window.parent.postMessage({ source: 'redgame-blind-race', type: 'rg-toggle-theme' }, '*'); } catch (e) {}
      return;
    }
    var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    try { localStorage.setItem('redmaai-theme', next); } catch (e) {}
  });
  window.addEventListener('message', function (ev) {
    var d = ev.data;
    if (!d || typeof d !== 'object') return;
    if (d.type === 'rg-theme' && (d.theme === 'dark' || d.theme === 'light')) applyTheme(d.theme);
    if (d.type === 'rg-cup-schedule') { try { schedConsider(schedNorm(d.config)); } catch (e) {} }
  });
  function exitToRedgame() {
    /* 닫기·목록 이동 — 남아 있는 현장음 루프·해설·효과음을 즉시 정지하고 무음으로 닫는다 */
    stopOpening();
    if (AUDIO) { try { AUDIO.stopAll(); } catch (e) {} }
    if (IS_EMBED) {
      try { window.parent.postMessage({ source: 'redgame-blind-race', type: 'rg-back' }, '*'); } catch (e) {}
    } else {
      location.href = GO_BACK;
    }
  }
  /* 페이지 이탈·백그라운드 전환에서도 오디오를 cleanly 정지 */
  window.addEventListener('pagehide', function () { stopOpening(); if (AUDIO) { try { AUDIO.stopAll(); } catch (e) {} } });
  document.addEventListener('visibilitychange', function () {
    try { if (document.hidden) openingPause(); else openingResume(); } catch (e) {}
    if (!AUDIO) return;
    try { if (document.hidden) AUDIO.pauseAll(); else AUDIO.resumeAll(); } catch (e) {}
  });
  var backBtnEl = $('#backBtn');
  if (backBtnEl) backBtnEl.addEventListener('click', function (ev) { if (IS_EMBED) { ev.preventDefault(); exitToRedgame(); } });
  var closeBtnEl = $('#closeBtn');
  if (closeBtnEl) closeBtnEl.addEventListener('click', function () { SFX.click(); exitToRedgame(); });
  function applySound() {
    $('#soundIco').textContent = state.sound ? '🔊' : '🔇';
    $('#soundTxt').textContent = state.sound ? '소리 ON' : '소리 OFF';
    soundBtn.classList.toggle('off', !state.sound);
    soundBtn.setAttribute('aria-pressed', state.sound ? 'true' : 'false');
    if (AUDIO) AUDIO.setEnabled(state.sound);
    /* 오프닝(인트로 영상·전환 효과음)도 소리 설정과 연동 */
    if (!$opVideo) { /* noop */ }
    else { try { $opVideo.muted = !state.sound; } catch (e) {} }
    if (!state.sound) opStopClips();
  }
  /* 브라우저 자동재생 제한: 첫 사용자 클릭·터치·키 입력에서 AudioContext.resume() */
  var audioUnlocked = false;
  function unlockAudio() {
    if (audioUnlocked || !AUDIO) return;
    audioUnlocked = true;
    try {
      AUDIO.preload();
      var pu = AUDIO.unlock();
      /* 잠금 해제 직후 예시장이면 대기하던 소개 음성을 바로 깨운다 (3초 tick 기다리지 않음) */
      if (pu && pu.then) pu.then(function () { if (state.phase === 'paddock') { try { updatePaddockUI(Math.max(0, Date.now() - state.paddockStart)); } catch (e) {} } });
    } catch (e) {}
    /* 자동재생 차단으로 무음 폴백된 오프닝은 첫 터치·클릭에서 소리를 켠다 */
    try { openingTouchSound(); } catch (e) {}
  }
  ['pointerdown', 'keydown', 'touchstart'].forEach(function (evt) {
    document.addEventListener(evt, unlockAudio, { capture: true, passive: true });
  });
  applySound();
  soundBtn.addEventListener('click', function () {
    state.sound = !state.sound;
    try { localStorage.setItem('redma_cup_sound', state.sound ? 'on' : 'off'); } catch (e) {}
    applySound();
    if (state.sound) { if (AUDIO) AUDIO.unlock(); SFX.click(); }
  });

  /* ============================================================
     토스트
  ============================================================ */
  var toastTimer = null;
  function toast(msg, warn) {
    $toast.textContent = msg;
    $toast.classList.toggle('warn', !!warn);
    $toast.hidden = false;
    requestAnimationFrame(function () { $toast.classList.add('show'); });
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      $toast.classList.remove('show');
      setTimeout(function () { $toast.hidden = true; }, 220);
    }, 2200);
  }

  /* ============================================================
     v65 — 무료 리필 (바카라 v22와 100% 동일 UX)
     · 리필 버튼은 항상 클릭 가능(disabled 금지)
     · 보유 레드 >= 1,000 → 잔액 변경 0 + 안내 토스트
     · 보유 레드 < 1,000 (0~999) → 잔액을 정확히 100,000으로 충전 + 토스트
     · 실제 충전은 예측(betting) 단계에서만 — 그 외 단계는 안내 토스트
  ============================================================ */
  function refillReady() {
    return state.balance < REFILL_MIN_BALANCE && state.phase === 'betting';
  }
  function updateRefillUI() {
    if (!$refillBtn) return;
    var ready = refillReady();
    var locked = state.balance >= REFILL_MIN_BALANCE;
    $refillBtn.disabled = false;
    $refillBtn.classList.toggle('is-low', ready);
    $refillBtn.classList.toggle('is-locked', locked);
    $refillBtn.title = ready ? '누르면 ' + fmt(REFILL_TARGET) + ' 레드로 리필' : '보유 레드 1,000 미만일 때 리필 가능';
    $refillBtn.setAttribute('aria-label', ready
      ? '잔액 ' + fmt(state.balance) + ' 레드 · 리필하기'
      : '잔액 ' + fmt(state.balance) + ' 레드 · 보유 레드 1,000 미만일 때 리필 가능');
  }
  function doRefill() {
    if (state.balance >= REFILL_MIN_BALANCE) {
      SFX.click();
      toast('보유 레드가 1,000 미만일 때 리필할 수 있어요');
      updateRefillUI();
      return;
    }
    if (state.phase !== 'betting') {
      toast('지금은 리필할 수 없습니다');
      return;
    }
    state.balance = REFILL_TARGET;
    $balance.textContent = fmt(state.balance);
    $balance.classList.remove('bump'); void $balance.offsetWidth; $balance.classList.add('bump');
    /* 금액 입력칸이 비었거나 최소 베팅(1,000) 미만이면 기본 금액(10,000)으로 되돌린다 */
    var curAmt = Number($amountInput.value) || 0;
    if (!state.bet && curAmt < MIN_BET) {
      var nextAmt = Math.min(DEFAULT_AMOUNT, state.balance);
      state.amount = nextAmt;
      $amountInput.value = nextAmt;
    }
    SFX.click();
    toast('100,000 레드로 리필됐어요!');
    updateRefillUI();
    renderBetPreview();
  }

  /* ============================================================
     경주 편성 · 능력치 · 배당(몬테카를로) · 7종 분석
  ============================================================ */
  function computeEntryMetrics(e) {
    var st = e.horse.stats, jy = e.jockey;
    var styleMatch = jy.style === e.horse.style ? 1 : 0;
    var jockeyClass = clamp((jy.winRate - 7) / 16 * 100, 0, 100);
    var chemEff = st.chem * 0.65 + jockeyClass * 0.35 + styleMatch * 8;
    var gateBias = e.no <= 3 ? 1.6 : e.no <= 6 ? 0.3 : e.no >= 9 ? -1.2 : 0;
    e.styleMatch = styleMatch;
    e.jockeyClass = jockeyClass;
    e.chemEff = chemEff;
    e.strength = st.early * 0.21 + st.kick * 0.22 + st.stamina * 0.15 + st.form * 0.19 + chemEff * 0.15 + jockeyClass * 0.08 + gateBias;
    e.gateFit = clamp(Math.round(100 - (e.no - 1) * 4.2 + (st.early - 60) * 0.15), 30, 99);
    e.comboScore = clamp(Math.round(chemEff * 0.62 + jockeyClass * 0.38 + styleMatch * 6), 30, 99);
    e.consensus = jy.winRate * 1.8 + st.form * 0.4 + st.chem * 0.2 + styleMatch * 3;
  }

  function setupRace(raceNo) {
    state.raceNo = raceNo;
    state.phase = 'opening';        /* 예시장 진입 직전 — 방송 오프닝(로고 인트로 → 타이틀 카드) */
    state.preStart = false;
    state._pdkIntro = {};
    state._pdkTries = {};
    state._padSaid = new Set();
    state._padSaidText = new Set();
    if (state.gateSeq && state.gateSeq.launchTimer) clearTimeout(state.gateSeq.launchTimer);
    state.gateSeq = null; state.startLog = null;
    state.calls = {};
    state.racHist = []; state.cmtLog = []; state.ev = null; state.cmtSeq = 0;
    state.finishOrder = [];
    state.openingStart = Date.now();
    state.paddockStart = 0;
    state.paddockEnds = 0;
    state.paddockElapsed = 0;
    state.paddockIdx = -1;
    state.padIdx = -1;
    state.padSegI = -1;
    state.padPlan = [];
    state.padK = 0;
    state._padDoneAt = 0;
    state._padWinStart = 0;
    state.dramaArmed = false;
    state.drama = { hero: -1, pace: -1, g0: 0 };
    state.replayFrozen = false; state.freezeT = 0; state.freezeStep = 0;
    state.lastReplayFlashAt = 0;
    resetFinishFlashQueue();
    /* 홀수 경주 = 주간 / 짝수 경주 = 야간 자동 교대 (수동 전환은 현재 경주에만) */
    state.lighting = (raceNo % 2 === 1) ? 'day' : 'night';
    state.lightOverride = null;
    state.selected = [];
    state.bet = null;
    state.results = null;
    state.replay = null;
    state.resultShown = false;
    state.replayPaused = false;
    state.leagueOver = false;
    state.leaderS = 0;
    state.simT = 0;
    state.firstFinish = null;
    state.flashUntil = 0;
    state.rankSig = '';
    state.rankMode = 'predict';
    state.rankOrder = [];

    var seed = hashStr(DATE_KEY + '|race|' + raceNo);
    var rng = mulberry32(seed);

    /* 30두 중 랜덤 N두(7~12) → 마번 1~N (각 마의 고유 마번 풀 우선) */
    var nField = clamp(raceSize(raceNo), FIELD_MIN, FIELD_MAX);
    var hi = shuffle(range(HORSES.length), rng).slice(0, nField);
    var order = shuffle(range(nField), rng);
    var assign = new Array(nField).fill(0);
    var used = {};
    order.forEach(function (i) {
      var pool = shuffle(HORSES[hi[i]].numPool.slice(), rng);
      for (var k = 0; k < pool.length; k++) {
        if (pool[k] <= nField && !used[pool[k]]) { assign[i] = pool[k]; used[pool[k]] = true; break; }
      }
    });
    order.forEach(function (i) {
      if (!assign[i]) {
        for (var n = 1; n <= nField; n++) if (!used[n]) { assign[i] = n; used[n] = true; break; }
      }
    });
    var ji = shuffle(range(JOCKEYS.length), rng).slice(0, nField);

    state.field = hi.map(function (h, i) {
      var e = { no: assign[i], horse: HORSES[h], jockey: JOCKEYS[ji[i]], idx: i, phase: rng() * 6.28 };
      computeEntryMetrics(e);
      return e;
    });
    state.field.sort(function (a, b) { return a.no - b.no; });
    state.field.forEach(function (e, i) { e.idx = i; });

    /* 확률(몬테카를로 5,000회) → 기준 배당 */
    var N = 5000;
    var n = state.field.length;
    var wins = new Array(n).fill(0), top2 = new Array(n).fill(0);
    var pair = [], exacta = [];
    for (var i = 0; i < n; i++) { pair.push(new Array(n).fill(0)); exacta.push(new Array(n).fill(0)); }
    var simRng = mulberry32(hashStr('sim|' + seed));
    var F = state.field;
    for (var s = 0; s < N; s++) {
      var perf = [];
      for (var k = 0; k < n; k++) perf.push(F[k].strength + gauss(simRng) * 8.0);
      var ord = range(n).sort(function (a, b) { return perf[b] - perf[a]; });
      var w = ord[0], p2 = ord[1];
      wins[w]++; top2[w]++; top2[p2]++;
      var a = Math.min(w, p2), b = Math.max(w, p2);
      pair[a][b]++; exacta[w][p2]++;
    }
    var pWin = [], pTop2 = [], pPair = [], pExacta = [];
    for (i = 0; i < n; i++) { pWin.push((wins[i] + 1) / (N + 10)); pTop2.push((top2[i] + 1) / (N + n)); pPair.push(new Array(n).fill(0)); pExacta.push(new Array(n).fill(0)); }
    for (i = 0; i < n; i++) for (var j = 0; j < n; j++) {
      if (i === j) continue;
      var lo = Math.min(i, j), hiI = Math.max(i, j);
      pPair[i][j] = (pair[lo][hiI] + 0.8) / (N + 0.8 * n * (n - 1) / 2);
      pExacta[i][j] = (exacta[i][j] + 0.4) / (N + 0.4 * n * (n - 1));
    }
    var takeout = 0.86;
    var baseWin = [], basePair = [], baseExacta = [];
    for (i = 0; i < n; i++) { baseWin.push(takeout / pWin[i]); basePair.push(new Array(n).fill(0)); baseExacta.push(new Array(n).fill(0)); }
    for (i = 0; i < n; i++) for (j = 0; j < n; j++) {
      if (i === j) continue;
      basePair[i][j] = takeout / pPair[i][j];
      baseExacta[i][j] = takeout / pExacta[i][j];
    }
    state.baseOdds = { win: baseWin, pair: basePair, exacta: baseExacta };
    state.probs = { win: pWin, top2: pTop2 };
    state.market = F.map(function () { return 1; });
    state.nextMarketAt = Date.now() + 2600;

    buildAnalysis();
    placeBotBets(seed);
    /* 라운드 시계는 오프닝 시작 시점 기준 — 오프닝 5.5s 뒤 예시장이 시작돼도 5분 라운드 유지
       (대회 시간 고정 운영 중이면 그 경주의 고정 출발 시각에 맞춘다 — 2026-12-31) */
    if (sched.active && sched.cfg) state.endsAt = schedLaunchMs(sched.cfg, raceNo) - SCHED_GATE_DRIFT_MS;
    else state.endsAt = state.openingStart + COUNTDOWN_MS;
    state.amount = Math.min(state.amount || DEFAULT_AMOUNT, state.balance) || 0;
    $amountInput.value = state.amount;

    renderAll();
    if (AUDIO) {
      try { if (AUDIO.setRace) AUDIO.setRace(raceNo); } catch (e) {}
    }
    startCountdown();
    updateCam(1 / 60, true);
    startOpening();
  }

  function buildAnalysis() {
    var F = state.field;
    var meanStrength = avg(F.map(function (e) { return e.strength; }));
    var items = [];

    /* ① 레드마AI — 종합 적합도 최상위 */
    var ai = F.slice().sort(function (a, b) { return b.strength - a.strength; })[0];
    var aiScore = clamp(Math.round(60 + (ai.strength - meanStrength) * 2.8), 55, 99);
    items.push({
      num: '1', key: 'ai', title: '레드마AI', badge: '적합도 ' + aiScore,
      line: ai.horse.style + ' 전개 상위 · 종합 적합도 ' + aiScore, no: ai.no, idx: ai.idx, tone: 'red'
    });

    /* ② JRA 스타일 전개 예측 — 선행 두 수로 초반 전개를 읽고 유리 각질 추천 */
    var frontCount = F.filter(function (e) { return e.horse.style === '선행'; }).length;
    var pace = frontCount >= 4 ? '빠른 초반' : frontCount <= 2 ? '느린 초반' : '보통 초반';
    var advStyle = frontCount >= 4 ? '추입' : frontCount <= 2 ? '선행' : '선입';
    var cand = F.filter(function (e) { return e.horse.style === advStyle; });
    if (!cand.length) { advStyle = '선입'; cand = F; }
    var jraPick = cand.slice().sort(function (a, b) {
      var sa = advStyle === '추입' ? (a.horse.stats.kick * 0.6 + a.horse.stats.stamina * 0.4) : advStyle === '선행' ? (a.horse.stats.early * 0.75 + a.horse.stats.form * 0.25) : a.strength;
      var sb = advStyle === '추입' ? (b.horse.stats.kick * 0.6 + b.horse.stats.stamina * 0.4) : advStyle === '선행' ? (b.horse.stats.early * 0.75 + b.horse.stats.form * 0.25) : b.strength;
      return sb - sa;
    })[0];
    items.push({
      num: '2', key: 'jra', title: 'JRA 스타일 전개 예측', badge: pace,
      line: '선행 ' + frontCount + '두 · ' + pace + ' → ' + advStyle + ' 유리', no: jraPick.no, idx: jraPick.idx, tone: 'steel'
    });

    /* ③ 퀀트매니저 — 배당 대비 기대값 최상위 */
    var qt = F.slice().sort(function (a, b) { return (state.probs.win[b.idx] * oddsWin(b.idx)) - (state.probs.win[a.idx] * oddsWin(a.idx)); })[0];
    var qtv = state.probs.win[qt.idx] * oddsWin(qt.idx);
    var qEdge = Math.round((qtv / 0.86 - 1) * 100);
    items.push({
      num: '3', key: 'quant', title: '퀀트매니저', badge: '기대 ' + (qEdge >= 0 ? '+' : '') + qEdge + '%',
      line: '배당 대비 기대값 ' + (qEdge >= 0 ? '+' : '') + qEdge + '% · ' + qt.horse.style + ' 자금 유입', no: qt.no, idx: qt.idx, tone: 'gold'
    });

    /* ④ 예상지 종합 — 기수·폼·궁합 컨센서스 1순위 */
    var pg = F.slice().sort(function (a, b) { return b.consensus - a.consensus; })[0];
    items.push({
      num: '4', key: 'press', title: '예상지 종합', badge: '컨센서스 1순위',
      line: '예상지 컨센서스 1순위 · ' + pg.jockey.name + ' 기수', no: pg.no, idx: pg.idx, tone: 'gold'
    });

    /* ⑤ 게이트·주로 — 내측 게이트·주로 적성 */
    var gt = F.slice().sort(function (a, b) { return b.gateFit - a.gateFit; })[0];
    var gatePos = gt.no <= 4 ? '내측' : gt.no <= 7 ? '중간' : '외측';
    items.push({
      num: '5', key: 'gate', title: '게이트·주로', badge: gatePos + ' 유리',
      line: gt.no + '번 ' + gatePos + ' 게이트 · 주로 적성 ' + gt.gateFit, no: gt.no, idx: gt.idx, tone: 'green'
    });

    /* ⑥ 기수·조교사 궁합 — 기수 기량·각질·조교사 궁합 최상위 */
    var cb = F.slice().sort(function (a, b) { return b.comboScore - a.comboScore; })[0];
    items.push({
      num: '6', key: 'combo', title: '기수·조교사 궁합', badge: '궁합 ' + cb.comboScore,
      line: cb.jockey.name + ' 기수 · 복승률 ' + cb.jockey.quinellaRate.toFixed(1) + '% · ' + cb.horse.trainer + ' 조교사', no: cb.no, idx: cb.idx, tone: 'steel'
    });

    /* ⑦ 최근 폼 — 최근 폼 최상위 */
    var fm = F.slice().sort(function (a, b) { return b.horse.stats.form - a.horse.stats.form; })[0];
    items.push({
      num: '7', key: 'form', title: '최근 폼', badge: '폼 ' + fm.horse.stats.form,
      line: '최근 3경기 상승세 · 폼 ' + fm.horse.stats.form + ' (' + fm.horse.name + ')', no: fm.no, idx: fm.idx, tone: 'red'
    });

    state.analysis = items;
  }

  /* ---------- 배당 조회 (실시간 마켓 변동 반영) ---------- */
  function oddsWin(i) { return Math.max(1.1, round1(state.baseOdds.win[i] * state.market[i])); }
  function oddsPair(i, j) { return Math.max(1.1, round1(state.baseOdds.pair[i][j] * Math.sqrt(state.market[i] * state.market[j]))); }
  function oddsExacta(i, j) { return Math.max(1.1, round1(state.baseOdds.exacta[i][j] * Math.sqrt(state.market[i] * state.market[j]))); }
  function currentOddsFor(type, picks) {
    if (type === 'win') return oddsWin(picks[0]);
    if (type === 'quinella') return oddsPair(picks[0], picks[1]);
    return oddsExacta(picks[0], picks[1]);
  }

  function jitterMarket() {
    if (state.phase !== 'betting') return;
    for (var i = 0; i < state.market.length; i++) {
      state.market[i] = clamp(state.market[i] + (Math.random() - 0.5) * 0.045, 0.90, 1.12);
    }
    renderHorseGrid();
    renderBetPreview();
  }

  /* ============================================================
     봇 참가자 (미리보기 샘플)
  ============================================================ */
  function placeBotBets(seed) {
    var rng = mulberry32(hashStr('bots|' + seed));
    var F = state.field, n = F.length;
    var weightsBase = F.map(function (e) { return state.probs.win[e.idx]; });

    function pickWeighted(weights, exclude) {
      var w = weights.slice();
      if (exclude != null) w[exclude] = 0;
      var sum = w.reduce(function (a, b) { return a + b; }, 0);
      if (sum <= 0) return Math.floor(rng() * n);
      var r = rng() * sum, acc = 0;
      for (var i = 0; i < n; i++) { acc += w[i]; if (r <= acc) return i; }
      return n - 1;
    }

    state.bots.forEach(function (bot) {
      bot.bet = null;
      /* v65 — 100,000 잔액 스케일: 최소 베팅 10,000 미만이면 미참가 · 베팅 10,000 / 30,000 / 50,000 */
      if (bot.balance < 10000) return;
      var amounts = [10000, 30000, 50000].filter(function (a) { return a <= bot.balance; });
      var amount = amounts[Math.floor(rng() * amounts.length)];

      var type;
      if (bot.style === 'quinella') type = rng() < 0.85 ? 'quinella' : 'exacta';
      else { var r = rng(); type = r < 0.32 ? 'win' : r < 0.72 ? 'quinella' : 'exacta'; }

      var w = weightsBase.slice();
      if (bot.style === 'favorite') w = w.map(function (p) { return Math.pow(p, 1.7); });
      else if (bot.style === 'closer') w = F.map(function (e) { return state.probs.win[e.idx] * (e.horse.style === '추입' ? 2.6 : 0.7); });
      else if (bot.style === 'front') w = F.map(function (e) { return state.probs.win[e.idx] * (e.horse.style === '선행' ? 2.4 : 0.75); });
      else if (bot.style === 'value') w = F.map(function (e) { return state.probs.win[e.idx] * Math.pow(oddsWin(e.idx), 0.55); });
      else if (bot.style === 'wild') w = F.map(function (e) { return 0.5 + state.probs.win[e.idx] * 1.8; });
      else if (bot.style === 'quinella') w = state.probs.top2.slice();

      var picks = [];
      var first = pickWeighted(w);
      picks.push(first);
      if (type !== 'win') picks.push(pickWeighted(w, first));
      if (type === 'exacta' && rng() < 0.5) picks.reverse();

      var odds = currentOddsFor(type, picks);
      bot.balance -= amount;
      bot.bet = { type: type, picks: picks, amount: amount, odds: odds, potential: Math.round(amount * odds) };
    });
  }

  /* ============================================================
     렌더 — 머리 · 말 목록 · 분석 · 리더보드
  ============================================================ */
  function renderAll() {
    $app.dataset.phase = state.phase;
    $raceNo.textContent = '제' + state.raceNo + '경주';
    $anRace.textContent = '제' + state.raceNo + '경주 · ' + state.field.length + '두';
    if ($stageWaitSub) $stageWaitSub.textContent = '제' + state.raceNo + '경주 · 출전 ' + state.field.length + '두 · 예측 등록 후 출발';
    $balance.textContent = fmt(state.balance);
    updateRefillUI();
    $stagePill.textContent = stagePillText();
    $stagePill.dataset.mode = state.phase;
    updateStartBtn();
    $stageWait.hidden = !(state.phase === 'betting' || state.phase === 'gate');
    $stageWait.classList.toggle('is-gate', state.phase === 'gate');
    $stageResult.hidden = true;
    $stageFlash.hidden = true;
    if ($replayUi) $replayUi.hidden = true;
    if ($replayPodium) $replayPodium.innerHTML = '';
    if ($pdkUi) $pdkUi.hidden = state.phase !== 'paddock';
    state.paddockIdx = -1;
    if (state.phase === 'paddock') updatePaddockUI(Math.max(0, Date.now() - state.paddockStart));
    applyLightUI();
    applyCamUI();
    if (T3D) { try { T3D.setField(state.field, state.raceNo, state.trackTheme); } catch (e) {} }
    applyTrackThemeUI();
    applyCommentaryUI();
    renderHorseGrid();
    renderBetTypes();
    renderAnalysis();
    renderBoard();
    renderBetPreview();
    updatePhaseControls();
    updateRankChips(state.rankOrder, state.phase === 'result' ? 'final' : 'predict');
  }

  /* 🏟🔒 경주장 테마 선택 잠금 — 예시장(출발 5분 전 마감)이 시작되면 경기(예시장·예측 마감·게이트·주행·판정 리플레이)가
     끝날 때까지 테마를 바꿀 수 없다. 경주가 끝난 결과 화면과 다음 경주 준비(opening)·대회 시간 대기 안내 중에는 다시 열린다. */
  /* 🔒 v64: 테스트 종료 — 예시장(paddock) 시작부터 경주 종료(판정 리플레이)까지 경주장 테마 변경 잠금.
     대기(opening · 결과 · 대회 시간 대기 안내) 중에는 다시 열린다. */
  var THEME_LOCK_ENABLED = true;
  var TRACK_THEME_LOCK_PHASES = { paddock: 1, betting: 1, gate: 1, racing: 1, replay: 1 };
  function trackThemeLocked() {
    if (!THEME_LOCK_ENABLED) return false;       /* 테스트용 잠금 해제 */
    if (sched.overlayVisible) return false;      /* 대회 시간 대기 안내 중 — 아직 경주가 시작되지 않았다 */
    return !!TRACK_THEME_LOCK_PHASES[state.phase];
  }
  function applyTrackThemeUI() {
    if (!$trackBadge) return;
    var locked = trackThemeLocked();
    var idx = state.trackTheme == null ? 0 : state.trackTheme;
    var T = TRACK_THEMES[idx] || TRACK_THEMES[0];
    var html = locked
      ? '<i class="tt-ico" aria-hidden="true">⏳</i><span class="tt-full">경기 중</span><span class="tt-short">경기 중</span>'
      : '<i class="tt-ico" aria-hidden="true">' + T.ico + '</i>' +
        '<span class="tt-full">' + T.name + '</span>' +
        '<span class="tt-short">' + T.short + '</span>';
    var sig = String(idx) + (locked ? 'L' : 'O');
    $trackBadge.dataset.sig = sig;
    if ($trackBadge.dataset.theme !== String(idx)) $trackBadge.dataset.theme = String(idx);
    if ($trackBadge.dataset.built !== '1' || $trackBadge.dataset.shownSig !== sig) {
      $trackBadge.dataset.built = '1';
      $trackBadge.dataset.shownSig = sig;
      $trackBadge.innerHTML = html;
    }
    $trackBadge.classList.toggle('is-locked', locked);
    if (locked) {
      $trackBadge.disabled = true;
      $trackBadge.setAttribute('aria-disabled', 'true');
      $trackBadge.title = '경기 중 — 주 경주장 테마 선택 잠김 (다음 경주 준비 화면에서 선택)';
      $trackBadge.setAttribute('aria-label', '주 경주장 테마 — 경기 중 잠김');
    } else {
      $trackBadge.disabled = false;
      $trackBadge.removeAttribute('aria-disabled');
      $trackBadge.title = '주 경주장 테마 전환 · ' + T.name;
      $trackBadge.setAttribute('aria-label', '주 경주장 테마 전환 — 현재 ' + T.name);
    }
  }
  function setTrackTheme(i) {
    if (trackThemeLocked()) { applyTrackThemeUI(); return state.trackTheme; }
    state.trackTheme = normTrackTheme(i);
    if (T3D && T3D.setTheme) { try { T3D.setTheme(state.trackTheme); } catch (e) {} }
    applyTrackThemeUI();
    return state.trackTheme;
  }

  function renderBetTypes() {
    $$('.bt-btn', $betTypes).forEach(function (b) {
      var on = b.dataset.betType === state.betType;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.disabled = state.phase !== 'betting' || !!state.bet;
    });
  }

  function styleClass(style) { return style === '선행' ? 'st-front' : style === '선입' ? 'st-stalk' : 'st-closer'; }
  function silkVar(e) { return '--silk:' + e.horse.silk.body + ';--silk-cap:' + e.horse.silk.cap + ';'; }

  function renderHorseGrid() {
    var F = state.field;
    if (!F.length) return;
    var html = '';
    F.forEach(function (e) {
      var selPos = state.selected.indexOf(e.idx);
      var mark = '';
      if (selPos >= 0) {
        if (state.betType === 'win') mark = '선택';
        else if (state.betType === 'quinella') mark = '선택 ' + (selPos + 1);
        else mark = selPos === 0 ? '1착' : '2착';
      }
      var cls = 'horse-card' + (selPos >= 0 ? ' sel sel-' + (selPos + 1) : '');
      var dis = state.phase !== 'betting' || !!state.bet;
      html += '<button type="button" class="' + cls + '" data-idx="' + e.idx + '" data-no="' + e.no + '"' + (dis ? ' disabled' : '') + ' style="' + silkVar(e) + '">' +
        '<span class="hc-no">' + e.no + '</span>' +
        '<span class="hc-main"><span class="hc-line1"><b class="hc-name">' + e.horse.name + '</b><span class="hc-style ' + styleClass(e.horse.style) + '">' + e.horse.style + '</span></span>' +
        '<small class="hc-jy">' + e.jockey.name + ' 기수 · 승률 ' + e.jockey.winRate.toFixed(1) + '%</small></span>' +
        '<span class="hc-odds"><small>단승</small><b>' + oddsWin(e.idx).toFixed(1) + '배</b></span>' +
        (mark ? '<span class="hc-mark">' + mark + '</span>' : '') +
        '</button>';
    });
    $horseGrid.innerHTML = html;
  }

  function pickText() {
    var bt = state.betType;
    var sel = state.selected.map(function (i) { return state.field[i]; });
    if (!sel.length) return bt === 'win' ? '단승 · 1착 마번 1두 선택' : bt === 'quinella' ? '복승 · 1·2착 2두 선택' : '쌍승 · 1착→2착 순서대로 선택';
    if (bt === 'win') return '선택 · ' + sel[0].no + '번 ' + sel[0].horse.name;
    if (sel.length === 1) return bt === 'quinella' ? '복승 · ' + sel[0].no + '번 · 1두 더 선택' : '쌍승 · 1착 ' + sel[0].no + '번 → 2착 선택';
    return bt === 'quinella'
      ? '복승 · ' + sel[0].no + '번 + ' + sel[1].no + '번'
      : '쌍승 · 1착 ' + sel[0].no + '번 → 2착 ' + sel[1].no + '번';
  }

  function renderBetPreview() {
    $pickSlot.textContent = state.bet ? '예측 등록 완료' : pickText();
    $pickSlot.classList.toggle('done', !!state.bet);

    var bt = DATA.betTypes[state.betType];
    var need = bt.picks;

    /* 선택 요약 — 배당·환급은 바로 위 `betOdds` 박스에 큰 글씨로 따로 표시 */
    function selNos() {
      return state.selected.map(function (i) { return state.field[i].no + '번'; }).join(state.betType === 'exacta' ? ' → ' : ' · ');
    }
    function showOdds(mode, capTxt, valTxt, payHtml, warn) {
      if (!$betOdds) return;
      $betOdds.hidden = false;
      $betOdds.classList.toggle('is-idle', mode === 'idle');
      $betOdds.classList.toggle('is-ready', mode === 'ready');
      $betOdds.classList.toggle('warn', !!warn && mode === 'ready');
      $betOddsCap.textContent = capTxt;
      $betOddsVal.textContent = valTxt;
      $betOddsPay.innerHTML = payHtml || '';
    }

    if (state.bet) {
      $betPreview.innerHTML = '<b>등록 완료</b> · ' + betText(state.bet) + ' · ' + fmt(state.bet.amount) + ' 레드';
      $betPreview.classList.remove('warn');
      showOdds('ready', bt.label + ' 배당', state.bet.odds.toFixed(1) + '배', '적중 시 <b>' + fmt(state.bet.potential) + ' 레드</b>', false);
      return;
    }
    if (state.phase !== 'betting') {
      $betPreview.textContent = state.phase === 'opening' ? '대회 개막 오프닝이 진행 중입니다. 곧 예시장이 시작됩니다.' : state.phase === 'paddock' ? '예시장이 진행 중입니다. 곧 게이트에 입장합니다.' : state.phase === 'gate' ? '게이트에 입장하고 있습니다. 곧 출발합니다!' : state.phase === 'racing' ? '경주가 진행 중입니다.' : state.phase === 'replay' ? '결승선 사진 판정 중입니다.' : '이번 경주가 끝났습니다. 결과를 확인하세요.';
      $betPreview.classList.remove('warn');
      if ($betOdds) $betOdds.hidden = !state.bet;
      return;
    }
    if (state.selected.length < need) {
      var hint = state.betType === 'win' ? '마번을 고르면 배당이 표시돼요'
        : state.selected.length === 0 ? '두 마리를 고르면 배당이 표시돼요' : '1두 더 선택하면 배당이 표시돼요';
      $betPreview.textContent = state.betType === 'win' ? '마번을 고르면 예상 배당과 적중 시 환수가 표시됩니다.' : (need - state.selected.length) + '두를 더 고르면 예상 배당이 표시됩니다.';
      $betPreview.classList.remove('warn');
      showOdds('idle', bt.label + ' 배당', '–', hint, false);
      return;
    }
    /* 2두(또는 단승 1두) 선택 완료 — 실제 정산 공식(oddsWin/oddsPair/oddsExacta) 그대로 배당 산출 */
    var odds = currentOddsFor(state.betType, state.selected);
    var selTxt = bt.label + ' ' + selNos();
    var amt = Number($amountInput.value) || 0;
    if (amt <= 0) {
      $betPreview.textContent = selTxt + ' · 금액을 입력해 주세요.'; $betPreview.classList.add('warn');
      showOdds('ready', bt.label + ' 배당', odds.toFixed(1) + '배', '금액을 입력해 주세요.', true);
      return;
    }
    if (amt > state.balance) {
      $betPreview.textContent = selTxt + ' · 보유 레드(' + fmt(state.balance) + ')가 부족합니다.'; $betPreview.classList.add('warn');
      showOdds('ready', bt.label + ' 배당', odds.toFixed(1) + '배', '보유 레드가 부족합니다.', true);
      return;
    }
    var pot = Math.round(amt * odds);
    $betPreview.innerHTML = selTxt + ' · ' + fmt(amt) + ' 레드';
    $betPreview.classList.remove('warn');
    showOdds('ready', bt.label + ' 배당', odds.toFixed(1) + '배', '예상 환급 <b>' + fmt(pot) + ' 레드</b>', false);
  }

  function renderAnalysis() {
    var html = '';
    state.analysis.forEach(function (it) {
      var e = state.field[it.idx];
      html += '<button type="button" class="an-item tone-' + it.tone + '" data-idx="' + it.idx + '" data-no="' + it.no + '" style="' + silkVar(e) + '" aria-label="' + it.title + ' 추천 ' + it.no + '번 — 누르면 선택">' +
        '<span class="an-num">' + it.num + '</span>' +
        '<span class="an-body">' +
          '<span class="an-title-row"><b>' + it.title + '</b><em class="an-badge">' + it.badge + '</em></span>' +
          '<span class="an-line">' + it.line + '</span>' +
        '</span>' +
        '<span class="an-pick"><small>추천</small><b>' + it.no + '번</b></span>' +
        '</button>';
    });
    $analysisList.innerHTML = html;
  }

  function boardRows() {
    var rows = [{ name: DATA.user.name, me: true, balance: state.balance, bot: false }];
    state.bots.forEach(function (b) { rows.push({ name: b.name, me: false, balance: b.balance, bot: true }); });
    rows.sort(function (a, b) { return b.balance - a.balance || (a.me ? -1 : 1); });
    var prev = state.rankBefore || {};
    return rows.map(function (r, i) { return { rank: i + 1, name: r.name, me: r.me, bot: r.bot, balance: r.balance, prev: prev[r.name] || 0 }; });
  }

  function renderBoard() {
    var rows = boardRows();
    var html = '';
    rows.forEach(function (r) {
      var delta = '';
      if (r.prev) {
        var d = r.prev - r.rank;
        if (d > 0) delta = '<span class="bd-delta up">▲' + d + '</span>';
        else if (d < 0) delta = '<span class="bd-delta down">▼' + (-d) + '</span>';
        else delta = '<span class="bd-delta same">–</span>';
      }
      html += '<li class="bd-row' + (r.me ? ' me' : '') + ' rank-' + r.rank + '">' +
        '<span class="bd-rank">' + r.rank + '</span>' +
        '<span class="bd-name">' + r.name + (r.me ? '<em class="bd-me-chip">나</em>' : '') + (r.bot ? '<em class="bd-bot-chip">미리보기</em>' : '') + delta + '</span>' +
        '<span class="bd-red">' + fmt(r.balance) + ' 레드</span>' +
        '</li>';
    });
    $boardList.innerHTML = html;
  }

  function renderCountdown(left) {
    var sec = Math.max(0, Math.ceil(left / 1000));
    var txt = pad2(Math.floor(sec / 60)) + ':' + pad2(sec % 60);
    $countdown.textContent = txt;
    $stageWaitTime.textContent = txt;
  }

  function bcastPhase() {
    if (state.phase === 'opening') return '대회 개막';
    if (state.phase === 'paddock') return '예시장';
    if (state.phase === 'gate') return '게이트 입장';
    if (state.phase === 'betting') return '출발 대기';
    if (state.phase === 'replay') return '결승 판정';
    if (state.phase === 'result') return '도착';
    var p = state.leaderS || 0;
    var lapS = (((p * (state.raceLaps || 1)) % 1) + 1) % 1;
    if (p < 0.045) return '출발';
    if (p > 0.955) return '결승';
    if (lapS >= 0.555 && lapS < 0.807) return '3~4코너';
    if (lapS >= 0.052 && lapS < 0.307) return '1·2코너';
    if (lapS >= 0.807) return '직선 스퍼트';
    if (p > 0.80) return '막판 스퍼트';
    return '전반';
  }
  function stagePillText() { return bcastPhase(); }
  /* 질주 중 구간 배지 업데이트 (약 8Hz, 값이 바뀔 때만 DOM 갱신) */
  var _lastPhaseTxt = '';
  function updateStagePill() {
    var pt = bcastPhase();
    if (pt !== _lastPhaseTxt) {
      _lastPhaseTxt = pt;
      if ($stagePill) { $stagePill.textContent = pt; $stagePill.dataset.mode = state.phase; }
    }
  }

  function renderHeadPhase() {
    $app.dataset.phase = state.phase;
    _lastPhaseTxt = '';
    applyTrackThemeUI();
    updateStagePill();
    $stagePill.textContent = stagePillText();
    $stagePill.dataset.mode = state.phase;
    updateStartBtn();
    $stageWait.hidden = !(state.phase === 'betting' || state.phase === 'gate');
    $stageWait.classList.toggle('is-gate', state.phase === 'gate');
    if (state.phase === 'opening' || state.phase === 'betting' || state.phase === 'paddock' || state.phase === 'gate') {
      $countLabel.textContent = '출발까지';
      $countdown.classList.remove('is-word');
      $stageWaitLabel.textContent = state.phase === 'gate' ? '게이트 입장' : '출발까지';
    } else if (state.phase === 'racing') {
      $countLabel.textContent = '경주 상태';
      $countdown.textContent = '질주 중';
      $countdown.classList.add('is-word');
    } else if (state.phase === 'replay') {
      $countLabel.textContent = '경주 상태';
      $countdown.textContent = '판정 중';
      $countdown.classList.add('is-word');
    } else {
      $countLabel.textContent = '경주 상태';
      $countdown.textContent = '도착';
      $countdown.classList.add('is-word');
    }
    if (state.phase === 'betting') $countdown.classList.remove('is-word');
    updateRefillUI();
  }

  function updatePhaseControls() {
    var betting = state.phase === 'betting' && !state.bet;
    $betTypes.querySelectorAll('.bt-btn').forEach(function (b) { b.disabled = !betting; });
    $('#amtQuick').querySelectorAll('button').forEach(function (b) { b.disabled = state.phase !== 'betting' || !!state.bet; });
    $amountInput.disabled = state.phase !== 'betting' || !!state.bet;
    $registerBtn.disabled = state.phase !== 'betting' || !!state.bet;
    $registerBtn.textContent = state.bet ? '예측 등록 완료' : state.phase === 'opening' ? '오프닝 진행 중' : state.phase === 'paddock' ? '예시장 진행 중' : state.phase === 'gate' ? '게이트 입장 중' : state.phase === 'racing' ? '경주 진행 중' : state.phase === 'replay' ? '결승 판정 중' : state.phase === 'result' ? '경주 종료' : '예측 등록';
    $$('.an-item', $analysisList).forEach(function (el) { el.classList.toggle('locked', state.phase !== 'betting' || !!state.bet); });
  }

  /* ---------- 상단 실시간 순위 칩 ---------- */
  function updateRankChips(order, mode) {
    if (!order || !order.length) {
      /* 예상: AI 종합 적합도 순 상위 5두 */
      order = state.field.slice().sort(function (a, b) { return b.strength - a.strength; }).map(function (e) { return e.idx; });
      if (mode === 'live' || mode === 'final') return;
    }
    var sig = mode + '|' + order.slice(0, 5).join(',');
    if (sig === state.rankSig) return;
    state.rankSig = sig;
    state.rankOrder = order.slice();
    state.rankMode = mode;
    var html = '';
    for (var k = 0; k < Math.min(5, order.length); k++) {
      var e = state.field[order[k]];
      if (!e) continue;
      html += '<span class="rk-chip' + (k === 0 ? ' lead' : '') + '" style="' + silkVar(e) + '">' +
        '<em class="rk-pos">' + (mode === 'predict' ? '예상' + (k + 1) : (k + 1) + '위') + '</em>' +
        '<i class="rk-no">' + e.no + '</i><span class="rk-name">' + e.horse.name + '</span></span>';
    }
    $liveRank.innerHTML = html;
  }

  /* ============================================================
     승식 · 선택 · 금액 · 예측 등록
  ============================================================ */
  function setBetType(type) {
    if (!DATA.betTypes[type]) return;
    if (state.phase !== 'betting' || state.bet) { SFX.err(); return; }
    state.betType = type;
    var max = DATA.betTypes[type].picks;
    if (state.selected.length > max) state.selected = state.selected.slice(0, max);
    SFX.click();
    renderBetTypes();
    renderHorseGrid();
    renderBetPreview();
  }

  function toggleHorse(idx) {
    if (state.phase !== 'betting') return;
    if (state.bet) { toast('예측 등록 후에는 마번을 바꿀 수 없습니다.', true); SFX.err(); return; }
    var max = DATA.betTypes[state.betType].picks;
    var p = state.selected.indexOf(idx);
    if (p >= 0) state.selected.splice(p, 1);
    else {
      if (state.selected.length >= max) state.selected.shift();
      state.selected.push(idx);
    }
    SFX.click();
    renderHorseGrid();
    renderBetPreview();
  }

  function setAmount(val) {
    if (state.phase !== 'betting' || state.bet) return;
    var amt = Math.floor(Number(val) || 0);
    if (val === 'all') amt = state.balance;
    if (amt > state.balance) amt = state.balance;
    if (amt < 0) amt = 0;
    state.amount = amt;
    $amountInput.value = amt;
    renderBetPreview();
  }

  function registerBet() {
    if (state.phase !== 'betting') { SFX.err(); return; }
    if (state.bet) { toast('이번 경주 예측은 이미 등록했습니다.'); return; }
    var need = DATA.betTypes[state.betType].picks;
    if (state.selected.length < need) {
      toast(need === 1 ? '마번을 1개 선택해 주세요.' : '마번을 2개 선택해 주세요.', true);
      SFX.err();
      $registerBtn.classList.remove('shake'); void $registerBtn.offsetWidth; $registerBtn.classList.add('shake');
      return;
    }
    var amt = Math.floor(Number($amountInput.value) || 0);
    if (amt < MIN_BET) { toast('최소 ' + fmt(MIN_BET) + ' 레드부터 등록할 수 있습니다.', true); SFX.err(); return; }
    if (amt > state.balance) { toast('보유 레드가 부족합니다.', true); SFX.err(); return; }
    var picks = state.selected.slice();
    var odds = currentOddsFor(state.betType, picks);
    state.amount = amt;
    state.balance -= amt;
    state.bet = { type: state.betType, picks: picks, amount: amt, odds: odds, potential: Math.round(amt * odds), won: false, payout: 0 };
    $balance.textContent = fmt(state.balance);
    $balance.classList.remove('bump'); void $balance.offsetWidth; $balance.classList.add('bump');
    updateRefillUI();
    SFX.click();
    toast('예측 등록 완료 · ' + betText(state.bet));
    renderHorseGrid();
    renderBetTypes();
    updatePhaseControls();
    renderBetPreview();
  }

  function betText(bet) {
    var lbl = DATA.betTypes[bet.type].label;
    var names = bet.picks.map(function (i) { var e = state.field[i]; return e.no + '번 ' + e.horse.name; });
    return bet.type === 'exacta' ? lbl + ' ' + names[0] + ' → ' + names[1] : lbl + ' ' + names.join(' · ');
  }

  /* ============================================================
     카운트다운
  ============================================================ */
  var countTimer = null;
  var lastTickSec = -1;
  function startCountdown() {
    stopCountdown();
    lastTickSec = -1;
    countTimer = setInterval(tickCountdown, 200);
    tickCountdown();
  }
  function stopCountdown() { if (countTimer) { clearInterval(countTimer); countTimer = null; } }
  function tickCountdown() {
    var nowN = Date.now();
    if (state.phase === 'opening') {
      renderCountdown(Math.max(0, state.endsAt - nowN));
      return;
    }
    if (state.phase === 'gate') {
      var leftG = Math.max(0, (state.endsAt || nowN) - nowN);
      renderCountdown(leftG);
      return;                     /* 출발(탕!)은 게이트 시나리오 타이머(launchRaceNow)가 정확한 순간에 실행 */
    }
    if (state.phase === 'paddock') {
      var el = Math.max(0, nowN - state.paddockStart);
      state.paddockElapsed = el / 1000;
      updatePaddockUI(el);                 /* 소개 음성 끝 + 호흡 간격 → 다음 말, 마지막 말 끝나면 enterBettingFromPaddock() */
      if (state.phase !== 'paddock') return;
      renderCountdown(Math.max(0, state.endsAt - nowN));
      return;
    }
    if (state.phase !== 'betting') return;
    var left = Math.max(0, state.endsAt - nowN);
    renderCountdown(left);
    /* 마지막 5초 = 게이트 진입/대기 (베팅 마감 → 게이트 클로즈업 + 말울음 + 나팔) */
    if (left <= GATE_MS) { enterGateEntry(); return; }
    var sec = Math.ceil(left / 1000);
    if (sec <= 8 && sec > 0 && sec !== lastTickSec) { lastTickSec = sec; SFX.tick(); }
    if (nowN >= state.nextMarketAt) { state.nextMarketAt = nowN + 2600; jitterMarket(); }
  }

  /* ---------- 예시장(파독) — 3초마다 출전마 소개 카드 · 건너뛰기 ---------- */
  function styleBg(style) { return style === '선행' ? '#C4183C' : style === '선입' ? '#A66A12' : '#2563A8'; }
  function paddockTrait(e) {
    var h = e.horse.stats;
    if (e.horse.style === '선행') return '선두를 노리는 선행형 · 초반 강도 ' + h.early;
    if (e.horse.style === '선입') return '중위권에서 승부 · 기수 궁합 ' + h.chem;
    return '막판 승부 추입형 · 뒷심 ' + h.kick;
  }
  function paddockCardHtml(e, i, n) {
    var dots = '';
    for (var k = 0; k < n; k++) dots += '<i' + (k === i ? ' class="on"' : '') + '></i>';
    return '<i class="pc-no" style="' + silkVar(e) + '">' + e.no + '</i>' +
      '<span class="pc-body">' +
        '<span class="pc-l1"><b>' + e.horse.name + '</b><em class="pc-style" style="background:' + styleBg(e.horse.style) + '">' + e.horse.style + '</em><em>' + e.jockey.name + ' 기수 · 승률 ' + e.jockey.winRate.toFixed(1) + '%</em></span>' +
        '<span class="pc-l2">' + paddockTrait(e) + ' · ' + e.horse.trainer + ' 조교사</span>' +
        '<span class="pc-l3">' + e.no + '번 출전 · 단독 소개 ' + (i + 1) + ' / ' + n + '</span>' +
      '</span>' +
      '<span class="pdk-dots" aria-hidden="true">' + dots + '</span>';
  }
  /* ============================================================
     v5 예시장(파독) — 한 마리 한 마리 7종 분석 힌트 드립 + 관전 포인트 요약
     · 데이터(레드마AI·폼·예상지·궁합·전개·기대값·게이트·배당·각질·능력치)와 100% 일치하는 힌트만
     · 말별 음성은 onended 완주 후 호흡 간격 → 다음 말 / 관전 포인트 요약 → "선택을 시작해 주세요!" → 끝(v60: 1회만, 반복 없음)
     · 게이트 입장 시각(endsAt - GATE_MS)에 맞춰 예시장이 자연스럽게 끝난다
  ============================================================ */
  function analysisByKey(key) {
    var A = state.analysis || [];
    for (var i = 0; i < A.length; i++) if (A[i].key === key) return A[i];
    return null;
  }
  function fieldSortedIdx(scoreFn) {
    return state.field.slice().sort(function (a, b) { return scoreFn(b) - scoreFn(a); }).map(function (e) { return e.idx; });
  }
  /* 말별 데이터 기반 힌트 드립 목록 (우선순위 순, 모두 실제 데이터 조건과 일치) */
  function horseHintKeys(e) {
    var F = state.field, out = [];
    var ai = analysisByKey('ai'), jra = analysisByKey('jra'), quant = analysisByKey('quant'), press = analysisByKey('press');
    var gate = analysisByKey('gate'), combo = analysisByKey('combo'), form = analysisByKey('form');
    if (ai && ai.idx === e.idx) out.push('dh:fav');              /* 레드마AI 종합 적합도 1순위 */
    if (form && form.idx === e.idx) out.push('dh:form');         /* 최근 폼 1순위 */
    if (press && press.idx === e.idx) out.push('dh:press');      /* 예상지 컨센서스 1순위 */
    if (combo && combo.idx === e.idx) out.push('dh:combo');      /* 기수·조교사 궁합 1순위 */
    if (jra && jra.idx === e.idx) out.push('dh:dark');           /* 전개 예측 유리 */
    if (quant && quant.idx === e.idx) out.push('dh:quant');      /* 배당 대비 기대값 1위 */
    if (gate && gate.idx === e.idx) out.push('dh:gate');         /* 게이트·주로 적성 1위 */
    var byJockey = F.slice().sort(function (a, b) { return b.jockey.winRate - a.jockey.winRate; });
    if ((byJockey[0] && byJockey[0].idx === e.idx) || (byJockey[1] && byJockey[1].idx === e.idx)) out.push('dh:strong');
    if (state.probs && state.probs.win) {
      var byWin = F.slice().sort(function (a, b) { return state.probs.win[b.idx] - state.probs.win[a.idx]; });
      if (byWin[0] && byWin[0].idx === e.idx) out.push('dh:pop');
      if (byWin[F.length - 1] && byWin[F.length - 1].idx === e.idx) out.push('dh:odds');
    }
    if (e.horse.style === '선행') out.push('dh:front');
    else if (e.horse.style === '선입') out.push('dh:stalker');
    else out.push('dh:closer');
    var byEarly = fieldSortedIdx(function (x) { return x.horse.stats.early; });
    var byKick = fieldSortedIdx(function (x) { return x.horse.stats.kick; });
    var byStam = fieldSortedIdx(function (x) { return x.horse.stats.stamina; });
    var byForm = fieldSortedIdx(function (x) { return x.horse.stats.form; });
    if (byEarly.indexOf(e.idx) < 3) out.push('dh:speed');
    if (byKick.indexOf(e.idx) < 3) out.push('dh:kick');
    if (byStam.indexOf(e.idx) < 3) out.push('dh:stay');
    if (byForm.indexOf(e.idx) < 3) out.push('dh:cond');
    if (!out.length) out.push('dh:cond');
    return out;
  }
  function paddockSegTokens(seg) {
    var F = state.field;
    if (!seg) return [];
    if (seg.kind === 'horse') {
      var e = F[seg.idx];
      if (!e) return [];
      var nn = numNameTokens(e), jt = jockeyTok(e);
      if (!nn) return [];
      var toks = [{ t: nn[0], gap: 0.07 }, { t: nn[1], gap: 0.11 }];
      if (jt) toks.push({ t: jt, gap: 0.085 });
      /* v64: 그 말에 맞는 미사용 힌트가 없으면(풀 소진) 이름·기수 소개만 하고 힌트는 생략 */
      if (seg.hint) toks.push({ t: 'dh:' + seg.hint.slice(3) });
      return toks;
    }
    return (seg.tokens || []).slice();
  }
  /* ============================================================
     v64 예시장 해설 노-리바이벌(no-revival) 셔플 풀 —
     한 번 큐에 넣거나 재생한 예시장 해설 멘트 클립(말 힌트 d_* · 관전 요약 s_* · p_hot)은
     같은 예시장 안에서 다시 쓰지 않고, 경주가 바뀌어도 아직 한 번도 안 쓴 클립을 먼저 쓴다.
     사용 기록은 localStorage 에 사이클 단위로 남아 새로고침해도 같은 멘트가 되살아나지 않으며,
     그 풀(힌트 17종 / 요약 10종)의 클립이 전부 소진됐을 때만 그 풀을 리셋한다.
     ============================================================ */
  var PAD_POOL_LS = 'redma_cup_pad_pool_v1';
  var PAD_HINT_KEYS = ['d_fav', 'd_form', 'd_press', 'd_combo', 'd_dark', 'd_quant', 'd_gate', 'd_strong', 'd_pop', 'd_odds', 'd_front', 'd_stalker', 'd_closer', 'd_speed', 'd_kick', 'd_stay', 'd_cond'];
  var PAD_SUM_KEYS = ['s_point', 's_ai', 's_top', 's_lead', 's_close', 's_drive', 'p_hot', 's_form', 's_formend', 's_select'];
  function padPoolRead() {
    var p = null;
    try { p = JSON.parse(localStorage.getItem(PAD_POOL_LS) || 'null'); } catch (e) { p = null; }
    if (!p || typeof p !== 'object') p = {};
    if (!Array.isArray(p.hint)) p.hint = [];
    if (!Array.isArray(p.sum)) p.sum = [];
    return p;
  }
  function padPoolWrite(p) {
    try { localStorage.setItem(PAD_POOL_LS, JSON.stringify({ v: 1, hint: p.hint, sum: p.sum, at: Date.now() })); } catch (e) {}
  }
  function padPoolAllUsed(used, all) {
    for (var i = 0; i < all.length; i++) if (used.indexOf(all[i]) < 0) return false;
    return true;
  }
  function padPoolResetIfExhausted(p) {
    if (padPoolAllUsed(p.hint, PAD_HINT_KEYS)) p.hint = [];
    if (padPoolAllUsed(p.sum, PAD_SUM_KEYS)) p.sum = [];
  }
  function summarySegments(round, claimSum) {
    var F = state.field, segs = [];
    if (!F.length) return segs;
    var ai = analysisByKey('ai'), form = analysisByKey('form');
    var byEarly = fieldSortedIdx(function (x) { return x.horse.stats.early; });
    var byKick = fieldSortedIdx(function (x) { return x.horse.stats.kick; });
    var claim = claimSum || function () { return true; };
    if (ai && F[ai.idx]) {
      var e1 = F[ai.idx];
      if (claim(['s_point', 's_ai', 's_top']))
        segs.push({ kind: 'summary', type: 'ai', focusIdx: ai.idx, tag: 'pad:s' + round + ':ai', tokens: toks(['sh:point', 'sh:ai', 'n:' + e1.no, hTok(e1), 'sh:top']) });
    }
    if (byEarly.length >= 2) {
      var a = F[byEarly[0]], b = F[byEarly[1]];
      if (claim('s_lead')) {
        /* v64: 마무리 "두 말의 경쟁이 뜨겁겠는데요!"(s_drive)는 경주당 딱 1회 — 초반 주도권에만 붙이고,
           막판 추격전은 다른 미사용 멘트(p_hot "아슬아슬한 접전입니다!")로 끝낸다. */
        var lt = ['sh:lead', 'n:' + a.no, 'n:' + b.no];
        if (claim('s_drive')) lt.push('sh:drive');
        segs.push({ kind: 'summary', type: 'lead', focusIdx: byEarly[0], tag: 'pad:s' + round + ':lead', tokens: lt });
      }
    }
    if (byKick.length >= 2) {
      var c = F[byKick[0]], d = F[byKick[1]];
      if (claim('s_close')) {
        var ct = ['sh:close', 'n:' + c.no, 'n:' + d.no];
        if (claim('p_hot')) ct.push('ph:hot');
        segs.push({ kind: 'summary', type: 'close', focusIdx: byKick[0], tag: 'pad:s' + round + ':close', tokens: ct });
      }
    }
    if (form && F[form.idx]) {
      var f = F[form.idx];
      if (claim(['s_form', 's_formend']))
        segs.push({ kind: 'summary', type: 'form', focusIdx: form.idx, tag: 'pad:s' + round + ':form', tokens: toks(['sh:form', 'n:' + f.no, hTok(f), 'sh:formend']) });
    }
    return segs;
  }
  /* 세그먼트 예상 재생 길이(ms) — 실제 클립 길이 합 ÷ 배속 + 토큰 간 간격 + 호흡 */
  function paddockSegEstMs(seg) {
    var rate = seg.kind === 'horse' ? 1.08 : 1.10;
    var tokens = paddockSegTokens(seg);
    var sec = 0;
    if (AUDIO && AUDIO.narrEstimate) { try { sec = AUDIO.narrEstimate(tokens, { rate: rate, gap: 0.075 }); } catch (err) { sec = 0; } }
    if (!sec) sec = seg.kind === 'horse' ? 5.5 : 3.5;
    return Math.max(PADDOCK_WIN_MIN, Math.round(sec * 1000 + PADDOCK_BREATH_MS + 140));
  }
  /* v59: 예시장 해설은 경주당 딱 1회 — [전 두수 한 번씩 말 소개] → [관전 포인트 요약] → 끝(예측 선택 대기).
     예전에는 게이트 입장까지 시간이 남으면 말 소개 라운드(round 1·2…)를 다시 돌아, 관전 포인트 요약 뒤에
     "1번 하늘의 왕자 …" 식의 말 소개가 또 시작됐다(같은 말을 힌트만 바꿔 2~4번 반복).
     소개 → 요약이 끝나면 예시장을 종료하고 출발 전까지 예측 선택 화면으로 대기한다. */
  function buildPaddockPlan() {
    var F = state.field || [], n = F.length;
    if (!n) return [];
    var pool = padPoolRead();
    padPoolResetIfExhausted(pool);
    var raceHint = {}, raceSum = {};
    /* 요약 멘트 클립 클레임 — 문자열 하나 또는 배열을 한꺼번에(전부 미사용일 때만) */
    function claimSum(keys) {
      var arr = (typeof keys === 'string') ? [keys] : keys, i;
      for (i = 0; i < arr.length; i++) {
        if (!arr[i] || raceSum[arr[i]] || pool.sum.indexOf(arr[i]) >= 0) return false;
      }
      for (i = 0; i < arr.length; i++) { raceSum[arr[i]] = 1; pool.sum.push(arr[i]); }
      return true;
    }
    /* v64: 예전에는 모든 말이 hs[0] 하나만 봐서 같은 각질 힌트(d_stalker·d_closer…)가
       여러 말에게 중복 배정됐다. 이제는 그 말에게 유효한 힌트 중 아직 한 번도 안 쓴
       클립을 최대 매칭(Kuhn)으로 중복 없이 최대한 배정하고, 풀 17종이 전부 소진된
       순간에만 풀을 리셋한다(그래도 경주 내 중복은 raceHint 가 계속 막는다). */
    var hsAll = [], hsSorted = [], elig = {}, i, j;
    for (i = 0; i < n; i++) {
      var hl0 = horseHintKeys(F[i]) || [];
      hsAll.push(hl0);
      for (j = 0; j < hl0.length; j++) elig[hl0[j]] = (elig[hl0[j]] || 0) + 1;
    }
    for (i = 0; i < n; i++) {
      (function (hl) {
        /* 이 경주에서 이 힌트를 쓸 수 있는 말이 적은(희소한) 힌트부터 — 남는 힌트를 줄인다 */
        hsSorted.push(hl.slice().sort(function (a, b) {
          return (elig[a] || 0) - (elig[b] || 0) || hl.indexOf(a) - hl.indexOf(b);
        }));
      })(hsAll[i]);
    }
    function hintAvail(key) { return !raceHint[key] && pool.hint.indexOf(key) < 0; }
    function tryMatch(hi, seen, matchKey) {
      var cands = hsSorted[hi];
      for (var c = 0; c < cands.length; c++) {
        var hk = cands[c], key = 'd_' + hk.slice(3);
        if (!hintAvail(key) || seen[key]) continue;
        seen[key] = 1;
        if (matchKey[key] == null || tryMatch(matchKey[key], seen, matchKey)) { matchKey[key] = hi; return true; }
      }
      return false;
    }
    function runMatch(hintBy) {
      var matchKey = {}, h, seen;
      for (h = 0; h < n; h++) {
        if (hintBy[h] != null) continue;
        seen = {};
        tryMatch(h, seen, matchKey);
      }
      for (var key in matchKey) {
        var hi = matchKey[key];
        hintBy[hi] = 'dh:' + key.slice(2);
        raceHint[key] = 1; pool.hint.push(key);
      }
    }
    var hintBy = {}, unmatched = 0;
    runMatch(hintBy);
    for (i = 0; i < n; i++) if (hintBy[i] == null) unmatched++;
    /* 배정 뒤 풀 17종이 전부 소진됐는데 힌트를 못 받은 말이 남아 있으면 풀을 리셋하고
       그 말들만 새 사이클에서 다시 매칭한다(이번 경주 이미 나간 힌트는 raceHint 로 계속 금지). */
    if (unmatched && padPoolAllUsed(pool.hint, PAD_HINT_KEYS)) {
      pool.hint = [];
      runMatch(hintBy);
    }
    var plan = [];
    for (i = 0; i < n; i++) {
      var e = F[i], hk = hintBy[i] || null;
      var seg = { kind: 'horse', idx: e.idx, hint: hk, round: 0, tag: 'pad:r0:h' + e.no + ':' + (hk ? hk.slice(3) : 'basic') };
      seg.est = paddockSegEstMs(seg);
      plan.push(seg);
    }
    /* 관전 포인트 요약은 경주당 딱 한 번 — 말 소개 직후 */
    var sums = summarySegments(0, claimSum);
    for (var s = 0; s < sums.length; s++) { sums[s].est = paddockSegEstMs(sums[s]); plan.push(sums[s]); }
    /* v60: 마무리 멘트 "선택을 시작해 주세요!" — 경주당 딱 1회, 끝나면(호흡 뒤) 예측 선택(betting) 화면으로 */
    if (claimSum('s_select')) {
      var lastFocus = null;
      for (var q = sums.length - 1; q >= 0; q--) { if (sums[q].focusIdx != null) { lastFocus = sums[q].focusIdx; break; } }
      if (lastFocus == null && plan.length) lastFocus = (plan[plan.length - 1].idx != null) ? plan[plan.length - 1].idx : plan[plan.length - 1].focusIdx;
      var tail = { kind: 'summary', type: 'select', focusIdx: lastFocus, tag: 'pad:s0:select', tokens: ['sh:select'] };
      tail.est = paddockSegEstMs(tail);
      plan.push(tail);
    }
    padPoolWrite(pool);
    return plan;
  }
  function paddockTotalSec() {
    var plan = state.padPlan || [], tot = 0;
    for (var i = 0; i < plan.length; i++) tot += (plan[i].est || 0) / 1000;
    return Math.max(3, tot);
  }
  /* 예시장 세그먼트 해설 — 음성이 끝까지 재생(onDone)되면 _padDoneAt 기록.
     오디오가 아직 잠겨 있으면 시도하지 않고(첫 터치 후 다음 tick 에 재시도),
     브라우저 정책으로 재생이 막히면 onFail 로 표시를 되돌려 다시 시도한다. */
  function maybePaddockNarr(seg, segI) {
    if (!seg || !AUDIO || !AUDIO.narrSay || !state.commentary) return false;
    if (state.phase !== 'paddock' || state.padSegI !== segI) return false;
    if (!state._pdkIntro) state._pdkIntro = {};
    if (!state._pdkTries) state._pdkTries = {};
    if (state._pdkIntro[segI]) return true;
    if (AUDIO.isReady && !AUDIO.isReady()) return false;   /* AudioContext 가 아직 잠겨 있으면(첫 제스처 전) 대기 — 다음 tick 에 재시도 */
    var tries = state._pdkTries[segI] || 0;
    if (tries >= 3) { state._pdkIntro[segI] = 'gaveup'; state._padDoneAt = state._padDoneAt || Date.now(); return true; }
    var tokens = paddockSegTokens(seg);
    if (!tokens.length) { state._pdkIntro[segI] = 'gaveup'; state._padDoneAt = state._padDoneAt || Date.now(); return true; }
    /* v64 런타임 중복 차단 Set 가드 — 같은 예시장에서 이미 큐에 넣거나 재생한 해설 문구
       (힌트 d_* · 요약 s_* · p_hot) 또는 같은 전체 문장은 두 번 다시 넣지 않는다. */
    if (!state._padSaid) state._padSaid = new Set();
    if (!state._padSaidText) state._padSaidText = new Set();
    var keys = [], phraseKeys = [], ti, tk;
    for (ti = 0; ti < tokens.length; ti++) {
      tk = tokens[ti];
      var kk = tokKeyOf(String(tk && typeof tk === 'object' ? tk.t : tk));
      if (!kk) continue;
      keys.push(kk);
      if (kk.indexOf('d_') === 0 || kk.indexOf('s_') === 0 || kk === 'p_hot') phraseKeys.push(kk);
    }
    var sig = keys.join('|'), dup = null;
    for (ti = 0; ti < phraseKeys.length; ti++) if (state._padSaid.has(phraseKeys[ti])) { dup = phraseKeys[ti]; break; }
    if (dup || state._padSaidText.has(sig)) {
      state._pdkIntro[segI] = 'dupskip';
      state._padDoneAt = state._padDoneAt || Date.now();
      return true;
    }
    var ret = AUDIO.narrSay(tokens, {
      rate: seg.kind === 'horse' ? 1.08 : 1.10, gap: 0.075, tag: seg.tag || ('pad:' + segI), interrupt: true, expireAt: Date.now() + 5000,
      onDone: function (res) {
        if (state.phase !== 'paddock' || state.padSegI !== segI) return;
        if (res && res.interrupted) return;
        state._padDoneAt = Date.now();
      },
      onFail: function () {
        state._pdkTries[segI] = (state._pdkTries[segI] || 0) + 1;
        delete state._pdkIntro[segI];
        /* 재생이 막혀 취소된 멘트는 가드 기록에서 되돌려 다음 tick 재시도 때 다시 말할 수 있게 */
        for (var qi = 0; qi < phraseKeys.length; qi++) state._padSaid.delete(phraseKeys[qi]);
        state._padSaidText.delete(sig);
      }
    });
    if (ret === 'now' || ret === 'queued') {
      state._pdkIntro[segI] = true;
      for (ti = 0; ti < phraseKeys.length; ti++) state._padSaid.add(phraseKeys[ti]);
      state._padSaidText.add(sig);
      return true;
    }
    return false;
  }
  function startPaddockWindow(segI, nowN) {
    var F = state.field, plan = state.padPlan || [];
    var seg = plan[segI]; if (!seg) return false;
    state.padSegI = segI;
    state.padIdx = (seg.focusIdx != null) ? seg.focusIdx : seg.idx;   /* 3D 단독 카메라·소개 카드 대상 */
    state.paddockIdx = state.padIdx;
    state._padWinStart = nowN;
    state._padDoneAt = 0;
    state._padWinEst = seg.est || paddockSegEstMs(seg);
    state.padK = 0;
    var e = F[state.padIdx];
    if ($pdkCard && e) $pdkCard.innerHTML = paddockCardHtml(e, state.padIdx, F.length);
    maybePaddockNarr(seg, segI);
    return true;
  }
  function updatePaddockUI(el) {
    var F = state.field;
    var nowN = Date.now();
    if (!F.length || !$pdkCard) return;
    var plan = state.padPlan || [];
    if (!plan.length) { enterBettingFromPaddock(); return; }
    if (state.padSegI == null || state.padSegI < 0) {
      startPaddockWindow(0, nowN);
    } else {
      var segI = state.padSegI, seg = plan[segI];
      maybePaddockNarr(seg, segI);
      var wdt = Math.max(0, nowN - state._padWinStart);
      state.padK = clamp(wdt / Math.max(1, state._padWinEst), 0, 1);
      var started = !!(state._pdkIntro && state._pdkIntro[segI]);
      var done = !!state._padDoneAt && (nowN - state._padDoneAt) >= PADDOCK_BREATH_MS;
      var unl = !AUDIO || !AUDIO.isReady || AUDIO.isReady();
      var noVoice = !started && wdt >= (unl ? PADDOCK_WIN_MIN : 4500);   /* 해설 꺼짐·오디오 잠김(터치 전) → 잠시 기다렸다 다음 말 */
      var maxOver = wdt >= PADDOCK_WIN_MAX;           /* 음성이 중간에 멈췄 경우의 상한 */
      if (started && done || noVoice || maxOver) {
        var nextI = segI + 1;
        var timeToGate = ((state.endsAt || nowN) - nowN) - GATE_MS - PADDOCK_END_BUFFER_MS;
        /* 게이트 입장 시각이 다가오면 — 새 소개를 시작하지 않고(지금 멘트는 끝까지 완주) 예시장 종료 */
        if (nextI >= plan.length || timeToGate < PADDOCK_MIN_SEG_MS) { enterBettingFromPaddock(); return; }
        startPaddockWindow(nextI, nowN);
      }
    }
    /* 남은 시간·전체 길이 예상 — 게이트 입장까지 남은 실제 시간을 넘지 않게 */
    var remainMs = 0;
    if (state.padSegI != null && state.padSegI >= 0) {
      remainMs = Math.max(0, state._padWinStart + state._padWinEst - nowN);
      for (var i = state.padSegI + 1; i < plan.length; i++) remainMs += (plan[i].est || 0);
    }
    var toGate = Math.max(0, (state.endsAt || nowN) - nowN - GATE_MS);
    var showRem = toGate > 0 ? Math.min(remainMs || toGate, toGate) : (remainMs || 0);
    state.paddockTotal = Math.max(1, el / 1000 + showRem / 1000);
    if ($pdkTime) {
      var rem = Math.max(0, Math.ceil(showRem / 1000));
      $pdkTime.textContent = pad2(Math.floor(rem / 60)) + ':' + pad2(rem % 60);
    }
  }
  /* ============================================================
     v5 출발 시나리오 — 게이트 닫힘·대기(3.0s) → 나팔(entry-bugle) →
     나팔 실제 종료 + 정적(1.0s) → 정확히 같은 순간: 탕! + 게이트 열림 + 주행 시작(progress 0) + "경기 시작되었습니다!"
  ============================================================ */
  var GATE_WAIT_SEC = 3.0;      /* 씬 시작(게이트 닫힘) → 나팔까지 */
  var GATE_HOLD_SEC = 1.0;      /* 나팔 종료 → 탕!(출발)까지 정적 */
  var GATE_FANFARE_FALLBACK = 3.19;
  function enterGateEntry() { beginGateScene('auto'); }

  function beginGateScene(src) {
    if (state.phase === 'opening' || state.phase === 'racing' || state.phase === 'replay' || state.phase === 'result') return;
    if (state.gateSeq && state.gateSeq.armed && !state.gateSeq.launched) return;   /* 이미 시나리오 진행 중 */
    if (state.phase === 'paddock') {
      if (AUDIO) { try { AUDIO.paddockStop(); } catch (e) {} }
      if ($pdkUi) $pdkUi.hidden = true;
    }
    stopCountdown();
    state.phase = 'gate';
    state.preStart = true;
    state.leaderS = 0; state.simT = 0; state.firstFinish = null;
    resetFinishFlashQueue();
    renderHeadPhase();
    updatePhaseControls();
    renderBetTypes();
    renderHorseGrid();
    renderBetPreview();
    var t0ms = Date.now(), t0perf = performance.now();
    var tl = null;
    if (AUDIO && AUDIO.preStart) { try { tl = AUDIO.preStart({ waitSec: GATE_WAIT_SEC, holdSec: GATE_HOLD_SEC }); } catch (e) { tl = null; } }
    var fanDur = (tl && tl.fanDur) ? tl.fanDur : GATE_FANFARE_FALLBACK;
    var fanStartMs = t0ms + GATE_WAIT_SEC * 1000;
    var fanEndMs = fanStartMs + fanDur * 1000;
    var launchMs = fanEndMs + GATE_HOLD_SEC * 1000;
    var seq = {
      armed: true, launched: false, src: src || 'auto',
      tSceneStartMs: t0ms, tSceneStartPerf: t0perf,
      tFanfareStartMs: fanStartMs, tFanfareStartPerf: t0perf + GATE_WAIT_SEC * 1000,
      tFanfareEndMs: fanEndMs, tFanfareEndPerf: t0perf + (GATE_WAIT_SEC + fanDur) * 1000,
      tLaunchMs: launchMs, tLaunchPerf: t0perf + (GATE_WAIT_SEC + fanDur + GATE_HOLD_SEC) * 1000,
      fanDur: fanDur, waitSec: GATE_WAIT_SEC, holdSec: GATE_HOLD_SEC,
      audioTl: tl, launchTimer: null, launchedAtMs: 0, launchedAtPerf: 0, launchDriftMs: 0,
      narrationAtMs: 0, gateOpenAtStart: null
    };
    state.gateSeq = seq;
    state.startLog = seq;                 /* 검증 로그 */
    state.endsAt = launchMs;              /* 게이트 카운트다운 = 출발(탕!)까지 남은 시간 */
    armLaunchPoll();
    startCountdown();                     /* 게이트 카운트다운 표시 */
  }
  /* 출발 순간 폴링 — 타이머를 아주 짧게 쪼개 performance.now() 기준 tLaunchPerf 직전(≈5ms)에 발사
     (조금 일찍 발사돼도 탕!·해설 버퍼는 ctx.launchAt 에 예약돼 있어 샘플 정확하게 동시 시작) */
  function armLaunchPoll() {
    var seq = state.gateSeq;
    if (!seq || seq.launched || state.phase !== 'gate') return;
    var left = seq.tLaunchPerf - performance.now();
    if (left <= 0) { launchRaceNow(); return; }   /* v53: 탕! 예약 시각(tLaunchPerf) 이후에만 발사 — 문이 닫힌 채 말이 먼저 나가지 않게 */
    seq.launchTimer = setTimeout(armLaunchPoll, left > 90 ? Math.min(90, left - 50) : Math.max(1, left - 3));
  }
  function enterBettingFromPaddock() {
    if (state.phase !== 'paddock') return;
    if (AUDIO) { try { AUDIO.paddockStop(); } catch (e) {} }
    state.phase = 'betting';
    state.preStart = false;
    state.padIdx = -1;
    state.padSegI = -1;
    state.padK = 0;
    if ($pdkUi) $pdkUi.hidden = true;
    renderHeadPhase();
    updatePhaseControls();
    renderBetTypes();
    renderHorseGrid();
    renderBetPreview();
  }

  /* ============================================================
     방송 오프닝 시퀀스 v2 — 예시장 진입 직전 (opening 단계)
     0.0~3.0s 로고 글로우 인트로 영상 → 3.0~5.5s 타이틀 카드 → 5.5s 예시장 페이드
     · 음성 0 · 3.0s 타이틀 전환 / 5.5s 예시장 전환 효과음 · 건너뛰기 → 즉시 예시장
     · 소리 설정 연동 · 자동재생 차단 시 무음 폴백 → 첫 터치에서 소리 켜기
  ============================================================ */
  var OP_CLIP_SRC = { title: 'opening/opening-title.mp3', sw: 'opening/opening-switch.mp3' };
  var opClips = {};
  var op = { active: false, stage: 'idle', startedAt: 0, titleAt: 0, introT: null, endT: null, hideT: null, videoStarted: false, titleAudioOn: false, log: [] };
  function opLog(ev) { try { op.log.push({ ev: ev, at: Date.now(), race: state.raceNo, phase: state.phase }); if (op.log.length > 40) op.log.shift(); } catch (e) {} }

  function opClip(name) {
    if (!OP_CLIP_SRC[name]) return null;
    if (!opClips[name]) {
      try { var a = new Audio(OP_CLIP_SRC[name]); a.preload = 'auto'; opClips[name] = a; } catch (e) { opClips[name] = null; }
    }
    return opClips[name];
  }
  function opPlayClip(name, offset) {
    var a = opClip(name);
    if (!a || !state.sound) return false;
    try {
      a.pause();
      a.currentTime = Math.max(0, offset || 0);
      a.volume = 1;
      var pr = a.play();
      if (pr && pr.catch) pr.catch(function () {});
      return true;
    } catch (e) { return false; }
  }
  function opStopClips() {
    Object.keys(opClips).forEach(function (k) {
      var a = opClips[k]; if (!a) return;
      try { a.pause(); a.currentTime = 0; } catch (e) {}
    });
  }
  function openingFlash() {
    if (!$opFlash) return;
    $opFlash.classList.remove('go'); void $opFlash.offsetWidth; $opFlash.classList.add('go');
  }
  function clearOpeningTimers() {
    clearTimeout(op.introT); clearTimeout(op.endT); clearTimeout(op.hideT);
    op.introT = op.endT = op.hideT = null;
  }

  /* 오프닝 시작 — setupRace() 마지막에 호출 */
  function startOpening() {
    if (!$opening || !$opVideo) { enterPaddock(); return; }
    clearOpeningTimers();
    op.active = true; op.stage = 'intro'; op.videoStarted = false; op.titleAudioOn = false;
    op.startedAt = Date.now(); op.titleAt = 0;
    opLog('start:' + state.raceNo);
    $opening.hidden = false;
    $opening.classList.remove('is-title', 'is-out', 'is-skip');
    if ($opFlash) $opFlash.classList.remove('go');
    if ($opRound) $opRound.textContent = String(OPENING_ROUND);
    if ($opRaceNo) $opRaceNo.textContent = String(state.raceNo);
    void $opening.offsetWidth;   /* CSS 애니메이션 재시작 */
    opStopClips();
    try {
      $opVideo.pause();
      $opVideo.currentTime = 0;
      $opVideo.muted = !state.sound;
    } catch (e) {}
    var pr = null;
    try { pr = $opVideo.play(); } catch (e) { pr = null; }
    if (pr && pr.catch) pr.catch(function () {
      if (!op.active || op.stage !== 'intro') return;
      /* 자동재생 차단 → 무음 폴백 (이후 첫 터치에서 소리 켜기) */
      try { $opVideo.muted = true; var p2 = $opVideo.play(); if (p2 && p2.catch) p2.catch(function () {}); } catch (e) {}
    });
    op.introT = setTimeout(function () { if (op.active && op.stage === 'intro') showOpeningTitle(); }, OPENING_INTRO_MS);
    op.endT = setTimeout(function () { if (op.active) finishOpening(false); }, OPENING_MS);
  }
  function onOpeningVideoPlaying() {
    if (!op.active || op.stage !== 'intro' || op.videoStarted) return;
    op.videoStarted = true;
    opLog('video-playing');
    /* 영상이 실제로 재생 시작된 시점을 기준으로 타이틀·예시장 전환을 맞춘다 */
    clearTimeout(op.introT); clearTimeout(op.endT);
    op.startedAt = Date.now();
    op.introT = setTimeout(function () { if (op.active && op.stage === 'intro') showOpeningTitle(); }, OPENING_INTRO_MS - 15);
    op.endT = setTimeout(function () { if (op.active) finishOpening(false); }, OPENING_MS - 15);
  }
  function showOpeningTitle() {
    if (!op.active || op.stage !== 'intro') return;
    op.stage = 'title'; op.titleAt = Date.now();
    opLog('title');
    $opening.classList.add('is-title');
    openingFlash();
    op.titleAudioOn = opPlayClip('title', 0);
    /* 타이틀 카드는 실제로 나타난 시점부터 2.5s를 꽉 채운다 (메인 스레드가 바빠 늦게 떠도 잘리지 않게) */
    clearTimeout(op.endT);
    op.endT = setTimeout(function () { if (op.active) finishOpening(false); }, OPENING_TITLE_MS);
  }

  /* 오프닝 종료(또는 건너뛰기) → 예시장 진입 */
  function finishOpening(skipped) {
    if (!op.active) return;
    op.active = false; op.stage = 'out';
    opLog('finish:' + (skipped ? 'skip' : 'auto'));
    clearOpeningTimers();
    try { $opVideo.pause(); } catch (e) {}
    opStopClips();
    if (!skipped && state.sound) opPlayClip('sw', 0);
    if (skipped) $opening.classList.add('is-skip');
    else { $opening.classList.add('is-out'); openingFlash(); }
    enterPaddock();
    op.hideT = setTimeout(function () {
      if ($opening) { $opening.hidden = true; $opening.classList.remove('is-title', 'is-out', 'is-skip'); }
      if (op.stage === 'out') op.stage = 'idle';
    }, skipped ? 170 : 420);
  }
  function skipOpening() {
    if (state.phase !== 'opening' || !op.active) return;
    SFX.click();
    finishOpening(true);
  }
  /* 즉시 정지·정리 (닫기 · 페이지 이탈 · 백그라운드) */
  function stopOpening() {
    clearOpeningTimers();
    var wasActive = op.active || op.stage !== 'idle';
    op.active = false; op.stage = 'idle';
    try { if ($opVideo) $opVideo.pause(); } catch (e) {}
    opStopClips();
    if ($opening) { $opening.hidden = true; $opening.classList.remove('is-title', 'is-out', 'is-skip'); }
    return wasActive;
  }
  function openingPause() {
    if (!op.active) return;
    try { if ($opVideo && !$opVideo.paused) $opVideo.pause(); } catch (e) {}
    Object.keys(opClips).forEach(function (k) { var a = opClips[k]; if (a) { try { a.pause(); } catch (e) {} } });
  }
  function openingResume() {
    if (!op.active) return;
    try {
      if (op.stage === 'intro') {
        $opVideo.muted = !state.sound;
        var pr = $opVideo.play(); if (pr && pr.catch) pr.catch(function () {});
      } else if (op.stage === 'title') {
        opStopClips();
        opPlayClip('title', Math.max(0, (Date.now() - op.titleAt) / 1000));
      }
    } catch (e) {}
  }
  /* 자동재생 차단(무음 폴백) 뒤 첫 사용자 제스처 → 오프닝 소리 켜기 */
  function openingTouchSound() {
    if (!op.active || !state.sound || !$opVideo) return;
    if (op.stage === 'intro') {
      try { $opVideo.muted = false; if ($opVideo.paused) { var pr = $opVideo.play(); if (pr && pr.catch) pr.catch(function () {}); } } catch (e) {}
    } else if (op.stage === 'title' && !op.titleAudioOn) {
      op.titleAudioOn = opPlayClip('title', Math.max(0, (Date.now() - op.titleAt) / 1000));
    }
  }

  /* 오프닝 종료 → 예시장 시작 (paddock) */
  function enterPaddock() {
    if (state.phase !== 'opening') return;
    state.phase = 'paddock';
    state.paddockStart = Date.now();
    state.padPlan = buildPaddockPlan();           /* v60: 전 두수 소개 1회 + 관전 포인트 요약 1회 + '선택을 시작해 주세요!' 1회 — 끝나면 예측 선택 대기 */
    state.padSegI = -1;
    state.paddockTotal = paddockTotalSec();
    state.paddockEnds = state.paddockStart + Math.round(state.paddockTotal * 1000);
    state.paddockElapsed = 0;
    state.paddockIdx = -1;
    state.padIdx = -1;
    state.padK = 0;
    state._padWinStart = state.paddockStart;
    state._padDoneAt = 0;
    state._padWinEst = 3000;
    state._pdkIntro = {};
    state._pdkTries = {};
    state._padSaid = new Set();       /* v64: 이번 예시장에서 이미 큐에 넣은 해설 문구 키(런타임 중복 차단) */
    state._padSaidText = new Set();   /* v64: 이번 예시장에서 이미 큐에 넣은 문장 서명 */
    if (AUDIO) { try { AUDIO.paddockStart(); } catch (e) {} }
    if ($pdkUi) $pdkUi.hidden = false;
    renderHeadPhase();
    updatePhaseControls();
    renderBetTypes();
    renderHorseGrid();
    renderBetPreview();
    updatePaddockUI(0);
  }

  /* ============================================================
     경주 시뮬레이션
  ============================================================ */
  function styleShape(style, u) {
    if (style === '선행') return (1 + 0.18 * Math.pow(1 - u, 1.5) - 0.06 * u * u) * 0.994;
    if (style === '선입') return (1 + 0.10 * Math.exp(-Math.pow((u - 0.42) / 0.26, 2)) + 0.05 * u) * 0.978;
    return (1 - 0.16 * Math.pow(1 - u, 1.3) + 0.30 * Math.pow(u, 2.4)) * 1.038;
  }
  function abilityShape(e, u) {
    var st = e.horse.stats;
    var early = 1 + ((st.early - 70) / 100) * 0.20 * Math.pow(1 - u, 2);
    var kick = 1 + ((st.kick - 70) / 100) * 0.30 * Math.pow(u, 2.2);
    var stam = 1 + ((st.stamina - 70) / 100) * 0.16 * u;
    var form = 1 + ((st.form - 70) / 100) * 0.06;
    return early * kick * stam * form;
  }

  /* startRace(공개 훅) → 게이트 시나리오 시작(게이트 닫힘 → 3.0s → 나팔 → 1.0s → 탕!·출발) */
  function startRace() {
    if (state.phase === 'betting' || state.phase === 'paddock' || state.phase === 'gate') beginGateScene('hook');
  }

  /* ⚡ 테스트 출발 — 진행 중인 오프닝·예시장 음성을 정리하고 현재 경주의 v5 출발 4박자 시나리오를 즉시 시작.
     · 대회 시간 고정 대기 오버레이(#rcSchedOverlay)가 떠 있으면 테스트용으로 잠시 우회(설정값·DB 무변경, 다음 라운드 pre 창에서 일정으로 자동 복귀)
     · 출발 시나리오는 기존 정상 경로(beginGateScene)를 그대로 호출 — 타이머·동기화만 정리 */
  function testStartNow() {
    if (state.phase === 'gate' || state.phase === 'racing' || state.phase === 'replay' || state.phase === 'result') return;
    SFX.click();
    if (sched.active && sched.overlayVisible) {
      var info = schedInfo(Date.now());
      var rn = (info && info.kind !== 'ended' && info.raceNo) ? info.raceNo : 1;
      sched.testBypass = true;
      sched.testBypassRace = rn;
      schedHideOverlay();
      if (!state.raf) { state.lastFrame = performance.now(); state.raf = requestAnimationFrame(loop); }
      setupRace(rn);
    }
    if (state.phase === 'opening') {
      stopOpening();             /* 오프닝 영상·타이틀 음성·타이머 정리 */
      state.phase = 'betting';   /* beginGateScene 진입 가능 상태로 */
      state.preStart = false;
    }
    if (state.phase !== 'betting' && state.phase !== 'paddock') return;
    beginGateScene('test');      /* 게이트 닫힘 → 3.0s → 나팔 → 1.0s 정적 → 탕!·게이트 열림·주행 시작 */
    updateStartBtn();
  }

  /* 정확히 t = LAUNCH 순간에 실행 — 탕!(예약됨) + 게이트 열림 + 주행 시작(progress 0) + "경기 시작되었습니다!" */
  function launchRaceNow() {
    if (state.phase !== 'gate') return;
    var seq = state.gateSeq;
    if (seq) {
      if (seq.launched) return;
      seq.launched = true;
      seq.launchedAtMs = Date.now();
      seq.launchedAtPerf = performance.now();
      seq.launchDriftMs = seq.launchedAtMs - seq.tLaunchMs;
      seq.launchDriftPerfMs = Math.round((seq.launchedAtPerf - seq.tLaunchPerf) * 10) / 10;
      try { var lsy = (AUDIO && AUDIO.launchSync) ? AUDIO.launchSync() : null; seq.audioDriftMs = lsy ? lsy.driftMs : null; } catch (e) { seq.audioDriftMs = null; }
      seq.launchTimer = null;
    }
    stopCountdown();
    state.phase = 'racing';
    state.preStart = false;
    state.leaderS = 0;
    state.simT = 0;
    state.firstFinish = null;
    resetFinishFlashQueue();
    state.results = null;
    state.calls = {};
    state.finishOrder = [];
    /* v5 라이브 해설 디렉터 초기화 */
    initDirector();
    /* 결승 드라마 3벌 순환: (raceNo-1)%3 → chase · solo · pack */
    state.finishDrama = ['chase', 'solo', 'pack'][(state.raceNo - 1) % 3];
    state.raceLaps = RACE_LAPS;
    state.raceDur = RACE_DUR;
    state.dramaArmed = false;
    state.drama = { hero: -1, pace: -1, g0: 0 };
    renderHeadPhase();
    updatePhaseControls();
    $$('.an-item', $analysisList).forEach(function (el) { el.classList.add('locked'); });
    renderBetPreview();
    SFX.start();
    scheduleOpeningLine();   /* v56: 출발 직후 첫 구간(early) 대본 — '경기 시작되었습니다!' 뒤에 실시간 선두로 이어짐 */
    if (state.gateSeq) state.gateSeq.narrationAtMs = Date.now();

    var F = state.field;
    var meanStrength = avg(F.map(function (e) { return e.strength; }));
    var rng = mulberry32(hashStr('run|' + DATE_KEY + '|' + state.raceNo));
    F.forEach(function (e) {
      e.sim = {
        pos: 0, finished: false, finishTime: null, runout: 0,
        cond: 1 + gauss(rng) * 0.016,
        delay: Math.max(0, 0.05 + gauss(rng) * 0.09),
        theta: rng() * Math.PI * 2,
        gallop: 0,
        speedFactor: 1 + (e.strength - meanStrength) * 0.0062 + (e.no <= 3 ? 0.003 : 0)
      };
    });
    /* 결승선 슬로우 리플레이용 프레임 기록 시작 */
    state.replay = null;
    state.replayPaused = false;
    state.replayFrozen = false;
    state.freezeT = 0; state.freezeStep = 0;
    state.resultShown = false;
    state.replayFrames = [{ t: 0, d: F.map(function () { return [0, 0, 0, 0]; }) }];
    state._rpi = 0;
    updateRankChips(F.slice().sort(function (a, b) { return b.strength - a.strength; }).map(function (e) { return e.idx; }), 'predict');
    state.rankSig = '';
    updateRankChips(F.map(function (e) { return e.idx; }), 'live');
  }

  /* ============================================================
     결승 드라마 3벌 — 막판 직선(진행률 0.80~1.0) 속도 커브.
     실제 시뮬레이션(finishTime)으로 순위·정산이 정해지므로
     화면의 역전/독주/떼 골인과 공식 결과가 100% 일치한다.
  ============================================================ */
  function armFinishDrama() {
    var F = state.field, d = state.finishDrama;
    state.dramaArmed = true;
    state.drama = { hero: -1, pace: -1, g0: 0 };
    var arr = F.filter(function (e) { return e.sim && !e.sim.finished; }).sort(function (a, b) { return b.sim.pos - a.sim.pos; });
    if (!arr.length) return;
    var lead = arr[0];
    state.drama.pace = lead.idx;
    if (d === 'chase') {
      /* 추격 영웅: 직선 진입 시 2~4위 중 뒷심·폼이 좋은 말 */
      var best = null, bs = -1e9;
      arr.slice(1, 4).forEach(function (e) {
        var st = e.horse.stats;
        var sc = st.kick * 0.62 + st.form * 0.38 + (e.sim.pos - lead.sim.pos) * 420;
        if (sc > bs) { bs = sc; best = e; }
      });
      if (best) { state.drama.hero = best.idx; state.drama.g0 = Math.max(0.004, lead.sim.pos - best.sim.pos); }
    } else if (d === 'solo' && arr.length > 1) {
      state.drama.g0 = Math.max(0.002, lead.sim.pos - arr[1].sim.pos);
    }
  }

  function dramaFactors(L) {
    var F = state.field, d = state.finishDrama, dr = state.drama;
    var fac = new Array(F.length);
    for (var q = 0; q < fac.length; q++) fac[q] = 1;
    var racing = [];
    for (var i = 0; i < F.length; i++) { var sm = F[i].sim; if (sm && !sm.finished) racing.push(F[i]); }
    if (racing.length < 3) return fac;
    racing.sort(function (a, b) { return b.sim.pos - a.sim.pos; });
    var r, err;
    if (d === 'chase') {
      var pace = (dr.pace >= 0 && !F[dr.pace].sim.finished) ? F[dr.pace] : null;
      var hero = (dr.hero >= 0 && !F[dr.hero].sim.finished) ? F[dr.hero] : null;
      /* 저장된 추격 구도(pace·hero)가 선두권을 벗어났으면 현재 1·2위로 듀얼을 재장전 — 1·2·3착 접전 유지 */
      if (!pace || !hero || pace === hero || (racing[0].idx !== pace.idx && racing[0].idx !== hero.idx)) {
        pace = racing[0]; hero = racing[1];
        dr.pace = pace.idx; dr.hero = hero.idx;
        dr.g0 = Math.max(0.002, pace.sim.pos - hero.sim.pos);
      }
      if (!pace || !hero || pace === hero) return fac;
      if (!pace.sim.finished) fac[pace.idx] = 0.915;
      /* 간격 목표: 0.80에서 추격 시작 → 0.925에서 나란히 → 0.992에서 앞서 역전 */
      var desired = dr.g0 * (1 - smoothstep(0.80, 0.925, L)) - 0.0026 * smoothstep(0.935, 0.992, L);
      err = (pace.sim.pos - hero.sim.pos) - desired;
      fac[hero.idx] = 0.915 + clamp(err * 110, -0.45, 0.65);
      /* 3위 이하도 결승선에서 1·2위 뒤 목덜미 간격으로 따라붙어 1·2·3착이 한 화면에 함께 들어온다 */
      var duelLead = Math.max(pace.sim.pos, hero.sim.pos);
      var othersC = [];
      for (r = 0; r < racing.length; r++) { var ecl = racing[r]; if (ecl.idx !== pace.idx && ecl.idx !== hero.idx) othersC.push(ecl); }
      othersC.sort(function (a, b) { return b.sim.pos - a.sim.pos; });
      for (r = 0; r < othersC.length; r++) {
        var gTc = 0.0028 + 0.0016 * r;
        var gToDuel = duelLead - othersC[r].sim.pos;
        fac[othersC[r].idx] = 1 + clamp((gToDuel - gTc) * 70, -0.18, 0.42);
      }
    } else if (d === 'solo') {
      var lead = F[dr.pace];
      if (!lead || lead.sim.finished) return fac;
      /* 1착 말이 앞서 나가되, 2·3착이 목덜미 접전 간격으로 따라붙는 구성 (1·2·3착이 함께 결승선 통과) */
      var othersS = [];
      for (r = 0; r < racing.length; r++) if (racing[r].idx !== lead.idx) othersS.push(racing[r]);
      othersS.sort(function (a, b) { return b.sim.pos - a.sim.pos; });
      if (!othersS.length) return fac;
      var target = dr.g0 + (0.0018 - dr.g0) * smoothstep(0.80, 0.94, L);
      err = (lead.sim.pos - othersS[0].sim.pos) - target;
      fac[lead.idx] = 1 - clamp(err * 90, -0.26, 0.22);
      for (r = 0; r < othersS.length; r++) {
        var gTs = target + r * 0.0016;
        var errS = (lead.sim.pos - othersS[r].sim.pos) - gTs;
        fac[othersS[r].idx] = 1 + clamp(errS * 90, -0.40, 0.45);
      }
    } else {
      /* 떼 골인: 2~5위를 좁은 간격으로 묶고 2·3위가 뒤섞이다 정리 */
      var gaps = [0.0014, 0.0028, 0.0042, 0.0060];
      var oscOn = smoothstep(0.82, 0.88, L) * (1 - smoothstep(0.935, 0.985, L));
      var osc = Math.sin(state.simT * 2.7) * 0.0011 * oscOn;
      fac[racing[0].idx] = 1 - 0.045;
      for (r = 1; r < Math.min(5, racing.length); r++) {
        var dg = gaps[r - 1];
        if (r === 1) dg = Math.max(0.0004, dg + osc);
        else if (r === 2) dg = Math.max(0.0010, dg - osc * 0.85);
        err = (L - racing[r].sim.pos) - dg;
        fac[racing[r].idx] = 1 + clamp(err * 58, -0.10, 0.45);
      }
    }
    return fac;
  }

  /* ============================================================
     v5 라이브 해설 디렉터 — 발화 시작 시점의 실제 순위를 그대로 호명
     v62 경기 중(racing) 해설은 마명 클립을 부르지 않는다 — 마번(n/xn) + 해설 멘트만 이어 붙여 이음새가 매끄럽게
     v63 경기 중 선두 콜·결승선 통과 콜에서 기수명(jNN)도 뺀다 — 마번만 호명 (기수명은 예시장 단독 소개에서만)
       · 예시장(paddock) 말 소개·관전 포인트의 마명·기수명 호명은 그대로 유지
     · 모든 큐는 builder 함수로 넘겨져 '실제 발화가 시작되는 순간(startSeq)'에
       현재 화면과 같은 raceOrder()·히스토리 스냅샷을 다시 읽어 번호를 고른다
     · 큐 깊이 1(최신 1개) + replace — 진행률이 다음 구간으로 넘어가면 낡은 대기 멘트 폐기
     · 추월/역전은 매 프레임 감지해 interrupt 로 즉시 발화 + 같은 말 3초 쿨다운
     · 막바지(0.79~)는 긴박 번호 클립(x*) + 빠른 playbackRate(1.24~1.34) + 좁은 간격(0.028~0.03)
  ============================================================ */
  var RACE_CALL_CUES = [
    { p: 0.14, key: 'lead1', kind: 'leader', rate: 1.08 },
    { p: 0.25, key: 'climb1', kind: 'climber', stage: 'mid', rate: 1.16 },
    { p: 0.36, key: 'lead2', kind: 'leader', rate: 1.17, jockey: false },
    { p: 0.46, key: 'climb2', kind: 'climber', stage: 'corner', rate: 1.21 },
    { p: 0.56, key: 'lead3', kind: 'leader', rate: 1.22, jockey: false },
    { p: 0.66, key: 'climb3', kind: 'climber', stage: 'stretch', rate: 1.26 },
    { p: 0.745, key: 'lead4', kind: 'leaderShort', rate: 1.26 },
    { p: 0.795, key: 'last', kind: 'last', stage: 'finish', rate: 1.32 },
    { p: 0.822, key: 'hot_close', kind: 'hot3', rate: 1.28 },
    { p: 0.850, key: 'hot_roll', kind: 'hotRoll', rate: 1.32 },
    { p: 0.878, key: 'hot_name', kind: 'hotName', rate: 1.32 },
    { p: 0.905, key: 'hot_roll2', kind: 'hotRoll', rate: 1.34 },
    { p: 0.932, key: 'hot_go', kind: 'hotGo', rate: 1.34 },
    { p: 0.960, key: 'hot_final', kind: 'hotFinal', rate: 1.36 }
  ];
  function orderKeyOf(e) {
    return e.sim.finished ? 2 + (1 / (e.sim.finishTime + 0.001)) : e.sim.pos;
  }
  function raceOrder() {
    return state.field.slice().sort(function (a, b) { return orderKeyOf(b) - orderKeyOf(a); });
  }
  function initDirector() {
    state.racHist = [];
    state.cmtLog = [];
    state.cmtSeq = 0;
    state.stageSpoke = {};   /* v56: 이번 경주 구간 대본(early·mid·corner·stretch·finish) 발화 여부 */
    state.ev = {
      prevLeaderIdx: -1, pendingLeaderIdx: -1, pendingLeaderCount: 0,
      lastEventAt: 0, lastLeadEventAt: 0, lastOvertakeAt: 0, eventCount: 0, noCooldownUntil: {}
    };
  }
  function histSnap(msAgo, nowH) {
    var h = state.racHist || [];
    if (!h.length) return null;
    var target = nowH - msAgo;
    for (var i = h.length - 1; i >= 0; i--) if (h[i].t <= target) return h[i];
    return h[0];
  }
  /* 현재 실제 순위·추격자·추월 후보를 한 번에 계산 (호출 시점 기준) */
  function liveRaceInfo(useCooldown) {
    var F = state.field, n = F.length;
    var ord = raceOrder();
    var nowH = performance.now();
    var posNow = new Array(n), rankNow = new Array(n);
    for (var i = 0; i < n; i++) posNow[i] = (F[i].sim && F[i].sim.pos != null) ? F[i].sim.pos : 0;
    for (var k = 0; k < ord.length; k++) rankNow[ord[k].idx] = k + 1;
    var s8 = histSnap(800, nowH), s16 = histSnap(1600, nowH);
    var info = {
      t: nowH, ord: ord, leader: ord[0], second: ord[1] || null, top5: ord.slice(0, 5),
      rankNow: rankNow, posNow: posNow, prevLeader: (s8 && F[s8.order[0]]) || ord[0],
      s8: s8, s16: s16, climber: null
    };
    if (s16 && ord[0]) {
      var leadIdx0 = ord[0].idx, leadThen = s16.order[0];
      var cool = (useCooldown && state.ev) ? state.ev.noCooldownUntil : null;
      var best = null, bestScore = -1e9;
      for (var j = 0; j < n; j++) {
        var e = F[j];
        if (!e.sim || e.idx === leadIdx0) continue;
        var ri = s16.order.indexOf(e.idx);
        if (ri < 0) continue;
        var rThen = ri + 1;
        var dRank = rThen - rankNow[e.idx];
        var gapNow = posNow[leadIdx0] - posNow[e.idx];
        var gapThen = s16.pos[leadThen] - s16.pos[e.idx];
        var gapGain = gapThen - gapNow;
        if (dRank >= 1 || gapGain > 0.0008) {
          var sc = dRank * 1000 + (rankNow[e.idx] <= 5 ? 600 : 0) + (rankNow[e.idx] <= 3 ? 300 : 0) + gapGain * 100 + (n - rankNow[e.idx]) * 0.5;
          if (sc > bestScore) { bestScore = sc; best = { idx: e.idx, no: e.no, name: e.horse.name, deltaRank: dRank, gapGain: gapGain, rankNow: rankNow[e.idx], rankThen: rThen }; }
        }
      }
      /* 쿨다운(같은 말 2.6초) — 쿨다운 중인 말은 제외하고 다음 후보를 고른다 */
      if (best && cool && cool[best.no] && nowH < cool[best.no]) {
        best = null; bestScore = -1e9;
        for (var j2 = 0; j2 < n; j2++) {
          var e2 = F[j2];
          if (!e2.sim || e2.idx === leadIdx0) continue;
          if (cool[e2.no] && nowH < cool[e2.no]) continue;
          var ri2 = s16.order.indexOf(e2.idx);
          if (ri2 < 0) continue;
          var rThen2 = ri2 + 1;
          var dRank2 = rThen2 - rankNow[e2.idx];
          var gapNow2 = posNow[leadIdx0] - posNow[e2.idx];
          var gapThen2 = s16.pos[leadThen] - s16.pos[e2.idx];
          var gapGain2 = gapThen2 - gapNow2;
          if (dRank2 >= 1 || gapGain2 > 0.0008) {
            var sc2 = dRank2 * 1000 + (rankNow[e2.idx] <= 5 ? 600 : 0) + (rankNow[e2.idx] <= 3 ? 300 : 0) + gapGain2 * 100 + (n - rankNow[e2.idx]) * 0.5;
            if (sc2 > bestScore) { bestScore = sc2; best = { idx: e2.idx, no: e2.no, name: e2.horse.name, deltaRank: dRank2, gapGain: gapGain2, rankNow: rankNow[e2.idx], rankThen: rThen2 }; }
          }
        }
      }
      info.climber = best;
    }
    return info;
  }
  /* 토큰 → 클립 키(로그·자막 대조용, audio.js tokKey 와 동일 규칙) */
  var H_NAME_IDX = {}, J_NAME_IDX = {};
  (DATA.horses || []).forEach(function (h, i) { H_NAME_IDX[h.name] = i + 1; });
  (DATA.jockeys || []).forEach(function (j, i) { J_NAME_IDX[j.name] = i + 1; });
  /* ===== v56 정확도 가드 — 한 entry 객체에서 마번(n)과 마명(h)을 원자적으로 조립 ===== */
  function hTok(e) {
    if (!e) return null;
    var nm = e.name || (e.horse && e.horse.name) || '';
    var hi = H_NAME_IDX[nm] || 0;
    return hi ? ('h' + pad2(hi)) : null;
  }
  function jockeyTok(e) {
    var nm = (e && e.jockey && e.jockey.name) || '';
    var ji = J_NAME_IDX[nm] || 0;
    return ji ? ('j' + pad2(ji)) : null;
  }
  /* entry 하나에서 n{entry.no} + h{HORSE_IDX[entry.name]} 를 동시에 — 번호↔이름 불일치 0 · 없는 번호(no>fieldSize) 0 */
  function numNameTokens(e) {
    if (!e) return null;
    var h = hTok(e), no = Number(e.no);
    if (!h || !(no >= 1 && no <= (state.field ? state.field.length : 0))) return null;
    return ['n:' + no, h];
  }
  function toks(arr) { var o = []; for (var i = 0; i < arr.length; i++) if (arr[i]) o.push(arr[i]); return o; }
  /* 구간 대본 한 클립(이번 경주 미사용·최근 2경주 회피) — audio.js pickLine */
  function stageLineTok(stage, prefKey) {
    if (!AUDIO || !AUDIO.pickLine) return null;
    var k = AUDIO.pickLine(stage, prefKey || null);
    return k || null;
  }
  function tokKeyOf(tok) {
    if (tok.indexOf('xn:') === 0) return 'x' + pad2(Number(tok.slice(3)));
    if (tok.indexOf('xh:') === 0) return 'x_' + tok.slice(3);
    if (tok.indexOf('dh:') === 0) return 'd_' + tok.slice(3);
    if (tok.indexOf('sh:') === 0) return 's_' + tok.slice(3);
    if (tok.indexOf('n:') === 0) return 'n' + pad2(Number(tok.slice(2)));
    if (tok.indexOf('hn:') === 0) { var hi0 = H_NAME_IDX[tok.slice(3)]; return hi0 ? ('h' + pad2(hi0)) : ''; }
    if (tok.indexOf('jy:') === 0) { var ji0 = J_NAME_IDX[tok.slice(3)]; return ji0 ? ('j' + pad2(ji0)) : ''; }
    if (tok.indexOf('ph:') === 0) return 'p_' + tok.slice(3);
    return tok;
  }
  function nowPerf() { return performance.now(); }
  function logCmt(kind, tokens, info, rate, gap, cueKey, extra) {
    var keys = [], i;
    for (i = 0; i < tokens.length; i++) keys.push(tokKeyOf(String(tokens[i])));
    var nums = [], names = [];
    for (i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (k.charAt(0) === 'n' || (k.charAt(0) === 'x' && k.charAt(1) !== '_')) nums.push(Number(k.slice(1)));
      if (k.charAt(0) === 'h') names.push(((DATA.horses || [])[Number(k.slice(1)) - 1] || {}).name || '');
    }
    var top = [];
    for (i = 0; i < info.top5.length; i++) top.push(info.top5[i].no);
    var entry = {
      i: ++state.cmtSeq, kind: kind, atMs: Date.now(), perf: Math.round(info.t * 10) / 10,
      phase: state.phase, progress: Math.round((state.leaderS || 0) * 1000) / 1000,
      speaker: (state.raceNo % 2 === 1) ? '남' : '여', pack: (state.raceNo % 2 === 1) ? 'm' : 'f',
      cueKey: cueKey || null, tokens: tokens.slice(), keys: keys,
      cueText: (AUDIO && AUDIO.textOfKeys) ? AUDIO.textOfKeys(keys) : '',
      spokenNumbers: nums, spokenNames: names,
      targetNo: extra && extra.targetNo != null ? extra.targetNo : (nums.length ? nums[0] : null),
      liveTop5: top, liveLeader: info.leader ? info.leader.no : null,
      liveBestClimber: info.climber ? { no: info.climber.no, name: info.climber.name, deltaRank: info.climber.deltaRank, gapGain: Math.round(info.climber.gapGain * 10000) / 10000 } : null,
      rate: Math.round(rate * 100) / 100, gap: gap
    };
    if (entry.targetNo != null) {
      var F0 = state.field || [], tIdx = -1;
      for (i = 0; i < F0.length; i++) if (F0[i].no === entry.targetNo) { tIdx = i; break; }
      if (tIdx >= 0) {
        entry.targetRankNow = info.rankNow[tIdx];
        if (info.s8) entry.targetRank900 = info.s8.order.indexOf(tIdx) + 1;
        if (info.s16) entry.targetRank1600 = info.s16.order.indexOf(tIdx) + 1;
      }
    }
    if (extra) for (var ek in extra) if (ek !== 'targetNo') entry[ek] = extra[ek];
    if (!state.cmtLog) state.cmtLog = [];
    state.cmtLog.push(entry);
    if (cueKey) { if (!state.calls) state.calls = {}; state.calls['spoke_' + cueKey] = true; }
    state.lastCueStartAt = nowPerf();   /* 방금 발화가 시작된 시각(너무 짧게 끊기지 않게 이벤트 interrupt 판단에 사용) */
    return entry;
  }
  function top3Nos(info) {
    var a = info.top5, out = [];
    for (var i = 0; i < 3 && i < a.length; i++) out.push(a[i].no);
    while (out.length < 3 && out.length && out.length < a.length) out.push(out[out.length - 1]);
    return out;
  }
  function climberPhrase(tgtNo, info, variant, allowAttack) {
    var L = info.leader;
    var inside = tgtNo < L.no;
    var p = variant % 4;
    if (allowAttack && !inside && p === 0) return 'attack';   /* 외곽 강습입니다! */
    if (inside) return p === 1 ? 'break' : 'inside';
    return p === 0 ? 'chase' : (p === 2 ? 'pass' : 'chase');
  }
  /* 예약 큐가 실제 발화 시작될 때 호출되는 builder — 이 순간의 실시간 순위로 토큰 결정
     v56 정확도: 마번·마명은 언제나 한 entry 객체에서 원자적으로 조립(n{no} + h{HORSE_IDX[name]})
       · 없는 번호(no>fieldSize)·미등록 이름은 아예 토큰을 만들지 않는다
       · 접전(1·2위 간격 0.010 미만)은 화면 순서 그대로 1위·2위 번호를 둘 다 호명
     v56 대본: cue.stage(early·mid·corner·stretch·finish)는 audio.js pickLine 으로
       이번 경주 미사용 + 최근 2경주 회피 클립을 골라 붙인다 */
  function buildCue(cue) {
    var info = liveRaceInfo(true);
    if (!info.leader) return null;
    var kind = cue.kind, rate = cue.rate || 1.1, gap = 0.05, tokens = null, tag = cue.key, targetNo = null;
    var stg = cue.stage || null;
    if (kind === 'leader') {
      var L = info.leader, S = info.second;
      var gapNow = S ? (info.posNow[L.idx] - info.posNow[S.idx]) : 1;
      var wasLeader = info.s8 ? (info.s8.order[0] === L.idx) : false;
      var duel = !!(S && gapNow < 0.010);
      var ph = duel ? 'duel' : (wasLeader ? 'hold' : 'lead');
      var nnL = numNameTokens(L);
      if (!nnL) return null;
      if (duel) {
        var nnS = numNameTokens(S);
        tokens = nnS ? ['ph:duel', nnL[0], nnS[0]] : ['ph:' + ph, nnL[0]];   /* v62: 경기 중 해설은 마명 클립 제외 — 마번만 */
      } else {
        tokens = ['ph:' + ph, nnL[0]];   /* v63: 선두 콜 기수명 제외 — 마번만 ("선두는 3번") */
      }
      if (stg) { var s1 = stageLineTok(stg); if (s1) { tokens.push(s1); markStage(stg); } }
      tag = cue.key + ':' + L.no; targetNo = L.no;
      if (state.ev) state.ev.noCooldownUntil[L.no] = performance.now() + 2600;
      logCmt('leader', tokens, info, rate, gap, cue.key, { targetNo: targetNo, tag: tag, phrase: ph, gapToSecond: Math.round(gapNow * 10000) / 10000, wasLeader: wasLeader, duel: duel });
    } else if (kind === 'leaderShort') {
      var Ls = info.leader, Ss = info.second;
      var gs = Ss ? (info.posNow[Ls.idx] - info.posNow[Ss.idx]) : 1;
      var wasLs = info.s8 ? (info.s8.order[0] === Ls.idx) : false;
      var duelS = !!(Ss && gs < 0.010);
      var phs = duelS ? 'duel' : (wasLs ? 'hold' : 'lead');
      var nnLs = numNameTokens(Ls);
      if (!nnLs) return null;
      if (duelS) {
        var nnSs = numNameTokens(Ss);
        tokens = nnSs ? ['ph:duel', nnLs[0], nnSs[0]] : ['ph:' + phs, nnLs[0]];
      } else tokens = ['ph:' + phs, nnLs[0]];
      gap = 0.045;
      tag = cue.key + ':' + Ls.no; targetNo = Ls.no;
      if (state.ev) state.ev.noCooldownUntil[Ls.no] = performance.now() + 2600;
      logCmt('leader-short', tokens, info, rate, gap, cue.key, { targetNo: targetNo, tag: tag, phrase: phs, wasLeader: wasLs, duel: duelS });
    } else if (kind === 'climber') {
      var cl = info.climber;   /* liveRaceInfo(true) 가 쿨다운 중인 말을 제외하고 고른 추격자 */
      var nnC = cl ? numNameTokens(cl) : null;
      if (nnC) {
        var cs = stg ? stageLineTok(stg) : null;
        if (cs) markStage(stg);
        var cph = cs || ('xh:' + climberPhrase(cl.no, info, Math.max(1, cl.deltaRank || 1), false));
        if (!cs && cl.deltaRank < 1) cph = (cph === 'xh:inside' || cph === 'xh:break') ? 'xh:pass' : cph;
        tokens = [nnC[0], cph];   /* v62: 마번 + 해설 멘트만 (마명 클립 제거) */
        gap = 0.045; rate = Math.max(rate, 1.18);
        tag = cue.key + ':' + cl.no; targetNo = cl.no;
        if (state.ev) state.ev.noCooldownUntil[cl.no] = performance.now() + 2600;
        logCmt('climber', tokens, info, rate, gap, cue.key, { targetNo: targetNo, tag: tag, phrase: cph, stage: cs ? stg : null, deltaRank: cl.deltaRank, gapGain: Math.round(cl.gapGain * 10000) / 10000, climberRank: cl.rankNow });
      } else {
        var L2 = info.leader, S2 = info.second;
        var nn2 = numNameTokens(L2);
        if (!nn2) return null;
        var s3 = stg ? stageLineTok(stg) : null;
        if (s3) {
          /* 추격마를 못 찾은 순간 — 선두에 붙여 엉뚱한 주어로 말하지 않고 구간 대본만 단독 호명 */
          markStage(stg);
          tokens = [s3];
          tag = cue.key + ':stage'; targetNo = null;
          logCmt('stage-climber', tokens, info, rate, gap, cue.key, { targetNo: null, tag: tag, stage: stg, line: s3, cooldownSkip: !!info.climber });
        } else {
          var g2 = S2 ? (info.posNow[L2.idx] - info.posNow[S2.idx]) : 1;
          var wasL2 = info.s8 ? (info.s8.order[0] === L2.idx) : false;
          var ph2 = (S2 && g2 < 0.010) ? 'duel' : (wasL2 ? 'hold' : 'lead');
          tokens = ['ph:' + ph2, nn2[0]];   /* v62: 마명 클립 제거 — 마번만 */
          if (ph2 === 'duel') { var nnS2 = numNameTokens(S2); if (nnS2) tokens = ['ph:duel', nn2[0], nnS2[0]]; }
          tag = cue.key + ':' + L2.no; targetNo = L2.no;
          if (state.ev) state.ev.noCooldownUntil[L2.no] = performance.now() + 2600;
          logCmt('leader-fallback', tokens, info, rate, gap, cue.key, { targetNo: targetNo, tag: tag, phrase: ph2, cooldownSkip: !!info.climber });
        }
      }
    } else if (kind === 'last') {
      tokens = ['ph:last'];
      if (stg) { var s2 = stageLineTok(stg); if (s2) { tokens.push(s2); markStage(stg); } }
      logCmt('last', tokens, info, rate, gap, cue.key, { targetNo: null, tag: tag, stage: stg || null });
    } else if (kind === 'hot3') {
      var t3 = top3Nos(info);
      var hcl = stageLineTok('finish', 'x_close'); if (hcl) markStage('finish');
      tokens = [hcl || 'xh:close', 'xn:' + t3[0], 'xn:' + t3[1]]; gap = 0.03;
      tag = cue.key + ':' + t3[0] + '-' + t3[1];
      logCmt('hotTop2', tokens, info, rate, gap, cue.key, { targetNo: t3[0], tag: tag, hotTop3: t3 });
    } else if (kind === 'hotName') {
      var h1 = info.leader;
      var nn1 = numNameTokens(h1);
      if (!nn1) return null;
      var hnL = stageLineTok('finish', 'x_go'); if (hnL) markStage('finish');
      tokens = ['xn:' + Number(h1.no), hnL || 'xh:go']; gap = 0.035;   /* v62: 마명 클립 제거 — 긴박 마번 + 멘트만 */
      tag = cue.key + ':' + h1.no;
      logCmt('hotName', tokens, info, rate, gap, cue.key, { targetNo: h1.no, tag: tag, hotTop3: top3Nos(info) });
    } else if (kind === 'hotRoll') {
      var r3 = top3Nos(info);
      tokens = ['xn:' + r3[0], 'xn:' + r3[1], 'xn:' + r3[2]]; gap = 0.028;
      tag = cue.key + ':' + r3.join('-');
      logCmt('hotRoll', tokens, info, rate, gap, cue.key, { targetNo: r3[0], tag: tag, hotTop3: r3 });
    } else if (kind === 'hotGo') {
      var g3 = top3Nos(info);
      var hgL = stageLineTok('finish', 'x_go'); if (hgL) markStage('finish');
      tokens = ['xn:' + g3[0], 'xn:' + g3[1], hgL || 'xh:go']; gap = 0.03;
      tag = cue.key + ':' + g3.join('-');
      logCmt('hotGo', tokens, info, rate, gap, cue.key, { targetNo: g3[0], tag: tag, hotTop3: g3 });
    } else if (kind === 'hotFinal') {
      var f1 = info.leader;
      var nnF = numNameTokens(f1);
      if (!nnF) return null;
      var hfL = stageLineTok('finish', 'x_last'); if (hfL) markStage('finish');
      tokens = [hfL || 'xh:last', 'xn:' + Number(f1.no)]; gap = 0.03;   /* v62: 마명 클립 제거 — 마번만 */
      tag = cue.key + ':' + f1.no;
      logCmt('hotFinal', tokens, info, rate, gap, cue.key, { targetNo: f1.no, tag: tag, hotTop3: top3Nos(info) });
    }
    if (!tokens) return null;
    return { tokens: tokens, rate: rate, gap: gap, tag: tag };
  }
  /* v56: 출발 직후 첫 구간(early) 대본 — '경기 시작되었습니다!' 가 끝나는 순간의 실시간 선두 entry 로 조립 */
  function scheduleOpeningLine() {
    if (!AUDIO || !AUDIO.narrSay || !state.commentary) return;
    var rate = 1.14;
    AUDIO.narrSay(function () {
      if (state.phase !== 'racing' || state.firstFinish !== null) return null;
      var ord = raceOrder();
      var L = ord[0]; if (!L) return null;
      var nn = numNameTokens(L); if (!nn) return null;
      var lineK = stageLineTok('early'); if (!lineK) return null;
      markStage('early');
      var tokens = [nn[0], lineK];   /* v62: 마명 클립 제거 — 마번 + 구간 대본 */
      var info = liveRaceInfo(false);
      logCmt('openline', tokens, info, rate, 0.05, 'openline', { targetNo: L.no, tag: 'openline', stage: 'early', line: lineK });
      return { tokens: tokens, rate: rate, gap: 0.05, tag: 'openline' };
    }, {
      rate: rate, gap: 0.05, tag: 'openline', queueMax: 1, expireAt: Date.now() + 5000,
      valid: function () { return state.phase === 'racing' && state.firstFinish === null; }
    });
  }
  /* v56: 구간 대본 발화 표시 + 진행률별 구간 + 미발화 구간 커버리지 */
  function markStage(stage) { if (!stage) return; if (!state.stageSpoke) state.stageSpoke = {}; state.stageSpoke[stage] = true; }
  function stageSpoke(stage) { return !!(state.stageSpoke && state.stageSpoke[stage]); }
  function stageAtProgress(ls) {
    if (ls < 0.13) return 'early';
    if (ls < 0.42) return 'mid';
    if (ls < 0.60) return 'corner';
    if (ls < 0.86) return 'stretch';
    return 'finish';
  }
  var STAGE_WINDOWS = [
    { stage: 'early', start: 0.02, end: 0.28 },
    { stage: 'mid', start: 0.20, end: 0.46 },
    { stage: 'corner', start: 0.40, end: 0.64 },
    { stage: 'stretch', start: 0.58, end: 0.84 },
    { stage: 'finish', start: 0.76, end: 0.965 }
  ];
  function fireStageOnly(stage, urgent) {
    if (!AUDIO || !AUDIO.narrSay) return false;
    var rate = 1.2, tag = 'stage:' + stage;
    AUDIO.narrSay(function () {
      if (state.phase !== 'racing' || state.firstFinish !== null) return null;
      if (stageSpoke(stage)) return null;
      var lineK = stageLineTok(stage); if (!lineK) return null;
      markStage(stage);
      var info = liveRaceInfo(false);
      var tokens = [lineK];
      logCmt('stage', tokens, info, rate, 0.05, tag, { targetNo: null, tag: tag, stage: stage, line: lineK });
      return { tokens: tokens, rate: rate, gap: 0.05, tag: tag };
    }, {
      rate: rate, gap: 0.05, tag: tag, interrupt: !!urgent, replace: 'stale', queueMax: 1,
      expireAt: Date.now() + 2600,
      valid: function () { return state.phase === 'racing' && state.firstFinish === null; }
    });
    return true;
  }
  /* 예약 큐가 이벤트에 밀려 못 나온 구간 대본을 — 한가할 때(또는 창이 닫히기 직전 선점) 한 번씩 채운다 */
  function driveStageCoverage(ls) {
    if (!AUDIO || !AUDIO.narrSay || !state.commentary) return;
    for (var i = 0; i < STAGE_WINDOWS.length; i++) {
      var w = STAGE_WINDOWS[i];
      if (ls < w.start) return;
      if (stageSpoke(w.stage)) continue;
      if (ls > w.end) { if (!state.stageSpoke) state.stageSpoke = {}; state.stageSpoke[w.stage] = 'skip'; continue; }
      var urgent = ls >= w.end - 0.03;
      if (!urgent && AUDIO.isBusy && AUDIO.isBusy()) return;
      fireStageOnly(w.stage, urgent);
      return;
    }
  }
  function driveRaceCalls(nowH) {
    if (!AUDIO || !AUDIO.narrSay) return;
    if (state.firstFinish !== null) return;   /* 결승선 통과 이후에는 주행 큐를 발사하지 않는다 */
    if (!state.calls) state.calls = {};
    var ls = state.leaderS || 0;
    for (var i = 0; i < RACE_CALL_CUES.length; i++) {
      var cue = RACE_CALL_CUES[i];
      if (ls < cue.p || state.calls[cue.key]) continue;
      state.calls[cue.key] = true;
      scheduleLiveCue(cue);
    }
    /* 막바지 긴박 리듬 — 추월/역전 이벤트에 밀려 아직 못 나온 핫 콜이 있으면 해설자가 빈 순간 바로 이어서 발사 */
    if (ls >= 0.80 && AUDIO.isBusy && !AUDIO.isBusy()) {
      var pick = null;
      for (var j = 0; j < RACE_CALL_CUES.length; j++) {
        var hc = RACE_CALL_CUES[j];
        if (hc.kind.indexOf('hot') !== 0) continue;
        if (ls < hc.p) continue;
        if (state.calls['spoke_' + hc.key]) continue;
        if (!pick || hc.p > pick.p) pick = hc;
      }
      if (pick) { state.calls[pick.key] = true; scheduleLiveCue(pick); }
    }
    /* v56: 이벤트에 밀려 못 나온 구간 대본(early·mid·corner·stretch·finish) 커버리지 */
    driveStageCoverage(ls);
  }
  function scheduleLiveCue(cue) {
    var hot = cue.kind.indexOf('hot') === 0;
    /* 이미 대기 중인 큐가 있으면 새 핫 콜은 건너뛴다 — 대기 큐도 발화 시작 시점에 실시간 번호로 말하므로 최신 1개만 유지 */
    if (hot && AUDIO.pendingTag && AUDIO.pendingTag()) return;
    AUDIO.narrSay(function () { return buildCue(cue); }, {
      rate: cue.rate, tag: cue.key, replace: 'stale', queueMax: 1,
      valid: function () {
        if (state.phase !== 'racing') return false;
        if (hot) return true;
        return (state.leaderS || 0) < cue.p + (cue.stage ? 0.105 : 0.075);   /* 다음 구간으로 넘어간 낡은 대기 멘트 폐기(구간 대본 큐는 여유 0.03) */
      },
      expireAt: Date.now() + (hot ? 4000 : 3200)
    });
  }
  /* 역전·추월 이벤트는 interrupt 로 즉시 발화 — 말번호 + 말이름 + 긴박 멘트
     · 방금 다른 멘트가 시작된 지 420ms 미만이면 그 멘트를 너무 짧게 끊지 않도록 430ms 뒤 재판정
     · 쿨다운: 같은 말 3.2초 · 추월 이벤트 전역 간격 2.0초 · 선두 교체 1.2초 */
  function eventDelayRetry(fn) {
    var since = performance.now() - (state.lastCueStartAt || -99999);
    if (since < 0 || since >= 420) return false;
    setTimeout(function () {
      if (state.phase === 'racing' && state.firstFinish === null) fn();
    }, Math.round(430 - since));
    return true;
  }
  function fireLeadChangeEvent(nowH, ls, oldE) {
    var ev = state.ev; if (!ev) return;
    var leader = raceOrder()[0]; if (!leader) return;
    var ci = (nowH - ev.lastEventAt > 700);
    if (ci && eventDelayRetry(function () { if (state.phase === 'racing' && state.firstFinish === null) fireLeadChangeEvent(performance.now(), state.leaderS || 0, oldE); })) return;
    ev.lastLeadEventAt = nowH; ev.lastEventAt = nowH; ev.lastOvertakeAt = nowH;
    speakLeadChange(leader, oldE, ls, ci);
  }
  function speakLeadChange(newLeaderE, oldLeaderE, ls, canInterrupt) {
    var late = ls >= 0.88;
    var ex = { targetNo: newLeaderE.no, oldLeader: oldLeaderE ? oldLeaderE.no : null, event: 'leadchange', late: late, tag: 'leadchange:' + newLeaderE.no };
    var rate = late ? 1.36 : (ls >= 0.78 ? 1.32 : 1.26);
    var ev = state.ev;
    AUDIO.narrSay(function () {
      var info = liveRaceInfo(true);
      var e2 = state.field[newLeaderE.idx] || newLeaderE;
      var nn = numNameTokens(e2);
      if (!nn) return null;
      /* v56: 선두 교체 멘트도 finish 풀에서 이번 경주 미사용 클립만 — x_overtake/x_leadchg → 없으면 다음 신선한 대본 */
      var pre = stageLineTok('finish', late ? 'x_overtake' : 'x_leadchg') || (late ? 'x_overtake' : 'x_leadchg');
      markStage('finish');
      var goT = stageLineTok('finish', 'x_go');
      var tokens = [pre, nn[0]];   /* v62: 마명 클립 제거 — 멘트 + 마번 */
      if (goT) tokens.push(goT);
      logCmt(late ? 'leadchange-late' : 'leadchange', tokens, info, rate, 0.045, 'event:leadchange', ex);
      return { tokens: tokens, rate: rate, gap: 0.045, tag: 'leadchange:' + e2.no };
    }, { rate: rate, gap: 0.045, tag: 'leadchange:' + newLeaderE.no, interrupt: canInterrupt !== false,
         replace: 'stale', queueMax: 1, expireAt: Date.now() + 1500,
         valid: function () { return state.phase === 'racing' && state.firstFinish === null; } });
    if (ev) { ev.eventCount++; ev.noCooldownUntil[newLeaderE.no] = performance.now() + 3200; if (oldLeaderE) ev.noCooldownUntil[oldLeaderE.no] = performance.now() + 3200; }
  }
  function fireOvertakeEvent(nowH, ls) {
    var ev = state.ev; if (!ev) return;
    /* v56: 막바지(0.78~)에는 긴박 번호 콜·구간 대본이 우선 — 추월 이벤트는 해설이 한가할 때만 */
    if (ls >= 0.78 && AUDIO && AUDIO.isBusy && AUDIO.isBusy()) return;
    var info = liveRaceInfo(true);
    var cl = info.climber;
    if (!cl || cl.deltaRank < 1) return;
    var e = state.field[cl.idx]; if (!e) return;
    var ci = (nowH - ev.lastEventAt > 700);
    if (ci && eventDelayRetry(function () { if (state.phase === 'racing' && state.firstFinish === null) fireOvertakeEvent(performance.now(), state.leaderS || 0); })) return;
    ev.lastOvertakeAt = nowH; ev.lastEventAt = nowH;
    speakOvertake(e, cl.deltaRank, ls, ci);
  }
  function speakOvertake(e, deltaRank, ls, canInterrupt) {
    var ev = state.ev;
    var variant = ev ? ev.eventCount : 0;
    var rate = (ls >= 0.78) ? 1.34 : 1.24;
    var ex = { targetNo: e.no, event: 'overtake', deltaRank: deltaRank, tag: 'overtake:' + e.no };
    AUDIO.narrSay(function () {
      var info = liveRaceInfo(true);
      var e2 = state.field[e.idx] || e;
      var nn = numNameTokens(e2);
      if (!nn) return null;
      /* v56: 추격·추월 멘트는 진행률 구간 풀(early·mid·corner·stretch·finish)에서 이번 경주 미사용 클립 — 풀 소진 전 중복 0 */
      var oStg = stageAtProgress(state.leaderS || 0);
      var lineK = stageLineTok(oStg); if (lineK) markStage(oStg);
      var oStg2 = stageAtProgress(ls);
      if (!lineK && oStg2 !== oStg) { lineK = stageLineTok(oStg2); if (lineK) markStage(oStg2); }
      var ph = lineK || ('xh:' + climberPhrase(e2.no, info, variant, true));
      var tokens;
      if (ph === 'x_attack' || ph === 'xh:attack') tokens = [ph, nn[0]];   /* v62: 마명 클립 제거 */
      else tokens = [nn[0], ph];
      logCmt('overtake', tokens, info, rate, 0.045, 'event:overtake', ex);
      return { tokens: tokens, rate: rate, gap: 0.045, tag: 'overtake:' + e2.no };
    }, { rate: rate, gap: 0.045, tag: 'overtake:' + e.no, interrupt: canInterrupt !== false,
         replace: 'stale', queueMax: 1, expireAt: Date.now() + 1500,
         valid: function () { return state.phase === 'racing' && state.firstFinish === null; } });
    if (ev) { ev.eventCount++; ev.noCooldownUntil[e.no] = performance.now() + 3200; }
  }
  function driveRaceEvents(nowH) {
    if (!AUDIO || !AUDIO.narrSay || !state.commentary) return;
    if (state.firstFinish !== null) return;   /* 결승선 통과 이후에는 추월/역전 이벤트를 발사하지 않는다 */
    var ev = state.ev; if (!ev) return;
    var ls = state.leaderS || 0;
    if (ls < 0.075) return;
    var ord = raceOrder();
    var leader = ord[0]; if (!leader) return;
    var leadIdx = leader.idx;
    /* 1) 선두 교체 — 5프레임 연속 같은 새 선두면 확정 */
    if (ev.prevLeaderIdx < 0) { ev.prevLeaderIdx = leadIdx; }
    else if (leadIdx !== ev.prevLeaderIdx) {
      if (ev.pendingLeaderIdx === leadIdx) ev.pendingLeaderCount++;
      else { ev.pendingLeaderIdx = leadIdx; ev.pendingLeaderCount = 1; }
      if (ev.pendingLeaderCount >= 5) {
        var oldE = state.field[ev.prevLeaderIdx];
        ev.prevLeaderIdx = leadIdx; ev.pendingLeaderIdx = -1; ev.pendingLeaderCount = 0;
        if (nowH - ev.lastLeadEventAt > 1200) { fireLeadChangeEvent(nowH, ls, oldE); return; }
      }
    } else { ev.pendingLeaderIdx = -1; ev.pendingLeaderCount = 0; }
    /* 2) 강한 추격·추월 — 1.6초 전 대비 순위 상승(dRank>=1)한 실제 마번(liveRaceInfo.climber 와 동일 기준) + 같은 말 3초 쿨다운 */
    if (nowH - ev.lastOvertakeAt < (ls >= 0.78 ? 2900 : 2000)) return;   /* 막바지에는 긴박 번호 콜과 번갈아 나오도록 추월 이벤트 간격을 조금 더 둔다 */
    fireOvertakeEvent(nowH, ls);
  }
  function stepSimulation(dt) {
    if (state.phase !== 'racing') return;
    var drama = state.finishDrama;
    var inStretch = (state.leaderS || 0) >= 0.80;
    /* 클라이맥스 직선 체감 속도 완급: 추격전 0.80× · 떼 골인 0.88× */
    var dts = dt;
    if (inStretch && drama !== 'solo') dts = dt * (drama === 'chase' ? 0.80 : 0.88);
    state.simT += dts;
    var t = state.simT;
    if (inStretch && !state.dramaArmed) armFinishDrama();
    var fac = (inStretch && state.dramaArmed) ? dramaFactors((state.leaderS || 0)) : null;
    state._fac = fac;
    var F = state.field;
    var leaderS = 0;
    var allDone = true;
    for (var k = 0; k < F.length; k++) {
      var e = F[k], sim = e.sim;
      var u = Math.min(1, sim.pos);
      if (!sim.finished) {
        allDone = false;
        var v = 0;
        if (t >= sim.delay) {
          var wob = 1 + 0.011 * Math.sin(t * 3.1 + sim.theta) + 0.007 * Math.sin(t * 5.3 + sim.theta * 2.1);
          /* 마지막 직선(결승선 12% 구간)은 모두 결승선 가속 */
          var sprint = 1 + 0.12 * smoothstep(0.88, 0.99, u);
          v = (1 / RACE_DUR) * styleShape(e.horse.style, u) * abilityShape(e, u) * sprint * sim.speedFactor * sim.cond * wob * (fac ? fac[e.idx] : 1);
        }
        sim.pos += v * dts;
        sim.gallop += dts * 17;
        if (sim.pos >= 1) {
          sim.pos = 1; sim.finished = true; sim.finishTime = t;
          if (!state.finishOrder) state.finishOrder = [];
          state.finishOrder.push(e.idx);
          var fplace = state.finishOrder.length;
          /* 결승 호명 — 1착·2착·3착 실제 순서 그대로 (말번호만, v63 기수명 제외) */
          if (fplace <= 3 && AUDIO && AUDIO.narrSay) {
            /* 1착 통과 순간 — 대기 중인 주행 큐는 폐기하고 결승 호명으로 넘어간다 */
            if (fplace === 1 && AUDIO.clearPending) { try { AUDIO.clearPending('finish'); } catch (e) {} }
            var fph = fplace === 1 ? 'ph:win' : fplace === 2 ? 'ph:second' : 'ph:third';
            var ftoks = [fph, 'n:' + e.no];   /* v63: 결승 통과 콜 기수명 제외 — 마번만 ("결승선 통과! 1착은 3번") */
            AUDIO.narrSay(ftoks, {
              rate: fplace === 1 ? 1.20 : fplace === 2 ? 1.10 : 1.05,
              tag: 'finish' + fplace + ':' + e.no, gap: 0.05
            });
          }
          if (state.firstFinish === null) {
            state.firstFinish = t;
            state.flashUntil = performance.now() + 1200;
            $stageFlash.hidden = false;
            $stageFlash.classList.add('show');
            firePhotoFlash();
            SFX.finish();   /* 결승선 통과 순간 — 셔터 + 관중 함성 피크 + 말발굽 정지 */
            finishFlashNextAt = performance.now() + FLASH_GAP_MS;   /* 2·3착 플래시는 이 뒤부터 */
            setTimeout(function () { $stageFlash.classList.remove('show'); $stageFlash.hidden = true; }, 1150);
          } else if (fplace <= 3) {
            /* 2착 · 3착 도착 순간에도 카메라 플래시 + 셔터 (총 3번) */
            queueFinishFlash(fplace === 2 ? 0.92 : 0.86);
          }
        }
      } else {
        /* 골인 후 감속 — 결승선 고정 카메라에서 1·2·3착 플래시(220ms 간격)가 끝날 때까지 다 말이 화면 안에 머물도록 */
        sim.runout = Math.min(0.036, sim.runout + dts * 0.0075 * Math.max(0, 1 - sim.runout / 0.012));
      }
      if (sim.pos > leaderS) leaderS = sim.pos;
    }
    state.leaderS = leaderS;
    if (AUDIO) AUDIO.raceUpdate(leaderS);
    /* v5 해설 디렉터 — 실시간 스냅샷 기록 + 추월/역전 감지 + 구간 큐 */
    var nowH = performance.now();
    if (!state.racHist) state.racHist = [];
    var ordH = raceOrder();
    var posH = new Array(F.length);
    var orderIdxH = [];
    for (var hq = 0; hq < F.length; hq++) posH[hq] = (F[hq].sim && F[hq].sim.pos != null) ? F[hq].sim.pos : 0;
    for (var hr = 0; hr < ordH.length; hr++) orderIdxH.push(ordH[hr].idx);
    state.racHist.push({ t: nowH, p: leaderS, order: orderIdxH, pos: posH });
    while (state.racHist.length > 2 && nowH - state.racHist[0].t > 2600) state.racHist.shift();
    driveRaceEvents(nowH);
    driveRaceCalls(nowH);
    updateStagePill();
    state.replayFrames.push({ t: t, d: F.map(function (e2) { return [e2.sim.pos, e2.sim.gallop, e2.sim.finished ? 1 : 0, e2.sim.runout]; }) });

    /* 실시간 순위 칩 (약 8Hz) */
    if (!state._chipAt || performance.now() - state._chipAt > 120) {
      state._chipAt = performance.now();
      var ord = F.slice().sort(function (a, b) {
        var pa = a.sim.finished ? 2 + (1 / (a.sim.finishTime + 0.001)) : a.sim.pos;
        var pb = b.sim.finished ? 2 + (1 / (b.sim.finishTime + 0.001)) : b.sim.pos;
        return pb - pa;
      }).map(function (e) { return e.idx; });
      updateRankChips(ord, 'live');
    }

    /* 모든 말이 골인해도 2·3착으로 예약된 플래시가 남아 있으면 그것까지 터뜨린 뒤 결승 판정으로 넘어간다 */
    if (allDone || t > RACE_DUR * 1.8) {
      if (t > RACE_DUR * 1.8 || !finishFlashPending()) concludeRace();
    }
  }

  function concludeRace() {
    if (state.phase !== 'racing') return;
    var F = state.field;
    var finished = F.filter(function (e) { return e.sim.finished; }).sort(function (a, b) { return a.sim.finishTime - b.sim.finishTime; });
    var unfinished = F.filter(function (e) { return !e.sim.finished; }).sort(function (a, b) { return b.sim.pos - a.sim.pos; });
    var order = finished.concat(unfinished).map(function (e) { return e.idx; });
    var podiumIdx = order.slice(0, 3);

    /* 직전 순위 기억 (리더보드 변동 표시) */
    var prev = {};
    boardRows().forEach(function (r) { prev[r.name] = r.rank; });
    state.rankBefore = prev;

    /* 공식 배당 (확정) */
    var first = F[podiumIdx[0]], second = F[podiumIdx[1]], third = F[podiumIdx[2]];
    var officialOdds = {
      win: oddsWin(first.idx),
      quinella: oddsPair(podiumIdx[0], podiumIdx[1]),
      exacta: oddsExacta(podiumIdx[0], podiumIdx[1])
    };

    /* 내 정산 */
    if (state.bet) {
      var won = betWon(state.bet, podiumIdx);
      state.bet.won = won;
      state.bet.payout = won ? Math.round(state.bet.amount * state.bet.odds) : 0;
      if (won) state.balance += state.bet.payout;
    }
    /* 봇 정산 */
    state.bots.forEach(function (bot) {
      if (!bot.bet) return;
      var bw = betWon(bot.bet, podiumIdx);
      if (bw) bot.balance += Math.round(bot.bet.amount * bot.bet.odds);
      bot.lastWon = bw;
    });

    state.results = {
      order: order,
      podium: podiumIdx.map(function (i) { return F[i]; }),
      officialOdds: officialOdds,
      podiumIdx: podiumIdx
    };
    state.rankBefore = prev;
    state.leagueOver = state.raceNo >= TOTAL_RACES;

    /* 결과 오버레이 전에 — 결승선 SLOW 리플레이 + 프리즈 여운 (약 6.6초) */
    resetFinishFlashQueue();
    buildReplay();
    state.phase = 'replay';
    state.replayT = 0;
    state._rpi = 0;
    state.resultShown = false;
    renderHeadPhase();
    updatePhaseControls();
    updateRankChips(order, 'final');
    openReplayUi();
    if (AUDIO) AUDIO.replayStart();
  }

  function betWon(bet, podiumIdx) {
    var a = podiumIdx[0], b = podiumIdx[1];
    if (bet.type === 'win') return bet.picks[0] === a;
    if (bet.type === 'quinella') return (bet.picks[0] === a && bet.picks[1] === b) || (bet.picks[0] === b && bet.picks[1] === a);
    return bet.picks[0] === a && bet.picks[1] === b;
  }

  function renderStageResult() {
    var r = state.results;
    if (!r) return;
    var F = state.field;
    var html = '';
    var schedAutoHtml = '<span class="sr-next" style="opacity:.78;cursor:default">⏱ 다음 경주는 정해진 시각에 자동 시작</span>';
    if (state.leagueOver) {
      var rows = boardRows();
      var top3 = rows.slice(0, 3);
      var awards = ['다음 경마일 4경주 무료픽', '다음 경마일 2경주 무료픽', '다음 경마일 1경주 무료픽'];
      html += '<div class="sr-head"><span>🏆 제' + state.raceNo + '경주 · 레드마컵 대회 최종 결과</span><em>' + TOTAL_RACES + '경주 종료</em></div>';
      html += '<div class="sr-league">';
      top3.forEach(function (row, i) {
        html += '<div class="sr-lrow place-' + (i + 1) + (row.me ? ' me' : '') + '"><span class="sr-medal">' + (i + 1) + '등</span><b>' + row.name + '</b>' +
          (row.bot ? '<em class="sr-bot">미리보기</em>' : '<em class="sr-me">나</em>') +
          '<span class="sr-lred">' + fmt(row.balance) + ' 레드</span><span class="sr-award">' + awards[i] + '</span></div>';
      });
      html += '</div>';
      html += '<p class="sr-award-note">운영진이 문자로 시상을 안내드립니다</p>';
      html += renderMyResultHTML() + '<div class="sr-actions"><button type="button" class="sr-replay" id="replayAgainBtn">🔁 결승 리플레이</button>' + (sched.active ? schedAutoHtml : '<button type="button" class="sr-next" id="nextRaceBtn">새 대회 시작 <em>미리보기</em> →</button>') + '</div>';
    } else {
      html += '<div class="sr-head"><span>🏁 제' + state.raceNo + '경주 공식 결과</span><em>확정 배당 · ' + (state.raceNo < TOTAL_RACES ? '다음 제' + (state.raceNo + 1) + '경주' : '마지막 경주') + '</em></div>';
      html += '<div class="sr-podium">';
      var placeNames = ['1착', '2착', '3착'];
      r.podium.forEach(function (e, i) {
        var extra = i === 0 ? '단승 ' + r.officialOdds.win.toFixed(1) + '배' : i === 1 ? '복승 ' + r.officialOdds.quinella.toFixed(1) + '배' : '';
        html += '<div class="sr-prow place-' + (i + 1) + '" style="' + silkVar(e) + '">' +
          '<span class="sr-medal">' + placeNames[i] + '</span>' +
          '<span class="sr-no">' + e.no + '</span>' +
          '<span class="sr-info"><b>' + e.horse.name + '</b><small>' + e.jockey.name + ' 기수 · ' + e.horse.style + (extra ? ' · ' + extra : '') + '</small></span>' +
          '</div>';
      });
      html += '</div>';
      html += renderMyResultHTML();
      html += '<div class="sr-actions"><button type="button" class="sr-replay" id="replayAgainBtn">🔁 결승 리플레이</button>' + (sched.active ? schedAutoHtml : '<button type="button" class="sr-next" id="nextRaceBtn">다음 경주 →</button>') + '</div>';
    }
    $stageResult.innerHTML = html;
    $stageResult.hidden = false;
    var nb = $('#nextRaceBtn');
    if (nb) nb.addEventListener('click', function () { SFX.click(); nextRace(); });
    var rb = $('#replayAgainBtn');
    if (rb) rb.addEventListener('click', replayAgain);
  }

  function renderMyResultHTML() {
    if (!state.bet) {
      return '<div class="sr-mine none">이번 경주 예측 없음 · 내 획득 <b>0 레드</b></div>';
    }
    var b = state.bet;
    if (b.won) {
      return '<div class="sr-mine win">🎉 적중! ' + betText(b) + ' · 배당 ' + b.odds.toFixed(1) + '배 · 내 획득 <b>+' + fmt(b.payout) + ' 레드</b> <small>(순이익 +' + fmt(b.payout - b.amount) + ')</small></div>';
    }
    return '<div class="sr-mine lose">아쉽게 미적중 · ' + betText(b) + ' · 내 획득 <b>0 레드</b> <small>(−' + fmt(b.amount) + ')</small></div>';
  }

  function nextRace() {
    if (state.phase !== 'result') return;
    if (sched.active) return;   /* 대회 시간 고정 운영 중에는 고정 시각이 되면 자동으로 다음 경주를 시작한다 */
    if (state.leagueOver) {
      /* 대회 리셋 */
      state.balance = START_RED;
      state.bots.forEach(function (b) { b.balance = START_RED; b.bet = null; b.prevRank = 0; });
      state.rankBefore = null;
      state.selected = [];
      setupRace(1);
    } else {
      setupRace(state.raceNo + 1);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ============================================================
     캔버스 3D 트랙 (Canvas 2D 원근)
  ============================================================ */
  var TRACK = { L: 70, R: 34, HW: 9.5 };
  var T_CENTER = 4 * TRACK.L + 2 * Math.PI * TRACK.R;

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
  function laneOff(no) { var n = Math.max(2, (state.field || []).length || 10); return -8.3 + (no - 1) * (16.6 / (n - 1)); }

  function vsub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function vdot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function vcross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function vnorm(a) { var l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function vlerp(a, b, k) { return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }

  function makeCam(c, W, H) {
    var dir = vnorm(vsub(c.tgt, c.pos));
    var right = vnorm(vcross(dir, [0, 1, 0]));
    var up = vcross(right, dir);
    var f = (H / 2) / Math.tan(c.fov * Math.PI / 360);
    return { pos: c.pos, dir: dir, right: right, up: up, f: f, W: W, H: H };
  }
  function project(cam, x, y, z) {
    var dx = x - cam.pos[0], dy = y - cam.pos[1], dz = z - cam.pos[2];
    var cx = dx * cam.right[0] + dy * cam.right[1] + dz * cam.right[2];
    var cy = dx * cam.up[0] + dy * cam.up[1] + dz * cam.up[2];
    var cz = dx * cam.dir[0] + dy * cam.dir[1] + dz * cam.dir[2];
    if (cz < 3) return null;
    return { x: cam.W / 2 + cx * cam.f / cz, y: cam.H / 2 - cy * cam.f / cz, s: cam.f / cz, cz: cz };
  }

  function palette() {
    var dark = document.documentElement.getAttribute('data-theme') === 'dark';
    if (dark) {
      return {
        dark: true,
        skyTop: '#0B1324', skyBot: '#243352',
        hills: '#12203A', hill2: '#182B47',
        turfBase: '#1D3E28', infield: '#244C32', infieldStripe: 'rgba(255,255,255,.05)',
        dirtA: '#5E4932', dirtB: '#54412C', laneLine: 'rgba(255,255,255,.14)',
        rail: '#E8E4D8', arch: '#F3EFE4', archAccent: '#DEB652',
        stand: '#242E44', standRow: '#1A2233', roof: '#303C55',
        boardBg: '#0C1220', boardBorder: '#DEB652', boardText: '#F3EFE4', boardSub: '#E0A84E',
        lamp: '#FFE7A3', glow: 'rgba(255,220,140,.4)',
        finishA: '#F4F0E4', finishB: '#1B1815',
        dust: 'rgba(210,190,160,.30)',
        shadow: 'rgba(0,0,0,.42)',
        stripe: 'rgba(255,255,255,.025)',
        tree1: '#12301E', tree2: '#1B4229', trunk: '#3A2E24',
        vignette: 'rgba(0,0,0,.38)'
      };
    }
    return {
      dark: false,
      skyTop: '#A9CBE3', skyBot: '#F4E7CC',
      hills: '#93AE93', hill2: '#7F9D82',
      turfBase: '#5D8A57', infield: '#679661', infieldStripe: 'rgba(255,255,255,.09)',
      dirtA: '#CBA274', dirtB: '#C0956A', laneLine: 'rgba(255,255,255,.28)',
      rail: '#FFFDF6', arch: '#FFFCF2', archAccent: '#9A5B12',
      stand: '#DDD2BF', standRow: '#C5B8A1', roof: '#9A5B12',
      boardBg: '#141C2B', boardBorder: '#D9A441', boardText: '#F6F1E4', boardSub: '#F3C677',
      lamp: '#FFF4CC', glow: 'rgba(255,240,190,.25)',
      finishA: '#FFFDF6', finishB: '#2A241C',
      dust: 'rgba(240,225,195,.55)',
      shadow: 'rgba(30,20,10,.28)',
      stripe: 'rgba(255,255,255,.06)',
      tree1: '#4C7C48', tree2: '#63935B', trunk: '#6B4E35',
      vignette: 'rgba(18,32,20,.30)'
    };
  }
  function shade(hex, pct) {
    try {
      var n = parseInt(hex.slice(1), 16);
      var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
      var f = function (c) { return clamp(Math.round(c + (pct > 0 ? (255 - c) * pct / 100 : c * pct / 100)), 0, 255); };
      return 'rgb(' + f(r) + ',' + f(g) + ',' + f(b) + ')';
    } catch (e) { return hex; }
  }

  /* ---------- 카메라 ---------- */
  function leaderWorld() {
    var F = state.field; if (!F.length) return { x: 0, z: 0, s: 0 };
    var lead = F[0];
    for (var i = 1; i < F.length; i++) {
      var a = F[i].sim ? F[i].sim.pos : 0, b = lead.sim ? lead.sim.pos : 0;
      if (a > b) lead = F[i];
    }
    var s = lead.sim ? (lead.sim.finished ? 1 : lead.sim.pos) : 0;
    var p = pathPoint(s, 0);
    return { x: p.x, z: p.z, s: s };
  }

  function wantedCam(t) {
    var narrow = state.cw / state.ch < 1.9;
    var lead = leaderWorld();
    var leadX = lead.x, leadZ = lead.z;
    if (state.phase === 'betting') {
      if (narrow) return { pos: [Math.sin(t * 0.25) * 2, 42, 100], tgt: [0, 0, 8], fov: 50 };
      return { pos: [Math.sin(t * 0.2) * 4, 58, 128], tgt: [0, 0, 2], fov: 46 };
    }
    var k = state.phase === 'racing' ? smoothstep(0.80, 0.90, state.leaderS) : 1;
    var base = narrow
      ? { pos: [leadX * 0.7, 40, 96 + leadZ * 0.85], tgt: [leadX * 0.88, 0, leadZ * 0.8], fov: 52 }
      : { pos: [leadX * 0.78, 50, 112 + leadZ * 0.85], tgt: [leadX * 0.9, 0, leadZ * 0.85], fov: 42 };
    var zoom = narrow
      ? { pos: [0, 18, 80], tgt: [0, 7, 43], fov: 48 }
      : { pos: [4, 20, 84], tgt: [0, 8, 43], fov: 43 };
    return { pos: vlerp(base.pos, zoom.pos, k), tgt: vlerp(base.tgt, zoom.tgt, k), fov: base.fov + (zoom.fov - base.fov) * k };
  }

  function updateCam(dt, snap) {
    if (!state.cw || !state.ch) return;
    var want = wantedCam(performance.now() / 1000);
    if (!state.camCur || snap) {
      state.camCur = { pos: want.pos.slice(), tgt: want.tgt.slice(), fov: want.fov };
      return;
    }
    var a = 1 - Math.exp(-dt * (state.phase === 'racing' ? 3.2 : 2.2));
    state.camCur.pos = vlerp(state.camCur.pos, want.pos, a);
    state.camCur.tgt = vlerp(state.camCur.tgt, want.tgt, a);
    state.camCur.fov = state.camCur.fov + (want.fov - state.camCur.fov) * a;
  }

  /* ---------- 캔버스 크기 ---------- */
  function resizeCanvas() {
    var wrap = $('#canvasWrap');
    var rect = wrap.getBoundingClientRect();
    if (rect.width < 10) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.cw = Math.round(rect.width);
    state.ch = Math.round(rect.height);
    state.dpr = dpr;
    if (T3D) { T3D.resize(state.cw, state.ch, dpr); return; }
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    updateCam(1 / 60, true);
  }

  /* ---------- 그리기 도우미 ---------- */
  function quad(cam, pts, fill, stroke, lw) {
    var out = [];
    for (var i = 0; i < pts.length; i++) {
      var p = project(cam, pts[i][0], pts[i][1], pts[i][2]);
      if (!p) return null;
      out.push(p);
    }
    ctx.beginPath();
    ctx.moveTo(out[0].x, out[0].y);
    for (i = 1; i < out.length; i++) ctx.lineTo(out[i].x, out[i].y);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
    return out;
  }

  function ribbon(cam, offA, offB, fill) {
    var N = 80, pts = [], i, s, po, pi, p;
    for (i = 0; i <= N; i++) {
      s = i / N; po = pathPoint(s, offB); p = project(cam, po.x, 0, po.z); if (!p) return; pts.push(p);
    }
    for (i = N; i >= 0; i--) {
      s = i / N; pi = pathPoint(s, offA); p = project(cam, pi.x, 0, pi.z); if (!p) return; pts.push(p);
    }
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fillStyle = fill; ctx.fill();
  }

  function drawSkyAndGround(cam, pal, W, H) {
    var dirH = vnorm([cam.dir[0], 0, cam.dir[2]]);
    var far = project(cam, cam.pos[0] + dirH[0] * 3000, 0, cam.pos[2] + dirH[2] * 3000);
    var horizonY = far ? clamp(far.y, 0, H) : H * 0.2;

    var sky = ctx.createLinearGradient(0, 0, 0, Math.max(horizonY, 30));
    sky.addColorStop(0, pal.skyTop); sky.addColorStop(1, pal.skyBot);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, Math.max(horizonY, 0) + 2);

    /* 해 / 달 */
    if (!pal.dark) {
      var sx = W * 0.84, sy = Math.max(16, horizonY * 0.34);
      var g = ctx.createRadialGradient(sx, sy, 2, sx, sy, 46);
      g.addColorStop(0, 'rgba(255,246,214,.95)'); g.addColorStop(0.35, 'rgba(255,236,180,.55)'); g.addColorStop(1, 'rgba(255,236,180,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, 46, 0, Math.PI * 2); ctx.fill();
    } else {
      var mx = W * 0.82, my = Math.max(14, horizonY * 0.30);
      ctx.fillStyle = 'rgba(232,236,244,.9)'; ctx.beginPath(); ctx.arc(mx, my, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = pal.skyTop; ctx.beginPath(); ctx.arc(mx + 4, my - 3, 8, 0, Math.PI * 2); ctx.fill();
    }

    /* 언덕 실루엣 */
    ctx.fillStyle = pal.hill;
    ctx.beginPath(); ctx.moveTo(0, horizonY + 2);
    for (var x = 0; x <= W; x += 24) {
      var y = horizonY - 8 - 10 * Math.sin(x * 0.008 + 1.3) - 6 * Math.sin(x * 0.019 + 0.5);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, horizonY + 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = pal.hill2;
    ctx.beginPath(); ctx.moveTo(0, horizonY + 2);
    for (x = 0; x <= W; x += 24) {
      var y2 = horizonY - 3 - 7 * Math.sin(x * 0.011 + 3.1) - 4 * Math.sin(x * 0.023);
      ctx.lineTo(x, y2);
    }
    ctx.lineTo(W, horizonY + 2); ctx.closePath(); ctx.fill();

    /* 잔디 바탕 */
    var gr = ctx.createLinearGradient(0, horizonY, 0, H);
    gr.addColorStop(0, shade(pal.turfBase, pal.dark ? -30 : 14));
    gr.addColorStop(0.55, pal.turfBase);
    gr.addColorStop(1, shade(pal.turfBase, pal.dark ? -18 : -12));
    ctx.fillStyle = gr; ctx.fillRect(0, horizonY, W, H - horizonY + 1);

    /* 잔디 줄무늬 (바깥 잔디까지 은은하게) */
    for (var zi = -8; zi < 4; zi++) {
      if ((zi + 8) % 2 === 0) quad(cam, [[-280, 0.008, zi * 24], [280, 0.008, zi * 24], [280, 0.008, zi * 24 + 24], [-280, 0.008, zi * 24 + 24]], pal.stripe);
    }
  }

  function drawGrandstand(cam, pal) {
    var x0 = -128, x1 = 128, zf = -84, zb = -112, h = 23;
    /* 지붕 */
    quad(cam, [[x0 - 4, h + 5, zf + 4], [x1 + 4, h + 5, zf + 4], [x1 + 4, h + 7, zb], [x0 - 4, h + 7, zb]], pal.roof, pal.dark ? 'rgba(255,255,255,.08)' : 'rgba(0,0,0,.12)', 1);
    /* 앞면 */
    var face = quad(cam, [[x0, 0, zf], [x1, 0, zf], [x1, h, zf], [x0, h, zf]], pal.stand);
    if (face) {
      /* 좌석 줄 */
      ctx.strokeStyle = pal.standRow; ctx.lineWidth = 1.2;
      for (var yy = 4; yy < h; yy += 4.4) {
        var a = project(cam, x0, yy, zf), b = project(cam, x1, yy, zf);
        if (a && b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
      }
      /* 기둥 */
      for (var px = x0; px <= x1; px += 32) {
        var c = project(cam, px, 0, zf), d = project(cam, px, h, zf);
        if (c && d) { ctx.strokeStyle = pal.standRow; ctx.lineWidth = Math.max(1.5, c.s * 0.5); ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.stroke(); }
      }
    }
    /* 조명탑 */
    [-122, 122].forEach(function (lx) {
      var b = project(cam, lx, 0, -88), tp = project(cam, lx, 44, -88);
      if (!b || !tp) return;
      ctx.strokeStyle = pal.dark ? '#3A465C' : '#8B8474'; ctx.lineWidth = Math.max(2, b.s * 0.7);
      ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(tp.x, tp.y); ctx.stroke();
      var n = tp.s;
      ctx.fillStyle = pal.lamp;
      [-0.6, 0, 0.6].forEach(function (dx) {
        var lxp = tp.x + dx * n * 2.4, lyp = tp.y - Math.abs(dx) * n * 0.5;
        ctx.beginPath(); ctx.arc(lxp, lyp, Math.max(1.6, n * 0.55), 0, Math.PI * 2); ctx.fill();
        if (pal.dark) { ctx.fillStyle = pal.glow; ctx.beginPath(); ctx.arc(lxp, lyp, Math.max(4, n * 1.9), 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = pal.lamp; }
      });
    });
  }

  function drawInfield(cam, pal) {
    var N = 90, i, pts = [], s, p, pt;
    for (i = 0; i <= N; i++) {
      s = i / N; pt = pathPoint(s, -TRACK.HW + 0.15); p = project(cam, pt.x, 0, pt.z); if (p) pts.push(p);
    }
    if (pts.length < N) return;
    ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
    for (i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fillStyle = pal.infield; ctx.fill();
    ctx.save(); ctx.clip();
    /* 잔디 줄무늬 */
    for (var bx = -130; bx < 130; bx += 20) {
      if ((Math.floor((bx + 130) / 20) % 2) === 0) quad(cam, [[bx, 0.01, -60], [bx + 20, 0.01, -60], [bx + 20, 0.01, 60], [bx, 0.01, 60]], pal.infieldStripe);
    }
    ctx.restore();
    /* 중앙 원 엠블럼 */
    var cx = 0, cz = -10, rad = 13, ring = [];
    for (i = 0; i <= 40; i++) {
      var a = i / 40 * Math.PI * 2;
      p = project(cam, cx + Math.cos(a) * rad, 0.02, cz + Math.sin(a) * rad * 0.9);
      if (p) ring.push(p);
    }
    if (ring.length > 30) {
      ctx.beginPath(); ctx.moveTo(ring[0].x, ring[0].y);
      for (i = 1; i < ring.length; i++) ctx.lineTo(ring[i].x, ring[i].y);
      ctx.closePath();
      ctx.strokeStyle = pal.dark ? 'rgba(222,182,82,.42)' : 'rgba(255,253,246,.62)';
      ctx.lineWidth = 2; ctx.stroke();
      var cp = project(cam, cx, 0.02, cz);
      if (cp) {
        ctx.fillStyle = pal.dark ? 'rgba(222,182,82,.55)' : 'rgba(255,253,246,.78)';
        ctx.font = '900 ' + Math.max(9, cp.s * 3.4) + 'px "Pretendard Variable", Pretendard, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('레드마컵', cp.x, cp.y);
      }
    }
  }

  function drawTrack(cam, pal) {
    var lanes = 10;
    for (var k = 0; k < lanes; k++) {
      var offA = -TRACK.HW + k * (TRACK.HW * 2 / lanes);
      var offB = offA + TRACK.HW * 2 / lanes;
      ribbon(cam, offA, offB, k % 2 === 0 ? pal.dirtA : pal.dirtB);
    }
    /* 모래·잔디 질감 점묘 */
    if (!state.specks) {
      var srng = mulberry32(7707); state.specks = [];
      for (var si = 0; si < 190; si++) state.specks.push({ s: srng(), off: -TRACK.HW + srng() * TRACK.HW * 2, r: 0.3 + srng() * 0.5 });
    }
    ctx.fillStyle = pal.dark ? 'rgba(0,0,0,.22)' : 'rgba(92,62,32,.17)';
    for (var sp = 0; sp < state.specks.length; sp++) {
      var sk = state.specks[sp];
      var spt = pathPoint(sk.s, sk.off);
      var spp = project(cam, spt.x, 0.025, spt.z);
      if (!spp) continue;
      ctx.beginPath(); ctx.arc(spp.x, spp.y, Math.max(0.6, spp.s * sk.r * 0.16), 0, Math.PI * 2); ctx.fill();
    }
    /* 차선 구분선 */
    ctx.strokeStyle = pal.laneLine; ctx.lineWidth = 1;
    for (var b = 1; b < lanes; b++) {
      var off = -TRACK.HW + b * (TRACK.HW * 2 / lanes);
      ctx.beginPath();
      var started = false;
      for (var i = 0; i <= 80; i++) {
        var pt = pathPoint(i / 80, off); var p = project(cam, pt.x, 0.02, pt.z);
        if (!p) { started = false; continue; }
        if (!started) { ctx.moveTo(p.x, p.y); started = true; } else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }
    /* 바깥/안쪽 흙 경계 */
    ctx.strokeStyle = pal.dark ? 'rgba(0,0,0,.35)' : 'rgba(90,60,30,.35)'; ctx.lineWidth = 1.5;
    [TRACK.HW, -TRACK.HW].forEach(function (o) {
      ctx.beginPath(); var st = false;
      for (var i = 0; i <= 80; i++) {
        var pt = pathPoint(i / 80, o); var p = project(cam, pt.x, 0.01, pt.z);
        if (!p) { st = false; continue; }
        if (!st) { ctx.moveTo(p.x, p.y); st = true; } else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    });
    /* 결승선 체커 */
    var halfW = 1.1 / T_CENTER;
    for (var ln = 0; ln < lanes; ln++) {
      var oA = -TRACK.HW + ln * 1.9, oB = oA + 1.9;
      var c1 = pathPoint(1 - halfW, oA), c2 = pathPoint(1 - halfW, oB), c3 = pathPoint(1 + halfW, oB), c4 = pathPoint(1 + halfW, oA);
      quad(cam, [[c1.x, 0.03, c1.z], [c2.x, 0.03, c2.z], [c3.x, 0.03, c3.z], [c4.x, 0.03, c4.z]], ln % 2 === 0 ? pal.finishA : pal.finishB);
    }
  }

  var TREES = [
    [-136, 28, 1.15], [-150, -4, 1.0], [-140, -36, 1.2], [-126, -64, 0.95],
    [138, 30, 1.1], [152, -2, 1.0], [142, -38, 1.2], [126, -68, 0.95],
    [-72, -78, 1.0], [-26, -82, 0.9], [30, -82, 1.05], [76, -78, 0.95]
  ];
  function drawTreeItems(cam, pal, items) {
    TREES.forEach(function (t) {
      var b = project(cam, t[0], 0, t[1]);
      if (!b) return;
      var s = b.s * t[2];
      items.push({
        z: b.cz + 6,
        draw: function () {
          ctx.strokeStyle = pal.trunk; ctx.lineWidth = Math.max(1.2, s * 0.42); ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x, b.y - s * 2.4); ctx.stroke();
          ctx.fillStyle = pal.tree1;
          ctx.beginPath(); ctx.arc(b.x - s * 1.3, b.y - s * 3.1, s * 1.85, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(b.x + s * 1.4, b.y - s * 3.3, s * 1.75, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = pal.tree2;
          ctx.beginPath(); ctx.arc(b.x, b.y - s * 4.6, s * 2.05, 0, Math.PI * 2); ctx.fill();
        }
      });
    });
  }

  function drawScoreboardItem(cam, pal, items) {
    var cx = 0, cz = -22, w = 22, y0 = 9, y1 = 24;
    var cp = project(cam, cx, (y0 + y1) / 2, cz);
    if (!cp) return;
    items.push({
      z: cp.cz + 2,
      draw: function () {
        /* 기둥 */
        [-15, 15].forEach(function (dx) {
          var b = project(cam, cx + dx, 0, cz), t = project(cam, cx + dx, y0 + 1, cz);
          if (b && t) { ctx.strokeStyle = pal.dark ? '#39445A' : '#8D8069'; ctx.lineWidth = Math.max(2, b.s * 0.55); ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(t.x, t.y); ctx.stroke(); }
        });
        var q = quad(cam, [[cx - w, y1, cz], [cx + w, y1, cz], [cx + w, y0, cz], [cx - w, y0, cz]], pal.boardBg, pal.boardBorder, Math.max(1.5, cp.s * 0.35));
        if (!q) return;
        var mid = project(cam, cx, (y0 + y1) / 2 + 1.5, cz);
        var fs = Math.max(8, cp.s * 2.5);
        if (mid) {
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillStyle = pal.boardText;
          ctx.font = '900 ' + fs + 'px "Pretendard Variable", Pretendard, sans-serif';
          ctx.fillText('제' + state.raceNo + '경주', mid.x, mid.y - fs * 0.45);
          ctx.fillStyle = pal.boardSub;
          ctx.font = '800 ' + Math.max(6, fs * 0.52) + 'px "Pretendard Variable", Pretendard, sans-serif';
          ctx.fillText('레드마컵 경마 · ' + state.raceNo + '/10', mid.x, mid.y + fs * 0.75);
        }
      }
    });
  }

  function drawFenceItems(cam, pal, items) {
    var railOffs = [TRACK.HW + 0.85, -(TRACK.HW + 0.85)];
    var segs = 40;
    railOffs.forEach(function (off) {
      for (var i = 0; i < segs; i++) {
        (function (i) {
          var a = pathPoint(i / segs, off), b = pathPoint((i + 1) / segs, off);
          var a0 = project(cam, a.x, 0, a.z), b0 = project(cam, b.x, 0, b.z);
          var a1 = project(cam, a.x, 2.0, a.z), b1 = project(cam, b.x, 2.0, b.z);
          var a2 = project(cam, a.x, 1.05, a.z), b2 = project(cam, b.x, 1.05, b.z);
          if (!a0 || !b0 || !a1 || !b1) return;
          items.push({
            z: (a1.cz + b1.cz) / 2,
            draw: function () {
              var lw = Math.max(1, a1.s * 0.26);
              ctx.strokeStyle = pal.rail; ctx.lineWidth = lw; ctx.lineCap = 'round';
              ctx.beginPath(); ctx.moveTo(a1.x, a1.y); ctx.lineTo(b1.x, b1.y); ctx.stroke();
              if (a2 && b2) { ctx.lineWidth = lw * 0.8; ctx.beginPath(); ctx.moveTo(a2.x, a2.y); ctx.lineTo(b2.x, b2.y); ctx.stroke(); }
              /* 기둥 */
              ctx.lineWidth = Math.max(1, a0.s * 0.24);
              ctx.beginPath(); ctx.moveTo(a0.x, a0.y); ctx.lineTo(a1.x, a1.y); ctx.stroke();
            }
          });
        })(i);
      }
    });
  }

  function drawArchItems(cam, pal, items) {
    var zA = TRACK.R - 10.8, zB = TRACK.R + 10.8, h = 13.5;
    [zA, zB].forEach(function (zz) {
      var b = project(cam, 0, 0, zz), t = project(cam, 0, h, zz);
      if (!b || !t) return;
      items.push({
        z: b.cz + 4,
        draw: function () {
          ctx.strokeStyle = pal.arch; ctx.lineWidth = Math.max(2.5, b.s * 1.05); ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(t.x, t.y); ctx.stroke();
          ctx.strokeStyle = pal.archAccent; ctx.lineWidth = Math.max(2.5, b.s * 1.15);
          ctx.beginPath(); ctx.moveTo(b.x, b.y - b.s * 1.2); ctx.lineTo(b.x, b.y - b.s * 2.4); ctx.stroke();
        }
      });
    });
    /* 가로 배너 (체커) */
    var segCount = 12;
    for (var i = 0; i < segCount; i++) {
      (function (i) {
        var z1 = zA + (zB - zA) * i / segCount, z2 = zA + (zB - zA) * (i + 1) / segCount;
        var p1 = project(cam, 0, h + 1.1, z1), p2 = project(cam, 0, h + 1.1, z2), p3 = project(cam, 0, h - 1.1, z2), p4 = project(cam, 0, h - 1.1, z1);
        if (!p1 || !p2 || !p3 || !p4) return;
        items.push({
          z: (p1.cz + p2.cz) / 2 + 3,
          draw: function () {
            ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y); ctx.lineTo(p4.x, p4.y); ctx.closePath();
            ctx.fillStyle = ((i % 2) === 0) ? pal.finishA : pal.finishB; ctx.fill();
            ctx.strokeStyle = pal.archAccent; ctx.lineWidth = 1; ctx.stroke();
          }
        });
      })(i);
    }
    var c = project(cam, 0, h + 1.1, (zA + zB) / 2);
    if (c) {
      items.push({
        z: c.cz + 2.5,
        draw: function () {
          ctx.fillStyle = pal.boardBg;
          var fw = Math.max(56, c.s * 13), fh = Math.max(14, c.s * 3.2);
          rr(c.x - fw / 2, c.y - fh * 1.55, fw, fh, 4, true);
          ctx.fillStyle = pal.boardText;
          ctx.font = '900 ' + Math.max(9, fh * 0.62) + 'px "Pretendard Variable", Pretendard, sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('결승선', c.x, c.y - fh * 1.05);
        }
      });
    }
  }

  function drawGateItems(cam, pal, items) {
    if (state.phase !== 'betting') return;
    /* 출발 게이트: 결승선 자리(x=0)에 출전 두수만큼 마번 칸 */
    var nGate = Math.max(2, (state.field || []).length || 10), gsp = 16.6 / (nGate - 1);
    for (var k = 0; k < nGate; k++) {
      (function (k) {
        var z = TRACK.R - 8.3 + k * gsp;
        var b = project(cam, 0, 0, z), t = project(cam, 0, 4.6, z);
        if (!b || !t) return;
        items.push({
          z: b.cz + 1.4,
          draw: function () {
            ctx.strokeStyle = pal.dark ? '#94A3B8' : '#7B6E58'; ctx.lineWidth = Math.max(1.2, b.s * 0.28); ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(t.x, t.y); ctx.stroke();
            /* 상단 바 */
            ctx.beginPath(); ctx.moveTo(t.x - b.s * 1.0, t.y); ctx.lineTo(t.x + b.s * 1.0, t.y); ctx.stroke();
          }
        });
      })(k);
    }
  }

  function drawHorseSprite(c, sx, sy, unit, e, gal, flip, highlight) {
    var silk = e.horse.silk, coat = e.horse.coat;
    var s = unit;
    if (s < 1.5) s = 1.5;
    c.save();
    c.translate(sx, sy);
    if (flip) c.scale(-1, 1);

    /* 그림자 */
    c.fillStyle = 'rgba(0,0,0,.26)';
    c.beginPath(); c.ellipse(0, 0.04 * s, 1.15 * s, 0.26 * s, 0, 0, Math.PI * 2); c.fill();

    var bobbing = Math.sin(gal * 2) * 0.05 * s;
    var legSwing = Math.sin(gal);
    var moving = gal > 0.01;

    /* 먼지 */
    if (moving && state.phase === 'racing') {
      c.fillStyle = 'rgba(235,220,190,.38)';
      for (var d = 0; d < 2; d++) {
        var dx = (-1.2 - d * 0.5) * s, dy = (-0.15 - d * 0.22) * s;
        c.beginPath(); c.arc(dx, dy + Math.sin(gal * 3 + d) * 0.08 * s, (0.20 - d * 0.05) * s, 0, Math.PI * 2); c.fill();
      }
    }

    /* 다리 4개 */
    c.strokeStyle = shade(coat, -22);
    c.lineWidth = Math.max(1, 0.15 * s); c.lineCap = 'round';
    var legs = [
      [-0.72, 0.55, 0], [-0.58, 0.5, Math.PI * 0.55],
      [0.62, 0.62, Math.PI], [0.76, 0.58, Math.PI * 1.5]
    ];
    for (var li = 0; li < 4; li++) {
      var lg = legs[li];
      var sw = moving ? Math.sin(gal + lg[2]) : 0.12 * (li % 2 ? 1 : -1);
      var hipX = lg[0] * s, hipY = -0.98 * s + bobbing;
      var footX = hipX + sw * 0.42 * s + (li >= 2 ? 0.08 * s : 0);
      var footY = 0;
      c.beginPath(); c.moveTo(hipX, hipY);
      c.quadraticCurveTo(hipX + sw * 0.1 * s, -0.5 * s, footX, footY);
      c.stroke();
    }

    /* 꼬리 */
    c.strokeStyle = shade(coat, -35); c.lineWidth = Math.max(1.2, 0.14 * s);
    c.beginPath(); c.moveTo(-0.95 * s, -1.42 * s + bobbing);
    c.quadraticCurveTo(-1.5 * s, -1.3 * s + bobbing + Math.sin(gal) * 0.08 * s, -1.62 * s, -0.82 * s + bobbing);
    c.stroke();

    /* 몸통 */
    c.fillStyle = coat;
    c.beginPath(); c.ellipse(0, -1.26 * s + bobbing, 1.04 * s, 0.47 * s, -0.04, 0, Math.PI * 2); c.fill();
    /* 목과 머리 */
    c.beginPath();
    c.moveTo(0.62 * s, -1.48 * s + bobbing);
    c.lineTo(1.02 * s, -2.02 * s + bobbing);
    c.lineTo(1.34 * s, -1.92 * s + bobbing);
    c.lineTo(0.9 * s, -1.22 * s + bobbing);
    c.closePath(); c.fill();
    c.beginPath(); c.ellipse(1.42 * s, -2.02 * s + bobbing, 0.28 * s, 0.18 * s, 0.28, 0, Math.PI * 2); c.fill();
    /* 귀 */
    c.beginPath(); c.moveTo(1.22 * s, -2.16 * s + bobbing); c.lineTo(1.28 * s, -2.36 * s + bobbing); c.lineTo(1.4 * s, -2.16 * s + bobbing); c.closePath(); c.fill();

    /* 기수 — 실크 */
    var jx = 0.02 * s, jy = -1.92 * s + bobbing;
    c.fillStyle = silk.body;
    c.beginPath(); c.ellipse(jx, jy, 0.30 * s, 0.38 * s, 0.32, 0, Math.PI * 2); c.fill();
    /* 기수 팔 (소매) */
    c.strokeStyle = silk.sleeve; c.lineWidth = Math.max(1.2, 0.14 * s);
    c.beginPath(); c.moveTo(jx + 0.12 * s, jy - 0.12 * s); c.lineTo(0.64 * s, -2.02 * s + bobbing); c.stroke();
    /* 머리 · 모자 */
    c.fillStyle = '#F1C9A5';
    c.beginPath(); c.arc(0.36 * s, -2.36 * s + bobbing, 0.14 * s, 0, Math.PI * 2); c.fill();
    c.fillStyle = silk.cap;
    c.beginPath(); c.arc(0.36 * s, -2.44 * s + bobbing, 0.17 * s, Math.PI * 0.95, Math.PI * 2.05); c.fill();

    /* 안장천 (마번) */
    var scW = 0.46 * s, scH = 0.42 * s;
    rr(-0.62 * s, -1.58 * s + bobbing, scW, scH, 0.08 * s, true, '#FFFFFF');
    c.fillStyle = silk.body;
    c.font = '900 ' + Math.max(5, 0.30 * s) + 'px "Pretendard Variable", Pretendard, sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(String(e.no), -0.62 * s + scW / 2, -1.58 * s + bobbing + scH * 0.52);

    /* 머리 위 마번 방울 */
    var by = -2.98 * s + bobbing;
    c.fillStyle = silk.body;
    c.beginPath(); c.arc(0, by, 0.48 * s, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#FFFFFF'; c.lineWidth = Math.max(1, 0.08 * s); c.stroke();
    c.fillStyle = '#FFFFFF';
    c.font = '900 ' + Math.max(6, 0.58 * s) + 'px "Pretendard Variable", Pretendard, sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(String(e.no), 0, by + 0.03 * s);

    if (highlight) {
      c.strokeStyle = highlight; c.lineWidth = Math.max(1.5, 0.12 * s);
      c.beginPath(); c.arc(0, by, 0.62 * s, 0, Math.PI * 2); c.stroke();
    }
    c.restore();
  }

  function rr(x, y, w, h, r, fill, fillColor) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fillColor; ctx.fill(); }
  }

  function drawCanvas(time) {
    var W = state.cw, H = state.ch;
    if (!W || !H) return;
    var c = state.camCur;
    if (!c) return;
    var cam = makeCam(c, W, H);
    var pal = palette();
    ctx.clearRect(0, 0, W, H);

    drawSkyAndGround(cam, pal, W, H);
    drawGrandstand(cam, pal);
    drawInfield(cam, pal);
    drawTrack(cam, pal);

    var items = [];
    drawScoreboardItem(cam, pal, items);
    drawTreeItems(cam, pal, items);
    drawFenceItems(cam, pal, items);
    drawArchItems(cam, pal, items);
    drawGateItems(cam, pal, items);

    /* 경주마 엔트리 */
    var F = state.field;
    for (var k = 0; k < F.length; k++) {
      (function (e) {
        var sim = e.sim;
        var sDraw = 0, gal = 0, moving = false;
        if (state.phase === 'betting' || !sim) { sDraw = 0; gal = 0; }
        else if (sim.finished) { sDraw = 1 + sim.runout; gal = sim.gallop; }
        else { sDraw = sim.pos; gal = sim.gallop; moving = true; }
        var off = laneOff(e.no);
        var pt = pathPoint(sDraw, off);
        var g = project(cam, pt.x, 0, pt.z);
        if (!g) return;
        var pt2 = pathPoint(sDraw + 0.004, off);
        var g2 = project(cam, pt2.x, 0, pt2.z);
        var flip = g2 ? (g2.x < g.x) : false;
        var unit = clamp(g.s * 4.0, 2.4, 80);
        var isMine = state.selected.indexOf(e.idx) >= 0;
        items.push({
          z: g.cz,
          draw: function () {
            drawHorseSprite(ctx, g.x, g.y, unit, e, gal, flip, isMine ? (pal.dark ? '#FFE7A3' : '#FFF3C4') : null);
          }
        });
      })(F[k]);
    }

    items.sort(function (a, b) { return b.z - a.z; });
    for (var i = 0; i < items.length; i++) items[i].draw();

    /* 아래쪽 가장자리 은은한 비네트 */
    var vg = ctx.createLinearGradient(0, H * 0.66, 0, H);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, pal.vignette);
    ctx.fillStyle = vg; ctx.fillRect(0, H * 0.66, W, H * 0.34);

    /* 상단 좌측 미니 라벨 (캔버스 안) */
    ctx.fillStyle = pal.dark ? 'rgba(12,18,32,.66)' : 'rgba(20,16,10,.60)';
    rr(10, 10, 118, 24, 8, true);
    ctx.fillStyle = '#F6F1E4';
    ctx.font = '800 12px "Pretendard Variable", Pretendard, sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('제' + state.raceNo + '경주 · ' + state.field.length + '두', 20, 22.5);
  }

  function firePhotoFlash() {
    if (!$photoFlash) return;
    $photoFlash.classList.remove('go');
    void $photoFlash.offsetWidth;
    $photoFlash.classList.add('go');
    setTimeout(function () { $photoFlash.classList.remove('go'); }, 520);
  }

  /* ============================================================
     결승선 도착 플래시(1·2·3착) — 본 경주 · 느린 판정 모두 3번
     도착 간격이 너무 좁아도 최소 FLASH_GAP_MS 간격으로 밀어 세 번의 번쩍임이 또렷이 보이게
  ============================================================ */
  var FLASH_GAP_MS = 220;
  var finishFlashNextAt = 0, finishFlashTimers = [];
  function resetFinishFlashQueue() {
    finishFlashNextAt = 0;
    for (var i = 0; i < finishFlashTimers.length; i++) clearTimeout(finishFlashTimers[i]);
    finishFlashTimers.length = 0;
  }
  /* 본 경주 2·3착 도착 — 쏘고 싶은 시각이 지겨 있으면 FLASH_GAP_MS 뒤로 미룬다 */
  function queueFinishFlash(power) {
    var now = performance.now();
    var at = Math.max(now, finishFlashNextAt);
    finishFlashNextAt = at + FLASH_GAP_MS;
    var delay = at - now;
    if (delay < 10) { firePhotoFlash(); SFX.shutter(power); return; }
    var id = setTimeout(function () {
      firePhotoFlash(); SFX.shutter(power);
      var ix = finishFlashTimers.indexOf(id); if (ix >= 0) finishFlashTimers.splice(ix, 1);
    }, delay);
    finishFlashTimers.push(id);
  }
  function finishFlashPending() { return finishFlashTimers.length > 0; }

  /* ============================================================
     결승선 SLOW 리플레이 + 프리즈 여운 (약 6.6초)
  ============================================================ */
  function buildReplay() {
    var F = state.field, r = state.results;
    var podium = r.podiumIdx;
    var times = F.map(function (e) { return e.sim.finished ? e.sim.finishTime : Infinity; });
    var tFirst = times[podium[0]];
    if (!isFinite(tFirst)) tFirst = state.simT;
    var tThird = times[podium[2]];
    if (!isFinite(tThird)) tThird = tFirst + 0.45;
    var frames = state.replayFrames || [];
    var lastT = frames.length ? frames[frames.length - 1].t : state.simT;
    /* 1착 통과 직전 ~ 3착 통과 직후까지: 1·2·3착이 모두 결승선을 통과하는 구간을 약 4.2초 슬로우로 → 3착 후 프리즈 */
    var diff = Math.max(0, tThird - tFirst);
    var before = clamp(diff + 0.42, 0.55, 0.95);
    var tStart = Math.max(0, tFirst - before);
    var tEnd = Math.min(lastT, tThird + 0.10);
    if (tEnd - tStart < 0.4) tEnd = Math.min(lastT, tStart + 0.6);
    var win = Math.max(0.3, tEnd - tStart);
    var durReal = 4.2;
    state.replay = {
      tStart: tStart, tEnd: tEnd, speed: win / durReal, durReal: durReal,
      times: times, podium: podium.slice(), order: r.order.slice()
    };
    state.finalSim = F.map(function (e) {
      return { pos: e.sim.pos, gallop: e.sim.gallop, finished: e.sim.finished, finishTime: e.sim.finishTime, runout: e.sim.runout };
    });
  }

  function openReplayUi() {
    if ($replayUi) $replayUi.hidden = false;
    if ($replayPodium) $replayPodium.innerHTML = '';
    if ($replayFlash) $replayFlash.classList.remove('go', 'soft');
    if ($rpOfficial) $rpOfficial.hidden = true;
    if ($rpBadge) $rpBadge.innerHTML = '<i class="rp-dot" aria-hidden="true"></i>SLOW · 결승 판정';
    state.rpShown = 0;
    state.rpFlash = [false, false, false];
    state.lastReplayFlashAt = 0;
    state.replayPaused = false;
    state.replayFrozen = false;
    state.freezeT = 0;
    state.freezeStep = 0;
  }

  function closeReplayUi() {
    if ($replayUi) $replayUi.hidden = true;
    if ($replayPodium) $replayPodium.innerHTML = '';
    if ($replayFlash) $replayFlash.classList.remove('go', 'soft');
    if ($rpOfficial) $rpOfficial.hidden = true;
  }

  function findReplayIndex(t) {
    var fr = state.replayFrames; if (!fr || !fr.length) return 0;
    var i = state._rpi || 0;
    if (i > fr.length - 1) i = fr.length - 1;
    while (i < fr.length - 2 && fr[i + 1].t <= t) i++;
    while (i > 0 && fr[i].t > t) i--;
    state._rpi = i;
    return i;
  }

  function applyReplayFrame(t) {
    var fr = state.replayFrames; if (!fr || !fr.length) return;
    var i = findReplayIndex(t);
    var a = fr[i], b = fr[Math.min(fr.length - 1, i + 1)];
    var k = b.t > a.t ? clamp((t - a.t) / (b.t - a.t), 0, 1) : 1;
    var F = state.field;
    for (var j = 0; j < F.length; j++) {
      var da = a.d[j], db = b.d[j];
      var sim = F[j].sim;
      sim.pos = da[0] + (db[0] - da[0]) * k;
      sim.gallop = da[1] + (db[1] - da[1]) * k;
      sim.finished = !!da[2];
      sim.runout = da[3] + (db[3] - da[3]) * k;
    }
  }

  function fireReplayFlash(power) {
    if (!$replayFlash) return;
    $replayFlash.classList.remove('go', 'soft', 'mid', 'strong');
    void $replayFlash.offsetWidth;
    $replayFlash.classList.add('go');
    if (power < 0.99) {
      if (power >= 0.78) $replayFlash.classList.add('strong');   /* 2·3착 — 뚜렷하게 */
      else if (power >= 0.45) $replayFlash.classList.add('mid');
      else $replayFlash.classList.add('soft');
    }
  }

  /* ------------------------------------------------------------
     결승선 프리즈(정지) + 여운 연출
     통과 순간 플래시 → 약 3.0초 정지 → 플래시·비네트 서서히 소멸 →
     1·2·3착 링/배지 차례로 등장 → ✓ 공식 결과 확정 → 결과 오버레이
  ------------------------------------------------------------ */
  var FREEZE_DUR = 3.0;
  /* 1·2·3착 플래시 최소 간격(초) — 도착 간격이 좁아도 3번의 번쩍임이 또렷이 보이게 */
  var REVEAL_GAP = 0.25;
  var REVEAL_GAP_MS = 250;

  function addPodiumRow(k) {
    var rp = state.replay; if (!rp) return;
    var idx = rp.podium[k]; if (idx == null) return;
    var e = state.field[idx];
    if (!$replayPodium) return;
    var row = document.createElement('div');
    row.className = 'rp-prow place-' + (k + 1);
    row.innerHTML = '<em>' + (k + 1) + '착</em><i style="' + silkVar(e) + '">' + e.no + '</i><b>' + e.horse.name + '</b>';
    $replayPodium.appendChild(row);
  }

  function revealPlace(k, power) {
    if (state.rpFlash[k]) return;
    state.rpFlash[k] = true;
    addPodiumRow(k);
    /* 카메라 플래시 · 셔터음 — 1착 통과 정각에 선명하게, 2·3착은 가볍게 */
    fireReplayFlash(power);
    SFX.shutter(power);
  }

  function enterFreeze() {
    state.replayFrozen = true;
    state.freezeT = 0;
    state.freezeStep = 1;
    state.freezeBurst = (state.freezeBurst || 0) + 1;
    /* 안전장치: 혹시 아직 안 터진 착순이 있으면 이 프레임에서 확정한다(결승선 고정 카메라라 3두 모두 화면 안) */
    for (var k = 0; k < 3; k++) {
      if (state.replay.podium[k] != null && !state.rpFlash[k]) revealPlace(k, k === 0 ? 1 : (k === 1 ? 0.9 : 0.86));
    }
  }

  function showOfficialBadge() {
    if ($rpOfficial) $rpOfficial.hidden = false;
    if ($rpBadge) $rpBadge.innerHTML = '<i class="rp-dot" aria-hidden="true"></i>SLOW · 결승 판정';
    state.freezeBurst = (state.freezeBurst || 0) + 1;   /* 공식 확정 순간 2차 플래시 */
  }

  function stepFreeze(dt) {
    state.freezeT += dt;
    var ft = state.freezeT;
    /* 1·2·3착 플래시·셔터는 각 말이 실제로 결승선을 통과하는 순간(슬로우 구간)에 이미 3번 터졌다.
       프리즈에서는 세 말이 모두 프레임 안에선 채로 잠시 여운 → ✓ 공식 결과 확정 → 결과 */
    if (state.freezeStep < 2 && ft >= 0.45) { state.freezeStep = 2; showOfficialBadge(); }
    if (ft >= FREEZE_DUR) finishReplay();
  }

  function updateReplayPodiumDom(t) {
    var rp = state.replay; if (!rp) return;
    var now = performance.now();
    /* 1착 → 2착 → 3착: 각 말이 결승선을 실제로 통과하는 순간에만 플래시·셔터 + 착순 칩 등장 (빈 화면 플래시 0) */
    for (var k = 0; k < 3; k++) {
      var idx = rp.podium[k];
      if (idx == null || state.rpFlash[k]) continue;
      var ft = rp.times[idx];
      if (!isFinite(ft) || t < ft - 0.002) continue;
      if (k > 0 && now - (state.lastReplayFlashAt || 0) < REVEAL_GAP_MS) continue;   /* 실시간 최소 간격 */
      revealPlace(k, k === 0 ? 1 : (k === 1 ? 0.90 : 0.86));
      state.lastReplayFlashAt = now;
    }
  }

  function stepReplay(dt) {
    var rp = state.replay;
    if (!rp) { finishReplay(); return; }
    if (state.replayFrozen) { stepFreeze(dt); return; }
    if (!state.replayPaused) state.replayT += dt;
    state.replaySimT = Math.min(rp.tEnd, rp.tStart + state.replayT * rp.speed);
    applyReplayFrame(state.replaySimT);
    updateReplayPodiumDom(state.replaySimT);
    if (state.replayFrozen) return;
    /* 1·2·3착 통과·플래시가 모두 끝나고 tEnd(3착 통과 직후)에 도달하면 그 프레임에서 프리즈 */
    if (state.replayT >= rp.durReal && state.rpFlash[2]) enterFreeze();
  }

  function finishReplay() {
    if (state.phase !== 'replay') return;
    var F = state.field;
    if (state.finalSim) {
      F.forEach(function (e, j) {
        var s = state.finalSim[j]; if (!s) return;
        e.sim.pos = s.pos; e.sim.gallop = s.gallop; e.sim.finished = s.finished; e.sim.finishTime = s.finishTime; e.sim.runout = s.runout;
      });
    }
    state.phase = 'result';
    state.replayPaused = false;
    state.replayFrozen = false;
    closeReplayUi();
    var withSound = !state.resultShown;
    state.resultShown = true;
    showResults(withSound);
  }

  function showResults(withSound) {
    var r = state.results; if (!r) return;
    renderHeadPhase();
    updatePhaseControls();
    renderBoard();
    $balance.textContent = fmt(state.balance);
    updateRankChips(r.order, 'final');
    renderStageResult();
    if (withSound) {
      if (state.bet) { if (state.bet.won) SFX.win(); else SFX.lose(); }
      else if (AUDIO) AUDIO.result('none');
    } else if (AUDIO && AUDIO.settleResult) {
      /* 결승 리플레이를 다시 본 뒤 결과 화면 — 멘트 없이도 같은 꼬리 시간 뒤 무음 정리 */
      try { AUDIO.settleResult(0.5); } catch (e) {}
    }
  }

  function replayAgain() {
    if (state.phase !== 'result' || !state.replay) return;
    SFX.click();
    if (AUDIO) AUDIO.replayStart();
    state.phase = 'replay';
    state.replayT = 0;
    state._rpi = 0;
    state.replaySimT = state.replay.tStart;
    $stageResult.hidden = true;
    applyReplayFrame(state.replay.tStart);
    openReplayUi();
    renderHeadPhase();
    updatePhaseControls();
  }

  /* ============================================================
     v3 디렉터 컨트롤 — 3D 카메라 4벌 · 주간/야간 · 해설 ON/OFF
  ============================================================ */
  function applyCamUI() {
    if (!$camChips) return;
    $$('.sd-chip', $camChips).forEach(function (b) {
      var on = b.dataset.cam === state.camMode;
      b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  function applyLightUI() {
    if (!$lightToggle) return;
    $$('.sd-chip', $lightToggle).forEach(function (b) {
      var on = b.dataset.light === state.lighting;
      b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    if ($envBadge) {
      var night = state.lighting === 'night';
      $envBadge.innerHTML = night ? '🌙 야간' : '☀️ 주간';
      $envBadge.classList.toggle('night', night);
    }
  }
  function applyCommentaryUI() {
    if (!$commentaryBtn) return;
    var spk = (state.raceNo % 2 === 1) ? '남' : '여';
    $commentaryBtn.classList.toggle('active', state.commentary);
    $commentaryBtn.classList.toggle('off', !state.commentary);
    $commentaryBtn.setAttribute('aria-pressed', state.commentary ? 'true' : 'false');
    $commentaryBtn.innerHTML = state.commentary
      ? '<span aria-hidden="true">🎙</span> <span class="cm-full">해설 ON · ' + spk + '</span><span class="cm-short">' + spk + '</span>'
      : '<span aria-hidden="true">🎙</span> <span class="cm-full">해설 OFF</span><span class="cm-short">OFF</span>';
    $commentaryBtn.title = state.commentary ? ('해설 ON · ' + (spk === '남' ? '남자 해설자 (홀수 경주)' : '여자 해설자 (짝수 경주)')) : '해설 OFF';
  }
  function setCamMode(m) {
    if (['auto', 'full', 'corner', 'straight'].indexOf(m) < 0) return;
    state.camMode = m;
    SFX.click();
    applyCamUI();
  }
  function setLighting(m) {
    if (m !== 'day' && m !== 'night') return;
    state.lighting = m; state.lightOverride = m;
    SFX.click();
    applyLightUI();
  }
  function toggleCommentary(force) {
    state.commentary = force == null ? !state.commentary : !!force;
    try { localStorage.setItem('redma_cup_commentary', state.commentary ? 'on' : 'off'); } catch (e) {}
    if (AUDIO) AUDIO.setCommentary(state.commentary);
    SFX.click();
    applyCommentaryUI();
  }
  if ($camChips) $camChips.addEventListener('click', function (ev) {
    var b = ev.target.closest('.sd-chip');
    if (b) setCamMode(b.dataset.cam);
  });
  if ($lightToggle) $lightToggle.addEventListener('click', function (ev) {
    var b = ev.target.closest('.sd-chip');
    if (b) setLighting(b.dataset.light);
  });
  if ($commentaryBtn) $commentaryBtn.addEventListener('click', function () { toggleCommentary(); });
  if ($trackBadge) $trackBadge.addEventListener('click', function () {
    if (trackThemeLocked()) { applyTrackThemeUI(); return; }
    SFX.click();
    setTrackTheme(nextTrackTheme(state.trackTheme));
  });

  /* ⛶ 경주 화면 최대화 — requestFullscreen 지원 시 네이티브 전체화면, 미지원/거부(iOS Safari 등) 시 CSS fixed 폴백
     v64: PC(넓은 화면)에서는 최대화 금지 — 최대화하면 화면이 깨져서 쓸 이유가 없다. 버튼을 CSS로 숨김(#fsBtn) + 클릭/함수 호출도 무효.
     모바일(≤980px, 상하 탭 레이아웃 · 레드겜 허브 모바일 ≤900px 전체 창)에서는 기존 그대로 노출·동작. */
  var $fsBtn = $('#fsBtn'), $stageCard = $('#stageCard');
  function fsPcViewport() {
    /* 임베드(iframe)면 상위 페이지 폭 기준(허브 PC 는 >900px), 단독 페이지면 게임 PC 레이아웃 기준(≥981px) */
    var w = window.innerWidth;
    var embedded = false;
    try { embedded = (window.top && window.top !== window && typeof window.top.innerWidth === 'number'); } catch (e) { embedded = false; }
    if (embedded) { try { w = window.top.innerWidth; } catch (e) {} }
    return embedded ? (w > 900) : (w >= 981);
  }
  function fsAllowedHere() { return !fsPcViewport(); }
  function syncFsVisibility() {
    var pc = fsPcViewport();
    try { document.documentElement.classList.toggle('pc-no-fs', pc); } catch (e) {}
    if (pc && isFsActive()) exitFsAll();
  }
  function isFsActive() {
    return !!(document.fullscreenElement === $stageCard || document.webkitFullscreenElement === $stageCard || ($stageCard && $stageCard.classList.contains('is-fs')));
  }
  function syncFsBtn() {
    var on = isFsActive();
    if ($fsBtn) {
      $fsBtn.innerHTML = on ? '<span class="fs-ico" aria-hidden="true">⤢</span> <span class="fs-txt">축소</span>' : '<span class="fs-ico" aria-hidden="true">⛶</span> <span class="fs-txt">최대화</span>';
      $fsBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      $fsBtn.setAttribute('aria-label', on ? '경주 화면 축소' : '경주 화면 최대화');
      $fsBtn.title = on ? '경주 화면 축소 (ESC)' : '경주 화면 최대화';
    }
    document.documentElement.classList.toggle('fs-lock', on);
  }
  function afterFsResize() {
    if (requestAnimationFrame) requestAnimationFrame(function () { resizeCanvas(); });
    setTimeout(resizeCanvas, 60);
    setTimeout(resizeCanvas, 220);
  }
  function enterCssFs() { if ($stageCard) $stageCard.classList.add('is-fs'); afterFsResize(); syncFsBtn(); }
  function exitFsAll() {
    if ($stageCard) $stageCard.classList.remove('is-fs');
    if (document.fullscreenElement && document.exitFullscreen) { try { document.exitFullscreen(); } catch (e) {} }
    else if (document.webkitFullscreenElement && document.webkitExitFullscreen) { try { document.webkitExitFullscreen(); } catch (e) {} }
    afterFsResize(); syncFsBtn();
  }
  function enterFs() {
    if (!fsAllowedHere()) return;   /* v64: PC 에서는 최대화하지 않는다 */
    var el = $stageCard;
    if (!el) return;
    var rf = el.requestFullscreen || el.webkitRequestFullscreen;
    if (rf && (document.fullscreenEnabled !== false)) {
      try {
        var pr = rf.call(el);
        if (pr && pr.then) {
          pr.then(function () { afterFsResize(); syncFsBtn(); }).catch(function () { enterCssFs(); });
        } else { afterFsResize(); syncFsBtn(); }
        return;
      } catch (e) {}
    }
    enterCssFs();
  }
  function toggleFs() {
    if (!fsAllowedHere()) { syncFsVisibility(); return; }   /* v64: PC 에서는 최대화 버튼·호출 무효 */
    SFX.click();
    if (isFsActive()) exitFsAll(); else enterFs();
  }
  if ($fsBtn) $fsBtn.addEventListener('click', toggleFs);
  document.addEventListener('fullscreenchange', function () { afterFsResize(); syncFsBtn(); });
  document.addEventListener('webkitfullscreenchange', function () { afterFsResize(); syncFsBtn(); });
  document.addEventListener('keydown', function (ev) {
    if ((ev.key === 'Escape' || ev.key === 'Esc') && isFsActive()) { ev.preventDefault(); exitFsAll(); }
  });
  window.addEventListener('resize', function () { syncFsVisibility(); afterFsResize(); });
  try {
    if (window.top && window.top !== window && window.top.addEventListener) {
      window.top.addEventListener('resize', function () { try { syncFsVisibility(); } catch (e) {} });
    }
  } catch (e) {}
  syncFsVisibility();
  syncFsBtn();

  /* 해설 자막 바 — 지금 나오는 호명(말번호+기수명)을 화면에 그대로 표시 */
  var _lastSub = '', _lastSubSpk = '';
  function updateCmtSub() {
    if (!$cmtSub || !$cmtSubTxt) return;
    var t = (AUDIO && AUDIO.nowText && state.commentary) ? AUDIO.nowText() : null;
    var hide = !t || state.phase === 'betting' || state.phase === 'opening';
    if ($cmtSub.hidden !== hide) $cmtSub.hidden = hide;
    /* v5: 예시장에서도 해설 자막 표시 — 소개 카드·시계와 겹치지 않게 위로 올림 */
    var pb = state.phase === 'paddock' ? (window.innerWidth <= 980 ? '94px' : '80px') : '';
    if ($cmtSub.style.bottom !== pb) $cmtSub.style.bottom = pb;
    if (hide) return;
    if (t.text !== _lastSub) { _lastSub = t.text; $cmtSubTxt.textContent = t.text; }
    if (t.speaker !== _lastSubSpk) { _lastSubSpk = t.speaker; $cmtSub.dataset.spk = t.speaker; }
  }

  /* 캔버스 위 CAM 태그 — 3D 디렉터가 알려준 현재 컷 이름 + 카메라 세트 */
  var _lastCamTag = '';
  var CAM_SET_NAME = ['① TV 중계', '① TV 중계', '① TV 중계', '① TV 중계'];   /* v4.7 — 모든 경주 자동 모드가 다각도 중계 일정표를 쓰므로 세트 라벨 통일 */
  function updateCamTag() {
    if (!$camTag || !$camTagTxt) return;
    var hide = (state.phase === 'opening' || state.phase === 'paddock' || state.phase === 'replay' || state.phase === 'result');
    if ($camTag.hidden !== hide) $camTag.hidden = hide;
    if (hide || !T3D || !T3D.cameraName) return;
    var nm = T3D.cameraName() || '';
    var setIdx = (state.raceNo - 1) % 4;
    var setLbl = state.camMode === 'auto' ? CAM_SET_NAME[setIdx]
      : state.camMode === 'full' ? '전체 조망' : state.camMode === 'corner' ? '코너 밀착' : '직선 줌';
    var txt = nm ? ('CAM · ' + nm + '  |  ' + setLbl) : setLbl;
    if (txt !== _lastCamTag) { _lastCamTag = txt; $camTagTxt.textContent = txt; }
  }

  /* ============================================================
     메인 루프
  ============================================================ */
  function loop(now) {
    var elapsed = Math.max(0.001, (now - state.lastFrame) / 1000 || 0.016);
    var rawDt = Math.min(0.25, elapsed);
    var dt = Math.min(0.05, rawDt);
    state.frameMs = state.frameMs ? (state.frameMs * 0.8 + Math.min(elapsed * 1000, 200) * 0.2) : 16.7;
    state.lastFrame = now;
    state.raf = requestAnimationFrame(loop);
    /* v5 출발 시나리오 — t = LAUNCH 순간에 탕!·게이트 열림·주행 시작·"경기 시작되었습니다!" 동시 발동
       v53: 앞당겨 발사하지 않고 예약 시각(tLaunchPerf)에 도달한 첫 프레임에서 발사한다
            (탕! 소리·게이트 양개 + 말 출발이 ±50ms 안에서 같은 순간에 시작되도록) */
    if (state.phase === 'gate' && state.gateSeq && state.gateSeq.armed && !state.gateSeq.launched && now >= state.gateSeq.tLaunchPerf) launchRaceNow();
    if (state.phase === 'paddock') state.paddockElapsed = Math.max(0, (Date.now() - state.paddockStart) / 1000);
    if (state.phase === 'racing') stepSimulation(dt);
    else if (state.phase === 'replay') stepReplay(Math.min(0.6, elapsed));
    if (T3D) {
      state._manual = false;
      try { T3D.update(dt, now / 1000, state); state._t3derr = null; } catch (e) { state._t3derr = String(e && e.stack || e); }
      updateCamTag();
      updateCmtSub();
      return;
    }
    updateCam(dt, false);
    drawCanvas(now / 1000);
    updateCmtSub();
  }

  /* ============================================================
     이벤트 바인딩
  ============================================================ */
  $betTypes.addEventListener('click', function (ev) {
    var b = ev.target.closest('.bt-btn');
    if (b) setBetType(b.dataset.betType);
  });
  $horseGrid.addEventListener('click', function (ev) {
    var b = ev.target.closest('.horse-card');
    if (b) toggleHorse(Number(b.dataset.idx));
  });
  $analysisList.addEventListener('click', function (ev) {
    var b = ev.target.closest('.an-item');
    if (!b) return;
    if (state.phase !== 'betting') return;
    if (state.bet) { toast('예측 등록 후에는 마번을 바꿀 수 없습니다.', true); SFX.err(); return; }
    toggleHorse(Number(b.dataset.idx));
  });
  $('#amtQuick').addEventListener('click', function (ev) {
    var b = ev.target.closest('button');
    if (!b) return;
    SFX.click();
    setAmount(b.dataset.amt === 'all' ? 'all' : Number(b.dataset.amt));
  });
  if ($refillBtn) $refillBtn.addEventListener('click', function (ev) {
    ev.stopPropagation();
    doRefill();
  });
  $amountInput.addEventListener('input', function () {
    if (state.phase !== 'betting' || state.bet) return;
    var v = Math.floor(Number($amountInput.value) || 0);
    if (v > state.balance) { v = state.balance; $amountInput.value = v; }
    state.amount = v;
    renderBetPreview();
  });
  $amountInput.addEventListener('blur', function () {
    if (state.phase !== 'betting' || state.bet) return;
    var v = Math.floor((Number($amountInput.value) || 0) / MIN_BET) * MIN_BET;
    if (v < MIN_BET) v = Math.min(MIN_BET, state.balance);
    if (v > state.balance) v = state.balance;
    $amountInput.value = v; state.amount = v;
    renderBetPreview();
  });
  $registerBtn.addEventListener('click', registerBet);
  if ($startNowBtn) $startNowBtn.addEventListener('click', function () { testStartNow(); });   /* v64: ⚡ 테스트 출발 버튼 제거(정식 화면 0개) — 요소가 없으면 무시 */
  if ($pdkSkipBtn) $pdkSkipBtn.addEventListener('click', function () { SFX.click(); enterBettingFromPaddock(); });
  if ($replaySkipBtn) $replaySkipBtn.addEventListener('click', function () { SFX.click(); finishReplay(); });
  if ($opSkipBtn) $opSkipBtn.addEventListener('click', function () { skipOpening(); });
  if ($opVideo) {
    $opVideo.addEventListener('playing', onOpeningVideoPlaying);
    $opVideo.addEventListener('ended', function () { if (op.active && op.stage === 'intro') showOpeningTitle(); });
  }

  /* 모바일 탭 */
  var $mobileTabs = $('#mobileTabs');
  function setMobileTab(tab) {
    $mobileTabs.querySelectorAll('.mt-btn').forEach(function (b) {
      var on = b.dataset.mtab === tab;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    document.body.dataset.mtab = tab;
    $$('.m-panel').forEach(function (p) { p.classList.toggle('m-active', p.dataset.mpanel === tab); });
  }
  $mobileTabs.addEventListener('click', function (ev) {
    var b = ev.target.closest('.mt-btn');
    if (b) { SFX.click(); setMobileTab(b.dataset.mtab); }
  });

  /* 크기 · 테마 변화 */
  if (window.ResizeObserver) {
    var ro = new ResizeObserver(function () { resizeCanvas(); });
    ro.observe($('#canvasWrap'));
  }
  window.addEventListener('resize', function () { resizeCanvas(); });
  var themeObs = new MutationObserver(function () { /* 다음 프레임에 팔레트 자동 반영 */ });
  themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  /* ============================================================
     ⏰ 대회 시간 고정 운영 엔진 (2026-12-31)
     · 모든 화면이 같은 설정값 하나를 읽어 같은 경주 번호·같은 카운트다운으로 진행한다.
  ============================================================ */
  function schedPad2(n){ return (n < 10 ? '0' : '') + n; }
  function schedFmtDate(date){ var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || ''); return m ? (Number(m[2]) + '월 ' + Number(m[3]) + '일') : String(date || ''); }
  function schedClock(ms){
    ms = Math.max(0, ms); var s = Math.ceil(ms / 1000);
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
    return h > 0 ? (h + ':' + schedPad2(m) + ':' + schedPad2(ss)) : (schedPad2(m) + ':' + schedPad2(ss));
  }
  function schedNorm(raw){
    if (!raw || typeof raw !== 'object') return null;
    var date = String(raw.date || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
    var m = /^(\d{1,2}):(\d{2})/.exec(String(raw.startTime || ''));
    if (!m) return null;
    var st = schedPad2(Math.min(23, Math.max(0, Number(m[1])))) + ':' + schedPad2(Math.min(59, Math.max(0, Number(m[2]))));
    var startMs = Date.parse(date + 'T' + st + ':00+09:00');
    if (!isFinite(startMs)) return null;
    var rc = Math.round(Number(raw.raceCount)); if (!(rc >= 1)) rc = 1; if (rc > 30) rc = 30;
    var iv = Math.round(Number(raw.intervalMin)); if (!(iv >= 2)) iv = 2; if (iv > 60) iv = 60;
    var ivMs = iv * 60000;
    var lead = Math.min(SCHED_LEAD_MS, Math.floor(ivMs * 0.4));
    return { enabled: raw.enabled === true, date: date, startTime: st, raceCount: rc, intervalMin: iv, startMs: startMs, intervalMs: ivMs, leadMs: lead, updatedAt: String(raw.updatedAt || '') };
  }
  function schedSig(c){ return [c.enabled ? '1' : '0', c.date, c.startTime, c.raceCount, c.intervalMin].join('|'); }
  function schedEventEndMs(c){ return c.startMs + c.raceCount * c.intervalMs; }
  function schedRoundStartMs(c, raceNo){ return c.startMs + (raceNo - 1) * c.intervalMs; }
  function schedLaunchMs(c, raceNo){ return schedRoundStartMs(c, raceNo) + c.intervalMs - c.leadMs; }
  function schedInfo(now){
    var c = sched.cfg; if (!c) return null;
    if (now < c.startMs) return { kind: 'before', targetMs: c.startMs, msLeft: c.startMs - now };
    var endMs = schedEventEndMs(c);
    if (now >= endMs) return { kind: 'ended', targetMs: endMs, msLeft: 0 };
    var k = Math.floor((now - c.startMs) / c.intervalMs);
    if (k < 0) k = 0; if (k > c.raceCount - 1) k = c.raceCount - 1;
    var raceNo = k + 1;
    var roundStart = schedRoundStartMs(c, raceNo), roundEnd = roundStart + c.intervalMs;
    var launch = roundEnd - c.leadMs;
    var kind = (now < launch - SCHED_CUTOFF_MS) ? 'pre' : (now < launch ? 'final' : 'racing');
    return { kind: kind, raceNo: raceNo, roundStart: roundStart, roundEnd: roundEnd, launch: launch, msLeft: roundEnd - now, toLaunch: launch - now };
  }
  function schedReadLocal(){ try { return schedNorm(JSON.parse(localStorage.getItem(SCHED_LS_KEY) || 'null')); } catch (e) { return null; } }
  function schedReadParent(){
    try {
      var p = window.parent;
      if (p && p !== window && p.SUPA && p.SUPA.settings && p.SUPA.settings.redmacup) return schedNorm(p.SUPA.settings.redmacup);
    } catch (e) {}
    return null;
  }
  function schedFetchDb(cb){
    var done = false;
    function fin(v){ if (done) return; done = true; cb(v); }
    try {
      if (typeof fetch !== 'function') { fin(null); return; }
      fetch(SCHED_REST_URL, { headers: { apikey: SCHED_PUB_KEY, Authorization: 'Bearer ' + SCHED_PUB_KEY, Accept: 'application/json' }, cache: 'no-store' })
        .then(function (r) { if (!r || !r.ok) throw new Error('http ' + (r ? r.status : 0)); return r.json(); })
        .then(function (rows) {
          var raw = null;
          if (Array.isArray(rows)) {
            for (var i = 0; i < rows.length; i++) { if (rows[i] && rows[i].key === 'redmacup') { raw = rows[i].value; break; } }
            if (!raw && rows.length === 1 && rows[0] && !rows[0].key) raw = rows[0].value;
          } else if (rows && typeof rows === 'object' && rows.value) raw = rows.value;
          fin(schedNorm(raw));
        })
        .catch(function () { fin(null); });
    } catch (e) { fin(null); }
  }
  function schedResolve(cb){
    var par = schedReadParent(), local = schedReadLocal();
    if (par || local) { cb(par || local); return; }
    var done = false;
    function fin(v){ if (done) return; done = true; cb(v || local); }
    var to = setTimeout(function () { fin(null); }, 2000);
    schedFetchDb(function (v) { clearTimeout(to); fin(v); });
  }

  /* ---------- 대기 안내 오버레이 (style.css 무수정 — 인라인 스타일 DOM) ---------- */
  function schedOverlayEl(){
    if (sched.overlay) return sched.overlay;
    var el = document.createElement('div');
    el.id = 'rcSchedOverlay';
    el.setAttribute('role', 'alert');
    el.setAttribute('aria-live', 'polite');
    el.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:9990;display:none;align-items:center;justify-content:center;padding:20px 14px;background:rgba(7,10,18,.90);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);color:var(--ink);font-family:var(--font,inherit);box-sizing:border-box;';
    el.innerHTML = '<div style="width:min(94%,480px);text-align:center;border-radius:22px;padding:24px 20px 22px;background:var(--card,#141924);border:1px solid var(--accent-border,rgba(224,168,78,.6));box-shadow:0 24px 70px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.06);box-sizing:border-box;">' +
      '<div id="rcSovKicker" style="font-size:11.5px;font-weight:900;letter-spacing:.14em;color:var(--accent,#E0A84E);"></div>' +
      '<div id="rcSovIcon" aria-hidden="true" style="font-size:clamp(34px,9vw,46px);line-height:1;margin:8px 0 6px;">🏆</div>' +
      '<div id="rcSovRace" style="font-size:clamp(13px,3.4vw,15px);font-weight:800;color:var(--ink-2,#A6B1C2);"></div>' +
      '<div id="rcSovMsg" style="margin-top:6px;font-size:clamp(19px,5vw,24px);font-weight:900;letter-spacing:-.02em;line-height:1.3;word-break:keep-all;color:var(--ink,#EEF1F6);"></div>' +
      '<div id="rcSovTimeWrap" style="margin-top:14px;">' +
        '<div id="rcSovLabel" style="font-size:clamp(12px,3.2vw,13.5px);font-weight:800;color:var(--ink-2,#A6B1C2);"></div>' +
        '<div id="rcSovTime" style="margin-top:2px;font-size:clamp(38px,12vw,52px);font-weight:900;line-height:1.05;letter-spacing:-.02em;font-variant-numeric:tabular-nums;color:var(--accent-strong,#F3C677);"></div>' +
      '</div>' +
      '<div id="rcSovSub" style="margin-top:12px;font-size:clamp(12.5px,3.4vw,14px);font-weight:700;color:var(--ink-3,#8A96AB);line-height:1.55;word-break:keep-all;"></div>' +
    '</div>';
    document.body.appendChild(el);
    sched.overlay = el;
    return el;
  }
  function schedPositionOverlay(){
    var el = sched.overlay; if (!el) return;
    var top = 0, tb = document.querySelector('.topbar');
    if (tb) { try { var r = tb.getBoundingClientRect(); if (r && r.bottom > 0) top = Math.ceil(r.bottom); } catch (e) {} }
    el.style.top = top + 'px';
  }
  window.addEventListener('resize', function () { if (sched.overlayVisible) schedPositionOverlay(); });
  function schedShowOverlay(o){
    var el = schedOverlayEl(), c = sched.cfg;
    if (!sched.overlayVisible) {
      el.style.display = 'flex'; sched.overlayVisible = true;
      /* 대기 안내 중에는 뒤의 3D 렌더 루프를 멈춰 둔다 (경주 시작 시 다시 켜짐) */
      if (state.raf) { try { cancelAnimationFrame(state.raf); } catch (e) {} state.raf = null; }
    }
    /* v64: ⚡ 테스트 출발 버튼 제거 — 대회 시간 고정 대기 오버레이에도 버튼을 넣지 않는다 */
    sched.overlayMode = o.mode;
    schedPositionOverlay();
    var kicker = document.getElementById('rcSovKicker'), icon = document.getElementById('rcSovIcon');
    var raceEl = document.getElementById('rcSovRace'), msg = document.getElementById('rcSovMsg');
    var label = document.getElementById('rcSovLabel'), timeEl = document.getElementById('rcSovTime');
    var timeWrap = document.getElementById('rcSovTimeWrap'), sub = document.getElementById('rcSovSub');
    if (o.mode === 'before') {
      kicker.textContent = 'REDMA CUP · 대회 시작 전';
      icon.textContent = '🏆';
      raceEl.textContent = '레드마컵 경마대회';
      msg.textContent = '곧 대회가 시작됩니다';
      label.textContent = '대회 시작까지';
      timeEl.textContent = schedClock(o.msLeft);
      timeWrap.style.display = '';
      sub.textContent = schedFmtDate(c.date) + ' ' + c.startTime + ' 시작 · ' + c.raceCount + '경주 · ' + c.intervalMin + '분 간격';
    } else if (o.mode === 'racing') {
      var rn = o.raceNo || 1, isFinal = o.phaseNow === 'final';
      kicker.textContent = 'REDMA CUP · 제' + rn + '경주';
      icon.textContent = isFinal ? '🏁' : '🏇';
      raceEl.textContent = '제' + rn + '경주 / ' + c.raceCount + '경주' + (isFinal ? ' · 출발 준비 중' : ' · 경주 진행 중');
      msg.textContent = '경주 중입니다. 잠시만 기다려 주세요.';
      label.textContent = (rn < c.raceCount) ? ('제' + (rn + 1) + '경주 시작까지') : '대회 종료까지';
      timeEl.textContent = schedClock(o.msLeft);
      timeWrap.style.display = '';
      sub.textContent = isFinal ? '경주가 출발하면 다음 경주 시작 시각에 자동으로 입장합니다.' : '경주가 끝나고 다음 경주가 시작되면 자동으로 정상 입장합니다.';
    } else {
      kicker.textContent = 'REDMA CUP · 대회 종료';
      icon.textContent = '🏁';
      raceEl.textContent = '레드마컵 경마대회';
      msg.textContent = '오늘 대회가 종료되었습니다';
      label.textContent = ''; timeEl.textContent = '';
      timeWrap.style.display = 'none';
      sub.textContent = '다음 대회 일정이 등록되면 이 화면에서 자동으로 안내됩니다.';
    }
  }
  function schedHideOverlay(){
    if (!sched.overlayVisible) return;
    if (sched.overlay) sched.overlay.style.display = 'none';
    sched.overlayVisible = false; sched.overlayMode = '';
  /* v64: ⚡ 테스트 출발 버튼 제거 — 경주 머리(race-head)에 돌려놓을 버튼이 없다 */
  }

  /* ---------- 화면 문구(경주 수·일정 띠) — 고정 운영 중에만 바꾸고 종료 시 원복 ---------- */
  function schedApplyChrome(c){
    var line = document.querySelector('.rh-race-line span');
    var items = document.querySelectorAll('.info-strip .is-item');
    var last = (items && items.length) ? items[items.length - 1] : null;
    if (!schedOrigChrome) schedOrigChrome = { raceTxt: line ? line.textContent : null, infoHtml: last ? last.innerHTML : null };
    if (line) line.textContent = '/ ' + c.raceCount + '경주';
    if (last) last.innerHTML = '<b>' + schedFmtDate(c.date) + ' ' + c.startTime + '</b> 시작 · <b>' + c.raceCount + '경주</b> · <b>' + c.intervalMin + '분 간격</b>';
  }
  function schedRestoreChrome(){
    if (!schedOrigChrome) return;
    var line = document.querySelector('.rh-race-line span');
    var items = document.querySelectorAll('.info-strip .is-item');
    var last = (items && items.length) ? items[items.length - 1] : null;
    if (line && schedOrigChrome.raceTxt != null) line.textContent = schedOrigChrome.raceTxt;
    if (last && schedOrigChrome.infoHtml != null) last.innerHTML = schedOrigChrome.infoHtml;
  }

  function schedStopTimers(){
    if (sched.timer) { clearInterval(sched.timer); sched.timer = null; }
    if (sched.pollTimer) { clearInterval(sched.pollTimer); sched.pollTimer = null; }
  }
  /* 진행 중인 경주·오프닝·사운드를 즉시 멈추고 조용한 대기 상태로 되돌린다 */
  function schedTearDown(){
    stopCountdown();
    try { stopOpening(); } catch (e) {}
    try { if (state.gateSeq && state.gateSeq.launchTimer) clearTimeout(state.gateSeq.launchTimer); } catch (e) {}
    if (state.gateSeq) { state.gateSeq.armed = false; state.gateSeq.launched = true; state.gateSeq.launchTimer = null; }
    try { if (AUDIO && AUDIO.paddockStop) AUDIO.paddockStop(); } catch (e) {}
    try { if (AUDIO && AUDIO.stopAll) AUDIO.stopAll(); } catch (e) {}
    if ($pdkUi) $pdkUi.hidden = true;
    if ($startNowBtn) $startNowBtn.hidden = true;
    if ($stageResult) $stageResult.hidden = true;
    if ($replayUi) $replayUi.hidden = true;
    if ($stageFlash) $stageFlash.hidden = true;
    state.phase = 'betting';
    state.gateSeq = null;
    state.replay = null;
    state.leaderS = 0; state.simT = 0;
    _lastSub = ''; if ($cmtSub) $cmtSub.hidden = true;
  }
  function schedStartRound(rn, info){
    schedHideOverlay();
    sched.ranRace = rn;
    try { if (AUDIO && AUDIO.stopAll) AUDIO.stopAll(); } catch (e) {}
    if (!state.raf) { state.lastFrame = performance.now(); state.raf = requestAnimationFrame(loop); }
    setupRace(rn);          /* endsAt 은 setupRace 안에서 그 경주의 고정 출발 시각으로 맞춰진다 */
    if (rn > 1) { try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) {} }
  }
  function schedEnter(cfg){
    schedStopTimers();
    schedTearDown();
    sched.cfg = cfg;
    sched.sig = schedSig(cfg);
    sched.active = true;
    sched.ranRace = 0;
    sched.testBypass = false; sched.testBypassRace = 0;
    TOTAL_RACES = cfg.raceCount;
    schedApplyChrome(cfg);
    sched.timer = setInterval(schedTick, 250);
    sched.pollTimer = setInterval(schedPoll, 30000);
    schedTick();
  }
  function schedExitToFree(){
    schedStopTimers();
    schedTearDown();
    schedHideOverlay();
    sched.active = false; sched.cfg = null; sched.sig = 'off'; sched.ranRace = 0;
    sched.testBypass = false; sched.testBypassRace = 0;
    TOTAL_RACES = (META && META.totalRaces) || 10;
    schedRestoreChrome();
    if (!state.raf) { state.lastFrame = performance.now(); state.raf = requestAnimationFrame(loop); }
    setupRace(1);
  }
  function schedConsider(cfg){
    var want = (cfg && cfg.enabled) ? cfg : null;
    var sig = want ? schedSig(want) : 'off';
    if (sig === sched.sig) return;
    if (want) schedEnter(want);
    else if (sched.active) schedExitToFree();
  }
  function schedPoll(){
    var par = schedReadParent(), local = schedReadLocal();
    var c = schedNorm(par || local);
    if (c) schedConsider(c); else if (par === null && local === null && sched.active) schedConsider(null);
    if (!par && typeof fetch === 'function') {
      schedFetchDb(function (db) { if (db) schedConsider(db); });
    }
  }
  function schedTick(){
    if (!sched.active || !sched.cfg) return;
    var now = Date.now();
    var info = schedInfo(now);
    if (!info) return;
    sched.lastInfo = info;
    if (sched.testBypass) {
      /* ⚡ 테스트 출발로 우회 중 — 테스트 경주가 끝난 뒤 다음 라운드 준비 창(pre)이 열리면 정상 일정으로 복귀 */
      var backToSched = (state.phase === 'result' || state.phase === 'betting') && info.kind === 'pre' && info.raceNo >= (sched.testBypassRace || 1);
      if (!backToSched) return;
      sched.testBypass = false; sched.testBypassRace = 0;
    }
    if (info.kind === 'before') {
      if (sched.ranRace) { schedTearDown(); sched.ranRace = 0; }
      schedShowOverlay({ mode: 'before', msLeft: info.msLeft });
      return;
    }
    if (info.kind === 'ended') {
      if (sched.ranRace === sched.cfg.raceCount && (state.phase === 'result' || state.phase === 'replay')) {
        schedHideOverlay();
        return;   /* 마지막 경주를 끝까지 본 화면은 최종 결과를 그대로 보여 준다 */
      }
      if (sched.ranRace) { schedTearDown(); sched.ranRace = 0; }
      schedShowOverlay({ mode: 'ended' });
      return;
    }
    var rn = info.raceNo;
    if (sched.ranRace === rn) { schedHideOverlay(); return; }   /* 이 경주를 이미 시작한 화면 — 기존 흐름 그대로 */
    if (info.kind === 'pre') {
      /* 직전 경주의 질주·결승 판정이 아직 안 끝났으면 최대 6초까지 기다렸다가 다음 경주로 */
      if (sched.ranRace === rn - 1 && (state.phase === 'racing' || state.phase === 'replay') && (now - info.roundStart) < 6000) { schedHideOverlay(); return; }
      schedStartRound(rn, info);
      return;
    }
    /* 출발 15초 전 ~ 경주 종료 전 — 중간 입장자: 영상·해설을 틀지 않고 안내만 */
    schedTearDown();
    sched.ranRace = 0;
    schedShowOverlay({ mode: 'racing', raceNo: rn, phaseNow: info.kind, msLeft: info.msLeft });
  }
  function schedFreeStart(){
    sched.active = false; sched.sig = 'off';
    state.lastFrame = performance.now();
    if (!state.raf) state.raf = requestAnimationFrame(loop);
    setupRace(1);
  }
  function bootSchedule(){
    schedResolve(function (cfg) {
      if (cfg && cfg.enabled) { schedEnter(cfg); }
      else { schedFreeStart(); }
    });
  }

  /* ============================================================
     시작
  ============================================================ */
  function init() {
    try { if (localStorage.getItem('redma_cup_sound') === 'off') state.sound = false; } catch (e) {}
    try { if (localStorage.getItem('redma_cup_commentary') === 'off') state.commentary = false; } catch (e) {}
    applySound();
    applyCommentaryUI();
    if (AUDIO) { try { AUDIO.setCommentary(state.commentary); AUDIO.preload(); } catch (e) {} }
    resizeCanvas();
    setMobileTab('bet');
    bootSchedule();
  }

  init();

  /* 검증용 노출 (읽기 전용) */
  window.__redmacup = {
    state: state,
    /* ⏰ 대회 시간 고정 운영 상태 (검증용) */
    schedule: function () {
      var c = sched.cfg;
      return {
        active: sched.active, sig: sched.sig, ranRace: sched.ranRace, totalRaces: TOTAL_RACES, testBypass: sched.testBypass, testBypassRace: sched.testBypassRace,
        cfg: c ? { enabled: c.enabled, date: c.date, startTime: c.startTime, raceCount: c.raceCount, intervalMin: c.intervalMin, startMs: c.startMs, intervalMs: c.intervalMs, leadMs: c.leadMs } : null,
        info: schedInfo(Date.now()), overlay: sched.overlayVisible, overlayMode: sched.overlayMode
      };
    },
    overlayText: function () { return (sched.overlay && sched.overlayVisible) ? sched.overlay.innerText.replace(/\s+/g, ' ').trim() : ''; },
    startRace: startRace,
    testStart: testStartNow,
    nextRace: nextRace,
    setBetType: setBetType,
    toggleHorse: toggleHorse,
    registerBet: registerBet,
    setAmount: setAmount,
    refill: doRefill,
    refillReady: refillReady,
    refillState: function () { return { target: REFILL_TARGET, min: REFILL_MIN_BALANCE, ready: refillReady(), balance: state.balance }; },
    oddsWin: oddsWin,
    oddsPair: oddsPair,
    oddsExacta: oddsExacta,
    boardRows: boardRows,
    concludeRace: concludeRace,
    setupRace: setupRace,
    replayAgain: replayAgain,
    finishReplay: finishReplay,
    renderer3d: T3D,
    audio: AUDIO,
    bcastPhase: bcastPhase,
    setCamMode: setCamMode,
    setLighting: setLighting,
    setTrackTheme: setTrackTheme,
    toggleCommentary: toggleCommentary,
    skipOpening: skipOpening,
    finishOpening: finishOpening,
    openingState: function () { return { active: op.active, stage: op.stage, startedAt: op.startedAt, titleAt: op.titleAt, videoPaused: $opVideo ? $opVideo.paused : null, videoMuted: $opVideo ? $opVideo.muted : null, videoTime: $opVideo ? $opVideo.currentTime : null, clips: Object.keys(opClips).map(function (k) { var a = opClips[k]; return { k: k, paused: a ? a.paused : null, time: a ? a.currentTime : null }; }), log: op.log.slice() }; },
    skipPaddock: function () { if (state.phase === 'opening') { finishOpening(true); return; } enterBettingFromPaddock(); },
    padPoolState: function () { var p = padPoolRead(); return { hint: p.hint.slice(), sum: p.sum.slice(), hintAll: PAD_HINT_KEYS.slice(), sumAll: PAD_SUM_KEYS.slice(), said: state._padSaid ? Array.from(state._padSaid) : [], saidText: state._padSaidText ? Array.from(state._padSaidText) : [] }; },
    enterGate: enterGateEntry,
    stopCountdown: stopCountdown,
    startCountdown: startCountdown,
    updatePaddockUI: updatePaddockUI,
    updateCamTag: updateCamTag,
    replaySeek: function (simT) {
      var rp = state.replay; if (!rp || state.phase !== 'replay') return false;
      var t = clamp(simT, rp.tStart, rp.tEnd);
      state.replayT = (t - rp.tStart) / rp.speed;
      state.replaySimT = t;
      applyReplayFrame(t);
      updateReplayPodiumDom(t);
      return true;
    },
    setReplayPaused: function (p) { state.replayPaused = !!p; },
    pause: function () { if (state.raf) { cancelAnimationFrame(state.raf); state.raf = null; } },
    resume: function () { if (!state.raf) { state.lastFrame = performance.now(); state.raf = requestAnimationFrame(loop); } },
    /* 검증·영상 캡처용 수동 1프레임 진행 (루프 정지 상태에서) */
    stepFrame: function (dtSim) {
      var dt = Math.min(0.05, dtSim || 0.0167);
      state.lastFrame = performance.now();
      if (state.phase === 'racing') stepSimulation(dt);
      else if (state.phase === 'replay') stepReplay(dt);
      if (T3D) { try { state._manual = true; T3D.update(dt, performance.now() / 1000, state); state._t3derr = null; } catch (e) { state._t3derr = String(e && e.stack || e); } updateCamTag(); updateCmtSub(); return; }
      updateCam(dt, false);
      drawCanvas(performance.now() / 1000);
      updateCmtSub();
    }
  };
})();
