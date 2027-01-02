/* ============================================================================
 * REDMA RESORT · 바카라 v1 — app.js
 * UI controller: renders snapshots from the transport adapter, runs the deal /
 * squeeze choreography, and owns the opening-film → live-table match cut
 * (real photographic card → crisp game card slow morph).
 * ========================================================================== */

import { buildBigRoad, buildBeadPlate, buildDerivedRoads, formatRed, cardValue, cardGlyphLabel, BET_SPOTS } from './engine.js?v=28';
import { ResortNet, OnlineTableAdapter, ONLINE_SEAT_COLORS, NICK_KEY } from './net.js?v=28';
import { LocalTableAdapter, CHIPS, MIN_CHIP, REFILL_TARGET, REFILL_MIN_BALANCE, MAX_BALANCE, totalOf } from './state.js?v=28';
import { BaccaratAudio } from './audio.js?v=28';
import {
  CARD_DEFS_SVG,
  cardFaceHTML,
  cardFaceSrc,
  cardBackSVG,
  allCardFaceSrcs,
  indexVeilSrc,
  allIndexVeilSrcs,
  chipSVG,
  betStackHTML,
  chipStackFor,
  CHIP_COLORS,
  betBoardFeltSVG,
  betBoardMobileHTML,
  BET_HALVES,
  PAIR_ZONES,
  TIE_ZONE,
  beadPlateSVG,
  bigRoadSVG,
  derivedRoadSVG,
  superellipsePath,
} from './cards.js?v=28';

/* ------------------------------------------------------------ helpers --- */
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const mqMobile = window.matchMedia('(orientation: portrait), (max-width: 960px)');
const isMobile = () => mqMobile.matches;
const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function safeStorage() {
  try {
    const k = '__redmaresort_probe__';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return localStorage;
  } catch (_e) {
    return null;
  }
}

/* ------------------------------------------------------------ boot ------- */
document.body.insertAdjacentHTML('afterbegin', CARD_DEFS_SVG);

const els = {
  app: $('app'),
  topbar: $('topbar'),
  bottombar: $('bottombar'),
  opening: $('opening'),
  openingFrame: document.querySelector('.opening-frame'),
  video: $('openingVideo'),
  skipBtn: $('skipBtn'),
  soundOnBtn: $('soundOnBtn'),
  openingProgress: $('openingProgress'),
  soundBtn: $('soundBtn'),
  // v15 — ⚙ 설정 drawer
  settingsBtn: $('settingsBtn'),
  // v28 — 🚪 나가기 (REDMA RESORT 로비 허브로)
  exitBtn: $('exitBtn'),
  settings: $('settings'),
  settingsBackdrop: $('settingsBackdrop'),
  settingsClose: $('settingsClose'),
  settingsBody: $('settingsBody'),
  guideCard: $('guideCard'),
  guideToggle: $('guideToggle'),
  guideBody: $('guideBody'),
  openModeBtns: Array.from(document.querySelectorAll('[data-open-mode]')),
  openModeNote: $('openModeNote'),
  setSoundToggle: $('setSoundToggle'),
  setBgmToggle: $('setBgmToggle'),
  setTrackBtns: Array.from(document.querySelectorAll('#settings [data-bgm-track]')),
  setReplay: $('setReplay'),
  setRefill: $('setRefill'),
  setRefillNote: $('setRefillNote'),
  setClearHistory: $('setClearHistory'),
  setResetAll: $('setResetAll'),
  setResetLabel: $('setResetLabel'),
  // v26 — 온라인 2인 방 (방 바 · 모달 · READY · CUT CARD · 판수 배지)
  onlineBar: $('onlineBar'),
  obCode: $('obCode'),
  obCopy: $('obCopy'),
  obSeats: $('obSeats'),
  obLeave: $('obLeave'),
  onlineModal: $('onlineModal'),
  omClose: $('omClose'),
  omJoin: $('omJoin'),
  omRoom: $('omRoom'),
  omNick: $('omNick'),
  omCreate: $('omCreate'),
  omCode: $('omCode'),
  omJoinBtn: $('omJoinBtn'),
  omStatus: $('omStatus'),
  omLocal: $('omLocal'),
  omRoomCode: $('omRoomCode'),
  omCopy: $('omCopy'),
  omWait: $('omWait'),
  omStatusRoom: $('omStatusRoom'),
  omLeave: $('omLeave'),
  readyBtn: $('readyBtn'),
  cutCardFx: $('cutCardFx'),
  cutBanner: $('cutBanner'),
  cntTotal: $('cntTotal'),
  cntP: $('cntP'),
  cntB: $('cntB'),
  cntT: $('cntT'),
  cntPP: $('cntPP'),
  cntBP: $('cntBP'),
  hitFx: $('hitFx'),
  balanceBtn: $('balanceBtn'),
  balanceValue: $('balanceValue'),
  betPill: $('betPill'),
  betPillValue: $('betPillValue'),
  modeBtns: Array.from(document.querySelectorAll('.mode-btn')),
  stage: $('stage'),
  feltWrap: $('feltWrap'),
  feltBox: $('feltBox'),
  tableZone: $('tableZone'),
  tableArt: $('tableArt'),
  artRail: $('artRail'),
  artRailShinePath: $('artRailShinePath'),
  artRailSeam: $('artRailSeam'),
  artRailClipPath: $('artRailClipPath'),
  artFelt: $('artFelt'),
  artFeltEdge: $('artFeltEdge'),
  artFeltClipPath: $('artFeltClipPath'),
  artGold: $('artGold'),
  cardsLayer: $('cardsLayer'),
  shoeBox: $('shoeBox'),
  shoeMouth: $('shoeMouth'),
  shoeStackFill: $('shoeStackFill'),
  shoeStackEdge: $('shoeStackEdge'),
  shoePusher: $('shoePusher'),
  badgePlayer: $('badgePlayer'),
  badgeBanker: $('badgeBanker'),
  seatTabs: $('seatTabs'),
  banner: $('banner'),
  bannerTitle: $('bannerTitle'),
  bannerScore: $('bannerScore'),
  bannerPairs: $('bannerPairs'),
  bannerSeats: $('bannerSeats'),
  bannerJackpot: $('bannerJackpot'),
  bannerJackpotCards: $('bannerJackpotCards'),
  bannerJackpotPay: $('bannerJackpotPay'),
  // v23 — JACKPOT MISSION ×10 overlay
  jackpotFx: $('jackpotFx'),
  jackpotArc: $('jackpotArc'),
  jackpotPlaque: $('jackpotPlaque'),
  jackpotMini: $('jackpotMini'),
  quickOpen: $('quickOpen'),
  squeezeHint: $('squeezeHint'),
  betBoard: $('betBoard'),
  feltBetPlayer: $('feltBetPlayer'),
  feltBetBanker: $('feltBetBanker'),
  openPrompt: $('openPrompt'),
  promptHost: $('promptHost'),
  shoeInfo: $('shoeInfo'),
  chips: $('chips'),
  cancelBtn: $('cancelBtn'),
  rebetBtn: $('rebetBtn'),
  dealBtn: $('dealBtn'),
  revealSplit: $('revealSplit'),
  squeezeBtn: $('squeezeBtn'),
  bankValue: $('bankValue'),
  bankBetValue: $('bankBetValue'),
  tableRefillBtn: $('tableRefillBtn'),
  beadPanel: $('beadPanel'),
  beadBox: $('beadBox'),
  bigroadPanel: $('bigroadPanel'),
  bigroadBox: $('bigroadBox'),
  derBeb: $('derBeb'),
  derSrt: $('derSrt'),
  derCoq: $('derCoq'),
  askRoad: $('askRoad'),
  pctP: $('pctP'),
  pctB: $('pctB'),
  pctT: $('pctT'),
  roadModal: $('roadModal'),
  roadModalClose: $('roadModalClose'),
  mBead: $('mBead'),
  mBigroad: $('mBigroad'),
  mBeb: $('mBeb'),
  mSrt: $('mSrt'),
  mCoq: $('mCoq'),
  mPctP: $('mPctP'),
  mPctB: $('mPctB'),
  mPctT: $('mPctT'),
  scaleDownBtn: $('scaleDownBtn'),
  scaleUpBtn: $('scaleUpBtn'),
  scaleValue: $('scaleValue'),
  scaleFlash: $('scaleFlash'),
  fullscreenBtn: $('fullscreenBtn'),
  toast: $('toast'),
  winnerFx: $('winnerFx'),
  winnerTrack: $('winnerTrack'),
  naturalFx: $('naturalFx'),
  feltSwatches: $('feltSwatches'),
  dealerTray: $('dealerTray'),
  dealerTrayWell: $('dealerTrayWell'),
  chipFly: $('chipFly'),
  bgmAudio: $('bgmAudio'),
};

const storage = safeStorage();
const params = new URLSearchParams(location.search);
const seedRaw = params.get('seed');
const seed = seedRaw != null && seedRaw !== '' && Number.isFinite(Number(seedRaw)) ? Number(seedRaw) >>> 0 : null;
const audio = new BaccaratAudio({ storage, bgm: els.bgmAudio });
// v26 — 1인·로컬 2인용 테이블은 그대로 보존하고, 온라인 2인 방에 들어갈 때만 어댑터를 바꿔 끼운다.
const soloAdapter = new LocalTableAdapter({ storage, seed });
let adapter = soloAdapter;
let adapterUnsub = null;
let snap = adapter.getSnapshot();

// v26 — 온라인 2인 방 상태
const online = {
  active: false,
  adapter: null,
  role: null, // 'host' | 'guest'
  code: '',
  nick: '',
  modalOpen: false,
  modalView: 'join', // 'join' | 'room'
  resetSeen: 0,
  guestWaitTimer: null,
};

/* table/card display scale (80–120% steps) — persisted in localStorage */
const SCALE_KEY = 'redmaresort_scale_v1';
const SCALE_STEPS = [85, 92, 100, 108, 115];
function loadScalePercent() {
  try {
    const raw = storage && storage.getItem(SCALE_KEY);
    const n = Math.round(Number(raw));
    if (SCALE_STEPS.includes(n)) return n;
  } catch (_e) {
    /* ignore */
  }
  return 100;
}

const view = {
  introState: 'boot', // 'intro' → 'morph' → 'live'
  introDone: false,
  introStallTimer: null,
  busy: false,
  seq: 0,
  anchorActive: true, // the opening film's card anchors the first PLAYER card
  anchorInSlot: false,
  shownRoundId: 0,
  slots: [],
  revealed: new Set(),
  squeeze: null,
  squeezeResolve: null,
  bannerTimer: null,
  stallTimer: null,
  roadKey: '',
  toastTimer: null,
  resetArmed: false,
  resetTimer: null,
  anchorSlideTimer: null,
  scalePercent: 100,
  scale: 1,
  scaleFlashTimer: null,
  relayoutTimer: null,
  roadModalOpen: false,
  natHorseTimer: null,
  openTimers: [],
  revealedAt: {},
  openStartedAt: {},
  // v26 — 컷카드(LAST HAND) 연출 판 id · 온라인 게스트가 카드를 연 판 id
  cutShownRoundId: 0,
  revealRoundId: 0,
  // v23 — JACKPOT MISSION ×10 state machine (idle → center → parked → idle)
  jackpot: { active: false, roundId: null, cards: null, phase: 'idle', parkTimer: null, hideTimer: null, leaveTimer: null },
};

/* ============================================================================
 * RENDER (state → UI). Never rebuilds cards; the deal choreography owns them.
 * ========================================================================== */
