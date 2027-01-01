/* ============================================================================
 * REDMA RESORT · 바카라 v1 — app.js
 * UI controller: renders snapshots from the transport adapter, runs the deal /
 * squeeze choreography, and owns the opening-film → live-table match cut
 * (real photographic card → crisp game card slow morph).
 * ========================================================================== */

import { buildBigRoad, formatRed, shortRed, cardValue, BET_SPOTS } from './engine.js';
import { LocalTableAdapter, CHIPS, MIN_CHIP, totalOf } from './state.js';
import { BaccaratAudio } from './audio.js';
import { CARD_DEFS_SVG, cardFaceHTML, cardBackSVG, allCardFaceSrcs, chipSVG, markerSVG, bigRoadSVG, CHIP_COLORS } from './cards.js';

/* ------------------------------------------------------------ helpers --- */
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const mqMobile = window.matchMedia('(orientation: portrait), (max-width: 760px)');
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
  video: $('openingVideo'),
  skipBtn: $('skipBtn'),
  soundOnBtn: $('soundOnBtn'),
  openingProgress: $('openingProgress'),
  soundBtn: $('soundBtn'),
  replayBtn: $('replayBtn'),
  menuBtn: $('menuBtn'),
  balanceBtn: $('balanceBtn'),
  balanceValue: $('balanceValue'),
  modeBtns: Array.from(document.querySelectorAll('.mode-btn')),
  stage: $('stage'),
  feltWrap: $('feltWrap'),
  feltBox: $('feltBox'),
  cardsLayer: $('cardsLayer'),
  badgePlayer: $('badgePlayer'),
  badgeBanker: $('badgeBanker'),
  seatTabs: $('seatTabs'),
  banner: $('banner'),
  bannerTitle: $('bannerTitle'),
  bannerScore: $('bannerScore'),
  bannerPairs: $('bannerPairs'),
  bannerSeats: $('bannerSeats'),
  quickOpen: $('quickOpen'),
  squeezeHint: $('squeezeHint'),
  tableControls: $('tableControls'),
  shoeInfo: $('shoeInfo'),
  chips: $('chips'),
  cancelBtn: $('cancelBtn'),
  rebetBtn: $('rebetBtn'),
  dealBtn: $('dealBtn'),
  bigroadSvg: $('bigroadSvg'),
  bigroadScroll: $('bigroadScroll'),
  menu: $('menu'),
  menuResetAll: $('menuResetAll'),
  menuRefillNote: $('menuRefillNote'),
  toast: $('toast'),
};

const storage = safeStorage();
const params = new URLSearchParams(location.search);
const seedRaw = params.get('seed');
const seed = seedRaw != null && seedRaw !== '' && Number.isFinite(Number(seedRaw)) ? Number(seedRaw) >>> 0 : null;
const audio = new BaccaratAudio({ storage });
const adapter = new LocalTableAdapter({ storage, seed });
let snap = adapter.getSnapshot();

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
};

/* ============================================================================
 * RENDER (state → UI). Never rebuilds cards; the deal choreography owns them.
 * ========================================================================== */
