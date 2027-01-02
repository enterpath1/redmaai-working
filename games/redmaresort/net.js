/* ============================================================================
 * REDMA RESORT · 바카라 v27 — net.js
 * 온라인 2인 방 (고스톱과 같은 Supabase Realtime Broadcast + Presence 방식)
 *
 *   · v27 — 단일 지갑 100% 연속성: 방 만들기/입장 시 각자 기기의 1인 보유 레드(myBalance)를
 *     그대로 방 좌석 초기 잔액으로 가져간다(방장 = 좌석 1 · 게스트 = 좌석 2 · 100,000 덮어쓰기 금지).
 *     게스트는 hello/intent에 자기 보유 레드를 실어 보내고 방장은 그 값을 좌석 2에 1회 채택,
 *     정산·퇴장 후 최신 잔액은 app.js가 각자 1인 지갑(localStorage)에 즉시 기록한다.
 *
 *   · 별도 DB 테이블/SQL 0개 — redmaai.com 이 쓰는 같은 Supabase 프로젝트의 공개
 *     publishable 키로 Realtime 채널만 사용한다.
 *   · 방 채널:  redmaresort-room-${4자리 숫자 코드}
 *   · supabase-js(v2.45.4)는 온라인 2인 방을 처음 열 때만 CDN에서 지연 로드한다
 *     → 1인 모드·로컬 2인 모드는 외부 요청 0.
 *   · 방장(Host)이 테이블의 유일한 권위(authority): 슈·카드·정산·미션을 방장의
 *     LocalTableAdapter 가 만들고, 매 상태 변화마다 스냅샷을 방 전체에 broadcast 한다.
 *   · 게스트(Guest)는 의도(intent: 베팅·READY·OPEN 요청 등)만 보내고, 방장이 적용한
 *     스냅샷을 받아 양쪽 폰이 완전히 같은 4장·같은 JACKPOT MISSION·같은 결과를 본다.
 *
 *   좌석 규칙:  좌석 1(방장) = 골드(#e8b84b) · 좌석 2(게스트) = 시안(#35cfe0)
 *   양쪽 READY(베팅 확정) 전에는 OPEN 잠금 — 방장 어댑터의 DEAL 이 거절된다.
 * ========================================================================== */
import {
  LocalTableAdapter,
  CHIPS,
  BET_SPOTS,
  REFILL_MIN_BALANCE,
  REFILL_TARGET,
  MAX_BALANCE,
  totalOf,
  emptyBets,
} from './state.js?v=27';

export const ONLINE_SEAT_COLORS = ['#e8b84b', '#35cfe0']; // 좌석 1 골드 · 좌석 2 시안
export const NICK_KEY = 'redmaresort_nickname_v1';

const SUPA_URL = 'https://ggblsbarjqlquujqvfdw.supabase.co';
const SUPA_KEY = 'sb_publishable_YtpeEnAt-GVlT-mRHctUHw_PeoYJaAT';
const LIB_URL = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js';
const ROOM_PREFIX = 'redmaresort-room-';
const CID_KEY = 'redmaresort_cid_v1';

let sb = null;
let libP = null;
let clientP = null;

function loadLib() {
  const root = typeof window !== 'undefined' ? window : globalThis;
  if (root.supabase && typeof root.supabase.createClient === 'function') return Promise.resolve();
  if (libP) return libP;
  libP = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = LIB_URL;
    s.async = true;
    s.onload = () => {
      if (root.supabase && root.supabase.createClient) res();
      else {
        libP = null;
        rej(new Error('supabase-js missing'));
      }
    };
    s.onerror = () => {
      libP = null;
      rej(new Error('supabase-js load failed'));
    };
    document.head.appendChild(s);
  });
  return libP;
}

function getClient() {
  if (sb) return Promise.resolve(sb);
  if (clientP) return clientP;
  clientP = loadLib()
    .then(() => {
      const root = typeof window !== 'undefined' ? window : globalThis;
      sb = root.supabase.createClient(SUPA_URL, SUPA_KEY, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        realtime: { params: { eventsPerSecond: 20 } },
      });
      return sb;
    })
    .catch((e) => {
      clientP = null;
      throw e;
    });
  return clientP;
}