function render(s) {
  snap = s;
  const activeSeat = s.seats[Math.min(s.activeSeat, s.seats.length - 1)];

  els.app.dataset.phase = view.squeeze ? 'squeeze' : s.phase;
  els.app.dataset.mode = String(s.mode);

  // mode toggle
  for (const b of els.modeBtns) {
    const on = Number(b.dataset.mode) === s.mode;
    b.classList.toggle('is-active', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.disabled = s.phase !== 'betting' || !view.introDone;
  }

  // balance pill — v22: 상단 + 리필 버튼은 항상 클릭 가능.
  //   보유 레드 1,000 미만 → 더 선명/강조(is-low) · 이상 → 차분한 톤(is-locked), 클릭하면 안내 토스트
  const activeBalance = activeSeat.balance;
  const refillReady = activeBalance < REFILL_MIN_BALANCE && s.phase === 'betting' && view.introDone && !view.busy;
  const refillLocked = activeBalance >= REFILL_MIN_BALANCE;
  els.balanceValue.textContent = formatRed(activeBalance);
  els.balanceBtn.disabled = false;
  els.balanceBtn.classList.toggle('is-low', refillReady);
  els.balanceBtn.classList.toggle('is-locked', refillLocked);
  els.balanceBtn.title = refillReady
    ? `누르면 ${formatRed(REFILL_TARGET)} 레드로 리필`
    : '보유 레드 1,000 미만일 때 리필 가능';
  els.balanceBtn.setAttribute(
    'aria-label',
    refillReady ? `잔액 ${formatRed(activeBalance)} 레드 · 리필하기` : `잔액 ${formatRed(activeBalance)} 레드 · 보유 레드 1,000 미만일 때 리필 가능`
  );

  // bottom dock bank readout + header BET pill
  const tableBet = s.seats.reduce((sum, seat) => sum + (seat.totalBet || 0), 0);
  if (els.bankValue) els.bankValue.textContent = formatRed(activeSeat.balance);
  if (els.bankBetValue) els.bankBetValue.textContent = formatRed(activeSeat.totalBet);
  if (els.betPillValue) els.betPillValue.textContent = formatRed(tableBet);
  if (els.betPill) els.betPill.classList.toggle('is-zero', tableBet <= 0);

  // v23 — 테이블 하단 '보유 레드' 옆 즉시 리필 필: 항상 클릭 가능 · 1,000 미만이면 붉은 골드 강조+펄스(.is-low), 이상이면 차분한 잠금 톤(.is-locked)
  if (els.tableRefillBtn) {
    const lowBal = activeBalance < REFILL_MIN_BALANCE;
    els.tableRefillBtn.disabled = false;
    els.tableRefillBtn.classList.toggle('is-low', lowBal);
    els.tableRefillBtn.classList.toggle('is-locked', !lowBal);
    els.tableRefillBtn.title = lowBal ? `누르면 ${formatRed(REFILL_TARGET)} 레드로 리필` : '보유 레드 1,000 미만일 때 리필 가능';
    els.tableRefillBtn.setAttribute(
      'aria-label',
      lowBal
        ? `리필 — 잔액 ${formatRed(activeBalance)} 레드 → ${formatRed(REFILL_TARGET)} 레드`
        : '리필 — 보유 레드 1,000 미만일 때 100,000 레드로 충전'
    );
  }

  // sound state
  els.soundBtn.setAttribute('aria-pressed', audio.isMuted() ? 'true' : 'false');

  // selected chip
  for (const b of els.chips.querySelectorAll('.chip-btn')) {
    b.classList.toggle('is-selected', Number(b.dataset.chip) === s.selectedChip);
  }

  // betting pills → seat chip markers
  renderMarkers(s);

  // seat tabs (2P)
  renderSeatTabs(s);

  // opening hand: 4 cards are already face-down on the table → CTA shows SQUEEZE
  const openingReady = !!(s.round && s.round.predealt && !s.round.resolved);
  const betting = s.phase === 'betting' && view.introDone && !view.busy;
  const freshShoe = view.introDone && !view.busy && !s.round; // v16 — right after 슈 셔플 (SHOE 416/416)
  const anyBet = s.seats.some((st) => st.totalBet > 0);
  // v9 — single SQUEEZE button: the old 오픈 button is gone (cards open by clicking/tapping a card, or SQUEEZE)
  const splitVisible = view.introDone && (openingReady || anyBet);
  if (els.revealSplit) els.revealSplit.hidden = !splitVisible;
  els.dealBtn.hidden = splitVisible;
  els.dealBtn.disabled = !(betting && anyBet);
  const onlineOn = !!(s.online && s.online.active);
  const onlineBothReady = onlineOn && !!s.online.bothReady;
  if (els.squeezeBtn) {
    els.squeezeBtn.disabled = !betting;
    // v26 — 온라인 방: 양쪽 READY 전에는 OPEN 잠금 톤(is-waiting) · 양쪽 완료 순간 활성 펄스(is-ready)
    els.squeezeBtn.classList.toggle('is-waiting', onlineOn && !onlineBothReady);
    els.squeezeBtn.classList.toggle('is-ready', onlineOn && onlineBothReady);
  }
  renderOnline(s);
  if (els.dealBtn.textContent !== 'DEAL') els.dealBtn.textContent = 'DEAL';
  els.dealBtn.setAttribute('aria-label', '딜 시작');
  els.cancelBtn.disabled = !(betting && activeSeat.totalBet > 0);
  els.rebetBtn.disabled = !(betting && totalOf(activeSeat.lastBets) > 0);

  const totalBetNow = s.seats.reduce((t, st) => t + (st.totalBet || 0), 0);
  if (els.openPrompt) els.openPrompt.hidden = !((openingReady || freshShoe) && betting && totalBetNow === 0);
  if (els.openPrompt && freshShoe && !anyBet) els.openPrompt.textContent = '칩을 베팅하고 OPEN을 누르면 새 슈로 시작합니다';
  else if (els.openPrompt) els.openPrompt.textContent = '칩을 먼저 베팅해 주세요';

  // shoe counter + round
  els.shoeInfo.textContent = `SHOE ${s.shoe.remaining}/${s.shoe.total} · R ${s.roundNo}`;

  // white-grid roadmaps (Bead Plate · Big Road · 3 derived roads + P/B/T %)
  renderRoads(s);

  // v9 — the 20s betting timer is gone (cards are opened by clicking / tapping them, or SQUEEZE)
  // v9 — black dealing shoe: card stack thickness follows the shoe counter
  updateShoe(s);

  // v15/v22 — ⚙ 설정 '리필' 캡션 + 잠금 안내(항상 클릭 가능 · 보유 레드 1,000 미만일 때만 실제 충전) + 패널 동기화
  if (els.setRefillNote) {
    els.setRefillNote.textContent =
      activeBalance < REFILL_MIN_BALANCE
        ? `${activeSeat.name} · ${formatRed(activeBalance)} → ${formatRed(REFILL_TARGET)} 레드`
        : '보유 레드 1,000 미만일 때 리필 가능';
  }
  if (els.setRefill) {
    els.setRefill.disabled = false;
    els.setRefill.classList.toggle('is-locked', refillLocked);
    els.setRefill.title = refillReady
      ? `누르면 ${formatRed(REFILL_TARGET)} 레드로 리필`
      : '보유 레드 1,000 미만일 때 리필 가능';
  }
  if (settingsOpen()) syncSettingsUI();

  // fresh table (boot / reset) → the movie's anchor card waits on PLAYER
  if (!view.busy && s.round == null && view.anchorActive) ensureAnchorCard();

  // v26 — 컷카드(LAST HAND) 배너/연출 + 온라인 2인 방(게스트) 스냅샷 동기화
  syncCutCard(s);
  onlineSyncFromSnapshot(s);
  // v27 — 온라인 2인 방: 내 좌석의 최신 잔액을 1인 지갑(localStorage)에 즉시 저장
  syncOnlineWallet(s);
}

function renderMarkers(s) {
  for (const spot of BET_SPOTS) {
    const zone = els.betBoard.querySelector(`.zone-g[data-bet="${spot}"]`);
    const box = els.betBoard.querySelector(`[data-markers="${spot}"]`);
    if (!zone || !box) continue;
    const prev = box._seatAmounts || [];
    const amounts = s.seats.map((seat) => seat.bets[spot] || 0);
    const onlineOn = !!(s.online && s.online.active);
    // v26 — 온라인 방: 좌석별 닉네임 배지까지 서명에 포함해 이름이 바뀌면 즉시 다시 그린다
    const sig = amounts.join('|') + (onlineOn ? '|' + s.seats.map((seat) => `${seat.name}:${seat.color}`).join(',') : '');
    const hasAny = amounts.some((a) => a > 0);
    zone.classList.toggle('has-bet', hasAny);
    box.classList.toggle('is-empty', !hasAny);
    if (box.dataset.sig === sig) continue;
    box.dataset.sig = sig;
    let html = '';
    s.seats.forEach((seat, i) => {
      const amt = amounts[i];
      if (amt > 0) {
        const nameTag = onlineOn
          ? `<span class="seat-name-tag" style="--seat:${seat.color}">${escapeHtml(seat.name)}</span>`
          : '';
        html += `<div class="seat-stack${onlineOn ? ' is-online' : ''}" data-seat="${i}" style="--seat:${seat.color}">${nameTag}<div class="stack-rot">${betStackHTML(amt, seat.color, i, { drop: prev[i] !== amt, showPill: false })}</div><span class="amount-pill">${formatRed(amt)}</span></div>`;
      }
    });
    box.innerHTML = html;
    box._seatAmounts = amounts;
  }
  // big felt PLAYER / BANKER labels light up softly while a bet sits on them
  for (const zone of [els.feltBetPlayer, els.feltBetBanker]) {
    if (!zone) continue;
    zone.classList.toggle('is-bet', s.seats.some((seat) => (seat.bets[zone.dataset.bet] || 0) > 0));
  }
}

function renderSeatTabs(s) {
  // v26 — 온라인 2인 방에서는 좌석이 방장(골드)·게스트(시안)로 고정 — 좌석 탭 숨김
  if (s.mode < 2 || (s.online && s.online.active)) {
    els.seatTabs.hidden = true;
    els.seatTabs.innerHTML = '';
    return;
  }
  els.seatTabs.hidden = false;
  els.seatTabs.innerHTML = s.seats
    .slice(0, 2)
    .map(
      (seat, i) => `
      <button type="button" class="seat-tab${i === s.activeSeat ? ' is-active' : ''}" data-seat="${i}" style="--seat:${seat.color}" aria-pressed="${i === s.activeSeat}">
        <i class="seat-dot" aria-hidden="true"></i>
        <span class="seat-name">${i + 1}번 석 · ${escapeHtml(seat.name)}</span>
        <span class="seat-bal">${formatRed(seat.balance)}</span>
      </button>`
    )
    .join('');
}

function roadCounts(history) {
  const out = { p: 0, b: 0, t: 0, pair: 0, pp: 0, bp: 0, total: 0 };
  for (const h of history || []) {
    out.total += 1;
    if (h.winner === 'player') out.p += 1;
    else if (h.winner === 'banker') out.b += 1;
    else if (h.winner === 'tie') out.t += 1;
    // v26 — 페어 횟수는 베팅 여부와 무관하게 실제 딜 결과(라운드) 기준으로 집계
    if (h.playerPair) {
      out.pp += 1;
      out.pair += 1;
    }
    if (h.bankerPair) {
      out.bp += 1;
      out.pair += 1;
    }
  }
  return out;
}

/** How many 6-row columns fit inside a roadmap box (square cells, no letterbox). */
function colsForBox(box, minCols = 6, maxCols = 30) {
  const w = box.clientWidth;
  const h = box.clientHeight;
  if (!(w > 8) || !(h > 4)) return minCols;
  return clamp(Math.floor((w / h) * 6), minCols, maxCols);
}

/* ---------------------------------------------------------------- Ask Road -- */
/** The 3 derived-road keys, in the same left→right order as the scoreboard. */
const ASK_ROAD_KEYS = ['bigEyeBoy', 'smallRoad', 'cockroachPig'];
const ASK_ROAD_KO = { bigEyeBoy: '빅아이', smallRoad: '스몰', cockroachPig: '바퀴벌레' };

/**
 * v9 — Evolution-style "P? / B?" Ask Road (다음 판 대비표).
 * Replays the real derived-road engine (buildDerivedRoads) with one hypothetical
 * next round appended (P or B) and reports which symbol each derived road would
 * draw: 'R' (red — trend repeats) · 'B' (blue — chop) · null (not enough data yet).
 */
function buildAskRoad(history, derived) {
  const out = {};
  for (const [side, winner] of [['P', 'player'], ['B', 'banker']]) {
    const hyp = (history || []).concat([{ winner, playerPair: false, bankerPair: false, playerTotal: 0, bankerTotal: 0, roundNo: 0 }]);
    const next = buildDerivedRoads(hyp);
    out[side] = ASK_ROAD_KEYS.map((k) => {
      const before = derived[k] && derived[k].cells ? derived[k].cells.length : 0;
      const after = next[k] && next[k].cells ? next[k].cells.length : 0;
      return after > before ? next[k].cells[after - 1].color : null;
    });
  }
  return out;
}

function askSymbolSVG(kind, color) {
  const col = color === 'R' ? '#e05a52' : '#6b9be6';
  if (kind === 'bigEyeBoy') {
    return `<svg viewBox="0 0 10 10" aria-hidden="true"><circle cx="5" cy="5" r="3.3" fill="none" stroke="${col}" stroke-width="1.5"/></svg>`;
  }
  if (kind === 'smallRoad') {
    return `<svg viewBox="0 0 10 10" aria-hidden="true"><circle cx="5" cy="5" r="3.3" fill="${col}"/></svg>`;
  }
  return `<svg viewBox="0 0 10 10" aria-hidden="true"><line x1="1.9" y1="8.1" x2="8.1" y2="1.9" stroke="${col}" stroke-width="1.9" stroke-linecap="round"/></svg>`;
}

function renderAskRoad(ask) {
  if (!els.askRoad) return;
  const html = ['P', 'B']
    .map((side, r) => {
      const bits = ask[side].map((c, i) => {
        const k = ASK_ROAD_KEYS[i];
        if (!c) return `<span class="ask-sym is-empty" data-kind="${k}" aria-label="${ASK_ROAD_KO[k]} 없음">—</span>`;
        const ko = c === 'R' ? '빨강' : '파랑';
        return `<span class="ask-sym" data-kind="${k}" data-color="${c}" aria-label="${ASK_ROAD_KO[k]} ${ko}">${askSymbolSVG(k, c)}</span>`;
      }).join('');
      // v10 — two vertical columns: P? on top with its 3 symbols below, B? likewise
      return `<div class="ask-col" data-side="${side}"><span class="ask-tag ask-${side.toLowerCase()}">${side}?</span><span class="ask-syms">${bits}</span></div>`;
    })
    .join('');
  if (els.askRoad.dataset.sig !== html) {
    els.askRoad.dataset.sig = html;
    els.askRoad.innerHTML = html;
  }
}

function renderRoads(s) {
  const bead = buildBeadPlate(s.history);
  const road = buildBigRoad(s.history);
  const derived = buildDerivedRoads(s.history);
  const stats = roadCounts(s.history);
  const total = stats.total;
  const pctOf = (n) => (total > 0 ? Math.round((n / total) * 100) : 0);
  const pp = `${pctOf(stats.p)}%`;
  const pb = `${pctOf(stats.b)}%`;
  const pt = `${pctOf(stats.t)}%`;
  if (els.pctP) els.pctP.textContent = pp;
  if (els.pctB) els.pctB.textContent = pb;
  if (els.pctT) els.pctT.textContent = pt;
  if (els.mPctP) els.mPctP.textContent = pp;
  if (els.mPctB) els.mPctB.textContent = pb;
  if (els.mPctT) els.mPctT.textContent = pt;
  for (const el of document.querySelectorAll('[data-brtotal]')) el.textContent = `총 ${stats.total}판`;
  // v26 — 총 N판 · P n · B n · T n (실시간 증가, 슈 셔플·컷카드 새 슈 시작 시 0 리셋)
  if (els.cntTotal) els.cntTotal.textContent = String(stats.total);
  if (els.cntP) els.cntP.textContent = String(stats.p);
  if (els.cntB) els.cntB.textContent = String(stats.b);
  if (els.cntT) els.cntT.textContent = String(stats.t);
  if (els.cntPP) els.cntPP.textContent = String(stats.pp);
  if (els.cntBP) els.cntBP.textContent = String(stats.bp);

  const key = [
    s.history.length,
    isMobile() ? 'm' : 'd',
    view.roadModalOpen ? 'o' : 'c',
    els.beadBox.clientWidth, els.beadBox.clientHeight,
    els.bigroadBox.clientWidth, els.bigroadBox.clientHeight,
    els.derBeb.clientWidth, els.derBeb.clientHeight,
    view.roadModalOpen ? els.mBead.clientWidth : 0,
    view.roadModalOpen ? els.mBigroad.clientHeight : 0,
    view.roadModalOpen ? els.mBeb.clientWidth : 0,
  ].join('|');
  if (key === view.roadKey) return;
  view.roadKey = key;

  els.beadBox.innerHTML = beadPlateSVG(bead, { cols: colsForBox(els.beadBox, 8, 24) });
  els.bigroadBox.innerHTML = bigRoadSVG(road, { cols: colsForBox(els.bigroadBox, 8, 26) });
  const dCols = colsForBox(els.derBeb, 5, 18);
  els.derBeb.innerHTML = derivedRoadSVG(derived.bigEyeBoy, { cols: dCols, kind: 'bigEyeBoy' });
  els.derSrt.innerHTML = derivedRoadSVG(derived.smallRoad, { cols: dCols, kind: 'smallRoad' });
  els.derCoq.innerHTML = derivedRoadSVG(derived.cockroachPig, { cols: dCols, kind: 'cockroachPig' });

  // v9 — P? / B? Ask Road next to Big Eye Boy (same derived-road engine, one hypothetical round ahead)
  renderAskRoad(buildAskRoad(s.history, derived));

  if (view.roadModalOpen) {
    els.mBead.innerHTML = beadPlateSVG(bead, { cols: colsForBox(els.mBead, 12, 44) });
    els.mBigroad.innerHTML = bigRoadSVG(road, { cols: colsForBox(els.mBigroad, 12, 44) });
    const mc = colsForBox(els.mBeb, 8, 24);
    els.mBeb.innerHTML = derivedRoadSVG(derived.bigEyeBoy, { cols: mc, kind: 'bigEyeBoy' });
    els.mSrt.innerHTML = derivedRoadSVG(derived.smallRoad, { cols: mc, kind: 'smallRoad' });
    els.mCoq.innerHTML = derivedRoadSVG(derived.cockroachPig, { cols: mc, kind: 'cockroachPig' });
  }
}

function openRoadModal() {
  if (!view.introDone || view.roadModalOpen) return;
  view.roadModalOpen = true;
  els.roadModal.hidden = false;
  view.roadKey = '';
  renderRoads(adapter.getSnapshot());
  if (!audio.isMuted()) audio.play('click');
}

function closeRoadModal() {
  if (!view.roadModalOpen) return;
  view.roadModalOpen = false;
  els.roadModal.hidden = true;
  view.roadKey = '';
}

/* ============================================================================
 * CARDS & BADGES
 * ========================================================================== */
function slotEl(key) {
  return els.cardsLayer.querySelector(`[data-slot="${key}"]`);
}

const SLOT_KEYS = ['p1', 'p2', 'p3', 'b1', 'b2', 'b3'];

function createCardEl() {
  const el = document.createElement('div');
  el.className = 'card is-down';
  // Face values stay OUT of the DOM until the card is actually revealed/squeezed
  // (pre-dealt cards must not leak their rank through markup or attributes).
  // v18 — ONE rigid 3D card body: `.card-inner` (preserve-3d) holds the back sheet (rotateY 0) and
  // the front sheet (rotateY 180, backface hidden) glued inset:0 — numbers and pips can never move
  // separately from the card border while it flips.  The squeeze curl/flap sheets live inside the
  // same body so they still sit between the face (z1) and the back sheet (z3) during the peel.
  el.innerHTML = `
    <div class="card-inner">
      <div class="card-front">
        <div class="card-face-layer"></div>
        <div class="card-index-mask card-index-mask-tl"><img class="idx-veil-img" alt="" draggable="false"></div>
        <div class="card-index-mask card-index-mask-br"><img class="idx-veil-img" alt="" draggable="false"></div>
      </div>
      <div class="card-curl-clip"><div class="card-curl"></div></div>
      <div class="card-back-layer">${cardBackSVG()}</div>
      <div class="card-flap-clip"><div class="card-flap">${cardBackSVG()}</div></div>
    </div>
    <div class="card-sheen"></div>`;
  return el;
}

/**
 * v9 — a dealt card slides OUT OF THE SHOE MOUTH and flies to its slot.
 * Measures the mouth and the card's landing rect in viewport px, converts the
 * delta into the card's local (unscaled) px, then runs the `dealIn` keyframes.
 */
function dealCardFromShoe(cardEl, { ms = 920 } = {}) {
  if (!cardEl) return;
  const mouth = els.shoeMouth;
  if (mouth) {
    const mr = mouth.getBoundingClientRect();
    const cr = cardEl.getBoundingClientRect();
    const sc = cardEl.offsetWidth ? cr.width / cardEl.offsetWidth : 1;
    if (cr.width > 0 && (mr.left || mr.top)) {
      const dx = (mr.left + mr.width / 2 - (cr.left + cr.width / 2)) / (sc || 1);
      const dy = (mr.top + mr.height / 2 - (cr.top + cr.height / 2)) / (sc || 1);
      cardEl.style.setProperty('--from-x', `${dx.toFixed(1)}px`);
      cardEl.style.setProperty('--from-y', `${dy.toFixed(1)}px`);
    }
  }
  cardEl.classList.add('is-dealing');
  setTimeout(() => cardEl.classList.remove('is-dealing'), ms);
}

/** v9 — shoe card-stack thickness follows the remaining cards (remaining / 416). */
function updateShoe(s) {
  if (!els.shoeStackFill) return;
  const total = (s.shoe && s.shoe.total) || 416;
  const rem = (s.shoe && s.shoe.remaining) || 0;
  const ratio = clamp(rem / total, 0, 1);
  const w = 160 * ratio;
  els.shoeStackFill.setAttribute('width', w.toFixed(1));
  if (els.shoeStackEdge) els.shoeStackEdge.setAttribute('width', w.toFixed(1));
  if (els.shoePusher) {
    const px = 32 + w;
    els.shoePusher.setAttribute('x', px.toFixed(1));
    els.shoePusher.setAttribute('opacity', px + 8 > 188 ? '0' : '1');
  }
}

/** Put the real deck face under a card right before it flips / is squeezed. */
function materializeFace(cardEl, card) {
  if (!cardEl || !card) return;
  const layer = cardEl.querySelector('.card-face-layer');
  if (layer && !layer.firstChild) {
    layer.innerHTML = cardFaceHTML(card);
    // v15 — tight ivory-frost corner veils: one baked image per corner (rank glyph + small pip only)
    const tl = cardEl.querySelector('.card-index-mask-tl .idx-veil-img');
    if (tl) tl.src = indexVeilSrc(card, 'tl');
    const br = cardEl.querySelector('.card-index-mask-br .idx-veil-img');
    if (br) br.src = indexVeilSrc(card, 'br');
  }
}

/** Warm the browser cache with all 52 card faces + the 104 corner veils (instant flips, no pop-in). */
function preloadCardFaces() {
  for (const src of allCardFaceSrcs().concat(allIndexVeilSrcs())) {
    const im = new Image();
    im.decoding = 'async';
    im.src = src;
  }
}

/**
 * Desktop (landscape ≥761px): the opening film's anchor card is “parked” on the
 * exact movie-frame rect (39.218% / 40%) while PLAYER's 1st card is still alone.
 * Release it (with a slide) the moment PLAYER's 2nd card is dealt.
 */
function setAnchorParked(on) {
  const want = on ? '1' : '0';
  if (els.cardsLayer.dataset.parked !== want) els.cardsLayer.dataset.parked = want;
}

function slideAnchorIntoRow() {
  if (view.anchorSlideTimer) clearTimeout(view.anchorSlideTimer);
  els.cardsLayer.classList.add('is-anchor-sliding');
  els.cardsLayer.dataset.parked = '0';
  view.anchorSlideTimer = setTimeout(() => {
    els.cardsLayer.classList.remove('is-anchor-sliding');
    view.anchorSlideTimer = null;
  }, 900);
}

/** The opening film's card: crisp game back + real photographic layer on top. */
function ensureAnchorCard() {
  const slot = slotEl('p1');
  if (!slot) return null;
  if (slot.querySelector('.card.is-anchor')) return slot.querySelector('.card.is-anchor');
  const card = createCardEl();
  card.classList.add('is-anchor', 'has-photo');
  card.insertAdjacentHTML('beforeend', `<img class="anchor-photo" src="assets/opening-card-real.png" alt="" draggable="false">`);
  slot.innerHTML = '';
  slot.appendChild(card);
  setAnchorParked(true);
  return card;
}

function assignSlots(round) {
  let pc = 0;
  let bc = 0;
  const out = [];
  for (const item of round.dealOrder) {
    if (item.side === 'P') {
      pc += 1;
      out.push({ key: `p${pc}`, side: 'P', idx: pc, card: item.card });
    } else {
      bc += 1;
      out.push({ key: `b${bc}`, side: 'B', idx: bc, card: item.card });
    }
  }
  return out;
}

function paintBadges(round) {
  const sets = { P: round ? round.playerCards : [], B: round ? round.bankerCards : [] };
  for (const side of ['P', 'B']) {
    const cards = sets[side];
    const badge = side === 'P' ? els.badgePlayer : els.badgeBanker;
    badge.classList.remove('is-win', 'is-lose', 'is-tie');
    const keys = cards.map((_, i) => `${side.toLowerCase()}${i + 1}`);
    // v20 — the badge counts ONLY cards that are actually ON the table (and face-up).
    // Before the 3rd card is dealt, the two base slots give the pure 2-card total; the
    // 3rd card's slot is empty until the Punto Banco rule calls for it, so its value can
    // never appear early. Once P3/B3 is dealt and revealed the total updates to 3 cards.
    const dealtKeys = keys.filter((k) => {
      const sl = slotEl(k);
      return !!(sl && sl.querySelector('.card'));
    });
    const baseRevealed = dealtKeys.length >= 2 && view.revealed.has(`${side.toLowerCase()}1`) && view.revealed.has(`${side.toLowerCase()}2`);
    // v22 — the side's total badge waits until every card of that side has FULLY finished
    // opening (no card still in its cinematic 3D flip), so P badge pops after P2 ends and
    // the B badge after B2 ends.
    const stillTurning = keys.some((k) => {
      const sl = slotEl(k);
      return !!(sl && sl.classList.contains('is-cinema-slot'));
    });
    if (baseRevealed && !stillTurning) {
      let total = 0;
      for (const k of dealtKeys) {
        if (!view.revealed.has(k)) continue;
        total += cardValue(cards[Number(k.slice(1)) - 1]);
      }
      badge.textContent = String(total % 10);
      badge.classList.add('is-live');
      badge.hidden = false;
    } else {
      // v9 — no '?' placeholder box beside the cards while betting / before reveal
      badge.textContent = '';
      badge.classList.remove('is-live');
      badge.hidden = true;
    }
  }
}

function paintBadgesFinal(lr) {
  els.badgePlayer.textContent = String(lr.playerTotal);
  els.badgeBanker.textContent = String(lr.bankerTotal);
  els.badgePlayer.hidden = false;
  els.badgeBanker.hidden = false;
  for (const b of [els.badgePlayer, els.badgeBanker]) {
    b.classList.remove('is-win', 'is-lose', 'is-tie');
    b.classList.add('is-live');
  }
  if (lr.winner === 'player') {
    els.badgePlayer.classList.add('is-win');
    els.badgeBanker.classList.add('is-lose');
  } else if (lr.winner === 'banker') {
    els.badgeBanker.classList.add('is-win');
    els.badgePlayer.classList.add('is-lose');
  } else {
    els.badgePlayer.classList.add('is-tie');
    els.badgeBanker.classList.add('is-tie');
  }
}

/* ============================================================================
 * ROUND CHOREOGRAPHY
 * ========================================================================== */
function startRound(round) {
  view.seq += 1;
  clearCinemaOpen();
  hideBanner();
  view.shownRoundId = round.id;
  view.slots = assignSlots(round);
  view.revealed = new Set();
  view.revealedAt = {};
  view.openStartedAt = {};
  view.squeeze = null;
  els.quickOpen.hidden = true;
  els.squeezeHint.hidden = true;
  els.cardsLayer.querySelectorAll('.slot').forEach((sl) => sl.classList.remove('is-squeeze-slot'));

  // v20 — a fresh hand ALWAYS starts as a clean 2:2 spread, no matter what the
  // engine will draw later. The 3rd-card column (data-pcount/bcount="3") is
  // switched on ONLY at the moment that side actually draws its 3rd card.
  if (view.relayoutTimer) clearTimeout(view.relayoutTimer);
  els.cardsLayer.classList.remove('is-relayout');
  els.cardsLayer.dataset.pcount = '2';
  els.cardsLayer.dataset.bcount = '2';

  const p1Slot = slotEl('p1');
  const anchorEl = p1Slot.querySelector('.card.is-anchor');
  const keepAnchor = view.anchorActive && !!anchorEl && view.slots[0] && view.slots[0].key === 'p1';
  view.anchorInSlot = keepAnchor;

  for (const key of SLOT_KEYS) {
    if (keepAnchor && key === 'p1') continue;
    const sl = slotEl(key);
    if (sl) sl.innerHTML = '';
  }
  if (keepAnchor) {
    // Reuse the SAME anchor element in place — it becomes PLAYER's 1st card.
    anchorEl.querySelector('.card-face-layer').innerHTML = '';
    anchorEl.classList.remove('has-photo', 'is-morphing', 'is-up', 'is-squeezing', 'is-dealing', 'is-cinema-open');
    anchorEl.style.removeProperty('--peel');
    // stays on the exact movie-frame rect until PLAYER's 2nd card is dealt
    setAnchorParked(true);
  } else {
    setAnchorParked(false);
  }
  view.anchorActive = false;

  paintBadges(round);

  // v23 — JACKPOT MISSION ×10: a mission round enters (centre plaque → top-left capsule) before betting starts
  if (round && round.mission && Array.isArray(round.mission.cards)) {
    maybeStartJackpotMission(round);
  } else if (view.jackpot.active) {
    endJackpotMission({ immediate: true });
  }
}

/**
 * Opening hand (v3): after the film morph, P1 (the anchor) is already on the
 * table — auto-deal the remaining 3 face-down cards in authentic alternating
 * order: B1 → P2 (P1 glides into the horizontal row) → B2. Zero clicks needed.
 */
async function runOpeningDealSequence(round, { withAnchor = true } = {}) {
  const token = view.seq;
  const slots = view.slots;
  if (withAnchor) {
    const p1Card = slotEl('p1').querySelector('.card');
    if (p1Card) {
      p1Card.classList.remove('anchor-pulse');
      void p1Card.offsetWidth;
      p1Card.classList.add('anchor-pulse');
      setTimeout(() => p1Card.classList.remove('anchor-pulse'), 620);
    }
    audio.play('chipStack');
    await wait(190);
    if (token !== view.seq) return;
  }

  const order = withAnchor ? [1, 2, 3] : [0, 1, 2, 3];
  for (const idx of order) {
    if (token !== view.seq) return;
    const item = slots[idx];
    if (!item) continue;
    const slot = slotEl(item.key);
    const card = createCardEl();
    slot.appendChild(card);
    dealCardFromShoe(card);
    // PLAYER's 2nd card lands → the movie anchor glides into its row slot
    if (withAnchor && item.key === 'p2' && els.cardsLayer.dataset.parked === '1') slideAnchorIntoRow();
    audio.play('card');
    await wait(600);
  }
  await wait(340);
}

async function autoDealOpeningHand() {
  if (!view.introDone || view.busy) return;
  const s = adapter.getSnapshot();
  if (s.phase !== 'betting' || s.round != null || !view.anchorActive) return;
  const res = adapter.sendAction({ type: 'DEAL_OPENING' });
  if (!res.ok) return;
  const round = adapter.getSnapshot().round;
  view.busy = true;
  startRound(round);
  render(adapter.getSnapshot());
  await runOpeningDealSequence(round);
  view.busy = false;
  render(adapter.getSnapshot());
}

/** v7 — every following round: fresh 4 face-down cards (P1 → B1 → P2 → B2) land on
 *  the clean emerald table before betting, exactly like the opening hand. */
async function dealNextOpeningHand() {
  if (!view.introDone || view.busy || view.squeeze) return;
  const s = adapter.getSnapshot();
  if (s.phase !== 'betting' || s.round != null) return;
  const res = adapter.sendAction({ type: 'DEAL_OPENING' });
  if (!res.ok) return;
  // v26 — 컷카드(LAST HAND) 뒤 새 판: 새 8덱(416장) 셔플 + 출목표·판수·P/B/T·R 초기화 안내
  if (res.reshuffled) {
    toast('새 슈 416장 셔플 완료 · 출목표·판수 초기화', 2600);
    audio.play('shuffle');
  }
  const round = adapter.getSnapshot().round;
  view.busy = true;
  startRound(round);
  render(adapter.getSnapshot());
  await runOpeningDealSequence(round, { withAnchor: false });
  view.busy = false;
  render(adapter.getSnapshot());
}

/* ═══════════════════ v17 — CINEMATIC 3D CARD OPEN (v18 — 1.44× slower clock · ONE rigid body) ═══════════════════
 * style.css: `.card-inner` (preserve-3d) carries cardFlip3D 1.18 s; the outer `.card` carries
 * cardLiftOpen / cardGroundShadow 1.18 s.  The front sheet (numbers + pips) has no transform,
 * scale, brightness or sheen of its own — it is glued to the back sheet inside the same body.
 *   v18 slows only the clock — every keyframe, curve, lift height and shadow stay v17's; the
 *   flip overshoot (183°→178°) and the landing bounce (0.6px) are removed for a single settle.
 *   · the back crosses the 90° edge (rotateY 30°→92° bezier) at ~50.7 % → 598 ms:
 *     the face + score badge appear exactly then
 *   · v22 — FULLY SEQUENTIAL dealer rhythm: P1 → P2 → B1 → B2, NEVER two cards in motion at
 *     once. Each card finishes its whole 1.18 s flip/lift/settle first, then a short breath
 *     (160 ms within a side · 240 ms when the hand passes PLAYER → BANKER) before the next
 *     card starts. The old overlapping stagger is gone.
 */
const OPEN_MOTION_MS = 1180;
const OPEN_REVEAL_MS = 598;
const OPEN_PAUSE_SAME_SIDE_MS = 160; // P1→P2 · B1→B2 (and P3/B3 own hold)
const OPEN_PAUSE_NEXT_SIDE_MS = 240; // P2→B1, after the PLAYER total badge has popped
const OPEN_ORDER = ['p1', 'p2', 'b1', 'b2', 'p3', 'b3']; // v22 — PLAYER fully, then BANKER

function clearCinemaOpen() {
  if (view.openTimers && view.openTimers.length) {
    for (const id of view.openTimers) clearTimeout(id);
  }
  view.openTimers = [];
  if (els.cardsLayer) {
    els.cardsLayer.querySelectorAll('.slot.is-cinema-slot').forEach((sl) => sl.classList.remove('is-cinema-slot'));
  }
}

/**
 * v17 — lift one face-down card off the felt into its cinematic 3D open motion.
 * v18 — the same motion at 1.18 s (was 0.82 s) as one rigid 3D body (`.card-inner` flip).
 * Non-blocking: the 1.18 s animation runs on its own; the card is marked revealed the
 * moment its back turns past 90° (598 ms) so the score badge pops in sync with the face.
 */
function openCardCinematic(key, item, round, token) {
  const slot = slotEl(key);
  const card = slot && slot.querySelector('.card');
  if (!card) return;
  if (item) materializeFace(card, item.card);
  audio.play('flip');
  card.classList.remove('is-down', 'is-cinema-open');
  slot.classList.remove('is-cinema-slot');
  void card.offsetWidth; // flush → keyframes restart cleanly for this card
  slot.classList.add('is-cinema-slot');
  view.openStartedAt[key] = performance.now();
  card.classList.add('is-up', 'is-cinema-open');
  const tReveal = setTimeout(() => {
    if (token !== view.seq) return;
    view.revealed.add(key);
    view.revealedAt[key] = performance.now();
    paintBadges(round || adapter.getSnapshot().round);
  }, OPEN_REVEAL_MS);
  const tClean = setTimeout(() => {
    if (token !== view.seq) return;
    card.classList.remove('is-cinema-open');
    slot.classList.remove('is-cinema-slot');
    // v22 — the side's 2-card total badge pops only once its card has FULLY finished opening
    paintBadges(round || adapter.getSnapshot().round);
  }, OPEN_MOTION_MS + 70);
  view.openTimers.push(tReveal, tClean);
}

/**
 * v13 — 정통 스퀴즈 규칙: 유저가 베팅한 사이드의 카드만 스퀴즈 큐에 넣는다.
 *   · PLAYER / P.PAIR 베팅 → PLAYER 카드(P1·P2·[P3])만 스퀴즈 · BANKER 카드는 자동 오픈
 *   · BANKER / B.PAIR 베팅 → BANKER 카드(B1·B2·[B3])만 스퀴즈 · PLAYER 카드는 자동 오픈
 *   · 양쪽 베팅 → 양쪽 다 스퀴즈, 오픈 순서는 항상 PLAYER → BANKER (v23 고정)
 *   · TIE 단독 베팅(사이드 베팅 없음) → 양쪽 모두 자동 오픈
 *   · 3번째 추가 카드(히트)도 베팅한 사이드의 카드만 스퀴즈, 반대쪽 추가 카드는 자동 오픈
 *   · v23 (steering fix) — 스퀴즈 모드에서도 오픈 순서는 항상 PLAYER (P1→P2) 먼저 → BANKER (B1→B2) 다음.
 *     베팅액이 커도 BANKER가 PLAYER보다 먼저 열리지 않는다.
 */
function betSidesFromRound(round) {
  let pMain = 0, bMain = 0, tie = 0, pPair = 0, bPair = 0;
  // v27 — 온라인 2인 방: 각자 자기 좌석의 베팅만 스퀴즈 대상 (상대가 베팅한 사이드까지 내가 스퀴즈하지 않는다)
  let onlySeatId = null;
  try {
    const cur = adapter && adapter.getSnapshot ? adapter.getSnapshot() : null;
    if (cur && cur.online && cur.online.active) {
      const me = cur.seats && cur.seats[cur.online.mySeat];
      if (me) onlySeatId = me.id;
    }
  } catch (_e) {
    /* ignore */
  }
  for (const pay of (round && round.payouts) || []) {
    if (onlySeatId && pay.seatId !== onlySeatId) continue;
    const sp = pay.spots || {};
    pMain += (sp.player && sp.player.stake) || 0;
    bMain += (sp.banker && sp.banker.stake) || 0;
    tie += (sp.tie && sp.tie.stake) || 0;
    pPair += (sp.playerPair && sp.playerPair.stake) || 0;
    bPair += (sp.bankerPair && sp.bankerPair.stake) || 0;
  }
  const player = pMain + pPair;
  const banker = bMain + bPair;
  const sides = [];
  if (player > 0) sides.push('P');
  if (banker > 0) sides.push('B');
  return { player, banker, tie, main: { player: pMain, banker: bMain }, pair: { player: pPair, banker: bPair }, sides };
}

/** v20/v23 — squeeze queue order: PLAYER side first, then BANKER side; card index ascending. */
function orderSqueezeItems(sides, items) {
  const queue = [];
  for (const side of ['P', 'B']) if (sides.includes(side)) for (const item of items) if (item.side === side) queue.push(item);
  return queue;
}

/**
 * v20 — switch ONE side's spread 2 → 3 columns at the exact moment that side draws
 * its 3rd card. The slots glide via `.cards-layer.is-relayout` (0.36 s ease-out).
 */
function transitionCardCount(side, n) {
  const attr = side === 'P' ? 'pcount' : 'bcount';
  const val = String(n);
  if (els.cardsLayer.dataset[attr] === val) return;
  els.cardsLayer.dataset[attr] = val;
  els.cardsLayer.classList.add('is-relayout');
  if (view.relayoutTimer) clearTimeout(view.relayoutTimer);
  view.relayoutTimer = setTimeout(() => els.cardsLayer.classList.remove('is-relayout'), 480);
}

/**
 * v22 — cinematic auto-open run, FULLY SEQUENTIAL: one card at a time in P1 → P2 → B1 → B2
 * order. Each card's 1.18 s rigid 3D flip/lift/settle ends completely before the next card
 * starts, with a short breath (160 ms same side · 240 ms PLAYER → BANKER). No overlap.
 * Resolves after the last card has finished settling (+ pad).
 */
async function autoOpenStaggered(items, round, token, { pad = 160 } = {}) {
  const rank = (k) => {
    const i = OPEN_ORDER.indexOf(k);
    return i < 0 ? OPEN_ORDER.length : i;
  };
  const ordered = items.slice().sort((a, b) => rank(a.key) - rank(b.key));
  for (let i = 0; i < ordered.length; i++) {
    if (token !== view.seq) return;
    const item = ordered[i];
    const cardEl = slotEl(item.key) && slotEl(item.key).querySelector('.card');
    if (!cardEl) continue;
    openCardCinematic(item.key, item, round, token);
    // v22 — measure the 1.18 s motion + breath from the exact moment this card's open began
    // (openStartedAt is stamped after the layout flush), so the next card never starts early.
    const startedAt = view.openStartedAt[item.key] || performance.now();
    const next = ordered[i + 1];
    const hold = next ? (next.side === item.side ? OPEN_PAUSE_SAME_SIDE_MS : OPEN_PAUSE_NEXT_SIDE_MS) : pad;
    const remain = startedAt + OPEN_MOTION_MS + hold - performance.now();
    if (remain > 0) await wait(remain);
  }
  if (token !== view.seq) return;
}

/** Squeeze the given cards strictly one after another (only the side(s) the player bet on). */
async function squeezeSequential(items, round, token) {
  for (let qi = 0; qi < items.length; qi++) {
    if (token !== view.seq) return;
    const item = items[qi];
    const idx = view.slots.findIndex((sl) => sl.key === item.key);
    view.squeezeQueueIndex = qi;
    beginSqueeze(item, idx, round, { queueIndex: qi, queueLen: items.length });
    await new Promise((resolve) => {
      view.squeezeResolve = resolve;
    });
    if (token !== view.seq) return;
    if (qi < items.length - 1) await wait(260);
  }
}

/**
 * v20 — deal ONE third card (P3 or B3) at the moment the Punto Banco rule calls for it:
 *   1) switch that side's spread 2 → 3 (smooth layout glide),
 *   2) slide the card out of the shoe mouth into the new column (face-down),
 *   3) open it automatically — or squeeze it when that side was bet.
 * The card element is created ONLY here: nothing about the 3rd card exists in the
 * DOM (no node, no attribute, no face) before this moment.
 */
async function dealThirdCardNow(item, round, squeezeSides, token, pad) {
  const side = item.side;
  transitionCardCount(side, 3);
  const slot = slotEl(item.key);
  if (!slot) return;
  const card = createCardEl();
  slot.appendChild(card);
  dealCardFromShoe(card);
  audio.play('card');
  await wait(940);
  if (token !== view.seq) return;
  if (squeezeSides.includes(side)) {
    await squeezeSequential([item], round, token);
  } else {
    await autoOpenStaggered([item], round, token, { pad });
  }
}

async function runDealSequence(round, { predealt = false, reveal = 'squeeze' } = {}) {
  const token = view.seq;
  const slots = view.slots;
  const anchorP1 = view.anchorInSlot;
  const isOpenMode = reveal === 'open';
  const bets = betSidesFromRound(round);
  // v13 — 정통 스퀴즈 규칙: only the side(s) the player BET ON are squeezed; the bet amount
  // decides the order when both sides are backed. TIE-only (no main/pair bet) → no side to
  // squeeze → everything opens automatically.
  const squeezeSides = isOpenMode ? [] : bets.sides;
  view.betSideTotals = bets;
  view.squeezeQueueSides = squeezeSides.slice();
  view.squeezeQueueIndex = -1;

  if (!predealt) {
    // 1) base four cards slide in (the opening-hand anchor card stays in place)
    for (let i = 0; i < 4; i++) {
      if (token !== view.seq) return;
      const item = slots[i];
      if (!item) continue;
      if (i === 0 && anchorP1) {
        const c = slotEl('p1').querySelector('.card');
        if (c) {
          c.classList.remove('anchor-pulse');
          void c.offsetWidth;
          c.classList.add('anchor-pulse');
          setTimeout(() => c.classList.remove('anchor-pulse'), 620);
        }
        audio.play('chipStack');
        await wait(320);
        continue;
      }
      const slot = slotEl(item.key);
      const card = createCardEl();
      slot.appendChild(card);
      dealCardFromShoe(card);
      // PLAYER's 2nd card has landed → the anchor glides left into the row
      if (i === 2 && item.side === 'P' && item.idx === 2 && els.cardsLayer.dataset.parked === '1') slideAnchorIntoRow();
      audio.play('card');
      await wait(600);
    }
    await wait(340);
    if (token !== view.seq) return;
  }

  // v20 — STAGE 1: the OPENING FOUR only (P1 B1 P2 B2). The 3rd-card slots stay EMPTY
  // and the spread stays a clean 2:2 — the layout never hints at a coming 3rd card.
  // v23 (steering fix) — 정통 Punto Banco 오픈 순서는 스퀴즈 모드에서도 100% 고정:
  //   항상 PLAYER (P1 → P2) 먼저 → BANKER (B1 → B2) 다음! (B가 P보다 먼저 열리는 일 0%)
  //   · CASE 1  PLAYER 베팅 → P1·P2 스퀴즈(그동안 B1·B2는 뒷면 대기) → P2 완료 후 B1→B2 1.18 s 순차 자동 오픈
  //   · CASE 2  BANKER 베팅 → P1→P2 1.18 s 순차 자동 오픈 → 완료 후 B1·B2 스퀴즈
  //   · CASE 3  양쪽/타이/페어 → P1·P2 먼저(베팅한 사이드는 스퀴즈, 아니면 자동) → 그다음 B1·B2
  const base = slots.filter((it) => it.idx <= 2);
  const baseSqueeze = orderSqueezeItems(squeezeSides, base);
  view.squeezeQueue = baseSqueeze.map((it) => ({ key: it.key, side: it.side, idx: it.idx }));
  const autoPad = isOpenMode || squeezeSides.length === 0 ? 240 : 160;
  const squeezeSet = new Set(isOpenMode ? [] : squeezeSides);
  const sideCards = (side) => base.filter((it) => it.side === side).sort((a, b) => a.idx - b.idx);

  // 2) PLAYER block FIRST (P1 → P2: squeeze when the player backed PLAYER, otherwise 1.18 s auto open)
  // 3) BANKER block NEXT  (B1 → B2: stays FACE-DOWN until P2's squeeze has fully finished, then opens/squeezes)
  for (const side of ['P', 'B']) {
    const cards = sideCards(side);
    if (!cards.length) continue;
    if (squeezeSet.has(side)) {
      await squeezeSequential(cards, round, token);
      if (token !== view.seq) return;
    } else {
      await autoOpenStaggered(cards, round, token, { pad: autoPad });
      if (token !== view.seq) return;
    }
  }

  // v20 — STAGE 2: Punto Banco is decided ONLY after the opening four are face-up.
  // NATURAL (8 or 9 on the first two cards of either side) → no more cards, settle now.
  if (round.natural) {
    await settleRound(round);
    return;
  }

  // v20 — STAGE 3: player 3rd card (Player 0–5 draws · 6–7 stands) is dealt only NOW.
  const p3 = slots.find((it) => it.key === 'p3');
  const b3 = slots.find((it) => it.key === 'b3');
  if (p3 && round.playerCards.length > 2) {
    view.squeezeQueue.push({ key: p3.key, side: p3.side, idx: p3.idx });
    await dealThirdCardNow(p3, round, squeezeSides, token, autoPad);
    if (token !== view.seq) return;
  }

  // Banker's 3rd card follows the official drawing table (banker's first-two total +
  // player's 3rd-card value, or banker 0–5 when the player stood). Deal B3 only NOW.
  if (b3 && round.bankerCards.length > 2) {
    view.squeezeQueue.push({ key: b3.key, side: b3.side, idx: b3.idx });
    await dealThirdCardNow(b3, round, squeezeSides, token, autoPad);
    if (token !== view.seq) return;
  }

  // 4) every dealt card is open/squeezed → settle (pay seats, Big Road, result banner)
  await settleRound(round);
}

/** Shared settle: pay seats, push Big Road entry, show the result banner. */
function settleRound(round) {
  // v11 — house win: sweep the losing chips across the felt into the dealer tray
  sweepRoundChips(round);
  // v26 — 온라인 게스트: 정산 권위는 방장(SETTLE) → 방장의 lastResult 스냅샷이 도착하면 결과 배너를 띄운다
  // v27 — 방장이 스퀴즈 중이면 정산이 늦어질 수 있으므로 그동안 기다렸다가(await) 배너를 띄운 뒤 reveal을 끝낸다
  if (onlineActive() && online.role === 'guest') {
    return waitForLastResult(round.roundNo).then((fresh) => {
      if (fresh) showResult(fresh);
    });
  }
  adapter.sendAction({ type: 'SETTLE' });
  const fresh = adapter.getSnapshot();
  showResult(fresh);
  return Promise.resolve();
}

/** v26 — 온라인 게스트: 방장의 정산(lastResult.roundNo 일치) 스냅샷을 기다린다.
 *  v27 — 방장이 스퀴즈 중이면 정산(SETTLE)이 늦어질 수 있으므로 최대 2분까지 기다린다(방을 나가면 즉시 해제). */
function waitForLastResult(roundNo) {
  return new Promise((resolve) => {
    const t0 = performance.now();
    const tick = () => {
      const cur = adapter.getSnapshot();
      if (cur && cur.lastResult && cur.lastResult.roundNo === roundNo) {
        resolve(cur);
        return;
      }
      if (performance.now() - t0 > 120000 || !onlineActive()) {
        resolve(null);
        return;
      }
      setTimeout(tick, 40);
    };
    tick();
  });
}

/* ------------------------------------------------------------ squeeze --- */
/**
 * v10 — bottom-edge lift: the hidden card is brought to the player lying
 * horizontally (rotate −90°) and the bottom edge rolls up toward the top.
 * `--peel` (0..1) reveals the face from the bottom edge up; `--flap-end` is the
 * far edge of the curled lip that lies over the still-covered part.
 */
const SQ_THRESHOLD = 0.58;      // 이 지점을 넘기면 드래그 중 자동 오픈
const SQ_RELEASE_OPEN = 0.08;   // v13 — 이만큼이라도 밀어 올린 뒤 손을 떼면 스냅백 없이 바로 오픈
/* v25 — 들기+비틀기 실시간 동시 연동(연속 동시 블렌딩 · 축 잠금 완전 제거):
   카드 본체(`.card-front`)는 0px 고정, 덮힌 뚜껑(`.card-back-layer`·`.card-curl`·`.card-flap`)만
   위로 올린 만큼(-dy) + 좌·우 이동(|dx|)을 매 프레임 합쳐(peel = peelUp + peelX) 들리고/열리며,
   비틀림 각도는 드래그 시작부터 dx 값에 비례해 실시간 연속 계산된다(방향 전환은 0°를 지나 부드럽게 +° ↔ −°). */
const SQ_TWIST_DEG = 22;            // 최대 비틀림 각도(°)
const SQ_TWIST_TRAVEL_RATIO = 0.46; // 가로 드래그 거리 → 진행률 (가로로 누운 카드의 화면 폭 기준)
const SQ_TWIST_RELEASE_PX = 24;     // 이만큼(px) 좌/우로 비틀었다가 손을 떼면 스르륵 자동 오픈
const SQ_TWIST_SLIDE_PX = 18;       // v25 — 비틀 때 화면 X 최대 이동(px)
const SQ_LIP_BAND = 15;             // v25 — 말려 올라간 종이 립 두께(뚜껑 로컬 %)
const SQ_LID_VARS = ['--twist-rot', '--twist-ty'];
function paintPeel(card, p) {
  if (!card) return;
  card.style.setProperty('--peel', p.toFixed(4));
  card.style.setProperty('--flap-end', `${Math.min(100, p * 100 + SQ_LIP_BAND).toFixed(1)}%`);
}
/**
 * v25 — 덮힌 뚜껑을 한 번에 칠한다: 들림(up) + 비틀기(hx) + 방향(dir +1 왼쪽 · −1 오른쪽 · 0 없음) + 컷 축(axis).
 *   · --peel = clamp(up + hx, 0, 1) — 위로 올린 만큼 + 가로 이동을 자연스럽게 결합해 계속 들림/열림
 *   · --twist-rot / --twist-ty = hx 에 비례(±22° · ±18px, ease-out) — dx 가 있는 한 언제든 실시간,
 *     방향이 바뀌면 0°를 지나 부드럽게 +° ↔ −° (is-rot-left = + · is-rot-right = −)
 *   · 컷 방향: 드래그를 시작한 축 그대로 — 세로(위) 시작 = 아래→위 컷(기본) · 가로 시작 = 좌/우 컷(is-cut-left/right).
 *     두 성분 모두 --peel 로 계속 열리므로 축이 바뀌어도 끊김·팝이 없다.
 */
function paintSqueezeLid(card, up, hx, dir, scale, axis, axisSide) {
  if (!card) return;
  const upC = clamp(up || 0, 0, 1);
  const hxC = clamp(hx || 0, 0, 1);
  const peel = clamp(upC + hxC, 0, 1);
  card.style.setProperty('--peel', peel.toFixed(4));
  card.style.setProperty('--flap-end', `${Math.min(100, peel * 100 + SQ_LIP_BAND).toFixed(1)}%`);
  if (axis === 'x') {
    card.classList.toggle('is-cut-left', axisSide > 0);
    card.classList.toggle('is-cut-right', axisSide < 0);
  } else {
    card.classList.remove('is-cut-left', 'is-cut-right');
  }
  if (!dir) {
    card.classList.remove('is-twisting', 'is-rot-left', 'is-rot-right');
    for (const v of SQ_LID_VARS) card.style.removeProperty(v);
    return;
  }
  const e = 1 - Math.pow(1 - hxC, 2); // 살짝만 비틀어도 각도가 드러나게 ease-out
  // 끌어온 쪽 모서리가 들리도록 반대쪽 하단 모서리를 축으로 회전한다
  // (왼쪽으로 끌면 → 오른쪽 하단 축 · 시계방향 / 오른쪽으로 끌면 → 왼쪽 하단 축 · 반시계방향)
  const deg = SQ_TWIST_DEG * e * dir;
  const shiftScreen = SQ_TWIST_SLIDE_PX * e * dir; // 화면 X 이동(px) · 카드 로컬 +Y = 화면 +X
  card.style.setProperty('--twist-rot', `${deg.toFixed(2)}deg`);
  card.style.setProperty('--twist-ty', `${(shiftScreen / (scale || 1)).toFixed(2)}px`);
  card.classList.toggle('is-rot-left', dir > 0);
  card.classList.toggle('is-rot-right', dir < 0);
  card.classList.add('is-twisting');
}
function clearTwist(card) {
  if (!card) return;
  card.classList.remove('is-twisting', 'is-rot-left', 'is-rot-right', 'is-cut-left', 'is-cut-right');
  for (const v of SQ_LID_VARS) card.style.removeProperty(v);
}

/** Measure the stage → place the squeeze card horizontally in front of the player. */
function frameSqueezeCard(card) {
  const fallback = { travel: 220, landscapeH: 200, landscapeW: 300, scale: 1 };
  if (!card) return fallback;
  const stageR = els.stage.getBoundingClientRect();
  const cr = card.getBoundingClientRect();
  if (!(cr.width > 0) || !(stageR.width > 0)) return fallback;
  const zoom = cr.width / (card.offsetWidth || cr.width) || 1;
  const mob = isMobile();
  const targetW = mob ? Math.min(stageR.width * 0.76, 330) : Math.min(stageR.width * 0.33, 440);
  const scale = clamp(targetW / cr.height, 1.4, 5.2);
  const landscapeH = cr.width * scale;
  const controls = [els.squeezeHint, els.quickOpen]
    .filter((el) => el && !el.hidden)
    .map((el) => el.getBoundingClientRect())
    .filter((r) => r.height > 0);
  const ctrlTop = controls.length ? Math.min(...controls.map((r) => r.top)) : stageR.top + stageR.height;
  const tableR = els.tableZone.getBoundingClientRect();
  const minCy = tableR.top + landscapeH / 2 + 8;
  const maxCy = stageR.top + stageR.height - landscapeH / 2 - 8;
  let cy = ctrlTop - 26 - landscapeH / 2;
  cy = Math.min(Math.max(cy, minCy), maxCy);
  const cx = stageR.left + stageR.width / 2;
  const dx = (cx - (cr.left + cr.width / 2)) / zoom;
  const dy = (cy - (cr.top + cr.height / 2)) / zoom;
  card.style.setProperty('--sq-x', `${dx.toFixed(1)}px`);
  card.style.setProperty('--sq-y', `${dy.toFixed(1)}px`);
  card.style.setProperty('--sq-scale', scale.toFixed(3));
  // v15 — the ivory-frost index veils are baked per card (assets/cards/idx/{card}-{tl,br}.png:
  // ivory 0.965 over the face blurred with σ = 6.5% of the card width) and clipped to the corner
  // rank glyph + small pip only — no artwork pixel is touched.
  return { travel: landscapeH, landscapeH, landscapeW: cr.height * scale, scale };
}

function beginSqueeze(item, idx, round, opts = {}) {
  adapter.sendAction({ type: 'BEGIN_SQUEEZE' });
  const slot = slotEl(item.key);
  const card = slot.querySelector('.card');
  materializeFace(card, item.card);
  const s = { key: item.key, idx, card, slot, round, done: false, peel: 0, peelUp: 0, peelX: 0, axis: null, axisSide: 0, drag: null, travel: 220, side: item.side, queueIndex: opts.queueIndex == null ? 0 : opts.queueIndex, queueLen: opts.queueLen == null ? 1 : opts.queueLen, mode: 'up', twist: 0, twistSide: null, twistPx: 0, twistDir: 0, landscapeW: 300, scale: 1 };
  view.squeeze = s;
  // v27 — 온라인 게스트도 스퀴즈 카드가 바로 위로 올라오도록 표시 상태를 즉시 squeeze로 (cards-layer z-index 20)
  els.app.dataset.phase = 'squeeze';
  slot.classList.add('is-squeeze-slot');
  els.quickOpen.hidden = false;
  els.squeezeHint.hidden = false;
  // measure before the horizontal transform is applied, then glide the card to the player
  const frame = frameSqueezeCard(card);
  s.travel = frame.travel;
  s.landscapeW = frame.landscapeW || frame.travel * 1.45;
  s.scale = frame.scale || 1;
  clearTwist(card);
  paintPeel(card, 0);
  card.classList.add('is-squeezing');
  audio.play('chipStack');
  bindSqueeze(s);
}

function bindSqueeze(s) {
  const card = s.card;

  const onMove = (e) => {
    if (!s.drag || e.pointerId !== s.drag.id || s.done) return;
    const dx = e.clientX - s.drag.x;
    const dy = e.clientY - s.drag.y;
    const travel = Math.max(80, s.travel || 220);
    const travelX = Math.max(70, (s.landscapeW || travel * 1.45) * SQ_TWIST_TRAVEL_RATIO);
    // v25 — 축 잠금 없음(연속 동시 블렌딩): 매 프레임 위로 올린 만큼(-dy)과 좌·우 이동(|dx|)을 동시에 계산한다.
    //   ① 위로만(dy) → 0° 순수 들기 · ② 들다가 좌/우(dx) → 들린 높이 유지 + 즉시 ±° 비틀기
    //   ③ 비틀다가 더 위로 → 회전 유지 + 더 열림 · ④ 방향 전환 → 0°를 지나 부드럽게 +° ↔ −°
    const pullUp = Math.max(0, -dy);                       // 위로 끌어올린 거리(px)
    const peelUp = clamp(pullUp / travel, 0, 1);           // 아래→위 들림 성분
    const peelX = clamp(Math.abs(dx) / travelX, 0, 1);     // 좌·우 비틀기 성분
    const dir = dx < 0 ? 1 : dx > 0 ? -1 : 0;              // 왼쪽(dx<0) → +각도 · 오른쪽(dx>0) → −각도
    // v25 — 축 잠금 없음: 컷 방향만 드래그를 시작한 축으로 정하고, 두 성분(up·hx)은 매 프레임 함께 peel 로 합쳐진다.
    if (!s.axis && (pullUp > 0 || dx !== 0)) {
      if (pullUp >= Math.abs(dx)) s.axis = 'up';
      else {
        s.axis = 'x';
        s.axisSide = dx < 0 ? 1 : -1;
      }
    }
    if (s.axis === 'x' && peelUp <= 0.0001 && dir !== 0) s.axisSide = dir > 0 ? 1 : -1; // 위로 올리지 않았으면 좌/우 전환을 즉시 따라간다
    s.peelUp = peelUp;
    s.peelX = peelX;
    s.peel = clamp(peelUp + peelX, 0, 1);                  // 결합 peel (0~1) — 들기 + 비틀기
    s.twist = peelX;                                       // 호환 필드(비틀기 진행률)
    s.twistPx = Math.abs(dx);
    s.twistDir = dir;
    s.twistSide = dir > 0 ? 'left' : dir < 0 ? 'right' : null;
    s.mode = dir !== 0 ? 'twist' : 'up';
    s.drag.twistPx = Math.abs(dx);
    s.drag.peel = s.peel;
    paintSqueezeLid(card, peelUp, peelX, dir, s.scale, s.axis, s.axisSide);
    const tick = Math.floor(s.peel * 8);
    if (tick > s.drag.ticks) {
      s.drag.ticks = tick;
      audio.play('squeeze');
    }
    if (s.peel >= SQ_THRESHOLD) finishSqueeze(s, dir !== 0 ? 'twist-drag' : 'drag');
  };

  const onUp = (e) => {
    if (!s.drag || (e && e.pointerId !== s.drag.id)) return;
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    card.classList.remove('is-grabbing');
    const drag = s.drag;
    s.drag = null;
    if (s.done) return;
    // v25 — 손을 떼면: 결합 peel ≥ 0.08 이거나 |dx| ≥ 24px 비틀었으면 스냅백 없이 스르륵 자동 오픈
    if (s.peel >= SQ_RELEASE_OPEN || (drag.twistPx || 0) >= SQ_TWIST_RELEASE_PX) {
      finishSqueeze(s, (drag.twistPx || 0) >= SQ_TWIST_RELEASE_PX ? 'twist-release' : 'release');
    } else if (s.peel > 0.001) {
      animateSnapBack(s);
    }
  };

  const onDown = (e) => {
    if (s.done || view.squeeze !== s) return;
    if (e.button != null && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    s.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, peel: 0, ticks: 0 };
    card.classList.add('is-grabbing');
    try {
      card.setPointerCapture(e.pointerId);
    } catch (_e) {
      /* ignore */
    }
    audio.unlock();
    audio.play('squeeze');
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  card.addEventListener('pointerdown', onDown);
  s.cleanup = () => {
    card.removeEventListener('pointerdown', onDown);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
  };
}

function animateSnapBack(s) {
  const t0 = performance.now();
  const ms = 170;
  const up0 = s.peelUp || 0;
  const hx0 = s.peelX || 0;
  const dir0 = s.twistDir || 0;
  const step = (now) => {
    if (s.done || view.squeeze !== s) return;
    const k = clamp((now - t0) / ms, 0, 1);
    const e = 1 - Math.pow(1 - k, 3);
    const up = up0 * (1 - e);
    const hx = hx0 * (1 - e);
    s.peelUp = up;
    s.peelX = hx;
    s.peel = clamp(up + hx, 0, 1);
    paintSqueezeLid(s.card, up, hx, dir0, s.scale, s.axis, s.axisSide);
    if (k < 1) requestAnimationFrame(step);
    else {
      s.axis = null;
      s.axisSide = 0;
      s.peelUp = 0;
      s.peelX = 0;
      s.peel = 0;
      s.twist = 0;
      s.twistPx = 0;
      s.twistDir = 0;
      s.twistSide = null;
      s.mode = 'up';
      clearTwist(s.card);
      paintPeel(s.card, 0);
    }
  };
  requestAnimationFrame(step);
}

function animatePeelTo(s, from, to, ms) {
  const t0 = performance.now();
  const up0 = s.peelUp || 0;
  const hx0 = s.peelX || 0;
  const dir0 = s.twistDir || 0;
  // v25 — 실제로 만들어진 성분만 끝까지 연다(QUICK OPEN 처럼 아무 성분도 없으면 순수 세로 peel로 0→1)
  const hxActive = hx0 > 0.0001 || dir0 !== 0;
  const upActive = up0 > 0.0001 || !hxActive;
  const step = (now) => {
    const k = clamp((now - t0) / ms, 0, 1);
    const e = 1 - Math.pow(1 - k, 3);
    const up = upActive ? up0 + (1 - up0) * e : 0;
    const hx = hxActive ? hx0 + (1 - hx0) * e : 0;
    s.peelUp = up;
    s.peelX = hx;
    s.peel = clamp(up + hx, 0, 1);
    paintSqueezeLid(s.card, up, hx, dir0, s.scale, s.axis, s.axisSide);
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

async function finishSqueeze(s, via) {
  if (!s || s.done || view.squeeze !== s) return;
  s.done = true;
  if (s.cleanup) s.cleanup();
  if (s.drag) {
    s.card.classList.remove('is-grabbing');
    s.drag = null;
  }
  els.quickOpen.hidden = true;
  els.squeezeHint.hidden = true;

  const card = s.card;
  const token = view.seq;
  // v13 — the index masks fade away smoothly while the card opens to 100%
  card.classList.add('is-opening');

  animatePeelTo(s, s.peel, 1, 150);
  audio.play('reveal');
  await wait(170);
  if (token !== view.seq) return;

  // v10 — flip the opened card face at the front (still horizontal), hold it a beat,
  // then glide it back into its row slot before settling.
  card.classList.remove('is-down');
  card.classList.add('is-up');
  view.revealed.add(s.key);
  view.revealedAt[s.key] = performance.now();
  paintBadges(s.round);
  audio.play('flip');
  await wait(620);
  if (token !== view.seq) return;
  card.classList.add('is-sq-return');
  card.classList.remove('is-squeezing', 'is-opening');
  clearTwist(card);
  s.mode = 'up';
  s.twist = 0;
  s.twistSide = null;
  s.twistPx = 0;
  s.twistDir = 0;
  s.peelUp = 0;
  s.peelX = 0;
  s.axis = null;
  s.axisSide = 0;
  card.style.removeProperty('--peel');
  card.style.removeProperty('--flap-end');
  await wait(460);
  if (token !== view.seq) return;
  card.classList.remove('is-sq-return');
  s.slot.classList.remove('is-squeeze-slot');

  // v20 — settling is owned by runDealSequence: after the last squeeze it checks
  // NATURAL / the 3rd-card rule, deals P3/B3 if called for, and only then settles.
  if (view.squeezeResolve) {
    const resolve = view.squeezeResolve;
    view.squeezeResolve = null;
    resolve();
  }
}

/* ------------------------------------------------------------ result ---- */
/**
 * v10 — winning hand (settled net > 0): the REDMA RESORT winner horse gallops
 * across the table from left to right with a gallop rhythm, golden dust and
 * soft fade-in / fade-out. Purely visual — never blocks clicks/taps.
 */
const winnerFxTimer = { id: 0 };
function playWinnerHorse() {
  if (!els.winnerFx || !els.winnerTrack) return;
  els.winnerFx.classList.remove('is-run');
  void els.winnerFx.offsetWidth;
  els.winnerFx.classList.add('is-run');
  if (winnerFxTimer.id) clearTimeout(winnerFxTimer.id);
  winnerFxTimer.id = setTimeout(() => {
    els.winnerFx.classList.remove('is-run');
    winnerFxTimer.id = 0;
  }, 4800);
}

/* ------------------------------------------------- v13 natural-win fx ---- */
/**
 * v13 — when the hand is won by a NATURAL (two-card 8 or 9, no tie):
 *   · a happy voice announces "내추럴! 플레이어 윈!" / "내추럴! 뱅커 윈!" (audio.playNaturalWin — follows 🔊 mute)
 *   · gold + blue (player) / gold + red (banker) firework spark bursts pop across the table
 *   · a shower of ~12–18 random classic deck cards (assets/cards/*.png) flutters down from above
 * Everything is drawn on #naturalFx (fixed canvas, pointer-events: none) for ~2.6 s,
 * then fades out cleanly so the next round's clicks are never blocked.
 */
const naturalFx = {
  running: false, raf: 0, runs: 0, lastWinner: null, parts: [], cards: [], bursts: [],
  imgs: null, startedAt: 0, until: 0, theme: null, ctx: null, dpr: 1, W: 0, H: 0,
  peakParts: 0, firedBursts: 0, cardsDrawn: 0,
};

function naturalCardPool() {
  if (naturalFx.imgs) return naturalFx.imgs;
  naturalFx.imgs = allCardFaceSrcs().map((src) => {
    const im = new Image();
    im.src = src;
    return im;
  });
  return naturalFx.imgs;
}

function playNaturalFx(winner, { jackpot = false } = {}) {
  const cv = els.naturalFx;
  if (!cv || !cv.getContext) return false;
  const ctx = cv.getContext('2d');
  if (!ctx) return false;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = window.innerWidth;
  const H = window.innerHeight;
  cv.width = Math.round(W * dpr);
  cv.height = Math.round(H * dpr);
  cv.classList.add('is-on');
  const now = performance.now();
  const rnd = (a, b) => a + Math.random() * (b - a);
  naturalFx.startedAt = now;
  naturalFx.until = now + (jackpot ? 3300 : 2700);
  naturalFx.lastWinner = winner;
  naturalFx.jackpot = jackpot;
  naturalFx.runs += 1;
  naturalFx.peakParts = 0;
  naturalFx.firedBursts = 0;
  naturalFx.cardsDrawn = 0;
  naturalFx.theme = jackpot
    ? { a: '#ffd66b', b: '#ffe9ad', c: '#7fe9ff', accent: '#ffd66b' }
    : winner === 'banker'
    ? { a: '#ff5a4a', b: '#ff8a6a', c: '#ffd66b', accent: '#ff6a55' }
    : { a: '#5aa8ff', b: '#9bd0ff', c: '#ffd66b', accent: '#6fb6ff' };
  // fireworks: 5 staggered bursts across the upper-middle of the table (7 for JACKPOT ×10!)
  const bt = jackpot ? [0, 180, 360, 560, 760, 980, 1180] : [0, 240, 480, 760, 1020];
  const bx = jackpot ? [0.14, 0.86, 0.5, 0.28, 0.72, 0.45, 0.58] : [0.16, 0.5, 0.83, 0.31, 0.69];
  const by = jackpot ? [0.32, 0.32, 0.18, 0.42, 0.42, 0.5, 0.24] : [0.3, 0.2, 0.3, 0.4, 0.42];
  naturalFx.bursts = bt.map((dt, k) => ({
    t: now + dt,
    x: W * (bx[k] + rnd(-0.04, 0.04)),
    y: H * (by[k] + rnd(-0.03, 0.03)),
    fired: false,
    power: k === 1 || k === 2 ? 1.15 : 0.86,
  }));
  naturalFx.parts = [];
  // card shower: ~14 (mobile) / 22 (desktop) random cards from the authentic 52-card deck
  const pool = naturalCardPool();
  const N = W < 520 ? 14 : 22;
  naturalFx.cards = [];
  for (let i = 0; i < N; i++) {
    const im = pool[Math.floor(Math.random() * pool.length)];
    const wpx = Math.max(32, Math.min(68, W * 0.06)) * rnd(0.9, 1.25);
    naturalFx.cards.push({
      im,
      wpx,
      hpx: wpx * (293 / 210),
      x: rnd(W * 0.03, W * 0.97),
      y: rnd(-H * 0.38, -H * 0.04),
      vx: rnd(-36, 36),
      vy: rnd(205, 340),
      rot: rnd(-Math.PI, Math.PI),
      vr: rnd(-2.6, 2.6),
      sway: rnd(12, 32),
      swayF: rnd(1.6, 2.9),
      swayP: rnd(0, Math.PI * 2),
      spin: rnd(0.6, 1.5),
      spinP: rnd(0, Math.PI * 2),
      delay: rnd(0, 300),
      born: 0,
    });
  }
  naturalFx.ctx = ctx;
  naturalFx.dpr = dpr;
  naturalFx.W = W;
  naturalFx.H = H;
  if (!naturalFx.running) {
    naturalFx.running = true;
    naturalFx.raf = requestAnimationFrame(naturalFxStep);
  }
  return true;
}

function naturalFxStep(now) {
  const fx = naturalFx;
  const ctx = fx.ctx;
  const cv = els.naturalFx;
  if (!ctx || !cv) { fx.running = false; return; }
  const W = fx.W;
  const H = fx.H;
  const dpr = fx.dpr;
  const t = now - fx.startedAt;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.scale(dpr, dpr);

  // --- firework bursts ---
  for (const b of fx.bursts) {
    if (b.fired || now < b.t) continue;
    b.fired = true;
    fx.firedBursts += 1;
    const n = Math.round(104 * b.power + 30);
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2 + Math.random() * 0.3;
      const sp = (92 + Math.random() * 265) * b.power;
      const r = Math.random();
      const col = r < 0.4 ? fx.theme.c : r < 0.72 ? fx.theme.a : fx.theme.b;
      fx.parts.push({
        x: b.x, y: b.y,
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
        age: 0, life: 720 + Math.random() * 820,
        r: 1.5 + Math.random() * 2.2,
        col, tw: Math.random() * Math.PI * 2, flash: false,
      });
    }
    fx.parts.push({ x: b.x, y: b.y, vx: 0, vy: 0, age: 0, life: 330, r: 40 * b.power, col: '#fff3c8', tw: 0, flash: true });
    fx.parts.push({ x: b.x, y: b.y, vx: 0, vy: 0, age: 0, life: 440, r: 96 * b.power, col: fx.theme.c, tw: 0, ring: true });
  }

  // --- particles (additive glow) ---
  ctx.globalCompositeOperation = 'lighter';
  const dt = 1 / 60;
  const keep = [];
  for (const p of fx.parts) {
    p.age += 16.7;
    if (p.age >= p.life) continue;
    if (!p.flash && !p.ring) {
      p.vx *= 0.984;
      p.vy = p.vy * 0.984 + 150 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    const k = 1 - p.age / p.life;
    let alpha = Math.min(1, p.age < 55 ? p.age / 55 : 1) * Math.pow(k, 1.35);
    if (!p.flash && !p.ring) alpha *= 0.72 + 0.28 * Math.sin(now * 0.03 + p.tw);
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    if (p.ring) {
      const rr = p.r * (0.18 + 0.82 * (1 - k * k));
      ctx.strokeStyle = p.col;
      ctx.lineWidth = Math.max(1, 3.2 * k);
      ctx.beginPath();
      ctx.arc(p.x, p.y, rr, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.flash) {
      const rad = p.r * (0.55 + 0.85 * (p.age / p.life));
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rad);
      g.addColorStop(0, 'rgba(255,246,214,0.95)');
      g.addColorStop(0.42, 'rgba(255,214,107,0.5)');
      g.addColorStop(1, 'rgba(255,214,107,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = p.col;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      // soft glow halo
      ctx.globalAlpha *= 0.3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * 3.2, 0, Math.PI * 2);
      ctx.fill();
      // falling spark trail
      ctx.globalAlpha *= 1.1;
      ctx.strokeStyle = p.col;
      ctx.lineWidth = p.r * 1.1;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.05, p.y - p.vy * 0.05);
      ctx.stroke();
    }
    keep.push(p);
  }
  fx.parts = keep;
  if (fx.parts.length > fx.peakParts) fx.peakParts = fx.parts.length;
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;

  // --- card shower ---
  const remain = fx.until - now;
  const cardAlpha = remain < 560 ? Math.max(0, remain / 560) : 1;
  let drawn = 0;
  for (const c of fx.cards) {
    if (t < c.delay) continue;
    if (!c.born) c.born = now;
    const ct = (now - c.born) / 1000;
    const yy = c.y + c.vy * ct;
    const xx = c.x + c.vx * ct + Math.sin(ct * c.swayF + c.swayP) * c.sway;
    if (yy > H + c.hpx) continue;
    ctx.save();
    ctx.globalAlpha = cardAlpha * Math.max(0.25, 0.97 - Math.min(0.28, ct * 0.11));
    ctx.translate(xx, yy);
    ctx.rotate(c.rot + c.vr * ct);
    ctx.scale(0.8 + 0.2 * Math.cos(ct * c.spin * 2 + c.spinP), 1);
    if (c.im && c.im.complete && c.im.naturalWidth) {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 5;
      ctx.drawImage(c.im, -c.wpx / 2, -c.hpx / 2, c.wpx, c.hpx);
    }
    ctx.restore();
    drawn += 1;
  }
  fx.cardsDrawn = drawn;

  if (now < fx.until) {
    fx.raf = requestAnimationFrame(naturalFxStep);
  } else {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    cv.classList.remove('is-on');
    fx.running = false;
    fx.parts = [];
    fx.cards = [];
    fx.bursts = [];
    fx.ctx = null;
  }
}

function naturalFxState() {
  return {
    running: naturalFx.running,
    runs: naturalFx.runs,
    lastWinner: naturalFx.lastWinner,
    jackpot: !!naturalFx.jackpot,
    theme: naturalFx.theme ? { ...naturalFx.theme } : null,
    parts: naturalFx.parts.length,
    peakParts: naturalFx.peakParts,
    bursts: naturalFx.bursts.length,
    firedBursts: naturalFx.firedBursts,
    cards: naturalFx.cards.length,
    cardsDrawn: naturalFx.cardsDrawn,
    remainingMs: naturalFx.running ? Math.max(0, Math.round(naturalFx.until - performance.now())) : 0,
    canvasOn: !!(els.naturalFx && els.naturalFx.classList.contains('is-on')),
    canvas: els.naturalFx ? { w: els.naturalFx.width, h: els.naturalFx.height, pe: getComputedStyle(els.naturalFx).pointerEvents } : null,
  };
}

/* ------------------------------------------------- v11 dealer chip tray --- */
/** Top-centre dealer tray: five real denomination chip stacks in a black acrylic rack. */
function buildDealerTray() {
  if (!els.dealerTrayWell) return;
  const cols = [1000, 5000, 10000, 50000, 100000]; // v22 — 1K · 5K · 10K · 50K · 100K
  els.dealerTrayWell.innerHTML = cols
    .map((d) => {
      const c = CHIP_COLORS[d];
      return `<span class="tray-col" data-denom="${d}">
        <i class="tray-lip" style="--j:2;--cd:${c.deep};--ce:${c.edge}"></i>
        <i class="tray-lip" style="--j:1;--cd:${c.color};--ce:${c.edge}"></i>
        <span class="tray-chip">${chipSVG(d)}</span>
      </span>`;
    })
    .join('');
}

/**
 * v11 — chip sweep after every settled hand (runs BEFORE SETTLE clears the bet markers,
 * so the real chip rectangles are used; the flying clones live in the fixed #chipFly layer):
 *   · house win  → the losing bet chips glide slowly (~0.85–0.95s) across the felt
 *                  into the top-centre DEALER CHIP TRAY, then the tray pulses.
 *   · player win → the winning bet chips glide gently (~0.9–1.05s, smooth ease-out)
 *                  down into the player's own chip dock, with the dealer's payout
 *                  chips leaving the tray and joining them on the way down.
 */
const CHIP_FLY = {
  lose: { base: 850, extra: 100, stagger: 40, lead: 40, ease: 'cubic-bezier(0.42, 0.0, 0.24, 1)' },
  win: { base: 920, extra: 130, stagger: 55, lead: 60, ease: 'cubic-bezier(0.32, 0.04, 0.2, 1)' },
  pay: { base: 1000, extra: 60, stagger: 90, lead: 190, ease: 'cubic-bezier(0.32, 0.04, 0.2, 1)' },
  // v26 (fix) — TIE 푸시: PLAYER / BANKER 원금 칩이 딜러 트레이가 아닌 '내 칩 독'으로 그대로 돌아온다
  push: { base: 880, extra: 90, stagger: 55, lead: 30, ease: 'cubic-bezier(0.32, 0.04, 0.2, 1)' },
};

function sweepRoundChips(round) {
  const layer = els.chipFly;
  const tray = els.dealerTray;
  const dock = els.chips;
  if (!layer || !round || !Array.isArray(round.payouts)) return;
  const center = (el, fy = 0.5) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (!(r.width > 0) || !(r.height > 0)) return null;
    return { x: r.left + r.width * 0.5, y: r.top + r.height * fy };
  };
  const trayP = center(tray, 0.52);
  const dockP = center(dock, 0.5);
  // v27 — 온라인 2인 방: 상대 좌석(seatIdx !== mySeat)의 win/push/배당 칩은 내 칩 독이 아니라
  //   상단 방 바의 상대방 상태 칩/닉네임(ob-chip[data-seat]) 쪽으로 날아간다 (내 칩 자리로 0개).
  //   · lose 칩은 좌석 무관 상단 딜러 칩 트레이로 수거. · 로컬 1·2인은 모든 좌석이 내 좌석.
  const cur = adapter && adapter.getSnapshot ? adapter.getSnapshot() : snap;
  const onlineOn = !!(cur && cur.online && cur.online.active);
  const mySeatIdx = onlineOn ? cur.online.mySeat : -1;
  const peerP = (seatIdx) => {
    if (!onlineOn) return dockP;
    const chip = els.obSeats ? els.obSeats.querySelector(`.ob-chip[data-seat="${seatIdx}"]`) : null;
    return center(chip, 0.5) || center(els.onlineBar, 0.5) || center(els.topbar, 0.5) || dockP;
  };
  const flies = [];
  round.payouts.forEach((pay, seatIdx) => {
    const spots = pay.spots || {};
    const mine = !onlineOn || seatIdx === mySeatIdx; // 내 좌석인가 (상대 좌석 칩은 내 칩 독으로 보내지 않는다)
    const winP = mine ? dockP : peerP(seatIdx);
    for (const spot of BET_SPOTS) {
      const sp = spots[spot];
      if (!sp || !(sp.stake > 0)) continue;
      // v26 (fix) — TIE 결과: PLAYER / BANKER 베팅은 PUSH(원금 100% 반환). 칩을 딜러 트레이로 절대 쓸어가지 않고
      //   내 칩 독으로 그대로 돌려보낸다 (kind 'push' → dockEnd · 트레이 is-hit 0회).
      const isPush = sp.outcome === 'push' && (spot === 'player' || spot === 'banker');
      if (sp.outcome !== 'lose' && sp.outcome !== 'win' && !isPush) continue;
      const box = els.betBoard.querySelector(`[data-markers="${spot}"]`);
      const stack = box ? box.querySelector(`.bet-stack[data-seat="${seatIdx + 1}"]`) : null;
      if (!stack) continue;
      const chips = Array.from(stack.querySelectorAll('.stack-chip'));
      const to = sp.outcome === 'lose' ? trayP : winP;
      if (!to) continue;
      for (const chip of chips) {
        const r = chip.getBoundingClientRect();
        if (!(r.width > 0)) continue;
        flies.push({ html: chip.innerHTML, r, to, mine, kind: sp.outcome === 'lose' ? 'lose' : isPush ? 'push' : 'win' });
      }
      // dealer pays a win: a payout chip leaves the tray and joins the chips down to the winner's side
      if (sp.outcome === 'win' && trayP && winP && sp.profit > 0) {
        const base = chips.length ? chips[chips.length - 1].getBoundingClientRect() : null;
        const w = base && base.width > 0 ? base.width : 34;
        const pays = chipStackFor(sp.profit).slice(0, 2);
        pays.forEach((denom, k) => {
          flies.push({
            html: chipSVG(denom),
            r: { left: trayP.x - w / 2, top: trayP.y - w / 2 + (k ? 3 : 0), width: w, height: w },
            to: winP,
            mine,
            kind: 'pay',
          });
        });
      }
    }
  });
  if (!flies.length) return;

  layer.innerHTML = '';
  const idx = { lose: 0, win: 0, pay: 0, push: 0 };
  const nodes = flies.map((f) => {
    const n = document.createElement('span');
    n.className = `fly-chip is-${f.kind}`;
    n.style.left = `${f.r.left.toFixed(1)}px`;
    n.style.top = `${f.r.top.toFixed(1)}px`;
    n.style.width = `${f.r.width.toFixed(1)}px`;
    n.style.height = `${f.r.height.toFixed(1)}px`;
    n.innerHTML = f.html;
    layer.appendChild(n);
    const j = idx[f.kind]++;
    return { n, r: f.r, to: f.to, kind: f.kind, j, mine: f.mine };
  });

  requestAnimationFrame(() => {
    let trayEnd = 0;
    let dockEnd = 0;
    let peerEnd = 0;
    nodes.forEach(({ n, r, to, kind, j, mine }) => {
      const cfg = CHIP_FLY[kind];
      const dx = to.x - (r.left + r.width / 2);
      const dy = to.y - (r.top + r.height / 2);
      const delay = cfg.lead + j * cfg.stagger;
      const dur = cfg.base + Math.min(cfg.extra, j * 35);
      const arc = (j % 2 ? 1 : -1) * (kind === 'lose' ? 16 + (j % 3) * 8 : kind === 'push' ? 10 + (j % 3) * 5 : 12 + (j % 3) * 7);
      const end = delay + dur;
      if (kind === 'lose') trayEnd = Math.max(trayEnd, end);
      else if (mine) dockEnd = Math.max(dockEnd, end);
      else peerEnd = Math.max(peerEnd, end);
      let frames;
      if (kind === 'lose') {
        frames = [
          { transform: 'translate(0px, 0px) scale(1) rotate(0deg)', opacity: 1, offset: 0 },
          { transform: `translate(${(dx * 0.48).toFixed(1)}px, ${(dy * 0.52 + arc).toFixed(1)}px) scale(0.9) rotate(${(arc * 0.7).toFixed(1)}deg)`, opacity: 1, offset: 0.55 },
          { transform: `translate(${(dx * 0.92).toFixed(1)}px, ${(dy * 0.94).toFixed(1)}px) scale(0.6) rotate(${(arc * 1.2).toFixed(1)}deg)`, opacity: 0.96, offset: 0.9 },
          { transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(0.36) rotate(${(arc * 1.4).toFixed(1)}deg)`, opacity: 0, offset: 1 },
        ];
      } else if (kind === 'win') {
        frames = [
          { transform: 'translate(0px, 0px) scale(1) rotate(0deg)', opacity: 1, offset: 0 },
          { transform: `translate(${(dx * 0.5).toFixed(1)}px, ${(dy * 0.5 + arc).toFixed(1)}px) scale(0.9) rotate(${(arc * 0.7).toFixed(1)}deg)`, opacity: 1, offset: 0.5 },
          { transform: `translate(${(dx * 0.95).toFixed(1)}px, ${(dy * 0.95).toFixed(1)}px) scale(0.72) rotate(${(arc * 1.1).toFixed(1)}deg)`, opacity: 0.92, offset: 0.86 },
          { transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(0.52) rotate(${(arc * 1.2).toFixed(1)}deg)`, opacity: 0, offset: 1 },
        ];
      } else if (kind === 'push') {
        // v26 — TIE 푸시 반환: 비슷한 결의 부드러운 호를 그리며 내 칩 독으로 돌아온다 (딜러 트레이 행 0)
        frames = [
          { transform: 'translate(0px, 0px) scale(1) rotate(0deg)', opacity: 1, offset: 0 },
          { transform: `translate(${(dx * 0.5).toFixed(1)}px, ${(dy * 0.5 + arc).toFixed(1)}px) scale(0.92) rotate(${(arc * 0.5).toFixed(1)}deg)`, opacity: 1, offset: 0.5 },
          { transform: `translate(${(dx * 0.95).toFixed(1)}px, ${(dy * 0.95).toFixed(1)}px) scale(0.76) rotate(${(arc * 0.8).toFixed(1)}deg)`, opacity: 0.94, offset: 0.86 },
          { transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(0.58) rotate(${(arc * 0.9).toFixed(1)}deg)`, opacity: 0, offset: 1 },
        ];
      } else {
        frames = [
          { transform: 'translate(0px, 0px) scale(0.52) rotate(0deg)', opacity: 0, offset: 0 },
          { transform: `translate(${(dx * 0.06).toFixed(1)}px, ${(dy * 0.05).toFixed(1)}px) scale(0.8) rotate(0deg)`, opacity: 1, offset: 0.14 },
          { transform: `translate(${(dx * 0.55).toFixed(1)}px, ${(dy * 0.52 + arc).toFixed(1)}px) scale(0.82) rotate(${(arc * 0.6).toFixed(1)}deg)`, opacity: 1, offset: 0.52 },
          { transform: `translate(${(dx * 0.96).toFixed(1)}px, ${(dy * 0.96).toFixed(1)}px) scale(0.72) rotate(${(arc * 1.0).toFixed(1)}deg)`, opacity: 0.92, offset: 0.88 },
          { transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(0.52) rotate(${(arc * 1.1).toFixed(1)}deg)`, opacity: 0, offset: 1 },
        ];
      }
      const anim = n.animate(frames, { duration: dur, delay, easing: cfg.ease, fill: 'forwards' });
      anim.onfinish = () => n.remove();
    });
    if (trayEnd > 0) {
      setTimeout(() => {
        if (!els.dealerTray) return;
        els.dealerTray.classList.remove('is-hit');
        void els.dealerTray.offsetWidth;
        els.dealerTray.classList.add('is-hit');
        audio.play('chip');
        setTimeout(() => els.dealerTray.classList.remove('is-hit'), 640);
      }, Math.max(0, trayEnd - 90));
    }
    if (dockEnd > 0) {
      setTimeout(() => {
        audio.play('chip');
        if (els.chips) {
          els.chips.classList.remove('is-land');
          void els.chips.offsetWidth;
          els.chips.classList.add('is-land');
          setTimeout(() => els.chips && els.chips.classList.remove('is-land'), 520);
        }
      }, Math.max(0, dockEnd - 60));
    }
    // v27 — 상대방 당첨/푸시 칩이 상대 상태 칩에 도착: 내 칩 독 펄스(is-land) 없이 칩 소리만
    if (peerEnd > 0) {
      setTimeout(() => {
        audio.play('chip');
      }, Math.max(0, peerEnd - 60));
    }
  });
  audio.play('chipStack');
}


/* ═══════════════════ v23 — JACKPOT MISSION ×10 ═══════════════════
 * 5~10판마다 랜덤 1번 (state.js: nextRound = round + 5..10), 직전 판이 끝나고 다음 판이 딜되는 순간:
 *   0 ~ 2.2 s   테이블 전체 짧은 진동(0.7 s) + 마호가니 테두리를 따라 골드·시안 전기 아크(지지직-!)
 *               + 중앙 옵시디언·브러시드 골드 명패 'JACKPOT MISSION ×10' + 내추럴 2장 미션 카드
 *               + 확정 말 울음 1번 + 합성 전기 스파크 사운드
 *   2.2 ~ 2.75 s 좌상단 빈 펠트(딜러 칩 트레이 왼쪽 — 모바일은 트레이 바로 아래 좌측)로 스르륵 축소 주차
 *   ~ 정산        주차된 미니 캡슐(미션 2장 + ×10 반짝) + 전기 아크가 그 판이 끝날 때까지 유지 → 정산 순간 깔끔 소멸
 * ========================================================================== */
const JACKPOT_TIMING = { centerMs: 2200, parkMs: 600, fadeMs: 520 };
const JP_RIM = { cx: 672, cy: 380, a: 728, b: 352, n: 2.5 };
const jackpotArc = { on: false, raf: 0, frames: 0, ctx: null, lastDraw: 0 };

/** Same superellipse as the mahogany rail (#artRail) → the electric arcs hug the table border. */
function jpRimPoint(t) {
  const c = Math.cos(t);
  const s = Math.sin(t);
  const e = 2 / JP_RIM.n;
  return {
    x: JP_RIM.cx + JP_RIM.a * Math.sign(c) * Math.pow(Math.abs(c), e),
    y: JP_RIM.cy + JP_RIM.b * Math.sign(s) * Math.pow(Math.abs(s), e),
  };
}

const JP_BOLTS = [
  { color: '#ffd97a', core: '#fff0c4', alpha: 0.92, width: 3.2 },
  { color: '#63e4ff', core: '#c9f8ff', alpha: 0.88, width: 2.6 },
  { color: '#ffc85c', core: '#ffe9b4', alpha: 0.86, width: 2.2 },
  { color: '#8deeff', core: '#e2fcff', alpha: 0.84, width: 2.0 },
];

function drawJackpotArcs(ctx, now) {
  const W = 1344;
  const H = 756;
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const T = Math.PI * 2;
  const rimN = 240;
  const pulse = 0.6 + 0.4 * Math.abs(Math.sin(now * 0.0052));
  // restless rim trace (full loop) — thin cyan glow + flickering gold hairline right on the mahogany border
  for (let pass = 0; pass < 2; pass++) {
    ctx.beginPath();
    for (let i = 0; i <= rimN; i++) {
      const p = jpRimPoint((i / rimN) * T);
      const dx = p.x - JP_RIM.cx;
      const dy = p.y - JP_RIM.cy;
      const len = Math.hypot(dx, dy) || 1;
      const j = (Math.random() - 0.5) * (pass === 0 ? 7 : 3.5);
      const x = p.x + (dx / len) * j;
      const y = p.y + (dy / len) * j;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = pass === 0 ? '#63e4ff' : '#ffd97a';
    ctx.lineWidth = pass === 0 ? 5.4 : 1.7;
    ctx.globalAlpha = (pass === 0 ? 0.3 : 0.7) * pulse;
    ctx.stroke();
  }
  // jagged lightning bolts riding random stretches of the rim
  for (let b = 0; b < 5; b++) {
    const spec = JP_BOLTS[b % JP_BOLTS.length];
    const start = Math.random() * T;
    const span = T * (0.2 + Math.random() * 0.3);
    const steps = 24 + Math.floor(Math.random() * 12);
    const amp = 13 + Math.random() * 17;
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const p = jpRimPoint(start + span * u);
      const dx = p.x - JP_RIM.cx;
      const dy = p.y - JP_RIM.cy;
      const len = Math.hypot(dx, dy) || 1;
      const env = Math.sin(Math.PI * u);
      const r = Math.random();
      const spike = (r < 0.2 ? (Math.random() - 0.5) * 2.3 : r < 0.45 ? (Math.random() < 0.5 ? -1 : 1) * 0.6 : Math.random() - 0.5) * amp * (0.3 + env);
      pts.push({ x: p.x + (dx / len) * spike, y: p.y + (dy / len) * spike });
    }
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.strokeStyle = spec.color;
    ctx.lineWidth = spec.width * 4.6;
    ctx.globalAlpha = spec.alpha * 0.36;
    ctx.stroke();
    ctx.strokeStyle = spec.core;
    ctx.lineWidth = spec.width;
    ctx.globalAlpha = spec.alpha;
    ctx.stroke();
    // an occasional short fork off the bolt
    if (pts.length > 8) {
      const k = 4 + Math.floor(Math.random() * (pts.length - 8));
      const base = pts[k];
      const ang = Math.random() * T;
      const fl = 16 + Math.random() * 22;
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(base.x + Math.cos(ang) * fl * 0.5 + (Math.random() - 0.5) * 10, base.y + Math.sin(ang) * fl * 0.5 + (Math.random() - 0.5) * 10);
      ctx.lineTo(base.x + Math.cos(ang) * fl, base.y + Math.sin(ang) * fl);
      ctx.strokeStyle = spec.core;
      ctx.lineWidth = Math.max(1, spec.width * 0.55);
      ctx.globalAlpha = spec.alpha * 0.85;
      ctx.stroke();
    }
  }
  ctx.restore();
}

function startJackpotArcs() {
  const cv = els.jackpotArc;
  if (!cv || !cv.getContext) return;
  const ctx = cv.getContext('2d');
  if (!ctx) return;
  jackpotArc.ctx = ctx;
  jackpotArc.on = true;
  jackpotArc.frames = 0;
  jackpotArc.lastDraw = 0;
  cv.classList.add('is-on');
  if (jackpotArc.raf) cancelAnimationFrame(jackpotArc.raf);
  const loop = (now) => {
    if (!jackpotArc.on) return;
    if (now - jackpotArc.lastDraw >= 33) {
      jackpotArc.lastDraw = now;
      drawJackpotArcs(jackpotArc.ctx, now);
      jackpotArc.frames += 1;
    }
    jackpotArc.raf = requestAnimationFrame(loop);
  };
  jackpotArc.raf = requestAnimationFrame(loop);
}

function stopJackpotArcs({ clear = true, fadeMs = 420 } = {}) {
  jackpotArc.on = false;
  if (jackpotArc.raf) {
    cancelAnimationFrame(jackpotArc.raf);
    jackpotArc.raf = 0;
  }
  const cv = els.jackpotArc;
  if (cv) cv.classList.remove('is-on');
  if (clear) {
    const paint = () => {
      try {
        const ctx = jackpotArc.ctx || (cv && cv.getContext ? cv.getContext('2d') : null);
        if (ctx && cv) ctx.clearRect(0, 0, cv.width, cv.height);
      } catch (_e) {
        /* ignore */
      }
      jackpotArc.ctx = null;
    };
    if (fadeMs > 0) setTimeout(paint, fadeMs);
    else paint();
  }
}

function clearJackpotTimers() {
  const j = view.jackpot;
  for (const k of ['parkTimer', 'hideTimer', 'leaveTimer']) {
    if (j[k]) {
      clearTimeout(j[k]);
      j[k] = null;
    }
  }
}

function paintJackpotCards(cards) {
  const img = (c) => `<img src="${cardFaceSrc(c)}" alt="${cardGlyphLabel(c)}" draggable="false">`;
  document.querySelectorAll('#jackpotPlaque .jp-card').forEach((el, i) => {
    el.innerHTML = cards[i] ? img(cards[i]) : '';
  });
  document.querySelectorAll('#jackpotMini .jp-mini-card').forEach((el, i) => {
    el.innerHTML = cards[i] ? img(cards[i]) : '';
  });
}

/** Mission round dealt → 0~2.2 s centre plaque + quake + rim arcs + audio; then park top-left. */
function beginJackpotMission(round) {
  if (!round || !round.mission || !Array.isArray(round.mission.cards) || round.mission.cards.length < 2) return false;
  const cards = round.mission.cards.map((c) => ({ r: c.r, s: c.s }));
  clearJackpotTimers();
  const j = view.jackpot;
  j.active = true;
  j.roundId = round.id;
  j.cards = cards;
  j.phase = 'center';
  paintJackpotCards(cards);

  els.jackpotFx.hidden = false;
  els.jackpotFx.classList.remove('is-leaving');
  els.jackpotPlaque.hidden = false;
  els.jackpotPlaque.classList.remove('is-parked', 'is-on');
  els.jackpotPlaque.style.removeProperty('--jp-dx');
  els.jackpotPlaque.style.removeProperty('--jp-dy');
  els.jackpotPlaque.style.removeProperty('--jp-park-scale');
  els.jackpotMini.hidden = true;
  els.jackpotMini.classList.remove('is-show');
  void els.jackpotPlaque.offsetWidth;
  els.jackpotPlaque.classList.add('is-on');

  // 1) table-wide short quake (v25 — 1.05 s · ±11 px · ±8 px · ±0.95° · scale 1.022 — 누가 봐도 확 들썩인다)
  els.tableZone.classList.remove('is-jp-shake');
  void els.tableZone.offsetWidth;
  els.tableZone.classList.add('is-jp-shake');
  setTimeout(() => els.tableZone.classList.remove('is-jp-shake'), 1100);

  // 2) gold · cyan electric arcs along the mahogany rim — kept until the round ends
  startJackpotArcs();

  // 3) audio: v25 이벤트 BGM (assets/jackpot-event-bgm.mp3 — 평상시 mystic 0.4s 페이드아웃 → 0.4s 페이드인 루프)
  //    + 확정 말 울음 1번 + 합성 전기 지지직 스파크 (muted / autoplay-blocked → no error)
  audio.startEventBgm();
  audio.playJackpotNeigh();
  audio.playJackpotSpark();

  // 4) 2.2 s → shrink & glide to the top-left empty felt
  j.parkTimer = setTimeout(() => {
    j.parkTimer = null;
    parkJackpotMission();
  }, JACKPOT_TIMING.centerMs);
  return true;
}

function parkJackpotMission() {
  const j = view.jackpot;
  if (!j.active || j.phase !== 'center') return;
  j.phase = 'parked';
  const plaque = els.jackpotPlaque;
  const mini = els.jackpotMini;
  // measure the plaque (centre pose) and the parked capsule in the same local space → exact glide
  const pr = plaque.getBoundingClientRect();
  mini.hidden = false;
  mini.classList.remove('is-show');
  const mr = mini.getBoundingClientRect();
  const k = pr.width / (plaque.offsetWidth || pr.width) || 1;
  const dx = mr.left + mr.width / 2 - (pr.left + pr.width / 2);
  const dy = mr.top + mr.height / 2 - (pr.top + pr.height / 2);
  plaque.style.setProperty('--jp-dx', `${(dx / k).toFixed(1)}px`);
  plaque.style.setProperty('--jp-dy', `${(dy / k).toFixed(1)}px`);
  plaque.style.setProperty('--jp-park-scale', Math.max(0.08, Math.min(1, mr.height / (pr.height || 1))).toFixed(3));
  plaque.classList.remove('is-on');
  plaque.classList.add('is-parked');
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (view.jackpot.active && view.jackpot.phase === 'parked') mini.classList.add('is-show');
    })
  );
  j.hideTimer = setTimeout(() => {
    j.hideTimer = null;
    if (view.jackpot.phase === 'parked') {
      plaque.hidden = true;
      plaque.classList.remove('is-parked');
    }
  }, JACKPOT_TIMING.parkMs + 60);
}