function render(s) {
  snap = s;
  const activeSeat = s.seats[Math.min(s.activeSeat, s.seats.length - 1)];

  els.app.dataset.phase = s.phase;
  els.app.dataset.mode = String(s.mode);

  // mode toggle
  for (const b of els.modeBtns) {
    const on = Number(b.dataset.mode) === s.mode;
    b.classList.toggle('is-active', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.disabled = s.phase !== 'betting' || !view.introDone;
  }

  // balance pill (active seat)
  els.balanceValue.textContent = formatRed(activeSeat.balance);
  els.balanceBtn.classList.toggle('is-low', activeSeat.balance < MIN_CHIP && s.phase === 'betting');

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

  // buttons
  const betting = s.phase === 'betting' && view.introDone && !view.busy;
  els.dealBtn.disabled = !(betting && s.seats.some((st) => st.totalBet > 0));
  els.cancelBtn.disabled = !(betting && activeSeat.totalBet > 0);
  els.rebetBtn.disabled = !(betting && totalOf(activeSeat.lastBets) > 0);

  // shoe counter + round
  els.shoeInfo.textContent = `SHOE ${s.shoe.remaining}/${s.shoe.total} · R ${s.roundNo}`;

  // big road
  renderBigRoad(s);

  // menu refill caption
  if (els.menuRefillNote) {
    els.menuRefillNote.textContent = `${activeSeat.name} · ${formatRed(activeSeat.balance)} → 1,000,000 레드`;
  }

  // fresh table (boot / reset) → the movie's anchor card waits on PLAYER
  if (!view.busy && s.round == null && view.anchorActive) ensureAnchorCard();
}

function renderMarkers(s) {
  for (const spot of BET_SPOTS) {
    const box = els.tableControls.querySelector(`[data-chips="${spot}"]`);
    const pill = els.tableControls.querySelector(`[data-bet="${spot}"]`);
    if (!box || !pill) continue;
    let html = '';
    for (const seat of s.seats) {
      const amt = seat.bets[spot] || 0;
      if (amt > 0) html += markerSVG(shortRed(amt), seat.color);
    }
    box.innerHTML = html;
    pill.classList.toggle('has-bet', html !== '');
  }
}

function renderSeatTabs(s) {
  if (s.mode < 2) {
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

function renderBigRoad(s) {
  const road = buildBigRoad(s.history);
  const visibleCols = isMobile() ? 28 : 24;
  const key = `${s.history.length}|${visibleCols}`;
  if (key === view.roadKey) return;
  view.roadKey = key;
  const { svg, width, height } = bigRoadSVG(road, { visibleCols });
  els.bigroadSvg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  els.bigroadSvg.setAttribute('width', String(width));
  els.bigroadSvg.setAttribute('height', String(height));
  els.bigroadSvg.innerHTML = svg;
  requestAnimationFrame(() => {
    els.bigroadScroll.scrollLeft = els.bigroadScroll.scrollWidth;
  });
}

/* ============================================================================
 * CARDS & BADGES
 * ========================================================================== */
function slotEl(key) {
  return els.cardsLayer.querySelector(`[data-slot="${key}"]`);
}

const SLOT_KEYS = ['p1', 'p2', 'p3', 'b1', 'b2', 'b3'];

function createCardEl(card) {
  const el = document.createElement('div');
  el.className = 'card is-down';
  el.innerHTML = `
    <div class="card-face-layer">${card ? cardFaceHTML(card) : ''}</div>
    <div class="card-curl"></div>
    <div class="card-back-layer">${cardBackSVG()}</div>
    <div class="card-flap">${cardBackSVG()}</div>
    <div class="card-sheen"></div>`;
  return el;
}

/** Warm the browser cache with all 52 card faces (instant flips, no pop-in). */
function preloadCardFaces() {
  for (const src of allCardFaceSrcs()) {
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
  }, 700);
}

/** The opening film's card: crisp game back + real photographic layer on top. */
function ensureAnchorCard() {
  const slot = slotEl('p1');
  if (!slot) return null;
  if (slot.querySelector('.card.is-anchor')) return slot.querySelector('.card.is-anchor');
  const card = createCardEl(null);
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
    const rev = keys.filter((k) => view.revealed.has(k)).length;
    if (cards.length > 0 && rev === cards.length) {
      badge.textContent = String(cards.reduce((sum, c) => sum + cardValue(c), 0) % 10);
      badge.classList.add('is-live');
    } else {
      badge.textContent = '?';
      badge.classList.remove('is-live');
    }
  }
}

function paintBadgesFinal(lr) {
  els.badgePlayer.textContent = String(lr.playerTotal);
  els.badgeBanker.textContent = String(lr.bankerTotal);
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
  hideBanner();
  view.shownRoundId = round.id;
  view.slots = assignSlots(round);
  view.revealed = new Set();
  view.squeeze = null;
  els.quickOpen.hidden = true;
  els.squeezeHint.hidden = true;
  els.cardsLayer.querySelectorAll('.slot').forEach((sl) => sl.classList.remove('is-squeeze-slot'));

  const pcount = view.slots.filter((s) => s.side === 'P').length;
  const bcount = view.slots.filter((s) => s.side === 'B').length;
  els.cardsLayer.dataset.pcount = String(pcount);
  els.cardsLayer.dataset.bcount = String(bcount);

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
    anchorEl.querySelector('.card-face-layer').innerHTML = cardFaceHTML(round.dealOrder[0].card);
    anchorEl.classList.remove('has-photo', 'is-morphing', 'is-up', 'is-squeezing', 'is-dealing');
    anchorEl.style.removeProperty('--peel');
    // stays on the exact movie-frame rect until PLAYER's 2nd card is dealt
    setAnchorParked(true);
  } else {
    setAnchorParked(false);
  }
  view.anchorActive = false;

  paintBadges(round);
}

