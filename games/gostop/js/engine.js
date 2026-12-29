/* 레드마 고스톱 · 정통 2인 맞고 게임 엔진 (순수 로직 · 브라우저/Node 공용) */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory(require('./deck.js'));
  else root.GostopEngine = factory(root.GostopDeck);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (D) {
  'use strict';

  const OTHER = { user: 'ai', ai: 'user' };
  const other = w => OTHER[w];

  // ---------- 시드 랜덤 ----------
  function rand(state) {
    let t = (state.rng = (state.rng + 0x6D2B79F5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function shuffle(state, arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rand(state) * (i + 1));
      const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  // ---------- 새 게임 ----------
  function newGame(opts) {
    opts = opts || {};
    const state = {
      rng: (opts.seed == null ? (Date.now() ^ (Math.random() * 0x7fffffff)) : opts.seed) | 0,
      deck: [], hands: { user: [], ai: [] }, floor: [],
      ppeokOwner: {}, captured: { user: [], ai: [] },
      turn: opts.starter === 'ai' ? 'ai' : 'user', starter: opts.starter === 'ai' ? 'ai' : 'user',
      difficulty: opts.difficulty || '중급',
      goCount: { user: 0, ai: 0 }, lastGoBase: { user: 0, ai: 0 },
      shakes: { user: 0, ai: 0 }, bombTurns: { user: 0, ai: 0 },
      gukjiniAsPi: { user: false, ai: false }, ppeokCount: { user: 0, ai: 0 },
      phase: 'idle', pending: null, turnCtx: null, result: null,
      log: [], lastEvents: [], turnNo: 0,
      nagariCarry: !!opts.nagariCarry,
      /* AI 대전: true(기본) — AI가 9월 국진을 자동 선택. 온라인 유저 대전: false — 양쪽 모두 직접 전환 */
      autoGukjini: opts.autoGukjini !== false,
      history: []
    };

    const ids = D.CARDS.map(c => c.id);
    // 같은 월 4장이 한 손/바닥에 몰리지 않을 때까지 섞기
    for (let attempt = 0; attempt < 50; attempt++) {
      const shuffled = shuffle(state, ids.slice());
      state.hands.user = shuffled.slice(0, 10);
      state.hands.ai = shuffled.slice(10, 20);
      state.floor = shuffled.slice(20, 28);
      state.deck = shuffled.slice(28);
      const groups = [state.hands.user, state.hands.ai, state.floor];
      let bad = false;
      for (const g of groups) {
        const cnt = {};
        for (const id of g) { const m = D.byId[id].month; cnt[m] = (cnt[m] || 0) + 1; if (cnt[m] >= 4) bad = true; }
      }
      if (!bad) break;
    }
    state.phase = state.turn === 'user' ? 'user-turn' : 'ai-turn';
    log(state, null, '판 시작 · 나 ' + 10 + '장 · 레드마 AI 10장 · 바닥 8장', 'info');
    return state;
  }

  function cloneState(s) {
    return {
      rng: s.rng, deck: s.deck.slice(),
      hands: { user: s.hands.user.slice(), ai: s.hands.ai.slice() },
      floor: s.floor.slice(),
      ppeokOwner: Object.assign({}, s.ppeokOwner),
      captured: { user: s.captured.user.slice(), ai: s.captured.ai.slice() },
      turn: s.turn, starter: s.starter, difficulty: s.difficulty,
      goCount: Object.assign({}, s.goCount), lastGoBase: Object.assign({}, s.lastGoBase),
      shakes: Object.assign({}, s.shakes), bombTurns: Object.assign({}, s.bombTurns),
      gukjiniAsPi: Object.assign({}, s.gukjiniAsPi), ppeokCount: Object.assign({}, s.ppeokCount),
      phase: s.phase, pending: s.pending ? JSON.parse(JSON.stringify(s.pending)) : null,
      turnCtx: null, result: null, log: [], lastEvents: [], turnNo: s.turnNo,
      nagariCarry: s.nagariCarry, autoGukjini: s.autoGukjini !== false, history: []
    };
  }

  // ---------- 로그 ----------
  function log(state, actor, text, cls, extra) {
    state.log.push({ t: state.turnNo, actor, text, cls: cls || 'info', extra: extra || null });
    if (state.log.length > 120) state.log.shift();
  }
  const actorName = a => (a === 'user' ? '나' : '레드마 AI');
  function actorTag(a) { return a === 'user' ? '나' : 'AI'; }

  // ---------- 유틸 ----------
  function removeFrom(arr, id) { const i = arr.indexOf(id); if (i >= 0) arr.splice(i, 1); return i >= 0; }
  function floorMonths(state, month) { return state.floor.filter(id => D.byId[id].month === month); }
  function handMonths(state, who, month) { return state.hands[who].filter(id => D.byId[id].month === month); }
  function takeFromFloor(state, id) { removeFrom(state.floor, id); }
  function takeAllFloor(state, ids) { ids.forEach(id => removeFrom(state.floor, id)); }
  function capture(state, who, ids) { ids.forEach(id => state.captured[who].push(id)); if (state.turnCtx) state.turnCtx.capCount = (state.turnCtx.capCount || 0) + ids.length; }

  function stealPi(state, actor, n) {
    const opp = other(actor);
    let stolen = 0;
    for (let i = 0; i < n; i++) {
      const cap = state.captured[opp];
      let idx = cap.findIndex(id => D.byId[id].kind === 'pi');
      if (idx < 0) idx = cap.findIndex(id => D.byId[id].kind === 'dpi');
      if (idx < 0) break;
      const id = cap.splice(idx, 1)[0];
      state.captured[actor].push(id);
      stolen++;
    }
    if (stolen > 0) log(state, actor, actorName(actor) + '가 상대 피 ' + stolen + '장 뺏기', 'steal');
    return stolen;
  }

  function drawOne(state) {
    if (state.deck.length === 0) return null;
    return state.deck.shift();
  }

  // ---------- 점수 평가 ----------
  function evaluate(state, who) {
    const cap = state.captured[who];
    const gk = !!state.gukjiniAsPi[who];
    let gwangCount = 0, hasBi = false;
    const gwangMonths = [];
    const yeolks = [], ttis = [];
    let piCount = 0, piCards = 0;

    for (const id of cap) {
      const c = D.byId[id];
      if (c.kind === 'gwang') { gwangCount++; gwangMonths.push(c.month); if (c.month === 12) hasBi = true; }
      else if (c.kind === 'yeolk') {
        if (id === 'm09-yeolk' && gk) { piCount += 2; piCards++; }
        else yeolks.push(c);
      } else if (c.kind === 'tti') ttis.push(c);
      else if (c.kind === 'pi') { piCount += 1; piCards++; }
      else if (c.kind === 'dpi') { piCount += 2; piCards++; }
    }

    const breakdown = [];
    // 광
    let gwangScore = 0, gwangLabel = '';
    if (gwangCount === 5) { gwangScore = 15; gwangLabel = '5광'; }
    else if (gwangCount === 4) { gwangScore = 4; gwangLabel = '4광'; }
    else if (gwangCount === 3) { gwangScore = hasBi ? 2 : 3; gwangLabel = hasBi ? '비3광' : '3광'; }
    if (gwangScore > 0) breakdown.push({ key: 'gwang', label: gwangLabel, pts: gwangScore });

    // 고도리 (2·4·8월 새)
    const gm = yeolks.filter(c => c.godori).map(c => c.month);
    const godori = D.GOLDORI_MONTHS.every(m => gm.includes(m));
    if (godori) breakdown.push({ key: 'godori', label: '고도리', pts: 5 });

    // 열끗
    const yeolkCount = yeolks.length;
    const yeolkScore = yeolkCount >= 5 ? yeolkCount - 4 : 0;
    if (yeolkScore > 0) breakdown.push({ key: 'yeolk', label: '열끗 ' + yeolkCount + '장', pts: yeolkScore });

    // 띠
    const ttiCount = ttis.length;
    const ttiScore = ttiCount >= 5 ? ttiCount - 4 : 0;
    if (ttiScore > 0) breakdown.push({ key: 'tti', label: '띠 ' + ttiCount + '장', pts: ttiScore });
    const has = (m, sub) => ttis.some(c => c.month === m && c.sub === sub);
    const hongdan = has(1, 'hong') && has(2, 'hong') && has(3, 'hong');
    const cheongdan = has(6, 'cheong') && has(9, 'cheong') && has(10, 'cheong');
    const chodan = has(4, 'cho') && has(5, 'cho') && has(7, 'cho');
    if (hongdan) breakdown.push({ key: 'hongdan', label: '홍단', pts: 3 });
    if (cheongdan) breakdown.push({ key: 'cheongdan', label: '청단', pts: 3 });
    if (chodan) breakdown.push({ key: 'chodan', label: '초단', pts: 3 });

    // 피
    const piScore = piCount >= 10 ? piCount - 9 : 0;
    if (piScore > 0) breakdown.push({ key: 'pi', label: '피 ' + piCount + '장', pts: piScore });

    const basic = breakdown.reduce((a, b) => a + b.pts, 0);

    return {
      who, gwangCount, gwangMonths, gwangScore, gwangLabel, hasBi,
      godori, godoriMonths: gm,
      yeolkCount, yeolkScore, yeolkCards: yeolks.map(c => c.id),
      ttiCount, ttiScore, ttiCards: ttis.map(c => c.id),
      hongdan, cheongdan, chodan,
      piCount, piScore, piCards,
      gukjiniAsPi: gk, hasGukjini: cap.includes('m09-yeolk'),
      breakdown, basic
    };
  }

  // ---------- 고/스톱 가능 여부 (기본 3점 이상 · 유저/AI 공통) ----------
  const GO_THRESHOLD = 3;
  function canDecide(state, who) {
    const ev = evaluate(state, who);
    if (ev.basic < GO_THRESHOLD) return false;
    if (state.goCount[who] === 0) return true;
    return ev.basic > state.lastGoBase[who];
  }

  // ---------- 합법 수 정보 ----------
  function legalInfo(state, actor) {
    const info = {
      canPlay: state.hands[actor].length > 0,
      handCount: state.hands[actor].length,
      deckCount: state.deck.length,
      canShake: [], canBomb: [], canBombTurn: false, canToggleGukjini: false,
      gukjiniAsPi: !!state.gukjiniAsPi[actor]
    };
    const months = {};
    state.hands[actor].forEach(id => { const m = D.byId[id].month; months[m] = (months[m] || 0) + 1; });
    Object.keys(months).forEach(k => {
      if (months[k] >= 3) {
        const fc = floorMonths(state, Number(k)).length;
        if (fc === 0) info.canShake.push(Number(k));
        else if (fc === 1) info.canBomb.push(Number(k));
      }
    });
    info.canBombTurn = state.bombTurns[actor] > 0 && state.deck.length > 0;
    info.canToggleGukjini = state.captured[actor].includes('m09-yeolk');
    return info;
  }

  // ---------- 턴 처리 ----------
  function newCtx(actor) { return { actor, capCount: 0 }; }

  function setPhaseForTurn(state, actor) {
    if (state.pending) {
      state.phase = actor === 'user' ? 'user-select' : 'ai-select';
      return;
    }
    state.phase = actor === 'user' ? 'user-turn' : 'ai-turn';
  }

  function autoGukjiniForAI(state) {
    // AI가 9월 국진을 보유 시 열끗/쌍피 중 점수가 높은 쪽 자동 선택
    if (state.autoGukjini === false) return;   /* 온라인 유저 대전 — 자동 전환 없음 */
    if (state.captured.ai.includes('m09-yeolk')) {
      state.gukjiniAsPi.ai = false; const a = evaluate(state, 'ai').basic;
      state.gukjiniAsPi.ai = true; const b = evaluate(state, 'ai').basic;
      // 동점이면 쌍피 유지(유연성)
      state.gukjiniAsPi.ai = b >= a;
    }
  }

  // 뒤집은 패 처리 (손패 없이 뒤집기만 하는 경우도 사용)
  function resolveDrawn(state, actor, d, ctx) {
    const dc = D.byId[d];
    const m = floorMonths(state, dc.month);
    const ev = state.lastEvents;
    ctx.drew = d;
    if (m.length === 0) {
      state.floor.push(d);
      return 'place';
    }
    if (m.length === 1) {
      takeFromFloor(state, m[0]);
      capture(state, actor, [d, m[0]]);
      log(state, actor, actorName(actor) + ' · ' + dc.name + ' 뒤집어 ' + D.byId[m[0]].name + ' 먹음', 'info');
      if (dc.month === 9) autoGukjiniForAI(state);
      return 'cap';
    }
    if (m.length === 2) {
      state.pending = { kind: 'selectFloor', actor, drawn: d, options: [m[0], m[1]], month: dc.month };
      state.turnCtx = ctx;
      return 'pending';
    }
    // m.length === 3 : 뻑 더미 뺏기 (4장)
    takeAllFloor(state, m);
    const selfPpeok = state.ppeokOwner[dc.month] === actor;
    delete state.ppeokOwner[dc.month];
    capture(state, actor, [d, ...m]);
    ev.push({ type: selfPpeok ? 'jappuk' : 'ppeokTake', text: selfPpeok ? '자뻑!' : '뻑 먹기!' });
    stealPi(state, actor, selfPpeok ? 2 : 1);
    log(state, actor, actorName(actor) + ' · ' + (selfPpeok ? '자뻑! ' : '뻑 먹기! ') + dc.name + ' 4장', 'bonus');
    return 'ppukTake';
  }

  function noCardsLeft(state) {
    return state.deck.length === 0 && state.hands.user.length === 0 && state.hands.ai.length === 0;
  }

  function sweepCheck(state, actor, ctx) {
    if (state.floor.length === 0 && ctx.capCount > 0 && !noCardsLeft(state)) {
      state.lastEvents.push({ type: 'sweep', text: '싹쓸이!' });
      stealPi(state, actor, 1);
      log(state, actor, '싹쓸이! 바닥을 다 쓸었다 (+피 1장)', 'bonus');
    }
  }

  // 턴 종료 후: 결정권(고/스톱) → 없으면 다음 턴 / 종료
  function finishAction(state, actor, ctx, opts) {
    opts = opts || {};
    if (state.pending) {
      state.turnCtx = ctx;
      state.phase = actor === 'user' ? 'user-select' : 'ai-select';
      return state.phase;
    }
    sweepCheck(state, actor, ctx);
    autoGukjiniForAI(state);

    if (opts.threePpeok) {
      log(state, null, actorName(actor) + ' 3뻑 달성!', 'major');
      settle(state, actor, 'threeppeok');
      return state.phase;
    }

    /* 마지막 장 — 낼 손패·뒤집을 더미가 모두 없으면 고/스톱 팝업 없이 곧바로 판 종료.
       (3점 이상이면 자동 스톱 승리, 아니면 나가리) 팝업을 띄우면 '고!' 선택 시 자기 점수와
       자기 자신을 비교해(canDecide false) 이긴 판이 나가리되는 버그가 생긴다. */
    if (noCardsLeft(state)) {
      endOfCards(state, actor);
      return state.phase;
    }

    if (canDecide(state, actor)) {
      state.phase = actor === 'user' ? 'user-decide' : 'ai-decide';
      state.turnCtx = null;
      return state.phase;
    }

    continueAfter(state, actor);
    return state.phase;
  }

  function endOfCards(state, lastActor) {
    // 마지막까지 패를 다 쓴 뒤: 마지막 행동자가 3점 이상이고 고/스톱을 선언할 수 있으면 스톱 승리, 아니면 나가리
    if (canDecide(state, lastActor)) {
      settle(state, lastActor, 'stop');
    } else {
      settle(state, null, 'nagari');
    }
  }

  // actor의 턴이 끝난 후 다음 사람으로 넘김 (빈 손 패는 자동 뒤집기)
  function continueAfter(state, actor) {
    state.turnCtx = null;
    let next = other(actor);
    if (state.hands[next].length === 0) {
      if (state.deck.length > 0) {
        startDrawOnlyTurn(state, next);
        return;
      }
      if (state.hands[actor].length > 0) {
        // 상대 손이 비었고 더미도 없음 → 남은 사람이 계속
        state.turn = actor;
        setPhaseForTurn(state, actor);
        return;
      }
      endOfCards(state, actor);
      return;
    }
    state.turn = next;
    setPhaseForTurn(state, next);
  }

  // 손에 패가 없을 때: 뒤집기만 하는 턴
  function startDrawOnlyTurn(state, who) {
    state.turnNo++;
    state.turn = who;
    state.lastEvents = [];
    const ctx = newCtx(who);
    state.turnCtx = ctx;
    const d = drawOne(state);
    if (!d) {
      if (state.hands[who].length === 0 && state.deck.length === 0) {
        endOfCards(state, who);
      } else {
        continueAfter(state, who);
      }
      return;
    }
    resolveDrawn(state, who, d, ctx);
    if (state.pending) {
      state.phase = who === 'user' ? 'user-select' : 'ai-select';
      return;
    }
    sweepCheck(state, who, ctx);
    autoGukjiniForAI(state);
    /* 마지막 장(뒤집기만 하던 턴 포함) — 팝업보다 판 종료를 먼저 검사 (finishAction 과 동일) */
    if (noCardsLeft(state)) { endOfCards(state, who); return; }
    if (canDecide(state, who)) {
      state.phase = who === 'user' ? 'user-decide' : 'ai-decide';
      state.turnCtx = null;
      return;
    }
    continueAfter(state, who);
  }

  // ---------- 사용자/엔진 액션: 패 내기 ----------
  function playCard(state, actor, cardId) {
    if (state.phase !== 'user-turn' && state.phase !== 'ai-turn') throw new Error('지금은 패를 낼 수 없습니다');
    if (state.turn !== actor) throw new Error('상대 차례입니다');
    const hand = state.hands[actor];
    if (!hand.includes(cardId)) throw new Error('손에 없는 패입니다');

    state.lastEvents = [];
    state.turnNo++;
    removeFrom(hand, cardId);
    const card = D.byId[cardId];
    const month = card.month;
    const fm = floorMonths(state, month);
    const ev = state.lastEvents;
    const ctx = newCtx(actor);
    state.turnCtx = ctx;

    if (fm.length === 0) {
      state.floor.push(cardId);
      const d = drawOne(state);
      if (d) {
        if (D.byId[d].month === month) {
          // 쪽: 낸 패와 뒤집은 패가 같은 월
          takeFromFloor(state, cardId);
          capture(state, actor, [cardId, d]);
          ev.push({ type: 'jjeok', text: '쪽!' });
          stealPi(state, actor, 1);
          log(state, actor, actorName(actor) + ' · 쪽! ' + card.name + ' + ' + D.byId[d].name, 'bonus');
        } else {
          resolveDrawn(state, actor, d, ctx);
        }
      }
      return finishAction(state, actor, ctx);
    }

    if (fm.length === 1) {
      const f = fm[0];
      const d = drawOne(state);
      if (d && D.byId[d].month === month) {
        // 뻑: 3장 바닥에 쌓임
        takeFromFloor(state, f);
        state.floor.push(cardId, f, d);
        state.ppeokOwner[month] = actor;
        state.ppeokCount[actor]++;
        ev.push({ type: 'ppuk', text: '뻑!' });
        log(state, actor, actorName(actor) + ' · 뻑! ' + card.name + ' 3장이 바닥에', 'penalty');
        if (state.ppeokCount[actor] >= 3) return finishAction(state, actor, ctx, { threePpeok: actor });
      } else {
        takeFromFloor(state, f);
        capture(state, actor, [cardId, f]);
        log(state, actor, actorName(actor) + ' · ' + card.name + ' + ' + D.byId[f].name + ' 먹음', 'info');
        if (d) resolveDrawn(state, actor, d, ctx);
      }
      return finishAction(state, actor, ctx);
    }

    if (fm.length === 2) {
      // 쪽: 바닥 2장 + 내 패 = 3장 한꺼번에
      takeAllFloor(state, fm);
      capture(state, actor, [cardId, ...fm]);
      ev.push({ type: 'jjeok', text: '쪽!' });
      stealPi(state, actor, 1);
      log(state, actor, actorName(actor) + ' · 쪽! 3장 한꺼번에 (' + card.name + ')', 'bonus');
      const d = drawOne(state);
      if (d) {
        if (D.byId[d].month === month) {
          capture(state, actor, [d]);
          ev.push({ type: 'ddadak', text: '따닥!' });
          stealPi(state, actor, 1);
          log(state, actor, actorName(actor) + ' · 따닥! ' + card.name + ' 4장 싹', 'bonus');
        } else {
          resolveDrawn(state, actor, d, ctx);
        }
      }
      return finishAction(state, actor, ctx);
    }

    // fm.length === 3 : 뻑 더미 먹기
    takeAllFloor(state, fm);
    const selfPpeok = state.ppeokOwner[month] === actor;
    delete state.ppeokOwner[month];
    capture(state, actor, [cardId, ...fm]);
    ev.push({ type: selfPpeok ? 'jappuk' : 'ppeokTake', text: selfPpeok ? '자뻑!' : '뻑 먹기!' });
    stealPi(state, actor, selfPpeok ? 2 : 1);
    log(state, actor, actorName(actor) + ' · ' + (selfPpeok ? '자뻑! ' : '뻑 먹기! ') + card.name + ' 4장', 'bonus');
    const d = drawOne(state);
    if (d) resolveDrawn(state, actor, d, ctx);
    return finishAction(state, actor, ctx);
  }

  // ---------- 바닥 2장 중 선택 ----------
  function chooseFloorCard(state, cardId) {
    const p = state.pending;
    if (!p || p.kind !== 'selectFloor') throw new Error('선택할 패가 없습니다');
    if (!p.options.includes(cardId)) throw new Error('고를 수 없는 패입니다');
    const actor = p.actor;
    if (state.turn !== actor) throw new Error('상대 차례입니다');
    state.pending = null;
    const ctx = state.turnCtx || newCtx(actor);
    takeFromFloor(state, cardId);
    capture(state, actor, [p.drawn, cardId]);
    log(state, actor, actorName(actor) + ' · ' + D.byId[p.drawn].name + ' + ' + D.byId[cardId].name + ' 먹음', 'info');
    return finishAction(state, actor, ctx);
  }

  // ---------- 흔들기 ----------
  function declareShake(state, actor, month) {
    if (state.pending) throw new Error('선택 중에는 흔들 수 없습니다');
    if (state.turn !== actor) throw new Error('상대 차례입니다');
    const info = legalInfo(state, actor);
    if (!info.canShake.includes(month)) throw new Error('흔들 수 없는 월입니다');
    state.lastEvents = [];
    state.turnNo++;
    const ids = handMonths(state, actor, month).slice(0, 3);
    ids.forEach(id => { removeFrom(state.hands[actor], id); state.captured[actor].push(id); });
    state.shakes[actor]++;
    state.lastEvents.push({ type: 'shake', text: '흔들기!', month });
    log(state, actor, actorName(actor) + ' · 흔들기! ' + D.MONTH_INFO[month].title + ' 3장 (승리 시 ×2)', 'major');
    autoGukjiniForAI(state);
    const ctx = newCtx(actor); ctx.capCount = 3; ctx.isShake = true;
    return finishAction(state, actor, ctx);
  }

  // ---------- 폭탄 ----------
  function declareBomb(state, actor, month) {
    if (state.pending) throw new Error('선택 중에는 폭탄을 쓸 수 없습니다');
    if (state.turn !== actor) throw new Error('상대 차례입니다');
    const info = legalInfo(state, actor);
    if (!info.canBomb.includes(month)) throw new Error('폭탄을 쓸 수 없는 월입니다');
    state.lastEvents = [];
    state.turnNo++;
    const ids = handMonths(state, actor, month).slice(0, 3);
    ids.forEach(id => removeFrom(state.hands[actor], id));
    const f = floorMonths(state, month)[0];
    takeFromFloor(state, f);
    const ctx = newCtx(actor);
    state.turnCtx = ctx;
    capture(state, actor, [...ids, f]);
    state.shakes[actor]++;
    state.bombTurns[actor] += 2;
    state.lastEvents.push({ type: 'bomb', text: '폭탄!', month });
    stealPi(state, actor, 1);
    log(state, actor, actorName(actor) + ' · 폭탄! ' + D.MONTH_INFO[month].title + ' 4장 (×2, 빈 턴 2장)', 'major');
    // 폭탄 턴에도 뒤집기 1장
    const d = drawOne(state);
    if (d) resolveDrawn(state, actor, d, ctx);
    return finishAction(state, actor, ctx);
  }

  // ---------- 폭탄 패(빈 턴) ----------
  function playBombTurn(state, actor) {
    if (state.pending) throw new Error('선택 중에는 빈 턴을 쓸 수 없습니다');
    if (state.turn !== actor) throw new Error('상대 차례입니다');
    if (state.bombTurns[actor] <= 0 || state.deck.length === 0) throw new Error('빈 턴 카드가 없습니다');
    state.bombTurns[actor]--;
    state.lastEvents = [];
    log(state, actor, actorName(actor) + ' · 폭탄 패(빈 턴) — 뒤집기만', 'info');
    startDrawOnlyTurn(state, actor);
    return state.phase;
  }

  // ---------- 9월 국진 전환 ----------
  function toggleGukjini(state, actor) {
    if (state.turn !== actor) throw new Error('자기 차례에만 바꿀 수 있습니다');
    if (!state.captured[actor].includes('m09-yeolk')) throw new Error('9월 국진이 없습니다');
    state.gukjiniAsPi[actor] = !state.gukjiniAsPi[actor];
    log(state, actor, actorName(actor) + ' · 9월 국진 → ' + (state.gukjiniAsPi[actor] ? '쌍피(피 2장)' : '열끗'), 'info');
    return state.gukjiniAsPi[actor];
  }

  // ---------- 고 / 스톱 ----------
  function decideGoStop(state, actor, choice) {
    if (state.turn !== actor || !canDecide(state, actor)) throw new Error('지금은 고/스톱을 고를 수 없습니다');
    if (state.phase !== 'user-decide' && state.phase !== 'ai-decide') throw new Error('결정 단계가 아닙니다');
    state.lastEvents = [];   /* 직전 턴 이벤트 재생 방지 — 이번 결정의 이벤트만 남긴다 */
    if (choice === 'stop') {
      log(state, actor, actorName(actor) + ' · 스톱!', 'major');
      settle(state, actor, 'stop');
      return state.phase;
    }
    if (choice === 'go') {
      /* 이중 안전장치 — 낼 손패도 뒤집을 더미도 없는 마지막 상태에서 '고'가 들어오면
         고를 막고 즉시 자동 스톱 승리 처리 (자기 자신 > 자기 자신 비교로 나가리되는 것 방지) */
      if (noCardsLeft(state) || (state.hands[actor].length === 0 && state.deck.length === 0)) {
        log(state, actor, actorName(actor) + ' · 스톱! (마지막 패 — 자동 스톱)', 'major');
        settle(state, actor, 'stop');
        return state.phase;
      }
      const ev = evaluate(state, actor);
      state.goCount[actor]++;
      state.lastGoBase[actor] = ev.basic;
      state.lastEvents.push({ type: 'go', text: state.goCount[actor] + '고!', actor, level: state.goCount[actor] });
      log(state, actor, actorName(actor) + ' · ' + state.goCount[actor] + '고! (기본 ' + ev.basic + '점)', 'major');
      state.turnCtx = null;
      continueAfter(state, actor);
      return state.phase;
    }
    throw new Error('알 수 없는 선택');
  }

  // ---------- 정산 ----------
  function settle(state, winner, reason) {
    const loser = winner ? other(winner) : null;
    state.pending = null;
    state.turnCtx = null;

    if (reason === 'nagari' || !winner) {
      state.result = {
        winner: null, loser: null, reason: 'nagari', total: 0, base: 0, goCount: 0, goBonus: 0, goMult: 1,
        mults: [], evalWinner: evaluate(state, state.turn || 'user'), evalLoser: evaluate(state, other(state.turn || 'user')),
        breakdown: [], nagari: true
      };
      state.phase = 'gameover';
      log(state, null, '나가리 — 승부 없음', 'info');
      return state.result;
    }

    const ew = evaluate(state, winner);
    const el = evaluate(state, loser);
    const goCnt = state.goCount[winner];
    let base = reason === 'threeppeok' ? 7 : ew.basic;
    let goBonus = 0, goMult = 1;
    if (goCnt === 1) goBonus = 1;
    else if (goCnt === 2) goBonus = 2;
    else if (goCnt >= 3) { goBonus = 3; goMult = Math.pow(2, goCnt - 2); }

    const mults = [];
    if (ew.piScore > 0 && el.piCount >= 1 && el.piCount <= 7) mults.push({ name: '피박', note: '상대 피 ' + el.piCount + '장', mult: 2 });
    if (ew.gwangScore > 0 && el.gwangCount === 0) mults.push({ name: '광박', note: '상대 광 0장', mult: 2 });
    if (ew.yeolkCount >= 7) mults.push({ name: '멍박', note: '열끗 ' + ew.yeolkCount + '장', mult: 2 });
    if (state.shakes[winner] > 0) mults.push({ name: '흔들기/폭탄', note: state.shakes[winner] + '회', mult: Math.pow(2, state.shakes[winner]) });
    if (state.goCount[loser] > 0) mults.push({ name: '고박', note: '상대 고 ' + state.goCount[loser] + '회', mult: 2 });
    if (state.nagariCarry) mults.push({ name: '나가리 이월', note: '직전 판 나가리', mult: 2 });

    const boxMult = mults.reduce((a, m) => a * m.mult, 1);
    const total = (base + goBonus) * goMult * boxMult;

    state.result = {
      winner, loser, reason, base, goCount: goCnt, goBonus, goMult,
      mults, boxMult, total, nagari: false,
      evalWinner: ew, evalLoser: el,
      breakdown: ew.breakdown,
      winnerShakes: state.shakes[winner],
      ppeokCount: Object.assign({}, state.ppeokCount)
    };
    state.phase = 'gameover';
    log(state, winner, actorName(winner) + ' 승리! ' + total + '점 (' + reason + ')', 'major');
    return state.result;
  }

  return {
    newGame, cloneState, evaluate, canDecide, legalInfo,
    GO_THRESHOLD,
    playCard, chooseFloorCard, declareShake, declareBomb, playBombTurn, toggleGukjini,
    decideGoStop, settle,
    OTHER, other, rand, shuffle,
    // 검증용 내부
    _internal: { floorMonths, handMonths, removeFrom, drawOne }
  };
});
