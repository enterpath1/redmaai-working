/* 레드마 고스톱 · 정통 화투 48장 덱 정의 (브라우저/Node 공용) */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.GostopDeck = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const TTI_SUB = {
    1: 'hong', 2: 'hong', 3: 'hong',
    4: 'cho', 5: 'cho', 7: 'cho',
    6: 'cheong', 9: 'cheong', 10: 'cheong',
    12: 'bi'
  };
  const TTI_NAME = { hong: '홍단', cheong: '청단', cho: '초단', bi: '비띠' };

  const MONTH_INFO = {
    1: { name: '송학', title: '1월 송학', tone: 'black' },
    2: { name: '매조', title: '2월 매조', tone: 'ivory' },
    3: { name: '벚꽃', title: '3월 벚꽃', tone: 'ivory' },
    4: { name: '흑싸리', title: '4월 흑싸리', tone: 'ivory' },
    5: { name: '난초', title: '5월 난초', tone: 'ivory' },
    6: { name: '모란', title: '6월 모란', tone: 'ivory' },
    7: { name: '홍싸리', title: '7월 홍싸리', tone: 'ivory' },
    8: { name: '공산', title: '8월 공산', tone: 'crimson' },
    9: { name: '국화', title: '9월 국화', tone: 'ivory' },
    10: { name: '단풍', title: '10월 단풍', tone: 'ivory' },
    11: { name: '오동', title: '11월 오동', tone: 'black' },
    12: { name: '비', title: '12월 비', tone: 'navy' }
  };

  // ---- 48장 정의 ----
  const deck = [];
  let uid = 0;
  function add(id, month, kind, extra) {
    const c = Object.assign({
      id, month, kind,
      sub: null, bird: null, name: '', short: ''
    }, extra || {});
    if (!c.name) {
      const mi = MONTH_INFO[month];
      if (kind === 'gwang') c.name = mi.title + ' 광';
      else if (kind === 'yeolk') c.name = c.bird ? (mi.title + ' ' + c.bird) : (mi.title + ' 열끗');
      else if (kind === 'tti') { c.sub = TTI_SUB[month]; c.name = mi.title + ' ' + TTI_NAME[c.sub]; }
      else if (kind === 'pi') c.name = mi.title + ' 피';
      else if (kind === 'dpi') c.name = mi.title + ' 쌍피';
    }
    c.order = uid++;
    deck.push(c);
    return c;
  }

  for (let m = 1; m <= 12; m++) {
    const p2 = 'm' + String(m).padStart(2, '0');
    const gwangMonths = [1, 3, 8, 11, 12];
    if (gwangMonths.includes(m)) add(p2 + '-gwang', m, 'gwang', { short: '광' });

    // 열끗 (2·4·8은 고도리 새)
    if ([2, 4, 5, 6, 7, 8, 9, 10, 12].includes(m)) {
      const bird = { 2: '꾀꼬리', 4: '두견새', 8: '기러기' }[m] || null;
      add(p2 + '-yeolk', m, 'yeolk', { bird, godori: !!bird, short: bird ? '고도리' : '열끗' });
    }

    // 띠 (8월·11월은 띠 없음)
    if (TTI_SUB[m]) add(p2 + '-tti', m, 'tti', { short: TTI_NAME[TTI_SUB[m]] });

    // 피 / 쌍피
    if (m === 11) {
      add(p2 + '-pi-1', m, 'pi', { short: '피' });
      add(p2 + '-pi-2', m, 'pi', { short: '피' });
      add(p2 + '-dpi', m, 'dpi', { short: '쌍피' });
    } else if (m === 12) {
      add(p2 + '-dpi', m, 'dpi', { short: '쌍피' });
    } else {
      add(p2 + '-pi-1', m, 'pi', { short: '피' });
      add(p2 + '-pi-2', m, 'pi', { short: '피' });
    }
  }

  const byId = {};
  deck.forEach(c => { byId[c.id] = c; });

  function piValue(cardId, gukjiniAsPiForOwner) {
    const c = byId[cardId];
    if (c.kind === 'dpi') return 2;
    if (c.kind === 'pi') return 1;
    if (c.id === 'm09-yeolk' && gukjiniAsPiForOwner) return 2;
    return 0;
  }
  function isPiLike(cardId, gukjiniAsPi) {
    const c = byId[cardId];
    return c.kind === 'pi' || c.kind === 'dpi' || (c.id === 'm09-yeolk' && !!gukjiniAsPi);
  }

  return {
    CARDS: deck,
    byId,
    MONTH_INFO,
    TTI_SUB,
    TTI_NAME,
    GOLDORI_MONTHS: [2, 4, 8],
    piValue,
    isPiLike,
    GWANG_IDS: ['m01-gwang', 'm03-gwang', 'm08-gwang', 'm11-gwang', 'm12-gwang']
  };
});
