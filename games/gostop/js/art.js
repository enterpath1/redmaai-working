/* 레드마 고스톱 · 화투 패 아트
 * - 광(光) 5장 (1·3·8·11·12월): 레드마 고스톱 3D WebP (assets/cards/gwang-{월}.webp)
 * - 나머지 43장 (열끗 9 · 띠 10 · 피 22 · 쌍피 2): Wikimedia Commons Category:SVG Hwatu
 *   정통 한국식 화투 SVG 원본 (assets/cards/hwatu/{카드id}.svg) — CC BY-SA 4.0
 *   출처·라이선스: ATTRIBUTION.txt 참고
 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory(require('./deck.js'));
  else root.GostopArt = factory(root.GostopDeck);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (D) {
  'use strict';

  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const GWANG_SRC = m => 'assets/cards/gwang-' + String(m).padStart(2, '0') + '.webp?v=4';
  const HWATU_SRC = id => 'assets/cards/hwatu/' + id + '.svg';

  // 카드 DOM용 HTML — 광은 3D WebP, 나머지 43장은 정통 화투 SVG 원본 <img>
  function cardHTML(card) {
    if (card.kind === 'gwang') {
      return `<img class="card-img card-img-gwang" src="${GWANG_SRC(card.month)}" alt="${esc(card.name)}" draggable="false" decoding="async">`;
    }
    return `<img class="card-img card-img-hwatu" src="${HWATU_SRC(card.id)}" alt="${esc(card.name)}" draggable="false" decoding="async">`;
  }

  // 카드 뒷면 (레드마 고스톱 자체 디자인 — 光 + 금테)
  function backSVG() {
    return `<svg class="card-svg card-svg-back" viewBox="0 0 240 360" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
<defs>
<linearGradient id="bk-lac" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a81a24"/><stop offset="0.5" stop-color="#6f0c13"/><stop offset="1" stop-color="#360308"/></linearGradient>
<linearGradient id="bk-gld" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbe7ad"/><stop offset="0.5" stop-color="#cf9d43"/><stop offset="1" stop-color="#845c1c"/></linearGradient>
<radialGradient id="bk-in" cx="0.5" cy="0.42" r="0.75"><stop offset="0" stop-color="#8c121b"/><stop offset="1" stop-color="#3c0509"/></radialGradient>
<pattern id="bk-pat" width="26" height="26" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M13 2 L24 13 L13 24 L2 13 Z" fill="none" stroke="#e8b95e" stroke-opacity="0.22" stroke-width="1.2"/><circle cx="13" cy="13" r="2" fill="#e8b95e" fill-opacity="0.25"/></pattern>
<clipPath id="bk-clip"><rect x="10.5" y="10.5" width="219" height="339" rx="10"/></clipPath>
</defs>
<rect x="1.5" y="1.5" width="237" height="357" rx="17" fill="url(#bk-lac)" stroke="#2c0205" stroke-width="1.4"/>
<rect x="7.5" y="7.5" width="225" height="345" rx="12.5" fill="url(#bk-gld)"/>
<rect x="10.5" y="10.5" width="219" height="339" rx="10" fill="url(#bk-in)"/>
<g clip-path="url(#bk-clip)"><rect x="10" y="10" width="220" height="340" fill="url(#bk-pat)"/></g>
<circle cx="120" cy="168" r="60" fill="none" stroke="#e8b95e" stroke-width="2.2" stroke-opacity="0.85"/>
<circle cx="120" cy="168" r="51" fill="none" stroke="#e8b95e" stroke-width="1" stroke-opacity="0.6" stroke-dasharray="3 4"/>
<text x="120" y="186" text-anchor="middle" font-family="'Noto Serif KR','Noto Serif CJK KR','Nanum Myeongjo',serif" font-weight="900" font-size="52" fill="#f3d48a">光</text>
<text x="120" y="252" text-anchor="middle" font-family="'Noto Sans KR','Noto Sans CJK KR',sans-serif" font-weight="800" font-size="13" fill="#f3d48a" letter-spacing="2.5">레드마 고스톱</text>
<path d="M 62 270 L 178 270" stroke="#e8b95e" stroke-width="1.2" stroke-opacity="0.7"/>
<rect x="10.5" y="10.5" width="219" height="339" rx="10" fill="none" stroke="#4a070c" stroke-width="1.2"/>
</svg>`;
  }

  return { cardHTML, backSVG, GWANG_SRC, HWATU_SRC };
});
