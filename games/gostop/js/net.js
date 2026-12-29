/* 레드마 고스톱 · 온라인 1:1 실시간 네트워크 (Supabase Realtime Broadcast + Presence · DB 마이그레이션 없음)
   · redmaai.com 이 쓰는 같은 Supabase 프로젝트(공개 publishable 키)의 Realtime 채널만 사용한다.
   · 방 채널: redma-gostop-room-${code}  /  빠른 매칭 로비: redma-gostop-lobby
   · supabase-js(v2.45.4)는 유저 대전을 처음 열 때만 CDN에서 지연 로드 — AI 대전은 외부 요청 0 그대로. */
(function (root) {
  'use strict';

  const SUPA_URL = 'https://ggblsbarjqlquujqvfdw.supabase.co';
  const SUPA_KEY = 'sb_publishable_YtpeEnAt-GVlT-mRHctUHw_PeoYJaAT';
  const LIB_URL = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js';
  const LOBBY_TOPIC = 'redma-gostop-lobby';
  const ROOM_PREFIX = 'redma-gostop-room-';
  const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   /* 헷갈리는 0·O·1·I 제외 */
  const CID_KEY = 'redma_gostop_cid_v1';

  let sb = null;
  let libP = null;
  let clientP = null;

  function loadLib() {
    if (root.supabase && typeof root.supabase.createClient === 'function') return Promise.resolve();
    if (libP) return libP;
    libP = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = LIB_URL;
      s.async = true;
      s.onload = () => { if (root.supabase && root.supabase.createClient) res(); else { libP = null; rej(new Error('supabase-js missing')); } };
      s.onerror = () => { libP = null; rej(new Error('supabase-js load failed')); };
      document.head.appendChild(s);
    });
    return libP;
  }

  function getClient() {
    if (sb) return Promise.resolve(sb);
    if (clientP) return clientP;
    clientP = loadLib().then(() => {
      sb = root.supabase.createClient(SUPA_URL, SUPA_KEY, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        realtime: { params: { eventsPerSecond: 20 } }
      });
      return sb;
    }).catch((e) => { clientP = null; throw e; });
    return clientP;
  }

  /* 이 탭(세션) 고유 id — Presence key. 새로고침해도 같은 탭이면 유지된다. */
  function getCid() {
    let id = null;
    try { id = sessionStorage.getItem(CID_KEY); } catch (e) { /* noop */ }
    if (!id) {
      id = 'c' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
      try { sessionStorage.setItem(CID_KEY, id); } catch (e) { /* noop */ }
    }
    return id;
  }

  function sanitizeNick(n) {
    return String(n == null ? '' : n).replace(/[\u0000-\u001f\u007f<>"']/g, '').replace(/\s+/g, ' ').trim().slice(0, 12);
  }
  function normalizeCode(c) {
    return String(c == null ? '' : c).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
  }
  function validCode(c) { return /^[A-Z0-9]{4}$/.test(c); }

  function randomCode() {
    let out = '';
    const buf = new Uint32Array(4);
    if (root.crypto && root.crypto.getRandomValues) root.crypto.getRandomValues(buf);
    for (let i = 0; i < 4; i++) {
      const r = buf[i] ? buf[i] : Math.floor(Math.random() * 0xffffffff);
      out += CHARS[r % CHARS.length];
    }
    return out;
  }

  /* 빠른 매칭: 두 사람의 cid 로만 결정되는 방 코드 (양쪽이 같은 코드를 계산) */
  function pairCode(a, b) {
    const s = [String(a), String(b)].sort().join('|');
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    let out = '';
    for (let i = 0; i < 4; i++) { h = Math.imul(h ^ (h >>> 13), 1274126177) + 0x9e3779b9; out += CHARS[(h >>> 0) % CHARS.length]; }
    return out;
  }

  function presenceList(ch, myCid, includeMe) {
    const out = [];
    let st = {};
    try { st = ch.presenceState() || {}; } catch (e) { st = {}; }
    Object.keys(st).forEach((key) => {
      const arr = st[key] || [];
      const meta = arr[0];
      if (!meta) return;   /* 메타가 비어 있는 프레즌스 항목(떠나는 중)은 참가자로 보지 않는다 */
      if (!includeMe && key === myCid) return;
      out.push({ cid: key, nick: meta.nick || '', role: meta.role || '', seeking: !!meta.seeking, ts: Number(meta.ts) || 0, accountKey: meta.accountKey || '' });
    });
    return out;
  }

  /* ---------- 방 채널 ---------- */
  function openRoom(opt) {
    const code = opt.code, role = opt.role, nick = opt.nick, cid = opt.cid, accountKey = opt.accountKey || '';
    return getClient().then((c) => new Promise((resolve) => {
      const ch = c.channel(ROOM_PREFIX + code, {
        config: { broadcast: { ack: true, self: false }, presence: { key: cid } }
      });
      let done = false;
      const sess = {
        code, role, cid, accountKey, status: 'joining', joined: false, channel: ch,
        /* 지금 이 방에 보이는 다른 참가자 목록 (계정 키 포함) */
        presence() { return presenceList(ch, cid, false); },
        send(type, payload) {
          try {
            const p = Object.assign({ from: role }, payload || {}, { type });
            return Promise.resolve(ch.send({ type: 'broadcast', event: 'mp', payload: p }))
              .then(v => v === 'ok' || v === 'Ok' || v === 'OK' || v === true)
              .catch(() => false);
          } catch (e) { return Promise.resolve(false); }
        },
        async leave() {
          try { await ch.untrack(); } catch (e) { /* noop */ }
          try { await c.removeChannel(ch); } catch (e) { /* noop */ }
        }
      };
      const push = () => { try { if (opt.onPresence) opt.onPresence(presenceList(ch, cid, false)); } catch (e) { /* noop */ } };
      ch.on('broadcast', { event: 'mp' }, (msg) => { try { if (msg && msg.payload && opt.onMessage) opt.onMessage(msg.payload); } catch (e) { /* noop */ } });
      ch.on('presence', { event: 'sync' }, push);
      ch.on('presence', { event: 'join' }, push);
      ch.on('presence', { event: 'leave' }, push);

      const timer = setTimeout(() => { if (!done) { done = true; try { c.removeChannel(ch); } catch (e) {} resolve(null); } }, 8000);
      try {
        ch.subscribe(async (status) => {
          sess.status = status;
          if (status === 'SUBSCRIBED') {
            try { await ch.track({ nick, role, accountKey }); } catch (e) { /* noop */ }
            if (opt.onStatus) { try { opt.onStatus('SUBSCRIBED'); } catch (e) { /* noop */ } }
            if (!done) { done = true; clearTimeout(timer); sess.joined = true; resolve(sess); }
            push();
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            if (opt.onStatus) { try { opt.onStatus(status); } catch (e) { /* noop */ } }
            if (!done) { done = true; clearTimeout(timer); try { c.removeChannel(ch); } catch (e) {} resolve(null); }
          }
        });
      } catch (e) {
        if (!done) { done = true; clearTimeout(timer); resolve(null); }
      }
    })).catch((e) => { console.warn('gostop room open failed', e); return null; });
  }

  /* ---------- 빠른 매칭 로비 ---------- */
  /* 대기 중인 사람들을 (대기 시작 시각, cid) 순으로 줄 세워 앞의 두 명이 짝이 된다.
     방장 = 앞사람, 방 코드 = pairCode(두 cid) — 서로 메시지를 주고받지 않아도 같은 방이 정해진다. */
  function openLobby(opt) {
    const nick = opt.nick, cid = opt.cid, accountKey = opt.accountKey || '';
    const timeoutMs = opt.timeoutMs || 15000;
    return getClient().then((c) => new Promise((resolve) => {
      const ch = c.channel(LOBBY_TOPIC, { config: { broadcast: { ack: false, self: false }, presence: { key: cid } } });
      const ts = Date.now();
      let done = false, paired = false, timer = null, timeoutTimer = null, seekTimer = null, teardown = null;
      const bseen = new Map();   /* 방송으로 들은 다른 대기자 (presence diff 가 늦게 오는 경우를 보완) */
      let closed = false;
      const closeCh = async () => {
        if (closed) return; closed = true;
        clearTimeout(timer); clearTimeout(timeoutTimer); clearInterval(seekTimer); clearTimeout(teardown);
        try { await ch.untrack(); } catch (e) { /* noop */ }
        try { await c.removeChannel(ch); } catch (e) { /* noop */ }
      };
      const sess = {
        joined: false, paired: false, channel: ch,
        async leave() { await closeCh(); },
        cancelTimer() { clearTimeout(timer); clearTimeout(timeoutTimer); clearInterval(seekTimer); }
      };
      const sameAcct = (a, b) => { a = String(a || ''); b = String(b || ''); return !!(a && b && a === b); };
      const sendSeek = () => { try { ch.send({ type: 'broadcast', event: 'mp', payload: { type: 'seek', id: cid, nick, ts, accountKey } }); } catch (e) { /* noop */ } };
      const collect = () => {
        const now = Date.now();
        const map = new Map();
        let pres = [];
        try { pres = presenceList(ch, cid, true); } catch (e) { pres = []; }
        pres.forEach(e => { if (e.seeking && e.cid) map.set(e.cid, { cid: e.cid, nick: e.nick, ts: e.ts, accountKey: e.accountKey || '' }); });
        bseen.forEach((e, k) => { if (now - e.last < 4500) { if (!map.has(k)) map.set(k, e); } else bseen.delete(k); });
        map.set(cid, { cid, nick, ts, accountKey });
        return Array.from(map.values());
      };
      const finishPair = (pair, code) => {
        paired = true; sess.paired = true;
        clearTimeout(timer); clearTimeout(timeoutTimer); clearInterval(seekTimer);
        const host = pair[0], guest = pair[1];
        const payload = { type: 'pair', code, a: { cid: host.cid, nick: host.nick, accountKey: host.accountKey || '' }, b: { cid: guest.cid, nick: guest.nick, accountKey: guest.accountKey || '' } };
        /* 같은 짝을 못 본 상대에게도 방 코드를 방송으로 알려 준다 (presence 전파 지연 보완) */
        try { ch.send({ type: 'broadcast', event: 'mp', payload }); } catch (e) { /* noop */ }
        setTimeout(() => { try { ch.send({ type: 'broadcast', event: 'mp', payload }); } catch (e) { /* noop */ } }, 380);
        setTimeout(() => { try { ch.send({ type: 'broadcast', event: 'mp', payload }); } catch (e) { /* noop */ } }, 760);
        teardown = setTimeout(() => { closeCh(); }, 1500);
        try {
          if (opt.onPair) opt.onPair({
            code,
            role: host.cid === cid ? 'host' : 'guest',
            hostNick: host.nick || '플레이어',
            guestNick: guest.nick || '플레이어',
            oppAccountKey: (host.cid === cid ? (guest.accountKey || '') : (host.accountKey || ''))
          });
        } catch (e) { /* noop */ }
      };
      /* 대기 순서대로 앞에서부터 '서로 다른 계정' 두 명을 고른다 — 계정 키가 같은 대기자는 절대 짝이 되지 않는다 */
      const pickPair = (list) => {
        for (let i = 0; i < list.length; i++) {
          for (let j = i + 1; j < list.length; j++) {
            if (sameAcct(list[i].accountKey, list[j].accountKey)) continue;
            return [list[i], list[j]];
          }
        }
        return null;
      };
      const evaluate = () => {
        if (paired) return;
        const list = collect().sort((a, b) => (a.ts - b.ts) || (a.cid < b.cid ? -1 : a.cid > b.cid ? 1 : 0));
        const eligible = list.filter(e => e.cid === cid || !sameAcct(e.accountKey, accountKey));
        if (opt.onCount) { try { opt.onCount(eligible.length, list.length - eligible.length); } catch (e) { /* noop */ } }
        if (list.length < 2) return;
        const pair = pickPair(list);
        if (!pair) return;
        const mine = pair.find(e => e.cid === cid);
        if (!mine) return;
        finishPair(pair, pairCode(pair[0].cid, pair[1].cid));
      };
      ch.on('broadcast', { event: 'mp' }, (msg) => {
        const p = msg && msg.payload;
        if (!p) return;
        if (p.type === 'seek' && p.id && p.id !== cid) {
          bseen.set(p.id, { cid: p.id, nick: p.nick || '', ts: Number(p.ts) || 0, accountKey: p.accountKey || '', last: Date.now() });
          evaluate();
        } else if (p.type === 'pair' && !paired && p.code && p.a && p.b && (p.a.cid === cid || p.b.cid === cid)) {
          const host = p.a, guest = p.b;
          const other = host.cid === cid ? guest : host;
          if (sameAcct(other.accountKey, accountKey)) return;   /* 같은 계정끼리는 매칭하지 않는다 (구버전 클라이언트 페어 방송도 무시) */
          finishPair([host, guest], p.code);
        }
      });
      ch.on('presence', { event: 'sync' }, evaluate);
      ch.on('presence', { event: 'join' }, evaluate);
      ch.on('presence', { event: 'leave' }, evaluate);
      try {
        ch.subscribe(async (status) => {
          if (status === 'SUBSCRIBED') {
            try { await ch.track({ nick, seeking: true, ts, accountKey }); } catch (e) { /* noop */ }
            sess.joined = true;
            if (!done) { done = true; resolve(sess); }
            sendSeek();
            seekTimer = setInterval(() => { if (paired) { clearInterval(seekTimer); return; } sendSeek(); }, 600);
            evaluate();
            timeoutTimer = setTimeout(() => {
              if (!paired && opt.onTimeout) { try { opt.onTimeout(); } catch (e) { /* noop */ } }
            }, timeoutMs);
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            if (!done) { done = true; try { c.removeChannel(ch); } catch (e) {} resolve(null); }
          }
        });
      } catch (e) {
        if (!done) { done = true; resolve(null); }
      }
    })).catch((e) => { console.warn('gostop lobby open failed', e); return null; });
  }

  root.GostopNet = {
    SUPA_URL, LOBBY_TOPIC, ROOM_PREFIX,
    getClient, loadLib, getCid, sanitizeNick, normalizeCode, validCode, randomCode, pairCode,
    roomTopic: (code) => ROOM_PREFIX + code,
    openRoom, openLobby
  };
})(typeof window !== 'undefined' ? window : this);