function endJackpotMission({ immediate = false } = {}) {
  const j = view.jackpot;
  const wasAnything = j.active || (els.jackpotFx && !els.jackpotFx.hidden);
  j.active = false;
  j.phase = 'idle';
  clearJackpotTimers();
  els.tableZone.classList.remove('is-jp-shake');
  stopJackpotArcs({ clear: true, fadeMs: immediate ? 0 : 430 });
  // v25 — 이벤트 종료(정산 완료 · 슈 셔플): 이벤트 BGM 0.8 s 페이드아웃 정지 + 평상시 mystic-bgm 0.8 s 페이드인 복귀
  audio.stopEventBgm();
  if (!wasAnything) return;
  if (immediate) {
    els.jackpotFx.hidden = true;
    els.jackpotFx.classList.remove('is-leaving');
    els.jackpotPlaque.hidden = true;
    els.jackpotPlaque.classList.remove('is-on', 'is-parked');
    els.jackpotMini.hidden = true;
    els.jackpotMini.classList.remove('is-show');
    return;
  }
  els.jackpotFx.classList.add('is-leaving');
  els.jackpotMini.classList.remove('is-show');
  j.leaveTimer = setTimeout(() => {
    j.leaveTimer = null;
    if (view.jackpot.active) return;
    els.jackpotFx.hidden = true;
    els.jackpotFx.classList.remove('is-leaving');
    els.jackpotPlaque.hidden = true;
    els.jackpotPlaque.classList.remove('is-on', 'is-parked');
    els.jackpotMini.hidden = true;
  }, JACKPOT_TIMING.fadeMs);
}