/* 이 탭(세션) 고유 id — Presence key · 새로고침해도 같은 탭이면 유지된다. */
function getCid() {
  let id = null;
  try {
    id = sessionStorage.getItem(CID_KEY);
  } catch (_e) {
    /* noop */
  }
  if (!id) {
    id = 'c' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
    try {
      sessionStorage.setItem(CID_KEY, id);
    } catch (_e) {
      /* noop */
    }
  }
  return id;
}

function sanitizeNick(n) {
  return String(n == null ? '' : n)
    .replace(/[\u0000-\u001f\u007f<>"']/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 12);
}

/* 4자리 숫자 방 코드 */
function normalizeCode(c) {
  return String(c == null ? '' : c).replace(/[^0-9]/g, '').slice(0, 4);
}
function validCode(c) {
  return /^[0-9]{4}$/.test(c);
}
function randomCode() {
  const buf = new Uint32Array(4);
  try {
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(buf);
  } catch (_e) {
    /* noop */
  }
  let out = '';
  for (let i = 0; i < 4; i++) {
    const r = buf[i] ? buf[i] : Math.floor(Math.random() * 0xffffffff);
    out += String(r % 10);
  }
  return out;
}

function loadNick() {
  try {
    return sanitizeNick(localStorage.getItem(NICK_KEY) || '');
  } catch (_e) {
    return '';
  }
}
function saveNick(nick) {
  const v = sanitizeNick(nick);
  try {
    if (v) localStorage.setItem(NICK_KEY, v);
  } catch (_e) {
    /* noop */
  }
  return v;
}

function presenceList(ch, myCid, includeMe) {
  const out = [];
  let st = {};
  try {
    st = ch.presenceState() || {};
  } catch (_e) {
    st = {};
  }
  Object.keys(st).forEach((key) => {
    const arr = st[key] || [];
    const meta = arr[0];
    if (!meta) return; // 메타가 비어 있는 프레즌스 항목(떠나는 중)은 참가자로 보지 않는다
    if (!includeMe && key === myCid) return;
    out.push({ cid: key, nick: meta.nick || '', role: meta.role || '' });
  });
  return out;
}

/* ---------- 방 채널 열기 ---------- */
function openRoom(opt) {
  const code = opt.code;
  const role = opt.role;
  const nick = opt.nick;
  const cid = opt.cid;
  return getClient()
    .then(
      (c) =>
        new Promise((resolve) => {
          const ch = c.channel(ROOM_PREFIX + code, {
            config: { broadcast: { ack: true, self: false }, presence: { key: cid } },
          });
          let done = false;
          const sess = {
            code,
            role,
            cid,
            status: 'joining',
            joined: false,
            channel: ch,
            presence() {
              return presenceList(ch, cid, false);
            },
            send(payload) {
              try {
                return Promise.resolve(ch.send({ type: 'broadcast', event: 'rs', payload: payload || {} }))
                  .then((v) => v === 'ok' || v === 'Ok' || v === 'OK' || v === true)
                  .catch(() => false);
              } catch (_e) {
                return Promise.resolve(false);
              }
            },
            async leave() {
              try {
                await ch.untrack();
              } catch (_e) {
                /* noop */
              }
              try {
                await c.removeChannel(ch);
              } catch (_e) {
                /* noop */
              }
            },
          };
          const push = () => {
            try {
              if (opt.onPresence) opt.onPresence(presenceList(ch, cid, false));
            } catch (_e) {
              /* noop */
            }
          };
          ch.on('broadcast', { event: 'rs' }, (msg) => {
            try {
              if (msg && msg.payload && opt.onMessage) opt.onMessage(msg.payload);
            } catch (_e) {
              /* noop */
            }
          });
          ch.on('presence', { event: 'sync' }, push);
          ch.on('presence', { event: 'join' }, push);
          ch.on('presence', { event: 'leave' }, push);

          const timer = setTimeout(() => {
            if (!done) {
              done = true;
              try {
                c.removeChannel(ch);
              } catch (_e) {
                /* noop */
              }
              resolve(null);
            }
          }, 8000);
          try {
            ch.subscribe(async (status) => {
              sess.status = status;
              if (status === 'SUBSCRIBED') {
                try {
                  await ch.track({ nick, role });
                } catch (_e) {
                  /* noop */
                }
                if (opt.onStatus) {
                  try {
                    opt.onStatus('SUBSCRIBED');
                  } catch (_e) {
                    /* noop */
                  }
                }
                if (!done) {
                  done = true;
                  clearTimeout(timer);
                  sess.joined = true;
                  resolve(sess);
                }
                push();
              } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
                if (opt.onStatus) {
                  try {
                    opt.onStatus(status);
                  } catch (_e) {
                    /* noop */
                  }
                }
                if (!done) {
                  done = true;
                  clearTimeout(timer);
                  try {
                    c.removeChannel(ch);
                  } catch (_e) {
                    /* noop */
                  }
                  resolve(null);
                }
              }
            });
          } catch (_e) {
            if (!done) {
              done = true;
              clearTimeout(timer);
              resolve(null);
            }
          }
        })
    )
    .catch((e) => {
      console.warn('redmaresort room open failed', e);
      return null;
    });
}

/* ============================================================================
 * 스냅샷 장식(decorate) — UI 가 읽는 최종 스냅샷 모양
 *   · 좌석 이름 = 닉네임 · 좌석 색 = 골드(1)/시안(2)
 *   · snap.online = { active, code, mySeat, isHost, hostNick, guestNick, myNick,
 *                     peerNick, peerOnline, ready:[r0,r1], myReady, peerReady,
 *                     bothReady, resetSeq }
 * ========================================================================== */
function cloneSnap(s) {
  return JSON.parse(JSON.stringify(s));
}

function decorateSnapshot(raw, blk, mySeat) {
  const snap = raw;
  const hostNick = blk.hostNick || '방장';
  const guestNick = blk.guestNick || '게스트';
  snap.mode = 2;
  snap.activeSeat = mySeat;
  snap.seats = (snap.seats || []).slice(0, 2).map((seat, i) => ({
    ...seat,
    name: i === 0 ? hostNick : guestNick,
    color: ONLINE_SEAT_COLORS[i],
  }));
  const ready = [!!(blk.ready && blk.ready[0]), !!(blk.ready && blk.ready[1])];
  snap.online = {
    active: true,
    code: blk.code || '',
    isHost: mySeat === 0,
    mySeat,
    hostNick,
    guestNick,
    myNick: mySeat === 0 ? hostNick : guestNick,
    peerNick: mySeat === 0 ? guestNick : hostNick,
    peerOnline: !!blk.peerOnline,
    ready,
    myReady: ready[mySeat],
    peerReady: ready[1 - mySeat],
    bothReady: ready[0] && ready[1],
    resetSeq: Number(blk.resetSeq) || 0,
    guestSeq: Number(blk.guestSeq) || 0,
    // v27 — 방장이 게스트의 1인 지갑 잔액을 좌석 2에 채택했는지 (그 전에는 게스트가 자기 보유 레드를 표시)
    guestWalletReady: !!blk.guestWalletReady,
  };
  return snap;
}

function makeEmptySeat(index, name, balance) {
  return {
    id: `seat${index + 1}`,
    name,
    color: ONLINE_SEAT_COLORS[index],
    balance: balance == null ? 100000 : balance,
    bets: emptyBets(),
    lastBets: emptyBets(),
    totalBet: 0,
    payout: 0,
    net: 0,
  };
}

/* 게스트의 아직 방장이 확인하지 않은 의도(pending intent)를 스냅샷 위에 미리 반영(낙관적 표시). */
function applyPending(raw, action) {
  const seat = raw.seats && raw.seats[1];
  if (!seat || !action) return;
  const ready = raw.online && raw.online.ready;
  switch (action.type) {
    case 'PLACE_BET': {
      const amt = Math.max(0, Math.floor(Number(action.amount) || 0));
      if (amt > 0 && seat.balance >= amt && BET_SPOTS.includes(action.bet)) {
        seat.balance -= amt;
        seat.bets[action.bet] = (seat.bets[action.bet] || 0) + amt;
        seat.totalBet = totalOf(seat.bets);
        if (ready) ready[1] = false;
      }
      break;
    }
    case 'CLEAR_BETS': {
      const refund = totalOf(seat.bets);
      seat.balance += refund;
      seat.bets = emptyBets();
      seat.totalBet = 0;
      if (ready) ready[1] = false;
      break;
    }
    case 'REBET': {
      const total = totalOf(seat.lastBets);
      if (total > 0 && seat.balance >= total) {
        seat.balance -= total;
        for (const k of BET_SPOTS) seat.bets[k] = (seat.bets[k] || 0) + Math.max(0, seat.lastBets[k] || 0);
        seat.totalBet = totalOf(seat.bets);
        if (ready) ready[1] = false;
      }
      break;
    }
    case 'READY': {
      if (ready) ready[1] = action.on !== false;
      break;
    }
    case 'REFILL': {
      if (seat.balance < REFILL_MIN_BALANCE) seat.balance = REFILL_TARGET;
      break;
    }
    default:
      break;
  }
}

/* ============================================================================
 * OnlineTableAdapter — LocalTableAdapter 와 같은 인터페이스(getSnapshot /
 * sendAction / subscribe)를 갖는 온라인 2인 방 어댑터. app.js 는 어댑터만 바꿔 끼운다.
 * ========================================================================== */
export class OnlineTableAdapter {
  constructor({ role = 'host', code = '', nick = '', cid = '', seed = null, myBalance = null } = {}) {
    this.role = role === 'guest' ? 'guest' : 'host';
    this.isHost = this.role === 'host';
    this.code = code;
    this.nick = nick;
    this.cid = cid || getCid();
    this.mySeat = this.isHost ? 0 : 1;
    this.peerNick = '';
    this.peerOnline = false;
    this.ready = [false, false];
    this.guestSeq = 0;
    this.resetSeq = 0;
    this.rev = 0;
    this.selectedChip = CHIPS[0];
    this.status = 'idle'; // idle | connecting | joined | error | closed
    this.listeners = new Set();
    this.sess = null;
    this.pending = [];
    this.mySeq = 0;
    this.remoteSnap = null;
    this.hasSnap = false;
    this.lastHello = 0;
    this.lastPresenceAt = 0;
    this.onOpenRequest = null;
    this.onPeerJoin = null;
    this.onPeerLeave = null;
    this.onFirstSnap = null;
    this.onError = null;
    // v27 — 이 기기의 1인 보유 레드(= 1인 지갑). 방 좌석 초기 잔액으로 그대로 가져간다.
    const mb = Number(myBalance);
    this.myBalance = myBalance != null && Number.isFinite(mb) && mb >= 0 ? Math.min(MAX_BALANCE, Math.floor(mb)) : null;
    // v27 — 방장: 게스트가 hello/intent에 실어 보낸 1인 보유 레드를 좌석 2에 채택했는지
    this.guestWalletReady = false;
    if (this.isHost) {
      this.local = new LocalTableAdapter({ storage: null, seed });
      // v27 — 방장이 기기에 갖고 있던 1인 보유 레드를 방 좌석 1(방장 좌석) 초기 잔액으로 (100,000 덮어쓰기 금지!)
      if (this.myBalance != null) this.local.setSeatBalance(0, this.myBalance, { save: false, clearBets: true });
      this.local.sendAction({ type: 'SET_MODE', mode: 2 });
      this.local.state.activeSeat = 0;
      this._unsub = this.local.subscribe(() => this._hostLocalChanged());
    } else {
      this.local = null;
    }
  }

  /* ---------------------------------------------------------- lifecycle -- */
  async join() {
    if (this.status === 'joined') return true;
    this.status = 'connecting';
    const sess = await openRoom({
      code: this.code,
      role: this.role,
      nick: this.nick,
      cid: this.cid,
      onMessage: (p) => this._onMessage(p),
      onPresence: (list) => this._onPresence(list),
      onStatus: (st) => this._onStatus(st),
    });
    if (!sess) {
      this.status = 'error';
      return false;
    }
    this.sess = sess;
    this.status = 'joined';
    if (!this.isHost) this._hello();
    else if (this.peerOnline) this._broadcastSnap();
    return true;
  }

  async leave() {
    if (this.status === 'closed') return;
    this.status = 'closed';
    const sess = this.sess;
    this.sess = null;
    try {
      if (sess) await sess.leave();
    } catch (_e) {
      /* noop */
    }
    if (this._unsub) {
      try {
        this._unsub();
      } catch (_e) {
        /* noop */
      }
      this._unsub = null;
    }
  }

  /* ------------------------------------------------------------- net io -- */
  _rawSend(payload) {
    if (this.status !== 'joined' || !this.sess) return Promise.resolve(false);
    return this.sess.send(payload);
  }

  _hello() {
    this.lastHello = Date.now();
    this._rawSend({ type: 'hello', nick: this.nick, balance: this.myBalance });
  }

  _onStatus(st) {
    if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') {
      if (this.onError) {
        try {
          this.onError('channel');
        } catch (_e) {
          /* noop */
        }
      }
    }
  }

  _onMessage(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (this.isHost) {
      if (msg.type === 'intent') this._onIntent(msg);
      else if (msg.type === 'hello') this._onHello(msg);
    } else if (msg.type === 'snap') {
      this._onSnap(msg);
    }
  }

  _onHello(msg) {
    const was = this.peerOnline;
    this.peerOnline = true;
    const n = sanitizeNick(msg && msg.nick);
    if (n) this.peerNick = n;
    // v27 — 게스트가 들고 온 1인 보유 레드를 좌석 2 초기 잔액으로 1회만 채택 (재연결 시 새로 채택)
    if (!this.guestWalletReady) this._adoptGuestWallet(msg && msg.balance);
    if (!was) this._peerJoined();
    this._emitAll();
    this._broadcastSnap();
  }

  /** v27 — 게스트의 1인 지갑 잔액을 좌석 2(게스트 좌석) 잔액으로 채택한다 — 100,000으로 덮어쓰지 않는다. */
  _adoptGuestWallet(balance) {
    if (this.guestWalletReady) return false;
    this.guestWalletReady = true;
    const b = Number(balance);
    if (balance == null || !Number.isFinite(b) || b < 0) return false; // 잔액이 없으면 기본값 유지
    return this.local.setSeatBalance(1, b, { save: false, clearBets: true });
  }

  /** v27 — 게스트 퇴장 시 좌석 2의 미확정 베팅을 환불한다 (레드가 사라지지 않도록). */
  _refundGuestBets() {
    if (!this.local) return 0;
    return this.local.refundSeatBets(1);
  }

  _onPresence(list) {
    const others = list || [];
    const peer = others.find((p) => p && p.role !== this.role) || others[0] || null;
    const was = this.peerOnline;
    if (peer) {
      this.peerOnline = true;
      const n = sanitizeNick(peer.nick);
      if (n) this.peerNick = n;
      if (this.isHost) {
        if (!was) {
          this.guestWalletReady = false; // v27 — 새 게스트 연결: hello에 실려 오는 1인 보유 레드를 다시 채택
          this._peerJoined();
        }
        this._emitAll();
        this._broadcastSnap();
      } else {
        const now = Date.now();
        if (!was || now - this.lastHello > 1500) this._hello();
        if (!was) this._peerJoined();
        this._emitAll();
      }
    } else if (was) {
      this.peerOnline = false;
      if (this.isHost) {
        this.ready[1] = false;
        this.guestWalletReady = false;
        this._refundGuestBets(); // v27 — 게스트 퇴장: 미확정 베팅 환불 (보유 레드 보존)
      }
      this._emitAll();
      if (this.isHost) this._broadcastSnap();
      this._peerLeft();
    }
  }

  _peerJoined() {
    if (typeof this.onPeerJoin === 'function') {
      try {
        this.onPeerJoin(this.peerNick);
      } catch (e) {
        console.error(e);
      }
    }
  }

  _peerLeft() {
    if (typeof this.onPeerLeave === 'function') {
      try {
        this.onPeerLeave();
      } catch (e) {
        console.error(e);
      }
    }
  }

  /* ------------------------------------------------------------ snapshots */
  _hostBlock() {
    return {
      code: this.code,
      hostNick: this.nick,
      guestNick: this.peerNick,
      ready: this.ready.slice(),
      peerOnline: this.peerOnline,
      guestSeq: this.guestSeq,
      resetSeq: this.resetSeq,
      guestWalletReady: this.guestWalletReady,
    };
  }

  getSnapshot() {
    if (this.isHost) {
      const raw = cloneSnap(this.local.getSnapshot());
      raw.selectedChip = this.local.state.selectedChip;
      return decorateSnapshot(raw, this._hostBlock(), 0);
    }
    const raw = this.remoteSnap ? cloneSnap(this.remoteSnap) : this._placeholderRaw();
    const rblk = raw.online || {};
    // v27 — 방장이 아직 내 1인 지갑 잔액을 채택하기 전에는 좌석 2 잔액을 100,000 대신 내 실제 보유 레드로 표시
    if (!rblk.guestWalletReady && this.myBalance != null && raw.seats && raw.seats[1]) {
      raw.seats[1].balance = this.myBalance;
    }
    for (const p of this.pending) applyPending(raw, p.action);
    raw.selectedChip = this.selectedChip;
    const blk = raw.online || {};
    return decorateSnapshot(
      raw,
      {
        code: this.code,
        hostNick: blk.hostNick || this.peerNick || '방장',
        guestNick: this.nick,
        ready: (raw.online && raw.online.ready) || [false, false],
        peerOnline: this.peerOnline && this.hasSnap,
        resetSeq: blk.resetSeq || 0,
        guestSeq: blk.guestSeq || 0,
        guestWalletReady: !!blk.guestWalletReady,
      },
      1
    );
  }

  _placeholderRaw() {
    return {
      mode: 2,
      maxSeats: 6,
      activeSeat: 1,
      phase: 'betting',
      roundNo: 0,
      roundSeq: 0,
      selectedChip: this.selectedChip,
      chips: CHIPS.slice(),
      seats: [
        makeEmptySeat(0, this.peerNick || '방장'),
        makeEmptySeat(1, this.nick, this.myBalance != null ? this.myBalance : 100000),
      ],
      round: null,
      lastResult: null,
      history: [],
      jackpot: { nextRound: null, pending: null, current: null },
      shoe: { remaining: 416, total: 416, reshuffled: false, cutCard: false, lastHand: false },
    };
  }

  subscribe(listener) {
    this.listeners.add(listener);
    try {
      listener(this.getSnapshot());
    } catch (e) {
      console.error(e);
    }
    return () => this.listeners.delete(listener);
  }

  _emitAll() {
    if (this.status === 'closed') return;
    const snap = this.getSnapshot();
    for (const l of this.listeners) {
      try {
        l(snap);
      } catch (e) {
        console.error(e);
      }
    }
  }

  _hostLocalChanged() {
    this._emitAll();
    this._broadcastSnap();
  }

  _broadcastSnap() {
    if (!this.isHost || this.status !== 'joined' || !this.sess) return;
    this.rev += 1;
    this._rawSend({ type: 'snap', snap: this.getSnapshot() });
  }

  /* -------------------------------------------------- host ↔ guest flows */
  _onSnap(msg) {
    const snap = msg && msg.snap;
    if (!snap || !snap.online) return;
    const first = !this.hasSnap;
    this.hasSnap = true;
    this.peerOnline = true;
    const blk = snap.online;
    const acked = Number(blk.guestSeq);
    if (Number.isFinite(acked)) this.pending = this.pending.filter((p) => p.seq > acked);
    if (blk.hostNick) this.peerNick = blk.hostNick;
    this.remoteSnap = snap;
    this._emitAll();
    if (first && typeof this.onFirstSnap === 'function') {
      try {
        this.onFirstSnap();
      } catch (e) {
        console.error(e);
      }
    }
  }

  _onIntent(msg) {
    const action = (msg && msg.action) || {};
    const seq = Number(msg && msg.seq) || 0;
    const was = this.peerOnline;
    this.peerOnline = true;
    const n = sanitizeNick(msg && msg.nick);
    if (n) this.peerNick = n;
    if (!was) {
      this.guestWalletReady = false;
      this._peerJoined();
    }
    // v27 — hello를 놓쳤더라도 intent에 실려 온 게스트의 1인 보유 레드를 채택
    if (!this.guestWalletReady) this._adoptGuestWallet(msg && msg.balance);
    const local = this.local;
    const t = action.type;
    let res = { ok: false, reason: 'unknown-action' };

    switch (t) {
      case 'PLACE_BET':
      case 'CLEAR_BETS':
      case 'REBET': {
        local.state.activeSeat = 1;
        const act = t === 'PLACE_BET' ? { type: 'PLACE_BET', bet: action.bet, amount: action.amount } : { type: t };
        res = local.sendAction(act);
        if (res.ok && this.ready[1]) {
          this.ready[1] = false;
          this._emitAll();
          this._broadcastSnap();
        }
        break;
      }
      case 'READY': {
        if (local.state.phase !== 'betting') res = { ok: false, reason: 'busy' };
        else {
          this.ready[1] = action.on !== false;
          res = { ok: true, on: this.ready[1] };
        }
        break;
      }
      case 'REFILL': {
        res = local.sendAction({ type: 'REFILL', seat: 1 });
        break;
      }
      case 'HISTORY_CLEAR': {
        res = local.sendAction({ type: 'HISTORY_CLEAR' });
        break;
      }
      case 'OPEN_REQ': {
        this.guestSeq = Math.max(this.guestSeq, seq);
        this.guestSeq += 0;
        this._emitAll();
        this._broadcastSnap();
        if (this.ready[0] && this.ready[1] && local.state.phase === 'betting' && typeof this.onOpenRequest === 'function') {
          try {
            this.onOpenRequest();
          } catch (e) {
            console.error(e);
          }
        }
        return;
      }
      default:
        res = { ok: false, reason: 'unknown-action' };
    }
    this.guestSeq = Math.max(this.guestSeq, seq);
    this._emitAll();
    this._broadcastSnap();
    return res;
  }

  _intent(action) {
    const seq = ++this.mySeq;
    this.pending.push({ seq, action });
    this._emitAll(); // 낙관적 즉시 표시
    const p = this._rawSend({ type: 'intent', seq, nick: this.nick, balance: this.myBalance, action });
    Promise.resolve(p)
      .then((sent) => {
        if (sent === false && this.status === 'joined') {
          this.pending = this.pending.filter((x) => x.seq !== seq);
          this._emitAll();
          if (this.onError) {
            try {
              this.onError('send-failed');
            } catch (_e) {
              /* noop */
            }
          }
        }
      })
      .catch(() => {});
  }

  /* ------------------------------------------------------------- actions */
  sendAction(action = {}) {
    if (this.status === 'closed') return { ok: false, reason: 'closed' };
    if (!this.isHost) return this._guestAction(action);
    return this._hostAction(action);
  }

  _hostAction(action = {}) {
    const local = this.local;
    const t = action.type;
    switch (t) {
      case 'SELECT_CHIP': {
        local.state.activeSeat = 0;
        return local.sendAction(action);
      }
      case 'PLACE_BET':
      case 'CLEAR_BETS':
      case 'REBET': {
        local.state.activeSeat = 0;
        const res = local.sendAction(action);
        if (res.ok && this.ready[0]) {
          this.ready[0] = false;
          this._emitAll();
          this._broadcastSnap();
        }
        return res;
      }
      case 'READY': {
        if (local.state.phase !== 'betting') return { ok: false, reason: 'busy' };
        const on = action.on !== false;
        this.ready[0] = on;
        this._emitAll();
        this._broadcastSnap();
        return { ok: true, on };
      }
      case 'DEAL': {
        if (local.state.phase !== 'betting') return { ok: false, reason: 'busy' };
        // 양쪽 베팅 완료(READY) 전에는 절대 열지 않는다 — 상대 우선으로 안내
        if (!this.peerOnline || !this.ready[1]) {
          return { ok: false, reason: 'not-ready', self: false, who: this.peerNick || '게스트' };
        }
        if (!this.ready[0]) return { ok: false, reason: 'not-ready', self: true, who: this.peerNick };
        local.state.activeSeat = 0;
        return local.sendAction({ type: 'DEAL' });
      }
      case 'SETTLE': {
        const res = local.sendAction({ type: 'SETTLE' });
        if (res.ok) {
          this.ready = [false, false];
          this._emitAll();
          this._broadcastSnap();
        }
        return res;
      }
      case 'DEAL_OPENING': {
        this.ready = [false, false];
        local.state.activeSeat = 0;
        return local.sendAction({ type: 'DEAL_OPENING' });
      }
      case 'REFILL': {
        local.state.activeSeat = 0;
        return local.sendAction({ type: 'REFILL', seat: 0 });
      }
      case 'RESET_ALL': {
        local.state.activeSeat = 0;
        const res = local.sendAction({ type: 'RESET_ALL' });
        if (res.ok) {
          this.ready = [false, false];
          this.resetSeq += 1;
          this.guestSeq = 0;
          this.pending = [];
          this._emitAll();
          this._broadcastSnap();
        }
        return res;
      }
      case 'SET_SHOE_REMAINING':
      case 'HISTORY_CLEAR':
      case 'FORCE_JACKPOT_MISSION':
      case 'SET_JACKPOT_MISSION':
      case 'SET_JACKPOT_NEXT': {
        local.state.activeSeat = 0;
        return local.sendAction(action);
      }
      case 'SET_MODE':
      case 'SELECT_SEAT':
        return { ok: false, reason: 'online-locked' };
      default:
        return local.sendAction(action);
    }
  }

  _guestAction(action = {}) {
    const t = action.type;
    const snap = this.getSnapshot();
    const me = snap.seats && snap.seats[1];
    switch (t) {
      case 'SELECT_CHIP': {
        if (!CHIPS.includes(action.amount)) return { ok: false, reason: 'bad-chip' };
        this.selectedChip = action.amount;
        this._emitAll();
        return { ok: true };
      }
      case 'PLACE_BET': {
        if (snap.phase !== 'betting') return { ok: false, reason: 'busy' };
        if (!BET_SPOTS.includes(action.bet)) return { ok: false, reason: 'bad-spot' };
        const amount = CHIPS.includes(action.amount) ? action.amount : this.selectedChip;
        if (!me || me.balance < amount) return { ok: false, reason: 'insufficient' };
        this._intent({ type: 'PLACE_BET', bet: action.bet, amount });
        return { ok: true, amount };
      }
      case 'CLEAR_BETS': {
        if (snap.phase !== 'betting') return { ok: false, reason: 'busy' };
        if (!me || totalOf(me.bets) <= 0) return { ok: false, reason: 'nobets' };
        this._intent({ type: 'CLEAR_BETS' });
        return { ok: true, refunded: totalOf(me.bets) };
      }
      case 'REBET': {
        if (snap.phase !== 'betting') return { ok: false, reason: 'busy' };
        const total = me ? totalOf(me.lastBets) : 0;
        if (total <= 0) return { ok: false, reason: 'nobets' };
        if (me.balance < total) return { ok: false, reason: 'insufficient' };
        this._intent({ type: 'REBET' });
        return { ok: true, amount: total };
      }
      case 'READY': {
        if (snap.phase !== 'betting') return { ok: false, reason: 'busy' };
        const on = action.on !== false;
        this._intent({ type: 'READY', on });
        return { ok: true, on };
      }
      case 'DEAL': {
        if (snap.phase !== 'betting') return { ok: false, reason: 'busy' };
        if (!snap.online.peerOnline || !snap.online.peerReady) {
          return { ok: false, reason: 'not-ready', self: false, who: snap.online.peerNick || '방장' };
        }
        if (!snap.online.myReady) return { ok: false, reason: 'not-ready', self: true, who: snap.online.peerNick };
        // 게스트의 OPEN → 방장에게 OPEN 요청 (방장이 같은 순간 DEAL → 스냅샷 동기화)
        this._intent({ type: 'OPEN_REQ' });
        return { ok: false, reason: 'open-requested' };
      }
      case 'SETTLE':
        return { ok: true, noop: true }; // 정산 권위는 방장 — 방장의 SETTLE 스냅샷을 기다린다
      case 'DEAL_OPENING':
        return { ok: false, reason: 'remote-authority' };
      case 'REFILL': {
        if (snap.phase !== 'betting') return { ok: false, reason: 'busy' };
        if (!me || me.balance >= REFILL_MIN_BALANCE) {
          return { ok: false, reason: 'balance-too-high', balance: me ? me.balance : 0, min: REFILL_MIN_BALANCE };
        }
        this._intent({ type: 'REFILL' });
        return { ok: true, added: REFILL_TARGET - me.balance, balance: REFILL_TARGET, target: REFILL_TARGET };
      }
      case 'HISTORY_CLEAR': {
        this._intent({ type: 'HISTORY_CLEAR' });
        return { ok: true };
      }
      case 'RESET_ALL':
        return { ok: false, reason: 'host-only' };
      case 'SET_MODE':
      case 'SELECT_SEAT':
        return { ok: false, reason: 'online-locked' };
      default:
        return { ok: false, reason: 'unknown-action' };
    }
  }
}

export const ResortNet = {
  SUPA_URL,
  ROOM_PREFIX,
  ONLINE_SEAT_COLORS,
  NICK_KEY,
  getClient,
  loadLib,
  getCid,
  sanitizeNick,
  normalizeCode,
  validCode,
  randomCode,
  loadNick,
  saveNick,
  roomTopic: (code) => ROOM_PREFIX + code,
  openRoom,
};