async function flipReveal(key, token) {
  const slot = slotEl(key);
  const card = slot && slot.querySelector('.card');
  if (!card) return;
  audio.play('flip');
  card.classList.remove('is-down');
  card.classList.add('is-up');
  await wait(215);
  if (token !== view.seq) return;
  view.revealed.add(key);
  paintBadges(adapter.getSnapshot().round);
  await wait(120);
}

async function runDealSequence(round) {
  const token = view.seq;
  const slots = view.slots;
  const lastIdx = slots.length - 1;
  const anchorP1 = view.anchorInSlot;

  // 1) base four cards slide in (the opening-hand anchor card stays in place)
  for (let i = 0; i < 4; i++) {
    if (token !== view.seq) return;
    const item = slots[i];
    if (i === 0 && anchorP1) {
      const c = slotEl('p1').querySelector('.card');
      if (c) {
        c.classList.remove('anchor-pulse');
        void c.offsetWidth;
        c.classList.add('anchor-pulse');
        setTimeout(() => c.classList.remove('anchor-pulse'), 620);
      }
      audio.play('chipStack');
      await wait(220);
      continue;
    }
    const slot = slotEl(item.key);
    const card = createCardEl(item.card);
    slot.appendChild(card);
    card.classList.add('is-dealing');
    setTimeout(() => card.classList.remove('is-dealing'), 420);
    // PLAYER's 2nd card has landed → the anchor glides left into the row
    if (i === 2 && item.side === 'P' && item.idx === 2 && els.cardsLayer.dataset.parked === '1') slideAnchorIntoRow();
    audio.play('card');
    await wait(215);
  }
  await wait(280);
  if (token !== view.seq) return;

  // 2) auto-reveal every card except the final one
  for (let i = 0; i < lastIdx; i++) {
    if (token !== view.seq) return;
    const item = slots[i];
    if (i >= 4) {
      const slot = slotEl(item.key);
      if (!slot.querySelector('.card')) {
        const card = createCardEl(item.card);
        slot.appendChild(card);
        card.classList.add('is-dealing');
        setTimeout(() => card.classList.remove('is-dealing'), 420);
        audio.play('card');
        await wait(400);
      }
    }
    await flipReveal(item.key, token);
    if (token !== view.seq) return;
  }

  // 3) the final card enters 3D squeeze mode
  const finalItem = slots[lastIdx];
  if (lastIdx >= 4) {
    const slot = slotEl(finalItem.key);
    if (!slot.querySelector('.card')) {
      const card = createCardEl(finalItem.card);
      slot.appendChild(card);
      card.classList.add('is-dealing');
      setTimeout(() => card.classList.remove('is-dealing'), 420);
      audio.play('card');
      await wait(440);
    }
  }
  if (token !== view.seq) return;
  beginSqueeze(finalItem, lastIdx, round);

  await new Promise((resolve) => {
    view.squeezeResolve = resolve;
  });
}

/* ------------------------------------------------------------ squeeze --- */
function beginSqueeze(item, idx, round) {
  adapter.sendAction({ type: 'BEGIN_SQUEEZE' });
  const slot = slotEl(item.key);
  const card = slot.querySelector('.card');
  const s = { key: item.key, idx, card, slot, round, done: false, peel: 0, drag: null };
  view.squeeze = s;
  slot.classList.add('is-squeeze-slot');
  card.classList.add('is-squeezing');
  card.style.setProperty('--peel', '0');
  els.quickOpen.hidden = false;
  els.squeezeHint.hidden = false;
  audio.play('chipStack');
  bindSqueeze(s);
}