function maybeStartJackpotMission(round) {
  if (!round || !round.mission || !Array.isArray(round.mission.cards) || round.mission.cards.length < 2) return;
  if (view.jackpot.active && view.jackpot.roundId === round.id) return;
  beginJackpotMission(round);
}

/* ---- v23 verification / demo hooks (no UI buttons) ---- */
function normalizeHookCards(cards) {
  if (cards == null) return undefined;
  if (!Array.isArray(cards) || cards.length !== 2) return null;
  const out = [];
  for (const raw of cards) {
    if (typeof raw === 'string') {
      const s = raw.slice(-1).toUpperCase();
      const r = raw.slice(0, -1).toUpperCase();
      if (!r || !s) return null;
      out.push({ r, s });
    } else if (raw && typeof raw === 'object' && raw.r && raw.s) {
      out.push({ r: String(raw.r).toUpperCase(), s: String(raw.s).toUpperCase() });
    } else {
      return null;
    }
  }
  return out;
}

function triggerJackpotMission(cards) {
  const c = normalizeHookCards(cards);
  if (c === null) return { ok: false, reason: 'bad-cards' };
  const res = adapter.sendAction(c === undefined ? { type: 'FORCE_JACKPOT_MISSION' } : { type: 'FORCE_JACKPOT_MISSION', cards: c });
  if (!res.ok) return res;
  const s = adapter.getSnapshot();
  if (res.mode === 'current' && s.round && s.round.mission) {
    beginJackpotMission(s.round);
    return { ok: true, mode: 'current', roundNo: s.round.roundNo, cards: s.round.mission.cards, multiplier: s.round.mission.multiplier };
  }
  return { ok: true, mode: 'next', nextRound: res.nextRound, cards: res.cards };
}

