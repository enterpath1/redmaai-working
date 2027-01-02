/* ============================================================
   레드마컵 경마 · 고정 30두 · 고정 30기수 DB (미리보기)
   - 30두 경주마: 한국어 이름 · 고유 마번 풀 · 각질(선행/선입/추입)
     · 5각 능력치(초반/뒷심/기수궁합/최근 폼/지구력) · 모색 · 실크 · 조교사
   - 30명 기수: 고유 이름 · 승률 · 복승률 · 각질 스타일
   - 경주마다 30두·30기수 중 랜덤 10두(1~10번)를 1:1 매칭해 출주
   ============================================================ */
window.REDMA_CUP_DATA = {
  meta: {
    title: '레드마컵 경마',
    round: 1,                 /* 제{round}회 레드마컵 경마대회 — 오프닝 타이틀 카드 */
    totalRaces: 10,
    raceIntervalMinutes: 5,
    startRed: 100000,          /* v65: 3게임 통일 레드 정책 — 전원 100,000 레드 시작 (구 1,000,000) */
    schedule: '금·토·일 경마 종료 후 · 5분 × 10경주',
    awards: [
      { rank: 1, text: '다음 경마일 4경주 무료픽' },
      { rank: 2, text: '다음 경마일 2경주 무료픽' },
      { rank: 3, text: '다음 경마일 1경주 무료픽' }
    ],
    awardNote: '운영진이 문자로 시상을 안내드립니다'
  },

  /* 30두 — 각질 10두씩 (선행 10 · 선입 10 · 추입 10) */
  horses: [
    { id: 'h01', name: '하늘의왕자', style: '선행', numPool: [1, 2], coat: '#3A2110', silk: { body: '#C8102E', sleeve: '#FFD166', cap: '#FFD166' }, trainer: '김성호', stats: { early: 91, kick: 70, chem: 78, form: 84, stamina: 80 } },
    { id: 'h02', name: '새벽바람', style: '선입', numPool: [1, 3], coat: '#6B2F12', silk: { body: '#1D4ED8', sleeve: '#FFFFFF', cap: '#1D4ED8' }, trainer: '박재원', stats: { early: 76, kick: 81, chem: 84, form: 78, stamina: 82 } },
    { id: 'h03', name: '번개의제왕', style: '추입', numPool: [1, 4], coat: '#CFC6B6', silk: { body: '#047857', sleeve: '#FFD166', cap: '#047857' }, trainer: '이두환', stats: { early: 62, kick: 90, chem: 72, form: 80, stamina: 86 } },
    { id: 'h04', name: '은빛날개', style: '선행', numPool: [1, 5], coat: '#28170D', silk: { body: '#7C3AED', sleeve: '#FDE68A', cap: '#7C3AED' }, trainer: '최영광', stats: { early: 86, kick: 68, chem: 82, form: 72, stamina: 84 } },
    { id: 'h05', name: '강철심장', style: '선입', numPool: [1, 6], coat: '#472712', silk: { body: '#EA580C', sleeve: '#1E293B', cap: '#EA580C' }, trainer: '정만수', stats: { early: 73, kick: 78, chem: 80, form: 86, stamina: 74 } },
    { id: 'h06', name: '불타는태풍', style: '선행', numPool: [1, 7], coat: '#0E0C0B', silk: { body: '#0E7490', sleeve: '#FFFFFF', cap: '#0E7490' }, trainer: '강태윤', stats: { early: 94, kick: 62, chem: 70, form: 66, stamina: 78 } },
    { id: 'h07', name: '바람의아들', style: '추입', numPool: [1, 8], coat: '#161310', silk: { body: '#BE185D', sleeve: '#FCE7F3', cap: '#BE185D' }, trainer: '조병철', stats: { early: 58, kick: 86, chem: 75, form: 62, stamina: 80 } },
    { id: 'h08', name: '질풍', style: '선행', numPool: [1, 9], coat: '#7A3414', silk: { body: '#374151', sleeve: '#F59E0B', cap: '#374151' }, trainer: '윤상협', stats: { early: 82, kick: 74, chem: 76, form: 80, stamina: 72 } },
    { id: 'h09', name: '푸른번개', style: '추입', numPool: [1, 10], coat: '#CFC6B6', silk: { body: '#CA8A04', sleeve: '#1E293B', cap: '#CA8A04' }, trainer: '서재호', stats: { early: 55, kick: 92, chem: 78, form: 74, stamina: 88 } },
    { id: 'h10', name: '황금질주', style: '선입', numPool: [2, 3], coat: '#24140C', silk: { body: '#0F766E', sleeve: '#FDE68A', cap: '#0F766E' }, trainer: '문기범', stats: { early: 78, kick: 76, chem: 73, form: 70, stamina: 76 } },
    { id: 'h11', name: '흑룡', style: '선행', numPool: [2, 4], coat: '#3A2110', silk: { body: '#B91C1C', sleeve: '#FFFFFF', cap: '#B91C1C' }, trainer: '한상우', stats: { early: 88, kick: 66, chem: 80, form: 68, stamina: 82 } },
    { id: 'h12', name: '천둥소리', style: '추입', numPool: [2, 5], coat: '#6C6C6A', silk: { body: '#1E40AF', sleeve: '#FDE68A', cap: '#1E40AF' }, trainer: '권혁준', stats: { early: 60, kick: 84, chem: 82, form: 76, stamina: 78 } },
    { id: 'h13', name: '비룡승천', style: '선입', numPool: [2, 6], coat: '#6B2F12', silk: { body: '#15803D', sleeve: '#FFFFFF', cap: '#15803D' }, trainer: '임동혁', stats: { early: 70, kick: 80, chem: 86, form: 82, stamina: 76 } },
    { id: 'h14', name: '백두', style: '선입', numPool: [2, 7], coat: '#40200F', silk: { body: '#6D28D9', sleeve: '#FDE68A', cap: '#6D28D9' }, trainer: '노승민', stats: { early: 74, kick: 72, chem: 66, form: 64, stamina: 70 } },
    { id: 'h15', name: '태양의질주', style: '추입', numPool: [2, 8], coat: '#7A3414', silk: { body: '#C2410C', sleeve: '#FFFFFF', cap: '#C2410C' }, trainer: '백종현', stats: { early: 52, kick: 88, chem: 70, form: 72, stamina: 84 } },
    { id: 'h16', name: '번개', style: '선행', numPool: [2, 9], coat: '#0E0C0B', silk: { body: '#0369A1', sleeve: '#FDE68A', cap: '#0369A1' }, trainer: '송재일', stats: { early: 84, kick: 70, chem: 74, form: 76, stamina: 78 } },
    { id: 'h17', name: '붉은태양', style: '추입', numPool: [2, 10], coat: '#CFC6B6', silk: { body: '#9D174D', sleeve: '#FFFFFF', cap: '#9D174D' }, trainer: '안성민', stats: { early: 64, kick: 82, chem: 68, form: 80, stamina: 82 } },
    { id: 'h18', name: '청룡', style: '선행', numPool: [3, 4], coat: '#6B2F12', silk: { body: '#111827', sleeve: '#F59E0B', cap: '#111827' }, trainer: '유광민', stats: { early: 90, kick: 64, chem: 72, form: 60, stamina: 76 } },
    { id: 'h19', name: '은하의별빛', style: '선입', numPool: [3, 5], coat: '#7E7C78', silk: { body: '#A16207', sleeve: '#FFFFFF', cap: '#A16207' }, trainer: '전용태', stats: { early: 72, kick: 78, chem: 84, form: 78, stamina: 72 } },
    { id: 'h20', name: '황금의전설', style: '추입', numPool: [3, 6], coat: '#472712', silk: { body: '#115E59', sleeve: '#FDE68A', cap: '#115E59' }, trainer: '홍석원', stats: { early: 56, kick: 80, chem: 76, form: 68, stamina: 74 } },
    { id: 'h21', name: '하늘폭풍', style: '선입', numPool: [3, 7], coat: '#24140C', silk: { body: '#C8102E', sleeve: '#1E293B', cap: '#C8102E' }, trainer: '고승현', stats: { early: 80, kick: 74, chem: 78, form: 72, stamina: 80 } },
    { id: 'h22', name: '천둥의심장', style: '선행', numPool: [3, 8], coat: '#3A2110', silk: { body: '#1D4ED8', sleeve: '#FDE68A', cap: '#1D4ED8' }, trainer: '배준영', stats: { early: 85, kick: 68, chem: 68, form: 70, stamina: 74 } },
    { id: 'h23', name: '새벽의전설', style: '추입', numPool: [3, 9], coat: '#7A3414', silk: { body: '#047857', sleeve: '#FCE7F3', cap: '#047857' }, trainer: '양정모', stats: { early: 54, kick: 86, chem: 80, form: 82, stamina: 80 } },
    { id: 'h24', name: '천마', style: '선입', numPool: [3, 10], coat: '#161310', silk: { body: '#7C3AED', sleeve: '#FFFFFF', cap: '#7C3AED' }, trainer: '심현우', stats: { early: 76, kick: 82, chem: 80, form: 84, stamina: 78 } },
    { id: 'h25', name: '폭풍의날개', style: '선행', numPool: [4, 5], coat: '#40200F', silk: { body: '#EA580C', sleeve: '#FDE68A', cap: '#EA580C' }, trainer: '하동진', stats: { early: 92, kick: 60, chem: 66, form: 58, stamina: 72 } },
    { id: 'h26', name: '대지울림', style: '추입', numPool: [4, 6], coat: '#6C6C6A', silk: { body: '#0E7490', sleeve: '#FDE68A', cap: '#0E7490' }, trainer: '표승민', stats: { early: 50, kick: 84, chem: 72, form: 64, stamina: 78 } },
    { id: 'h27', name: '돌풍', style: '선입', numPool: [4, 7], coat: '#472712', silk: { body: '#BE185D', sleeve: '#FFFFFF', cap: '#BE185D' }, trainer: '오기환', stats: { early: 68, kick: 76, chem: 74, form: 66, stamina: 72 } },
    { id: 'h28', name: '태양', style: '추입', numPool: [4, 8], coat: '#CFC6B6', silk: { body: '#374151', sleeve: '#FCE7F3', cap: '#374151' }, trainer: '주영택', stats: { early: 48, kick: 78, chem: 70, form: 60, stamina: 70 } },
    { id: 'h29', name: '적토', style: '선행', numPool: [5, 6], coat: '#161310', silk: { body: '#CA8A04', sleeve: '#1E293B', cap: '#CA8A04' }, trainer: '민경훈', stats: { early: 86, kick: 72, chem: 78, form: 88, stamina: 76 } },
    { id: 'h30', name: '은하', style: '선입', numPool: [5, 7], coat: '#6B2F12', silk: { body: '#0F766E', sleeve: '#FFFFFF', cap: '#0F766E' }, trainer: '진성태', stats: { early: 70, kick: 74, chem: 72, form: 68, stamina: 68 } }
  ],

  /* 30명 기수 — 승률·복승률(%) · 각질 스타일 */
  jockeys: [
    { name: '김도윤', winRate: 22.8, quinellaRate: 42.1, style: '선행' },
    { name: '이준혁', winRate: 20.4, quinellaRate: 39.6, style: '선입' },
    { name: '박서준', winRate: 18.9, quinellaRate: 37.2, style: '추입' },
    { name: '최민우', winRate: 17.6, quinellaRate: 35.8, style: '선행' },
    { name: '정하늘', winRate: 16.2, quinellaRate: 33.4, style: '선입' },
    { name: '강지훈', winRate: 15.8, quinellaRate: 32.9, style: '추입' },
    { name: '조현석', winRate: 15.1, quinellaRate: 31.7, style: '선행' },
    { name: '윤태양', winRate: 14.6, quinellaRate: 30.8, style: '선입' },
    { name: '서동현', winRate: 14.2, quinellaRate: 30.1, style: '선행' },
    { name: '문지호', winRate: 13.8, quinellaRate: 29.4, style: '추입' },
    { name: '한승우', winRate: 13.4, quinellaRate: 28.9, style: '선입' },
    { name: '권민재', winRate: 13.0, quinellaRate: 28.2, style: '선행' },
    { name: '임재현', winRate: 12.6, quinellaRate: 27.5, style: '추입' },
    { name: '노시윤', winRate: 12.2, quinellaRate: 26.8, style: '선입' },
    { name: '백승민', winRate: 11.8, quinellaRate: 26.1, style: '선행' },
    { name: '송민재', winRate: 11.5, quinellaRate: 25.4, style: '선입' },
    { name: '안도현', winRate: 11.2, quinellaRate: 24.9, style: '추입' },
    { name: '유재현', winRate: 10.9, quinellaRate: 24.2, style: '선행' },
    { name: '전우성', winRate: 10.6, quinellaRate: 23.7, style: '선입' },
    { name: '홍성민', winRate: 10.2, quinellaRate: 23.1, style: '추입' },
    { name: '고건우', winRate: 9.9, quinellaRate: 22.6, style: '선행' },
    { name: '배창현', winRate: 9.6, quinellaRate: 22.1, style: '선입' },
    { name: '양지원', winRate: 9.3, quinellaRate: 21.6, style: '추입' },
    { name: '심재훈', winRate: 9.0, quinellaRate: 21.0, style: '선행' },
    { name: '하민수', winRate: 8.8, quinellaRate: 20.4, style: '선입' },
    { name: '표동혁', winRate: 8.5, quinellaRate: 19.9, style: '추입' },
    { name: '오세민', winRate: 8.3, quinellaRate: 19.4, style: '선행' },
    { name: '주연우', winRate: 8.1, quinellaRate: 18.9, style: '선입' },
    { name: '민준호', winRate: 7.9, quinellaRate: 18.4, style: '추입' },
    { name: '진하람', winRate: 7.6, quinellaRate: 17.8, style: '선입' }
  ],

  /* 리더보드 미리보기용 샘플 참가자 (봇) — 화면에 '미리보기' 표기 */
  bots: [
    { name: '게이트장인', style: 'favorite' },
    { name: '퀀트요정', style: 'value' },
    { name: '막판한방', style: 'closer' },
    { name: '선행러버', style: 'front' },
    { name: '복승사냥꾼', style: 'quinella' },
    { name: '레드부자', style: 'favorite' },
    { name: '데이터광', style: 'value' },
    { name: '한강바람', style: 'wild' }
  ],

  user: { name: '박태승' },

  betTypes: {
    win: { label: '단승', picks: 1, desc: '1착 마번 1두' },
    quinella: { label: '복승', picks: 2, desc: '1·2착 2두 (순서 무관)' },
    exacta: { label: '쌍승', picks: 2, desc: '1·2착 2두 (순서 일치)' }
  }
};