function bindSqueeze(s) {
  const card = s.card;

  const onMove = (e) => {
    if (!s.drag || e.pointerId !== s.drag.id || s.done) return;
    const rect = card.getBoundingClientRect();
    const dx = e.clientX - s.drag.x;
    const dy = e.clientY - s.drag.y;
    // peeling the bottom-right corner follows an up-left pull
    const pull = Math.hypot(Math.max(0, -dx), Math.max(0, -dy));
    const travel = Math.max(40, rect.width * 1.18);
    const p = clamp(pull / travel, 0, 1);
    s.drag.peel = p;
    s.peel = p;
    card.style.setProperty('--peel', p.toFixed(4));
    const tick = Math.floor(p * 8);
    if (tick > s.drag.ticks) {
      s.drag.ticks = tick;
      audio.play('squeeze');
    }
    if (p >= 0.55) finishSqueeze(s, 'drag');
  };

  const onUp = (e) => {
    if (!s.drag || (e && e.pointerId !== s.drag.id)) return;
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    card.classList.remove('is-grabbing');
    const from = s.drag.peel;
    s.drag = null;
    if (!s.done && from > 0.001) animateSnapBack(s, from);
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

function animateSnapBack(s, from) {
  const t0 = performance.now();
  const ms = 170;
  const step = (now) => {
    if (s.done || view.squeeze !== s) return;
    const k = clamp((now - t0) / ms, 0, 1);
    const e = 1 - Math.pow(1 - k, 3);
    const p = from * (1 - e);
    s.peel = p;
    s.card.style.setProperty('--peel', p.toFixed(4));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function animatePeelTo(s, from, to, ms) {
  const t0 = performance.now();
  const step = (now) => {
    const k = clamp((now - t0) / ms, 0, 1);
    const e = 1 - Math.pow(1 - k, 3);
    const p = from + (to - from) * e;
    s.card.style.setProperty('--peel', p.toFixed(4));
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

  animatePeelTo(s, s.peel, 1, 150);
  audio.play('reveal');
  await wait(170);
  if (token !== view.seq) return;

  card.classList.remove('is-squeezing', 'is-down');
  card.style.removeProperty('--peel');
  card.classList.add('is-up');
  view.revealed.add(s.key);
  paintBadges(s.round);
  audio.play('flip');
  await wait(440);
  if (token !== view.seq) return;
  s.slot.classList.remove('is-squeeze-slot');

  // settle: pays every active seat, pushes the round into the Big Road, saves
  adapter.sendAction({ type: 'SETTLE' });
  const fresh = adapter.getSnapshot();
  showResult(fresh);
  if (view.squeezeResolve) {
    const resolve = view.squeezeResolve;
    view.squeezeResolve = null;
    resolve();
  }
}

/* ------------------------------------------------------------ result ---- */
function showResult(s) {
  const lr = s.lastResult;
  if (!lr) return;
  paintBadgesFinal(lr);

  const title = lr.winner === 'player' ? 'PLAYER WIN' : lr.winner === 'banker' ? 'BANKER WIN' : 'TIE';
  els.bannerTitle.textContent = title;
  els.bannerTitle.className = `banner-title win-${lr.winner}`;
  els.bannerScore.textContent = `${lr.playerTotal} : ${lr.bankerTotal}`;

  const pairs = [];
  if (lr.playerPair) pairs.push('P.PAIR');
  if (lr.bankerPair) pairs.push('B.PAIR');
  if (lr.natural) pairs.push('NATURAL');
  els.bannerPairs.innerHTML = pairs.map((p) => `<span class="pair-chip">${p}</span>`).join('');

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

  // audio feedback
  const staked = lr.payouts.filter((p) => p.staked > 0);
  const maxNet = staked.length ? Math.max(...staked.map((p) => p.net)) : 0;
  const anyLoss = staked.some((p) => p.net < 0);
  if (maxNet > 0) audio.play('win');
  else if (anyLoss) audio.play('lose');
  else if (lr.winner === 'tie') audio.play('tie');
  else audio.play('lose');

  // balance bump
  els.balanceValue.classList.remove('bump');
  void els.balanceValue.offsetWidth;
  els.balanceValue.classList.add('bump');

  if (s.shoe.reshuffled) {
    toast('컷 카드 도달 — 새 슈를 섞었습니다');
    audio.play('shuffle');
  }
}

function hideBanner() {
  if (view.bannerTimer) {
    clearTimeout(view.bannerTimer);
    view.bannerTimer = null;
  }
  els.banner.hidden = true;
}

/* ============================================================================
 * DEAL
 * ========================================================================== */
async function onDealClick() {
  if (!view.introDone || view.busy) return;
  if (snap.phase !== 'betting') return;
  audio.unlock();
  const res = adapter.sendAction({ type: 'DEAL' });
  if (!res.ok) {
    if (res.reason === 'nobets') {
      toast('칩을 골라 베팅한 뒤 DEAL을 눌러 주세요');
      shakeEl(els.dealBtn);
    } else {
      toast('지금은 딜할 수 없습니다');
    }
    audio.play('error');
    return;
  }
  const round = adapter.getSnapshot().round;
  view.busy = true;
  startRound(round);
  render(adapter.getSnapshot());
  await runDealSequence(round);
  view.busy = false;
  render(adapter.getSnapshot());
}

/* ============================================================================
 * OPENING FILM → LIVE TABLE MATCH CUT + REAL→GAME CARD MORPH
 * ========================================================================== */
let openingToken = 0;

async function startOpening({ first = false } = {}) {
  const token = ++openingToken;
  view.introState = 'intro';
  view.introDone = false;
  els.app.dataset.intro = 'intro';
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
  render(adapter.getSnapshot());
}

/* ============================================================================
 * DESKTOP TABLE FIT
 * Keeps the 16:9 felt frame fully visible (never crops PLAYER/BANKER on 16:10
 * or 4:3 screens) while still filling 16:9 exactly. Mobile uses CSS flow.
 * ========================================================================== */
function layoutBox() {
  if (isMobile()) {
    els.feltBox.style.cssText = '';
    els.app.dataset.fit = 'mobile';
    return;
  }
  const W = window.innerWidth;
  const H = window.innerHeight;
  const topH = els.topbar ? els.topbar.offsetHeight : 52;
  const botH = els.bottombar ? els.bottombar.offsetHeight : 96;
  const aspect = 1344 / 756;
  const bw = Math.min(W, H * aspect);
  const bh = bw / aspect;
  const availH = Math.max(0, H - topH - botH);
  const bx = (W - bw) / 2;
  const by = bh <= availH ? topH + (availH - bh) / 2 : (H - bh) / 2;
  els.feltBox.style.width = `${bw}px`;
  els.feltBox.style.height = `${bh}px`;
  els.feltBox.style.left = `${bx}px`;
  els.feltBox.style.top = `${by}px`;
  els.feltBox.style.transform = 'none';
  const fills = Math.abs(bw - W) < 1 && Math.abs(bh - H) < 1;
  els.app.dataset.fit = fills ? 'fill' : 'fit';
}

/* ============================================================================
 * EVENTS
 * ========================================================================== */
function toast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.add('is-show');
  if (view.toastTimer) clearTimeout(view.toastTimer);
  view.toastTimer = setTimeout(() => els.toast.classList.remove('is-show'), 2400);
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

function toggleMenu(force) {
  const show = force != null ? force : els.menu.hidden;
  if (show) {
    els.menu.hidden = false;
    els.menuBtn.setAttribute('aria-expanded', 'true');
  } else {
    closeMenu();
  }
}

function disarmReset() {
  view.resetArmed = false;
  if (view.resetTimer) {
    clearTimeout(view.resetTimer);
    view.resetTimer = null;
  }
  if (els.menuResetAll) {
    els.menuResetAll.classList.remove('is-confirm');
    els.menuResetAll.firstChild.textContent = '전체 초기화 ';
  }
}

function closeMenu() {
  els.menu.hidden = true;
  els.menuBtn.setAttribute('aria-expanded', 'false');
  disarmReset();
}

function onMenuAction(name, btn) {
  if (name === 'refill') {
    if (!view.introDone || view.busy) return;
    const res = adapter.sendAction({ type: 'REFILL' });
    if (res.ok) {
      audio.play('chip');
      toast(`+${formatRed(res.added)} 레드 리필 완료`);
    } else if (res.reason === 'already') {
      toast('이미 1,000,000 레드입니다');
    } else {
      toast('지금은 리필할 수 없습니다');
    }
    closeMenu();
  } else if (name === 'replay') {
    closeMenu();
    if (!view.busy && snap.phase === 'betting' && view.introState === 'live') startOpening({ first: false });
  } else if (name === 'clearhistory') {
    adapter.sendAction({ type: 'HISTORY_CLEAR' });
    toast('출목표를 지웠습니다');
    closeMenu();
  } else if (name === 'resetall') {
    if (!view.resetArmed) {
      view.resetArmed = true;
      btn.classList.add('is-confirm');
      btn.firstChild.textContent = '정말 초기화할까요? 다시 누르기 ';
      view.resetTimer = setTimeout(disarmReset, 3600);
      audio.play('click');
      return;
    }
    disarmReset();
    const res = adapter.sendAction({ type: 'RESET_ALL' });
    if (res.ok) {
      view.seq += 1;
      view.anchorActive = false;
      view.anchorInSlot = false;
      view.shownRoundId = 0;
      view.slots = [];
      view.revealed = new Set();
      view.squeeze = null;
      view.roadKey = '';
      hideBanner();
      if (view.anchorSlideTimer) clearTimeout(view.anchorSlideTimer);
      els.cardsLayer.classList.remove('is-anchor-sliding');
      els.cardsLayer.dataset.parked = '0';
      els.cardsLayer.dataset.pcount = '0';
      els.cardsLayer.dataset.bcount = '0';
      els.cardsLayer.querySelectorAll('.slot').forEach((sl) => {
        sl.innerHTML = '';
        sl.classList.remove('is-squeeze-slot');
      });
      paintBadges(null);
      audio.play('shuffle');
      toast('전체 초기화 완료');
    }
    closeMenu();
    render(adapter.getSnapshot());
  }
}

function bindEvents() {
  // mode toggle
  for (const btn of els.modeBtns) {
    btn.addEventListener('click', () => {
      if (!view.introDone || view.busy) return;
      audio.unlock();
      audio.play('click');
      const mode = Number(btn.dataset.mode);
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

  // betting pills
  els.tableControls.addEventListener('click', (e) => {
    const pill = e.target.closest('.pill[data-bet]');
    if (!pill) return;
    if (!view.introDone || view.busy) return;
    if (snap.phase !== 'betting') return;
    audio.unlock();
    const res = adapter.sendAction({ type: 'PLACE_BET', bet: pill.dataset.bet });
    if (res.ok) {
      audio.play('chip');
      pill.classList.remove('pop');
      void pill.offsetWidth;
      pill.classList.add('pop');
    } else if (res.reason === 'insufficient') {
      audio.play('error');
      toast('잔액이 부족합니다 — 상단 + 로 리필하세요');
      pulseBalance();
    }
  });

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

  els.dealBtn.addEventListener('click', onDealClick);
  els.quickOpen.addEventListener('click', () => {
    if (view.squeeze) finishSqueeze(view.squeeze, 'button');
  });

  els.soundBtn.addEventListener('click', () => {
    const muted = audio.toggle();
    if (!muted) audio.play('click');
    els.soundBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
  });

  els.replayBtn.addEventListener('click', () => {
    if (view.busy || snap.phase !== 'betting' || view.introState !== 'live') return;
    audio.unlock();
    startOpening({ first: false });
  });

  els.menuBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    audio.play('click');
    toggleMenu();
  });
  els.balanceBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!view.introDone) return;
    audio.unlock();
    toggleMenu(true);
  });
  els.menu.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-menu]');
    if (!btn) return;
    onMenuAction(btn.dataset.menu, btn);
  });
  document.addEventListener('pointerdown', (e) => {
    if (els.menu.hidden) return;
    if (e.target.closest('#menu') || e.target.closest('#menuBtn') || e.target.closest('#balanceBtn')) return;
    closeMenu();
  });

  window.addEventListener('keydown', (e) => {
    if (!els.menu.hidden && e.key === 'Escape') {
      closeMenu();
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

  window.addEventListener('resize', layoutBox);
  window.addEventListener('orientationchange', () => setTimeout(layoutBox, 60));
  if (mqMobile.addEventListener) {
    mqMobile.addEventListener('change', () => {
      view.roadKey = '';
      layoutBox();
      render(adapter.getSnapshot());
    });
  }
}

/* ============================================================================
 * BOOT
 * ========================================================================== */
buildChipRack();
bindEvents();
layoutBox();
adapter.subscribe(render);
preloadCardFaces();

// debug / automation handle (read + actions only — same actions the UI sends)
window.__redmaBaccarat = {
  adapter,
  audio,
  view,
  getSnapshot: () => adapter.getSnapshot(),
  sendAction: (a) => adapter.sendAction(a),
  isMobile,
};

els.app.dataset.intro = 'intro';
els.app.dataset.lifted = '0';
view.introState = 'intro';

(async function boot() {
  if (params.get('skipintro') === '1') {
    els.opening.classList.add('is-hidden');
    finishIntro('skip');
    return;
  }
  await startOpening({ first: true });
})();