function setJackpotMission(cards) {
  const c = normalizeHookCards(cards);
  if (c === null) return { ok: false, reason: 'bad-cards' };
  const res = adapter.sendAction(c === undefined ? { type: 'SET_JACKPOT_MISSION', cards: null } : { type: 'SET_JACKPOT_MISSION', cards: c });
  return res;
}

function setJackpotNextRound(roundNo) {
  return adapter.sendAction({ type: 'SET_JACKPOT_NEXT', roundNo });
}

function jackpotStateSnapshot() {
  const s = adapter.getSnapshot();
  const rect = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { l: +r.left.toFixed(1), t: +r.top.toFixed(1), r: +r.right.toFixed(1), b: +r.bottom.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) };
  };
  const cv = els.jackpotArc;
  let alphaPixels = 0;
  let goldPixels = 0;
  let cyanPixels = 0;
  if (cv && cv.getContext) {
    try {
      const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
      for (let i = 0; i < d.length; i += 4 * 7) {
        const a = d[i + 3];
        if (a <= 20) continue;
        alphaPixels += 1;
        const r = d[i];
        const g = d[i + 1];
        const b = d[i + 2];
        if (r > 170 && r - b > 34) goldPixels += 1;
        if (b > 170 && g > 150 && r < 195) cyanPixels += 1;
      }
    } catch (_e) {
      /* ignore */
    }
  }
  return {
    active: view.jackpot.active,
    phase: view.jackpot.phase,
    roundId: view.jackpot.roundId,
    cards: view.jackpot.cards ? view.jackpot.cards.map((c) => ({ r: c.r, s: c.s })) : null,
    mission: s.round && s.round.mission ? JSON.parse(JSON.stringify(s.round.mission)) : null,
    nextRound: s.jackpot ? s.jackpot.nextRound : null,
    roundNo: s.roundNo,
    tableRoundNo: s.round ? s.round.roundNo : null,
    arcs: { on: jackpotArc.on, frames: jackpotArc.frames, canvasOn: !!(cv && cv.classList.contains('is-on')), alphaPixels, goldPixels, cyanPixels },
    shake: els.tableZone.classList.contains('is-jp-shake'),
    fxHidden: els.jackpotFx.hidden,
    leaving: els.jackpotFx.classList.contains('is-leaving'),
    plaque: { hidden: els.jackpotPlaque.hidden, cls: els.jackpotPlaque.className, rect: rect(els.jackpotPlaque) },
    mini: { hidden: els.jackpotMini.hidden, cls: els.jackpotMini.className, rect: rect(els.jackpotMini) },
    banner: {
      hidden: els.banner.hidden,
      jackpot: els.banner.classList.contains('is-jackpot'),
      title: els.bannerTitle.textContent,
      score: els.bannerScore.textContent,
      jpTitle: els.bannerJackpot ? !els.bannerJackpot.hidden : false,
      jpTitleText: els.bannerJackpot ? els.bannerJackpot.textContent.replace(/\s+/g, ' ').trim() : '',
      jpCards: els.bannerJackpotCards ? els.bannerJackpotCards.textContent : '',
      jpPay: els.bannerJackpotPay ? els.bannerJackpotPay.textContent : '',
      seats: els.bannerSeats ? els.bannerSeats.textContent : '',
    },
    audio: audio.getJackpotState(),
    eventBgmPlaying: audio.eventBgm.playing,
    eventBgm: audio.getEventBgmState(),
    fx: naturalFxState(),
    lastResult: s.lastResult ? { roundNo: s.lastResult.roundNo, winner: s.lastResult.winner, natural: s.lastResult.natural, jackpot: s.lastResult.jackpot } : null,
  };
}

/* ═══════════════════ v26 — PAIR / TIE 적중 축하 (칸 펄스 + 팝업 배지 + 스파클 + 차임) ═══════════════════ */
const HIT_META = {
  playerPair: { badge: 'P. PAIR', mult: 11, tone: 'gold' },
  bankerPair: { badge: 'B. PAIR', mult: 11, tone: 'gold' },
  tie: { badge: 'TIE', mult: 8, tone: 'emerald' },
};
const HIT_SPOTS = ['playerPair', 'bankerPair', 'tie'];
const hitFx = { timers: [] };

/** 정산 결과에서 실제로 적중한 사이드(PAIR·TIE) 베팅만 추린다 — 그 칸에 베팅하지 않았으면 아무것도 없다. */
function collectSideHits(lr) {
  const out = [];
  for (const spot of HIT_SPOTS) {
    let stake = 0;
    let profit = 0;
    let seats = 0;
    for (const pay of (lr && lr.payouts) || []) {
      const sp = pay && pay.spots && pay.spots[spot];
      if (sp && sp.outcome === 'win' && sp.stake > 0) {
        stake += sp.stake;
        profit += sp.profit || 0;
        seats += 1;
      }
    }
    if (seats > 0) out.push({ spot, ...HIT_META[spot], stake, profit, seats });
  }
  return out;
}

function clearHitFx() {
  for (const id of hitFx.timers) clearTimeout(id);
  hitFx.timers = [];
  if (els.hitFx) {
    els.hitFx.innerHTML = '';
    els.hitFx.hidden = true;
  }
  if (els.betBoard) {
    els.betBoard.querySelectorAll('.zone-g.is-hit-gold, .zone-g.is-hit-emerald').forEach((z) => z.classList.remove('is-hit-gold', 'is-hit-emerald'));
  }
}

function playSideHitFx(hits) {
  clearHitFx();
  if (!hits || !hits.length || !els.hitFx || !els.tableZone) return;
  const tableR = (els.feltBox || els.tableZone).getBoundingClientRect();
  if (!(tableR.width > 0)) return;
  let pairShown = false;
  let tieShown = false;
  hits.forEach((h, hi) => {
    const zone = els.betBoard ? els.betBoard.querySelector(`.zone-g[data-bet="${h.spot}"]`) : null;
    if (zone) {
      zone.classList.remove('is-hit-gold', 'is-hit-emerald');
      void zone.offsetWidth;
      zone.classList.add(h.tone === 'emerald' ? 'is-hit-emerald' : 'is-hit-gold');
    }
    const zr = zone ? zone.getBoundingClientRect() : null;
    const cx = zr && zr.width > 0 ? ((zr.left + zr.width / 2 - tableR.left) / tableR.width) * 100 : h.spot === 'tie' ? 50 : h.spot === 'playerPair' ? 25 : 75;
    const cy = zr && zr.height > 0 ? ((zr.top + zr.height / 2 - tableR.top) / tableR.height) * 100 : 46;
    const parts = [];
    for (let i = 0; i < 14; i++) {
      const ang = Math.round((360 / 14) * i + (i % 2 ? 11 : -7));
      const dist = 46 + (i % 4) * 12;
      const dl = (i % 5) * 36;
      parts.push(`<i class="hit-spark${h.tone === 'emerald' && i % 2 ? ' is-gold' : ''}" style="--a:${ang}deg;--d:${dist}px;--dl:${dl}ms"></i>`);
    }
    const badge = document.createElement('div');
    badge.className = `hit-badge is-${h.tone}`;
    badge.dataset.spot = h.spot;
    badge.style.left = `${cx.toFixed(2)}%`;
    badge.style.top = `${cy.toFixed(2)}%`;
    badge.style.setProperty('--hit-i', String(hi));
    badge.innerHTML = `<div class="hit-badge-in"><span class="hb-title">${h.badge} <b>×${h.mult}!</b></span><span class="hb-pay">+${formatRed(h.profit)}</span></div><span class="hit-sparks" aria-hidden="true">${parts.join('')}</span>`;
    els.hitFx.appendChild(badge);
    if (h.spot === 'tie') tieShown = true;
    else pairShown = true;
  });
  els.hitFx.hidden = false;
  // 차임: PAIR(골드) · TIE(에메랄드) — 동시 적중이면 TIE 를 반 박자 뒤에 순차로 울린다
  if (pairShown) audio.playSideHitChime('pair');
  if (tieShown) {
    if (pairShown) {
      hitFx.timers.push(setTimeout(() => audio.playSideHitChime('tie'), 360));
      const tieBadge = els.hitFx.querySelector('.hit-badge[data-spot="tie"]');
      if (tieBadge) tieBadge.style.animationDelay = '0.22s';
    } else {
      audio.playSideHitChime('tie');
    }
  }
  hitFx.timers.push(
    setTimeout(() => {
      if (els.betBoard) els.betBoard.querySelectorAll('.zone-g.is-hit-gold, .zone-g.is-hit-emerald').forEach((z) => z.classList.remove('is-hit-gold', 'is-hit-emerald'));
    }, 2350)
  );
  hitFx.timers.push(
    setTimeout(() => {
      if (els.hitFx) {
        els.hitFx.innerHTML = '';
        els.hitFx.hidden = true;
      }
      hitFx.timers = [];
    }, 2850)
  );
}

function sideHitFxState() {
  const badges = els.hitFx ? Array.from(els.hitFx.querySelectorAll('.hit-badge')) : [];
  const zones = els.betBoard ? Array.from(els.betBoard.querySelectorAll('.zone-g.is-hit-gold, .zone-g.is-hit-emerald')) : [];
  return {
    active: badges.length > 0,
    badges: badges.map((b) => {
      const r = b.getBoundingClientRect();
      return { spot: b.dataset.spot, cls: b.className, title: (b.querySelector('.hb-title') || {}).textContent || '', pay: (b.querySelector('.hb-pay') || {}).textContent || '', sparks: b.querySelectorAll('.hit-spark').length, rect: { l: +r.left.toFixed(1), t: +r.top.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) } };
    }),
    zones: zones.map((z) => ({ spot: z.dataset.bet, cls: z.className, anim: getComputedStyle(z).animationName })),
    audio: audio.getSideHitState(),
  };
}

