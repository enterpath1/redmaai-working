/* 레드마 고스톱 · 레드마 AI (초급 · 중급 · 고급 · 프로) */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory(require('./deck.js'), require('./engine.js'));
  else root.GostopAI = factory(root.GostopDeck, root.GostopEngine);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (D, E) {
  'use strict';

  const CARD_VALUE = { gwang: 5.0, yeolk: 3.2, tti: 2.6, pi: 0.8, dpi: 1.6 };

  const CFG = {
    초급: { randPick: 0.55, noise: 2.2, sample: 6, pairPenalty: 0.2, threatW: 0.0, shake: false, bombChance: 1.0, bombTurnChance: 0.55 },
    중급: { randPick: 0.08, noise: 1.1, sample: 10, pairPenalty: 0.45, threatW: 0.1, shake: true, bombChance: 1.0, bombTurnChance: 1.0 },
    고급: { randPick: 0.0, noise: 0.3, sample: 0, pairPenalty: 0.65, threatW: 0.22, shake: true, bombChance: 1.0, bombTurnChance: 1.0 },
    프로: { randPick: 0.0, noise: 0.0, sample: 0, pairPenalty: 0.8, threatW: 0.38, shake: true, bombChance: 1.0, bombTurnChance: 1.0 }
  };

  function pickSample(arr, k) {
    if (k >= arr.length) return arr.slice();
    const copy = arr.slice();
    const out = [];
    for (let i = 0; i < k; i++) {
      const j = i + Math.floor(Math.random() * (copy.length - i));
      const t = copy[i]; copy[i] = copy[j]; copy[j] = t;
      out.push(copy[i]);
    }
    return out;
  }

  function postTurnValue(sim, actor, cfg) {
    const opp = E.other(actor);
    const me = E.evaluate(sim, actor), op = E.evaluate(sim, opp);
    let v = me.basic;
    v += 0.1 * me.piCount + 0.04 * me.yeolkCount + 0.04 * me.ttiCount;
    v -= 0.42 * op.basic + 0.07 * op.piCount;
    if (me.basic >= 3) v += 1.6;
    if (op.basic >= 3) v -= 1.2;
    if (sim.result && sim.result.winner === actor) v += 25;
    if (sim.result && sim.result.winner === opp) v -= 25;
    // 흔들기/폭탄 배수 가치
    v += (sim.shakes[actor] - (sim.shakes[actor] > 0 ? 0 : 0)) * 0.5;
    // 바닥에 같은 월 2장 남으면 상대 쪽 위험
    const cnt = {};
    for (const id of sim.floor) { const m = D.byId[id].month; cnt[m] = (cnt[m] || 0) + 1; }
    let pairs = 0;
    for (const m in cnt) if (cnt[m] === 2) pairs++;
    v -= (cfg.pairPenalty || 0.5) * pairs;
    return v;
  }

  // 상대가 다음 턴에 노릴 수 있는 최대 이득(간단 위협 추정)
  function opponentThreat(sim, oppActor) {
    let worst = 0;
    const floorCnt = {};
    for (const id of sim.floor) { const m = D.byId[id].month; floorCnt[m] = (floorCnt[m] || 0) + 1; }
    for (const id of sim.hands[oppActor]) {
      const c = D.byId[id];
      const f = floorCnt[c.month] || 0;
      let g = 0;
      if (f >= 1) {
        g += CARD_VALUE[c.kind] * 0.6;
        g += Math.min(f, 2) * CARD_VALUE[c.kind] * 0.7;
        if (f === 2) g += 1.6;       // 쪽
        if (f === 3) g += 2.4;       // 뻑 뺏기
      }
      if (g > worst) worst = g;
    }
    return worst;
  }

  function simulateCard(state, actor, cardId, drawId, cfg) {
    let sim = E.cloneState(state);
    if (drawId) {
      const i = sim.deck.indexOf(drawId);
      if (i > 0) { sim.deck.splice(i, 1); sim.deck.unshift(drawId); }
    }
    sim.phase = actor + '-turn'; sim.turn = actor; sim.pending = null;
    try { E.playCard(sim, actor, cardId); } catch (e) { return null; }
    // 바닥 선택이 생기면 최선안으로
    let guard = 0;
    while (sim.pending && guard++ < 3) {
      const opts = sim.pending.options.slice();
      let best = null, bestV = -Infinity;
      for (const o of opts) {
        const s2 = E.cloneState(sim);
        s2.phase = actor + '-select'; s2.turn = actor;
        try { E.chooseFloorCard(s2, o); } catch (e) { continue; }
        const v = postTurnValue(s2, actor, cfg);
        if (v > bestV) { bestV = v; best = s2; }
      }
      if (!best) return null;
      sim = best;
    }
    return sim;
  }

  function cardEV(state, actor, cardId, level, cfg) {
    const deck = state.deck;
    if (deck.length === 0) {
      const sim = simulateCard(state, actor, cardId, null, cfg);
      if (!sim) return -Infinity;
      let v = postTurnValue(sim, actor, cfg);
      if (cfg.threatW > 0) v -= cfg.threatW * opponentThreat(sim, E.other(actor));
      return v;
    }
    const sample = cfg.sample > 0 ? pickSample(deck, Math.min(cfg.sample, deck.length)) : deck;
    let sum = 0, n = 0;
    for (const d of sample) {
      const sim = simulateCard(state, actor, cardId, d, cfg);
      if (!sim) continue;
      let v = postTurnValue(sim, actor, cfg);
      if (cfg.threatW > 0) v -= cfg.threatW * opponentThreat(sim, E.other(actor));
      sum += v; n++;
    }
    return n ? sum / n : -Infinity;
  }

  // ---------- AI 턴 행동 결정 ----------
  function chooseMove(state) {
    const actor = 'ai';
    const level = state.difficulty || '중급';
    const cfg = CFG[level] || CFG['중급'];
    const info = E.legalInfo(state, actor);
    const hand = state.hands[actor];

    if (hand.length === 0) {
      if (info.canBombTurn) return { type: 'bombTurn' };
      return null;
    }

    // 폭탄 패(빈 턴) — 남아 있고 뒤집을 패가 있으면 사용
    if (info.canBombTurn && Math.random() < cfg.bombTurnChance) {
      return { type: 'bombTurn' };
    }
    // 폭탄
    if (info.canBomb.length > 0 && Math.random() < cfg.bombChance) {
      return { type: 'bomb', month: info.canBomb[0] };
    }
    // 흔들기
    if (info.canShake.length > 0 && cfg.shake) {
      // 점수가 아직 낮고 판이 많이 남았으면 유리
      return { type: 'shake', month: info.canShake[0] };
    }

    // 카드 선택
    if (Math.random() < cfg.randPick) {
      return { type: 'card', cardId: hand[Math.floor(Math.random() * hand.length)] };
    }
    let bestId = hand[0], bestV = -Infinity;
    for (const id of hand) {
      let v = cardEV(state, actor, id, level, cfg);
      if (cfg.noise > 0) v += (Math.random() - 0.5) * cfg.noise;
      if (v > bestV) { bestV = v; bestId = id; }
    }
    return { type: 'card', cardId: bestId };
  }

  // ---------- 바닥 2장 중 선택 ----------
  function chooseFloor(state) {
    const actor = 'ai';
    const p = state.pending;
    if (!p) return null;
    const level = state.difficulty || '중급';
    const cfg = CFG[level] || CFG['중급'];
    let bestId = p.options[0], bestV = -Infinity;
    for (const o of p.options) {
      const s2 = E.cloneState(state);
      s2.phase = actor + '-select'; s2.turn = actor;
      try { E.chooseFloorCard(s2, o); } catch (e) { continue; }
      let v = postTurnValue(s2, actor, cfg) + (cfg.noise > 0 ? (Math.random() - 0.5) * cfg.noise * 0.4 : 0);
      if (v > bestV) { bestV = v; bestId = o; }
    }
    return bestId;
  }

  // ---------- 고 / 스톱 ----------
  function estimatePotential(state, who) {
    const hand = state.hands[who];
    const floorCnt = {};
    state.floor.forEach(id => { const m = D.byId[id].month; floorCnt[m] = (floorCnt[m] || 0) + 1; });
    const visible = {};
    [...state.hands.user, ...state.hands.ai, ...state.floor, ...state.captured.user, ...state.captured.ai].forEach(id => {
      const m = D.byId[id].month; visible[m] = (visible[m] || 0) + 1;
    });
    let pot = 0;
    for (const id of hand) {
      const c = D.byId[id];
      const f = floorCnt[c.month] || 0;
      const val = CARD_VALUE[c.kind] || 1;
      if (f >= 1) pot += 0.55 + 0.22 * val;
      if (f === 2) pot += 0.7;
      const unknown = Math.max(0, 4 - (visible[c.month] || 0));
      pot += 0.13 * unknown * val * 0.5;
    }
    const ev = E.evaluate(state, who);
    pot += Math.max(0, ev.piCount - 8) * 0.12;
    pot += (ev.yolkCount || ev.yeolkCount) >= 4 && !ev.godori ? 0.35 : 0;
    return pot;
  }

  function chooseGoStop(state) {
    const who = 'ai';
    const level = state.difficulty || '중급';
    const ev = E.evaluate(state, who);
    const deckLeft = state.deck.length;
    const oppEv = E.evaluate(state, 'user');
    const pot = estimatePotential(state, who);
    const gone = state.goCount[who];

    /* 3점 기준 고/스톱 — 낮은 점수면 더 모을 여지(pot · 남은 더미)를 보고 고, 충분히 쌓였으면 스톱.
       이미 고를 부른 뒤에는 한 단계 더 신중하게 판단한다. */
    if (level === '초급') {
      if (deckLeft <= 4) return 'stop';
      if (ev.basic >= 7) return 'stop';
      if (ev.basic <= 5 && deckLeft > 8 && Math.random() < 0.55) return 'go';
      if (ev.basic <= 6 && pot >= 0.9 && Math.random() < 0.3) return 'go';
      return 'stop';
    }
    if (level === '중급') {
      if (deckLeft <= 4) return 'stop';
      if (ev.basic >= 8) return 'stop';
      if (gone >= 2) return 'stop';
      if (ev.basic <= 5 && deckLeft >= 6 && pot >= 0.7 && Math.random() < 0.7) return 'go';
      if (ev.basic <= 6 && pot >= 1.15 && oppEv.basic < 3 && Math.random() < 0.45) return 'go';
      if (ev.basic <= 4 && deckLeft >= 10 && gone === 0 && Math.random() < 0.6) return 'go';
      return 'stop';
    }
    if (level === '고급') {
      if (deckLeft <= 6) return 'stop';
      if (ev.basic >= 10) return 'stop';
      if (gone >= 3 && ev.basic < 10) return 'stop';
      if (ev.basic <= 5 && pot >= 0.6 && deckLeft >= 10 && Math.random() < 0.85) return 'go';
      if (ev.basic <= 6 && deckLeft >= 8 && Math.random() < 0.7) return 'go';
      if (ev.basic <= 8 && pot >= 1.0 && oppEv.basic < 5 && Math.random() < 0.5) return 'go';
      return 'stop';
    }
    // 프로
    if (deckLeft <= 5) return 'stop';
    if (ev.basic >= 11) return 'stop';
    if (gone >= 3 && ev.basic < 11) return 'stop';
    if (ev.basic <= 6 && deckLeft >= 7 && Math.random() < 0.8) return 'go';
    if (ev.basic <= 7 && pot >= 0.7 && oppEv.basic < 4 && Math.random() < 0.6) return 'go';
    if (ev.basic <= 9 && pot >= 1.15 && Math.random() < 0.45) return 'go';
    return 'stop';
  }

  return { chooseMove, chooseFloor, chooseGoStop, estimatePotential, _CFG: CFG };
});