function showResult(s) {
  const lr = s.lastResult;
  if (!lr) return;
  paintBadgesFinal(lr);

  // v23 — the mission round is settled → the rim electricity + parked capsule fade away cleanly
  if (view.jackpot.active) endJackpotMission();

  const title = lr.winner === 'player' ? 'PLAYER WIN' : lr.winner === 'banker' ? 'BANKER WIN' : 'TIE';
  els.bannerTitle.textContent = title;
  els.bannerTitle.className = `banner-title win-${lr.winner}`;
  els.bannerScore.textContent = `${lr.playerTotal} : ${lr.bankerTotal}`;

  const pairs = [];
  if (lr.playerPair) pairs.push('<span class="pair-chip">P.PAIR</span>');
  if (lr.bankerPair) pairs.push('<span class="pair-chip">B.PAIR</span>');
  if (lr.natural) pairs.push('<span class="pair-chip">NATURAL</span>');
  // v26 — TIE 결과에서 PLAYER/BANKER 베팅이 있으면 PUSH(원금 반환) 안내 칩
  const pushedMain = (lr.winner === 'tie' && (lr.payouts || []).some((p) => p.spots && ['player', 'banker'].some((k) => p.spots[k] && p.spots[k].outcome === 'push' && p.spots[k].stake > 0)));
  if (pushedMain) pairs.push('<span class="pair-chip is-push">PUSH 반환</span>');
  els.bannerPairs.innerHTML = pairs.join('');

  els.bannerSeats.innerHTML = lr.payouts
    .map((p) => {
      const seat = s.seats.find((x) => x.id === p.seatId) || s.seats[0];
      if (!seat) return '';
      const net = p.net;
      const cls = net > 0 ? 'pos' : net < 0 ? 'neg' : 'zero';
      const txt = net > 0 ? `+${formatRed(net)}` : net < 0 ? `−${formatRed(Math.abs(net))}` : '±0';
      const label = p.staked > 0 ? `${txt} 레드` : '베팅 없음';
      return `<span class="bs"><i style="background:${seat.color}"></i>${escapeHtml(seat.name)} <span class="${p.staked > 0 ? cls : 'zero'}">${label}</span></span>`;
    })
    .join('');

  els.banner.hidden = false;
  els.banner.style.animation = 'none';
  void els.banner.offsetWidth;
  els.banner.style.animation = '';
  if (view.bannerTimer) clearTimeout(view.bannerTimer);
  view.bannerTimer = setTimeout(hideBanner, 3400);

  // v26 — PAIR / TIE 적중 축하: 적중한 베팅 칸만 펄스 발광 + 팝업 배지 + 스파클 + 차임
  playSideHitFx(collectSideHits(lr));

  // v23 — JACKPOT ×10! block — shown ONLY on an exact mission hit, clearly apart from the regular win
  const jp = lr.jackpot || null;
  const jpHit = !!(jp && jp.hit);
  els.banner.classList.toggle('is-jackpot', jpHit);
  if (els.bannerJackpot) {
    els.bannerJackpot.hidden = !jpHit;
    els.bannerJackpotCards.textContent = jpHit
      ? `${cardGlyphLabel(jp.cards[0])} + ${cardGlyphLabel(jp.cards[1])} 완전 일치 · ${jp.winner === 'banker' ? 'BANKER' : 'PLAYER'}`
      : '';
  }
  if (els.bannerJackpotPay) {
    els.bannerJackpotPay.hidden = !jpHit;
    els.bannerJackpotPay.innerHTML = jpHit
      ? `잭팟 보너스 <b>+${formatRed(jp.bonusTotal)}</b> 레드 <i>베팅금 ×${jp.multiplier}</i>`
      : '';
  }

  // v10 — winning hand for the player's seat → winner horse celebration
  // v13 — NATURAL win (two-card 8/9, player/banker): voice + fanfare + fireworks & card shower.
  //       When the player's bet also won, the fireworks/cards burst FIRST and the winner horse
  //       gallops in right after (~1.05 s) so the two celebrations flow together naturally.
  // v25 — WINNER 말 질주는 '유저가 실제로 이겼을 때'만! (태승님 제보: 하우스가 이겼는데 WINNER 말이 나옴)
  //   · 1인 모드 = seat1.net > 0  · 2인 모드 = 적어도 한 좌석 net > 0 (stake > 0 & net > 0)
  //   · 하우스 승리(유저 패배 net < 0) · 무베팅 관전(stake 0 → net 0) · 타이(net 0) → 절대 실행 0
  const meSeat = s.seats[Math.min(s.activeSeat || 0, s.seats.length - 1)];
  const myPay = lr.payouts.find((p) => p.seatId === (meSeat && meSeat.id));
  const playerWon = s.mode <= 1
    ? !!(lr.payouts[0] && lr.payouts[0].staked > 0 && lr.payouts[0].net > 0)
    : lr.payouts.some((p) => p.staked > 0 && p.net > 0);
  const natWin = !!(lr.natural && (lr.winner === 'player' || lr.winner === 'banker'));
  if (jpHit) {
    // v23 — JACKPOT ×10! : gold/cyan fireworks + 말 울음 리프레이 + (내추럴 승리 음성·팡파레) + WINNER 말
    if (natWin) audio.playNaturalWin(lr.winner);
    playNaturalFx(lr.winner, { jackpot: true });
    audio.playJackpotNeigh();
    if (view.natHorseTimer) clearTimeout(view.natHorseTimer);
    if (playerWon) {
      view.natHorseTimer = setTimeout(() => {
        view.natHorseTimer = null;
        playWinnerHorse();
      }, 1050);
    }
  } else if (natWin) {
    audio.playNaturalWin(lr.winner);
    playNaturalFx(lr.winner);
    if (playerWon) {
      if (view.natHorseTimer) clearTimeout(view.natHorseTimer);
      view.natHorseTimer = setTimeout(() => {
        view.natHorseTimer = null;
        playWinnerHorse();
      }, 1050);
    }
  } else if (playerWon) {
    playWinnerHorse();
  }

  // audio feedback (a natural win speaks for itself — the voice takes over the chime)
  const staked = lr.payouts.filter((p) => p.staked > 0);
  const maxNet = staked.length ? Math.max(...staked.map((p) => p.net)) : 0;
  const anyLoss = staked.some((p) => p.net < 0);
  if (natWin) {
    /* voice + fanfare only */
  } else if (maxNet > 0) audio.play('win');
  else if (anyLoss) audio.play('lose');
  else if (lr.winner === 'tie') audio.play('tie');
  else audio.play('lose');

  // balance bump
  els.balanceValue.classList.remove('bump');
  void els.balanceValue.offsetWidth;
  els.balanceValue.classList.add('bump');
  if (els.bankValue) {
    els.bankValue.classList.remove('bump');
    void els.bankValue.offsetWidth;
    els.bankValue.classList.add('bump');
  }

  if (s.shoe.reshuffled) {
    toast('컷 카드 도달 — 새 슈를 섞었습니다');
    audio.play('shuffle');
  }
}

function hideBanner(autoNext = true) {
  if (view.bannerTimer) {
    clearTimeout(view.bannerTimer);
    view.bannerTimer = null;
  }
  const wasShown = !els.banner.hidden;
  els.banner.hidden = true;
  // v7 — after a settled hand's result banner closes, the clean table gets the
  // next round's 4 face-down cards (P1 → B1 → P2 → B2) before the next bets.
  if (autoNext && wasShown && view.introDone && !view.busy && !view.squeeze) {
    setTimeout(() => {
      const s = adapter.getSnapshot();
      if (s.phase === 'betting' && s.round == null && !view.busy && view.introDone) dealNextOpeningHand();
    }, 80);
  }
  // v27 — 온라인 게스트: 결과 배너가 닫힌 뒤 다음 판 오프닝 핸드를 이어서 받는다
  try {
    onlineSyncFromSnapshot(adapter.getSnapshot());
  } catch (_e) {
    /* ignore */
  }
}

/* ============================================================================
 * DEAL / OPEN
 * ========================================================================== */
/**
 * Opening four are already face-down on the table (P1 anchor, B1, P2, B2).
 * Clicking 오픈 resolved it (3rd cards drawn per Punto Banco rules) — keep those
 * EXACT card nodes, keep the clean 2:2 spread while the opening four are still
 * face-down, then run the reveal/squeeze. v20 — the 3rd-card column is switched
 * on inside runDealSequence ONLY at the moment that side actually draws.
 */
function prepareRevealRound(round) {
  view.seq += 1;
  clearCinemaOpen();
  hideBanner();
  view.shownRoundId = round.id;
  view.slots = assignSlots(round);
  view.revealed = new Set();
  view.revealedAt = {};
  view.openStartedAt = {};
  view.squeeze = null;
  els.quickOpen.hidden = true;
  els.squeezeHint.hidden = true;
  els.cardsLayer.querySelectorAll('.slot').forEach((sl) => sl.classList.remove('is-squeeze-slot'));
  view.anchorInSlot = false;
  view.anchorActive = false;

  // v20 — keep the clean 2:2 spread while the opening four are still face-down.
  // (The old build widened to 3 columns here, leaking a coming 3rd card before the open.)
  if (view.relayoutTimer) clearTimeout(view.relayoutTimer);
  els.cardsLayer.classList.remove('is-relayout');
  els.cardsLayer.dataset.pcount = '2';
  els.cardsLayer.dataset.bcount = '2';
  paintBadges(round);
}

async function onDealClick(revealMode = 'squeeze', sourceEl = els.dealBtn) {
  if (!view.introDone || view.busy) return;
  if (snap.phase !== 'betting') return;
  audio.unlock();
  // v27 — 온라인 2인 방에서도 내 카드 오픈 방식 설정을 그대로 따른다: 스퀴즈 ON → 내가 베팅한 사이드 카드를 내 화면에서 스퀴즈
  //   (상대 폰은 각자 설정대로 자동오픈/스퀴즈 · 방장이 정산(SETTLE)하면 양쪽 결과·잔액 동일 동기화)
  if (onlineActive()) revealMode = currentRevealMode();
  const openingReady = !!(snap.round && snap.round.predealt && !snap.round.resolved);
  const res = adapter.sendAction({ type: 'DEAL' });
  if (!res.ok) {
    if (res.reason === 'open-requested') {
      // 게스트가 OPEN을 눌렀다 → 방장에게 요청됨, 방장의 스냅샷이 도착하면 양쪽이 함께 연다
      return;
    }
    if (res.reason === 'nobets') {
      toast(openingReady ? '칩을 먼저 베팅해 주세요' : '칩을 골라 베팅한 뒤 DEAL을 눌러 주세요');
      shakeEl(sourceEl || els.dealBtn);
    } else if (res.reason === 'not-ready') {
      // v26 — 양쪽 READY 전에는 절대 열리지 않는다 + 안내 토스트
      toast(res.self ? 'READY를 누르면 OPEN할 수 있어요' : `상대방(${res.who || '상대'}) 베팅 대기 중이에요!`, 2400);
      shakeEl(sourceEl || els.squeezeBtn || els.dealBtn);
    } else if (res.reason === 'peer-offline') {
      toast('상대 연결을 기다리는 중이에요');
    } else {
      toast('지금은 딜할 수 없습니다');
    }
    audio.play('error');
    return;
  }
  const round = adapter.getSnapshot().round;
  view.busy = true;
  if (round.predealt) {
    // the exact 4 face-down cards are already on the table → reveal/squeeze, NO re-deal
    prepareRevealRound(round);
    render(adapter.getSnapshot());
    await runDealSequence(round, { predealt: true, reveal: revealMode });
  } else {
    startRound(round);
    render(adapter.getSnapshot());
    await runDealSequence(round, { reveal: revealMode });
  }
  // v9 — release the finished squeeze so the next opening hand auto-deals
  view.squeeze = null;
  view.busy = false;
  render(adapter.getSnapshot());
}

/* ============================================================================
 * OPENING FILM → LIVE TABLE MATCH CUT + REAL→GAME CARD MORPH
 * ========================================================================== */
let openingToken = 0;

async function startOpening({ first = false } = {}) {
  const token = ++openingToken;
  audio.setBgmZone('intro'); // v12 — the BGM bed waits while the opening film plays
  view.introState = 'intro';
  view.introDone = false;
  els.app.dataset.intro = 'intro';
  layoutBox();
  if (!first && isMobile()) els.app.dataset.lifted = '0';
  els.opening.classList.remove('is-hidden');
  els.soundOnBtn.hidden = true;
  els.soundOnBtn.textContent = '🔊 소리 켜고 보기';
  els.openingProgress.style.width = '0%';

  if (view.anchorActive) {
    const slot = slotEl('p1');
    if (slot) slot.innerHTML = '';
    ensureAnchorCard();
  }
  render(adapter.getSnapshot());

  const v = els.video;
  try {
    v.pause();
  } catch (_e) {
    /* ignore */
  }
  try {
    v.currentTime = 0;
  } catch (_e) {
    /* ignore */
  }
  v.muted = audio.isMuted();

  const playMuted = async () => {
    v.muted = true;
    try {
      await v.play();
      els.soundOnBtn.hidden = audio.isMuted();
      els.soundOnBtn.textContent = '🔊 소리 켜고 보기';
      return true;
    } catch (_e) {
      els.soundOnBtn.hidden = false;
      els.soundOnBtn.textContent = '▶ 재생';
      return false;
    }
  };

  if (audio.isMuted()) {
    await playMuted();
  } else {
    try {
      v.muted = false;
      await v.play();
      els.soundOnBtn.hidden = true;
    } catch (_e) {
      if (token !== openingToken) return;
      await playMuted();
      if (token !== openingToken) return;
      els.soundOnBtn.hidden = false;
      els.soundOnBtn.textContent = '🔊 소리 켜고 보기';
    }
  }
  if (token !== openingToken) return;

  if (view.stallTimer) clearTimeout(view.stallTimer);
  view.stallTimer = setTimeout(() => {
    if (token === openingToken && view.introState === 'intro' && v.readyState < 2) finishIntro('stall');
  }, 7000);
}

async function finishIntro(reason) {
  if (view.introState !== 'intro') return;
  view.introState = 'morph';
  if (view.stallTimer) {
    clearTimeout(view.stallTimer);
    view.stallTimer = null;
  }
  const token = openingToken;
  try {
    els.video.pause();
  } catch (_e) {
    /* ignore */
  }
  // instant cut: overlay disappears, the live felt + anchor card are already
  // in the exact movie-frame spot (HUD hidden, table layer at scale 1.08)
  els.opening.classList.add('is-hidden');

  if (view.anchorActive) ensureAnchorCard();
  const anchor = slotEl('p1') ? slotEl('p1').querySelector('.card.is-anchor') : null;

  audio.unlock();
  audio.setBgmZone('live'); // v12 — opening film is over → fade the BGM bed in (1.5 s) on the table
  // let the cut frame (scale 1.08, HUD opacity 0) paint first
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  if (token !== openingToken) return;

  els.app.dataset.intro = 'morph';
  if (anchor) {
    anchor.classList.remove('anchor-pulse', 'is-morphing');
    anchor.classList.add('has-photo');
    void anchor.offsetWidth;
    anchor.classList.add('is-morphing');
  }
  if (!audio.isMuted()) audio.play('reveal');

  // 1.2s: real card dissolves into the crisp game card + camera pulls back (1.08 → 1.00)
  // HUD fades in during the final 0.5s (CSS transition-delay 0.7s)
  await wait(1200);
  if (token !== openingToken) return;
  if (anchor) anchor.classList.remove('is-morphing', 'has-photo');

  if (isMobile()) {
    // lift the anchor from the movie frame into the mobile card zone
    els.app.dataset.lifted = '1';
    await wait(620);
    if (token !== openingToken) return;
  }

  els.app.dataset.intro = 'live';
  view.introState = 'live';
  view.introDone = true;
  layoutBox(); // saved table scale applies once the match-cut has finished
  view.roadKey = '';
  render(adapter.getSnapshot());
  if (token !== openingToken) return;
  // v3: right after the morph/pullback the opening hand auto-deals (B1 → P2 → B2)
  await autoDealOpeningHand();
}

/* ============================================================================
 * DESKTOP TABLE FIT — full-widescreen 16:9 emerald VIP canvas (1344×756 mockup)
 * The canvas fills the viewport when 16:9 (1280×720) and is contained otherwise;
 * the top bar overlays its top edge. − / + zoom scales only the table/board via
 * the .zoom-layer transform. The opening film frame sits on the exact canvas
 * rect → seamless match cut.
 * ========================================================================== */
function layoutBox() {
  if (isMobile()) {
    els.feltBox.style.cssText = '';
    els.app.dataset.fit = 'mobile';
    if (els.openingFrame) els.openingFrame.style.cssText = '';
    return;
  }
  const stage = els.stage.getBoundingClientRect();
  const stageW = stage.width || window.innerWidth;
  const stageH = stage.height || window.innerHeight;
  const aspect = 1344 / 756;
  const bw = Math.min(stageW, stageH * aspect);
  const bh = bw / aspect;
  const bx = (stageW - bw) / 2;
  const by = Math.max(0, (stageH - bh) * 0.3);
  els.feltBox.style.width = `${bw}px`;
  els.feltBox.style.height = `${bh}px`;
  els.feltBox.style.left = `${bx}px`;
  els.feltBox.style.top = `${by}px`;
  els.feltBox.style.transform = 'none';
  const fills = Math.abs(bw - stageW) < 1 && Math.abs(bh - stageH) < 1 && by < 1;
  els.app.dataset.fit = fills ? 'fill' : 'fit';
  if (els.openingFrame) {
    els.openingFrame.style.left = `${stage.left + bx}px`;
    els.openingFrame.style.top = `${stage.top + by}px`;
    els.openingFrame.style.width = `${bw}px`;
    els.openingFrame.style.height = `${bh}px`;
  }
}

/* ============================================================================
 * SCALE CONTROL (− / +) & FULLSCREEN (⛶)
 * ========================================================================== */
function applyScale(percent, { persist = true, flash = false } = {}) {
  let p = Math.round(Number(percent));
  if (!SCALE_STEPS.includes(p)) p = 100;
  view.scalePercent = p;
  view.scale = p / 100;
  els.app.style.setProperty('--table-scale', String(view.scale));
  if (els.scaleValue) els.scaleValue.textContent = `${p}%`;
  if (els.scaleDownBtn) els.scaleDownBtn.disabled = p <= SCALE_STEPS[0];
  if (els.scaleUpBtn) els.scaleUpBtn.disabled = p >= SCALE_STEPS[SCALE_STEPS.length - 1];
  if (persist) {
    try {
      if (storage) storage.setItem(SCALE_KEY, String(p));
    } catch (_e) {
      /* ignore */
    }
  }
  layoutBox();
  view.roadKey = '';
  if (flash) {
    if (els.scaleValue) {
      els.scaleValue.classList.remove('bump');
      void els.scaleValue.offsetWidth;
      els.scaleValue.classList.add('bump');
    }
    if (els.scaleFlash) {
      els.scaleFlash.textContent = `${p}%`;
      els.scaleFlash.classList.remove('is-show');
      void els.scaleFlash.offsetWidth;
      els.scaleFlash.classList.add('is-show');
      if (view.scaleFlashTimer) clearTimeout(view.scaleFlashTimer);
      view.scaleFlashTimer = setTimeout(() => els.scaleFlash.classList.remove('is-show'), 900);
    }
  }
}

function stepScale(dir) {
  const idx = SCALE_STEPS.indexOf(view.scalePercent);
  const next = SCALE_STEPS[clamp((idx < 0 ? 2 : idx) + dir, 0, SCALE_STEPS.length - 1)];
  if (next === view.scalePercent) return;
  audio.unlock();
  audio.play('click');
  applyScale(next, { flash: true });
  render(adapter.getSnapshot());
}

function isFullscreen() {
  return !!(document.fullscreenElement || document.webkitFullscreenElement);
}

function syncFullscreenBtn() {
  if (!els.fullscreenBtn) return;
  const on = isFullscreen();
  els.fullscreenBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
  els.fullscreenBtn.setAttribute('aria-label', on ? '전체 화면 종료' : '전체 화면');
  els.fullscreenBtn.classList.toggle('is-on', on);
}

async function toggleFullscreen() {
  audio.unlock();
  audio.play('click');
  try {
    if (isFullscreen()) {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      if (exit) await exit.call(document);
    } else {
      const root = document.documentElement;
      const req = root.requestFullscreen || root.webkitRequestFullscreen;
      if (!req) {
        toast('이 브라우저는 전체 화면을 지원하지 않습니다');
        return;
      }
      await req.call(root);
    }
  } catch (_e) {
    toast('전체 화면을 사용할 수 없습니다');
  }
  setTimeout(() => {
    layoutBox();
    view.roadKey = '';
    render(adapter.getSnapshot());
  }, 60);
}

/* ============================================================================
 * EVENTS
 * ========================================================================== */
function toast(msg, duration = 2400) {
  els.toast.textContent = msg;
  els.toast.classList.add('is-show');
  if (view.toastTimer) clearTimeout(view.toastTimer);
  view.toastTimer = setTimeout(() => els.toast.classList.remove('is-show'), duration);
}

function shakeEl(el) {
  el.classList.remove('shake');
  void el.offsetWidth;
  el.classList.add('shake');
  setTimeout(() => el.classList.remove('shake'), 360);
}

function pulseBalance() {
  els.balanceBtn.classList.add('is-low');
  els.balanceValue.classList.remove('bump');
  void els.balanceValue.offsetWidth;
  els.balanceValue.classList.add('bump');
}

/* shared bet placement for the curved 5-zone board + felt PLAYER/BANKER labels */
function flashBetZone(spot) {
  const zone = els.betBoard.querySelector(`.zone-g[data-bet="${spot}"]`);
  if (!zone) return;
  zone.classList.remove('is-flash');
  void els.betBoard.getBoundingClientRect();
  zone.classList.add('is-flash');
  if (zone._flashTimer) clearTimeout(zone._flashTimer);
  zone._flashTimer = setTimeout(() => zone.classList.remove('is-flash'), 420);
}

function placeBetFrom(spot, sourceEl) {
  if (!spot || !view.introDone || view.busy) return;
  if (snap.phase !== 'betting') return;
  audio.unlock();
  const res = adapter.sendAction({ type: 'PLACE_BET', bet: spot });
  if (res.ok) {
    audio.play('chip');
    flashBetZone(spot);
  } else if (res.reason === 'insufficient') {
    audio.play('error');
    toast('잔액이 부족합니다 — 상단 + 로 리필하세요');
    pulseBalance();
  }
}

function buildChipRack() {
  els.chips.innerHTML = CHIPS.map((amt) => {
    const c = CHIP_COLORS[amt];
    return `<button type="button" class="chip-btn" data-chip="${amt}" aria-label="${c.label} 레드 칩" aria-pressed="false">${chipSVG(amt)}</button>`;
  }).join('');
  els.chips.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-chip]');
    if (!btn || !view.introDone || view.busy) return;
    const amt = Number(btn.dataset.chip);
    audio.unlock();
    const res = adapter.sendAction({ type: 'SELECT_CHIP', amount: amt });
    if (res.ok) audio.play('chipStack');
  });
}

/* ============================================================================
 * v15 — ⚙ 설정 DRAWER (테이블 색 · 카드 오픈 방식 · 게임 설명 · 사운드/BGM · 게임 관리)
 * ========================================================================== */
function settingsOpen() {
  return !!(els.settings && els.settings.classList.contains('is-open'));
}

/** Keep every control inside the ⚙ 설정 panel in step with the live state. */
function syncSettingsUI() {
  // 01 · table felt swatches
  if (els.feltSwatches) {
    for (const b of els.feltSwatches.querySelectorAll('.set-felt')) {
      const on = b.dataset.felt === els.app.dataset.felt;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    }
  }
  // 02 · card open mode segment
  for (const b of els.openModeBtns || []) {
    const on = b.dataset.openMode === openMode;
    b.classList.toggle('is-active', on);
    b.setAttribute('aria-checked', on ? 'true' : 'false');
  }
  // 04 · sound · BGM
  const muted = audio.isMuted();
  if (els.setSoundToggle) {
    els.setSoundToggle.classList.toggle('is-on', !muted);
    els.setSoundToggle.setAttribute('aria-checked', muted ? 'false' : 'true');
  }
  const bgmOn = audio.isBgmEnabled();
  if (els.setBgmToggle) {
    els.setBgmToggle.classList.toggle('is-on', bgmOn);
    els.setBgmToggle.setAttribute('aria-checked', bgmOn ? 'true' : 'false');
  }
  const track = audio.getBgmTrack();
  for (const b of els.setTrackBtns || []) {
    const sel = b.dataset.bgmTrack === track;
    b.classList.toggle('is-active', sel);
    b.setAttribute('aria-checked', sel ? 'true' : 'false');
    b.classList.toggle('is-off', !bgmOn);
  }
}

function openSettings({ flashRefill = false } = {}) {
  if (!els.settings) return;
  syncSettingsUI();
  els.settings.classList.add('is-open');
  if (els.settingsBackdrop) els.settingsBackdrop.classList.add('is-open');
  els.settings.setAttribute('aria-hidden', 'false');
  if (els.settingsBtn) els.settingsBtn.setAttribute('aria-expanded', 'true');
  if (els.settingsBody) els.settingsBody.scrollTop = 0;
  if (flashRefill && els.setRefill) {
    els.setRefill.classList.remove('is-flash');
    void els.setRefill.offsetWidth;
    els.setRefill.classList.add('is-flash');
  }
}

function closeSettings() {
  if (!els.settings) return;
  disarmReset();
  els.settings.classList.remove('is-open');
  if (els.settingsBackdrop) els.settingsBackdrop.classList.remove('is-open');
  els.settings.setAttribute('aria-hidden', 'true');
  if (els.settingsBtn) els.settingsBtn.setAttribute('aria-expanded', 'false');
}

function toggleSettings(force) {
  const show = force != null ? force : !settingsOpen();
  if (show) openSettings();
  else closeSettings();
}

function disarmReset() {
  view.resetArmed = false;
  if (view.resetTimer) {
    clearTimeout(view.resetTimer);
    view.resetTimer = null;
  }
  if (els.setResetAll) els.setResetAll.classList.remove('is-confirm');
  if (els.setResetLabel) els.setResetLabel.textContent = '슈 셔플';
}

/** v26 — 테이블 화면(카드·배지·배너·잭팟·컷카드)을 깨끗이 비운다 (어댑터 상태는 건드리지 않음). */
function clearTableUi() {
  endJackpotMission({ immediate: true });
  view.jackpot.roundId = null;
  view.jackpot.cards = null;
  view.seq += 1;
  clearCinemaOpen();
  view.anchorActive = false;
  view.anchorInSlot = false;
  view.shownRoundId = 0;
  view.revealRoundId = 0;
  view.cutShownRoundId = 0;
  view.slots = [];
  view.revealed = new Set();
  view.squeeze = null;
  view.squeezeQueue = [];
  view.squeezeQueueSides = [];
  view.squeezeQueueIndex = -1;
  view.betSideTotals = null;
  view.roadKey = '';
  view.busy = false;
  if (view.natHorseTimer) {
    clearTimeout(view.natHorseTimer);
    view.natHorseTimer = null;
  }
  if (winnerFxTimer.id) {
    clearTimeout(winnerFxTimer.id);
    winnerFxTimer.id = 0;
  }
  if (els.winnerFx) els.winnerFx.classList.remove('is-run');
  hideBanner(false);
  if (view.anchorSlideTimer) clearTimeout(view.anchorSlideTimer);
  if (view.relayoutTimer) clearTimeout(view.relayoutTimer);
  els.cardsLayer.classList.remove('is-anchor-sliding', 'is-relayout');
  els.cardsLayer.dataset.parked = '0';
  els.cardsLayer.dataset.pcount = '0';
  els.cardsLayer.dataset.bcount = '0';
  els.cardsLayer.querySelectorAll('.slot').forEach((sl) => {
    sl.innerHTML = '';
    sl.classList.remove('is-squeeze-slot');
  });
  paintBadges(null);
  if (els.quickOpen) els.quickOpen.hidden = true;
  if (els.squeezeHint) els.squeezeHint.hidden = true;
  if (els.cutBanner) els.cutBanner.classList.remove('is-on');
  if (els.cutCardFx) els.cutCardFx.hidden = true;
  clearHitFx();
}

function doResetAll() {
  const res = adapter.sendAction({ type: 'RESET_ALL' });
  if (!res.ok) {
    toast(res.reason === 'host-only' ? '방장만 슈를 섞을 수 있어요' : '지금은 슈를 섞을 수 없습니다');
    return;
  }
  clearTableUi();
  audio.play('shuffle');
  toast(`새 슈 셔플 완료 — ${res.shoeRemaining != null ? res.shoeRemaining : 416}장 · 출목표 비움`);
  render(adapter.getSnapshot());
  // v26 — 온라인 방(방장): 새 슈로 다음 오프닝 핸드를 다시 딜해 양쪽 테이블을 맞춘다
  if (onlineActive() && online.role === 'host') onlineHostDealOpening();
  // v16 — 슈 셔플 leaves a brand-new 416/416 shoe with an empty felt: the prompt
  // "칩을 먼저 베팅해 주세요" guides the first bet, and as soon as chips are down
  // the OPEN/SQUEEZE (DEAL) button lights up and deals the full 4-card hand.
}

/* ============================================================================
 * v26 — ONLINE 2인 방 컨트롤러 (입장 모달 · 방 바 · READY · 방장/게스트 흐름)
 * ========================================================================== */
function onlineActive() {
  return !!(online.active && online.adapter);
}

/* ============================================================================
 * v27 — 단일 지갑: 이 기기의 1인 보유 레드(localStorage) ↔ 온라인 2인 방 좌석
 *   · 방 만들기/입장: 1인 지갑의 실제 보유 레드를 그대로 방 좌석 초기 잔액으로 가져간다.
 *   · 매 판 정산 후: 방 좌석의 내 최신 잔액을 1인 지갑(localStorage)에 즉시 기록한다.
 *   · 방 퇴장/연결 끊김 → 1인 복귀: 방에서 증감된 최신 잔액을 그대로 1인 지갑에 보존한다.
 * ========================================================================== */
function soloWalletBalance() {
  try {
    return soloAdapter.getWalletBalance();
  } catch (_e) {
    const s0 = soloAdapter.getSnapshot();
    return s0 && s0.seats && s0.seats[0] ? s0.seats[0].balance : 0;
  }
}

/** 1인 테이블에 미확정 베팅이 있으면 환불하고, 실제 1인 보유 레드 전액을 돌려준다 (온라인 방 입장 직전). */
function takeSoloWalletOnline() {
  try {
    return soloAdapter.withdrawWallet();
  } catch (_e) {
    return soloWalletBalance();
  }
}

/** 온라인 방 스냅샷의 내 좌석 잔액을 1인 지갑(localStorage)에 즉시 저장. 베팅이 걸린 중간 잔액(미정산)은 저장하지 않는다. */
function syncOnlineWallet(s) {
  if (!s || !s.online || !s.online.active) return;
  const seat = s.seats && s.seats[s.online.mySeat];
  if (!seat) return;
  if ((seat.totalBet || 0) > 0) return; // 정산 전 — 베팅금이 빠진 중간 잔액은 1인 지갑에 쓰지 않는다
  try {
    soloAdapter.setWalletBalance(seat.balance);
  } catch (_e) {
    /* ignore */
  }
}

function omStatus(text, isErr) {
  if (els.omStatus) {
    els.omStatus.textContent = text || '';
    els.omStatus.classList.toggle('is-err', !!isErr);
  }
}

function loadSavedNick() {
  try {
    return storage ? ResortNet.sanitizeNick(storage.getItem(NICK_KEY) || '') : '';
  } catch (_e) {
    return '';
  }
}

function saveNick(nick) {
  const v = ResortNet.sanitizeNick(nick);
  try {
    if (v && storage) storage.setItem(NICK_KEY, v);
  } catch (_e) {
    /* ignore */
  }
  return v;
}

function readNickInput() {
  const nick = ResortNet.sanitizeNick(els.omNick ? els.omNick.value : '');
  if (els.omNick && nick !== els.omNick.value) els.omNick.value = nick;
  return nick;
}

function showOnlineJoinView() {
  online.modalView = 'join';
  if (els.omJoin) els.omJoin.hidden = false;
  if (els.omRoom) els.omRoom.hidden = true;
}

function showOnlineRoomView(code, waitText) {
  online.modalView = 'room';
  if (els.omJoin) els.omJoin.hidden = true;
  if (els.omRoom) els.omRoom.hidden = false;
  if (els.omRoomCode) els.omRoomCode.textContent = code;
  if (els.omWait) els.omWait.textContent = waitText || '상대 입장 대기 중…';
  if (els.omStatusRoom) {
    els.omStatusRoom.textContent = '';
    els.omStatusRoom.classList.remove('is-err');
  }
}

function openOnlineModal() {
  if (!els.onlineModal) return;
  audio.unlock();
  audio.play('click');
  online.modalOpen = true;
  els.onlineModal.hidden = false;
  if (onlineActive()) {
    const oa = online.adapter;
    showOnlineRoomView(online.code, oa && oa.peerOnline ? '상대와 연결됐어요' : '상대 입장 대기 중…');
    if (els.omLeave) els.omLeave.textContent = '방 나가기 · 1인 복귀';
  } else {
    showOnlineJoinView();
    if (els.omNick && !els.omNick.value) els.omNick.value = loadSavedNick();
    if (els.omCode) els.omCode.value = '';
    omStatus('');
    setTimeout(() => {
      try {
        if (els.omNick) els.omNick.focus();
      } catch (_e) {
        /* ignore */
      }
    }, 80);
  }
}

function closeOnlineModal() {
  online.modalOpen = false;
  if (els.onlineModal) els.onlineModal.hidden = true;
}

async function copyRoomCode(code) {
  const c = String(code || '');
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(c);
      toast(`방 코드 ${c} 복사됨`, 1800);
      audio.play('chip');
      return;
    }
  } catch (_e) {
    /* fall through */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = c;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    toast(`방 코드 ${c} 복사됨`, 1800);
  } catch (_e2) {
    toast(`방 코드는 ${c} 입니다`, 2200);
  }
}

/** 온라인 어댑터에 앱 콜백을 연결한다 (join 전에 호출). */
function wireOnlineAdapter(oa) {
  oa.onOpenRequest = () => {
    // 게스트가 OPEN을 요청했고 양쪽 READY 완료 → 방장이 딜을 시작한다
    if (onlineActive() && online.role === 'host' && !view.busy) onDealClick('open', els.squeezeBtn);
  };
  oa.onPeerJoin = (nick) => {
    if (!onlineActive()) return;
    const who = ResortNet.sanitizeNick(nick) || '상대';
    audio.play('chipStack');
    toast(`${who}님이 입장했어요!`, 2200);
    if (online.modalOpen && online.modalView === 'room') closeOnlineModal();
  };
  oa.onPeerLeave = () => {
    if (!onlineActive()) return;
    const who = oa.peerNick || '상대';
    audio.play('error');
    toast(`${who}님이 나갔어요 — 1인으로 복귀할 수 있어요`, 3400);
  };
  oa.onFirstSnap = () => {
    if (!onlineActive()) return;
    if (online.modalOpen) closeOnlineModal();
    toast(`방 ${online.code} 입장 완료!`, 2400);
    audio.play('chipStack');
  };
  oa.onError = (kind) => {
    if (kind === 'send-failed') toast('전송 실패 — 연결을 확인해 주세요', 2200);
    else if (kind === 'channel') toast('연결이 불안정해요 — 다시 시도해 주세요', 2600);
  };
}

async function enterOnlineMode(oa) {
  online.active = true;
  online.adapter = oa;
  online.role = oa.role;
  online.code = oa.code;
  online.nick = oa.nick;
  online.resetSeen = 0;
  clearTableUi();
  if (adapterUnsub) {
    try {
      adapterUnsub();
    } catch (_e) {
      /* ignore */
    }
  }
  adapter = oa;
  adapterUnsub = adapter.subscribe(render);
  snap = adapter.getSnapshot();
  els.app.classList.toggle('is-online', true);
  view.introDone = true;
  render(adapter.getSnapshot());
  if (oa.isHost) {
    await onlineHostDealOpening();
  } else if (oa.hasSnap) {
    if (online.modalOpen) closeOnlineModal();
    toast(`방 ${online.code} 입장 완료!`, 2400);
  }
}

async function onlineHostDealOpening() {
  if (!onlineActive() || online.role !== 'host') return;
  const res = adapter.sendAction({ type: 'DEAL_OPENING' });
  if (!res.ok) return;
  if (res.reshuffled) {
    toast('새 슈 416장 셔플 완료 · 출목표·판수 초기화', 2600);
    audio.play('shuffle');
  }
  const s = adapter.getSnapshot();
  if (s.round) await onlineBeginRound(s.round);
}

/** 방장: 방 만들기 */
async function createOnlineRoom() {
  if (onlineActive()) return;
  const nick = readNickInput();
  if (!nick) {
    omStatus('닉네임을 입력해 주세요 (예: 태승)', true);
    if (els.omNick) els.omNick.focus();
    return;
  }
  saveNick(nick);
  const code = ResortNet.randomCode();
  const cid = ResortNet.getCid();
  // v27 — 방장이 이 기기의 1인 지갑(보유 레드)을 그대로 들고 방에 들어간다 (100,000 덮어쓰기 금지)
  const myBalance = takeSoloWalletOnline();
  // v26 — 방장의 슈 시드: 기본 랜덤(null) · 검증용 ?seed= 가 있으면 그 시드로 결정론 셔플
  const oa = new OnlineTableAdapter({ role: 'host', code, nick, cid, seed: seed == null ? null : seed, myBalance });
  wireOnlineAdapter(oa);
  showOnlineRoomView(code, '상대 입장 대기 중…');
  if (els.omCreate) els.omCreate.disabled = true;
  const joined = await oa.join();
  if (els.omCreate) els.omCreate.disabled = false;
  if (!joined) {
    try {
      oa.leave();
    } catch (_e) {
      /* ignore */
    }
    showOnlineJoinView();
    omStatus('연결에 실패했어요 — 잠시 후 다시 시도해 주세요', true);
    return;
  }
  await enterOnlineMode(oa);
  audio.play('chipStack');
}

/** 게스트: 방 입장 */
async function joinOnlineRoom() {
  if (onlineActive()) return;
  const nick = readNickInput();
  if (!nick) {
    omStatus('닉네임을 입력해 주세요 (예: 오케이)', true);
    if (els.omNick) els.omNick.focus();
    return;
  }
  saveNick(nick);
  const code = ResortNet.normalizeCode(els.omCode ? els.omCode.value : '');
  if (els.omCode) els.omCode.value = code;
  if (!ResortNet.validCode(code)) {
    omStatus('4자리 숫자 방 코드를 입력해 주세요', true);
    if (els.omCode) els.omCode.focus();
    return;
  }
  const cid = ResortNet.getCid();
  // v27 — 게스트가 이 기기의 1인 지갑(보유 레드)을 그대로 들고 방에 들어간다 (100,000 덮어쓰기 금지)
  const myBalance = takeSoloWalletOnline();
  const oa = new OnlineTableAdapter({ role: 'guest', code, nick, cid, myBalance });
  wireOnlineAdapter(oa);
  showOnlineRoomView(code, '방 연결 중…');
  if (els.omJoinBtn) els.omJoinBtn.disabled = true;
  const joined = await oa.join();
  if (els.omJoinBtn) els.omJoinBtn.disabled = false;
  if (!joined) {
    try {
      oa.leave();
    } catch (_e) {
      /* ignore */
    }
    showOnlineJoinView();
    omStatus('방에 연결할 수 없어요 — 코드를 확인해 주세요', true);
    return;
  }
  await enterOnlineMode(oa);
  if (!oa.hasSnap) {
    if (els.omWait) els.omWait.textContent = '방장의 응답을 기다리는 중…';
    if (online.guestWaitTimer) clearTimeout(online.guestWaitTimer);
    online.guestWaitTimer = setTimeout(() => {
      if (onlineActive() && online.role === 'guest' && online.adapter && !online.adapter.hasSnap) {
        if (els.omStatusRoom) {
          els.omStatusRoom.textContent = '아직 방장의 응답이 없어요 — 방 코드를 확인해 주세요';
          els.omStatusRoom.classList.add('is-err');
        }
      }
    }, 6000);
  }
}

/* ============================================================================
 * v28 — 🚪 나가기: REDMA RESORT 통합 로비 허브(games/redmaresort-hub/)로 이동
 *   · 온라인 2인 방이면 먼저 leaveOnline() — 최신 보유 레드를 1인 지갑(localStorage)에 즉시 저장하고 방을 안전하게 나간다.
 *   · 1인(로컬 2인 포함)이면 미확정 베팅을 환불하고 현재 지갑을 localStorage에 확정 저장한다.
 * ========================================================================== */
const EXIT_LOBBY_URL = '../redmaresort-hub/index.html';

/** 나가기 직전 현재 보유 레드를 localStorage(1인 지갑)에 확정 저장 — 온라인이면 방도 안전하게 나간다 */
function saveWalletForExit() {
  try {
    if (onlineActive()) {
      leaveOnline(true);
      return;
    }
    if (adapter === soloAdapter) {
      const s = soloAdapter.getSnapshot();
      const n = s.maxSeats || 6;
      for (let i = 0; i < n; i++) soloAdapter.refundSeatBets(i);
      if (typeof soloAdapter._save === 'function') soloAdapter._save();
    }
  } catch (_e) {
    /* 저장 실패해도 이동은 그대로 진행 */
  }
}

/** 🚪 나가기 → 로비 허브 */
function exitToLobby() {
  saveWalletForExit();
  window.location.href = EXIT_LOBBY_URL;
}

/** 방 나가기 · 1인 복귀 */
function leaveOnline(silent) {
  const oa = online.adapter;
  const wasActive = online.active;
  // v27 — 방을 나가기 전, 방 안에서 증감된 내 최신 보유 레드를 1인 지갑에 확정 저장 (미확정 베팅은 환불 포함)
  if (oa && wasActive) {
    try {
      const rs = oa.getSnapshot();
      const mySeat = rs.online && rs.online.active ? rs.online.mySeat : oa.mySeat;
      const seat = rs.seats && rs.seats[mySeat];
      if (seat) soloAdapter.setWalletBalance((Number(seat.balance) || 0) + (Number(seat.totalBet) || 0));
    } catch (_e) {
      /* ignore */
    }
  }
  online.active = false;
  online.adapter = null;
  online.role = null;
  online.code = '';
  if (online.guestWaitTimer) {
    clearTimeout(online.guestWaitTimer);
    online.guestWaitTimer = null;
  }
  if (oa) {
    oa.onOpenRequest = null;
    oa.onPeerJoin = null;
    oa.onPeerLeave = null;
    oa.onFirstSnap = null;
    oa.onError = null;
    try {
      oa.leave();
    } catch (_e) {
      /* ignore */
    }
  }
  closeOnlineModal();
  if (adapterUnsub) {
    try {
      adapterUnsub();
    } catch (_e) {
      /* ignore */
    }
  }
  adapter = soloAdapter;
  adapterUnsub = adapter.subscribe(render);
  clearTableUi();
  els.app.classList.remove('is-online');
  if (els.onlineBar) els.onlineBar.hidden = true;
  if (els.readyBtn) els.readyBtn.hidden = true;
  render(adapter.getSnapshot());
  // 1인 테이블 복원: 앞서 딜되어 있던 오프닝 핸드를 다시 깔아 준다
  const s = soloAdapter.getSnapshot();
  if (s.phase === 'betting' && s.round && s.round.predealt && !s.round.resolved) {
    onlineBeginRound(s.round);
  }
  if (wasActive && !silent) toast('1인 모드로 돌아왔어요', 2000);
}

/* ---- 온라인 스냅샷 → 게스트 화면 안무 ---- */
async function onlineBeginRound(round) {
  if (!round || view.busy) return;
  view.busy = true;
  try {
    startRound(round);
    render(adapter.getSnapshot());
    await runOpeningDealSequence(round, { withAnchor: false });
  } catch (e) {
    console.error(e);
  }
  view.busy = false;
  render(adapter.getSnapshot());
}

async function onlineBeginReveal(round) {
  if (!round || view.busy) return;
  view.busy = true;
  view.revealRoundId = round.id;
  try {
    prepareRevealRound(round);
    render(adapter.getSnapshot());
    // v27 — 온라인 2인 방 게스트도 내 오픈 방식 설정(자동오픈/스퀴즈)대로 내가 베팅한 사이드를 스퀴즈한다
    await runDealSequence(round, { predealt: true, reveal: currentRevealMode() });
  } catch (e) {
    console.error(e);
  }
  view.squeeze = null;
  view.busy = false;
  render(adapter.getSnapshot());
}

function onlineSyncFromSnapshot(s) {
  if (!s || !s.online || !s.online.active) return;
  if (!onlineActive() || online.role !== 'guest') return;
  if (online.modalOpen && online.modalView === 'room' && online.adapter && online.adapter.hasSnap) closeOnlineModal();
  const rs = Number(s.online.resetSeq) || 0;
  if (rs !== online.resetSeen) {
    online.resetSeen = rs;
    if (rs > 0 && !view.busy) clearTableUi();
  }
  if (view.busy || view.squeeze) return;
  // v27 — 결과 배너가 떠 있는 동안에는 다음 판 오프닝을 시작하지 않는다 (스퀴즈 완료 → 결과 배너를 정상 시간만큼 보여 준다)
  if (!els.banner.hidden) return;
  if (s.phase === 'betting' && s.round && s.round.predealt && !s.round.resolved) {
    if (view.shownRoundId !== s.round.id) onlineBeginRound(s.round);
  } else if ((s.phase === 'dealing' || s.phase === 'squeeze') && s.round && s.round.resolved) {
    if (view.revealRoundId !== s.round.id) onlineBeginReveal(s.round);
  }
}

/* ---- 방 바(좌석 상태 칩 · READY 버튼 · OPEN 잠금) ---- */
function renderOnline(s) {
  const on = !!(s.online && s.online.active);
  els.app.classList.toggle('is-online', on);
  if (!on) {
    if (els.onlineBar) els.onlineBar.hidden = true;
    if (els.readyBtn) els.readyBtn.hidden = true;
    return;
  }
  if (els.onlineBar) els.onlineBar.hidden = false;
  if (els.obCode) els.obCode.textContent = s.online.code || '0000';
  const placeholderPeer = !s.online.peerNick || s.online.peerNick === '게스트' || s.online.peerNick === '방장';
  const html = (s.seats || [])
    .slice(0, 2)
    .map((seat, i) => {
      const isMe = i === s.online.mySeat;
      const offline = isMe ? false : !s.online.peerOnline;
      const ready = !!s.online.ready[i];
      const stTxt = offline ? (placeholderPeer ? '대기 중' : '연결 끊김') : ready ? '✓' : '베팅 중…';
      const cls = ['ob-chip', ready ? 'is-ready' : '', isMe ? 'is-me' : '', offline ? 'is-off' : ''].filter(Boolean).join(' ');
      return `<span class="${cls}" data-seat="${i}" data-state="${offline ? 'off' : ready ? 'ready' : 'betting'}" style="--seat:${seat.color}"><i class="ob-dot"></i><b>${escapeHtml(seat.name)}</b><em>${stTxt}</em></span>`;
    })
    .join('');
  if (els.obSeats && els.obSeats.dataset.sig !== html) {
    els.obSeats.dataset.sig = html;
    els.obSeats.innerHTML = html;
  }
  const peerOff = !s.online.peerOnline;
  if (els.obLeave) {
    els.obLeave.textContent = peerOff && !placeholderPeer ? '1인으로 복귀' : '나가기';
    els.obLeave.classList.toggle('is-return', peerOff && !placeholderPeer);
  }
  const canReady = s.phase === 'betting' && view.introDone && !view.busy && !!s.round && !s.round.resolved;
  if (els.readyBtn) {
    els.readyBtn.hidden = false;
    els.readyBtn.disabled = !canReady;
    els.readyBtn.classList.toggle('is-on', !!s.online.myReady);
    els.readyBtn.textContent = s.online.myReady ? '✓ READY' : 'READY';
    els.readyBtn.setAttribute('aria-pressed', s.online.myReady ? 'true' : 'false');
    els.readyBtn.setAttribute('aria-label', s.online.myReady ? '베팅 완료 취소' : '베팅 완료 READY');
  }
}

/* ---- CUT CARD (LAST HAND) 연출 ---- */
function syncCutCard(s) {
  const r = s.round;
  const show = !!(r && r.lastHand && (s.phase === 'betting' || s.phase === 'dealing' || s.phase === 'squeeze'));
  if (show) {
    if (view.cutShownRoundId !== r.id) {
      view.cutShownRoundId = r.id;
      if (els.cutCardFx) els.cutCardFx.hidden = false;
      if (els.cutBanner) {
        els.cutBanner.classList.remove('is-on');
        void els.cutBanner.offsetWidth;
        els.cutBanner.classList.add('is-on');
      }
      audio.play('chipStack');
    }
  } else if (view.cutShownRoundId) {
    view.cutShownRoundId = 0;
    if (els.cutBanner) els.cutBanner.classList.remove('is-on');
    if (els.cutCardFx) els.cutCardFx.hidden = true;
  }
}

function bindOnlineEvents() {
  if (els.onlineModal) {
    els.onlineModal.addEventListener('click', (e) => {
      if (e.target === els.onlineModal) closeOnlineModal();
    });
  }
  if (els.omClose) {
    els.omClose.addEventListener('click', () => {
      audio.play('click');
      closeOnlineModal();
    });
  }
  if (els.omNick) {
    els.omNick.addEventListener('input', () => {
      saveNick(readNickInput());
    });
    els.omNick.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (els.omCode) els.omCode.focus();
      }
    });
  }
  if (els.omCode) {
    els.omCode.addEventListener('input', () => {
      els.omCode.value = ResortNet.normalizeCode(els.omCode.value);
    });
    els.omCode.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        joinOnlineRoom();
      }
    });
  }
  if (els.omCreate) {
    els.omCreate.addEventListener('click', () => {
      audio.unlock();
      audio.play('click');
      createOnlineRoom();
    });
  }
  if (els.omJoinBtn) {
    els.omJoinBtn.addEventListener('click', () => {
      audio.unlock();
      audio.play('click');
      joinOnlineRoom();
    });
  }
  if (els.omLocal) {
    els.omLocal.addEventListener('click', () => {
      audio.play('click');
      if (onlineActive()) return;
      closeOnlineModal();
      adapter.sendAction({ type: 'SET_MODE', mode: 2 });
      toast('로컬 2인 — 좌석 탭에서 플레이어를 바꿔 베팅하세요', 2200);
    });
  }
  if (els.omCopy) {
    els.omCopy.addEventListener('click', () => copyRoomCode(els.omRoomCode ? els.omRoomCode.textContent : online.code));
  }
  if (els.omLeave) {
    els.omLeave.addEventListener('click', () => {
      audio.play('click');
      if (onlineActive()) leaveOnline();
      else closeOnlineModal();
    });
  }
  if (els.obCopy) {
    els.obCopy.addEventListener('click', () => copyRoomCode(online.code || (els.obCode ? els.obCode.textContent : '')));
  }
  if (els.obLeave) {
    els.obLeave.addEventListener('click', () => {
      audio.play('click');
      leaveOnline();
    });
  }
  if (els.readyBtn) {
    els.readyBtn.addEventListener('click', () => {
      if (!onlineActive()) return;
      audio.unlock();
      const cur = adapter.getSnapshot();
      if (!cur.online || cur.phase !== 'betting' || !cur.round || cur.round.resolved) return;
      const next = !cur.online.myReady;
      const res = adapter.sendAction({ type: 'READY', on: next });
      if (!res.ok) return;
      audio.play(next ? 'chip' : 'click');
      if (next) {
        const peerReady = !!(cur.online.peerReady && cur.online.peerOnline);
        toast(peerReady ? '양쪽 베팅 완료 — OPEN을 누르면 카드가 열려요!' : 'READY ✓ — 상대 베팅을 기다리는 중…', 2000);
      } else {
        toast('READY 취소 — 베팅을 다시 바꿀 수 있어요', 1600);
      }
    });
  }
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && online.modalOpen) closeOnlineModal();
  });
}

function bindEvents() {
  // mode toggle — v26: `2인` = 온라인 2인 방 입장 모달 · `1인` = (온라인 방이면) 1인 복귀 / 로컬 1인 전환
  for (const btn of els.modeBtns) {
    btn.addEventListener('click', () => {
      if (!view.introDone || view.busy) return;
      audio.unlock();
      audio.play('click');
      const mode = Number(btn.dataset.mode);
      if (mode === 2) {
        openOnlineModal();
        return;
      }
      if (onlineActive()) {
        leaveOnline();
        return;
      }
      if (mode !== snap.mode) adapter.sendAction({ type: 'SET_MODE', mode });
    });
  }

  // 2P seat tabs
  els.seatTabs.addEventListener('click', (e) => {
    const tab = e.target.closest('.seat-tab');
    if (!tab || !view.introDone || view.busy) return;
    audio.play('chipStack');
    adapter.sendAction({ type: 'SELECT_SEAT', index: Number(tab.dataset.seat) });
  });

  // curved 5-zone glass betting board (SVG zones) → bet at the zone's spot
  els.betBoard.addEventListener('click', (e) => {
    const zone = e.target && e.target.closest ? e.target.closest('.zone-g[data-bet]') : null;
    if (!zone) return;
    placeBetFrom(zone.dataset.bet, zone);
  });
  els.betBoard.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const zone = e.target && e.target.closest ? e.target.closest('.zone-g[data-bet]') : null;
    if (!zone) return;
    e.preventDefault();
    placeBetFrom(zone.dataset.bet, zone);
  });

  // v9 — click / tap a face-down card to open the hand (needs a bet on the table)
  els.cardsLayer.addEventListener('click', (e) => {
    const card = e.target && e.target.closest ? e.target.closest('.slot .card') : null;
    if (!card) return;
    if (!view.introDone || view.busy || view.squeeze) return;
    const s = adapter.getSnapshot();
    if (s.phase !== 'betting' || !s.round || !s.round.predealt || s.round.resolved) return;
    onDealClick('open', card);
  });

  // big felt PLAYER / BANKER labels (bonus bet targets)
  for (const zone of [els.feltBetPlayer, els.feltBetBanker]) {
    if (!zone) continue;
    zone.addEventListener('click', () => placeBetFrom(zone.dataset.bet, zone));
    zone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        placeBetFrom(zone.dataset.bet, zone);
      }
    });
  }

  els.cancelBtn.addEventListener('click', () => {
    if (!view.introDone || view.busy) return;
    const res = adapter.sendAction({ type: 'CLEAR_BETS' });
    if (res.ok) {
      audio.play('chipStack');
      toast('베팅을 취소했습니다');
    } else {
      audio.play('error');
    }
  });

  els.rebetBtn.addEventListener('click', () => {
    if (!view.introDone || view.busy) return;
    const res = adapter.sendAction({ type: 'REBET' });
    if (res.ok) {
      audio.play('chip');
      toast(`리벳 ${formatRed(res.amount)} 레드`);
    } else if (res.reason === 'insufficient') {
      audio.play('error');
      toast('리벳할 잔액이 부족합니다');
      pulseBalance();
    } else if (res.reason === 'nobets') {
      audio.play('error');
      toast('먼저 베팅하세요');
    }
  });

  els.dealBtn.addEventListener('click', () => onDealClick(currentRevealMode(), els.dealBtn));
  if (els.squeezeBtn) els.squeezeBtn.addEventListener('click', () => onDealClick(currentRevealMode(), els.squeezeBtn));

  // scale control (− / +) + fullscreen
  if (els.scaleDownBtn) els.scaleDownBtn.addEventListener('click', () => stepScale(-1));
  if (els.scaleUpBtn) els.scaleUpBtn.addEventListener('click', () => stepScale(1));
  if (els.fullscreenBtn) els.fullscreenBtn.addEventListener('click', toggleFullscreen);
  document.addEventListener('fullscreenchange', () => {
    syncFullscreenBtn();
    setTimeout(() => {
      layoutBox();
      view.roadKey = '';
      render(adapter.getSnapshot());
    }, 40);
  });
  document.addEventListener('webkitfullscreenchange', syncFullscreenBtn);

  // Roadmaps: tap/click the Bead Plate or Big Road panel → expand VIP modal
  const openRoad = () => openRoadModal();
  for (const panel of [els.beadPanel, els.bigroadPanel]) {
    if (!panel) continue;
    panel.addEventListener('click', openRoad);
    panel.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openRoad();
      }
    });
  }
  if (els.roadModalClose) els.roadModalClose.addEventListener('click', closeRoadModal);
  if (els.roadModal) {
    els.roadModal.addEventListener('click', (e) => {
      if (e.target === els.roadModal) closeRoadModal();
    });
  }
  els.quickOpen.addEventListener('click', () => {
    if (view.squeeze) finishSqueeze(view.squeeze, 'button');
  });

  els.soundBtn.addEventListener('click', () => {
    const muted = audio.toggle();
    if (!muted) audio.play('click');
    els.soundBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    if (settingsOpen()) syncSettingsUI();
  });

  // v15 — ⚙ 설정 drawer open / close
  els.settingsBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    audio.unlock();
    audio.play('click');
    toggleSettings();
  });
  // v28 — 🚪 나가기: 온라인 방이면 안전 퇴장·지갑 저장 후 → REDMA RESORT 로비 허브로 이동
  if (els.exitBtn) {
    els.exitBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      audio.unlock();
      audio.play('click');
      exitToLobby();
    });
  }
  // v22 — 상단 + 리필 버튼: 항상 클릭 가능. 1,000 미만이면 100,000으로 충전, 이상이면 잔액은 그대로 두고 안내 토스트.
  els.balanceBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!view.introDone) return;
    audio.unlock();
    const cur = adapter.getSnapshot();
    const seat = cur.seats[Math.min(cur.activeSeat, cur.seats.length - 1)];
    if (seat.balance >= REFILL_MIN_BALANCE) {
      audio.play('click');
      toast('보유 레드가 1,000 미만일 때 리필할 수 있어요', 2200);
      if (settingsOpen()) syncSettingsUI();
      return;
    }
    if (view.busy || cur.phase !== 'betting') {
      toast('지금은 리필할 수 없습니다');
      return;
    }
    const res = adapter.sendAction({ type: 'REFILL' });
    if (res.ok && res.added > 0) {
      audio.play('chip');
      toast('100,000 레드로 리필됐어요!', 2200);
    } else if (res.ok) {
      toast(`최대 보유 한도(${formatRed(MAX_BALANCE)} 레드)입니다`);
    } else if (res.reason === 'balance-too-high') {
      toast('보유 레드가 1,000 미만일 때 리필할 수 있어요', 2200);
    } else {
      toast('지금은 리필할 수 없습니다');
    }
    if (settingsOpen()) syncSettingsUI();
  });
  // v23 — 테이블 하단 즉시 리필 필: 상단 + · ⚙ 설정 리필과 100% 동일한 v22 통일 레드 정책(항상 클릭 가능)
  if (els.tableRefillBtn) {
    els.tableRefillBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!view.introDone) return;
      audio.unlock();
      const cur = adapter.getSnapshot();
      const seat = cur.seats[Math.min(cur.activeSeat, cur.seats.length - 1)];
      if (seat.balance >= REFILL_MIN_BALANCE) {
        audio.play('click');
        toast('보유 레드가 1,000 미만일 때 리필할 수 있어요', 2200);
        if (settingsOpen()) syncSettingsUI();
        return;
      }
      if (view.busy || cur.phase !== 'betting') {
        toast('지금은 리필할 수 없습니다');
        return;
      }
      const res = adapter.sendAction({ type: 'REFILL' });
      if (res.ok && res.added > 0) {
        audio.play('chip');
        toast('100,000 레드로 리필됐어요!', 2200);
      } else if (res.ok) {
        toast(`최대 보유 한도(${formatRed(MAX_BALANCE)} 레드)입니다`);
      } else if (res.reason === 'balance-too-high') {
        toast('보유 레드가 1,000 미만일 때 리필할 수 있어요', 2200);
      } else {
        toast('지금은 리필할 수 없습니다');
      }
      if (settingsOpen()) syncSettingsUI();
    });
  }
  els.settingsClose.addEventListener('click', () => {
    audio.play('click');
    closeSettings();
  });
  if (els.settingsBackdrop) els.settingsBackdrop.addEventListener('click', () => closeSettings());

  // 01 · 테이블 색 — 스와치 카드를 누르면 즉시 적용 + localStorage
  if (els.feltSwatches) {
    els.feltSwatches.addEventListener('click', (e) => {
      const b = e.target.closest('.set-felt');
      if (!b) return;
      e.stopPropagation();
      applyFelt(b.dataset.felt);
      audio.play('click');
      const f = FELTS.find((x) => x.id === b.dataset.felt);
      toast(`테이블 색 · ${f ? f.name : ''}`);
    });
  }

  // 02 · 카드 오픈 방식 — 스퀴즈 / 자동오픈
  for (const b of els.openModeBtns || []) {
    b.addEventListener('click', () => {
      applyOpenMode(b.dataset.openMode);
      audio.unlock();
      audio.play('click');
      toast(openMode === 'auto' ? '카드 오픈 · 자동오픈' : '카드 오픈 · 스퀴즈');
    });
  }

  // 03 · 게임 설명 아코디언
  if (els.guideToggle) {
    els.guideToggle.addEventListener('click', () => {
      const show = els.guideBody.hidden;
      els.guideBody.hidden = !show;
      els.guideToggle.setAttribute('aria-expanded', show ? 'true' : 'false');
      els.guideCard.classList.toggle('is-open', show);
      audio.play('click');
    });
  }

  // 04 · 사운드 · BGM
  if (els.setSoundToggle) {
    els.setSoundToggle.addEventListener('click', () => {
      audio.unlock();
      const muted = audio.toggle();
      if (!muted) audio.play('click');
      els.soundBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
      syncSettingsUI();
      toast(muted ? '효과음을 껐습니다' : '효과음을 켰습니다');
    });
  }
  if (els.setBgmToggle) {
    els.setBgmToggle.addEventListener('click', () => {
      audio.unlock();
      const on = audio.setBgmEnabled(!audio.isBgmEnabled());
      audio.play('click');
      syncSettingsUI();
      toast(on ? '배경음악을 켰습니다' : '배경음악을 껐습니다');
    });
  }
  for (const tb of els.setTrackBtns || []) {
    tb.addEventListener('click', () => {
      const id = audio.setBgmTrack(tb.dataset.bgmTrack);
      audio.unlock();
      audio.play('click');
      syncSettingsUI();
      toast(id === 'mystic' ? 'BGM · 적토마 미스틱' : 'BGM · 벨벳 느와르 재즈');
    });
  }
  if (els.setReplay) {
    els.setReplay.addEventListener('click', () => {
      if (view.busy || snap.phase !== 'betting' || view.introState !== 'live') {
        toast('지금은 오프닝을 다시 볼 수 없습니다');
        return;
      }
      audio.unlock();
      closeSettings();
      startOpening({ first: false });
    });
  }

  // 05 · 게임 관리
  if (els.setRefill) {
    els.setRefill.addEventListener('click', () => {
      if (!view.introDone) return;
      const cur = adapter.getSnapshot();
      const seat = cur.seats[Math.min(cur.activeSeat, cur.seats.length - 1)];
      if (seat.balance >= REFILL_MIN_BALANCE) {
        audio.play('click');
        toast('보유 레드가 1,000 미만일 때 리필할 수 있어요', 2200);
        syncSettingsUI();
        return;
      }
      if (view.busy || cur.phase !== 'betting') {
        toast('지금은 리필할 수 없습니다');
        syncSettingsUI();
        return;
      }
      const res = adapter.sendAction({ type: 'REFILL' });
      if (res.ok && res.added > 0) {
        audio.play('chip');
        toast('100,000 레드로 리필됐어요!', 2200);
      } else if (res.ok) {
        toast(`최대 보유 한도(${formatRed(MAX_BALANCE)} 레드)입니다`);
      } else if (res.reason === 'balance-too-high') {
        toast('보유 레드가 1,000 미만일 때 리필할 수 있어요', 2200);
      } else {
        toast('지금은 리필할 수 없습니다');
      }
      syncSettingsUI();
    });
  }
  if (els.setClearHistory) {
    els.setClearHistory.addEventListener('click', () => {
      adapter.sendAction({ type: 'HISTORY_CLEAR' });
      audio.play('click');
      toast('출목표를 지웠습니다');
      syncSettingsUI();
    });
  }
  if (els.setResetAll) {
    els.setResetAll.addEventListener('click', () => {
      if (view.busy || view.squeeze) {
        toast('딜링이 끝난 뒤에 슈를 섞을 수 있습니다');
        return;
      }
      if (!view.resetArmed) {
        view.resetArmed = true;
        els.setResetAll.classList.add('is-confirm');
        if (els.setResetLabel) els.setResetLabel.textContent = '정말 슈를 새로 섞을까요? 다시 누르기';
        view.resetTimer = setTimeout(disarmReset, 3600);
        audio.play('click');
        return;
      }
      disarmReset();
      doResetAll();
      closeSettings();
    });
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && view.roadModalOpen) {
      closeRoadModal();
      return;
    }
    if (settingsOpen() && e.key === 'Escape') {
      closeSettings();
      return;
    }
    if (view.squeeze && !view.squeeze.done && (e.code === 'Space' || e.key === ' ' || e.key === 'Enter')) {
      const active = document.activeElement;
      const tag = active ? active.tagName : '';
      if (tag === 'BUTTON' || active === els.quickOpen) return; // let the button's own click fire
      e.preventDefault();
      finishSqueeze(view.squeeze, 'key');
    }
  });

  // opening video events
  els.video.addEventListener('ended', () => finishIntro('ended'));
  els.video.addEventListener('error', () => {
    if (view.introState === 'intro') finishIntro('error');
  });
  els.video.addEventListener('timeupdate', () => {
    const d = els.video.duration;
    if (d && Number.isFinite(d)) {
      els.openingProgress.style.width = `${clamp(els.video.currentTime / d, 0, 1) * 100}%`;
    }
  });
  els.skipBtn.addEventListener('click', () => finishIntro('skip'));
  els.soundOnBtn.addEventListener('click', () => {
    audio.unlock();
    const v = els.video;
    v.muted = audio.isMuted();
    try {
      v.currentTime = 0;
    } catch (_e) {
      /* ignore */
    }
    try {
      v.pause();
    } catch (_e) {
      /* ignore */
    }
    els.soundOnBtn.hidden = true;
    v.play().catch(() => {
      els.soundOnBtn.hidden = false;
    });
  });

  window.addEventListener('resize', () => {
    syncLayoutMode();
    layoutBox();
    view.roadKey = '';
    render(adapter.getSnapshot());
  });
  window.addEventListener('orientationchange', () => setTimeout(() => {
    syncLayoutMode();
    layoutBox();
    view.roadKey = '';
    render(adapter.getSnapshot());
  }, 60));
  if (mqMobile.addEventListener) {
    mqMobile.addEventListener('change', () => {
      syncLayoutMode();
      layoutBox();
      view.roadKey = '';
      render(adapter.getSnapshot());
    });
  }
}

/* ============================================================================
 * TABLE ART (superellipse emerald oval · leather rail · champagne gold arc)
 * ========================================================================== */
function buildTableArt() {
  const rail = superellipsePath(672, 380, 728, 352, 2.5);
  const seam = superellipsePath(672, 380, 704, 336, 2.5);
  const felt = superellipsePath(672, 380, 690, 325, 2.5);
  const gold = superellipsePath(672, 380, 650, 314, 2.9);
  els.artRail.setAttribute('d', rail);
  els.artRailShinePath.setAttribute('d', rail);
  els.artRailClipPath.setAttribute('d', rail);
  els.artRailSeam.setAttribute('d', seam);
  els.artFelt.setAttribute('d', felt);
  els.artFeltClipPath.setAttribute('d', felt);
  els.artFeltEdge.setAttribute('d', felt);
  els.artGold.setAttribute('d', gold);
}

/* ============================================================================
 * v9 — FELT BETTING FLOOR (SVG halves + live chip markers)
 * ========================================================================== */
let boardCompact = null;
function buildBetBoard() {
  const compact = isMobile();
  boardCompact = compact;
  if (compact) {
    // v9 mobile: green felt floor, PLAYER | BANKER halves split by one thin line
    els.betBoard.classList.add('is-grid');
    els.betBoard.innerHTML = betBoardMobileHTML();
    return;
  }
  els.betBoard.classList.remove('is-grid');
  const markers = BET_HALVES.map((z) => {
    const left = z.bet === 'player' ? 25 : 75;
    // v10 — pair cells now sit above the words → main-bet chips rest below the words
    return `<div class="zone-markers is-empty" data-markers="${z.bet}" style="left:${left}%;top:82%"></div>`;
  }).join('');
  // v10 — pair cell chip markers sit on the P. PAIR / B. PAIR cells above the words
  const pairMarkers = PAIR_ZONES.map((z, i) => {
    const left = i === 0 ? 25 : 75;
    return `<div class="zone-markers is-empty" data-markers="${z.bet}" style="left:${left}%;top:7%"></div>`;
  }).join('');
  // v11 — TIE cell chip markers sit on the TIE cell above the centre divider
  const tieMarkers = `<div class="zone-markers is-empty" data-markers="${TIE_ZONE.bet}" style="left:50%;top:7%"></div>`;
  els.betBoard.innerHTML = betBoardFeltSVG() + markers + pairMarkers + tieMarkers;
}

const promptHome = els.openPrompt ? els.openPrompt.parentElement : null;
const promptNext = els.openPrompt ? els.openPrompt.nextElementSibling : null;
function syncPromptHost() {
  if (!els.openPrompt) return;
  const host = isMobile() ? els.promptHost : promptHome;
  if (!host || els.openPrompt.parentElement === host) return;
  if (isMobile()) host.appendChild(els.openPrompt);
  else host.insertBefore(els.openPrompt, promptNext && promptNext.parentElement === host ? promptNext : null);
}

function syncLayoutMode() {
  syncPromptHost();
  if (boardCompact !== isMobile()) {
    buildBetBoard();
    renderMarkers(adapter.getSnapshot());
  }
}


/* ============================================================================
 * v10 — TABLE FELT COLOUR (5 luxury themes, remembered in localStorage)
 * ========================================================================== */
const FELT_KEY = 'redmaresort_felt_v1';
const FELTS = [
  { id: 'green', name: '클래식 그린' },
  { id: 'navy', name: '로열 네이비' },
  { id: 'burgundy', name: '버건디 와인' },
  { id: 'teal', name: '에메랄드 틸' },
  { id: 'black', name: '미드나잇 블랙' },
];
function loadFelt() {
  try {
    const raw = storage && storage.getItem(FELT_KEY);
    if (FELTS.some((f) => f.id === raw)) return raw;
  } catch (_e) {
    /* ignore */
  }
  return 'green';
}
function applyFelt(id, { persist = true } = {}) {
  const felt = FELTS.some((f) => f.id === id) ? id : 'green';
  els.app.dataset.felt = felt;
  if (persist) {
    try {
      if (storage) storage.setItem(FELT_KEY, felt);
    } catch (_e) {
      /* ignore */
    }
  }
  if (els.feltSwatches) {
    for (const b of els.feltSwatches.querySelectorAll('.set-felt')) {
      const on = b.dataset.felt === felt;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    }
  }
}
function buildFeltSwatches() {
  if (!els.feltSwatches) return;
  els.feltSwatches.innerHTML = FELTS.map(
    (f) =>
      `<button type="button" class="set-felt" role="radio" aria-checked="false" data-felt="${f.id}" aria-label="${f.name} 테이블 색" title="${f.name}"><i class="set-felt-dot" aria-hidden="true"></i><span class="set-felt-name">${f.name}</span></button>`
  ).join('');
  applyFelt(loadFelt(), { persist: false });
}

/* ============================================================================
 * v15 — CARD OPEN MODE (자동오픈 = default · 스퀴즈 = manual squeeze · localStorage)
 * ========================================================================== */
const OPEN_MODE_KEY = 'redmaresort_open_mode_v1';
const OPEN_MODE_NOTE = {
  squeeze: '카드를 아래에서 위로 끌어 올려 한 장씩 직접 공개합니다.',
  auto: '베팅 후 OPEN을 누르면 스퀴즈 없이 카드가 순서대로 자동 공개됩니다.',
};
/** v15 — 기본값은 자동오픈(auto). 스퀴즈는 ⚙ 설정에서 골라 바꾼다 (localStorage에 저장). */
const DEFAULT_OPEN_MODE = 'auto';
function loadOpenMode() {
  try {
    const raw = storage && storage.getItem(OPEN_MODE_KEY);
    if (raw === 'auto' || raw === 'squeeze') return raw;
  } catch (_e) {
    /* ignore */
  }
  return DEFAULT_OPEN_MODE;
}
let openMode = loadOpenMode();
function applyOpenMode(mode, { persist = true } = {}) {
  openMode = mode === 'auto' ? 'auto' : 'squeeze';
  els.app.dataset.openMode = openMode;
  if (persist) {
    try {
      if (storage) storage.setItem(OPEN_MODE_KEY, openMode);
    } catch (_e) {
      /* ignore */
    }
  }
  for (const b of els.openModeBtns || []) {
    const on = b.dataset.openMode === openMode;
    b.classList.toggle('is-active', on);
    b.setAttribute('aria-checked', on ? 'true' : 'false');
  }
  if (els.openModeNote) els.openModeNote.textContent = OPEN_MODE_NOTE[openMode];
  if (els.squeezeBtn) {
    els.squeezeBtn.textContent = openMode === 'auto' ? 'OPEN' : 'SQUEEZE';
    els.squeezeBtn.setAttribute(
      'aria-label',
      openMode === 'auto' ? '자동 오픈 — 카드 자동 공개' : 'SQUEEZE — 카드 아래쪽을 위로 끌어올려 공개'
    );
  }
}
/** Run-mode handed to onDealClick: 'open' skips the squeeze (auto open). */
function currentRevealMode() {
  return openMode === 'auto' ? 'open' : 'squeeze';
}

/* ============================================================================
 * BOOT
 * ========================================================================== */
buildTableArt();
buildBetBoard();
buildDealerTray();
buildFeltSwatches();
applyOpenMode(openMode, { persist: false });
syncSettingsUI();
syncPromptHost();
buildChipRack();
bindEvents();
bindOnlineEvents();
if (els.omNick) els.omNick.value = loadSavedNick();
applyScale(loadScalePercent(), { persist: false });
syncFullscreenBtn();
adapterUnsub = adapter.subscribe(render);
preloadCardFaces();

// debug / automation handle (read + actions only — same actions the UI sends)
window.__redmaBaccarat = {
  adapter,
  audio,
  view,
  getBgmState: () => audio.getBgmState(),
  getBgmTrack: () => audio.getBgmTrack(),
  setBgmTrack: (id) => { const t = audio.setBgmTrack(id); syncSettingsUI(); return t; },
  getOpenMode: () => openMode,
  applyOpenMode: (m, opts) => { applyOpenMode(m, opts); return openMode; },
  openSettings,
  closeSettings,
  isSettingsOpen: settingsOpen,
  syncSettingsUI,
  getSnapshot: () => adapter.getSnapshot(),
  sendAction: (a) => adapter.sendAction(a),
  isMobile,
  applyScale: (p) => applyScale(p, { flash: true }),
  applyFelt: (id) => applyFelt(id, { persist: true }),
  playWinnerHorse,
  playNaturalFx,
  naturalFxState,
  getVoiceState: () => audio.getVoiceState(),
  openRoadModal,
  closeRoadModal,
  // v23 — JACKPOT MISSION ×10 hooks (verification / demo only · no UI buttons)
  triggerJackpotMission,
  setJackpotMission,
  setJackpotNextRound,
  getJackpotState: jackpotStateSnapshot,
  isJackpotActive: () => view.jackpot.active,
  // v26 — 컷카드 검증 훅 (UI 버튼 노출 금지) · 온라인 2인 방
  setShoeRemaining: (n) => adapter.sendAction({ type: 'SET_SHOE_REMAINING', remaining: n }),
  getOnlineState: () => {
    const s = adapter.getSnapshot();
    return s.online
      ? { ...s.online, status: online.adapter ? online.adapter.status : 'off', modalOpen: online.modalOpen, modalView: online.modalView, role: online.role || null }
      : { active: false };
  },
  openOnlineModal,
  closeOnlineModal,
  leaveOnline,
  exitToLobby,
  getSideHitFxState: sideHitFxState,
  collectSideHits,
  getCutCardState: () => {
    const s = adapter.getSnapshot();
    const b = els.cutBanner;
    const r = b ? b.getBoundingClientRect() : null;
    return {
      visible: !!(els.cutCardFx && !els.cutCardFx.hidden && b && b.classList.contains('is-on')),
      text: b ? b.textContent.replace(/\s+/g, ' ').trim() : '',
      roundId: view.cutShownRoundId,
      lastHand: !!(s.round && s.round.lastHand),
      shoe: s.shoe ? { remaining: s.shoe.remaining, total: s.shoe.total, reshuffled: !!s.shoe.reshuffled, cutCard: !!s.shoe.cutCard } : null,
      rect: r ? { l: +r.left.toFixed(1), t: +r.top.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) } : null,
    };
  },
};
// v23 — the brief's hook name: window.__redmaresort.triggerJackpotMission([card1, card2])
window.__redmaresort = window.__redmaBaccarat;

els.app.dataset.intro = 'intro';
els.app.dataset.lifted = '0';
view.introState = 'intro';

(async function boot() {
  if (params.get('skipintro') === '1') {
    els.opening.classList.add('is-hidden');
    // don't waste ~9MB fetching the opening film when it is skipped
    try {
      els.video.removeAttribute('src');
      els.video.load();
    } catch (_e) {
      /* ignore */
    }
    finishIntro('skip');
    return;
  }
  await startOpening({ first: true });
})();
