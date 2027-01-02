/* ============================================================
   레드마 슬롯 (REDMA SLOT) — 4×4 · 10 LINES · 가상 레드 전용
   · 확률·배당은 engine.js (표준형 · 16칸 독립 가중 추첨)
   · 연출: 1~5단계 에스컬레이션 예고(결과 등급에 정확히 매핑 — 헛티저 0%)
   · 당첨 이펙트: 일반(딩동팡) · 중급(사이버 폭죽) · 고급(레이저 빔) · 잭팟(풀 연출)
   ============================================================ */
(function () {
  'use strict';
  var Engine = window.RedmaSlotEngine;
  var $ = function (id) { return document.getElementById(id); };
  function fmt(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  /* ---------------- 환경 ---------------- */
  var params;
  try { params = new URLSearchParams(location.search); } catch (e) { params = { get: function () { return null; } }; }
  /* v42 — 멀티 4분할 초슬림 임베드(embed=multi 또는 multi=1)도 embed 모드로 취급. 허브 embed=1 · 단독 접속은 그대로 */
  var EMBED_RAW = params.get('embed');
  var EMBED_MULTI = EMBED_RAW === 'multi' || params.get('multi') === '1';
  var EMBED = EMBED_RAW === '1' || EMBED_MULTI;
  /* v51 — 단일 통합 지갑(멀티): embed=multi 인 칸은 마스터 잔액 소유자가 아니다 (부모 multi.html 이 유일 소유) */
  var WALLET_MASTER = EMBED_MULTI;
  /* v32 — 2호기 포세이돈 / v33 — 3호기 야인시대: ?theme=poseidon|yain 하나로 테마 전환(engine.js·1~5단계 예시 음악·배율 로직 100% 공유) */
  /* v35 — 4호기 카지노 로열: ?theme=casino 추가 (1~3호기 코드 경로 100% 불변) */
  var MACHINE = (params.get('theme') === 'poseidon') ? 'poseidon' : (params.get('theme') === 'yain' ? 'yain' : (params.get('theme') === 'casino' ? 'casino' : 'redma'));
  var IS_POSEIDON = MACHINE === 'poseidon';
  var IS_YAIN = MACHINE === 'yain';
  var IS_CASINO = MACHINE === 'casino';
  var IS_THEMED = IS_POSEIDON || IS_YAIN || IS_CASINO;
  var ICON_DIR = IS_POSEIDON ? 'icons-poseidon/' : (IS_YAIN ? 'icons-yain/' : (IS_CASINO ? 'icons-casino/' : 'icons/'));
  var FORCE_MUTE = params.get('mute') === '1';   /* v32 멀티 슬롯: 2호기 기본 음소거 */
  function MT(s) {
    s = String(s);
    if (IS_POSEIDON) return s.replace(/레드마/g, '포세이돈').replace(/REDMA/g, 'POSEIDON');
    if (IS_YAIN) return s.replace(/레드마/g, '김두한').replace(/REDMA/g, 'KIM DU-HAN').replace(/백마 4매치/g, '시라소니 4매치');
    if (IS_CASINO) return s.replace(/레드마/g, '카지노 로열').replace(/REDMA/g, 'CASINO ROYAL');
    return s;
  }
  /* 2호기 포세이돈 · 3호기 야인시대 8종 심볼 이름 — Engine.NAMES/EN 배열을 그 자리에서 교체해 배당표·당첨 메시지가 자동 치환된다(engine.js 파일은 그대로 공유) */
  (function () {
    if (!IS_POSEIDON && !IS_YAIN && !IS_CASINO) return;
    var KN, KNE;
    if (IS_POSEIDON) {
      KN = ['진주 조개', '고대 닻', '에메랄드 불가사리', '소라 뿔나팔', '심해 보물상자', '해마 왕관', '황금 삼지창', '포세이돈 WILD'];
      KNE = ['PEARL SHELL', 'SEA ANCHOR', 'EMERALD STARFISH', 'CONCH HORN', 'SUNKEN TREASURE', 'ROYAL SEAHORSE', 'GOLDEN TRIDENT', 'POSEIDON WILD'];
    } else if (IS_CASINO) {
      /* v35 카지노 로열 — 엔진 슬롯 인덱스 그대로(배율·가중치 100% 동일): 0 VIP 카드 · 1 턱시도 보우타이 · 2 VIP 칩 케이스 · 3 마티니 · 4 크롬 피스톨 · 5 스켈레톤 시계 · 6 슈퍼카 · 7 WILD 건배럴 */
      KN = ['블랙 VIP 카드 & 스페이드 에이스', '턱시도 보우타이 & 다이아 커프링크스', 'VIP 티타늄 포커 칩 케이스', '드라이 마티니 & 셰이커', '크롬 피스톨', '스위스 스켈레톤 명품 시계', '실버 그랜드 투어러 슈퍼카', 'WILD 건배럴 골드 메달리온'];
      KNE = ['BLACK VIP CARD & SPADE ACE', 'TUXEDO BOW TIE & DIAMOND CUFFLINKS', 'VIP TITANIUM CHIP CASE', 'DRY MARTINI & SHAKER', 'CHROME PISTOL', 'SKELETON SWISS WATCH', 'SILVER GRAND TOURER SUPERCAR', 'WILD GUN BARREL GOLD MEDAL'];
    } else {
      /* v33 야인시대 — 엔진 슬롯 인덱스 그대로(배율·가중치 100% 동일): 0 일본 병사 · 1 신상사 · 2 쌍칼 · 3 구마적 · 4 하야시 · 5 이정재 · 6 시라소니 · 7 김두한 WILD */
      KN = ['일본 병사', '신상사', '쌍칼', '구마적', '하야시', '이정재', '시라소니', '김두한 WILD'];
      KNE = ['JAPANESE SOLDIER', 'SANG-SA', 'SSANG-KAL', 'KUMAJEOK', 'HAYASHI', 'LEE JUNG-JAE', 'SIRASONI', 'KIM DU-HAN WILD'];
    }
    for (var i = 0; i < Engine.NAMES.length; i++) { Engine.NAMES[i] = KN[i]; Engine.EN[i] = KNE[i]; }
  })();
  var START_BALANCE = 100000;   /* v48: 시작 잔액·무료 충전 최대 1,000,000 → 100,000 (10만 레드) */
  /* v52 — 3게임 통일 레드 정책(바카라 v22 · 레드마컵 v65와 동일 UX): 리필 버튼은 항상 클릭 가능(disabled 금지)
     · 보유 레드 >= 500 → 잔액 변경 0 + 안내 토스트
     · 보유 레드 < 500 (0~499) → 정확히 100,000 레드로 충전 + 완료 토스트 */
  var REFILL_MIN_BALANCE = 500;
  var REFILL_GUARD_MSG = '보유 레드가 500 미만일 때 리필할 수 있어요';
  var REFILL_DONE_MSG = '100,000 레드로 리필됐어요!';
  var BET = Engine.BET;                 /* 1스핀 500 레드 (v47) */
  var LS_BAL = 'redma_slot_balance_v2';   /* v48: 10만 통일 — 구 v1 잔액(100만 기본값) 폐기, 새 버전 100,000에서 시작 */
  var LS_SOUND = 'redma_slot_sound_v1';
  var LS_THEME = 'redma_slot_theme_v1';
  var SYMS = Engine.SYMBOLS;

  /* ★ 테스트 체험 모드 (스위치 한 줄) — true: v16 6코스 테스트 사이클 / false: 실제 운영(순수 확률 + 네트워크 200판 게이트) */
  var TEST_DEMO_CYCLE = false;   /* v27: 정식 운영 모드 ON — 테스트 코스 배지 숨김 + 순수 확률 플레이 전환 */
  /* 실제 운영 예고 단계 지속(hold) — 한 단계 색은 최소 10판 ~ 최대 20판(매번 랜덤) 유지 (TEST_DEMO_CYCLE=false 경로 전용) */
  var STAGE_HOLD_MIN = 10;
  var STAGE_HOLD_MAX = 20;
  /* v44 — 정식 운영(TEST_DEMO_CYCLE=false)에서도 1·2단계 예시 사다리가 자연스럽게 뜬다 (지루하지 않게)
     · 결과 등급에 정확히 매칭되는 판에서만 점등(헛티저 0%) — 잡힌 결과의 planTeaser 등급을 그대로 사용
     · 예시 종료(꽝·보너스·홀드 만료) 뒤 REAL_STAGE_GAP_MIN~MAX 판을 쉬고 다음 1단계 진입 → 실측 평균 19.9스핀 간격(목표 15~25)
     · 자연 예고 상한은 2단계 — 3단계 이상·5단계 잭팟은 기존처럼 레드마 WILD×4 연출 때만 (희소)
     · 예시가 꽝으로 끝날 때 '예시 스톱 보너스'는 가끔만 지급 (1단계 10% · 2단계 2%) — 매번 지급하면 RTP가 폭주한다 */
  var REAL_STAGE_MAX = 2;
  var REAL_STAGE_GAP_MIN = 5;
  var REAL_STAGE_GAP_MAX = 14;
  var REAL_STAGE_BONUS_PCT = { 1: 10, 2: 2 };
  /* v16 — 테스트 6코스 사이클: 코스 1~5 = 1~5단계 꽝(예시 스톱 보너스) · 코스 6 = 5단계 올 레드마 잭팟 → 다시 코스 1로 무한 순환
     · 0단계 시작 대기 2~3판 · 각 단계 유지(hold) 3~4판 — 6코스를 짧고 경쾌하게 반복 */
  var DEMO_COURSE_COUNT = 6;
  var DEMO_COURSE_LABELS = ['', '1단계 꽝', '2단계 꽝', '3단계 꽝', '4단계 꽝', '5단계 꽝', '5단계 잭팟'];
  var DEMO_LEAD_MIN = 2, DEMO_LEAD_MAX = 3;
  var DEMO_HOLD_MIN = 3, DEMO_HOLD_MAX = 4;
  /* 1단계(빨강) 예고 문턱 — v47: 1스핀 500·배당 ×0.5 스케일 (구 2,400 → 1,200). 1,200~1,749 = 1단계 · ≥ 1,750 = 2단계 */
  var STAGE_1_MIN = 1200;               /* v47: 2,400 → 1,200 (×0.5) */
  /* v12: 올 레드마(16칸 전부 WILD) 잭팟 — 10라인 모두 WILD×4 = 3,000,000 레드 (v47: ×0.5) */
  var ALL_WILD_GRID = [7,7,7,7, 7,7,7,7, 7,7,7,7, 7,7,7,7];
  /* v12: 2·3·4열 1칸 슬립 위치(행 0~3) — 열마다 서로 달라야 함 (2열 0행 · 3열 3행 · 4열 2행) */
  var JACKPOT_SLIP_ROWS = { 1: 0, 2: 3, 3: 2 };
  var JACKPOT_SLIP_SYMS = { 1: 6, 2: 4, 3: 5 };
  var JACKPOT_FEVER_MS = 15000;      /* 잭팟 완성 직후 약 15초 축제 분할 지급 */
  var JACKPOT_FEVER_ROUNDS = 9;      /* 15초 동안 9판으로 나눠 차곡차곡 지급 */
  var STAGE_BONUS_ROUNDS = 3;        /* 1~4단계 예시 스톱(꽝) 시 단계 보너스 분할 판수 */
  /* v15 — 1단계(🔴 빨강) 꽝 전용: A안 축하 음악 단독 재생 + '1단계 보너스 지급중..' 3판 분할 지급 (2~4단계는 기존 그대로) */
  var STAGE1_BONUS_FILE = 'audio/stage1-bonus-fanfare.mp3';  /* A안 — 7.97초 · -14.0 LUFS · 0.00ms 즉시 시작 */
  var STAGE1_BONUS_GAIN = 0.26;                              /* unity — -14 LUFS 마스터 그대로, 천장 리미터(-4dB) 통과 */
  /* v15 3단계 D안 — 전환 끊김 0 (1·2·3단계 공통): 해당 단계 BGM을 hold 시점부터 0.26초 equal-power 페이드아웃,
     팡파레는 hold 시점 −0.14초부터 0.22초 equal-power fade-in → 겹침 0.22초 크로스페이드, 빈틈 0.00초 */
  var STAGE_FAN_HOLD_SEC = 0.26;                            /* BGM 페이드아웃(초) — hold 시작 → 완전 정지 */
  var STAGE_FAN_CROSS_SEC = 0.22;                           /* 팡파레 equal-power 크로스페이드(fade-in 길이, 초) */
  var STAGE_FAN_CROSS_LEAD = 0.14;                          /* hold 시점보다 0.14초 앞서 팡파레 fade-in 시작 */
  var STAGE1_BGM_STOP_FADE = STAGE_FAN_HOLD_SEC;            /* 1·2·3단계 공통 BGM 페이드아웃(초) — 이전 이름 유지 */
  var STAGE1_BONUS_BEATS = [2200, 4350, 6550];               /* A안 실측 강박(ms, 파일 0초 기준) — 2.20 · 4.35 · 6.55(최종 히트) */
  var STAGE1_BONUS_LEAD = 900;                              /* 스핀 시작 → 4열 착지·카운트업 완료까지 실측 ≈ 0.9초 */
  var STAGE1_BONUS_CODA = 1500;                             /* 3/3판 완료(6.55초 최종 히트) 뒤 여운 — 8.05초에 0단계 복귀 */
  var STAGE1_BONUS_LABEL = '1단계 보너스 지급중..';           /* v15 문구 — 배너 큰 제목·승리바 큰 줄 정확히 이 문구 */
  /* v15 — 2단계(🟠 주황) 꽝 전용: 1단계 A안 패턴 그대로 확장 (A안 8.80초 · -14.0 LUFS · 0.00ms 즉시 시작 · 6.42초 최종 히트) */
  var STAGE2_BONUS_FILE = 'audio/stage2-bonus-fanfare.mp3';
  var STAGE2_BONUS_GAIN = 0.26;                              /* unity — -14 LUFS 마스터 그대로, 천장 리미터(-4dB) 통과 */
  var STAGE2_BONUS_BEATS = [2175, 4315, 6420];              /* A안 실측 강박(ms, 파일 0초 기준) — 2.175 · 4.315 · 6.42(최종 히트) */
  var STAGE2_BONUS_LEAD = 900;                              /* 스핀 시작 → 4열 착지·카운트업 완료까지 실측 ≈ 0.9초 */
  var STAGE2_BONUS_CODA = 2450;                             /* 6.42초 최종 히트 + 2.45초 = 8.87초 — 8.80초 자연 마무리 직후 0단계 복귀 */
  var STAGE2_BONUS_LABEL = '2단계 보너스 지급중..';           /* 문구 — 배너 큰 제목·승리바 큰 줄 정확히 이 문구 */
  /* v15 — 3단계(🟡 노랑) 꽝 전용: D안(148 BPM · 9.00초 · -14.0 LUFS · 강박 2.20·4.40·6.60초) — 1·2단계 패턴 그대로 + 0.22초 크로스페이드 · 50만 레드(v47) · 실버 레드마 동전 */
  var STAGE3_BONUS_FILE = 'audio/stage3-bonus-fanfare.mp3';
  var STAGE3_BONUS_GAIN = 0.26;                              /* 1·2단계와 동일 게인 (BGM 0.20과 균일) */
  var STAGE3_BONUS_BEATS = [2200, 4400, 6600];              /* D안 강박(ms, 팡파레 파일 0초 기준) */
  var STAGE3_BONUS_LEAD = 900;                              /* 스핀 시작 → 4열 착지·카운트업 완료까지 ≈ 0.9초 */
  var STAGE3_BONUS_CODA = 2400;                             /* 6.60초 최종 히트 + 2.40초 = 9.00초 — 파일 자연 마무리와 정확히 일치 → 0단계 복귀 */
  var STAGE3_BONUS_LABEL = '3단계 보너스 지급중..';           /* 문구 — 배너 큰 제목·승리바 큰 줄 정확히 이 문구 */
  /* v15 — 4단계(🟢 초록) 꽝 전용: B안(156 BPM · 9.20초 · -14.0 LUFS · 강박 2.20·4.40·6.60초) — 3단계 D안 패턴 그대로 + 0.22초 크로스페이드 · 150만 레드(v47) · 실버 레드마 동전 */
  var STAGE4_BONUS_FILE = 'audio/stage4-bonus-fanfare.mp3';
  var STAGE4_BONUS_GAIN = 0.26;                              /* 1·2·3단계와 동일 게인 (BGM 0.20과 균일) */
  var STAGE4_BONUS_BEATS = [2200, 4400, 6600];              /* B안 강박(ms, 팡파레 파일 0초 기준) */
  var STAGE4_BONUS_LEAD = 900;                              /* 스핀 시작 → 4열 착지·카운트업 완료까지 ≈ 0.9초 */
  var STAGE4_BONUS_CODA = 2600;                             /* 6.60초 최종 히트 + 2.60초 = 9.20초 — 파일 자연 마무리와 정확히 일치 → 0단계 복귀 */
  var STAGE4_BONUS_LABEL = '4단계 보너스 지급중..';           /* 문구 — 배너 큰 제목·승리바 큰 줄 정확히 이 문구 */
  /* v15 — 5단계(🔵 파랑) 꽝 전용: C안(반전 강박 비트 · 15.00초 · -14.0 LUFS · 강박 3.80·7.60·11.40초) — 4단계 패턴 그대로 + 0.22초 크로스페이드 · 200만 레드(v47) · 실버 레드마 동전 + 350° 회전 빔 */
  var STAGE5_BONUS_FILE = 'audio/stage5-bonus-fanfare.mp3';
  var STAGE5_BONUS_GAIN = 0.26;                              /* 1~4단계와 동일 게인 (BGM 0.20과 균일) */
  var STAGE5_BONUS_BEATS = [3800, 7600, 11400];             /* C안 강박(ms, 팡파레 파일 0초 기준) */
  var STAGE5_BONUS_LEAD = 1000;                             /* 스핀 시작 → 4열 착지·카운트업 완료까지 ≈ 1.0초 */
  var STAGE5_BONUS_CODA = 3600;                             /* 11.40초 최종 히트 + 3.60초 = 15.00초 — 파일 자연 마무리와 정확히 일치 → 0단계 복귀 */
  var STAGE5_BONUS_LABEL = '5단계 보너스 지급중..';           /* 문구 — 배너 큰 제목·승리바 큰 줄 정확히 이 문구 */
  /* v15 — 단계별 스톱 보너스 지급 총액 — v47: ×0.5 (1단계 5,000 · 2단계 50,000 · 3단계 50만 · 4단계 150만 · 5단계 200만) — 3판 분할 합계 = total 정확 일치 */
  var STAGE_BONUS_TOTAL = { 1: 5000, 2: 50000, 3: 500000, 4: 1500000, 5: 2000000 };
  /* v15: 5단계 꽝(예시 스톱 보너스) 중에만 true — 5단계 실버 동전 판정 (잭팟은 false → 황금 동전) */
  var bonusMode = false;
  /* v15 — 꽝 전용 축하 음악 단계 설정 (1단계 A안 확정 · 2단계 A안 확정 · 3단계 D안 확정 · 4단계 B안 확정) */
  var STAGE_FANFARE = {
    1: { file: STAGE1_BONUS_FILE, gain: STAGE1_BONUS_GAIN, beats: STAGE1_BONUS_BEATS, lead: STAGE1_BONUS_LEAD, coda: STAGE1_BONUS_CODA, label: STAGE1_BONUS_LABEL, total: STAGE_BONUS_TOTAL[1], tag: 'stage1-fanfare' },
    2: { file: STAGE2_BONUS_FILE, gain: STAGE2_BONUS_GAIN, beats: STAGE2_BONUS_BEATS, lead: STAGE2_BONUS_LEAD, coda: STAGE2_BONUS_CODA, label: STAGE2_BONUS_LABEL, total: STAGE_BONUS_TOTAL[2], tag: 'stage2-fanfare' },
    3: { file: STAGE3_BONUS_FILE, gain: STAGE3_BONUS_GAIN, beats: STAGE3_BONUS_BEATS, lead: STAGE3_BONUS_LEAD, coda: STAGE3_BONUS_CODA, label: STAGE3_BONUS_LABEL, total: STAGE_BONUS_TOTAL[3], tag: 'stage3-fanfare' },
    4: { file: STAGE4_BONUS_FILE, gain: STAGE4_BONUS_GAIN, beats: STAGE4_BONUS_BEATS, lead: STAGE4_BONUS_LEAD, coda: STAGE4_BONUS_CODA, label: STAGE4_BONUS_LABEL, total: STAGE_BONUS_TOTAL[4], tag: 'stage4-fanfare' },
    5: { file: STAGE5_BONUS_FILE, gain: STAGE5_BONUS_GAIN, beats: STAGE5_BONUS_BEATS, lead: STAGE5_BONUS_LEAD, coda: STAGE5_BONUS_CODA, label: STAGE5_BONUS_LABEL, total: STAGE_BONUS_TOTAL[5], tag: 'stage5-fanfare' }
  };
  /* v13: 단계별 확정 BGM MP3 — 1단계(빨강) ↔ 2단계(주황) 파일 교체!
     · 1단계(🔴 빨강) = audio/stage2-orange.mp3 ("쓰리, 투, 원!" 출발 카운트다운)
     · 2단계(🟠 주황) = audio/stage1-red.mp3
     · AudioBufferSourceNode(decodeAudioData) 무한 루프 — 파일 꼬리 페이드아웃/무음(2~5초)은 아래 loopEnd로 잘라낸다 */
  var STAGE_BGM_FILES = {
    1: 'audio/stage2-orange.mp3',
    2: 'audio/stage1-red.mp3',
    3: 'audio/stage3-yellow.mp3',
    4: 'audio/stage4-green.mp3',
    5: 'audio/stage5-blue.mp3'
  };
  /* v13: 루프 구간(초, 원본 MP3 기준) — silencedetect·0.1s RMS 실측 경계
     stage2-orange(새 1단계) 0.0~28.3 · stage1-red(새 2단계) 0.0~45.0 · yellow 0.0~27.45 · green 0.0~36.7 · blue 0.85~48.3 */
  var STAGE_BGM_LOOP = {
    1: { start: 0.0, end: 28.3 },
    2: { start: 0.0, end: 45.0 },
    3: { start: 0.0, end: 27.45 },
    4: { start: 0.0, end: 36.7 },
    5: { start: 0.85, end: 48.3 }
  };
  /* v13: 올 레드마 2·3·4열 1칸 슬립 타이밍(기본 ms · T()로 ×1.5) — 실측 starts 840/1410/1980ms · slipPause 1500/1725/1950ms · nudge 630ms
     → snap ≈ 3.60 / 4.34 / 5.07s · 16칸 완성 ≈ 5.1s — 현장 미세 조정은 이 상수만 바꾸면 된다 */
  /* v15(3D빔) — 1칸 슬립 대폭 연장: 어긋난 1칸이 여러 바퀴 고속 → 중속 → 초긴장 슬로우 → '찰칵' 레드마로 맞는다
     2열 ~3,800ms(5바퀴) → 3열 ~5,000ms(7바퀴) → 4열 ~6,400ms(9바퀴) = 합계 ~15초 빌드업 (1바퀴 = 심볼 8개) */
  var SLIP_START_MS = [560];                     /* 첫 슬립(2열) 착지 시작 오프셋(×T) */
  var SLIP_SPIN_MS = [3800, 5000, 6400];         /* 2·3·4열 1칸 슬립 회전 총 시간(ms, 실측 목표값 그대로) */
  var SLIP_TURNS = [5, 7, 9];                    /* 2·3·4열 회전 바퀴 수 (1바퀴 = 8심볼) */
  var SLIP_LAND_MS = 420;                        /* 어긋난 1칸 릴이 먼저 멈추는 낙하 시간(×T) */
  var SLIP_GAP_MS = 160;                         /* 앞 열 '찰칵' → 다음 열 착지 시작 간격 */
  var SLIP_TICK_MS = { from: 320, to: 90 };      /* 슬립 회전 중 미니 클롭/하트 틱 주기(점점 빨라짐) */
  var SLIP_DUCK_MUL = 0.75;                      /* 슬립 대기 중 BGM 덕킹 */
  /* 단계 진입 대본 그리드 — 1~4단계는 각 단계 진입 판, 5는 올 레드마 잭팟 판 */
  var DEMO_GRIDS = {
    1: [6,3,2,1, 4,0,7,3, 2,2,2,2, 1,7,4,5], /* 1단계 · 안장 4매치 3,400 + 세로 3매치 60 = 3,460 */
    2: [6,3,2,1, 4,0,7,3, 2,5,0,6, 3,3,3,3], /* 2단계 · 당근 4매치 3,600 */
    3: [6,3,2,1, 4,0,7,3, 2,5,0,6, 5,5,5,5], /* 3단계 · 골드 실크 4매치 18,400 */
    4: [6,6,6,6, 4,0,7,3, 2,5,0,6, 1,7,4,5], /* 4단계 · 챔피언 백마 4매치 90,000 */
    5: ALL_WILD_GRID                           /* 5단계 · 올 레드마 16칸 잭팟 3,000,000 (v47) */
  };
  /* v16 — 꽝(예시 스톱) 판 안전망 그리드: 당첨 0줄 + 앞 3열 리치 0 (자연 꽝 추첨이 400번 모두 빗나갈 때만 사용) */
  var DEMO_LOSE_GRID = [3,4,2,0, 0,0,2,2, 1,3,5,4, 7,5,4,3];
  /* v24 — 1단계 예시 진입 전용 '레드마 4개' 트리거 그리드 (앞 3열 레드마 3개 → 마지막 4열 리치 롱 스핀 후 4번째 레드마 착지!) */
  var REDMA4_ENTRY_GRIDS = [
    [0,3,2,1,  7,7,7,7,  4,5,0,3,  2,1,6,4], /* 가로 2줄 (1행) WILD×4 */
    [3,0,1,4,  2,4,5,0,  7,7,7,7,  1,5,2,6]  /* 가로 3줄 (2행) WILD×4 */
  ];
  var redma4Pick = 0;

  /* ---------------- DOM ---------------- */
  var app = $('app'), reelsEl = $('reels'), monitorEl = $('monitor'), moodCv = $('moodLight');
  var demoBadge = $('demoBadge'), demoCourseEl = $('demoCourse'), demoStepEl = $('demoStep'), demoTotalEl = $('demoTotal'), demoHoldEl = $('demoHold');
  var linesSvg = $('linesSvg'), balanceEl = $('balance'), winbarEl = $('winbar'), wbIco = $('wbIco'), wbMain = $('wbMain'), wbSub = $('wbSub');
  var spinBtn = $('btnSpin'), spinLabel = $('spinLabel');
  var btnAuto10 = $('btnAuto10'), btnAuto50 = $('btnAuto50'), btnRecharge = $('btnRecharge');
  var btnSound = $('btnSound'), sndIco = $('sndIco'), sndTxt = $('sndTxt'), btnTheme = $('btnTheme');
  var themeIco = $('themeIco'), themeTxt = $('themeTxt'), btnInfo = $('btnInfo');
  var btnBack = $('btnBack');
  var msndDot = $('msndDot');   /* v42 — embed=multi 전용: 칸 제목 옆 소리 포커스 아이콘 */
  var stageChip = $('stageChip'), stageStep = $('stageStep'), stageName = $('stageName'), finalBadge = $('finalBadge');
  var stageDemoNoteEl = $('stageDemoNote'), stageDemoTextEl = $('stageDemoText');
  var entryBannerEl = $('entryBanner');
  var entryBannerTimer = null;
  var entryFanfareBuf = null;
  var entryFanfareLoading = false;
  var entryFanfarePlayedAt = 0;
  function loadEntryFanfare() {
    if (entryFanfareBuf || entryFanfareLoading || !ctx) return;
    entryFanfareLoading = true;
    fetch('audio/entry-fanfare.mp3?v=22')
      .then(function (r) { return r.ok ? r.arrayBuffer() : null; })
      .then(function (ab) { return ab ? ctx.decodeAudioData(ab) : null; })
      .then(function (buf) { if (buf) entryFanfareBuf = buf; })
      .catch(function () {})
      .finally(function () { entryFanfareLoading = false; });
  }
  function triggerEntryCelebration() {
    var now = performance.now();
    if (now - entryFanfarePlayedAt < 1800) return;
    entryFanfarePlayedAt = now;
    if (entryBannerEl) {
      entryBannerEl.hidden = false;
      entryBannerEl.classList.remove('show');
      void entryBannerEl.offsetWidth;
      entryBannerEl.classList.add('show');
      if (entryBannerTimer) clearTimeout(entryBannerTimer);
      entryBannerTimer = setTimeout(function () {
        entryBannerEl.classList.remove('show');
        entryBannerEl.hidden = true;
        entryBannerTimer = null;
      }, 3050);
    }
    if (!state.sound) return;
    try {
      ensureAudio();
      loadEntryFanfare();
      if (entryFanfareBuf && ctx) {
        var src = ctx.createBufferSource();
        src.buffer = entryFanfareBuf;
        var g = ctx.createGain();
        g.gain.value = 0.36;
        src.connect(g);
        g.connect(masterGain || ctx.destination);
        src.start(0);
      } else {
        var a = new Audio('audio/entry-fanfare.mp3?v=22');
        a.volume = 0.45;
        a.play().catch(function () {});
      }
    } catch (e) {}
  }
  /* v32 — 머신별 독립 잭팟 풀·최근 당첨 키 (대기 창 GRAND JACKPOT 합산은 이 키들을 그대로 읽는다) */
  var LS_LAST_JP = IS_POSEIDON ? 'redmaslot_last_jackpot_poseidon_v1' : (IS_YAIN ? 'redmaslot_last_jackpot_yain_v1' : (IS_CASINO ? 'redmaslot_last_jackpot_casino_v1' : 'redmaslot_last_jackpot_v1'));
  var LS_JP_POOL = IS_POSEIDON ? 'redmaslot_jp_pool_poseidon_v1' : (IS_YAIN ? 'redmaslot_jp_pool_yain_v1' : (IS_CASINO ? 'redmaslot_jp_pool_casino_v1' : 'redmaslot_jp_pool_v1'));
  var JP_POOL_MAX = 3000000;  /* v47: ×0.5 (6,000,000 → 3,000,000) */
  var JP_POOL_STEP = 15000;   /* v47: ×0.5 — 200판 × 15,000 = 3,000,000 (유저 화면엔 판수 비노출 · 숫자만 실시간 상승) */
  var jpAmtEl = $('jpAmt');
  var jpWinnerEl = $('jpWinner'), jpWinnerTextEl = $('jpWinnerText');
  var jpPoolVal = (function () {
    try {
      var raw = localStorage.getItem(LS_JP_POOL);
      if (raw !== null) {
        var n = parseInt(raw, 10);
        if (isFinite(n) && n >= 0 && n <= JP_POOL_MAX) return n;
      }
    } catch (e) {}
    return JP_POOL_MAX;
  })();
  function renderJpPool() {
    /* v33: JACKPOT 전광판 총 금액 뒤에 '레드' 단위 표시 (숫자 바로 옆에 작은 단위 — 높이·줄바꿈 불변) */
    if (jpAmtEl) jpAmtEl.innerHTML = fmt(jpPoolVal) + '<span class="jp-unit">레드</span>';
  }
  function addJpPool(delta) {
    jpPoolVal = Math.min(JP_POOL_MAX, Math.max(0, jpPoolVal + (delta || JP_POOL_STEP)));
    try { localStorage.setItem(LS_JP_POOL, String(jpPoolVal)); } catch (e) {}
    renderJpPool();
  }
  function resetJpPoolToZero() {
    jpPoolVal = 0;
    try { localStorage.setItem(LS_JP_POOL, '0'); } catch (e) {}
    renderJpPool();
  }
  renderJpPool();
  function getFullPlayerNick() {
    try {
      var u = new URLSearchParams(location.search).get('nick');
      if (u && u.trim()) return u.trim();
    } catch (e) {}
    try {
      var keys = ['redma_nickname', 'redmaai_nickname', 'nickname', 'user_nickname', 'rg_nickname'];
      for (var i = 0; i < keys.length; i++) {
        var v = localStorage.getItem(keys[i]);
        if (v && v.trim()) return v.trim();
      }
    } catch (e) {}
    return '플레이어';
  }
  function renderLastJackpot() {
    if (!jpWinnerTextEl) return;
    var rec = null;
    try { rec = JSON.parse(localStorage.getItem(LS_LAST_JP) || 'null'); } catch (e) { rec = null; }
    if (rec && rec.nick && rec.amount) {
      jpWinnerTextEl.textContent = '최근 당첨 ' + rec.nick + ' · ' + fmt(rec.amount) + (rec.time ? ' (' + rec.time + ')' : '');
      if (jpWinnerEl) jpWinnerEl.classList.add('has-win');
    } else {
      jpWinnerTextEl.textContent = '최근 당첨 기록 없음';
      if (jpWinnerEl) jpWinnerEl.classList.remove('has-win');
    }
  }
  function recordLastJackpot(amount) {
    var now = new Date();
    var hh = String(now.getHours()).padStart(2, '0');
    var mm = String(now.getMinutes()).padStart(2, '0');
    var rec = { nick: getFullPlayerNick(), amount: Math.round(amount), time: hh + ':' + mm, at: now.toISOString() };
    try { localStorage.setItem(LS_LAST_JP, JSON.stringify(rec)); } catch (e) {}
    renderLastJackpot();
    resetJpPoolToZero();   /* v21: 잭팟 당첨 완료 즉시 전광판 0부터 다시 시작! */
  }
  renderLastJackpot();
  var celebrateEl = $('celebrate'), cbKicker = $('cbKicker'), cbTitle = $('cbTitle'), cbAmount = $('cbAmount');
  var payModal = $('payModal'), payClose = $('payClose'), payBody = $('payBody');
  var toastEl = $('toast'), flashEl = $('flash');
  var metaTheme = $('metaTheme');
  var feverBanner = $('feverBanner'), feverKicker = $('feverKicker'), feverTitle = $('feverTitle'), feverAccum = $('feverAccum'), feverSub = $('feverSub'), feverBar = $('feverBar');

  /* ---------------- 상태 ---------------- */
  var state = {
    balance: START_BALANCE,
    sound: true,
    busy: false,
    spinning: false,
    auto: 0, autoTotal: 0,
    lastWin: 0
  };
  try {
    /* v51 — 멀티(embed=multi)에선 localStorage[LS_BAL] 직접 읽기 0: 부모(multi.html)의 rg-wallet-sync 로만 받는다 */
    if (!WALLET_MASTER) {
      var sb = parseInt(localStorage.getItem(LS_BAL), 10);
      if (isFinite(sb) && sb >= 0) state.balance = sb;
    }
    if (localStorage.getItem(LS_SOUND) === '0') state.sound = false;
  } catch (e) {}
  if (FORCE_MUTE) state.sound = false;   /* v32 멀티 슬롯: 2호기 기본 음소거(저장값은 건드리지 않음) */

  var rng = Engine.makeRng();
  var reelEls = [], stripEls = [], pitch = 0;
  var lastResult = null, forcedGrid = null, demoStep = 1, demoCourse = 1;   /* v16 테스트 6코스: 현재 코스(1~6) · 다음 스핀 번호(1~demoPlan.total) */
  var running = false;
  var autoTimer = null, celebrateTimer = null, toastTimer = null;
  var tickTimer = null;

  function curTheme() { return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark'; }
  function persistBalance() { if (WALLET_MASTER) return; try { localStorage.setItem(LS_BAL, String(state.balance)); } catch (e) {} }

  /* ============================================================
     v51 — 단일 통합 지갑(Single Master Wallet) 프로토콜 (embed=multi 전용)
     · 마스터 잔액(multi.html) 이 유일한 진실 공급원 — iframe 은 localStorage[LS_BAL] 쓰기 0
     · 베팅 차감(-500) · 당첨금(+win) · 단계 보너스(+bonus) · 무료 충전(recharge) 모두
       parent.postMessage({ type: 'rg-wallet-delta', id, delta, reason }) 로 요청
     · 부모가 원자적으로 처리 → 모든 iframe 에 { type: 'rg-wallet-sync', balance } 브로드캐스트
       (요청한 iframe 에는 ackId 가 붙어 도착 → 그 시점에 요청 Promise 가 풀린다)
     · 잔액 부족 거절은 { type: 'rg-wallet-reject', ackId, balance }
     ============================================================ */
  var walletSeq = 0, walletPending = {}, walletSynced = false, walletSyncCount = 0;
  var walletStats = { spins: 0, bets: 0, wins: 0, charges: 0 };
  function walletPost(msg) {
    try { if (window.parent && window.parent !== window) window.parent.postMessage(msg, '*'); } catch (e) {}
  }
  function walletHello() {
    if (!WALLET_MASTER) return;
    walletPost({ source: 'redgame-redmaslot', type: 'rg-wallet-hello', machine: MACHINE });
  }
  function walletDelta(delta, reason) {
    delta = Math.round(Number(delta) || 0);
    if (!WALLET_MASTER) return Promise.resolve({ ok: true, balance: state.balance, local: true });
    return new Promise(function (resolve) {
      var id = MACHINE + '-' + (++walletSeq);
      walletPending[id] = resolve;
      walletPost({ source: 'redgame-redmaslot', type: 'rg-wallet-delta', id: id, machine: MACHINE, delta: delta, reason: reason || '' });
    });
  }
  function applyWalletBalance(balance) {
    var b = Math.round(Number(balance));
    if (!isFinite(b) || b < 0) return;
    state.balance = b;
    walletSynced = true;
    balanceEl.textContent = fmt(b);
    try { updateActions(); } catch (e) {}
  }
  function onWalletSync(d) {
    if (!d || typeof d.balance === 'undefined') return;
    walletSyncCount++;
    applyWalletBalance(d.balance);
    if (d.ackId && walletPending[d.ackId]) {
      var done = walletPending[d.ackId]; delete walletPending[d.ackId];
      done({ ok: true, balance: state.balance });
    }
  }
  function onWalletReject(d) {
    if (!d) return;
    if (typeof d.balance !== 'undefined') applyWalletBalance(d.balance);
    if (d.ackId && walletPending[d.ackId]) {
      var done = walletPending[d.ackId]; delete walletPending[d.ackId];
      done({ ok: false, balance: state.balance, reason: d.reason || '' });
    }
  }

  /* ============================================================
     사운드 (Web Audio 합성 — 외부 파일 0)
     ============================================================ */
  var AC = null, noiseBuf = null;
  var audioRecoverCount = 0, audioRecoverLast = '', audioRecovering = false;
  var audioWatchdog = null, bgmStallWatch = null;
  var audioGuideEl = null, audioGuideShown = false, guideShowTimer = null;
  var gestureRetryTimer = null, stallProbeTimer = null;

  /* ============================================================
     오디오 v11 — interrupted에서 close() 금지 · 강제 복구 · 안내 배지
     · interrupted = OS 오디오 포커스 일시 강탈 → 절대 close()/폐기하지 않고 브라우저 자동 재개를 기다린다
     · closed 일 때만 새 AudioContext를 만든다
     · 소리 ON인데 컨텍스트가 멈춰 있으면 "🔇 탭하여 소리 켜기" 배지를 띄운다(탭 = 즉시 복귀)
     ============================================================ */

  /* "🔇 탭하여 소리 켜기" 안내 배지 — 소리 ON인데 AudioContext가 interrupted/suspended/closed로 멈춘 경우에만 표시.
     resume 직후의 짧은 suspended 상태로 깜빡이지 않도록 0.8초 이상 이어질 때만 띄운다. */
  function updateAudioGuide(hideNow) {
    if (!audioGuideEl) audioGuideEl = $('audioGuide');
    if (!audioGuideEl) return;
    var want = hideNow ? false : (state.sound && !!AC && AC.state !== 'running' && !document.hidden);
    if (!want) {
      if (guideShowTimer) { clearTimeout(guideShowTimer); guideShowTimer = null; }
      if (audioGuideShown) { audioGuideShown = false; audioGuideEl.setAttribute('hidden', ''); }
      return;
    }
    if (audioGuideShown || guideShowTimer) return;
    guideShowTimer = setTimeout(function () {
      guideShowTimer = null;
      if (!(state.sound && !!AC && AC.state !== 'running' && !document.hidden)) return;
      audioGuideShown = true;
      audioGuideEl.removeAttribute('hidden');
    }, 800);
  }
  function bindAudioGuide() {
    if (!audioGuideEl) audioGuideEl = $('audioGuide');
    if (!audioGuideEl || audioGuideEl.__v11bound) return;
    audioGuideEl.__v11bound = true;
    audioGuideEl.addEventListener('click', function (ev) {
      try { ev.preventDefault(); ev.stopPropagation(); } catch (e) {}
      wakeAudio();
      updateAudioGuide(true);          /* 탭 즉시 숨김 — 복구가 안 되면 250ms 뒤·watchdog이 다시 띄운다 */
    });
  }

  function attachACWatch(c) {
    if (!c || !c.addEventListener) return;
    var onState = function () {
      try {
        if (c !== AC) return;
        /* v11: interrupted는 close하지 않고 자동 재개를 기다린다. closed일 때만 새 컨텍스트로 복구. */
        if (c.state === 'closed') { recoverAudioContext('statechange:closed'); return; }
        if (c.state === 'running') { resetBgmStall(); scheduleStallProbe(); }
        updateAudioGuide();
      } catch (e) {}
    };
    try { c.__redmaSlotWatch = onState; c.addEventListener('statechange', onState); } catch (e) {}
  }
  function makeAC() {
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    var c;
    try { c = new Ctx(); } catch (e) { return null; }
    AC = c;
    noiseBuf = null;                        /* 새 컨텍스트에서 다시 생성 */
    resetMixGraph();                        /* v13: 단일 그래프(리미터·최종 Analyser·효과음 버스)도 새 컨텍스트에 다시 연결 */
    resetBgmStall();
    attachACWatch(c);
    return c;
  }
  /* 같은 컨텍스트에 resume()만 시도 — InvalidStateError가 나도 closed일 때만 새로 만들고 interrupted는 닫지 않는다 */
  function tryResumeAC(c, reason) {
    if (!c) return;
    try {
      var pr = c.resume();
      if (pr && pr.catch) pr.catch(function (err) {
        if (err && err.name === 'InvalidStateError' && c === AC && c.state === 'closed') {
          setTimeout(function () { if (state.sound && AC === c) recoverAudioContext('resume-invalid'); }, 60);
        }
      });
    } catch (e) {
      if (e && e.name === 'InvalidStateError' && c === AC && c.state === 'closed') {
        setTimeout(function () { if (state.sound && AC === c) recoverAudioContext('resume-throw'); }, 60);
      }
    }
  }
  /* v11 컨텍스트 회복 원칙
     · interrupted → 절대 close()/폐기하지 않고 resume() 시도 + 자동 재개 대기
     · suspended   → 같은 컨텍스트에 resume()만 시도
     · closed      → 죽은 컨텍스트만 버리고 새 컨텍스트를 만들어 BGM 스트립·마스터 게인·효과음 버스를 다시 연결
     · running     → 할 일 없음 (BGM 정체는 checkBgmStall이 따로 본다) */
  function recoverAudioContext(reason) {
    if (!state.sound) return null;
    if (AC && AC.state === 'interrupted') {
      audioRecoverLast = 'interrupted-wait:' + String(reason || '');
      tryResumeAC(AC, reason);
      updateAudioGuide();
      return AC;
    }
    if (AC && AC.state === 'suspended') {
      tryResumeAC(AC, reason);
      updateAudioGuide();
      return AC;
    }
    if (AC && AC.state === 'running') { updateAudioGuide(); return AC; }
    if (audioRecovering) return AC;
    audioRecovering = true;
    try {
      var dead = AC;
      AC = null;
      noiseBuf = null;
      resetMixGraph();
      resetBgmStall();
      if (dead) {
        try { if (dead.__redmaSlotWatch) dead.removeEventListener('statechange', dead.__redmaSlotWatch); } catch (e) {}
        try { dead.__redmaSlotWatch = null; } catch (e) {}
        /* 여기까지 오는 컨텍스트는 closed 뿐 — close()는 부르지 않는다(interrupted는 위에서 이미 반환) */
      }
      var c = makeAC();
      if (!c) { updateAudioGuide(); return null; }
      audioRecoverCount++; audioRecoverLast = String(reason || 'manual');
      try { Bgm.rebind(c); } catch (e) {}
      if (c.state !== 'running') tryResumeAC(c, reason);
      updateAudioGuide();
      return c;
    } finally {
      setTimeout(function () { audioRecovering = false; }, 80);
    }
  }
  function ac() {
    if (!state.sound) return null;
    if (!AC) makeAC();
    else if (AC.state === 'closed') recoverAudioContext('ac-closed');
    else if (AC.state !== 'running') tryResumeAC(AC, 'ac-' + AC.state);   /* interrupted는 close 없이 resume만 */
    if (!AC) return null;
    updateAudioGuide();
    return AC;
  }
  var stallSilentAt = 0, stallLastRms = 0, bgmStallRestarts = 0, bgmStallLog = [];
  var STALL_RMS_EPS = 0.0008, STALL_SILENT_MS = 600, STALL_MIN_GAP_MS = 1200;
  var bgmRebindAt = 0, bgmRebindCount = 0;

  /* ============================================================
     v13 — 단일 오디오 그래프 (모든 소리가 한 곳으로)
       BGM(0단계 합성 스트립 · 1~5단계 MP3 루프) → master(VOL 0.20) → bgmDuck(1.0 ↔ 0.60/0.75) ─┐
       SFX 합성 → sfxBus(0.40) ──────────────────────────────────────────────────────────────────┼→ mixSum
       샘플(말울음·팡파레) AudioBufferSourceNode → gain(0.30~0.40) ─────────────────────────────────┘
       mixSum → 천장 제한 전용 DynamicsCompressor(threshold -4 · knee 0 · ratio 20 · attack 0.003 · release 0.08)
              → out(1.0) → AnalyserNode(최종단 RMS·피크) → destination
     · WaveShaper·과압축 없음 — 리미터는 천장(0 dBFS) 넘침만 막는다
     ============================================================ */
  var LIMITER_CFG = { threshold: -4, knee: 0, ratio: 20, attack: 0.003, release: 0.08 };
  var sfxBusNode = null, sfxBusCtx = null;
  var SFX_MASTER_GAIN = 0.40;
  var mixCtx = null, mixSum = null, limNode = null, mixOut = null, anaNode = null;
  function resetMixGraph() { mixCtx = null; mixSum = null; limNode = null; mixOut = null; anaNode = null; sfxBusNode = null; sfxBusCtx = null; }
  function audioMix(c) {
    if (!c) return null;
    if (mixCtx === c && mixSum) return mixSum;
    var sum = c.createGain(); sum.gain.value = 1;
    var lim = c.createDynamicsCompressor();
    try {
      lim.threshold.value = LIMITER_CFG.threshold; lim.knee.value = LIMITER_CFG.knee; lim.ratio.value = LIMITER_CFG.ratio;
      lim.attack.value = LIMITER_CFG.attack; lim.release.value = LIMITER_CFG.release;
    } catch (e) {}
    var out = c.createGain(); out.gain.value = 1;
    var ana = c.createAnalyser(); ana.fftSize = 2048; ana.smoothingTimeConstant = 0;
    sum.connect(lim); lim.connect(out); out.connect(ana); ana.connect(c.destination);
    mixCtx = c; mixSum = sum; limNode = lim; mixOut = out; anaNode = ana;
    return sum;
  }
  function finalAnalyser() {
    if (!AC) return null;
    if (mixCtx !== AC || !anaNode) audioMix(AC);
    return anaNode;
  }
  /* 최종단(리미터·출력 뒤) AnalyserNode의 시간영역 RMS·피크·클리핑 샘플 수 */
  function finalMeter() {
    var a = (AC && mixCtx === AC) ? anaNode : null;
    if (!a) return { rms: 0, peak: 0, clip: 0 };
    var arr = a.__rmBuf || (a.__rmBuf = new Float32Array(a.fftSize));
    try { a.getFloatTimeDomainData(arr); } catch (e) { return { rms: 0, peak: 0, clip: 0 }; }
    var s = 0, pk = 0, clip = 0;
    for (var i = 0; i < arr.length; i++) {
      var x = arr[i]; s += x * x;
      var ax = x < 0 ? -x : x;
      if (ax > pk) pk = ax;
      if (ax >= 0.999) clip++;
    }
    return { rms: Math.sqrt(s / arr.length), peak: pk, clip: clip };
  }
  /* 검증용 — 효과음 버스(sfxBus) 탭: 잔효과음 게이트가 실제로 0출력인지 직접 잰다(출력 경로 무영향) */
  var sfxProbeA = null, sfxProbeCtx = null;
  function sfxBusMeter() {
    var c = AC;
    if (!c || c.state === 'closed' || sfxBusCtx !== c || !sfxBusNode) return null;
    if (!sfxProbeA || sfxProbeCtx !== c) {
      try {
        sfxProbeA = c.createAnalyser(); sfxProbeA.fftSize = 2048; sfxProbeA.smoothingTimeConstant = 0;
        sfxBusNode.connect(sfxProbeA); sfxProbeCtx = c;
      } catch (e) { return null; }
    }
    var arr = sfxProbeA.__rmBuf || (sfxProbeA.__rmBuf = new Float32Array(sfxProbeA.fftSize));
    try { sfxProbeA.getFloatTimeDomainData(arr); } catch (e) { return null; }
    var s = 0, pk = 0;
    for (var i = 0; i < arr.length; i++) { var x = arr[i]; s += x * x; var ax = x < 0 ? -x : x; if (ax > pk) pk = ax; }
    return { rms: +Math.sqrt(s / arr.length).toFixed(6), peak: +pk.toFixed(5) };
  }

  /* equal-power 페이드 (사인/코사인 제곱 커브) — setStage 크로스페이드·소스 페이드용 */
  function eqFade(param, c, from, to, sec, when) {
    try {
      var dur = Math.max(0.01, Number(sec) || 0.01);
      var t0 = Math.max(c.currentTime, when == null ? c.currentTime : Number(when) || 0);
      var n = Math.max(16, Math.round(dur * 120));
      var arr = new Float32Array(n);
      for (var i = 0; i < n; i++) {
        var th = (i / (n - 1)) * Math.PI / 2;
        var v = from * Math.cos(th) * Math.cos(th) + to * Math.sin(th) * Math.sin(th);
        arr[i] = Math.max(0.0001, v);
      }
      try { if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(t0); else param.cancelScheduledValues(t0); } catch (e0) {}
      try { param.setValueCurveAtTime(arr, t0, dur); }
      catch (e2) {
        try {
          param.cancelScheduledValues(t0);
          param.setValueAtTime(Math.max(0.0001, from), t0);
          param.linearRampToValueAtTime(Math.max(0.0001, to), t0 + dur);
        } catch (e3) {}
      }
    } catch (e) {}
  }

  function resetBgmStall() { stallSilentAt = 0; stallLastRms = 0; }
  /* v13 워치독 — 엘리먼트 시계(currentTime)가 아니라 최종단 AnalyserNode RMS 기준.
     active인데 0.6초 이상 무음이면: ① ctx가 running이 아니면 resume
     ② running인데도 무음이면 현재 오프셋으로 BGM 소스를 자동 재시작(+콘솔 로그) */
  function checkBgmStall() {
    if (!state.sound || !AC || AC.state !== 'running' || document.hidden) { resetBgmStall(); return false; }
    var bs = null;
    try { bs = Bgm.status(); } catch (e) {}
    if (!bs || !bs.active) { resetBgmStall(); return false; }
    var now = (window.performance && performance.now) ? performance.now() : Date.now();
    var fm = finalMeter();
    stallLastRms = fm.rms;
    if (fm.rms > STALL_RMS_EPS) { stallSilentAt = 0; return false; }
    if (stallSilentAt <= 0) { stallSilentAt = now; return false; }
    var silentMs = now - stallSilentAt;
    if (silentMs < STALL_SILENT_MS) return false;
    if (now - bgmRebindAt < STALL_MIN_GAP_MS) return false;
    bgmRebindAt = now; bgmRebindCount++; bgmStallRestarts++;
    audioRecoverLast = 'silent-restart:' + Math.round(silentMs) + 'ms';
    stallSilentAt = now;
    var info = { t: Math.round(now), silentMs: Math.round(silentMs), rms: +fm.rms.toFixed(6), stage: bs.stage, media: !!bs.media };
    bgmStallLog.push(info);
    if (bgmStallLog.length > 60) bgmStallLog.shift();
    try { console.warn('[redmaslot] audio watchdog — active인데 ' + info.silentMs + 'ms 무음 (stage ' + bs.stage + ', rms ' + info.rms + ') → ' + (bs.media ? '현재 오프셋으로 BGM 소스 재시작' : 'AudioContext resume/합성 재가동')); } catch (e) {}
    if (AC.state !== 'running') { tryResumeAC(AC, 'watchdog-silent'); return true; }
    try { Bgm.recover('silent-' + info.silentMs + 'ms'); } catch (e) {}
    return true;
  }
  function scheduleStallProbe() {
    if (stallProbeTimer) clearTimeout(stallProbeTimer);
    stallProbeTimer = setTimeout(function () { stallProbeTimer = null; checkBgmStall(); }, 1200);
  }
  /* 소리 ON 상태에서만 2.5초마다 확인 — v11:
     interrupted → close 금지·대기(안내 버튼만) · suspended → resume() · closed → 새 컨텍스트 복구
     running인데 최종단 RMS가 0.6초 이상 무음 → checkBgmStall (0.25초 폴링) */
  function ensureAudioWatchdog() {
    if (audioWatchdog) return;
    audioWatchdog = setInterval(function () {
      if (!state.sound) { updateAudioGuide(); return; }
      if (!AC) { updateAudioGuide(); return; }
      var st = AC.state;
      if (st === 'closed') { recoverAudioContext('watchdog:closed'); updateAudioGuide(); return; }
      if (st === 'interrupted') { updateAudioGuide(); return; }      /* 자동 재개 대기 — 닫지 않는다 */
      if (st !== 'running') { tryResumeAC(AC, 'watchdog:' + st); updateAudioGuide(); return; }
      checkBgmStall();
      updateAudioGuide();
    }, 2500);
    if (!bgmStallWatch) bgmStallWatch = setInterval(function () { checkBgmStall(); }, 250);
  }
  /* 사용자 제스처(클릭·터치·키) — v11: '이미 돌고 있으면 조기 return'을 없앴다.
     무조건 resume() + Bgm.start() 확인, 250ms 뒤에도 running이 아니면 recoverAudioContext('gesture')를 강제 실행
     → 한 번 탭하면 반드시 복귀한다. */
  function wakeAudio() {
    if (!state.sound) { updateAudioGuide(); return; }
    var c = ac();
    if (c) {
      if (c.state !== 'running') tryResumeAC(c, 'gesture');
      Bgm.start();                       /* active면 목표 게인으로 페이드 복원, 멈춰 있으면 시작 */
      Bgm.prime();                       /* v13: 현재 단계 MP3 디코드 + 나머지 한 곡씩 lazy 디코드(캐시) */
      if (c.state === 'running') { resetBgmStall(); checkBgmStall(); }
    }
    if (gestureRetryTimer) { clearTimeout(gestureRetryTimer); gestureRetryTimer = null; }
    gestureRetryTimer = setTimeout(function () {
      gestureRetryTimer = null;
      if (!state.sound) { updateAudioGuide(); return; }
      if (AC && AC.state === 'running') { Bgm.start(); checkBgmStall(); updateAudioGuide(); return; }
      var rc = recoverAudioContext('gesture');       /* closed → 새 컨텍스트 · interrupted → close 없이 resume 재시도 */
      if (rc && rc.state === 'running') { Bgm.start(); resetBgmStall(); checkBgmStall(); }
      updateAudioGuide();
    }, 250);
  }
  window.addEventListener('pointerdown', wakeAudio, { passive: true });
  window.addEventListener('touchstart', wakeAudio, { passive: true });
  window.addEventListener('click', wakeAudio, true);
  window.addEventListener('keydown', wakeAudio, true);

  /* 탭 복귀(pageshow·focus·visibilitychange) — 컨텍스트 상태 확인·보강 (v11) */
  function auditAudioOnReturn(reason) {
    if (!state.sound) { updateAudioGuide(); return; }
    if (!AC) return;                        /* 아직 시작 전 — 다음 제스처가 시작한다 */
    if (AC.state === 'closed') { recoverAudioContext(reason); return; }
    if (AC.state !== 'running') tryResumeAC(AC, reason);
    var bs = null;
    try { bs = Bgm.status(); } catch (e) {}
    if (bs && !document.hidden && (!bs.active || bs.playing < 0)) Bgm.start();   /* 복귀 시 BGM이 멈춰 있으면 재시작 */
    checkBgmStall();
    updateAudioGuide();
  }
  window.addEventListener('pageshow', function () { auditAudioOnReturn('pageshow'); });
  window.addEventListener('focus', function () { auditAudioOnReturn('focus'); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) auditAudioOnReturn('visibilitychange'); });

  function sfxOut(c) {
    if (sfxBusCtx === c && sfxBusNode) return sfxBusNode;
    var bus = c.createGain();
    bus.gain.value = SFX_MASTER_GAIN;
    bus.connect(audioMix(c));
    sfxBusCtx = c; sfxBusNode = bus;
    return bus;
  }

  /* exponentialRamp 안전 가드 — 0 이하·NaN 값, 과거 시각, 잘못된 노드는 조용히 무시한다 */
  function eRamp(param, value, time, ctx) {
    try {
      var v = Number(value);
      if (!isFinite(v) || v <= 0) v = 0.0001;
      var t = Number(time);
      if (!isFinite(t)) return;
      var now = ctx && isFinite(ctx.currentTime) ? ctx.currentTime : 0;
      if (t < now) t = now;
      param.exponentialRampToValueAtTime(v, t);
    } catch (e) {}
  }
  function safeT0(c, when) {
    var t = c.currentTime + (Number(when) || 0);
    if (!isFinite(t) || t < c.currentTime) t = c.currentTime;
    return t;
  }

  /* ============================================================
     v14 B안 — 1~5단계 예시 음악이 흐르는 동안 '잔효과음' 완전 무음
     · activeStage >= 1 (1~5단계 MP3 음악 재생 중): 잔당첨(winLow)·릴 정지(thud/stop/click)·리치
       (reach/reachHit/reachLand/heart/drone)·말발굽(gallop/clop)·단계 진입음(stageSfx)·슬립 틱·UI 클릭 등
       일반 SFX는 소리를 아예 만들지 않는다(0 / 조기 차단).
     · 예외 — 결정적 효과음(B안): BIG WIN · MEGA WIN · JACKPOT · 올 레드마 잭팟(팡파레·말울음·팡파레 샘플)만
       runDecisive() 안에서 통과한다. (천장 리미터 threshold -4dB는 그대로)
     · activeStage === 0 (0단계 평시, 예시 음악 없음): 기존과 동일하게 모든 SFX 정상 재생
     ============================================================ */
  var decisiveDepth = 0;
  var SFX_GATE = { on: true, blocked: 0, passed: 0, decisivePassed: 0, decisiveCalls: 0, lateDropped: 0, byName: {}, lastBlocked: '', log: [], decisiveLog: [] };
  function stageMusicOn() { return activeStage >= 1; }
  /* 잔효과음이면 true(차단). 결정적 효과음(runDecisive 안)이나 0단계면 false(통과) */
  function sfxBlock(name) {
    if (!SFX_GATE.on) return false;
    if (activeStage < 1) { SFX_GATE.passed++; return false; }
    if (decisiveDepth > 0) { SFX_GATE.decisivePassed++; return false; }
    SFX_GATE.blocked++;
    SFX_GATE.byName[name] = (SFX_GATE.byName[name] || 0) + 1;
    SFX_GATE.lastBlocked = name;
    SFX_GATE.log.push({ t: Math.round(performance.now()), name: name });
    if (SFX_GATE.log.length > 240) SFX_GATE.log.shift();
    return true;
  }
  /* 결정적 효과음(BIG WIN · 잭팟) 전용 통과 구간 — 중첩 호출(sfx.jackpot→winHigh·heart)도 함께 통과 */
  function runDecisive(fn, label) {
    decisiveDepth++;
    SFX_GATE.decisiveCalls++;
    SFX_GATE.decisiveLog.push({ t: Math.round(performance.now()), label: label || '', stage: activeStage });
    if (SFX_GATE.decisiveLog.length > 120) SFX_GATE.decisiveLog.shift();
    try { return fn(); } finally { decisiveDepth--; }
  }

  function tone(freq, dur, type, vol, when, opt) {
    if (sfxBlock('tone')) return;
    var c = ac(); if (!c) return;
    opt = opt || {};
    var t0 = safeT0(c, when);
    if (!isFinite(freq) || freq <= 0) return;
    if (!isFinite(dur) || dur <= 0) return;
    var o = c.createOscillator(); o.type = type || 'sine';
    o.frequency.setValueAtTime(Math.max(20, freq), t0);
    if (opt.to) eRamp(o.frequency, Math.max(20, opt.to), t0 + dur, c);
    var g = c.createGain();
    var v = Math.max(0.0002, vol == null ? 0.12 : vol);
    g.gain.setValueAtTime(0.0002, t0);
    eRamp(g.gain, v, t0 + (opt.attack || 0.008), c);
    eRamp(g.gain, 0.0002, t0 + dur, c);
    o.connect(g); g.connect(sfxOut(c));
    o.start(t0); o.stop(t0 + dur + 0.04);
  }
  /* 대역 여과된 짧은 기계식 스냅 — 래치 '탁' 소리 */
  function oscSnap(freq, dur, type, vol, when, f0, f1) {
    if (sfxBlock('oscSnap')) return;
    var c = ac(); if (!c) return;
    var t0 = safeT0(c, when);
    if (!isFinite(freq) || freq <= 0 || !isFinite(dur) || dur <= 0) return;
    var o = c.createOscillator(); o.type = type || 'triangle';
    o.frequency.setValueAtTime(freq, t0);
    eRamp(o.frequency, Math.max(20, freq * 0.62), t0 + dur, c);
    var f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.3;
    f.frequency.setValueAtTime(f0 || 1700, t0);
    if (f1) eRamp(f.frequency, f1, t0 + dur, c);
    var g = c.createGain();
    g.gain.setValueAtTime(0.0002, t0);
    eRamp(g.gain, Math.max(0.0002, vol), t0 + 0.004, c);
    eRamp(g.gain, 0.0002, t0 + dur, c);
    o.connect(f); f.connect(g); g.connect(sfxOut(c));
    o.start(t0); o.stop(t0 + dur + 0.03);
  }
  function getNoise(c) {
    if (!noiseBuf) {
      noiseBuf = c.createBuffer(1, Math.floor(c.sampleRate * 0.6), c.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return noiseBuf;
  }
  function noiseHit(dur, vol, when, ftype, f0, f1, q) {
    if (sfxBlock('noiseHit')) return;
    var c = ac(); if (!c) return;
    var t0 = safeT0(c, when);
    if (!isFinite(dur) || dur <= 0) return;
    var src = c.createBufferSource(); src.buffer = getNoise(c); src.loop = true;
    var f = c.createBiquadFilter(); f.type = ftype || 'bandpass';
    f.frequency.setValueAtTime(f0 || 1400, t0);
    if (f1) eRamp(f.frequency, Math.max(40, f1), t0 + dur, c);
    f.Q.value = q == null ? 0.8 : q;
    var g = c.createGain();
    g.gain.setValueAtTime(0.0002, t0);
    eRamp(g.gain, Math.max(0.0002, vol || 0.08), t0 + 0.004, c);
    eRamp(g.gain, 0.0002, t0 + dur, c);
    src.connect(f); f.connect(g); g.connect(sfxOut(c));
    src.start(t0); src.stop(t0 + dur + 0.03);
  }

  var sfx = {
    click: function () { if (sfxBlock('click')) return; tone(780, 0.04, 'triangle', 0.08); },
    /* 말발굽 한 방: 저음 펀치 + 짧은 트랙 노이즈 */
    clop: function (when, strength, pitchMul) {
      if (sfxBlock('clop')) return;
      var s = strength == null ? 1 : strength, pm = pitchMul || 1;
      var f = 150 * pm + Math.random() * 14;
      tone(f, 0.055, 'sine', 0.10 * s, when, { to: f * 0.55, attack: 0.003 });
      noiseHit(0.035, 0.075 * s, when, 'bandpass', 1500 * pm, 420, 1.2);
      noiseHit(0.012, 0.05 * s, when, 'highpass', 3200, 0, 0.7);
    },
    /* 한 번의 우다다다(4박) — period(ms) 안에 4발 */
    gallop: function (period, speed, when) {
      if (sfxBlock('gallop')) return;
      var p = period / speed;
      var w = when || 0;
      var hits = [[0, 1.0], [0.085, 0.8], [0.16, 0.72], [0.27, 0.95]];
      for (var i = 0; i < hits.length; i++) {
        var at = w + hits[i][0] * p;      /* v13 그대로: 호출부 period가 ms라 0.085×325 = 27.6 (초 단위로 넘기면 27.6초 뒤) */
        var st = hits[i][1], pm = 0.94 + (i === 3 ? 0.12 : 0);
        if (at < 1.5) { sfx.clop(at, st, pm); }
        else {
          /* v14 B안: 먼 미래로 예약되던 말발굽 박자는 타이머로 미룬 뒤 '실제 울리는 순간' 게이트를 다시 통과시킨다.
             → 0단계(평시)에서는 v13과 똑같이 들리고, 1~5단계 음악 중에는 예약해 둔 잔 말발굽도 절대 새지 않는다 */
          (function (delaySec, strength, pitch) {
            setTimeout(function () {
              if (!state.sound) return;
              if (sfxBlock('gallop-late')) return;
              sfx.clop(0, strength, pitch);
            }, Math.round(delaySec * 1000));
          })(at, st, pm);
        }
      }
    },
    /* 착지음: 묵직한 "쿵!" + 또렷한 기계식 "탁!" 래치 클릭 — 1→2→3→4열 순서대로 피치·클릭이 살짝 상승 */
    stop: function (col, big) {
      if (sfxBlock('stop')) return;
      var b = clamp(big == null ? 1 : big, 0.4, 1.6);
      var idx = clamp(col || 0, 0, 3);
      /* ① 묵직한 저음 쿵 — 140→52Hz 펀치 (열이 올수록 아주 살짝 상승) */
      var thud = 140 * Math.pow(1.035, idx);
      /* v13: 저역 thud −3.5 dB (0.26→0.175 · 0.08→0.055) — BGM·효과음 합산 시 저역 과다 방지 */
      tone(thud, 0.16, 'sine', 0.175 * b, 0, { to: 52, attack: 0.004 });
      tone(thud, 0.11, 'triangle', 0.055 * b, 0, { to: 58, attack: 0.004 });
      /* ② 또렷한 기계식 래치 '탁' — 1200~2400Hz 여과 트라이앵글/사각 버스트 48ms */
      oscSnap(1250 + idx * 140, 0.048, 'triangle', 0.13 * b, 0, 1250 + idx * 240, 2200 + idx * 120);
      oscSnap(1900 + idx * 180, 0.036, 'square', 0.04 * b, 0, 1900 + idx * 220, 2400);
      /* ③ 밴드패스 클릭 — 열별 1900 + c*300Hz, Q 1.1 */
      noiseHit(0.052, 0.14 * b, 0, 'bandpass', 1900 + idx * 300, 950 + idx * 120, 1.1);
      /* ④ 짧은 고역 스파크 */
      noiseHit(0.03, 0.04 * b, 0, 'highpass', 4800, 0, 0.7);
    },
    /* 심장 박동: 두근(2박) */
    heart: function (when, strength) {
      if (sfxBlock('heart')) return;
      var s = strength == null ? 1 : strength;
      /* v13: 심장 박동 저역 −3.5 dB (0.24→0.16 · 0.18→0.12) */
      tone(64, 0.14, 'sine', 0.16 * s, when || 0, { to: 38, attack: 0.006 });
      tone(58, 0.12, 'sine', 0.12 * s, (when || 0) + 0.145, { to: 36, attack: 0.006 });
    },
    /* 낮은 드론 웅— */
    drone: function (when) {
      if (sfxBlock('drone')) return;
      /* v13: 드론 저역 −3.5 dB (0.20→0.135) */
      tone(56, 0.95, 'triangle', 0.135, when || 0, { attack: 0.08 });
      tone(112, 0.95, 'sawtooth', 0.04, when || 0, { to: 84, attack: 0.1 });
    },
    /* 사이버 일렉 펄스 */
    pulse: function (when, f, vol) {
      if (sfxBlock('pulse')) return;
      tone(f || 880, 0.05, 'square', vol == null ? 0.035 : vol, when || 0, { to: (f || 880) * 1.6 });
    },
    /* 상승 라이저 */
    riser: function (dur, when, vol) {
      if (sfxBlock('riser')) return;
      tone(150, dur || 0.7, 'sawtooth', vol == null ? 0.05 : vol, when || 0, { to: 760, attack: 0.05 });
    },
    /* 일반(저배당): 경쾌한 코인/아케이드 딩동팡 */
    winLow: function () {
      if (sfxBlock('winLow')) return;      /* v14 B안: 잔당첨음 — 1~5단계 음악 중 무음 */
      var seq = [[1318.5, 0, 0.085], [1568, 0.075, 0.085], [2093, 0.15, 0.10], [2637, 0.26, 0.2]];
      for (var i = 0; i < seq.length; i++) tone(seq[i][0], seq[i][2], i === 3 ? 'triangle' : 'square', 0.07, seq[i][1]);
      noiseHit(0.05, 0.06, 0.26, 'highpass', 5200, 0, 0.8);
      noiseHit(0.04, 0.05, 0.15, 'highpass', 6000, 0, 0.8);
      tone(1568, 0.16, 'triangle', 0.05, 0.16);
    },
    /* 중급: 신나는 축하 화음 */
    winMid: function () {
      if (sfxBlock('winMid')) return;
      var notes = [784, 987.8, 1174.7, 1568, 1975.5];
      for (var i = 0; i < notes.length; i++) {
        tone(notes[i], 0.22, 'triangle', 0.085, i * 0.075);
        tone(notes[i] * 2, 0.12, 'square', 0.028, i * 0.075 + 0.01);
      }
      tone(392, 0.7, 'triangle', 0.07, 0.3);
      tone(587.3, 0.7, 'sine', 0.05, 0.3);
      noiseHit(0.28, 0.06, 0.24, 'highpass', 4500, 8000, 0.8);
    },
    /* 고급: 웅장한 신스 */
    winHigh: function () {
      if (sfxBlock('winHigh')) return;
      tone(65.4, 1.15, 'sawtooth', 0.085, 0, { attack: 0.05 });
      tone(130.8, 1.15, 'triangle', 0.11, 0, { attack: 0.04 });
      var arp = [523.3, 784, 1046.5, 1318.5, 1568, 2093];
      for (var i = 0; i < arp.length; i++) {
        tone(arp[i], 0.24, 'sawtooth', 0.05, 0.08 + i * 0.085, { to: arp[i] * 1.001 });
        tone(arp[i], 0.22, 'square', 0.03, 0.08 + i * 0.085);
      }
      tone(1046.5, 1.0, 'sine', 0.06, 0.62, { attack: 0.02 });
      noiseHit(0.5, 0.07, 0.0, 'highpass', 2500, 9000, 0.6);
    },
    /* 잭팟: 풀 팡파레 */
    jackpot: function () {
      if (sfxBlock('jackpot')) return;
      sfx.winHigh();
      var fan = [523.3, 659.3, 784, 1046.5, 1318.5, 1568, 2093, 2637];
      for (var i = 0; i < fan.length; i++) {
        tone(fan[i], 0.26, 'square', 0.055, 0.68 + i * 0.095);
        tone(fan[i] / 2, 0.26, 'triangle', 0.075, 0.68 + i * 0.095);
      }
      tone(1046.5, 1.6, 'sawtooth', 0.055, 1.46, { attack: 0.03 });
      tone(1318.5, 1.6, 'triangle', 0.07, 1.46, { attack: 0.03 });
      tone(1568, 1.6, 'triangle', 0.06, 1.46, { attack: 0.03 });
      sfx.heart(1.52, 1.0);
      sfx.heart(1.86, 0.9);
      noiseHit(0.9, 0.07, 1.46, 'highpass', 3500, 9000, 0.6);
    },
    /* 가로 3개 리치 발동 순간 — 짧은 경고 차임 + 히트 */
    reachHit: function () {
      if (sfxBlock('reachHit')) return;
      tone(1318.5, 0.10, 'square', 0.075, 0);
      tone(1760, 0.10, 'square', 0.06, 0.055);
      tone(1975.5, 0.26, 'triangle', 0.08, 0.085);
      tone(2637, 0.34, 'sine', 0.06, 0.085);
      noiseHit(0.08, 0.085, 0, 'highpass', 4200, 9500, 0.8);
      noiseHit(0.05, 0.07, 0.085, 'highpass', 5200, 10500, 0.8);
      /* v13: 저역 −3.5 dB (0.26→0.175) */
      tone(84, 0.30, 'sine', 0.175, 0, { to: 44, attack: 0.004 });
      tone(164.8, 0.20, 'sawtooth', 0.04, 0, { to: 104, attack: 0.01 });
    },
    /* 리치 롱 스핀 → 마지막 1열 슬로모션 착지 임팩트 (hit=4매치 완성 여부) */
    reachLand: function (hit, weight) {
      if (sfxBlock('reachLand')) return;
      /* v13: 저역 −3.5 dB(0.34→0.225) + 리치 착지 가중치 분산(호출부 stop 1.15 · reachLand 0.85) */
      var w = weight == null ? 1 : weight;
      tone(64, 0.5, 'sine', 0.225 * w, 0, { to: 32, attack: 0.004 });
      noiseHit(0.34, 0.095 * w, 0, 'highpass', 5200, 1300, 0.7);
      tone(1318.5, 0.16, 'triangle', 0.075 * w, 0.02);
      if (hit) {
        tone(1046.5, 0.3, 'triangle', 0.10 * w, 0.08);
        tone(1568, 0.34, 'triangle', 0.095 * w, 0.15);
        tone(2093, 0.42, 'triangle', 0.085 * w, 0.22);
      }
    },
    /* v34 — 2호기 포세이돈 전용: 묵직한 저역 썬더 (번개 강타 순간) — sfxBus·천장 리미터(-4dB) 경유.
       1~5단계 예시 음악 중에는 SFX_GATE가 막으므로 Storm.strike가 runDecisive('poseidon-thunder-N') 안에서 호출한다 */
    thunder: function (power, when) {
      if (sfxBlock('thunder')) return;
      var c = ac(); if (!c) return;
      var pw = Math.max(0.2, power == null ? 1 : power);
      var t0 = safeT0(c, when || 0);
      /* ① 저역 서브 럼블 74→30Hz — 가슴에 남는 묵직한 울림 */
      var o = c.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(74, t0);
      eRamp(o.frequency, 30, t0 + 0.85, c);
      var g = c.createGain();
      g.gain.setValueAtTime(0.0002, t0);
      eRamp(g.gain, 0.30 * pw, t0 + 0.025, c);
      eRamp(g.gain, 0.0002, t0 + 1.05, c);
      o.connect(g); g.connect(sfxOut(c));
      o.start(t0); o.stop(t0 + 1.1);
      /* ② 저역 노이즈 럼블 — lowpass 320→70Hz, 1.3초 */
      var src = c.createBufferSource(); src.buffer = getNoise(c); src.loop = true;
      var f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.7;
      f.frequency.setValueAtTime(320, t0); eRamp(f.frequency, 70, t0 + 1.1, c);
      var ng = c.createGain();
      ng.gain.setValueAtTime(0.0002, t0);
      eRamp(ng.gain, 0.24 * pw, t0 + 0.03, c);
      eRamp(ng.gain, 0.0002, t0 + 1.3, c);
      src.connect(f); f.connect(ng); ng.connect(sfxOut(c));
      src.start(t0); src.stop(t0 + 1.35);
      /* ③ 첫 타격 크랙 — bandpass 2600→520Hz 짧은 지지직 */
      var s2 = c.createBufferSource(); s2.buffer = getNoise(c); s2.loop = true;
      var f2 = c.createBiquadFilter(); f2.type = 'bandpass'; f2.Q.value = 0.9;
      f2.frequency.setValueAtTime(2600, t0); eRamp(f2.frequency, 520, t0 + 0.22, c);
      var g2 = c.createGain();
      g2.gain.setValueAtTime(0.0002, t0);
      eRamp(g2.gain, 0.15 * pw, t0 + 0.006, c);
      eRamp(g2.gain, 0.0002, t0 + 0.3, c);
      s2.connect(f2); f2.connect(g2); g2.connect(sfxOut(c));
      s2.start(t0); s2.stop(t0 + 0.34);
    },
    /* v34 — 2호기 포세이돈 전용: 5단계 상어 3연타 — ① 둔탁 충돌+금 가는 소리 ② 균열 확장 ③ 유리 와장창 파쇄
       호출부(Storm.doSmashHit)가 runDecisive('poseidon-shark-hitN') 안에서 호출한다 (sfxBus·천장 리미터 경유) */
    sharkHit: function (stage) {
      if (sfxBlock('sharkHit')) return;
      var c = ac(); if (!c) return;
      var k = stage === 3 ? 3 : (stage === 2 ? 2 : 1);
      var t0 = safeT0(c, 0);
      function ping(freq, when, dur, vol) {
        var o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(freq, t0 + when);
        var g = c.createGain(); g.gain.setValueAtTime(0.0002, t0 + when);
        eRamp(g.gain, vol, t0 + when + 0.004, c); eRamp(g.gain, 0.0002, t0 + when + dur, c);
        o.connect(g); g.connect(sfxOut(c)); o.start(t0 + when); o.stop(t0 + when + dur + 0.03);
      }
      function burst(dur, vol, type, f0, f1, q, when) {
        var src = c.createBufferSource(); src.buffer = getNoise(c); src.loop = true;
        var f = c.createBiquadFilter(); f.type = type; f.Q.value = q == null ? 0.8 : q;
        f.frequency.setValueAtTime(f0, t0 + (when || 0)); eRamp(f.frequency, Math.max(40, f1), t0 + (when || 0) + dur, c);
        var g = c.createGain(); g.gain.setValueAtTime(0.0002, t0 + (when || 0));
        eRamp(g.gain, vol, t0 + (when || 0) + 0.006, c); eRamp(g.gain, 0.0002, t0 + (when || 0) + dur, c);
        src.connect(f); f.connect(g); g.connect(sfxOut(c)); src.start(t0 + (when || 0)); src.stop(t0 + (when || 0) + dur + 0.04);
      }
      var lo = c.createOscillator(); lo.type = 'sine';
      var loGain = 0.28 + k * 0.03;
      lo.frequency.setValueAtTime(118 - k * 8, t0); eRamp(lo.frequency, 36 - k * 3, t0 + 0.36 + k * 0.08, c);
      var lg = c.createGain(); lg.gain.setValueAtTime(0.0002, t0);
      eRamp(lg.gain, loGain, t0 + 0.007, c); eRamp(lg.gain, 0.0002, t0 + 0.48 + k * 0.12, c);
      lo.connect(lg); lg.connect(sfxOut(c)); lo.start(t0); lo.stop(t0 + 0.8);
      /* 둔탁한 몸통 타격 */
      burst(0.16 + k * 0.03, 0.17 + k * 0.02, 'lowpass', 900, 160, 0.8, 0);
      burst(0.05, 0.12, 'bandpass', 420, 240, 1.4, 0);
      if (k === 1) {
        /* 1타 — 금 가는 날카로운 소리 */
        burst(0.11, 0.11, 'highpass', 3600, 2600, 0.7, 0);
        ping(2950, 0.015, 0.09, 0.055); ping(4380, 0.03, 0.07, 0.04);
        burst(0.07, 0.06, 'bandpass', 5200, 4200, 1.6, 0.075);
      } else if (k === 2) {
        /* 2타 — 균열이 거미줄처럼 확장되는 연속 크랙 */
        burst(0.2, 0.13, 'highpass', 3000, 5200, 0.7, 0.01);
        for (var i = 0; i < 9; i++) ping(2200 + Math.random() * 3600, 0.03 + i * 0.055 + Math.random() * 0.02, 0.05 + Math.random() * 0.05, 0.035 + Math.random() * 0.02);
        burst(0.32, 0.10, 'bandpass', 1100, 3000, 0.9, 0.12);
        burst(0.4, 0.06, 'lowpass', 500, 140, 0.7, 0.08);
      } else {
        /* 3타 — 유리 와장창 파쇄 */
        burst(0.5, 0.26, 'highpass', 1800, 7200, 0.6, 0.0);
        burst(0.95, 0.17, 'bandpass', 4600, 2400, 0.8, 0.03);
        burst(0.5, 0.10, 'lowpass', 700, 150, 0.7, 0.02);
        for (var j = 0; j < 18; j++) ping(1700 + Math.random() * 5200, 0.02 + Math.random() * 0.62, 0.06 + Math.random() * 0.16, 0.028 + Math.random() * 0.03);
        ping(880, 0.01, 0.3, 0.05); ping(1320, 0.05, 0.22, 0.04);
      }
    }
  };

  /* ============================================================
     v33 — 3호기 야인시대 전용 SFX (1940년대 종로 느와르 · 주먹 액션 · 옛 극장)
     · 1호기(말발굽·경마 트럼펫) · 2호기(심해 사이버 신스) 계열과 완전히 다른 음색.
     · 같은 sfxBus · SFX_GATE(1~5단계 음악 중 잔효과음 차단 · 결정적 효과음 통과) 규칙을 그대로 공유한다.
     ============================================================ */
  /* 금관 브라스 — 디튠 소우 3성 + 로우패스 + 비브라토 (1940 스윙 밴드) */
  function yainBrass(freq, dur, vol, when, opt) {
    if (sfxBlock('yainBrass')) return;
    var c = ac(); if (!c) return;
    opt = opt || {};
    if (!isFinite(freq) || freq <= 0 || !isFinite(dur) || dur <= 0) return;
    var t0 = safeT0(c, when);
    var out = c.createGain();
    var v = Math.max(0.0002, vol == null ? 0.07 : vol);
    out.gain.setValueAtTime(0.0002, t0);
    eRamp(out.gain, v, t0 + (opt.attack == null ? 0.022 : opt.attack), c);
    eRamp(out.gain, 0.0002, t0 + dur, c);
    var flt = c.createBiquadFilter(); flt.type = 'lowpass'; flt.Q.value = opt.q == null ? 2.4 : opt.q;
    flt.frequency.setValueAtTime(Math.max(200, (opt.cut || 2400) * (opt.from || 1)), t0);
    if (opt.sweep) eRamp(flt.frequency, opt.sweep, t0 + dur, c);
    flt.connect(out); out.connect(sfxOut(c));
    var dets = [0, 9, -7];
    for (var i = 0; i < dets.length; i++) {
      var o = c.createOscillator(); o.type = (i === 1 && opt.square) ? 'square' : 'sawtooth';
      var f = Math.max(20, freq * Math.pow(2, dets[i] / 1200));
      o.frequency.setValueAtTime(f, t0);
      if (opt.to) eRamp(o.frequency, Math.max(20, opt.to), t0 + dur, c);
      var lfo = c.createOscillator(); lfo.type = 'sine'; lfo.frequency.setValueAtTime(opt.vib || 5.2, t0);
      var lg = c.createGain(); lg.gain.setValueAtTime(f * (opt.vibDepth == null ? 0.006 : opt.vibDepth), t0);
      lfo.connect(lg); lg.connect(o.frequency);
      var og = c.createGain(); og.gain.setValueAtTime(i === 0 ? 0.64 : 0.24, t0);
      o.connect(og); og.connect(flt);
      o.start(t0); o.stop(t0 + dur + 0.06);
      lfo.start(t0); lfo.stop(t0 + dur + 0.06);
    }
  }
  /* 주먹 임팩트 '쾅!' — 서브 드롭 + 저역 크랙 + 너클 스냅 */
  function yainPunch(when, s) {
    if (sfxBlock('yainPunch')) return;
    s = s == null ? 1 : s;
    var w = when || 0;
    tone(165, 0.24, 'sine', 0.28 * s, w, { to: 38, attack: 0.003 });
    tone(92, 0.20, 'triangle', 0.13 * s, w, { to: 44, attack: 0.004 });
    noiseHit(0.11, 0.20 * s, w, 'lowpass', 1500, 200, 0.9);
    noiseHit(0.035, 0.11 * s, w, 'bandpass', 880, 560, 1.5);
  }
  /* 옛 극장 벨·징 — 비조화 배음(2.76 · 5.40 · 8.93배)의 종소리 */
  function yainBell(freq, dur, vol, when) {
    if (sfxBlock('yainBell')) return;
    var f = freq || 1174.7, d = dur || 0.5, v = vol == null ? 0.07 : vol, w = when || 0;
    var parts = [[1, 1], [2.76, 0.44], [5.40, 0.22], [8.93, 0.10]];
    for (var i = 0; i < parts.length; i++) tone(f * parts[i][0], d * (i ? 0.55 : 1), 'sine', v * parts[i][1], w, { attack: 0.002 });
  }
  /* 심벌즈 · 브러시 스월 */
  function yainCymbal(when, vol, dur) {
    if (sfxBlock('yainCymbal')) return;
    var w = when || 0, v = vol == null ? 0.07 : vol, d = dur || 0.5;
    noiseHit(d, v, w, 'highpass', 5200, 2400, 0.7);
    noiseHit(d * 0.62, v * 0.6, w, 'bandpass', 7600, 3800, 0.9);
  }
  /* 스네어 브러시 (스윙 스낵) */
  function yainSnare(when, vol, pitch) {
    if (sfxBlock('yainSnare')) return;
    var w = when || 0, v = vol == null ? 0.09 : vol, p = pitch || 1;
    noiseHit(0.085, v, w, 'bandpass', 1750 * p, 880 * p, 0.95);
    tone(205 * p, 0.055, 'triangle', v * 0.66, w, { to: 140 * p, attack: 0.002 });
  }
  /* 우드블록 · 가죽 장화 발소리 '똑' */
  function yainWood(when, vol, f) {
    if (sfxBlock('yainWood')) return;
    var w = when || 0, v = vol == null ? 0.06 : vol, fr = f || 640;
    tone(fr, 0.045, 'triangle', v, w, { to: fr * 0.58, attack: 0.002 });
    noiseHit(0.022, v * 0.7, w, 'bandpass', fr * 2.1, fr * 1.2, 2.0);
  }
  /* 팀파니 · 극장 베이스 드럼 */
  function yainTimpani(freq, when, vol) {
    if (sfxBlock('yainTimpani')) return;
    var f = Math.max(28, freq || 78), w = when || 0, v = vol == null ? 0.20 : vol;
    tone(f, 0.42, 'sine', v, w, { to: f * 0.56, attack: 0.004 });
    tone(f * 2.02, 0.16, 'triangle', v * 0.26, w, { to: f * 1.1, attack: 0.004 });
    noiseHit(0.07, v * 0.25, w, 'lowpass', 320, 130, 0.8);
  }
  if (IS_YAIN) {
    /* UI 클릭 — 극장 티켓 펀치 '짝' */
    sfx.click = function () {
      if (sfxBlock('click')) return;
      noiseHit(0.03, 0.055, 0, 'bandpass', 2400, 1100, 1.8);
      tone(520, 0.035, 'triangle', 0.04, 0, { to: 290, attack: 0.002 });
    };
    /* 릴·슬립 틱 — 가죽 장화 '쿵똑' (말발굽 아님) */
    sfx.clop = function (when, strength, pitchMul) {
      if (sfxBlock('clop')) return;
      var s = strength == null ? 1 : strength, pm = pitchMul || 1, w = when || 0;
      tone(232 * pm, 0.06, 'triangle', 0.085 * s, w, { to: 138 * pm, attack: 0.002 });
      noiseHit(0.03, 0.055 * s, w, 'bandpass', 760 * pm, 420, 1.5);
    };
    /* 1940 스윙 워크 리듬 — 스네어 브러시 + 우드블록 '따닥 따닥' (4박) */
    sfx.gallop = function (period, speed, when) {
      if (sfxBlock('gallop')) return;
      var beat = Math.max(0.05, ((period || 300) / 1000) / (speed || 1));
      var w = (when || 0);
      var hits = [[0, 1.0, 0], [0.33, 0.66, 1], [0.52, 0.88, 0], [0.75, 0.56, 1]];
      for (var i = 0; i < hits.length; i++) {
        var at = w + hits[i][0] * beat;
        if (hits[i][2] === 0) yainSnare(at, 0.075 * hits[i][1], 1 + i * 0.03);
        else yainWood(at, 0.06 * hits[i][1], 700 + i * 40);
      }
    };
    /* 릴 착지 — 극장 북 '둥!' + 스네어 크랙 (열마다 피치 상승) */
    sfx.stop = function (col, big) {
      if (sfxBlock('stop')) return;
      var b = clamp(big == null ? 1 : big, 0.4, 1.6), idx = clamp(col || 0, 0, 3);
      tone(104 * Math.pow(1.06, idx), 0.17, 'sine', 0.21 * b, 0, { to: 47, attack: 0.004 });
      tone(208 * Math.pow(1.06, idx), 0.09, 'triangle', 0.06 * b, 0, { to: 130, attack: 0.003 });
      noiseHit(0.05, 0.11 * b, 0, 'bandpass', 1000 + idx * 140, 520, 1.1);
      yainWood(0, 0.07 * b, 620 + idx * 55);
    };
    /* 심장 박동 — 극장 베이스 드럼 두근 */
    sfx.heart = function (when, strength) {
      if (sfxBlock('heart')) return;
      var s = strength == null ? 1 : strength, w = when || 0;
      tone(62, 0.15, 'sine', 0.175 * s, w, { to: 35, attack: 0.006 });
      tone(54, 0.13, 'sine', 0.13 * s, w + 0.15, { to: 33, attack: 0.006 });
      noiseHit(0.05, 0.03 * s, w, 'lowpass', 240, 110, 0.9);
    };
    /* 콘트라베이스 드론 */
    sfx.drone = function (when) {
      if (sfxBlock('drone')) return;
      yainBrass(49, 1.0, 0.075, when || 0, { cut: 520, attack: 0.09, vib: 3.4, vibDepth: 0.003, q: 1.2 });
      tone(98, 0.95, 'triangle', 0.045, when || 0, { attack: 0.1 });
    };
    /* 뮤트 트럼펫 스타카토 */
    sfx.pulse = function (when, f, vol) {
      if (sfxBlock('pulse')) return;
      yainBrass(f || 622, 0.075, vol == null ? 0.05 : vol, when || 0, { cut: 1250, q: 3.6, attack: 0.008, vibDepth: 0.002 });
    };
    /* 트롬본 슬라이드 상승 */
    sfx.riser = function (dur, when, vol) {
      if (sfxBlock('riser')) return;
      var d = dur || 0.7;
      yainBrass(150, d, vol == null ? 0.06 : vol + 0.01, when || 0, { to: 470, cut: 900, sweep: 2600, attack: 0.05, vib: 6.2, q: 2.8 });
      yainTimpani(66, when || 0, 0.10);
    };
    /* 일반(저배당) — 옛 극장 벨 딩동 + 엽전 몇 닢 와르르 */
    sfx.winLow = function () {
      if (sfxBlock('winLow')) return;
      yainBell(1318.5, 0.36, 0.065, 0);
      yainBell(1760, 0.30, 0.05, 0.085);
      noiseHit(0.032, 0.035, 0.03, 'highpass', 6200, 0, 0.8);
      noiseHit(0.028, 0.032, 0.12, 'bandpass', 5200, 3600, 1.4);
      noiseHit(0.03, 0.03, 0.21, 'highpass', 7000, 0, 0.8);
      yainWood(0.26, 0.05, 660);
    };
    /* 중급 — 스윙 브라스 3화음 + 스네어 필 */
    sfx.winMid = function () {
      if (sfxBlock('winMid')) return;
      yainSnare(0, 0.06, 1.05); yainSnare(0.075, 0.045, 1.12);
      var chord = [349.2, 440.0, 523.3, 622.3];
      for (var i = 0; i < chord.length; i++) yainBrass(chord[i], 0.26, 0.055, 0.08 + i * 0.028, { cut: 2100, q: 2.0 });
      yainBrass(174.6, 0.5, 0.06, 0.10, { cut: 900, q: 1.4 });
      yainCymbal(0.30, 0.045, 0.42);
      yainPunch(0.06, 0.55);
    };
    /* 고급 — 웅장한 브라스 + 팀파니 롤 + 주먹 임팩트 */
    sfx.winHigh = function () {
      if (sfxBlock('winHigh')) return;
      yainTimpani(73.4, 0, 0.20);
      yainPunch(0.02, 0.85);
      yainBrass(130.8, 1.05, 0.085, 0.03, { cut: 1100, attack: 0.03, q: 1.8 });
      var br = [261.6, 329.6, 392.0, 466.2];
      for (var i = 0; i < br.length; i++) yainBrass(br[i], 0.92, 0.058, 0.06 + i * 0.03, { cut: 2400, attack: 0.03 });
      var arp = [523.3, 622.3, 784.0, 932.3, 1046.5];
      for (var j = 0; j < arp.length; j++) yainBrass(arp[j], 0.20, 0.052, 0.34 + j * 0.105, { cut: 2800, attack: 0.012 });
      yainCymbal(0.62, 0.07, 0.7);
      yainTimpani(73.4, 0.9, 0.16);
    };
    /* 잭팟 — 1940 느와르 그랜드 팡파레 (팀파니 롤 → 주먹 쾅 → 스윙 브라스 → 심벌 피날레) */
    sfx.jackpot = function () {
      if (sfxBlock('jackpot')) return;
      var roll = [0, 0.11, 0.21, 0.30, 0.38, 0.45];
      for (var r = 0; r < roll.length; r++) yainTimpani(73.4, roll[r], 0.12 + r * 0.024);
      yainPunch(0.50, 1.0);
      var fan = [392.0, 466.2, 587.3, 784.0, 932.3, 1174.7, 1568.0];
      for (var i = 0; i < fan.length; i++) {
        yainBrass(fan[i], 0.24, 0.062, 0.56 + i * 0.115, { cut: 3000, attack: 0.012 });
        yainBrass(fan[i] / 2, 0.24, 0.045, 0.56 + i * 0.115, { cut: 1200, attack: 0.014 });
      }
      yainSnare(1.36, 0.07, 1.02); yainSnare(1.44, 0.06, 1.08); yainSnare(1.50, 0.07, 1.12);
      yainPunch(1.58, 1.0);
      var fin = [261.6, 392.0, 466.2, 587.3, 784.0, 1174.7];
      for (var f = 0; f < fin.length; f++) yainBrass(fin[f], 1.55, 0.05, 1.58, { cut: 2600, attack: 0.03 });
      yainTimpani(73.4, 1.58, 0.20);
      yainCymbal(1.58, 0.085, 1.2);
      yainTimpani(61.7, 2.28, 0.16);
    };
    /* 가로 3개 리치 — 극장 긴장 벨 + 스네어 롤 */
    sfx.reachHit = function () {
      if (sfxBlock('reachHit')) return;
      yainBell(1568, 0.55, 0.075, 0);
      yainBell(1174.7, 0.5, 0.05, 0.06);
      for (var i = 0; i < 9; i++) yainSnare(0.05 + i * 0.052, 0.032 + i * 0.0045, 1 + i * 0.012);
      yainTimpani(73.4, 0, 0.16);
    };
    /* 리치 착지 — 대형 주먹 충격 '쾅!' + 심벌 + (4매치 완성 시) 브라스 상승 */
    sfx.reachLand = function (hit, weight) {
      if (sfxBlock('reachLand')) return;
      var w = weight == null ? 1 : weight;
      yainPunch(0, 1.05 * w);
      yainCymbal(0.01, 0.06 * w, 0.55);
      yainTimpani(73.4, 0.02, 0.17 * w);
      if (hit) {
        yainBrass(466.2, 0.28, 0.06 * w, 0.06, { cut: 2600, attack: 0.015 });
        yainBrass(587.3, 0.34, 0.06 * w, 0.15, { cut: 2800, attack: 0.015 });
        yainBrass(784.0, 0.44, 0.06 * w, 0.24, { cut: 3200, attack: 0.015 });
      }
    };
  }

  /* ============================================================
     v35 — 4호기 카지노 로열 전용 SFX (007 스파이 팝 · 카지노 로얄 · 빅밴드)
     · 1호기(말발굽·경마) · 2호기(심해 사이버) · 3호기(1940 느와르) 계열과 완전히 다른 음색.
     · 말발굽/물소리/극장 벨 0건. 같은 sfxBus · SFX_GATE · 천장 리미터(-4dB) 규칙을 그대로 공유한다.
     ============================================================ */
  /* 금속 "철컥" 래치 — 슬라이드/노리쇠/볼트 클릭 */
  function casinoLatch(when, vol, f, dur) {
    if (sfxBlock('casinoLatch')) return;
    var w = when || 0, v = vol == null ? 0.1 : vol, fr = f || 1800, d = dur || 0.05;
    noiseHit(d, v, w, 'bandpass', fr, fr * 0.46, 2.2);
    tone(fr * 0.52, d * 0.9, 'triangle', v * 0.6, w, { to: fr * 0.28, attack: 0.0015 });
    tone(fr * 1.9, d * 0.45, 'square', v * 0.18, w + 0.004, { to: fr * 1.1, attack: 0.0015 });
  }
  /* 스파이 빅밴드 브라스 — 소우 3성 디튠 + 로우패스 스윕 + 비브라토 */
  function casinoBrass(freq, dur, vol, when, opt) {
    if (sfxBlock('casinoBrass')) return;
    var c = ac(); if (!c) return;
    opt = opt || {};
    if (!isFinite(freq) || freq <= 0 || !isFinite(dur) || dur <= 0) return;
    var t0 = safeT0(c, when);
    var out = c.createGain();
    var v = Math.max(0.0002, vol == null ? 0.07 : vol);
    out.gain.setValueAtTime(0.0002, t0);
    eRamp(out.gain, v, t0 + (opt.attack == null ? 0.018 : opt.attack), c);
    eRamp(out.gain, 0.0002, t0 + dur, c);
    var flt = c.createBiquadFilter(); flt.type = 'lowpass'; flt.Q.value = opt.q == null ? 2.2 : opt.q;
    flt.frequency.setValueAtTime(Math.max(200, (opt.cut || 2600) * (opt.from || 1)), t0);
    if (opt.sweep) eRamp(flt.frequency, opt.sweep, t0 + dur, c);
    flt.connect(out); out.connect(sfxOut(c));
    var dets = [0, 11, -8];
    for (var i = 0; i < dets.length; i++) {
      var o = c.createOscillator(); o.type = (i === 1 && opt.square) ? 'square' : 'sawtooth';
      var f = Math.max(20, freq * Math.pow(2, dets[i] / 1200));
      o.frequency.setValueAtTime(f, t0);
      if (opt.to) eRamp(o.frequency, Math.max(20, opt.to), t0 + dur, c);
      var lfo = c.createOscillator(); lfo.type = 'sine'; lfo.frequency.setValueAtTime(opt.vib || 5.6, t0);
      var lg = c.createGain(); lg.gain.setValueAtTime(f * (opt.vibDepth == null ? 0.007 : opt.vibDepth), t0);
      lfo.connect(lg); lg.connect(o.frequency);
      var og = c.createGain(); og.gain.setValueAtTime(i === 0 ? 0.62 : 0.23, t0);
      o.connect(og); og.connect(flt);
      o.start(t0); o.stop(t0 + dur + 0.06); lfo.start(t0); lfo.stop(t0 + dur + 0.06);
    }
  }
  /* 묵직한 사격 임팩트 — 서브 드롭 + 저역 발사 크랙 + 슬라이드 메탈 */
  function casinoShot(when, s) {
    if (sfxBlock('casinoShot')) return;
    s = s == null ? 1 : s; var w = when || 0;
    tone(148, 0.20, 'sine', 0.28 * s, w, { to: 34, attack: 0.002 });
    tone(78, 0.16, 'triangle', 0.15 * s, w, { to: 40, attack: 0.003 });
    noiseHit(0.10, 0.24 * s, w, 'lowpass', 1800, 180, 0.8);
    noiseHit(0.028, 0.15 * s, w, 'highpass', 3600, 1800, 0.8);
    casinoLatch(w + 0.06, 0.05 * s, 2600, 0.035);
  }
  /* 마티니 잔 "팅!" — 고역 유리 배음 3개 + 샴페인 스파클 */
  function casinoTing(when, vol, base) {
    if (sfxBlock('casinoTing')) return;
    var w = when || 0, v = vol == null ? 0.075 : vol, f = base || 2093;
    var parts = [[1, 1, 0.55], [1.52, 0.5, 0.38], [2.33, 0.28, 0.26], [3.11, 0.13, 0.18]];
    for (var i = 0; i < parts.length; i++) tone(f * parts[i][0], parts[i][2], 'sine', v * parts[i][1], w + i * 0.004, { attack: 0.0015 });
    noiseHit(0.05, v * 0.5, w, 'highpass', 6800, 0, 0.7);
  }
  /* 포커 칩 셔플 와르르 — 짧은 밴드패스 클릭 다발 */
  function casinoChips(when, vol, n, spread) {
    if (sfxBlock('casinoChips')) return;
    var w = when || 0, v = vol == null ? 0.09 : vol, cnt = n || 12, sp = spread == null ? 0.42 : spread;
    for (var i = 0; i < cnt; i++) {
      var at = w + (cnt > 1 ? (i / (cnt - 1)) * sp * (0.75 + Math.random() * 0.4) : 0);
      var f = 2400 + Math.random() * 3200;
      noiseHit(0.018 + Math.random() * 0.018, v * (0.55 + Math.random() * 0.5), at, 'bandpass', f, f * 0.62, 2.6);
      tone(f * 0.34, 0.02, 'triangle', v * 0.28 * (0.6 + Math.random() * 0.6), at, { to: f * 0.2, attack: 0.001 });
    }
  }
  /* 건배럴 줌 라이저 — 강철 나선 회전 + 상승 톤 + 레이저 차지 */
  function casinoBarrelRiser(dur, when, vol) {
    if (sfxBlock('casinoBarrelRiser')) return;
    var c = ac(); if (!c) return;
    var d = dur || 0.9, w = when || 0, v = vol == null ? 0.09 : vol;
    var t0 = safeT0(c, w);
    /* 상승 소우 + 밴드패스 스윕 */
    var o = c.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(70, t0); eRamp(o.frequency, 620, t0 + d, c);
    var f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 3.2;
    f.frequency.setValueAtTime(420, t0); eRamp(f.frequency, 3200, t0 + d, c);
    var g = c.createGain(); g.gain.setValueAtTime(0.0002, t0);
    eRamp(g.gain, v, t0 + d * 0.82, c); eRamp(g.gain, 0.0002, t0 + d + 0.06, c);
    o.connect(f); f.connect(g); g.connect(sfxOut(c)); o.start(t0); o.stop(t0 + d + 0.1);
    /* 철컥 철컥 — 회전 래칫 */
    var steps = Math.max(3, Math.round(d / 0.09));
    for (var i = 0; i < steps; i++) {
      var at = w + (i / steps) * d * 0.92;
      noiseHit(0.022, v * (0.36 + 0.5 * (i / steps)), at, 'bandpass', 1500 + i * 120, 820, 2.4);
    }
    /* 레이저 조준 고역 스윕 */
    tone(2400, d * 0.9, 'sine', v * 0.34, w + d * 0.16, { to: 5200, attack: 0.08 });
    tone(3600, d * 0.6, 'triangle', v * 0.16, w + d * 0.4, { to: 6100, attack: 0.06 });
  }
  /* 레이저 스캔 — 십자 조준선이 지나갈 때의 "삐빅" */
  function casinoLaser(when, vol) {
    if (sfxBlock('casinoLaser')) return;
    var w = when || 0, v = vol == null ? 0.05 : vol;
    tone(2860, 0.075, 'sine', v, w, { attack: 0.003 });
    tone(3740, 0.06, 'sine', v * 0.7, w + 0.085, { attack: 0.003 });
    tone(2860, 0.05, 'triangle', v * 0.45, w + 0.17, { attack: 0.003 });
  }
  if (IS_CASINO) {
    /* UI 클릭 — 정밀 권총 슬라이드 "철컥" + 카지노 칩 클릭 */
    sfx.click = function () {
      if (sfxBlock('click')) return;
      casinoLatch(0, 0.085, 1900, 0.045);
      noiseHit(0.02, 0.05, 0.028, 'bandpass', 3600, 2200, 2.8);
    };
    /* 릴 틱 — 칩/노리쇠 짧은 딸깍 */
    sfx.clop = function (when, strength, pitchMul) {
      if (sfxBlock('clop')) return;
      var s = strength == null ? 1 : strength, pm = pitchMul || 1, w = when || 0;
      noiseHit(0.018, 0.055 * s, w, 'bandpass', 2300 * pm, 1300 * pm, 2.6);
      tone(540 * pm, 0.025, 'triangle', 0.05 * s, w, { to: 300 * pm, attack: 0.0015 });
    };
    /* 스파이 비트 — 스네어 브러시 + 칩 클릭 4박 (007 베이스 기타 리듬감) */
    sfx.gallop = function (period, speed, when) {
      if (sfxBlock('gallop')) return;
      var beat = Math.max(0.05, ((period || 300) / 1000) / (speed || 1));
      var w = when || 0;
      var hits = [[0, 1.0, 0], [0.33, 0.62, 1], [0.5, 0.82, 0], [0.75, 0.55, 1]];
      for (var i = 0; i < hits.length; i++) {
        var at = w + hits[i][0] * beat;
        if (hits[i][2] === 0) { noiseHit(0.045, 0.05 * hits[i][1], at, 'bandpass', 1900, 950, 1.6); tone(196, 0.035, 'triangle', 0.045 * hits[i][1], at, { to: 130, attack: 0.002 }); }
        else casinoLatch(at, 0.04 * hits[i][1], 2400 + i * 90, 0.02);
      }
    };
    /* 릴 착지 — 묵직한 사격 임팩트 (열마다 피치 상승) */
    sfx.stop = function (col, big) {
      if (sfxBlock('stop')) return;
      var b = clamp(big == null ? 1 : big, 0.4, 1.6), idx = clamp(col || 0, 0, 3);
      tone(132 * Math.pow(1.05, idx), 0.15, 'sine', 0.20 * b, 0, { to: 40, attack: 0.003 });
      noiseHit(0.055, 0.15 * b, 0, 'lowpass', 1900 + idx * 260, 220, 0.85);
      noiseHit(0.03, 0.085 * b, 0, 'highpass', 3200 + idx * 200, 1400, 0.8);
      casinoLatch(0.012, 0.06 * b, 1600 + idx * 160, 0.03);
    };
    /* 심장 박동 — 스파이 첩보 저음 펄스 두근 */
    sfx.heart = function (when, strength) {
      if (sfxBlock('heart')) return;
      var s = strength == null ? 1 : strength, w = when || 0;
      tone(66, 0.14, 'sine', 0.17 * s, w, { to: 36, attack: 0.006 });
      tone(58, 0.12, 'sine', 0.125 * s, w + 0.15, { to: 34, attack: 0.006 });
      tone(196, 0.12, 'triangle', 0.03 * s, w, { to: 147, attack: 0.008 });
    };
    /* 첩보 트레몰로 드론 */
    sfx.drone = function (when) {
      if (sfxBlock('drone')) return;
      casinoBrass(55, 0.95, 0.07, when || 0, { cut: 480, attack: 0.09, vib: 6.4, vibDepth: 0.005, q: 1.3 });
      tone(110, 0.9, 'triangle', 0.035, when || 0, { attack: 0.12 });
    };
    /* 뮤트 트럼펫 스타카토 */
    sfx.pulse = function (when, f, vol) {
      if (sfxBlock('pulse')) return;
      casinoBrass(f || 622, 0.07, vol == null ? 0.05 : vol, when || 0, { cut: 1400, q: 3.4, attack: 0.006, vibDepth: 0.002 });
    };
    /* 건배럴 줌 라이저 */
    sfx.riser = function (dur, when, vol) { if (sfxBlock('riser')) return; casinoBarrelRiser(dur || 0.7, when || 0, vol == null ? 0.075 : vol + 0.02); };
    /* 일반(저배당) — 마티니 잔 "팅!" */
    sfx.winLow = function () {
      if (sfxBlock('winLow')) return;
      casinoTing(0, 0.075, 2093);
      casinoTing(0.075, 0.05, 2637);
      noiseHit(0.03, 0.028, 0.16, 'highpass', 7200, 0, 0.8);
    };
    /* 중급 — 포커 칩 셔플 와르르 + 브라스 소품 */
    sfx.winMid = function () {
      if (sfxBlock('winMid')) return;
      casinoChips(0, 0.095, 14, 0.46);
      casinoBrass(392, 0.20, 0.05, 0.05, { cut: 2400 });
      casinoBrass(493.9, 0.22, 0.05, 0.13, { cut: 2600 });
      casinoBrass(587.3, 0.30, 0.055, 0.21, { cut: 3000 });
      casinoTing(0.34, 0.055, 2093);
    };
    /* 고급 — 스파이 빅밴드 브라스 스팅 + 칩 샤워 */
    sfx.winHigh = function () {
      if (sfxBlock('winHigh')) return;
      casinoShot(0, 0.8);
      casinoBrass(138.6, 0.95, 0.085, 0.02, { cut: 1000, attack: 0.03, q: 1.8 });
      var br = [261.6, 329.6, 392.0, 466.2];
      for (var i = 0; i < br.length; i++) casinoBrass(br[i], 0.86, 0.058, 0.05 + i * 0.03, { cut: 2600, attack: 0.025 });
      var arp = [523.3, 622.3, 784.0, 932.3, 1046.5, 1244.5];
      for (var j = 0; j < arp.length; j++) casinoBrass(arp[j], 0.18, 0.055, 0.32 + j * 0.095, { cut: 3200, attack: 0.012 });
      casinoChips(0.5, 0.07, 10, 0.5);
      casinoTing(0.9, 0.06, 2093);
    };
    /* 잭팟 — 건배럴 줌 라이저 → 웅장한 스파이 브라스 팡파레 + 칩·다이아 폭포 */
    sfx.jackpot = function () {
      if (sfxBlock('jackpot')) return;
      casinoBarrelRiser(0.85, 0, 0.085);
      casinoShot(0.86, 1.0);
      var roll = [0.2, 0.32, 0.42, 0.5, 0.58, 0.65, 0.72, 0.78];
      for (var r = 0; r < roll.length; r++) casinoBrass(55 * (r % 2 ? 1.5 : 1), 0.09, 0.06 + r * 0.004, roll[r], { cut: 1400, attack: 0.01 });
      var fan = [392.0, 466.2, 587.3, 784.0, 932.3, 1174.7, 1568.0];
      for (var i = 0; i < fan.length; i++) {
        casinoBrass(fan[i], 0.24, 0.064, 0.92 + i * 0.11, { cut: 3200, attack: 0.012 });
        casinoBrass(fan[i] / 2, 0.24, 0.046, 0.92 + i * 0.11, { cut: 1300, attack: 0.014 });
      }
      casinoChips(1.7, 0.09, 16, 0.7);
      casinoShot(1.72, 0.9);
      var fin = [261.6, 392.0, 466.2, 587.3, 784.0, 1174.7];
      for (var f = 0; f < fin.length; f++) casinoBrass(fin[f], 1.5, 0.052, 1.72, { cut: 2800, attack: 0.03 });
      casinoChips(1.78, 0.075, 20, 1.2);
      casinoTing(1.74, 0.075, 2093); casinoTing(2.1, 0.06, 2637);
      noiseHit(1.3, 0.07, 1.72, 'highpass', 3600, 9500, 0.6);
    };
    /* 가로 3개 리치 — 권총 코킹 3연타 + 레이저 경고음 */
    sfx.reachHit = function () {
      if (sfxBlock('reachHit')) return;
      casinoLatch(0, 0.085, 2100, 0.035); casinoLatch(0.05, 0.09, 2500, 0.032); casinoLatch(0.1, 0.1, 2900, 0.04);
      tone(2860, 0.07, 'sine', 0.055, 0.16, { attack: 0.004 });
      tone(3740, 0.14, 'sine', 0.06, 0.25, { attack: 0.004 });
      tone(82, 0.28, 'sine', 0.17, 0, { to: 42, attack: 0.004 });
    };
    /* 리치 착지 — 대형 사격 임팩트 + 브라스 상승 */
    sfx.reachLand = function (hit, weight) {
      if (sfxBlock('reachLand')) return;
      var w = weight == null ? 1 : weight;
      casinoShot(0, 1.0 * w);
      casinoLatch(0.02, 0.07 * w, 2300, 0.035);
      if (hit) {
        casinoBrass(466.2, 0.26, 0.06 * w, 0.07, { cut: 2600, attack: 0.015 });
        casinoBrass(587.3, 0.32, 0.06 * w, 0.16, { cut: 2800, attack: 0.015 });
        casinoBrass(784.0, 0.42, 0.06 * w, 0.25, { cut: 3200, attack: 0.015 });
      }
    };
    /* 1~5단계 진입 순간 건배럴 회전 줌 + 레이저 스캔 (CasinoFx가 runDecisive로 호출) */
    sfx.barrelZoom = function (stage) {
      if (sfxBlock('barrelZoom')) return;
      casinoLatch(0, 0.11, 1700, 0.05);
      casinoBarrelRiser(0.62, 0.02, 0.065);
      casinoLatch(0.56, 0.12, 1300, 0.05);
      noiseHit(0.12, 0.09, 0.56, 'lowpass', 1400, 240, 0.9);
      casinoLaser(0.62, 0.05);
      if (stage === 5) { casinoBrass(196, 0.5, 0.06, 0.62, { cut: 1800, attack: 0.02 }); casinoBrass(261.6, 0.5, 0.06, 0.64, { cut: 2200, attack: 0.02 }); }
    };
  }
  /* v35 — 4호기 카지노 로열: 기존 mp3 샘플(말울음 whinny·neigh / 경마 트럼펫 bugle)을 쓰지 않고
     같은 호출 지점에서 스파이 빅밴드 음색(브라스 스팅·팡파레·칩 셔플)을 Web Audio로 직접 합성한다 */
  function casinoSample(key, vol, delay) {
    if (!state.sound) return;
    var dec = decisiveDepth > 0;
    if (!dec && sfxBlock('sample:' + key)) return;
    var c = ac(); if (!c) return;
    var w = delay || 0;
    var g = clamp((vol == null ? 0.45 : vol) / 0.45, 0.25, 1.25);
    if (key === 'whinny') {
      /* 3단계 진입 — 스파이 빅밴드 브라스 스팅 + 레이저 */
      casinoLatch(w, 0.085 * g, 2100, 0.04);
      casinoBrass(233.1, 0.28, 0.062 * g, w + 0.02, { cut: 2200, attack: 0.012 });
      casinoBrass(311.1, 0.28, 0.055 * g, w + 0.08, { cut: 2400, attack: 0.012 });
      casinoBrass(466.2, 0.36, 0.058 * g, w + 0.14, { cut: 3000, attack: 0.012 });
      casinoLaser(w + 0.3, 0.045 * g);
    } else if (key === 'neigh') {
      /* 4단계 진입 · BIG WIN — 긴장 고조 브라스 + 칩 셔플 */
      casinoBrass(155.6, 0.5, 0.065 * g, w, { cut: 1400, attack: 0.02 });
      casinoBrass(233.1, 0.42, 0.058 * g, w + 0.1, { cut: 2200, attack: 0.015, to: 311.1 });
      casinoBrass(349.2, 0.42, 0.055 * g, w + 0.2, { cut: 2600, attack: 0.015 });
      casinoChips(w + 0.05, 0.06 * g, 8, 0.36);
    } else if (key === 'bugle') {
      /* MEGA WIN · 잭팟 — 스파이 그랜드 브라스 팡파레 */
      var seq = [392.0, 466.2, 587.3, 698.5, 784.0, 932.3, 1174.7];
      for (var i = 0; i < seq.length; i++) {
        casinoBrass(seq[i], 0.20, 0.054 * g, w + i * 0.105, { cut: 3200, attack: 0.012 });
        casinoBrass(seq[i] / 2, 0.20, 0.04 * g, w + i * 0.105, { cut: 1400, attack: 0.014 });
      }
      casinoChips(w + 0.2, 0.065 * g, 12, 0.6);
      casinoTing(w + 0.74, 0.06 * g, 2093);
    }
  }
  /* --- 말울음(히이잉!) · 경마장 트럼펫 팡파레 샘플 (레드마컵·고스톱 자산 재사용)
         v13: new Audio() 직접 출력 폐지 — decodeAudioData → AudioBufferSourceNode → gain(0.30~0.40) → 단일 그래프(mixSum) --- */
  var SAMPLES = { whinny: 'sfx/short-whinny.mp3', neigh: 'sfx/go-neigh.mp3', bugle: 'sfx/entry-bugle.mp3' };
  var sampleBuffers = {}, sampleDecode = {}, samplePlaying = [];
  function loadSampleBuffer(key, c) {
    if (!c) c = AC;
    var url = SAMPLES[key];
    if (!url || !c || c.state === 'closed') return Promise.reject(new Error('no-sample-ctx'));
    var hit = sampleBuffers[key];
    if (hit && hit.rate === c.sampleRate) return Promise.resolve(hit.buf);
    if (sampleDecode[key]) return sampleDecode[key];
    var p = fetch(url).then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.arrayBuffer(); })
      .then(function (ab) {
        return new Promise(function (res, rej) {
          try {
            var pr = c.decodeAudioData(ab, function (b) { res(b); }, function (e) { rej(e || new Error('decode')); });
            if (pr && pr.then) pr.then(res, rej);
          } catch (e) { rej(e); }
        });
      })
      .then(function (buf) { sampleBuffers[key] = { buf: buf, rate: c.sampleRate }; delete sampleDecode[key]; return buf; },
            function (err) { delete sampleDecode[key]; throw err; });
    sampleDecode[key] = p;
    return p;
  }
  /* v33 — 3호기 야인시대: 기존 mp3 샘플(말울음 whinny·neigh / 경마 트럼펫 bugle)을 쓰지 않고
     같은 호출 지점에서 1940 느와르 음색(극장 종 · 브라스 스팅 · 스윙 팡파레)을 Web Audio로 직접 합성한다 */
  function yainSample(key, vol, delay) {
    if (!state.sound) return;
    var dec = decisiveDepth > 0;
    if (!dec && sfxBlock('sample:' + key)) return;
    var c = ac(); if (!c) return;
    var w = delay || 0;
    var g = clamp((vol == null ? 0.45 : vol) / 0.45, 0.25, 1.25);
    if (key === 'whinny') {
      /* 3단계 진입 — 옛 극장 종소리(징) + 팀파니 */
      yainBell(880, 0.95, 0.07 * g, w);
      yainBell(1174.7, 0.72, 0.048 * g, w + 0.14);
      yainTimpani(65.4, w, 0.13 * g);
    } else if (key === 'neigh') {
      /* 4단계 진입 · BIG WIN — 브라스 스팅 + 스네어 필 */
      yainBrass(233.1, 0.30, 0.065 * g, w, { cut: 2000, attack: 0.012, to: 261.6 });
      yainBrass(349.2, 0.30, 0.055 * g, w + 0.06, { cut: 2200, attack: 0.012 });
      yainSnare(w, 0.06 * g, 1.0); yainSnare(w + 0.1, 0.05 * g, 1.08);
    } else if (key === 'bugle') {
      /* MEGA WIN · 잭팟 — 1940 스윙 브라스 팡파레 */
      var seq = [392.0, 466.2, 587.3, 698.5, 784.0, 932.3, 1174.7];
      for (var i = 0; i < seq.length; i++) {
        yainBrass(seq[i], 0.20, 0.052 * g, w + i * 0.105, { cut: 3000, attack: 0.012 });
        yainBrass(seq[i] / 2, 0.20, 0.038 * g, w + i * 0.105, { cut: 1300, attack: 0.014 });
      }
      yainCymbal(w + 0.74, 0.07 * g, 0.9);
      yainTimpani(73.4, w + 0.74, 0.16 * g);
    }
  }
  function playSample(key, vol, delay) {
    if (IS_YAIN) { yainSample(key, vol, delay); return; }
    if (IS_CASINO) { casinoSample(key, vol, delay); return; }
    if (!state.sound) return;
    var src = SAMPLES[key]; if (!src) return;
    var dec = decisiveDepth > 0;                /* v14 B안: 결정적 구간(runDecisive)에서 부른 샘플만 통과 */
    if (!dec && sfxBlock('sample:' + key)) return;
    var go = function (retry) {
      if (!state.sound) return;
      if (!dec && decisiveDepth === 0 && activeStage >= 1) { SFX_GATE.lateDropped++; return; }   /* 디코드 늦게 끝난 잔 샘플 */
      var c = ac(); if (!c) return;
      var hit = sampleBuffers[key];
      if (!hit || hit.rate !== c.sampleRate) {
        if (retry) return;
        loadSampleBuffer(key, c).then(function () { go(true); }, function () {});
        return;
      }
      try {
        var g = clamp((vol == null ? 0.5 : vol) * 0.8, 0.05, 0.40);      /* 통합 그래프 gain 0.30~0.40 */
        var node = c.createBufferSource(); node.buffer = hit.buf;
        var gn = c.createGain(); gn.gain.value = 0.0001;                 /* gain 0에서 시작 */
        var t0 = c.currentTime + 0.005;
        gn.gain.setValueAtTime(0.0001, t0);
        gn.gain.linearRampToValueAtTime(g, t0 + 0.012);                  /* 12ms attack — 시작 팝 방지 */
        node.connect(gn); gn.connect(audioMix(c));
        node.start(t0);
        var rec = { key: key, node: node, gain: gn };
        samplePlaying.push(rec);
        node.onended = function () {
          var i = samplePlaying.indexOf(rec); if (i >= 0) samplePlaying.splice(i, 1);
          try { gn.disconnect(); } catch (e) {}
        };
      } catch (e) {}
    };
    if (delay) setTimeout(function () { if (dec) runDecisive(function () { go(false); }, 'sample-delayed:' + key); else go(false); }, delay * 1000); else go(false);
  }
  function stopSamples() {
    var c = AC;
    for (var i = 0; i < samplePlaying.length; i++) {
      var r = samplePlaying[i];
      try {
        if (c && c.state !== 'closed') {
          r.gain.gain.cancelScheduledValues(c.currentTime);
          r.gain.gain.setValueAtTime(Math.max(0.0001, r.gain.gain.value), c.currentTime);
          r.gain.gain.linearRampToValueAtTime(0.0001, c.currentTime + 0.05);
          r.node.stop(c.currentTime + 0.07);
        } else r.node.stop();
      } catch (e) {}
    }
    samplePlaying.length = 0;
  }

  /* ============================================================
     v15 — 1단계(🔴 빨강)·2단계(🟠 주황) 꽝 전용 축하 음악(A안) — 단계별 독립 버퍼
     · 1단계 = audio/stage1-bonus-fanfare.mp3 (7.97초) · 2단계 = audio/stage2-bonus-fanfare.mp3 (8.80초)
     · AudioBufferSourceNode 단일 그래프: decodeAudioData → gain(cfg.gain=1.0) → audioMix(mixSum)
       → 천장 리미터(threshold -4dB) → 출력 → destination
     · 해당 단계 BGM은 Bgm.holdForFanfare()로 0.12초 페이드아웃 후 완전 정지 — 팡파레는 그 정지 시각에 정확히 단독 시작(겹침 0)
     · 재생 중 activeStage>=1 이라 sfxBus 잔효과음 게이트는 그대로 차단(다른 소리 0)
     ============================================================ */
  function newFanfareState() { return { buf: null, ctx: null, decodeP: null, decodeCtx: null, active: null, last: null, playCount: 0 }; }
  var fanfares = { 1: newFanfareState(), 2: newFanfareState(), 3: newFanfareState(), 4: newFanfareState(), 5: newFanfareState() };
  function loadFanfareBuffer(stage, c) {
    var cfg = STAGE_FANFARE[stage], fs = fanfares[stage];
    if (!cfg || !fs) return Promise.reject(new Error('no-stage-fanfare'));
    if (!c) c = AC;
    if (!c || c.state === 'closed') return Promise.reject(new Error('no-audio-context'));
    if (fs.buf && fs.ctx === c) return Promise.resolve(fs.buf);
    if (fs.decodeP && fs.decodeCtx === c) return fs.decodeP;
    fs.decodeCtx = c;
    var p = fetch(cfg.file).then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.arrayBuffer(); })
      .then(function (ab) {
        return new Promise(function (res, rej) {
          try {
            var pr = c.decodeAudioData(ab, function (b) { res(b); }, function (e) { rej(e || new Error('decodeAudioData')); });
            if (pr && pr.then) pr.then(res, rej);
          } catch (e) { rej(e); }
        });
      })
      .then(function (buf) { fs.buf = buf; fs.ctx = c; fs.decodeP = null; return buf; },
            function (err) { fs.decodeP = null; throw err; });
    fs.decodeP = p;
    return p;
  }
  /* 팡파레 단독 재생 — startAtAc(AC 시각)에 정확히 시작. 반환: 재생 레코드 */
  function playStageFanfare(stage, startAtAc, opt) {
    opt = opt || {};
    var cfg = STAGE_FANFARE[stage], fs = fanfares[stage];
    if (!cfg || !fs) return null;
    var c = AC;
    if (!state.sound || !c || c.state === 'closed') return null;
    var buf = fs.buf;
    if (!buf || fs.ctx !== c) return null;
    var node = c.createBufferSource(); node.buffer = buf;
    var gn = c.createGain(); gn.gain.value = cfg.gain;
    node.connect(gn); gn.connect(audioMix(c));          /* mixSum -> -4dB limiter -> out -> destination */
    var t0 = Math.max(c.currentTime + 0.003, Number(startAtAc) || 0);
    /* v15 3단계 D안 — 0.22s equal-power(sin) fade-in: BGM 페이드아웃과 겹치는 크로스페이드(끊김 0) */
    var fadeIn = Math.max(0, Math.min(Number(opt.fadeIn) || 0, buf.duration * 0.5));
    var curveOk = false;
    if (fadeIn > 0.01) {
      var fn = Math.max(16, Math.round(fadeIn * 120));
      var curve = new Float32Array(fn);
      for (var fi = 0; fi < fn; fi++) { var fth = (fi / (fn - 1)) * Math.PI / 2; curve[fi] = Math.max(0.0001, cfg.gain * Math.sin(fth)); }
      try { gn.gain.setValueCurveAtTime(curve, t0, fadeIn); curveOk = true; }
      catch (eF) { try { gn.gain.cancelScheduledValues(t0); gn.gain.setValueAtTime(0.0001, t0); gn.gain.linearRampToValueAtTime(cfg.gain, t0 + fadeIn); curveOk = true; } catch (eF2) {} }
    }
    try { node.start(t0); } catch (e) { return null; }
    var rec = { node: node, gain: gn, stage: stage, startAc: t0, startPerf: Math.round(performance.now() + (t0 - c.currentTime) * 1000), endAc: t0 + buf.duration, dur: buf.duration, gainValue: cfg.gain, file: cfg.file, ended: false, stopAc: 0, fadeIn: fadeIn, curveOk: curveOk };
    node.onended = function () { rec.ended = true; try { gn.disconnect(); } catch (e) {} if (fs.active === rec) fs.active = null; };
    fs.active = rec; fs.last = rec; fs.playCount++;
    return rec;
  }
  /* 검증용 — 팡파레 현재 상태(그래프·게인·잔여) */
  function fanfareStatus(stage) {
    stage = stage || 1;
    var cfg = STAGE_FANFARE[stage], fs = fanfares[stage];
    var rec = fs.active || fs.last;
    var c = AC;
    var now = c ? c.currentTime : 0;
    var elapsed = rec ? Math.max(0, now - rec.startAc) : 0;
    return {
      stage: stage, file: cfg.file, bufDur: fs.buf ? +fs.buf.duration.toFixed(3) : 0, decoded: !!fs.buf, ctxSame: fs.ctx === c,
      playCount: fs.playCount, playing: !!(fs.active && rec && !rec.ended),
      gain: rec ? +rec.gain.gain.value.toFixed(4) : null, gainCfg: cfg.gain,
      startAc: rec ? +rec.startAc.toFixed(4) : null, startPerf: rec ? rec.startPerf : null, endAc: rec ? +rec.endAc.toFixed(4) : null,
      elapsedSec: +elapsed.toFixed(3), ended: rec ? !!rec.ended : null, connectedToMix: !!(rec && fs.ctx === c),
      beatsMs: cfg.beats.slice(), leadMs: cfg.lead, codaMs: cfg.coda, fadeSec: STAGE_FAN_HOLD_SEC, crossSec: STAGE_FAN_CROSS_SEC, crossLeadSec: STAGE_FAN_CROSS_LEAD, label: cfg.label, total: cfg.total,
      fadeIn: rec ? rec.fadeIn : null, expoRamp: rec ? !!rec.curveOk : null, gainValue: rec ? rec.gainValue : null
    };
  }

  /* ============================================================
     배경음악(BGM) — 단계별 웅장·희망·두근거림 진화 사운드트랙 (0→5단계)
     · Web Audio 실시간 합성(외부 음원 파일 0) · 모든 단계가 제자리에서 심리스 무한 루프
     · 0단계(기본 시안) : 기존 그대로 — 75 BPM · 12마디(38.4초) D 도리안 미스틱 사이버 루프
     · 1단계(빨강·설렘의 시작) : 92 BPM · 4마디  D–G–Bm–A · 따뜻한 상승 패드 + 두근 하트비트 + 희망 상승 벨 선율
     · 2단계(주황·고조)       : 102 BPM · 8마디 D–A–Bm–G–D/F#–G–A–Asus4 · 브라스 웜 코드 + 풍성한 하트비트 + 반짝 옥타브 아르페지오
     · 3단계(노랑·웅장한 전개) : 112 BPM · 8마디 G–A–Bm–D–G–A–Bm–A · 스트링/브라스 스웰 + 몰아치는 서브베이스 + 도약하는 희망 선율
     · 4단계(초록·클라이맥스) : 124 BPM · 8마디 Bm–G–D–A–Bm–G–A–A · 풀 오케스트라 신스 코드 + 긴박한 더블 하트비트 + 영웅 리드
     · 5단계(파랑·잭팟)       : 128 BPM · 8마디 D–A–Bm–G–D–A–G–A · 환희의 메이저 팡파레 + 폭발적 저음 + 반짝이는 고음 아르페지오
     · setStage(s) : 0.9초 크로스페이드로 매끄럽게 전환 — 단계가 끝날 때까지 계속 재생
     · 첫 클릭/터치 시작 · 소리 OFF 완전 정지 · 탭 숨김 일시정지/복귀 재개 · 리치 롱스핀 duck() 유지
     ============================================================ */
  var Bgm = (function () {
    var VOL = 0.20;                /* BGM 마스터 — 선형 헤드룸 유지 (v10: 0.17 → 0.20) */
    var DUCK_MUL = 0.60;          /* 리치 롱 스핀 중 BGM 덕킹 감쇠율 — 0.32는 뚝 끊긴 느낌이라 0.60으로 완화 */
    var XFADE = 0.9;              /* 단계 전환 크로스페이드(초) */
    var SPS = 16;                 /* 마디당 16스텝(16분음표) */

    function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
    function lcg(seed) {
      var s = ((seed + 1) * 2654435761) >>> 0;
      return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    }
    function C(bass, notes) { return { bass: bass, notes: notes }; }
    function poolOf(ch, lo, hi) {
      var pool = [], i, m;
      for (i = 0; i < ch.notes.length; i++) {
        m = ch.notes[i];
        while (m < lo) m += 12;
        while (m <= hi) { if (pool.indexOf(m) < 0) pool.push(m); m += 12; }
      }
      pool.sort(function (a, b) { return a - b; });
      return pool;
    }

    /* ============================================================
       0단계 — 기본 시안 (기존 38.4초 D 도리안 미스틱 루프 · 음색·음량 그대로)
       ============================================================ */
    var M_BEAT = 0.8;             /* 75 BPM */
    var M_BAR = M_BEAT * 4;       /* 3.2초 */
    var M_CHORDS = [
      { bass: 38, notes: [50, 57, 60, 64, 65] },   /* Dm9        */
      { bass: 34, notes: [46, 53, 57, 60, 64] },   /* B♭maj7(♯11) */
      { bass: 41, notes: [53, 57, 60, 64, 67] },   /* Fmaj9      */
      { bass: 36, notes: [48, 55, 62, 64, 67] },   /* Cadd9      */
      { bass: 38, notes: [50, 57, 60, 64, 69] },   /* Dm9        */
      { bass: 43, notes: [43, 50, 58, 62, 65] },   /* Gm7        */
      { bass: 34, notes: [46, 53, 57, 60, 64] },   /* B♭maj7(♯11) */
      { bass: 36, notes: [48, 55, 57, 62, 64] },   /* C6/9       */
      { bass: 45, notes: [45, 52, 55, 60, 64] },   /* Am7        */
      { bass: 38, notes: [50, 57, 60, 64, 65] },   /* Dm9        */
      { bass: 43, notes: [43, 50, 58, 62, 65] },   /* Gm7        */
      { bass: 33, notes: [45, 52, 57, 62, 64] }    /* Asus4 → Dm9 */
    ];
    var M_PLANS = {};
    function mysticPlan(bar) {
      if (M_PLANS[bar]) return M_PLANS[bar];
      var ch = M_CHORDS[bar], pool = [], i, m;
      for (i = 0; i < ch.notes.length; i++) {
        m = ch.notes[i];
        while (m < 64) m += 12;
        while (m <= 88) { if (pool.indexOf(m) < 0) pool.push(m); m += 12; }
      }
      pool.sort(function (a, b) { return a - b; });
      var rnd = lcg(bar + 7), out = [], idx = Math.floor(rnd() * pool.length);
      for (var s = 0; s < SPS; s++) {
        var p = rnd(), on;
        if (s === 0) on = true;
        else if (s % 4 === 0) on = p < 0.82;
        else if (s % 4 === 2) on = p < 0.46;
        else on = p < 0.075;
        if (!on) continue;
        idx = clamp(idx + (rnd() < 0.5 ? -1 : 1) * (1 + Math.floor(rnd() * 2)), 0, pool.length - 1);
        var acc = (s % 4 === 0) ? 1 : 0.7;
        out.push({ s: s, midi: pool[idx], vel: acc * (0.72 + rnd() * 0.28) });
      }
      M_PLANS[bar] = out;
      return out;
    }
    function mysticPad(c, st, ch, t) {
      var dur = M_BAR + 1.7;
      var f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.7;
      f.frequency.setValueAtTime(600, t);
      f.frequency.linearRampToValueAtTime(1550, t + M_BAR * 0.55);
      f.frequency.linearRampToValueAtTime(720, t + dur);
      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.155, t + 1.25);
      g.gain.setValueAtTime(0.155, t + M_BAR - 0.35);
      eRamp(g.gain, 0.0005, t + dur, c);
      f.connect(g); g.connect(st.dry); g.connect(st.wetIn);
      for (var i = 0; i < ch.notes.length; i++) {
        var fr = mtof(ch.notes[i]);
        var o1 = c.createOscillator(); o1.type = 'triangle'; o1.frequency.value = fr; o1.detune.value = -6 - i * 1.3;
        var o2 = c.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = fr; o2.detune.value = 5 + i * 1.1;
        var g1 = c.createGain(); g1.gain.value = 0.32;
        var g2 = c.createGain(); g2.gain.value = 0.11;
        o1.connect(g1); g1.connect(f); o2.connect(g2); g2.connect(f);
        o1.start(t); o2.start(t); o1.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
      }
      /* 낮은 베이스 — 둥근 사인 + 옅은 트라이앵글 */
      var bf = mtof(ch.bass);
      var bg = c.createGain();
      bg.gain.setValueAtTime(0.0001, t);
      bg.gain.linearRampToValueAtTime(0.26, t + 0.5);
      bg.gain.setValueAtTime(0.26, t + M_BAR - 0.25);
      eRamp(bg.gain, 0.0005, t + M_BAR + 0.9, c);
      bg.connect(st.dry); bg.connect(st.wetIn);
      var b1 = c.createOscillator(); b1.type = 'sine'; b1.frequency.value = bf;
      var b2 = c.createOscillator(); b2.type = 'triangle'; b2.frequency.value = bf * 2;
      var b2g = c.createGain(); b2g.gain.value = 0.18;
      b1.connect(bg); b2.connect(b2g); b2g.connect(bg);
      b1.start(t); b2.start(t); b1.stop(t + M_BAR + 0.95); b2.stop(t + M_BAR + 0.95);
    }
    function mysticBell(c, st, midi, t, vel) {
      var fr = mtof(midi), v = 0.21 * vel;
      var o1 = c.createOscillator(); o1.type = 'sine'; o1.frequency.value = fr;
      var o2 = c.createOscillator(); o2.type = 'sine'; o2.frequency.value = fr * 2.01;
      var o3 = c.createOscillator(); o3.type = 'triangle'; o3.frequency.value = fr * 3.0;
      var g1 = c.createGain(); g1.gain.setValueAtTime(0.0001, t);
      eRamp(g1.gain, v, t + 0.012, c);
      eRamp(g1.gain, 0.0003, t + 2.0, c);
      var g2 = c.createGain(); g2.gain.setValueAtTime(0.0001, t);
      eRamp(g2.gain, v * 0.30, t + 0.01, c);
      eRamp(g2.gain, 0.0003, t + 0.85, c);
      var g3 = c.createGain(); g3.gain.setValueAtTime(0.0001, t);
      eRamp(g3.gain, v * 0.11, t + 0.008, c);
      eRamp(g3.gain, 0.0003, t + 0.38, c);
      o1.connect(g1); o2.connect(g2); o3.connect(g3);
      g1.connect(st.bellBus); g2.connect(st.bellBus); g3.connect(st.bellBus);
      o1.start(t); o2.start(t); o3.start(t);
      o1.stop(t + 2.05); o2.stop(t + 0.9); o3.stop(t + 0.42);
    }
    function emitMystic(c, st, def, bar, s, t) {
      if (s === 0) mysticPad(c, st, def.chords[bar], t);
      var plan = mysticPlan(bar);
      for (var i = 0; i < plan.length; i++) if (plan[i].s === s) mysticBell(c, st, plan[i].midi, t, plan[i].vel);
    }

    /* ============================================================
       1~5단계 공용 악기
       ============================================================ */
    /* 따뜻한 시네마틱 패드 — 화음 + 낮은 베이스 */
    function padGrand(c, st, ch, t, o) {
      var dur = o.dur;
      var f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.6;
      f.frequency.setValueAtTime(o.cut0, t);
      f.frequency.linearRampToValueAtTime(o.cut1, t + dur * 0.5);
      f.frequency.linearRampToValueAtTime(o.cut2, t + dur);
      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(o.level, t + o.attack);
      g.gain.setValueAtTime(o.level, t + Math.max(o.attack + 0.05, dur - o.rel));
      eRamp(g.gain, 0.0005, t + dur, c);
      f.connect(g); g.connect(st.dry); g.connect(st.wetIn);
      for (var i = 0; i < ch.notes.length; i++) {
        var fr = mtof(ch.notes[i] + (o.oct || 0));
        var o1 = c.createOscillator(); o1.type = 'triangle'; o1.frequency.value = fr; o1.detune.value = -6 - i * 1.3;
        var o2 = c.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = fr; o2.detune.value = 5 + i * 1.1;
        var g1 = c.createGain(); g1.gain.value = 0.30;
        var g2 = c.createGain(); g2.gain.value = o.saw == null ? 0.10 : o.saw;
        o1.connect(g1); g1.connect(f); o2.connect(g2); g2.connect(f);
        o1.start(t); o2.start(t); o1.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
      }
      if (o.bass) {
        var bf = mtof(ch.bass);
        var bg = c.createGain();
        bg.gain.setValueAtTime(0.0001, t);
        bg.gain.linearRampToValueAtTime(o.bass, t + 0.35);
        bg.gain.setValueAtTime(o.bass, t + Math.max(0.4, dur - 0.45));
        eRamp(bg.gain, 0.0005, t + dur, c);
        bg.connect(st.dry); bg.connect(st.wetIn);
        var b1 = c.createOscillator(); b1.type = 'sine'; b1.frequency.value = bf;
        var b2 = c.createOscillator(); b2.type = 'triangle'; b2.frequency.value = bf * 2;
        var b2g = c.createGain(); b2g.gain.value = 0.18;
        b1.connect(bg); b2.connect(b2g); b2g.connect(bg);
        b1.start(t); b2.start(t); b1.stop(t + dur + 0.05); b2.stop(t + dur + 0.05);
      }
    }
    /* 현악 스웰 — 높은 옥타브의 쏘잉 현 */
    function strings(c, st, midi, t, dur, vel, o) {
      o = o || {};
      var fr = mtof(midi + (o.oct || 0));
      var f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.5;
      f.frequency.setValueAtTime(o.c0 || 900, t);
      f.frequency.linearRampToValueAtTime(o.c1 || 3200, t + dur * 0.6);
      f.frequency.linearRampToValueAtTime(o.c2 || 1800, t + dur);
      var g = c.createGain();
      var v = (o.level || 0.05) * vel;
      var atk = o.attack || 0.42;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(v, t + atk);
      g.gain.setValueAtTime(v, t + Math.max(atk + 0.05, dur - 0.3));
      eRamp(g.gain, 0.0004, t + dur + 0.25, c);
      f.connect(g); g.connect(st.dry); g.connect(st.wetIn);
      var specs = [-8, 0, 7];
      for (var i = 0; i < 3; i++) {
        var os = c.createOscillator(); os.type = 'sawtooth'; os.frequency.value = fr; os.detune.value = specs[i];
        var og = c.createGain(); og.gain.value = i === 1 ? 0.5 : 0.36;
        os.connect(og); og.connect(f);
        os.start(t); os.stop(t + dur + 0.3);
      }
    }
    /* 브라스 — 따뜻하게 불어오르는 금관 */
    function brass(c, st, midi, t, dur, vel, o) {
      o = o || {};
      var fr = mtof(midi + (o.oct || 0));
      var v = (o.level || 0.08) * vel;
      var f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 1.0;
      f.frequency.setValueAtTime(o.c0 || 420, t);
      eRamp(f.frequency, Math.max(500, o.c1 || 2000), t + 0.08, c);
      eRamp(f.frequency, Math.max(300, o.c2 || 850), t + Math.max(0.16, dur), c);
      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(v, t + 0.055);
      g.gain.linearRampToValueAtTime(v * 0.72, t + Math.max(0.1, dur * 0.55));
      eRamp(g.gain, 0.0004, t + dur + 0.2, c);
      f.connect(g); g.connect(st.dry); g.connect(st.wetIn);
      var types = ['sawtooth', 'sawtooth', 'triangle'], dets = [-6, 7, 0], gs = [0.5, 0.5, 0.42];
      for (var i = 0; i < 3; i++) {
        var os = c.createOscillator(); os.type = types[i]; os.frequency.value = fr; os.detune.value = dets[i];
        var og = c.createGain(); og.gain.value = gs[i];
        os.connect(og); og.connect(f);
        os.start(t); os.stop(t + dur + 0.24);
      }
    }
    function brassChord(c, st, ch, t, dur, vel, o) {
      o = o || {};
      var from = o.from || 0;
      var gap = o.gap == null ? 0.012 : o.gap;
      for (var i = from; i < ch.notes.length; i++) {
        brass(c, st, ch.notes[i], t + (i - from) * gap, dur, vel * (i === ch.notes.length - 1 ? 1.0 : 0.86), o);
      }
    }
    /* 서브베이스 펄스 — 몰아치는 저음 */
    function subPulse(c, st, midi, t, dur, vel, o) {
      o = o || {};
      var fr = mtof(midi);
      var v = 0.25 * vel;
      var atk = o.attack || 0.018;
      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(v, t + atk);
      g.gain.setValueAtTime(v, t + Math.max(atk + 0.02, dur * 0.62));
      eRamp(g.gain, 0.0004, t + dur, c);
      g.connect(st.dry); g.connect(st.wetIn);
      var o1 = c.createOscillator(); o1.type = 'sine'; o1.frequency.value = fr;
      var o2 = c.createOscillator(); o2.type = 'triangle'; o2.frequency.value = fr * 2;
      var g2 = c.createGain(); g2.gain.value = 0.2;
      o1.connect(g); o2.connect(g2); g2.connect(g);
      o1.start(t); o1.stop(t + dur + 0.03); o2.start(t); o2.stop(t + dur + 0.03);
    }
    /* 심장 박동 '두근' · 쿵 */
    function thump(c, st, t, f0, f1, dur, vol) {
      var o = c.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(f0, t);
      eRamp(o.frequency, f1, t + dur * 0.85, c);
      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      eRamp(g.gain, Math.max(0.0005, vol), t + 0.009, c);
      eRamp(g.gain, 0.0003, t + dur, c);
      o.connect(g); g.connect(st.dry);
      o.start(t); o.stop(t + dur + 0.03);
    }
    function heart(c, st, t, s) {
      thump(c, st, t, 74, 42, 0.15, 0.30 * s);
      thump(c, st, t + 0.152, 64, 37, 0.13, 0.21 * s);
    }
    /* 노이즈 타격 (햇·스네어·셰이커) */
    function perc(c, st, t, vol, ftype, freq, dur, q, wet) {
      var src = c.createBufferSource(); src.buffer = getNoise(c); src.loop = true;
      var f = c.createBiquadFilter(); f.type = ftype || 'highpass';
      f.frequency.value = freq || 6000; f.Q.value = q == null ? 0.7 : q;
      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      eRamp(g.gain, Math.max(0.0004, vol), t + 0.004, c);
      eRamp(g.gain, 0.0003, t + dur, c);
      src.connect(f); f.connect(g); g.connect(st.dry);
      if (wet) { var gw = c.createGain(); gw.gain.value = 0.28; g.connect(gw); gw.connect(st.wetIn); }
      src.start(t, Math.random() * 0.4); src.stop(t + dur + 0.03);
    }
    function kick(c, st, t, s) {
      thump(c, st, t, 122, 46, 0.14, 0.30 * s);
      perc(c, st, t, 0.05 * s, 'highpass', 3800, 0.028, 0.7, false);
    }
    /* 크리스탈 벨 / 반짝임 — bellBus(에코)로 */
    function chime(c, st, midi, t, vel, o) {
      o = o || {};
      var fr = mtof(midi + (o.oct || 0)), v = (o.gain || 0.15) * vel, dur = o.dur || 1.8;
      var g1 = c.createGain(); g1.gain.setValueAtTime(0.0001, t);
      eRamp(g1.gain, Math.max(0.0003, v), t + 0.014, c); eRamp(g1.gain, 0.0003, t + dur, c);
      var g2 = c.createGain(); g2.gain.setValueAtTime(0.0001, t);
      eRamp(g2.gain, Math.max(0.0003, v * 0.26), t + 0.012, c); eRamp(g2.gain, 0.0003, t + dur * 0.45, c);
      var g3 = c.createGain(); g3.gain.setValueAtTime(0.0001, t);
      eRamp(g3.gain, Math.max(0.0003, v * 0.09), t + 0.008, c); eRamp(g3.gain, 0.0003, t + dur * 0.22, c);
      var o1 = c.createOscillator(); o1.type = o.type || 'sine'; o1.frequency.value = fr;
      var o2 = c.createOscillator(); o2.type = 'sine'; o2.frequency.value = fr * 2.005;
      var o3 = c.createOscillator(); o3.type = 'triangle'; o3.frequency.value = fr * 3.01;
      o1.connect(g1); o2.connect(g2); o3.connect(g3);
      var dest = o.dry ? st.dry : st.bellBus;
      g1.connect(dest); g2.connect(dest); g3.connect(dest);
      o1.start(t); o2.start(t); o3.start(t);
      o1.stop(t + dur + 0.05); o2.stop(t + dur * 0.47 + 0.05); o3.stop(t + dur * 0.24 + 0.05);
    }
    /* 영웅 리드 — 비브라토가 살아있는 활기찬 리드 (3~5단계) */
    function lead(c, st, midi, t, dur, vel, o) {
      o = o || {};
      var fr = mtof(midi + (o.oct || 0)), v = (o.gain || 0.07) * vel;
      var f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.7;
      f.frequency.setValueAtTime(o.c0 || 900, t);
      f.frequency.linearRampToValueAtTime(o.c1 || 3600, t + Math.min(0.3, dur * 0.45));
      f.frequency.linearRampToValueAtTime(o.c2 || 1900, t + dur);
      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(v, t + 0.05);
      g.gain.linearRampToValueAtTime(v * 0.8, t + Math.max(0.08, dur - 0.12));
      eRamp(g.gain, 0.0004, t + dur + 0.26, c);
      f.connect(g); g.connect(st.dry); g.connect(st.wetIn);
      var lfo = c.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = o.rate || 5.4;
      var lg = c.createGain(); lg.gain.value = o.vib == null ? 9 : o.vib;
      lfo.connect(lg);
      var ts = ['sawtooth', 'sawtooth', 'triangle'], ds = [-6, 7, 0], gs = [0.55, 0.42, 0.5];
      for (var i = 0; i < 3; i++) {
        var os = c.createOscillator(); os.type = ts[i]; os.frequency.value = fr; os.detune.value = ds[i];
        lg.connect(os.detune);
        var og = c.createGain(); og.gain.value = gs[i];
        os.connect(og); og.connect(f);
        os.start(t); os.stop(t + dur + 0.3);
      }
      lfo.start(t); lfo.stop(t + dur + 0.32);
    }

    /* ============================================================
       1단계 · 빨강 — 설렘의 시작 / 기대 점화 (92 BPM · 4마디 · D–G–Bm–A)
       ============================================================ */
    var S1_CH = [
      C(38, [50, 57, 62, 64, 66]),   /* Dadd9 */
      C(43, [55, 59, 62, 66, 69]),   /* Gmaj9 */
      C(47, [54, 57, 62, 66, 69]),   /* Bm7   */
      C(45, [52, 57, 61, 64, 69])    /* A     */
    ];
    var S1_MEL = [
      [[0, 74], [4, 78], [8, 81], [12, 78]],
      [[0, 79], [4, 83], [8, 86], [12, 83]],
      [[0, 81], [4, 78], [8, 74], [12, 78]],
      [[0, 76], [4, 81], [8, 85], [12, 81]]
    ];
    function emitS1(c, st, def, bar, s, t) {
      var ch = def.chords[bar], beat = def.beat;
      if (s === 0) {
        padGrand(c, st, ch, t, { dur: def.bar + 1.5, attack: 0.95, rel: 0.5, level: 0.15, cut0: 620, cut1: 1500, cut2: 780, bass: 0.20 });
        heart(c, st, t, 0.95);
        subPulse(c, st, ch.bass, t, beat * 1.6, 0.55, { attack: 0.12 });
      } else if (s === 8) {
        heart(c, st, t, 0.78);
        subPulse(c, st, ch.bass, t, beat * 1.4, 0.42, { attack: 0.12 });
      } else if (s === 4 || s === 12) {
        perc(c, st, t, 0.028, 'bandpass', 1500, 0.05, 1.0, true);   /* 부드러운 셰이커 */
      }
      var m = S1_MEL[bar % 4];
      for (var i = 0; i < m.length; i++) if (m[i][0] === s) chime(c, st, m[i][1], t, i === 0 ? 1.0 : 0.78, { gain: 0.15, dur: 2.0 });
    }

    /* ============================================================
       2단계 · 주황 — 고조 / 기대 상승 (102 BPM · 8마디 · D–A–Bm–G–D/F#–G–A–Asus4)
       ============================================================ */
    var S2_CH = [
      C(38, [50, 57, 62, 66, 69]),   /* D     */
      C(45, [52, 57, 61, 64, 69]),   /* A     */
      C(47, [54, 57, 62, 66, 71]),   /* Bm7   */
      C(43, [50, 55, 59, 62, 67]),   /* Gmaj7 */
      C(42, [54, 57, 62, 66, 69]),   /* D/F#  */
      C(43, [50, 55, 59, 62, 67]),   /* Gmaj7 */
      C(45, [52, 57, 61, 64, 69]),   /* A     */
      C(45, [52, 57, 62, 64, 69])    /* Asus4 */
    ];
    var S2_SHAPE = [0, 2, 4, 3, 1, 3, 5, 2];
    function emitS2(c, st, def, bar, s, t) {
      var ch = def.chords[bar], beat = def.beat;
      if (s === 0) {
        padGrand(c, st, ch, t, { dur: def.bar + 1.1, attack: 0.55, rel: 0.4, level: 0.145, cut0: 700, cut1: 1750, cut2: 900, bass: 0.15 });
        brassChord(c, st, ch, t, beat * 1.7, 0.86, { from: 1, level: 0.088 });
        heart(c, st, t, 0.95);
      } else if (s === 8) {
        brassChord(c, st, ch, t, beat * 1.3, 0.65, { from: 1, level: 0.088 });
        heart(c, st, t, 0.82);
      }
      if (s === 4 || s === 12) kick(c, st, t, 0.68);
      if (s === 6 || s === 14) kick(c, st, t, 0.4);
      /* 몰아가는 8분 서브베이스 */
      if (s % 2 === 0) subPulse(c, st, s === 14 ? ch.bass + 12 : ch.bass, t, def.s16 * 1.75, (s % 4 === 0) ? 0.72 : 0.5, { attack: 0.014 });
      /* 반짝이는 옥타브 아르페지오 */
      if (s % 2 === 0) {
        var key = 'sh' + bar;
        var plan = st.plans[key];
        if (!plan) {
          var pool = poolOf(ch, 74, 100), n = pool.length;
          plan = [];
          for (var k = 0; k < 8; k++) plan.push(pool[Math.min(n - 1, S2_SHAPE[k] % n)]);
          st.plans[key] = plan;
        }
        var kk = s / 2;
        chime(c, st, plan[kk], t, (kk === 0 || kk === 4) ? 0.95 : 0.68, { gain: 0.075, dur: 0.9 });
      }
      if (s % 4 === 2) perc(c, st, t, 0.035, 'highpass', 6500, 0.035, 0.7, false);
    }

    /* ============================================================
       3단계 · 노랑 — 웅장한 전개 / 고급 예고! (112 BPM · 8마디 · G–A–Bm–D–G–A–Bm–A)
       ============================================================ */
    var S3_CH = [
      C(43, [55, 59, 62, 67, 71]),   /* G  */
      C(45, [57, 61, 64, 69, 73]),   /* A  */
      C(47, [54, 59, 62, 66, 71]),   /* Bm */
      C(38, [50, 57, 62, 66, 69, 74]),/* D */
      C(43, [55, 59, 62, 67, 71]),   /* G  */
      C(45, [57, 61, 64, 69, 73]),   /* A  */
      C(47, [54, 59, 62, 66, 71]),   /* Bm */
      C(45, [57, 61, 64, 69, 73])    /* A  */
    ];
    var S3_MEL = [
      [[0, 74, 1.0], [4, 79, 0.8], [8, 83, 0.95], [12, 86, 0.85]],
      [[0, 76, 1.0], [4, 81, 0.8], [8, 85, 0.95], [12, 81, 0.82]],
      [[0, 83, 1.0], [4, 86, 0.8], [8, 78, 0.9], [12, 83, 0.85]],
      [[0, 81, 0.98], [4, 78, 0.78], [8, 86, 0.98], [12, 81, 0.85]],
      [[0, 83, 1.0], [4, 86, 0.82], [8, 83, 0.9], [12, 79, 0.82]],
      [[0, 81, 1.0], [4, 85, 0.82], [8, 88, 0.98], [12, 85, 0.86]],
      [[0, 86, 1.0], [4, 83, 0.82], [8, 78, 0.9], [12, 81, 0.84]],
      [[0, 76, 0.95], [4, 81, 0.8], [8, 85, 0.95], [12, 83, 0.85]]
    ];
    function emitS3(c, st, def, bar, s, t) {
      var ch = def.chords[bar], beat = def.beat, s16 = def.s16;
      if (s === 0) {
        padGrand(c, st, ch, t, { dur: def.bar + 0.95, attack: 0.5, rel: 0.35, level: 0.145, cut0: 700, cut1: 2000, cut2: 950, bass: 0.15 });
        for (var i = 2; i < ch.notes.length; i++) strings(c, st, ch.notes[i], t, def.bar + 0.25, 0.95, { oct: 12, level: 0.058 });
        brassChord(c, st, ch, t, beat * 2.1, 0.86, { from: 1, level: 0.09 });
        heart(c, st, t, 0.95);
      } else if (s === 8) {
        brassChord(c, st, ch, t, beat * 1.5, 0.7, { from: 2, level: 0.09 });
        heart(c, st, t, 0.8);
      } else if (s === 6) {
        brassChord(c, st, ch, t, beat * 0.5, 0.5, { from: 3, level: 0.09 });
      }
      if (s === 4 || s === 12) kick(c, st, t, 0.6);
      if (s === 14) kick(c, st, t, 0.42);
      if (s % 2 === 0) subPulse(c, st, s === 14 ? ch.bass + 12 : ch.bass, t, s16 * 1.8, (s % 4 === 0) ? 0.75 : 0.52, { attack: 0.012 });
      if (s % 4 === 2) perc(c, st, t, 0.04, 'highpass', 6500, 0.04, 0.7, false);
      /* 반짝이는 16분 스파클 (아주 옅게) */
      if (s % 2 === 1) {
        var pool3 = st.plans['sp' + bar];
        if (!pool3) { pool3 = poolOf(ch, 86, 102); st.plans['sp' + bar] = pool3; }
        var n3 = pool3.length;
        if (n3) chime(c, st, pool3[(s * 3) % n3], t, 0.5, { gain: 0.036, dur: 0.55 });
      }
      /* 도약하는 희망 선율 — 벨 + 부드러운 리드 겹침 */
      var mel = S3_MEL[bar % 8];
      for (var m = 0; m < mel.length; m++) {
        if (mel[m][0] !== s) continue;
        chime(c, st, mel[m][1], t, mel[m][2], { gain: 0.145, dur: 1.9 });
        lead(c, st, mel[m][1], t, s16 * 3.4, mel[m][2] * 0.7, { gain: 0.04, c1: 2600, vib: 6 });
      }
    }

    /* ============================================================
       4단계 · 초록 — 클라이맥스 직전 / 초긴장 희망! (124 BPM · 8마디 · Bm–G–D–A–Bm–G–A–A)
       ============================================================ */
    var S4_CH = [
      C(47, [54, 59, 62, 66, 71]),   /* Bm */
      C(43, [55, 59, 62, 67, 71]),   /* G  */
      C(38, [50, 57, 62, 66, 69, 74]),/* D */
      C(45, [57, 61, 64, 69, 73]),   /* A  */
      C(47, [54, 59, 62, 66, 71]),   /* Bm */
      C(43, [55, 59, 62, 67, 71]),   /* G  */
      C(45, [57, 61, 64, 69, 73]),   /* A  */
      C(45, [57, 61, 64, 69, 73, 76])/* A(add E) */
    ];
    var S4_MEL = [
      [[0, 78, 6, 1.0], [8, 83, 6, 0.95]],
      [[0, 86, 6, 0.98], [8, 83, 6, 0.88]],
      [[0, 81, 6, 0.98], [8, 86, 6, 0.95]],
      [[0, 85, 6, 1.0], [8, 81, 6, 0.85]],
      [[0, 78, 6, 1.0], [8, 83, 6, 0.95]],
      [[0, 86, 6, 0.98], [8, 83, 6, 0.88]],
      [[0, 81, 3, 0.98], [4, 85, 3, 0.9], [8, 88, 6, 1.0]],
      [[0, 85, 3, 0.95], [4, 81, 3, 0.88], [8, 76, 6, 0.92]]
    ];
    var S4_SEQ = [0, 2, 4, 2, 1, 3, 5, 3, 0, 2, 4, 2, 1, 3, 4, 2];
    function emitS4(c, st, def, bar, s, t) {
      var ch = def.chords[bar], beat = def.beat, s16 = def.s16;
      if (s === 0) {
        padGrand(c, st, ch, t, { dur: def.bar + 0.85, attack: 0.42, rel: 0.32, level: 0.15, cut0: 720, cut1: 2300, cut2: 1050, bass: 0.16, saw: 0.12 });
        for (var i = 1; i < ch.notes.length; i++) strings(c, st, ch.notes[i], t, def.bar + 0.2, 1.0, { oct: 12, level: 0.05, attack: 0.32 });
        brassChord(c, st, ch, t, beat * 1.85, 0.95, { from: 1, level: 0.085 });
        heart(c, st, t, 1.0);
      } else if (s === 8) {
        brassChord(c, st, ch, t, beat * 1.5, 0.85, { from: 1, level: 0.085 });
        heart(c, st, t, 0.9);
      } else if (s === 4) {
        heart(c, st, t, 0.72);
      } else if (s === 12) {
        heart(c, st, t, 0.78);
      } else if (s === 6 || s === 14) {
        brassChord(c, st, ch, t, beat * 0.45, 0.55, { from: 3, level: 0.085 });
      }
      if (s === 2 || s === 6 || s === 10 || s === 14) kick(c, st, t, 0.5);
      if (s === 7 || s === 15) kick(c, st, t, 0.34);
      if (s % 2 === 0) subPulse(c, st, ch.bass, t, s16 * 1.8, (s % 4 === 0) ? 0.76 : 0.5, { attack: 0.01 });
      else if (s === 7 || s === 15) subPulse(c, st, ch.bass + 12, t, s16 * 0.95, 0.42, { attack: 0.008 });
      if (s % 2 === 0) perc(c, st, t, 0.036, 'highpass', 7000, 0.03, 0.7, false);
      else perc(c, st, t, 0.022, 'highpass', 8000, 0.022, 0.7, false);
      /* 16분 반짝임 아르페지오 */
      var pool4 = st.plans['a4' + bar];
      if (!pool4) { pool4 = poolOf(ch, 86, 104); st.plans['a4' + bar] = pool4; }
      var n4 = pool4.length;
      if (n4) chime(c, st, pool4[S4_SEQ[s] % n4], t, s % 4 === 0 ? 0.72 : 0.5, { gain: 0.04, dur: 0.5 });
      /* 영웅 리드 멜로디 */
      var mel = S4_MEL[bar % 8];
      for (var m = 0; m < mel.length; m++) {
        if (mel[m][0] !== s) continue;
        lead(c, st, mel[m][1], t, s16 * mel[m][2] * 1.05, mel[m][3], { gain: 0.08 });
        chime(c, st, mel[m][1] + 12, t, mel[m][3] * 0.8, { gain: 0.05, dur: 1.4 });
      }
    }

    /* ============================================================
       5단계 · 파랑 — 대박 잭팟 / 환희의 팡파레! (128 BPM · 8마디 · D–A–Bm–G–D–A–G–A)
       ============================================================ */
    var S5_CH = [
      C(38, [50, 57, 62, 66, 69, 74]), /* D  */
      C(45, [52, 57, 61, 64, 69]),     /* A  */
      C(47, [54, 59, 62, 66, 71]),     /* Bm */
      C(43, [50, 55, 59, 62, 67, 71]), /* G  */
      C(38, [50, 57, 62, 66, 69, 74]), /* D  */
      C(45, [52, 57, 61, 64, 69]),     /* A  */
      C(43, [50, 55, 59, 62, 67, 71]), /* G  */
      C(45, [52, 57, 61, 64, 69, 76])  /* A  */
    ];
    var S5_MEL = [
      [[0, 78, 6, 1.0], [8, 81, 6, 0.95]],
      [[0, 85, 6, 1.0], [8, 81, 6, 0.9]],
      [[0, 83, 6, 1.0], [8, 86, 6, 0.98]],
      [[0, 79, 3, 0.95], [4, 83, 3, 0.9], [8, 86, 6, 1.0]],
      [[0, 78, 6, 1.0], [8, 81, 6, 0.95]],
      [[0, 85, 6, 1.0], [8, 88, 6, 1.0]],
      [[0, 86, 3, 0.98], [4, 83, 3, 0.9], [8, 79, 6, 0.9]],
      [[0, 81, 3, 0.95], [4, 85, 3, 0.92], [8, 81, 6, 0.95]]
    ];
    var S5_SEQ = [0, 1, 2, 3, 4, 5, 4, 3, 2, 3, 4, 5, 4, 3, 2, 1];
    function emitS5(c, st, def, bar, s, t) {
      var ch = def.chords[bar], beat = def.beat, s16 = def.s16;
      if (s === 0) {
        padGrand(c, st, ch, t, { dur: def.bar + 0.8, attack: 0.38, rel: 0.3, level: 0.155, cut0: 760, cut1: 2500, cut2: 1150, bass: 0.17, saw: 0.13 });
        for (var i = 1; i < ch.notes.length; i++) strings(c, st, ch.notes[i], t, def.bar + 0.18, 1.05, { oct: 12, level: 0.05, attack: 0.28 });
        brassChord(c, st, ch, t, beat * 1.9, 1.0, { from: 1, level: 0.088 });
        heart(c, st, t, 1.0);
        thump(c, st, t, 96, 44, 0.34, 0.40);                                /* 팀파니 쿵 */
        subPulse(c, st, ch.bass - 12, t, beat * 1.8, 0.66, { attack: 0.05 }); /* 한 옥타브 아래 묵직 */
      } else if (s === 8) {
        brassChord(c, st, ch, t, beat * 1.55, 0.9, { from: 1, level: 0.088 });
        heart(c, st, t, 0.9);
        thump(c, st, t, 88, 42, 0.28, 0.3);
      } else if (s === 4) {
        heart(c, st, t, 0.72);
      } else if (s === 12) {
        heart(c, st, t, 0.78);
      } else if (s === 2 || s === 6 || s === 10 || s === 14) {
        brassChord(c, st, ch, t, beat * 0.42, 0.6, { from: 3, level: 0.088 });
      }
      if (s === 4 || s === 12) kick(c, st, t, 0.55);
      if (s === 2 || s === 6 || s === 10 || s === 14) kick(c, st, t, 0.42);
      if (s % 2 === 0) subPulse(c, st, ch.bass, t, s16 * 1.8, (s % 4 === 0) ? 0.8 : 0.54, { attack: 0.01 });
      else if (s === 7 || s === 15) subPulse(c, st, ch.bass + 12, t, s16 * 0.95, 0.46, { attack: 0.008 });
      if (s % 2 === 0) perc(c, st, t, 0.045, 'highpass', 7200, 0.03, 0.7, false);
      else perc(c, st, t, 0.026, 'highpass', 8200, 0.022, 0.7, false);
      /* 현란한 16분 고음 아르페지오 */
      var pool5 = st.plans['a5' + bar];
      if (!pool5) { pool5 = poolOf(ch, 88, 108); st.plans['a5' + bar] = pool5; }
      var n5 = pool5.length;
      if (n5) chime(c, st, pool5[S5_SEQ[s] % n5], t, s % 4 === 0 ? 0.8 : 0.55, { gain: 0.045, dur: 0.55 });
      /* 환희의 팡파레 멜로디 — 리드 + 옥타브 벨 */
      var mel = S5_MEL[bar % 8];
      for (var m = 0; m < mel.length; m++) {
        if (mel[m][0] !== s) continue;
        lead(c, st, mel[m][1], t, s16 * mel[m][2] * 1.05, mel[m][3], { gain: 0.085, c1: 4200 });
        chime(c, st, mel[m][1] + 12, t, mel[m][3] * 0.85, { gain: 0.055, dur: 1.5 });
      }
    }

    var STAGES = [
      { id: 0, bpm: 75,  beat: M_BEAT,     bars: 12, chords: M_CHORDS, emit: emitMystic, wetGain: 0.52, dlyCut: 2300, dlyFb: 0.34, dlyOut: 0.30 },
      { id: 1, bpm: 92,  beat: 60 / 92,    bars: 4,  chords: S1_CH, emit: emitS1, wetGain: 0.52, dlyCut: 2400, dlyFb: 0.30, dlyOut: 0.26 },
      { id: 2, bpm: 102, beat: 60 / 102,   bars: 8,  chords: S2_CH, emit: emitS2, wetGain: 0.50, dlyCut: 2500, dlyFb: 0.30, dlyOut: 0.24 },
      { id: 3, bpm: 112, beat: 60 / 112,   bars: 8,  chords: S3_CH, emit: emitS3, wetGain: 0.50, dlyCut: 2600, dlyFb: 0.30, dlyOut: 0.24 },
      { id: 4, bpm: 124, beat: 60 / 124,   bars: 8,  chords: S4_CH, emit: emitS4, wetGain: 0.46, dlyCut: 2800, dlyFb: 0.28, dlyOut: 0.22 },
      { id: 5, bpm: 128, beat: 60 / 128,   bars: 8,  chords: S5_CH, emit: emitS5, wetGain: 0.48, dlyCut: 3000, dlyFb: 0.28, dlyOut: 0.24 }
    ];
    for (var si = 0; si < STAGES.length; si++) {
      var sd = STAGES[si];
      sd.s16 = sd.beat / 4;
      sd.bar = sd.beat * 4;
      sd.loopSec = sd.bar * sd.bars;
    }

    /* ============================================================
       오디오 그래프 · 전환 · 스케줄러
       ============================================================ */
    var master = null, duckG = null, irBuf = null, timer = null, masterCtx = null;
    var cur = null, curStage = 0, active = false, pausedByHide = false, ducked = false, duckMul = DUCK_MUL;
    var n16 = 0, nextT = 0;
    var duckBlocked = 0;            /* v14 B안: 1~5단계 음악 중 덕킹 요청을 막아 1.0 평탄 유지한 횟수 */
    var HELD = false, heldTag = 'stage1-fanfare';   /* v15: 1·2단계 꽝 보너스 — BGM을 완전 정지한 뒤 팡파레가 끝날 때까지 다시 켜지 않는다 (heldTag = 정지 사유 단계) */

    /* ============================================================
       v13 — 1~5단계 확정 BGM: AudioBufferSourceNode 단일 그래프 (HTMLAudio 완전 제거)
       · 0단계(평시 기본 시안)만 기존 합성 미스틱 BGM 유지
       · 1~5단계 MP3는 fetch → decodeAudioData → [loopStart, loopEnd] 구간만 잘라
         꼬리 페이드아웃/무음(2~5초)을 버리고, 이음매는 25ms equal-power 크로스페이드로 이어
         끊김·잔구멍·클릭 0의 샘플 정확 무한 루프 (AudioBufferSourceNode.loop = true · loopStart 0 · loopEnd = 잘린 길이)
       · master(VOL 0.20) → bgmDuck(리치 0.60 / 슬립 0.75) → 단일 그래프(리미터·최종 Analyser)
       ============================================================ */
    var SEAM_XFADE = 0.025;
    var loopCur = null;            /* 재생 중 루프 소스 { stage, node, gain, buf, dur, startAt, offset, loops } */
    var loopFading = [];           /* 크로스페이드로 빠지는 구 소스 */
    var bufCache = {}, bufRate = 0, decodeP = {}, decodeQueue = [], decodeBusy = false;
    var savedPos = 0;              /* 탭 숨김·일시정지로 멈춘 위치(초) */
    var mediaLog = [];
    var decodeCount = 0;

    function isMediaStage(s) { return s >= 1 && s <= 5 && !!STAGE_BGM_FILES[s]; }
    function logBgm(type, stage, extra) {
      var e = { t: Math.round(performance.now()), type: type, stage: stage };
      if (isMediaStage(stage)) e.file = STAGE_BGM_FILES[stage];
      if (extra) for (var k in extra) e[k] = extra[k];
      mediaLog.push(e);
      if (mediaLog.length > 400) mediaLog.splice(0, mediaLog.length - 400);
      return e;
    }
    function clearBufCacheIfRate(c) {
      if (c && bufRate === c.sampleRate) return;
      bufCache = {}; decodeP = {}; decodeQueue = []; decodeBusy = false;
      bufRate = c ? c.sampleRate : 0;
    }
    /* 디코드한 원본에서 [startSec,endSec]를 잘라 head 25ms를 equal-power 크로스페이드한 무한 루프 버퍼 */
    function makeLoopBuffer(dec, startSec, endSec, c) {
      var sr = dec.sampleRate, ch = dec.numberOfChannels;
      var s0 = clamp(Math.round(startSec * sr), 0, dec.length - 1);
      var s1 = clamp(Math.round(endSec * sr), s0 + 1, dec.length);
      var len = s1 - s0;
      var xf = Math.max(1, Math.min(Math.round(SEAM_XFADE * sr), Math.floor(len / 4)));
      var L = len - xf;
      var out = c.createBuffer(ch, L, sr);
      for (var k = 0; k < ch; k++) {
        var src = dec.getChannelData(k), dst = out.getChannelData(k), i, th;
        /* 헤드 xf 샘플: 루프 끝(자연 연속부 x[L..L+xf-1]) → 루프 시작(x[0..xf-1]) equal-power 블렌드
           → B[L-1]=x[L-1] 다음에 B[0]≈x[L] 이 와서 원곡처럼 연속(끊김·클릭 0) */
        for (i = 0; i < xf; i++) {
          th = ((i + 0.5) / xf) * Math.PI / 2;
          dst[i] = src[s0 + L + i] * Math.cos(th) + src[s0 + i] * Math.sin(th);
        }
        for (i = xf; i < L; i++) dst[i] = src[s0 + i];
      }
      return out;
    }
    function decodeLoop(stage, c) {
      if (!c) c = AC;
      if (!c || c.state === 'closed') return Promise.reject(new Error('no-audio-context'));
      clearBufCacheIfRate(c);
      if (bufCache[stage]) return Promise.resolve(bufCache[stage]);
      if (decodeP[stage]) return decodeP[stage];
      var file = STAGE_BGM_FILES[stage], win = STAGE_BGM_LOOP[stage];
      logBgm('decode-start', stage);
      var p = fetch(file).then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.arrayBuffer(); })
        .then(function (ab) {
          return new Promise(function (res, rej) {
            try {
              var pr = c.decodeAudioData(ab, function (b) { res(b); }, function (e) { rej(e || new Error('decodeAudioData')); });
              if (pr && pr.then) pr.then(res, rej);
            } catch (e) { rej(e); }
          });
        })
        .then(function (dec) {
          if (!dec || !dec.length) throw new Error('empty-buffer');
          var out = makeLoopBuffer(dec, win.start, win.end, c);
          bufCache[stage] = out;
          decodeCount++;
          logBgm('decoded', stage, { srcSec: +dec.duration.toFixed(3), loopSec: +out.duration.toFixed(3), rate: dec.sampleRate });
          return out;
        })
        .then(function (out) { if (decodeP[stage]) delete decodeP[stage]; return out; },
              function (err) { if (decodeP[stage]) delete decodeP[stage]; logBgm('decode-error', stage, { msg: String((err && err.message) || err) }); throw err; });
      decodeP[stage] = p;
      return p;
    }
    function queueDecode(list, c) {
      if (!c) c = AC;
      if (!c || c.state === 'closed') return;
      clearBufCacheIfRate(c);
      for (var i = 0; i < list.length; i++) {
        var st = list[i];
        if (!isMediaStage(st) || bufCache[st] || decodeP[st] || decodeQueue.indexOf(st) >= 0) continue;
        decodeQueue.push(st);
      }
      pumpDecode(c);
    }
    /* 한 곡씩 천천히 디코드(모바일 메모리 배려) — 나머지 트랙 lazy decode + 캐시 */
    function pumpDecode(c) {
      if (decodeBusy || !decodeQueue.length) return;
      if (!c || c.state === 'closed') { decodeQueue.length = 0; return; }
      decodeBusy = true;
      var st = decodeQueue.shift();
      decodeLoop(st, c).then(function () {
        decodeBusy = false;
        setTimeout(function () { pumpDecode(AC); }, 60);
      }, function () {
        decodeBusy = false;
        setTimeout(function () { pumpDecode(AC); }, 400);
      });
    }
    function loopPos(rec) {
      if (!rec || !rec.node || !rec.dur || !AC) return 0;
      var t = AC.currentTime - rec.startAt;
      if (t < 0) t = 0;
      return (rec.offset + t) % rec.dur;
    }
    function loopLoops(rec) {
      if (!rec || !rec.dur || !AC) return 0;
      var t = Math.max(0, AC.currentTime - rec.startAt);
      return Math.floor((rec.offset + t) / rec.dur);
    }
    /* 새 루프 소스 시작 — 모든 소스 gain 0에서 시작, 이전 소스는 equal-power로 빠진 뒤 stop() */
    function startLoopNode(stage, buf, off, fadeSec) {
      var c = AC;
      if (!c || c.state === 'closed' || !master) return null;
      var node = c.createBufferSource();
      node.buffer = buf;
      node.loop = true;
      node.loopStart = 0;
      node.loopEnd = buf.duration;
      var g = c.createGain();
      g.gain.value = 0.0001;
      node.connect(g); g.connect(master);
      var dur = buf.duration;
      var startOff = dur > 0 ? (((off % dur) + dur) % dur) : 0;
      var t0 = c.currentTime + 0.02;
      try { node.start(t0, startOff); } catch (e) { return null; }
      var rec = { stage: stage, node: node, gain: g, buf: buf, dur: dur, startAt: t0, offset: startOff, loops: 0, startedAt: Math.round(performance.now()), fading: false };
      var old = loopCur;
      loopCur = rec;
      savedPos = 0;
      if (fadeSec > 0) eqFade(g.gain, c, 0, 1, fadeSec, t0);
      else { try { g.gain.setValueAtTime(1, t0); } catch (e) {} }
      if (old && old !== rec && old.node) fadeOutLoop(old, Math.max(0.05, fadeSec || 0.05));
      logBgm('play', stage, { offset: +startOff.toFixed(3), fade: +fadeSec, dur: +dur.toFixed(3), loopStart: 0, loopEnd: +dur.toFixed(3) });
      return rec;
    }
    function fadeOutLoop(rec, sec) {
      if (!rec || !rec.node || rec.fading) return;
      rec.fading = true;
      var c = AC;
      if (!c || c.state === 'closed') { try { rec.node.stop(); } catch (e) {} return; }
      eqFade(rec.gain.gain, c, 1, 0, sec, c.currentTime);
      try { rec.node.stop(c.currentTime + sec + 0.08); } catch (e) {}
      loopFading.push(rec);
      rec.node.onended = function () {
        try { rec.node.disconnect(); rec.gain.disconnect(); } catch (e) {}
        var i = loopFading.indexOf(rec); if (i >= 0) loopFading.splice(i, 1);
      };
    }
    function stopLoopNow(fadeSec) {
      var old = loopCur; loopCur = null;
      if (!old) return;
      logBgm('stop', old.stage, { at: +loopPos(old).toFixed(2), loops: recLoops(old) });
      if (fadeSec > 0 && AC && AC.state !== 'closed') { fadeOutLoop(old, fadeSec); return; }
      old.fading = true;
      try { old.node.stop(); } catch (e) {}
      try { old.node.disconnect(); old.gain.disconnect(); } catch (e) {}
    }
    function recLoops(rec) { return rec ? (typeof rec.loops === 'number' ? rec.loops : 0) : 0; }
    /* BGM 루프 소스 시작 — 버퍼가 아직 없으면 디코드를 걸고, 끝났을 때 같은 단계면 시작 */
    function playLoop(stage, opts) {
      opts = opts || {};
      var c = AC; if (!c || c.state === 'closed' || !master) return null;
      var off = Math.max(0, Number(opts.offset) || 0);
      var fadeSec = opts.fade == null ? 0.8 : opts.fade;
      if (loopCur && loopCur.stage === stage && loopCur.node) return loopCur;   /* 같은 단계 중복 시작 금지 */
      var buf = bufCache[stage];
      if (!buf) {
        decodeLoop(stage, c).then(function () {
          if (active && curStage === stage && AC === c && (!loopCur || loopCur.stage !== stage)) {
            playLoop(stage, { offset: off, fade: fadeSec });
          }
        }, function () {});
        return null;
      }
      return startLoopNode(stage, buf, off, fadeSec);
    }
    /* 제스처 때 현재 단계 MP3를 즉시 디코드하고 나머지는 한 곡씩 lazy 디코드해 캐시(샘플 3종도 함께) */
    function prime() {
      var c = ac(); if (!c) return;
      if (!master || masterCtx !== c) build(c);
      var want = isMediaStage(curStage) ? curStage : 1;
      var rest = [];
      for (var s = 1; s <= 5; s++) if (s !== want) rest.push(s);
      queueDecode([want].concat(rest), c);
      try { loadSampleBuffer('whinny', c); loadSampleBuffer('neigh', c); loadSampleBuffer('bugle', c); } catch (e) {}
      try { loadFanfareBuffer(1, c).catch(function () {}); loadFanfareBuffer(2, c).catch(function () {}); loadFanfareBuffer(3, c).catch(function () {}); loadFanfareBuffer(4, c).catch(function () {}); loadFanfareBuffer(5, c).catch(function () {}); } catch (e) {}     /* v15: 1~5단계 꽝 축하 음악 미리 디코드 */
    }
    /* 신비로운 잔향 — 노이즈 감쇠 임펄스로 만든 3초 리버브 */
    function makeIR(c) {
      var sec = 3.0, len = Math.max(1, Math.floor(c.sampleRate * sec));
      var buf = c.createBuffer(2, len, c.sampleRate);
      for (var ch = 0; ch < 2; ch++) {
        var d = buf.getChannelData(ch), r = lcg(ch + 31);
        for (var i = 0; i < len; i++) {
          var x = i / len;
          d[i] = (r() * 2 - 1) * Math.pow(1 - x, 2.7) * (i < 400 ? i / 400 : 1);
        }
      }
      return buf;
    }
    function build(c) {
      master = c.createGain(); master.gain.value = 0.0001;          /* BGM 볼륨(VOL 0.20) 노드 — 0에서 시작 */
      duckG = c.createGain(); duckG.gain.value = ducked ? duckMul : 1;   /* 전용 덕킹 노드(1.0 ↔ 0.60/0.75) */
      master.connect(duckG); duckG.connect(audioMix(c));
      irBuf = makeIR(c);
      masterCtx = c;
    }
    /* 단계별 채널 스트립 — 드라이 + 리버브 + 벨 에코(딜레이) */
    function createStrip(c, stage, outNode, ir) {
      var def = STAGES[stage];
      var st = { stage: stage, def: def, plans: {}, retiring: false };
      st.out = c.createGain(); st.out.gain.value = 1; st.out.connect(outNode);
      st.dry = c.createGain(); st.dry.gain.value = 1; st.dry.connect(st.out);
      st.conv = c.createConvolver(); st.conv.buffer = ir;
      st.wetIn = c.createGain(); st.wetIn.gain.value = 1; st.wetIn.connect(st.conv);
      st.wet = c.createGain(); st.wet.gain.value = def.wetGain == null ? 0.52 : def.wetGain; st.conv.connect(st.wet); st.wet.connect(st.out);
      st.bellBus = c.createGain(); st.bellBus.gain.value = 1; st.bellBus.connect(st.dry); st.bellBus.connect(st.wetIn);
      /* 크리스탈 벨 에코 — 점8분 딜레이 + 피드백 + 저역 컷 */
      st.dly = c.createDelay(1.5); st.dly.delayTime.value = def.beat * 0.75;
      st.dlyLp = c.createBiquadFilter(); st.dlyLp.type = 'lowpass'; st.dlyLp.frequency.value = def.dlyCut || 2300;
      st.dlyFb = c.createGain(); st.dlyFb.gain.value = def.dlyFb == null ? 0.34 : def.dlyFb;
      st.dlyOut = c.createGain(); st.dlyOut.gain.value = def.dlyOut == null ? 0.30 : def.dlyOut;
      st.bellBus.connect(st.dly); st.dly.connect(st.dlyLp); st.dlyLp.connect(st.dlyFb); st.dlyFb.connect(st.dly);
      st.dlyLp.connect(st.dlyOut); st.dlyOut.connect(st.out); st.dlyOut.connect(st.wetIn);
      return st;
    }
    function fade(g, c, to, sec) {
      try {
        var cur = isFinite(g.value) ? g.value : 0.0001;
        var dst = isFinite(to) ? to : 0.0001;
        g.cancelScheduledValues(c.currentTime);
        g.setValueAtTime(Math.max(0.0001, cur), c.currentTime);
        g.linearRampToValueAtTime(Math.max(0.0001, dst), c.currentTime + Math.max(0.01, sec || 0.01));
      } catch (e) {}
    }
    function disconnectStrip(st) {
      if (!st || st.dead) return;
      st.dead = true;
      var nodes = [st.out, st.dry, st.wetIn, st.conv, st.wet, st.bellBus, st.dly, st.dlyLp, st.dlyFb, st.dlyOut];
      for (var i = 0; i < nodes.length; i++) { try { if (nodes[i]) nodes[i].disconnect(); } catch (e) {} }
    }
    function retireStrip(st, sec, immediate) {
      if (!st || st.retiring) return;
      st.retiring = true;
      try {
        if (!immediate && AC) fade(st.out.gain, AC, 0.0001, sec);
        else st.out.gain.value = 0;
      } catch (e) {}
      /* 페이드가 끝난 뒤 스트립 내부 노드까지 전부 끊어 누수·잔향 꼬리를 막는다 */
      setTimeout(function () { disconnectStrip(st); }, immediate ? 0 : Math.round(sec * 1000) + 160);
    }

    function schedule() {
      var c = AC; if (!c || !active || !cur) return;
      var st = cur, def = st.def;
      var now = c.currentTime;
      if (!isFinite(n16) || n16 < 0 || n16 > 1e9) n16 = 0;
      if (!isFinite(nextT) || nextT < now - 0.08) nextT = now + 0.06;
      var horizon = now + 0.32;
      var guard = 0;
      while (nextT < horizon && guard++ < 64) {
        var bar = Math.floor(n16 / SPS) % def.bars;
        var s = n16 % SPS;
        try { def.emit(c, st, def, bar, s, nextT); } catch (e) {}
        n16++; nextT += def.s16;
        if (!isFinite(nextT)) { nextT = now + 0.06; n16 = 0; }
      }
    }

    /* 첫 클릭/터치 · 소리 ON → 시작(또는 재개) */
    function start() {
      if (!state.sound) return;
      if (HELD) return;              /* v15: 1단계 꽝 보너스 — 팡파레 단독 재생 중 BGM 재시작 금지 */
      var c = ac(); if (!c) return;
      if (!master || masterCtx !== c) build(c);
      try { if (duckG) duckG.gain.value = ducked ? duckMul : 1; } catch (e) {}
      if (active) {
        fade(master.gain, c, VOL, 0.4);
        /* 현재 단계 소스가 멈춰 있으면 다시 켠다 (루프 소스면 이어서/처음부터 재생, 합성이면 스케줄 재개) */
        if (isMediaStage(curStage)) {
          if (!loopCur || loopCur.stage !== curStage) playLoop(curStage, { offset: savedPos, fade: 0.3 });
        } else if (!timer) {
          if (!cur) { cur = createStrip(c, curStage, master, irBuf); n16 = 0; }
          nextT = c.currentTime + 0.12;
          timer = setInterval(schedule, 60);
          try { schedule(); } catch (e) {}
        }
        return;
      }
      active = true;
      if (isMediaStage(curStage)) {
        if (cur) { retireStrip(cur, 0, true); cur = null; }
        if (timer) { clearInterval(timer); timer = null; }
        master.gain.cancelScheduledValues(c.currentTime);
        master.gain.setValueAtTime(0.0001, c.currentTime);
        master.gain.linearRampToValueAtTime(Math.max(0.0001, VOL), c.currentTime + 0.7);
        logBgm('start', curStage);
        playLoop(curStage, { offset: savedPos, fade: 0.25 });
      } else {
        stopLoopNow(0.25);
        if (cur && cur.stage !== curStage) { retireStrip(cur, 0, true); cur = null; }
        if (!cur) { cur = createStrip(c, curStage, master, irBuf); n16 = 0; }
        master.gain.cancelScheduledValues(c.currentTime);
        master.gain.setValueAtTime(0.0001, c.currentTime);
        master.gain.linearRampToValueAtTime(Math.max(0.0001, VOL), c.currentTime + 1.3);
        nextT = c.currentTime + 0.12;
        if (timer) clearInterval(timer);
        timer = setInterval(schedule, 60);
        schedule();
      }
    }

    /* 단계 전환 (0→1→…→5, 복귀) — 0단계는 합성 미스틱, 1~5단계는 확정 MP3 루프(AudioBufferSourceNode)
       v13: equal-power 0.8초 크로스페이드 후 구 소스 stop() — 즉시 컷·팝 0 */
    function setStage(s) {
      s = clamp(s | 0, 0, 5);
      if (s === curStage) return;
      var prev = curStage;
      curStage = s;
      logBgm('setStage', s, { from: prev });
      if (!active || !AC || !master) return;   /* 정지 중이면 다음 start() 때 반영 */
      var c = AC;
      if (isMediaStage(s)) {
        if (timer) { clearInterval(timer); timer = null; }
        savedPos = 0;
        var had = !!bufCache[s];
        if (had && cur) { retireStrip(cur, XFADE); cur = null; }
        playLoop(s, { offset: 0, fade: XFADE });
        if (!had) {
          /* 디코드가 끝나 실제로 새 소스가 붙을 때 합성 스트립을 페이드아웃 — 그 전까지 기존 소리 유지 */
          decodeLoop(s, c).then(function () {
            if (active && curStage === s && cur && AC === c) { retireStrip(cur, XFADE); cur = null; }
          }, function () {});
        }
      } else {
        stopLoopNow(XFADE);
        if (cur) { retireStrip(cur, XFADE); cur = null; }
        cur = createStrip(c, curStage, master, irBuf);
        cur.out.gain.setValueAtTime(0.0001, c.currentTime);
        eqFade(cur.out.gain, c, 0, 1, XFADE, c.currentTime);
        n16 = 0; nextT = c.currentTime + 0.05;
        if (timer) clearInterval(timer);
        timer = setInterval(schedule, 60);
        try { schedule(); } catch (e) {}
      }
    }

    /* 리치 롱 스핀(0.60)·1칸 슬립 대기(0.75) 동안 전용 bgmDuck GainNode로 BGM만 부드럽게 덕킹
       v14 B안: 1~5단계 예시 음악이 흐르는 동안엔 덕킹하지 않는다 — bgmDuck 1.0 평탄 유지(울렁임 0) */
    function duck(on, mul) {
      if (HELD) return;              /* v15: BGM 정지 중에는 덕킹 없음 */
      on = !!on;
      var m = (mul == null ? DUCK_MUL : clamp(Number(mul) || DUCK_MUL, 0.1, 1));
      if (on && activeStage >= 1) {
        duckBlocked++;
        /* 방어: 덕킹 상태가 남아 있으면 즉시 1.0 평탄으로 되돌린다 */
        if (ducked) {
          ducked = false; duckMul = DUCK_MUL;
          var cd = AC;
          if (cd && cd.state !== 'closed' && duckG) { try { fade(duckG.gain, cd, 1, 0.12); } catch (e) {} }
        }
        return;
      }
      if (ducked === on && (!on || duckMul === m)) return;
      ducked = on; duckMul = on ? m : DUCK_MUL;
      if (!active) return;
      var c = AC; if (!c || !duckG) return;
      try {
        duckG.gain.cancelScheduledValues(c.currentTime);
        duckG.gain.setValueAtTime(Math.max(0.0001, duckG.gain.value), c.currentTime);
        duckG.gain.linearRampToValueAtTime(ducked ? duckMul : 1, c.currentTime + (ducked ? 0.25 : 0.45));
      } catch (e) {}
    }
    /* 탭 숨김 — 잠시 페이드 후 정지(루프 위치 기억 → 복귀 때 이어서) */
    function pause() {
      if (!active) return;
      active = false;
      if (timer) { clearInterval(timer); timer = null; }
      if (loopCur) { savedPos = loopPos(loopCur); stopLoopNow(0.15); }
      var c = AC; if (!c || !master) return;
      fade(master.gain, c, 0.0001, 0.18);
    }
    /* 소리 OFF — 완전 정지 */
    function stop() {
      active = false; pausedByHide = false; ducked = false; duckMul = DUCK_MUL;
      if (timer) { clearInterval(timer); timer = null; }
      n16 = 0; savedPos = 0;
      stopLoopNow(0.12);
      var c = AC;
      if (duckG && c && c.state !== 'closed') { try { fade(duckG.gain, c, 1, 0.1); } catch (e) {} }
      if (!c || !master) return;
      fade(master.gain, c, 0.0001, 0.1);
      if (cur) { var old = cur; cur = null; retireStrip(old, 0.12); }
    }
    function onHide() {
      if (document.hidden) { if (active) { pausedByHide = true; pause(); } }
      else if (pausedByHide) { pausedByHide = false; if (state.sound && !document.hidden) start(); }
      else if (state.sound) { ac(); }   /* 복귀 시 AudioContext 재개 보강 */
    }
    document.addEventListener('visibilitychange', onHide);

    /* v15 — 1단계 꽝 보너스: 1단계 BGM을 sec(0.12)초 페이드아웃 후 완전 정지하고, 팡파레가 끝날 때까지 BGM을 다시 켜지 않는다.
       · 페이드아웃이 끝나는(게인 0) 시각에 소스도 stop() — 반환값 = BGM이 무음이 되는 AC 시각(팡파레 시작 시각)
       · HELD 중에는 start()·duck()·recover()·setStage()가 모두 BGM을 건드리지 않는다(재시작·중첩 0) */
    function holdForFanfare(sec, tag, atAc) {
      var fs = Math.max(0.02, Number(sec) || 0.12);
      HELD = true;
      heldTag = tag || 'stage1-fanfare';
      active = false; pausedByHide = false; ducked = false; duckMul = DUCK_MUL;
      if (timer) { clearInterval(timer); timer = null; }
      n16 = 0; savedPos = 0;
      var c = AC;
      var live = !!(c && c.state !== 'closed');
      var now = live ? c.currentTime : 0;
      /* v15 3단계: atAc(AC 시각)를 주면 그 시각부터 페이드아웃을 예약 — 팡파레가 hold 0.14초 전에 fade-in을 시작할 수 있다 */
      var t0 = (live && atAc != null && Number(atAc) > now) ? Number(atAc) : now;
      var until = live ? t0 + fs : 0;
      var rec = loopCur; loopCur = null;
      if (rec && rec.node) {
        var at = +loopPos(rec).toFixed(2);
        if (live) {
          logBgm('stop', rec.stage, { at: at, loops: recLoops(rec), hold: heldTag, fade: +fs.toFixed(2) });
          rec.fading = true;
          eqFade(rec.gain.gain, c, 1, 0, fs, t0);
          try { rec.node.stop(t0 + fs); } catch (e) {}
          loopFading.push(rec);
          rec.node.onended = function () {
            try { rec.node.disconnect(); rec.gain.disconnect(); } catch (e) {}
            var i = loopFading.indexOf(rec); if (i >= 0) loopFading.splice(i, 1);
          };
        } else {
          logBgm('stop', rec.stage, { at: at, loops: recLoops(rec), hold: heldTag, fade: 0 });
          rec.fading = true;
          try { rec.node.stop(); } catch (e) {}
          try { rec.node.disconnect(); rec.gain.disconnect(); } catch (e) {}
        }
      }
      if (cur) { retireStrip(cur, fs); cur = null; }
      return until;
    }
    /* 팡파레 종료 → 0단계(기본 시안) BGM 다시 켜기 — curStage는 setStage(0)이 이미 0으로 기록해 둔 상태 */
    function releaseFanfare() {
      HELD = false;
      if (state.sound && !active) start();
    }

    /* 새 AudioContext로 갈아끼운 뒤 — BGM 스트립·루프 소스·마스터 게인을 새 컨텍스트에 다시 연결 */
    function rebind(c) {
      if (timer) { clearInterval(timer); timer = null; }
      if (cur) { try { cur.out.gain.value = 0; } catch (e) {} disconnectStrip(cur); cur = null; }
      if (loopCur) { var ol = loopCur; loopCur = null; ol.fading = true; try { ol.node.onended = null; ol.node.stop(); } catch (e) {} try { ol.node.disconnect(); ol.gain.disconnect(); } catch (e) {} }
      for (var i = 0; i < loopFading.length; i++) { var lf = loopFading[i]; try { lf.node.onended = null; lf.node.stop(); lf.node.disconnect(); lf.gain.disconnect(); } catch (e) {} }
      loopFading.length = 0;
      master = null; duckG = null; irBuf = null; masterCtx = null;
      if (!active) return;             /* 정지·일시정지 중이면 다음 start() 때 새로 build */
      if (!c || c.state === 'closed') { active = false; return; }
      build(c);
      if (isMediaStage(curStage)) {
        master.gain.cancelScheduledValues(c.currentTime);
        master.gain.setValueAtTime(0.0001, c.currentTime);
        master.gain.linearRampToValueAtTime(Math.max(0.0001, VOL), c.currentTime + 0.5);
        playLoop(curStage, { offset: savedPos, fade: 0.4 });
        return;
      }
      cur = createStrip(c, curStage, master, irBuf);
      master.gain.cancelScheduledValues(c.currentTime);
      master.gain.setValueAtTime(0.0001, c.currentTime);
      master.gain.linearRampToValueAtTime(Math.max(0.0001, VOL), c.currentTime + 0.6);
      n16 = 0; nextT = c.currentTime + 0.06;
      timer = setInterval(schedule, 60);
      try { schedule(); } catch (e) {}
    }

    function status() {
      var fp = finalMeter();          /* 최종단(리미터·출력 뒤) AnalyserNode RMS·피크 */
      var isMedia = isMediaStage(curStage);
      var rec = isMedia && loopCur && loopCur.stage === curStage ? loopCur : null;
      var alive = !!(rec && rec.node);
      var pos = alive ? loopPos(rec) : (isMedia ? savedPos : -1);
      var lps = alive ? loopLoops(rec) : 0;
      if (rec && lps > rec.loops) rec.loops = lps;
      var n16out = isMedia ? Math.floor(pos * 10) + (lps * 100000) : n16;
      var b = isMedia ? bufCache[curStage] : null;
      return {
        active: active, held: HELD, heldFor: heldTag, stage: curStage,
        playing: isMedia ? (alive ? curStage : -1) : (cur ? cur.stage : -1),
        vol: VOL, master: master ? master.gain.value : 0,
        duck: duckG ? duckG.gain.value : 1, ducked: ducked, duckMul: duckMul, duckBlocked: duckBlocked,
        rms: fp.rms, peak: fp.peak, n16: n16out,
        hidden: document.hidden, duckedState: ducked,
        media: isMedia, mediaFile: isMedia ? STAGE_BGM_FILES[curStage] : null,
        mediaSrc: isMedia ? STAGE_BGM_FILES[curStage] : '',
        mediaKind: isMedia ? 'AudioBufferSourceNode' : 'synth',
        mediaTime: isMedia ? +pos.toFixed(3) : -1, mediaPaused: isMedia ? !alive : !cur,
        mediaLoop: isMedia ? true : null,
        mediaPlayCount: alive ? 1 : 0, mediaLoops: lps,
        mediaDuration: rec && rec.dur ? +rec.dur.toFixed(3) : (b ? +b.duration.toFixed(3) : 0),
        loopStart: rec ? rec.node.loopStart : 0, loopEnd: rec ? +rec.node.loopEnd.toFixed(3) : 0,
        fileLoopStart: isMedia ? STAGE_BGM_LOOP[curStage].start : null,
        fileLoopEnd: isMedia ? STAGE_BGM_LOOP[curStage].end : null,
        decoded: isMedia ? !!bufCache[curStage] : null, decoding: isMedia ? !!decodeP[curStage] : null,
        sourceCount: (alive ? 1 : 0) + loopFading.length
      };
    }

    /* 검증용 오프라인 렌더 — 지정 단계를 N초 합성해 통계 반환 (실제 재생 경로에는 쓰지 않음) */
    function renderOffline(stage, seconds, sr) {
      var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      if (!OAC) return Promise.reject(new Error('OfflineAudioContext unavailable'));
      var lv = clamp(stage | 0, 0, 5), def = STAGES[lv];
      var rate = sr || (AC && AC.sampleRate) || 44100;
      var dur = Math.max(1, seconds || 8);
      var oc = new OAC(2, Math.ceil(rate * dur), rate);
      var out = oc.createGain(); out.gain.value = 1; out.connect(oc.destination);
      var ir = makeIR(oc);
      var st = createStrip(oc, lv, out, ir);
      var savedNoise = noiseBuf; noiseBuf = null;
      var steps = Math.floor(dur / def.s16);
      for (var i = 0; i < steps; i++) {
        def.emit(oc, st, def, Math.floor(i / SPS) % def.bars, i % SPS, i * def.s16 + 0.03);
      }
      return oc.startRendering().then(function (buf) {
        noiseBuf = savedNoise;
        var L = buf.getChannelData(0), R = buf.getChannelData(1), n = L.length;
        var peak = 0, sum = 0, dc = 0, maxDelta = 0, zc = 0, prev = 0, nan = 0, clipped = 0;
        var lp = 0, sa = 1 - Math.exp(-2 * Math.PI * 150 / rate), lowSum = 0;
        var hop = Math.max(1, Math.round(rate * 0.01)), env = [], es = 0, ec = 0;
        for (var i2 = 0; i2 < n; i2++) {
          var x = (L[i2] + R[i2]) * 0.5, y = (L[i2] - R[i2]) * 0.5;
          if (!isFinite(x) || !isFinite(y)) { nan++; continue; }
          var a = Math.max(Math.abs(L[i2]), Math.abs(R[i2]));
          if (a > peak) peak = a;
          if (a >= 0.999) clipped++;
          sum += x * x; dc += x;
          var d = Math.abs(x - prev); if (d > maxDelta) maxDelta = d;
          if ((x >= 0) !== (prev >= 0)) zc++;
          prev = x;
          lp += sa * (x - lp); lowSum += lp * lp;
          es += x * x; ec++;
          if (ec >= hop) { env.push(Math.sqrt(es / ec)); es = 0; ec = 0; }
        }
        var rms = Math.sqrt(sum / n);
        return {
          stage: lv, bpm: def.bpm, bars: def.bars, loopSec: def.loopSec, seconds: dur,
          peak: peak, rms: rms, crest: rms > 0 ? peak / rms : 0, maxDelta: maxDelta,
          zcr: zc / dur, lowRatio: rms > 0 ? Math.sqrt(lowSum / n) / rms : 0,
          dc: dc / n, nan: nan, clipped: clipped, env: env
        };
      }, function (err) { noiseBuf = savedNoise; throw err; });
    }

    return {
      start: start, pause: pause, stop: stop, duck: duck, status: status, setStage: setStage, stage: function () { return curStage; },
      renderOffline: renderOffline, rebind: rebind, prime: prime,
      holdForFanfare: holdForFanfare, releaseFanfare: releaseFanfare, held: function () { return HELD; },
      log: function () { return mediaLog.slice(); },
      /* 검증용 — 현재 루프 트랙을 원하는 지점으로 이동(같은 버퍼에서 오프셋 재시작) */
      seek: function (sec) {
        if (!isMediaStage(curStage)) return false;
        var b = bufCache[curStage]; if (!b) return false;
        var s = ((Number(sec) || 0) % b.duration + b.duration) % b.duration;
        if (!active || !AC || AC.state === 'closed' || !master) { savedPos = s; return true; }
        startLoopNode(curStage, b, s, 0.02);
        return true;
      },
      mediaInfo: function () {
        if (!isMediaStage(curStage)) return null;
        var rec = loopCur && loopCur.stage === curStage ? loopCur : null;
        var b = bufCache[curStage];
        return {
          stage: curStage, file: STAGE_BGM_FILES[curStage], kind: 'AudioBufferSourceNode',
          time: +(rec ? loopPos(rec) : savedPos).toFixed(3),
          duration: rec ? +rec.dur.toFixed(3) : (b ? +b.duration.toFixed(3) : 0),
          paused: !rec, loop: true, loopStart: rec ? rec.node.loopStart : 0, loopEnd: rec ? +rec.node.loopEnd.toFixed(3) : 0,
          fileLoopStart: STAGE_BGM_LOOP[curStage].start, fileLoopEnd: STAGE_BGM_LOOP[curStage].end,
          loops: rec ? loopLoops(rec) : 0, playCount: rec ? 1 : 0, decoded: !!b, sourceCount: (rec ? 1 : 0) + loopFading.length
        };
      },
      /* 검증용 — 디코드된 루프 버퍼 실측(이음매·무음·클리핑) */
      loopStats: function (stage) {
        var b = bufCache[stage]; if (!b) return null;
        var sr = b.sampleRate, L = b.length, ch = b.numberOfChannels;
        var L0 = b.getChannelData(0), R0 = ch > 1 ? b.getChannelData(1) : L0;
        var i, sum = 0, pk = 0, clip = 0;
        for (i = 0; i < L; i++) {
          var m = (L0[i] + R0[i]) * 0.5; sum += m * m;
          var a = Math.max(Math.abs(L0[i]), Math.abs(R0[i]));
          if (a > pk) pk = a;
          if (a >= 0.999) clip++;
        }
        var win = Math.round(sr * 0.05), nWin = Math.floor(L / win), winMin = 1, winMax = 0, quietRun = 0, longestQuiet = 0;
        for (var w = 0; w < nWin; w++) {
          var s2 = 0; for (i = 0; i < win; i++) { var x = (L0[w * win + i] + R0[w * win + i]) * 0.5; s2 += x * x; }
          var r2 = Math.sqrt(s2 / win);
          if (r2 < winMin) winMin = r2; if (r2 > winMax) winMax = r2;
          if (r2 < 0.003) { quietRun++; if (quietRun > longestQuiet) longestQuiet = quietRun; } else quietRun = 0;
        }
        var seam = Math.abs(L0[L - 1] - L0[0]);
        var seamR = Math.abs(R0[L - 1] - R0[0]);
        var headRms = 0, hn = Math.min(L, win);
        for (i = 0; i < hn; i++) { var hx = (L0[i] + R0[i]) * 0.5; headRms += hx * hx; }
        headRms = Math.sqrt(headRms / hn);
        var tailRms = 0;
        for (i = L - win; i < L; i++) { var tx = (L0[i] + R0[i]) * 0.5; tailRms += tx * tx; }
        tailRms = Math.sqrt(tailRms / win);
        return {
          stage: stage, file: STAGE_BGM_FILES[stage], duration: +(L / sr).toFixed(3), sampleRate: sr, channels: ch,
          rms: +Math.sqrt(sum / L).toFixed(5), peak: +pk.toFixed(4), clipped: clip,
          minWinRms: +winMin.toFixed(5), maxWinRms: +winMax.toFixed(5), longestQuietMs: longestQuiet * 50,
          seamJump: +seam.toFixed(4), seamJumpR: +seamR.toFixed(4),
          headRms50ms: +headRms.toFixed(4), tailRms50ms: +tailRms.toFixed(4),
          loopStart: 0, loopEnd: +(L / sr).toFixed(3), fileLoopStart: STAGE_BGM_LOOP[stage].start, fileLoopEnd: STAGE_BGM_LOOP[stage].end
        };
      },
      buffers: function () {
        var o = {};
        for (var k in bufCache) o[k] = { file: STAGE_BGM_FILES[k], dur: +bufCache[k].duration.toFixed(3), rate: bufCache[k].sampleRate, ch: bufCache[k].numberOfChannels };
        return o;
      },
      decodeAll: function () {
        var ps = [];
        for (var s = 1; s <= 5; s++) { try { ps.push(decodeLoop(s, AC)); } catch (e) {} }
        return Promise.all(ps).then(function (arr) { return arr.map(function (b) { return +b.duration.toFixed(3); }); });
      },
      /* 워치독 복구 — 미디어 단계면 현재 오프셋으로 소스 재시작, 합성 단계면 스케줄러 재가동 */
      recover: function (reason) {
        if (HELD) return false;          /* v15: 1단계 꽝 보너스(팡파레 단독) 중에는 BGM을 되살리지 않는다 */
        var c = AC; if (!c || c.state === 'closed' || !master) return false;
        if (isMediaStage(curStage)) {
          var b = bufCache[curStage]; if (!b) { decodeLoop(curStage, c); return false; }
          var pos = loopCur ? loopPos(loopCur) : savedPos;
          logBgm('recover', curStage, { reason: String(reason || ''), offset: +pos.toFixed(3) });
          startLoopNode(curStage, b, pos, 0.06);
          return true;
        }
        if (!timer) { if (!cur) cur = createStrip(c, curStage, master, irBuf); nextT = c.currentTime + 0.06; timer = setInterval(schedule, 60); }
        else nextT = c.currentTime + 0.06;
        try { schedule(); } catch (e) {}
        logBgm('recover', curStage, { reason: String(reason || ''), synth: true });
        return true;
      },
      /* 검증용 — 디코드·그래프 상태 */
      debug: function () {
        var alive = loopCur && loopCur.node;
        return {
          decoded: Object.keys(bufCache).map(Number), decoding: Object.keys(decodeP).map(Number), queued: decodeQueue.slice(), decodeCount: decodeCount,
          cur: alive ? { stage: loopCur.stage, dur: +loopCur.dur.toFixed(3), loopStart: loopCur.node.loopStart, loopEnd: +loopCur.node.loopEnd.toFixed(3), pos: +loopPos(loopCur).toFixed(3), loops: loopLoops(loopCur), gain: +loopCur.gain.gain.value.toFixed(4) } : null,
          strip: cur ? { stage: cur.stage, outGain: +cur.out.gain.value.toFixed(4), retiring: !!cur.retiring } : null,
          fading: loopFading.length, savedPos: savedPos, duck: duckG ? duckG.gain.value : null, ducked: ducked, duckMul: duckMul, duckBlocked: duckBlocked,
          held: HELD, holdFor: heldTag,
          master: master ? master.gain.value : null, seamXfadeMs: SEAM_XFADE * 1000
        };
      }
    };
  })();

  /* --- SPIN 회전음 루프: 평소 말발굽 우다다다 · 3단계 이상은 빨라지며 사이버 펄스 + 심장 박동 --- */
  var hoof = { on: false, timer: null, period: 320, stage: 0 };
  function hoofTick() {
    if (!hoof.on) return;
    var c = ac();
    if (c) {
      var st = hoof.stage;
      var speed = st >= 4 ? 2.05 : (st === 3 ? 1.72 : (st === 2 ? 1.3 : 1));
      var per = hoof.period / speed;
      sfx.gallop(325, 1, 0);
      if (st >= 3) {
        sfx.heart(0.0, 0.95);
        sfx.pulse(per * 0.28, 880);
        sfx.pulse(per * 0.52, 1109);
        sfx.pulse(per * 0.78, 1319);
      } else if (st === 2) {
        sfx.heart(0.0, 0.7);
      }
      hoof.timer = setTimeout(hoofTick, per * 1000 * 0.985);
    } else {
      hoof.timer = setTimeout(hoofTick, 320);
    }
  }
  function startHoof() {
    if (hoof.on) return;
    hoof.on = true; hoof.stage = 0;
    hoofTick();
  }
  function setHoofStage(n) { hoof.stage = n; }
  function stopHoof() {
    hoof.on = false;
    if (hoof.timer) { clearTimeout(hoof.timer); hoof.timer = null; }
  }

  /* --- 가로 3개 리치 전용 사운드: 가속 말발굽·드럼롤 + 심장 박동 + 상승 신스 텐션 --- */
  var REACH_ROLL = 2450;   /* 마지막 1열 롱 스핀(ms) — 2.3~2.6초 */
  var REACH_LAND = 1100;   /* 슬로모션 감속 착지(ms) */
  var reachState = { on: false, rows: [], timer: null, loopTimer: null, t0: 0, tick: 0 };
  function reachTensionTick() {
    if (!reachState.on) return;
    var el = (performance.now() - reachState.t0) / 1000;
    var p = clamp(el / (REACH_ROLL / 1000), 0, 1);
    var per = Math.round(240 - 130 * p);                 /* 말발굽 주기 240ms → 110ms 점점 빨라짐 */
    var c = ac();
    if (c) {
      sfx.gallop(per, 1.0 + p * 0.32, 0);                /* 가속되는 말발굽 우다다다 */
      noiseHit(0.055, 0.03 + 0.035 * p, 0, 'bandpass', 850 + p * 1100, 380, 1.15); /* 드럼롤 */
      if (reachState.tick % 2 === 0) sfx.heart(0.015, 0.8 + p * 0.4);              /* 심장 박동 점점 세게 */
      var base = 164.8 * Math.pow(2, p * 1.15);          /* 상승 신스 텐션 E3 → ~E4+ */
      tone(base, per / 1000 * 1.05, 'sawtooth', 0.034 + 0.03 * p, 0, { attack: 0.02 });
      tone(base * 1.5, per / 1000 * 0.9, 'triangle', 0.028 + 0.022 * p, 0.012);
      tone(base * 2, per / 1000 * 0.55, 'square', 0.016 + 0.012 * p, 0.02);
      if (reachState.tick % 4 === 0) sfx.riser(per / 1000 * 2.2, 0);
    }
    reachState.tick++;
    reachState.timer = setTimeout(reachTensionTick, per);
  }
  function startReachTension() {
    stopReachTension();
    reachState.t0 = performance.now(); reachState.tick = 0;
    /* 마지막 1열 회전 가속: 62ms → 38ms */
    var strip = stripEls[3];
    if (strip) strip.style.setProperty('--reach-loop', '62ms');
    reachState.loopTimer = setInterval(function () {
      if (!reachState.on) return;
      var p = clamp((performance.now() - reachState.t0) / REACH_ROLL, 0, 1);
      if (strip) strip.style.setProperty('--reach-loop', Math.round(62 - 24 * p) + 'ms');
    }, 110);
    if (state.sound) reachTensionTick();
  }
  function stopReachTension() {
    if (reachState.timer) { clearTimeout(reachState.timer); reachState.timer = null; }
    if (reachState.loopTimer) { clearInterval(reachState.loopTimer); reachState.loopTimer = null; }
  }

  /* ============================================================
     무드 글로우 캔버스 — 모니터 바깥 외곽으로 번지는 후광·확산 파동
     · d0511cb 원본의 외곽 글로우(정지 베이스 링 · 단계별 시안/바이올렛/크림슨/골드
       후광 · 3단계+ 이중 림 맥동 · 1단계 시안 1회 맥동)를 그대로 복원
     · 단, 빙글빙글 도는 동그란 광점(머리)·회전 꼬리(orbiting dot/trail)는 OFF
     · 1·2·3·4열 전부 착지 완료된 순간 딱 1번 landPulse(): 모니터 왼·오른 세로 가장자리에서
       좌우(가로)로 크게 번지는 네온 파동, 위·아래(세로)는 가깝고 은은하게(콤팩트) — 가로·세로 확산 스와프
     ============================================================ */
  var Mood = (function () {
    var cv = moodCv, ctx = cv.getContext('2d');
    var BLEED = 46;
    var cssW = 100, cssH = 100, dpr = 1;
    var geo = null, geoOuter = null;
    var lastT = 0, rafId = 0;
    var halo = 1, tHalo = 1, dual = 0, tDual = 1e-9, palette = 'default', tPal = 'default';
    var pulse = null, lands = [];

    /* 1~5단계 색 — 무지개 순서: 빨 · 주 · 노 · 초 · 파 (단색 계열 팔레트) */
    var PALS = {
      dark: {
        'default': ['#22D3EE', '#38BDF8', '#8B5CF6', '#EC4899', '#F43F5E', '#F43F5E'],
        red:    ['#FECACA', '#FCA5A5', '#F87171', '#EF4444', '#DC2626', '#B91C1C'],
        orange: ['#FED7AA', '#FDBA74', '#FB923C', '#F97316', '#EA580C', '#C2410C'],
        yellow: ['#FEF9C3', '#FDE68A', '#FACC15', '#EAB308', '#CA8A04', '#A16207'],
        green:  ['#BBF7D0', '#86EFAC', '#4ADE80', '#22C55E', '#16A34A', '#15803D'],
        blue:   ['#BFDBFE', '#93C5FD', '#60A5FA', '#3B82F6', '#2563EB', '#1D4ED8']
      },
      light: {
        'default': ['#0EA5A5', '#14B8A6', '#FB8A8A', '#FB7185', '#F43F5E', '#F43F5E'],
        red:    ['#FCA5A5', '#F87171', '#EF4444', '#DC2626', '#B91C1C', '#991B1B'],
        orange: ['#FDBA74', '#FB923C', '#F97316', '#EA580C', '#C2410C', '#9A3412'],
        yellow: ['#FDE047', '#FACC15', '#EAB308', '#CA8A04', '#A16207', '#854D0E'],
        green:  ['#86EFAC', '#4ADE80', '#22C55E', '#16A34A', '#15803D', '#166534'],
        blue:   ['#93C5FD', '#60A5FA', '#3B82F6', '#2563EB', '#1D4ED8', '#1E40AF']
      }
    };
    /* v37 — 포세이돈 전용 단계 팔레트: 번개 색과 동일, 기준 슬롯 단계 색과 통일(1 빨강 · 2 주황 · 3 노랑 · 4 초록 · 5 파랑) — 적토마·야인시대 PALS 불변 */
    /* v38 — 야인시대·카지노 로열도 같은 기준 단계 팔레트(1 빨강 · 2 주황 · 3 노랑 · 4 초록 · 5 파랑)로 통일 — 세 테마 머신 공용, 적토마 PALS 불변 */
    var POSEIDON_PALS = {
      red:    ['#FFE2E5', '#FF9AA4', '#FF5C68', '#ff2e3b', '#D41E2A', '#A5141F'],
      orange: ['#FFF1DC', '#FFD79A', '#FFB45C', '#ff8c1a', '#E06E00', '#B55800'],
      yellow: ['#FFFBE0', '#FFF3A8', '#FFE472', '#ffd23f', '#D9A30C', '#A67A00'],
      green:  ['#E3FFF1', '#B0FFD6', '#6CF7B6', '#29f08a', '#12C66E', '#0A9A55'],
      blue:   ['#E8F7FF', '#B8E8FF', '#7CD4FF', '#2eb8ff', '#158FDB', '#0B6CB0']
    };
    var palCache = {}, stopsNow = null;   /* stopsNow: 현재 표시 중인 RGB 스톱(단계 전환 시 서서히 크로스페이드) */
    function rgbOf(hex) {
      return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
    }
    function palStops() {
      var th = curTheme(), key = th + ':' + palette;
      if (IS_THEMED) key = 'themed:' + palette;   /* v38 — 포세이돈·야인시대·카지노 로열 모두 기준 단계 팔레트 사용 */
      if (!palCache[key]) {
        var src = (IS_THEMED && POSEIDON_PALS[palette]) ? POSEIDON_PALS[palette] : ((PALS[th] && PALS[th][palette]) || PALS[th]['default']);
        palCache[key] = src.map(rgbOf);
      }
      return palCache[key];
    }
    function colorAt(stops, u) {
      var n = stops.length, x = clamp(u, 0, 1) * (n - 1);
      var i = Math.min(n - 2, Math.floor(x)), f = x - i;
      var a = stops[i], b = stops[i + 1];
      return [Math.round(a[0] + (b[0] - a[0]) * f), Math.round(a[1] + (b[1] - a[1]) * f), Math.round(a[2] + (b[2] - a[2]) * f)];
    }

    function buildGeo(cx, cy, hw, hh, r) {
      var segs = [];
      segs.push({ t: 'L', x0: cx - hw + r, y0: cy - hh, x1: cx + hw - r, y1: cy - hh });
      segs.push({ t: 'A', cx: cx + hw - r, cy: cy - hh + r, r: r, a0: -Math.PI / 2, a1: 0 });
      segs.push({ t: 'L', x0: cx + hw, y0: cy - hh + r, x1: cx + hw, y1: cy + hh - r });
      segs.push({ t: 'A', cx: cx + hw - r, cy: cy + hh - r, r: r, a0: 0, a1: Math.PI / 2 });
      segs.push({ t: 'L', x0: cx + hw - r, y0: cy + hh, x1: cx - hw + r, y1: cy + hh });
      segs.push({ t: 'A', cx: cx - hw + r, cy: cy + hh - r, r: r, a0: Math.PI / 2, a1: Math.PI });
      segs.push({ t: 'L', x0: cx - hw, y0: cy + hh - r, x1: cx - hw, y1: cy - hh + r });
      segs.push({ t: 'A', cx: cx - hw + r, cy: cy - hh + r, r: r, a0: Math.PI, a1: 1.5 * Math.PI });
      var total = 0, i;
      for (i = 0; i < segs.length; i++) {
        var s = segs[i];
        s.len = s.t === 'L' ? Math.hypot(s.x1 - s.x0, s.y1 - s.y0) : Math.abs(s.a1 - s.a0) * s.r;
        total += s.len;
      }
      var M = Math.max(140, Math.round(total / 2.4));
      var step = total / M;
      var pts = new Float32Array(M * 2);
      var acc = 0, si = 0;
      for (i = 0; i < M; i++) {
        var sv = i * step;
        while (si < segs.length - 1 && sv > acc + segs[si].len) { acc += segs[si].len; si++; }
        var sg = segs[si], local = Math.min(sg.len, Math.max(0, sv - acc));
        var px, py;
        if (sg.t === 'L') {
          var u = sg.len ? local / sg.len : 0;
          px = sg.x0 + (sg.x1 - sg.x0) * u; py = sg.y0 + (sg.y1 - sg.y0) * u;
        } else {
          var ang = sg.a0 + local / sg.r;
          px = sg.cx + sg.r * Math.cos(ang); py = sg.cy + sg.r * Math.sin(ang);
        }
        pts[i * 2] = px; pts[i * 2 + 1] = py;
      }
      return { pts: pts, M: M, step: step, P: total };
    }

    function resize() {
      var mw = monitorEl.clientWidth, mh = monitorEl.clientHeight;
      if (!mw || !mh) return;
      cssW = mw + BLEED * 2; cssH = mh + BLEED * 2;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr);
      resizeWave();
      var cs = getComputedStyle(monitorEl);
      var rad = parseFloat(cs.borderTopLeftRadius) || 30;
      var cx = cssW / 2, cy = cssH / 2;
      geo = buildGeo(cx, cy, mw / 2 + 9, mh / 2 + 9, rad + 9);
      geoOuter = buildGeo(cx, cy, mw / 2 + 20, mh / 2 + 20, rad + 20);
    }

    function strokeFullRing(g, lw, color, alpha) {
      ctx.globalAlpha = alpha; ctx.lineWidth = lw; ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(g.pts[0], g.pts[1]);
      for (var i = 1; i < g.M; i++) ctx.lineTo(g.pts[i * 2], g.pts[i * 2 + 1]);
      ctx.closePath(); ctx.stroke();
    }
    /* ============================================================
       착지 파동(landPulse) — 1·2·3·4열 전부 착지한 순간 딱 1번
       · 가로(좌우): 모니터 왼·오른 세로 가장자리에서 화면 양옆으로 크고 강하게 번짐
                      (두꺼운 4겹 네온 파면 + 꼬리 시트 + 잔물결 2겹)
       · 세로(위·아래): 모니터 위·아래 가장자리에서 가깝게(콤팩트) 은은하게 번짐 — 아예 빼지 않음
       · 전체 화면 고정 레이어(#waveFx)에 그려 앱 프레임·모니터에 잘리지 않음(스크롤바 0)
       ============================================================ */
    var waveCv = $('waveFx'), waveCtx = waveCv ? waveCv.getContext('2d') : null;
    var waveTmp = document.createElement('canvas'), waveTmpCtx = waveTmp.getContext('2d');
    var WAVE_MS = 680;                       /* 파동 1회 지속(ms) — 600~750 구간 */
    var waveCount = 0, waveDbg = null, waveProbe = false, waveDirty = false;
    var waveVW = 0, waveVH = 0;
    function resizeWave() {
      if (!waveCv) return;
      waveVW = window.innerWidth; waveVH = window.innerHeight;
      var wd = Math.min(2, window.devicePixelRatio || 1);
      waveCv.width = Math.round(waveVW * wd); waveCv.height = Math.round(waveVH * wd);
      waveTmp.width = waveCv.width; waveTmp.height = waveCv.height;
    }
    function waveRGBA(rgb, a, hot) {
      a = Math.max(0, Math.min(1, a));
      if (hot) return 'rgba(' + Math.round(rgb[0] + (255 - rgb[0]) * 0.58) + ',' + Math.round(rgb[1] + (255 - rgb[1]) * 0.58) + ',' + Math.round(rgb[2] + (255 - rgb[2]) * 0.58) + ',' + a.toFixed(3) + ')';
      return 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + a.toFixed(3) + ')';
    }
    function waveProbeStats(L, R, T, B) {
      var W = waveCv.width, H = waveCv.height, u32;
      try { u32 = new Uint32Array(waveCtx.getImageData(0, 0, W, H).data.buffer); } catch (e) { return null; }
      var sx = W / Math.max(1, waveVW), sy = H / Math.max(1, waveVH);
      var minX = W, maxX = -1, minY = H, maxY = -1, px = 0;
      for (var y = 0; y < H; y++) {
        var row = y * W;
        for (var x = 0; x < W; x++) {
          if ((u32[row + x] >>> 24) > 8) {
            px++;
            if (x < minX) minX = x; if (x > maxX) maxX = x;
            if (y < minY) minY = y; if (y > maxY) maxY = y;
          }
        }
      }
      if (!px) return { px: 0 };
      var x0 = minX / sx, x1 = (maxX + 1) / sx, y0 = minY / sy, y1 = (maxY + 1) / sy;
      return {
        px: px, vw: waveVW, vh: waveVH,
        minX: +x0.toFixed(1), maxX: +x1.toFixed(1), minY: +y0.toFixed(1), maxY: +y1.toFixed(1),
        leftReach: +(L - x0).toFixed(1), rightReach: +(x1 - R).toFixed(1),
        topReach: +(T - y0).toFixed(1), bottomReach: +(y1 - B).toFixed(1),
        monL: +L.toFixed(1), monR: +R.toFixed(1), monT: +T.toFixed(1), monB: +B.toFixed(1),
        clipLeft: minX <= 0, clipRight: maxX >= W - 1, clipTop: minY <= 0, clipBottom: maxY >= H - 1
      };
    }
    function drawLandWave(lp, t, mr) {
      if (!waveCv || !waveVW) return;
      var rgb = rgbOf(lp.color);
      var L = mr.left, R = mr.right, T = mr.top, B = mr.bottom, W = R - L, H = B - T;
      var room = Math.min(L, waveVW - R);
      /* 가로 = 크게(화면 양옆 여유 안에서 잘리지 않게) / 세로 = 콤팩트(모니터 위·아래 바로 가까이) */
      var maxDX = Math.max(16, Math.min(room - 14, W * 0.24, 120));
      var maxDY = Math.max(9, Math.min(15, H * 0.034));
      var e = 1 - Math.pow(1 - t, 2.1);              /* 빠르게 번져나가 감속하며 잦아듦 */
      var dx = Math.max(0.5, e * maxDX), dy = Math.max(0.5, e * maxDY);
      var attack = Math.min(1, t / 0.07);            /* 착지 순간 바로 점등 */
      var fade = Math.pow(1 - t, 1.5);               /* ~680ms 동안 부드럽게 소멸 */
      var A = Math.max(0, Math.min(1.25, attack * fade * (lp.strength || 1)));
      if (A <= 0.003) return;

      /* ── Pass A: 가로(좌우) — 크고 선명한 네온 파동. 세로 범위는 모니터 높이 [T,B] 안 + 위·아래 모서리 소프트 페이드 ── */
      var tc = waveTmpCtx;
      tc.setTransform(1, 0, 0, 1, 0, 0);
      tc.globalCompositeOperation = 'source-over';
      tc.globalAlpha = 1;
      tc.clearRect(0, 0, waveTmp.width, waveTmp.height);
      tc.setTransform(dpr, 0, 0, dpr, 0, 0);
      tc.lineCap = 'round';
      for (var s = 0; s < 2; s++) {
        var edge = s === 0 ? L : R, dir = s === 0 ? -1 : 1;
        var fx = edge + dir * dx;
        /* 꼬리(wake) — 모니터 세로 가장자리에서 파면까지 가로로 번지는 빛 시트 */
        var gr = tc.createLinearGradient(edge, 0, fx, 0);
        gr.addColorStop(0, waveRGBA(rgb, A * 0.12));
        gr.addColorStop(0.45, waveRGBA(rgb, A * 0.26));
        gr.addColorStop(1, waveRGBA(rgb, A * 0.58));
        tc.fillStyle = gr;
        tc.fillRect(Math.min(edge, fx), T - 4, dx, H + 8);
        /* 메인 파면 — 두꺼운 4겹 네온 빔(블룸·글로우·미드·핫코어) */
        tc.strokeStyle = waveRGBA(rgb, A * 0.10); tc.lineWidth = 34;
        tc.beginPath(); tc.moveTo(fx, T - 10); tc.lineTo(fx, B + 10); tc.stroke();
        tc.strokeStyle = waveRGBA(rgb, A * 0.24); tc.lineWidth = 15;
        tc.beginPath(); tc.moveTo(fx, T - 10); tc.lineTo(fx, B + 10); tc.stroke();
        tc.strokeStyle = waveRGBA(rgb, A * 0.44); tc.lineWidth = 5.5;
        tc.beginPath(); tc.moveTo(fx, T - 10); tc.lineTo(fx, B + 10); tc.stroke();
        tc.strokeStyle = waveRGBA(rgb, A * 0.88, true); tc.lineWidth = 2.3;
        tc.beginPath(); tc.moveTo(fx, T - 10); tc.lineTo(fx, B + 10); tc.stroke();
        /* 뒤따르는 잔물결(에코) 2겹 */
        var ex = [edge + dir * dx * 0.68, edge + dir * dx * 0.38];
        var ea = [A * 0.46, A * 0.24];
        for (var q = 0; q < 2; q++) {
          tc.strokeStyle = waveRGBA(rgb, ea[q] * 0.16); tc.lineWidth = q === 0 ? 18 : 12;
          tc.beginPath(); tc.moveTo(ex[q], T - 6); tc.lineTo(ex[q], B + 6); tc.stroke();
          tc.strokeStyle = waveRGBA(rgb, ea[q] * 0.34); tc.lineWidth = q === 0 ? 6 : 4;
          tc.beginPath(); tc.moveTo(ex[q], T - 6); tc.lineTo(ex[q], B + 6); tc.stroke();
          tc.strokeStyle = waveRGBA(rgb, ea[q] * 0.62, true); tc.lineWidth = q === 0 ? 1.6 : 1.2;
          tc.beginPath(); tc.moveTo(ex[q], T - 6); tc.lineTo(ex[q], B + 6); tc.stroke();
        }
      }
      /* 세로 소프트 마스크: [T,B] 밖은 투명, 위·아래 모서리는 부드럽게 */
      tc.setTransform(1, 0, 0, 1, 0, 0);
      tc.globalCompositeOperation = 'destination-in';
      var vf = Math.min(0.24, 44 / Math.max(1, H));
      var mTpx = T * dpr, mBpx = B * dpr;
      var vg = tc.createLinearGradient(0, mTpx, 0, mBpx);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(vf * 0.35, 'rgba(0,0,0,0.45)');
      vg.addColorStop(vf, 'rgba(0,0,0,1)');
      vg.addColorStop(1 - vf, 'rgba(0,0,0,1)');
      vg.addColorStop(1 - vf * 0.35, 'rgba(0,0,0,0.45)');
      vg.addColorStop(1, 'rgba(0,0,0,0)');
      tc.fillStyle = vg;
      tc.fillRect(0, 0, waveTmp.width, waveTmp.height);
      tc.globalCompositeOperation = 'source-over';
      waveCtx.globalAlpha = 1;
      waveCtx.drawImage(waveTmp, 0, 0);

      /* ── Pass B: 세로(위·아래) — 가깝고 콤팩트한 은은한 잔광(삭제 아님). 가로 범위는 모니터 폭 [L,R] 안 + 좌우 끝 소프트 페이드 ── */
      tc.setTransform(1, 0, 0, 1, 0, 0);
      tc.globalCompositeOperation = 'source-over';
      tc.clearRect(0, 0, waveTmp.width, waveTmp.height);
      tc.setTransform(dpr, 0, 0, dpr, 0, 0);
      tc.lineCap = 'round';
      for (var s2 = 0; s2 < 2; s2++) {
        var edgeY = s2 === 0 ? T : B, dirY = s2 === 0 ? -1 : 1;
        var fy = edgeY + dirY * dy;
        var gv = tc.createLinearGradient(0, edgeY, 0, fy);
        gv.addColorStop(0, waveRGBA(rgb, A * 0.06));
        gv.addColorStop(1, waveRGBA(rgb, A * 0.24));
        tc.fillStyle = gv;
        tc.fillRect(L - 4, Math.min(edgeY, fy), W + 8, dy);
        /* 파면 라인 — 가로 파면보다 얇고 약하게 */
        tc.strokeStyle = waveRGBA(rgb, A * 0.12); tc.lineWidth = 7;
        tc.beginPath(); tc.moveTo(L - 8, fy); tc.lineTo(R + 8, fy); tc.stroke();
        tc.strokeStyle = waveRGBA(rgb, A * 0.26); tc.lineWidth = 3;
        tc.beginPath(); tc.moveTo(L - 8, fy); tc.lineTo(R + 8, fy); tc.stroke();
        tc.strokeStyle = waveRGBA(rgb, A * 0.62, true); tc.lineWidth = 1.5;
        tc.beginPath(); tc.moveTo(L - 8, fy); tc.lineTo(R + 8, fy); tc.stroke();
        /* 아주 옅은 잔물결 1겹 */
        var ey = edgeY + dirY * dy * 0.5;
        tc.strokeStyle = waveRGBA(rgb, A * 0.16, true); tc.lineWidth = 1.1;
        tc.beginPath(); tc.moveTo(L, ey); tc.lineTo(R, ey); tc.stroke();
      }
      /* 가로 소프트 마스크: [L,R] 밖은 투명, 좌우 끝은 부드럽게 */
      tc.setTransform(1, 0, 0, 1, 0, 0);
      tc.globalCompositeOperation = 'destination-in';
      var hf = Math.min(0.22, 44 / Math.max(1, W));
      var mLpx = L * dpr, mRpx = R * dpr;
      var hg = tc.createLinearGradient(mLpx, 0, mRpx, 0);
      hg.addColorStop(0, 'rgba(0,0,0,0)');
      hg.addColorStop(hf * 0.35, 'rgba(0,0,0,0.45)');
      hg.addColorStop(hf, 'rgba(0,0,0,1)');
      hg.addColorStop(1 - hf, 'rgba(0,0,0,1)');
      hg.addColorStop(1 - hf * 0.35, 'rgba(0,0,0,0.45)');
      hg.addColorStop(1, 'rgba(0,0,0,0)');
      tc.fillStyle = hg;
      tc.fillRect(0, 0, waveTmp.width, waveTmp.height);
      tc.globalCompositeOperation = 'source-over';
      waveCtx.drawImage(waveTmp, 0, 0);

      if (waveProbe) waveDbg = waveProbeStats(L, R, T, B);
    }

    function draw(now) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);
      if (!geo) return;
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      var dark = curTheme() === 'dark';
      var stops = stopsNow || palStops();
      var c0 = colorAt(stops, 0), c2 = colorAt(stops, 0.55);
      var pul = 0.55 + 0.45 * Math.sin(now / 190);   /* 단계별 외곽 후광 맥동 (원본 이중 림과 동일 주기) */
      var breath = 0.62 + 0.38 * pul;

      /* 정지 베이스 링 (d0511cb 원본 값) */
      strokeFullRing(geo, 1.4, dark ? '#6FB6E8' : '#8AA0BF', dark ? 0.36 : 0.42);
      strokeFullRing(geo, 5, dark ? '#6FB6E8' : '#8AA0BF', dark ? 0.07 : 0.10);

      /* 단계별 외곽 후광 — 모니터 테두리 밖으로 번지는 글로우 (회전 없음 · halo 세기에 따라 확산) */
      var gap = 5 + halo * 2;
      var gA = buildGeo(cssW / 2, cssH / 2, monitorEl.clientWidth / 2 + 9 + gap, monitorEl.clientHeight / 2 + 9 + gap, 39 + gap);
      strokeFullRing(gA, 12 + halo * 6, 'rgb(' + c0[0] + ',' + c0[1] + ',' + c0[2] + ')', (0.060 + 0.034 * (halo - 1)) * breath);
      strokeFullRing(gA, 26 + halo * 9, 'rgb(' + c0[0] + ',' + c0[1] + ',' + c0[2] + ')', (0.034 + 0.022 * (halo - 1)) * breath);
      strokeFullRing(gA, 8 + halo * 3, 'rgb(' + c2[0] + ',' + c2[1] + ',' + c2[2] + ')', 0.030 * breath * halo);

      /* 이중 림 글로우 (3단계+) — d0511cb 원본 */
      if (dual > 0.02) {
        var oc = colorAt(stops, 0.25);
        strokeFullRing(geoOuter, 1.6, 'rgb(' + oc[0] + ',' + oc[1] + ',' + oc[2] + ')', 0.55 * dual * (0.55 + 0.45 * pul));
        strokeFullRing(geoOuter, 12 + halo * 3, 'rgb(' + oc[0] + ',' + oc[1] + ',' + oc[2] + ')', 0.11 * dual * pul);
        strokeFullRing(geoOuter, 26, 'rgb(' + c0[0] + ',' + c0[1] + ',' + c0[2] + ')', 0.06 * dual * pul);
      }
      /* 1단계 시안 1회 맥동 — d0511cb 원본 */
      if (pulse) {
        var pt = (now - pulse.t0) / 700;
        if (pt >= 1) pulse = null;
        else {
          var pr = 10 + pt * 26;
          var g2 = buildGeo(cssW / 2, cssH / 2, monitorEl.clientWidth / 2 + 9 + pr, monitorEl.clientHeight / 2 + 9 + pr, 39 + pr);
          var pc = colorAt(stops, 0.62), pl = colorAt(stops, 0.16);
          strokeFullRing(g2, 2.2, 'rgb(' + pl[0] + ',' + pl[1] + ',' + pl[2] + ')', (1 - pt) * 0.8);
          strokeFullRing(g2, 14, 'rgb(' + pc[0] + ',' + pc[1] + ',' + pc[2] + ')', (1 - pt) * 0.22);
        }
      }
      /* 착지 파동 — 4열 전부 착지한 뒤 딱 1번, 전체 화면 고정 레이어(#waveFx)에 그림 */
      if (waveCv && (lands.length || waveDirty)) {
        waveCtx.setTransform(1, 0, 0, 1, 0, 0);
        waveCtx.globalCompositeOperation = 'source-over';
        waveCtx.globalAlpha = 1;
        waveCtx.clearRect(0, 0, waveCv.width, waveCv.height);
        waveDirty = false;
        if (lands.length) {
          var mr = monitorEl.getBoundingClientRect();
          for (var li = lands.length - 1; li >= 0; li--) {
            var lp = lands[li];
            var lt = (now - lp.t0) / WAVE_MS;
            if (lt >= 1) { lands.splice(li, 1); continue; }
            if (lt < 0) continue;
            drawLandWave(lp, lt, mr);
            waveDirty = true;
          }
        }
      }
      ctx.globalAlpha = 1;
    }

    function frame(now) {
      var dt = lastT ? Math.min(64, now - lastT) : 16;
      lastT = now;
      /* 단계 색·후광 세기는 뚝 끊기지 않고 ~1.2초에 걸쳐 서서히 스며들어 완전한 단색으로 */
      var e1 = Math.min(1, dt / 420);
      halo += (tHalo - halo) * e1;
      dual += (tDual - dual) * e1;
      var target = palStops();
      if (!stopsNow || stopsNow.length !== target.length) stopsNow = target.map(function (c) { return c.slice(); });
      else {
        var k = 1 - Math.exp(-dt / 260);   /* 지수 크로스페이드: 약 1.2초에 99% 목표 색 도달 */
        for (var i = 0; i < target.length; i++) for (var j = 0; j < 3; j++) stopsNow[i][j] += (target[i][j] - stopsNow[i][j]) * k;
      }
      draw(now);
      rafId = requestAnimationFrame(frame);
    }

    function start() {
      if (rafId) return;
      lastT = 0;
      rafId = requestAnimationFrame(frame);
    }
    function set(o) {
      o = o || {};
      if (o.halo != null) tHalo = o.halo;
      if (o.dual != null) tDual = o.dual;
      if (o.palette) { palette = o.palette; tPal = o.palette; }
    }
    function reset() { tHalo = 1; tDual = 0; palette = 'default'; tPal = 'default'; pulse = null; }
    function pulseCyan() { pulse = { t0: performance.now() }; }
    function landPulse(col, strength) {
      var st = Number(app.getAttribute('data-stage')) || 0;
      var th = curTheme();
      /* 단계 색과 같은 무지개 순서: 1 빨강 · 2 주황 · 3 노랑 · 4 초록 · 5 파랑 (대기/일반 착지는 시안) */
      var color = st === 5 ? '#3B82F6' : st === 4 ? '#22C55E' : st === 3 ? '#FACC15' : st === 2 ? '#F97316' : st === 1 ? '#EF4444' : (th === 'light' ? '#0891B2' : '#67E8F9');
      if (IS_THEMED && st >= 1) color = st === 5 ? '#2eb8ff' : st === 4 ? '#29f08a' : st === 3 ? '#ffd23f' : st === 2 ? '#ff8c1a' : '#ff2e3b';   /* v37 — 기준 단계 색과 통일 · v38 포세이돈·야인시대·카지노 로열 공통 */
      lands.push({ t0: performance.now(), color: color, strength: strength == null ? 1 : strength });
      waveCount++;
    }

    if (window.ResizeObserver) {
      try { new ResizeObserver(function () { resize(); }).observe(monitorEl); } catch (e) {}
    }
    window.addEventListener('resize', function () { resize(); });

    return {
      start: start, resize: resize, set: set, reset: reset, pulseCyan: pulseCyan, landPulse: landPulse,
      refresh: function () {},
      status: function () { return { halo: halo, dual: dual, palette: palette, lands: lands.length, waves: waveCount, waveDbg: waveDbg }; },
      probeWave: function (on) { waveProbe = on !== false; if (!waveProbe) waveDbg = null; return waveProbe; }
    };
  })();

  /* ============================================================
     FX 캔버스 — 사이버 폭죽 · 스파크 · 골드 샤워 · 레이저 빔
     ============================================================ */
  var FX = (function () {
    var cv = $('fxCanvas'), ctx = cv.getContext('2d');
    var W = 0, H = 0, dpr = 1;
    var parts = [], beams = [], emitters = [];
    var running = false, rafId = 0, last = 0;
    var sprites = {};
    var COLORS = { cyan: '#22D3EE', gold: '#FBBF24', magenta: '#F472B6', ice: '#93C5FD', white: '#FFFFFF', lime: '#A3E635', red: '#FB7185', violet: '#A78BFA', orange: '#FB923C', amber: '#FDE68A' };
    /* v33 — 3호기 야인시대: 1940 종로 느와르 팔레트 — 사이버 시안·마젠타·네온을 전부 앰버·브라스·크림슨·횃불 주황으로 치환 */
    if (IS_YAIN) {
      COLORS.cyan = '#FFB347';      /* 앰버 브라스 */
      COLORS.magenta = '#E0452B';   /* 크림슨 */
      COLORS.ice = '#FFE3A8';       /* 따뜻한 전구빛 */
      COLORS.gold = '#FFC24D';      /* 황금 */
      COLORS.white = '#FFF6E0';     /* 종이 크림 */
      COLORS.lime = '#F2B84B';      /* 놋쇠 */
      COLORS.red = '#D93025';       /* 인장 붉은빛 */
      COLORS.violet = '#B4532A';    /* 구리 */
      COLORS.orange = '#FF8A2B';    /* 불티 주황 */
      COLORS.amber = '#FFD98A';     /* 앰버 */
      COLORS.yellow = '#FFE08A';
    }
    /* v35 — 4호기 카지노 로열: 블랙·골드·크림슨·샴페인 팔레트 (사이버 시안·마젠타·네온 치환) */
    if (IS_CASINO) {
      COLORS.cyan = '#FFD24A';      /* 골드 */
      COLORS.magenta = '#FF2E3B';   /* 크림슨 */
      COLORS.ice = '#F4F7FF';       /* 다이아 화이트 */
      COLORS.gold = '#FFD24A';      /* VIP 골드 */
      COLORS.white = '#FFF8E6';     /* 샴페인 */
      COLORS.lime = '#E8C36A';      /* 샴페인 골드 */
      COLORS.red = '#FF2E3B';       /* 크림슨 */
      COLORS.violet = '#8E7A54';    /* 앤틱 골드 */
      COLORS.orange = '#FFB13B';    /* 앰버 */
      COLORS.amber = '#FFE9A8';     /* 샴페인 스파클 */
      COLORS.yellow = '#FFF1C4';
    }

    /* v12: 황금 레드마 동전 대폭발 · 15초 잭팟 피날레 스포트라이트 */
    var coinImg = new Image(); coinImg.src = ICON_DIR + 'wild.webp';
    var coinReady = false, coinSpriteCv = null, coinSpriteSilverCv = null;
    var casinoChipCv = null, casinoGemCv = null, casinoCardCv = null;   /* v35 카지노 로열 전용 파티클 스프라이트 */
    coinImg.onload = function () { coinReady = true; coinSpriteCv = null; coinSpriteSilverCv = null; };
    var coinCount = 0, coinBursts = 0, megaBursts = 0, feverCount = 0, spotUntil = 0;
    /* v15 5단계 — 350° 회전 빔: 꽝 = 부드러운 네온 서치라이트(6줄기) / 잭팟 = 나이트 클럽 초고속 컬러 체인지 레이저 빔폭주 */
    var beamMode = null, beamStart = 0;   /* null | 'stage5-bust' | 'jackpot-club' */
    function beamSpeedDeg() { return beamMode === 'jackpot-club' ? (IS_YAIN ? 204 : 288) : (beamMode === 'stage5-bust' ? (IS_YAIN ? 96 : 108) : 0); }   /* 도/초 — 클럽 = 꽝의 2.67배속 (야인시대는 앰버 빔을 조금 더 웅장하게) */
    function setBeamMode(mode) {
      var m = (mode === 'stage5-bust' || mode === 'jackpot-club') ? mode : null;
      if (m === beamMode) return beamMode;
      beamMode = m; beamStart = performance.now();
      if (m) ensureLoop();
      return beamMode;
    }
    /* v15 3단계 — 실버 레드마 동전: activeStage 3~4단계(잭팟 이전)는 실버, 0·1·2·5단계는 기존 골드 */
    var coinThemeOverride = null;
    function coinThemeNow() {
      if (coinThemeOverride) return coinThemeOverride;
      if (activeStage === 5) return bonusMode ? 'silver' : 'gold';   /* v15: 5단계 꽝 = 실버 / 5단계 잭팟 = 황금 */
      return (activeStage >= 3 && activeStage <= 4) ? 'silver' : 'gold';
    }
    function setCoinTheme(t) { coinThemeOverride = (t === 'silver' || t === 'gold') ? t : null; return coinThemeNow(); }
    function coinStar(g, cx, cy, r, col) {
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(cx, cy - r); g.quadraticCurveTo(cx + r * 0.16, cy - r * 0.16, cx + r, cy);
      g.quadraticCurveTo(cx + r * 0.16, cy + r * 0.16, cx, cy + r);
      g.quadraticCurveTo(cx - r * 0.16, cy + r * 0.16, cx - r, cy);
      g.quadraticCurveTo(cx - r * 0.16, cy - r * 0.16, cx, cy - r);
      g.closePath(); g.fill();
    }

    function resize() {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = window.innerWidth; H = window.innerHeight;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    }
    window.addEventListener('resize', resize);
    resize();

    function hexRgb(hex) {
      if (hex.charAt(0) !== '#') return [255, 255, 255];
      return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
    }
    function sprite(name) {
      if (sprites[name]) return sprites[name];
      var c = document.createElement('canvas'); c.width = c.height = 48;
      var g = c.getContext('2d');
      var rgb = hexRgb(COLORS[name] || name);
      var gr = g.createRadialGradient(24, 24, 0, 24, 24, 24);
      gr.addColorStop(0, 'rgba(255,255,255,0.95)');
      gr.addColorStop(0.28, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0.85)');
      gr.addColorStop(1, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0)');
      g.fillStyle = gr; g.fillRect(0, 0, 48, 48);
      sprites[name] = c; return c;
    }

    function ensureLoop() {
      if (running) return;
      running = true; last = 0;
      rafId = requestAnimationFrame(tick);
    }
    function burst(x, y, opt) {
      opt = opt || {};
      var n = opt.n || 30;
      var cols = opt.colors || ['cyan', 'gold', 'magenta'];
      var spd = opt.speed || 5.2;
      var born = performance.now() + (opt.delay || 0);
      for (var i = 0; i < n; i++) {
        var ang = Math.random() * Math.PI * 2;
        var v = spd * (0.35 + Math.random() * 0.75);
        parts.push({
          kind: 'spark', x: x, y: y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v,
          g: 0.045, drag: 0.975, size: 10 + Math.random() * 20, color: cols[(Math.random() * cols.length) | 0],
          life: 0.85 + Math.random() * 0.9, age: 0, born: born
        });
      }
      /* 중심 플래시 */
      parts.push({ kind: 'flash', x: x, y: y, vx: 0, vy: 0, g: 0, drag: 1, size: 110 + Math.random() * 40, color: 'white', life: 0.28, age: 0, born: born });
      ensureLoop();
    }
    function screenRect() { return monitorEl.getBoundingClientRect(); }
    function fireworks(count) {
      var r = screenRect();
      var colsPool = [['cyan', 'gold', 'magenta'], ['cyan', 'ice', 'magenta'], ['gold', 'amber', 'magenta'], ['cyan', 'lime', 'gold']];
      for (var i = 0; i < count; i++) {
        var x = r.left + r.width * (0.16 + Math.random() * 0.68);
        var y = r.top + r.height * (0.14 + Math.random() * 0.6);
        burst(x, y, { n: 26 + ((Math.random() * 14) | 0), colors: colsPool[(Math.random() * colsPool.length) | 0], speed: 4.6 + Math.random() * 2.2, delay: i * 110 });
      }
    }
    function sparks(x, y, n, color) {
      for (var i = 0; i < n; i++) {
        var ang = Math.random() * Math.PI * 2, v = 1.5 + Math.random() * 3.6;
        parts.push({ kind: 'spark', x: x, y: y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v - 0.4, g: 0.05, drag: 0.97, size: 7 + Math.random() * 12, color: color || 'gold', life: 0.55 + Math.random() * 0.5, age: 0, born: performance.now() });
      }
      ensureLoop();
    }
    function laser(points, color, delay) {
      /* points: [[x,y], ...] (viewport px) — 점 사이를 잇는 광선 빔 */
      var now = performance.now() + (delay || 0);
      for (var i = 0; i < points.length - 1; i++) {
        beams.push({ x1: points[i][0], y1: points[i][1], x2: points[i + 1][0], y2: points[i + 1][1], t0: now + i * 90, dur: 380, hold: 620, color: color || 'ice', w: 7 });
      }
      ensureLoop();
    }
    function goldShower(durMs) {
      emitters.push({ kind: 'gold', until: performance.now() + (durMs || 2600), next: 0, every: 34 });
      ensureLoop();
    }
    function confettiBurst(x, y, n, cols) {
      for (var i = 0; i < n; i++) {
        var ang = -Math.PI / 2 + (Math.random() - 0.5) * 2.2, v = 5 + Math.random() * 7;
        parts.push({
          kind: 'conf', x: x, y: y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, g: 0.16, drag: 0.985,
          size: 5 + Math.random() * 5, color: cols[(Math.random() * cols.length) | 0], rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.5,
          life: 1.5 + Math.random() * 1.2, age: 0, born: performance.now()
        });
      }
      ensureLoop();
    }

    /* ============================================================
       v33 — 3호기 야인시대 전용 파티클: 불티(ember · 위로 피어오르는 앰버 불꽃) · 연기(smoke)
       ============================================================ */
    function emberBurst(x, y, n, power) {
      var pw = power || 1, now = performance.now();
      for (var i = 0; i < n; i++) {
        var ang = Math.random() * Math.PI * 2, v = (0.6 + Math.random() * 3.4) * pw;
        parts.push({
          kind: 'ember', x: x + (Math.random() - 0.5) * 48, y: y + (Math.random() - 0.5) * 48,
          vx: Math.cos(ang) * v, vy: Math.sin(ang) * v - (0.8 + Math.random() * 1.8) * pw,
          g: -(0.02 + Math.random() * 0.035), drag: 0.985, size: 4 + Math.random() * 9,
          color: Math.random() < 0.32 ? 'red' : (Math.random() < 0.5 ? 'orange' : 'amber'),
          life: 1.1 + Math.random() * 1.7, age: 0, born: now + Math.random() * 160
        });
      }
      ensureLoop();
    }
    function smokePuff(x, y, n, power) {
      var pw = power || 1, now = performance.now();
      for (var i = 0; i < n; i++) {
        parts.push({
          kind: 'smoke', x: x + (Math.random() - 0.5) * 60, y: y + (Math.random() - 0.5) * 30,
          vx: (Math.random() - 0.5) * 1.2 * pw, vy: -(0.25 + Math.random() * 0.75) * pw,
          g: -0.004, drag: 0.995, size: 34 + Math.random() * 54, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.12,
          color: Math.random() < 0.5 ? '#6E5440' : '#8A6A4E', life: 1.6 + Math.random() * 1.4, age: 0, born: now + Math.random() * 120
        });
      }
      ensureLoop();
    }

    /* ============================================================
       v12 — 황금 레드마 동전 (3D 느낌: 회전하며 옆면 두께·금빛 광택)
       ============================================================ */
    /* v33 — 야인시대 전용 주화: 김두한 메달리온(앤티크 브라스 / 건메탈 실버) + 톱니 테두리 + 느와르 인장 링 */
    function yainCoinSprite(theme) {
      var silver = theme === 'silver';
      if (!silver && coinSpriteCv) return coinSpriteCv;
      if (silver && coinSpriteSilverCv) return coinSpriteSilverCv;
      var s = document.createElement('canvas'); s.width = s.height = 128;
      var g = s.getContext('2d');
      /* ① 주화 이빨(톱니) 24개 */
      var teeth = 24, cx = 64, cy = 64;
      g.beginPath();
      for (var t = 0; t < teeth * 2; t++) {
        var an = (t / (teeth * 2)) * Math.PI * 2 - Math.PI / 2;
        var rr = (t % 2 === 0) ? 63 : 56.5;
        var px = cx + Math.cos(an) * rr, py = cy + Math.sin(an) * rr;
        if (t === 0) g.moveTo(px, py); else g.lineTo(px, py);
      }
      g.closePath();
      var rim = g.createLinearGradient(12, 10, 116, 118);
      if (silver) { rim.addColorStop(0, '#FFFFFF'); rim.addColorStop(0.30, '#D5DCE4'); rim.addColorStop(0.62, '#8D99A6'); rim.addColorStop(0.82, '#E3E8EE'); rim.addColorStop(1, '#58626E'); }
      else { rim.addColorStop(0, '#FFF6D2'); rim.addColorStop(0.28, '#F0BE62'); rim.addColorStop(0.60, '#B97A22'); rim.addColorStop(0.82, '#FFDD8C'); rim.addColorStop(1, '#6B3F10'); }
      g.fillStyle = rim; g.fill();
      g.lineWidth = 2; g.strokeStyle = silver ? 'rgba(46,54,64,.9)' : 'rgba(74,40,8,.95)'; g.stroke();
      /* ② 인장 링 (느와르 붉은 에나멜 / 실버는 총강 청회색) */
      g.beginPath(); g.arc(64, 64, 53, 0, 6.2832);
      var ring = g.createRadialGradient(48, 42, 6, 64, 64, 56);
      if (silver) { ring.addColorStop(0, '#4E6274'); ring.addColorStop(0.7, '#2C3D4E'); ring.addColorStop(1, '#1B2733'); }
      else { ring.addColorStop(0, '#B8351F'); ring.addColorStop(0.7, '#7E1B12'); ring.addColorStop(1, '#4A0D09'); }
      g.fillStyle = ring; g.fill();
      g.lineWidth = 2.4; g.strokeStyle = silver ? 'rgba(232,238,244,.95)' : 'rgba(255,232,170,.95)'; g.stroke();
      /* ③ 링 위 구슬 장식 16개 */
      for (var b = 0; b < 16; b++) {
        var ba = (b / 16) * Math.PI * 2;
        g.beginPath(); g.arc(64 + Math.cos(ba) * 47, 64 + Math.sin(ba) * 47, 1.9, 0, 6.2832);
        g.fillStyle = silver ? 'rgba(240,246,252,.9)' : 'rgba(255,224,150,.92)'; g.fill();
      }
      /* ④ 중앙 메달리온 — 김두한 emblem (icons-yain/wild.webp) */
      g.beginPath(); g.arc(64, 64, 42, 0, 6.2832);
      var core = g.createRadialGradient(52, 46, 4, 64, 64, 46);
      core.addColorStop(0, '#FFF3D0'); core.addColorStop(0.6, '#E8B45A'); core.addColorStop(1, '#8C5416');
      if (silver) { core.addColorStop(0, '#F4F7FA'); core.addColorStop(0.6, '#B9C3CF'); core.addColorStop(1, '#5F6B79'); }
      g.fillStyle = core; g.fill();
      if (coinReady) {
        try {
          g.save(); g.beginPath(); g.arc(64, 64, 39, 0, 6.2832); g.clip();
          g.drawImage(coinImg, 22, 22, 84, 84);
          g.restore();
        } catch (e) {}
      } else {
        g.fillStyle = 'rgba(120,26,16,.92)';
        g.beginPath();
        for (var i = 0; i < 10; i++) { var a2 = -Math.PI / 2 + i * Math.PI / 5, r2 = i % 2 ? 11 : 24; g.lineTo(64 + Math.cos(a2) * r2, 64 + Math.sin(a2) * r2); }
        g.closePath(); g.fill();
      }
      g.beginPath(); g.arc(64, 64, 39, 0, 6.2832); g.lineWidth = 2; g.strokeStyle = silver ? 'rgba(28,38,48,.85)' : 'rgba(70,36,6,.9)'; g.stroke();
      /* ⑤ 글린트 */
      g.save(); g.globalCompositeOperation = 'lighter';
      coinStar(g, 100, 28, 10, silver ? 'rgba(220,240,255,.95)' : 'rgba(255,236,178,.95)');
      coinStar(g, 100, 28, 4.6, 'rgba(255,255,255,.98)');
      g.restore();
      if (silver) coinSpriteSilverCv = s; else coinSpriteCv = s;
      return s;
    }
    /* ============================================================
       v35 — 카지노 로열 전용 파티클: 블랙·골드 VIP 포커 칩 · 다이아몬드 결정 · 스페이드 에이스 카드
       ============================================================ */
    function casinoChipSprite() {
      if (casinoChipCv) return casinoChipCv;
      var s = document.createElement('canvas'); s.width = s.height = 128;
      var g = s.getContext('2d');
      var cx = 64, cy = 64;
      /* ① 골드 림 */
      g.beginPath(); g.arc(cx, cy, 60, 0, 6.2832);
      var rim = g.createLinearGradient(14, 10, 114, 118);
      rim.addColorStop(0, '#FFF7D6'); rim.addColorStop(0.28, '#F5C95C'); rim.addColorStop(0.58, '#B8860B'); rim.addColorStop(0.82, '#FFE08A'); rim.addColorStop(1, '#6E4A08');
      g.fillStyle = rim; g.fill();
      g.lineWidth = 2.2; g.strokeStyle = 'rgba(50,30,4,.95)'; g.stroke();
      /* ② 골드 림 위 블랙 엣지 스팟 8개 */
      for (var i = 0; i < 8; i++) {
        var a = (i / 8) * 6.2832 + 0.39;
        g.save(); g.translate(cx + Math.cos(a) * 53.5, cy + Math.sin(a) * 53.5); g.rotate(a + Math.PI / 2);
        g.fillStyle = (i % 2 === 0) ? '#101018' : '#FFE9A8';
        g.fillRect(-5.2, -4.2, 10.4, 8.4);
        g.restore();
      }
      /* ③ 블랙 VIP 바디 */
      g.beginPath(); g.arc(cx, cy, 49, 0, 6.2832);
      var body = g.createRadialGradient(48, 42, 4, 64, 64, 52);
      body.addColorStop(0, '#34343F'); body.addColorStop(0.55, '#16161D'); body.addColorStop(1, '#050508');
      g.fillStyle = body; g.fill();
      g.lineWidth = 2.6; g.strokeStyle = 'rgba(255,214,90,.95)'; g.stroke();
      g.beginPath(); g.arc(cx, cy, 40.5, 0, 6.2832); g.lineWidth = 1.4; g.strokeStyle = 'rgba(255,224,140,.55)'; g.stroke();
      /* ④ 중앙 스페이드 + VIP */
      g.fillStyle = '#FFD24A';
      g.beginPath();
      g.moveTo(64, 28);
      g.bezierCurveTo(52, 42, 41, 50, 41, 60); g.bezierCurveTo(41, 70, 54, 72, 60, 62);
      g.bezierCurveTo(58, 72, 53, 78, 48, 82); g.lineTo(58, 82); g.lineTo(56, 90); g.lineTo(72, 90); g.lineTo(70, 82); g.lineTo(80, 82);
      g.bezierCurveTo(75, 78, 70, 72, 68, 62); g.bezierCurveTo(74, 72, 87, 70, 87, 60); g.bezierCurveTo(87, 50, 76, 42, 64, 28);
      g.closePath(); g.fill();
      g.font = '900 15px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#FFF1C4'; g.fillText('VIP', 64, 104);
      g.save(); g.globalCompositeOperation = 'lighter';
      coinStar(g, 100, 26, 9, 'rgba(255,236,178,.95)'); coinStar(g, 100, 26, 4, 'rgba(255,255,255,.98)');
      g.restore();
      casinoChipCv = s; return s;
    }
    function casinoGemSprite() {
      if (casinoGemCv) return casinoGemCv;
      var s = document.createElement('canvas'); s.width = s.height = 64;
      var g = s.getContext('2d');
      g.translate(32, 32);
      /* 다이아몬드 결정 — 왼쪽 포면 */
      g.beginPath(); g.moveTo(0, -26); g.lineTo(-17, -10); g.lineTo(-26, 2); g.lineTo(-12, 22); g.lineTo(0, 28); g.closePath();
      var gr2 = g.createLinearGradient(-16, -22, 4, 28); gr2.addColorStop(0, 'rgba(228,246,255,.96)'); gr2.addColorStop(0.5, 'rgba(120,196,248,.9)'); gr2.addColorStop(1, 'rgba(60,128,208,.88)');
      g.fillStyle = gr2; g.fill(); g.lineWidth = 1.3; g.strokeStyle = 'rgba(240,252,255,.9)'; g.stroke();
      /* 오른쪽 포면 */
      g.beginPath(); g.moveTo(0, -26); g.lineTo(17, -10); g.lineTo(26, 2); g.lineTo(12, 22); g.lineTo(0, 28); g.closePath();
      var gr = g.createLinearGradient(-8, -24, 16, 26); gr.addColorStop(0, 'rgba(255,255,255,.99)'); gr.addColorStop(0.45, 'rgba(176,232,255,.94)'); gr.addColorStop(1, 'rgba(96,170,232,.9)');
      g.fillStyle = gr; g.fill(); g.lineWidth = 1.3; g.strokeStyle = 'rgba(255,255,255,.95)'; g.stroke();
      g.beginPath(); g.moveTo(-17, -10); g.lineTo(17, -10); g.moveTo(0, -26); g.lineTo(0, 28); g.moveTo(-26, 2); g.lineTo(26, 2);
      g.lineWidth = 1; g.strokeStyle = 'rgba(255,255,255,.65)'; g.stroke();
      casinoGemCv = s; return s;
    }
    function casinoCardSprite() {
      if (casinoCardCv) return casinoCardCv;
      var s = document.createElement('canvas'); s.width = 64; s.height = 88;
      var g = s.getContext('2d');
      g.save(); g.translate(32, 44);
      g.beginPath(); var w = 26, h = 38, r = 5;
      g.moveTo(-w + r, -h); g.lineTo(w - r, -h); g.quadraticCurveTo(w, -h, w, -h + r); g.lineTo(w, h - r); g.quadraticCurveTo(w, h, w - r, h);
      g.lineTo(-w + r, h); g.quadraticCurveTo(-w, h, -w, h - r); g.lineTo(-w, -h + r); g.quadraticCurveTo(-w, -h, -w + r, -h); g.closePath();
      var cg = g.createLinearGradient(-w, -h, w, h); cg.addColorStop(0, '#FFFFFF'); cg.addColorStop(0.6, '#F4F1E8'); cg.addColorStop(1, '#D9CFB4');
      g.fillStyle = cg; g.fill(); g.lineWidth = 2; g.strokeStyle = '#E8C36A'; g.stroke();
      g.beginPath(); g.rect(-w + 4, -h + 4, 2 * w - 8, 2 * h - 8); g.lineWidth = 1.2; g.strokeStyle = 'rgba(184,134,11,.85)'; g.stroke();
      /* 스페이드 */
      g.fillStyle = '#0B0B10';
      g.beginPath();
      g.moveTo(0, -20);
      g.bezierCurveTo(-8, -10, -15, -4, -15, 3); g.bezierCurveTo(-15, 10, -6, 11, -2, 5);
      g.bezierCurveTo(-3, 11, -7, 15, -11, 18); g.lineTo(-4, 18); g.lineTo(-5, 23); g.lineTo(5, 23); g.lineTo(4, 18); g.lineTo(11, 18);
      g.bezierCurveTo(7, 15, 3, 11, 2, 5); g.bezierCurveTo(6, 11, 15, 10, 15, 3); g.bezierCurveTo(15, -4, 8, -10, 0, -20);
      g.closePath(); g.fill();
      g.font = '900 10px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#B8860B'; g.fillText('A', -17, -28);
      g.restore();
      casinoCardCv = s; return s;
    }
    function casinoGemBurst(x, y, n, power) {
      var pw = power || 1, now = performance.now();
      for (var i = 0; i < n; i++) {
        var ang = Math.random() * Math.PI * 2, v = (3.4 + Math.random() * 8.2) * pw;
        parts.push({ kind: 'gem', x: x + (Math.random() - 0.5) * 40, y: y + (Math.random() - 0.5) * 40, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v - 2.0 * pw,
          g: 0.34, drag: 0.988, size: 16 + Math.random() * 28, rot: Math.random() * 6.283, vr: (Math.random() - 0.5) * 0.42,
          life: 1.6 + Math.random() * 1.5, age: 0, born: now + Math.random() * 110 });
      }
    }
    function casinoCardBurst(x, y, n, power) {
      var pw = power || 1, now = performance.now();
      for (var i = 0; i < n; i++) {
        var ang = -Math.PI / 2 + (Math.random() - 0.5) * 2.5, v = (4.2 + Math.random() * 6.4) * pw;
        parts.push({ kind: 'card', x: x + (Math.random() - 0.5) * 40, y: y + (Math.random() - 0.5) * 30, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v,
          g: 0.20, drag: 0.982, size: 22 + Math.random() * 26, rot: Math.random() * 6.283, vr: (Math.random() - 0.5) * 0.34,
          flip: Math.random() * 6.283, flipSpeed: 0.10 + Math.random() * 0.24, life: 1.9 + Math.random() * 1.7, age: 0, born: now + Math.random() * 130 });
      }
    }
    function coinSprite(theme) {
      if (IS_YAIN) return yainCoinSprite(theme);
      if (IS_CASINO) return casinoChipSprite();
      var silver = theme === 'silver';
      if (!silver && coinSpriteCv) return coinSpriteCv;
      if (silver && coinSpriteSilverCv) return coinSpriteSilverCv;
      var s = document.createElement('canvas'); s.width = s.height = 128;
      var g = s.getContext('2d');
      g.beginPath(); g.arc(64, 64, 60, 0, 6.2832);
      var gr = g.createRadialGradient(46, 40, 4, 64, 64, 64);
      if (silver) {
        /* v15 — 실버 레드마 동전: 브러시드 플래티넘 테두리 (#F4F7FC · #B8C4D4 · #6B7A90) */
        gr.addColorStop(0, '#FFFFFF'); gr.addColorStop(0.26, '#F4F7FC'); gr.addColorStop(0.56, '#B8C4D4');
        gr.addColorStop(0.80, '#7F90A8'); gr.addColorStop(0.93, '#6B7A90'); gr.addColorStop(1, '#48566C');
      } else {
        gr.addColorStop(0, '#FFFCE8'); gr.addColorStop(0.28, '#FFE27A'); gr.addColorStop(0.6, '#F7B41B');
        gr.addColorStop(0.85, '#CC880D'); gr.addColorStop(1, '#8E5A06');
      }
      g.fillStyle = gr; g.fill();
      g.lineWidth = 5; g.strokeStyle = silver ? 'rgba(72,86,108,.92)' : 'rgba(120,74,4,.92)'; g.stroke();
      if (silver) {
        /* 리드 가장자리 톱니 노치 */
        g.save(); g.beginPath(); g.arc(64, 64, 59.2, 0, 6.2832); g.arc(64, 64, 52.4, 0, 6.2832, true); g.clip();
        for (var k = 0; k < 48; k++) {
          var an = k * Math.PI * 2 / 48;
          g.strokeStyle = (k % 2 === 0) ? 'rgba(255,255,255,.62)' : 'rgba(72,86,108,.46)';
          g.lineWidth = 1.6;
          g.beginPath(); g.moveTo(64 + Math.cos(an) * 52.4, 64 + Math.sin(an) * 52.4); g.lineTo(64 + Math.cos(an) * 59.2, 64 + Math.sin(an) * 59.2); g.stroke();
        }
        g.restore();
      }
      g.beginPath(); g.arc(64, 64, 50, 0, 6.2832); g.lineWidth = 3; g.strokeStyle = silver ? 'rgba(250,252,255,.92)' : 'rgba(255,246,196,.82)'; g.stroke();
      g.beginPath(); g.arc(64, 64, 47, 0, 6.2832); g.lineWidth = 2; g.strokeStyle = silver ? 'rgba(72,86,108,.5)' : 'rgba(122,74,4,.5)'; g.stroke();
      if (silver) {
        /* 안쪽 디스크 — 브러시드 실버 */
        g.save(); g.beginPath(); g.arc(64, 64, 45, 0, 6.2832); g.clip();
        var dg = g.createLinearGradient(20, 20, 108, 108);
        dg.addColorStop(0, '#FBFDFF'); dg.addColorStop(0.32, '#E6ECF4'); dg.addColorStop(0.60, '#B8C4D4'); dg.addColorStop(0.84, '#EAF0F7'); dg.addColorStop(1, '#9FADC1');
        g.fillStyle = dg; g.fillRect(12, 12, 104, 104);
        for (var b = -64; b < 104; b += 3) {
          g.strokeStyle = 'rgba(255,255,255,' + (0.05 + 0.06 * Math.abs(Math.sin(b * 1.7))).toFixed(3) + ')';
          g.lineWidth = 1;
          g.beginPath(); g.moveTo(14 + b, 122); g.lineTo(14 + b + 58, 10); g.stroke();
        }
        g.restore();
      }
      g.beginPath(); g.arc(64, 64, 54, -2.5, -1.2); g.lineWidth = 4; g.strokeStyle = silver ? 'rgba(255,255,255,.8)' : 'rgba(255,255,255,.55)'; g.stroke();
      if (coinReady) {
        try {
          g.save(); g.beginPath(); g.arc(64, 64, 44, 0, 6.2832); g.clip();
          if (silver) {
            /* 중앙 붉은 레드마 엠블럼(wild.webp) — 실버 위에서 선명하게 */
            try { g.shadowColor = 'rgba(8,14,26,.5)'; g.shadowBlur = 8; g.shadowOffsetY = 2; } catch (e0) {}
            g.drawImage(coinImg, 15, 13, 98, 98);
          } else {
            g.drawImage(coinImg, 20, 18, 88, 88);
          }
          g.restore();
          g.beginPath(); g.arc(64, 64, 44, 0, 6.2832); g.lineWidth = 1.5; g.strokeStyle = silver ? 'rgba(60,74,98,.5)' : 'rgba(120,60,4,.35)'; g.stroke();
        } catch (e) {}
      } else {
        g.fillStyle = 'rgba(190,30,40,.9)';
        g.beginPath();
        for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 12 : 26; g.lineTo(64 + Math.cos(a) * rr, 64 + Math.sin(a) * rr); }
        g.closePath(); g.fill();
      }
      if (silver) {
        /* 은빛·시안 스파클 글린트 */
        g.save(); g.globalCompositeOperation = 'lighter';
        coinStar(g, 102, 26, 11, 'rgba(206,242,255,.95)');
        coinStar(g, 102, 26, 5, 'rgba(255,255,255,.98)');
        coinStar(g, 28, 98, 7, 'rgba(255,255,255,.9)');
        g.restore();
      }
      if (silver) coinSpriteSilverCv = s; else coinSpriteCv = s;
      return s;
    }
    function spawnCoin(x, y, vx, vy, opt) {
      opt = opt || {};
      parts.push({
        kind: 'coin', theme: opt.theme || coinThemeNow(), x: x, y: y, vx: vx, vy: vy, g: opt.g == null ? 0.40 : opt.g, drag: opt.drag == null ? 0.986 : opt.drag,
        size: opt.size || (28 + Math.random() * 58), rot: Math.random() * 6.283, vr: (Math.random() - 0.5) * 0.20,
        flip: Math.random() * 6.283, flipSpeed: 0.16 + Math.random() * 0.34,
        life: opt.life || (1.5 + Math.random() * 1.9), age: 0, born: performance.now() + (opt.delay || 0)
      });
      coinCount++;
    }
    function coinBurst(x, y, n, opt) {
      opt = opt || {};
      var power = opt.power || 1;
      var theme = opt.theme || coinThemeNow();
      var silver = theme === 'silver';
      for (var i = 0; i < n; i++) {
        var ang;
        if (opt.up && i % 3 !== 0) ang = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
        else ang = Math.random() * Math.PI * 2;
        var v = (4.6 + Math.random() * 9.8) * power;
        spawnCoin(x + (Math.random() - 0.5) * 36, y + (Math.random() - 0.5) * 36,
          Math.cos(ang) * v, Math.sin(ang) * v - 1.8 * power,
          { size: (26 + Math.pow(Math.random(), 1.7) * 66) * (opt.scale || 1), life: 1.5 + Math.random() * 1.9, theme: theme });
      }
      if (silver) sparks(x, y, Math.max(4, Math.min(12, Math.round(n * 0.4))), 'ice');   /* 은빛·시안 스파클 */
      if (IS_YAIN) { emberBurst(x, y, Math.max(3, Math.round(n * 0.55)), 0.9 * power); if (Math.random() < 0.4) smokePuff(x, y, 1 + (n > 20 ? 1 : 0), 1); }
      if (IS_CASINO) { casinoGemBurst(x, y, Math.max(1, Math.round(n * 0.30)), 0.9 * power); if (n >= 6) casinoCardBurst(x, y, Math.max(1, Math.round(n * 0.12)), 0.9 * power); sparks(x, y, Math.max(2, Math.min(8, Math.round(n * 0.2))), 'amber'); }
      coinBursts++;
      ensureLoop();
    }
    function coinMegaBurst() {
      var r = monitorEl.getBoundingClientRect();
      var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      var theme = coinThemeNow(), silver = theme === 'silver';
      coinBurst(cx, cy, 96, { power: 1.35, theme: theme });
      coinBurst(window.innerWidth * 0.12, window.innerHeight * 0.22, 16, { power: 1.0, theme: theme });
      coinBurst(window.innerWidth * 0.88, window.innerHeight * 0.22, 16, { power: 1.0, theme: theme });
      burst(cx, cy, { n: 64, colors: silver ? ['ice', 'white', 'cyan'] : ['gold', 'amber', 'white'], speed: 9.2 });
      burst(cx, cy, { n: 42, colors: silver ? ['cyan', 'white', 'ice'] : ['red', 'gold', 'magenta'], speed: 7.2, delay: 90 });
      confettiBurst(cx, cy - r.height * 0.08, 64, silver ? ['ice', 'white', 'cyan', 'red'] : ['gold', 'amber', 'red', 'magenta']);
      confettiBurst(window.innerWidth * 0.07, window.innerHeight * 0.16, 26, silver ? ['ice', 'white'] : ['red', 'gold']);
      confettiBurst(window.innerWidth * 0.93, window.innerHeight * 0.16, 26, silver ? ['white', 'ice'] : ['gold', 'red']);
      if (IS_YAIN) { emberBurst(cx, cy, 76, 1.55); emberBurst(r.left + r.width * 0.5, r.top, 40, 1.2); smokePuff(cx, cy + r.height * 0.18, 8, 1.35); }
      if (IS_CASINO) {
        /* v35 카지노 로열: 다이아몬드 결정 파편 + 스페이드 에이스 카드 + 황금 샴페인 스파클 대폭발 */
        casinoGemBurst(cx, cy, 64, 1.35);
        casinoCardBurst(cx, cy, 24, 1.3);
        casinoCardBurst(r.left + r.width * 0.5, r.top + r.height * 0.3, 12, 1.15);
        casinoGemBurst(window.innerWidth * 0.1, window.innerHeight * 0.24, 14, 1.0);
        casinoGemBurst(window.innerWidth * 0.9, window.innerHeight * 0.24, 14, 1.0);
        sparks(cx, cy, 46, 'amber'); sparks(cx, cy, 26, 'white');
        sparks(window.innerWidth * 0.1, window.innerHeight * 0.22, 14, 'amber');
        sparks(window.innerWidth * 0.9, window.innerHeight * 0.22, 14, 'amber');
      }
      megaBursts++;
      ensureLoop();
    }
    function jackpotFever(durMs, opt) {
      opt = opt || {};
      var until = performance.now() + (durMs || JACKPOT_FEVER_MS);
      spotUntil = until;
      feverCount++;
      emitters.push({ kind: 'fever', until: until, next: performance.now() + (opt.delayMs || 0), every: 120 });
      if (!opt.skipMega) coinMegaBurst();
      ensureLoop();
    }
    function drawSpots(now) {
      if (!(now < spotUntil)) return;
      var fade = Math.min(1, (spotUntil - now) / 900);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      var PI = Math.PI;
      var confs = [[-10, -10, 0.62, 0.85, 0], [W + 10, -10, PI - 0.62, 0.85, 1], [-10, H * 0.18, 1.05, 0.5, 2], [W + 10, H * 0.18, PI - 1.05, 0.5, 3]];
      for (var i = 0; i < confs.length; i++) {
        var cf = confs[i];
        var ang = cf[2] + Math.sin(now / 640 + cf[4] * 1.7) * 0.10;
        var len = H * 1.35, half = 0.115;
        var x0 = cf[0], y0 = cf[1];
        var gr = ctx.createLinearGradient(x0, y0, x0 + Math.cos(ang) * len, y0 + Math.sin(ang) * len);
        gr.addColorStop(0, (IS_CASINO ? 'rgba(255,224,140,' : (IS_YAIN ? 'rgba(255,200,112,' : 'rgba(255,241,190,')) + ((IS_CASINO ? 0.34 : (IS_YAIN ? 0.36 : 0.30)) * cf[3] * fade).toFixed(3) + ')');
        gr.addColorStop(0.45, (IS_CASINO ? 'rgba(255,180,60,' : (IS_YAIN ? 'rgba(255,146,54,' : 'rgba(255,214,120,')) + ((IS_CASINO ? 0.16 : (IS_YAIN ? 0.16 : 0.13)) * cf[3] * fade).toFixed(3) + ')');
        gr.addColorStop(1, (IS_CASINO ? 'rgba(255,180,60,0)' : (IS_YAIN ? 'rgba(255,146,54,0)' : 'rgba(255,214,120,0)')));
        ctx.fillStyle = gr;
        ctx.beginPath(); ctx.moveTo(x0, y0);
        ctx.lineTo(x0 + Math.cos(ang - half) * len, y0 + Math.sin(ang - half) * len);
        ctx.lineTo(x0 + Math.cos(ang + half) * len, y0 + Math.sin(ang + half) * len);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,248,220,' + (0.82 * fade).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(x0, y0, 6, 0, 6.2832); ctx.fill();
      }
      ctx.restore();
    }

    var BEAM_PAL = ['#22D3EE', '#3B82F6', '#F472B6', '#A78BFA', '#A3E635', '#FDE68A'];
    var CLUB_PAL = ['#FF2D55', '#FFD60A', '#00E5FF', '#FF00E5', '#FF3B30', '#FFE45E', '#00F0FF', '#D946EF'];
    /* v33 — 야인시대는 1940 느와르 앰버·브라스·횃불·크림슨 빔 (사이버 네온 컬러 0건) */
    if (IS_YAIN) {
      BEAM_PAL = ['#FFB13B', '#FF7A18', '#FFD36B', '#E0452B', '#FFC24D', '#FFF1C4'];
      CLUB_PAL = ['#FFB13B', '#D93025', '#FFD36B', '#FF7A18', '#FFF1C4', '#C2281C', '#FFC24D', '#FF5A1F'];
    }
    /* v35 — 카지노 로열: 블랙·골드·크림슨·샴페인 서치라이트 */
    if (IS_CASINO) {
      BEAM_PAL = ['#FFD24A', '#FF2E3B', '#FFE9A8', '#C9962E', '#FFF1C4', '#B01A26'];
      CLUB_PAL = ['#FFD24A', '#FF2E3B', '#FFE9A8', '#C9962E', '#FFF1C4', '#9F1239', '#FFB13B', '#F5C95C'];
    }
    /* v15(3D 빔) — 순수 Canvas2D 광학 렌더(이미지 파일 0)
       · 'stage5-bust'  : 보드 바깥 원형 궤도에서 나오는 6개의 넓은 입체 원뿔 서치라이트 (108°/s · sin(angle) 원근)
       · 'jackpot-club' : 보드 뒤 깊은 3D 서치라이트 6 + 보드 위/가장자리 스치는 하이라이트 빔 4 = 10개 (288°/s · 0.28s 컬러 체인지 · 렌즈 플레어 · 먼지 스파클) */
    var beamDustSprites = {}, beamFlareSprites = {}, beamDustSets = {};
    function beamHash(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
    function beamDustSprite(hex) {
      if (beamDustSprites[hex]) return beamDustSprites[hex];
      var c = document.createElement('canvas'); c.width = c.height = 32;
      var g = c.getContext('2d'); var rgb = hexRgb(hex);
      var gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
      gr.addColorStop(0, 'rgba(255,255,255,0.95)');
      gr.addColorStop(0.30, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0.55)');
      gr.addColorStop(1, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0)');
      g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
      beamDustSprites[hex] = c; return c;
    }
    function beamFlareSprite(hex) {
      if (beamFlareSprites[hex]) return beamFlareSprites[hex];
      var c = document.createElement('canvas'); c.width = c.height = 128;
      var g = c.getContext('2d'); var rgb = hexRgb(hex);
      var gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,255,255,0.98)');
      gr.addColorStop(0.16, 'rgba(255,255,255,0.80)');
      gr.addColorStop(0.30, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0.55)');
      gr.addColorStop(0.62, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0.16)');
      gr.addColorStop(1, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0)');
      g.fillStyle = gr; g.beginPath(); g.arc(64, 64, 64, 0, 6.2832); g.fill();
      g.globalCompositeOperation = 'lighter';
      for (var k = 0; k < 4; k++) {
        var an = k * Math.PI / 4, L = k % 2 ? 44 : 62;
        var lg = g.createLinearGradient(64 - Math.cos(an) * L, 64 - Math.sin(an) * L, 64 + Math.cos(an) * L, 64 + Math.sin(an) * L);
        lg.addColorStop(0, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0)');
        lg.addColorStop(0.5, 'rgba(255,255,255,0.9)');
        lg.addColorStop(1, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0)');
        g.strokeStyle = lg; g.lineWidth = k % 2 ? 1.8 : 2.6;
        g.beginPath(); g.moveTo(64 - Math.cos(an) * L, 64 - Math.sin(an) * L); g.lineTo(64 + Math.cos(an) * L, 64 + Math.sin(an) * L); g.stroke();
      }
      beamFlareSprites[hex] = c; return c;
    }
    function beamDustSet(key, n) {
      if (beamDustSets[key]) return beamDustSets[key];
      var arr = [], seed = typeof key === 'number' ? key * 97 : (key.length * 131 + key.charCodeAt(0) * 17);
      for (var k = 0; k < n; k++) {
        var sd = seed + k * 13.7;
        arr.push({ a: 0.10 + 0.84 * beamHash(sd + 1), t: -1 + 2 * beamHash(sd + 2), s: 0.7 + 1.6 * beamHash(sd + 3), ph: 6.283 * beamHash(sd + 4), tw: 0.6 + 1.8 * beamHash(sd + 5), sp: 0.4 + 0.9 * beamHash(sd + 6) });
      }
      beamDustSets[key] = arr; return arr;
    }
    /* apex에서 진행 방향으로 뷰포트 경계까지 거리 (레이는 화면 밖까지 뻗는다) */
    function beamEdgeDist(ax, ay, dx, dy, pad) {
      var t = 1e9, p = pad || 0;
      if (dx > 1e-6) t = Math.min(t, (W + p - ax) / dx); else if (dx < -1e-6) t = Math.min(t, (-p - ax) / dx);
      if (dy > 1e-6) t = Math.min(t, (H + p - ay) / dy); else if (dy < -1e-6) t = Math.min(t, (-p - ay) / dy);
      return Math.max(0, t);
    }
    /* 입체 원뿔 빔 1개 — 다층 광학: ① 넓은 컬러 헤이즈 외피 ② 중간 볼륨 콘 3겹 ③ 선명한 화이트 코어 ④ 끝단 플레어/디퓨전 ⑤ 공기 중 빛 먼지 보케 */
    function drawBeamCone(now, o) {
      var dx = Math.cos(o.ang), dy = Math.sin(o.ang), px = -dy, py = dx;
      var L = Math.min(o.len, beamEdgeDist(o.ax, o.ay, dx, dy, 60) + 90);
      if (L < 8) return;
      var rgb = o.rgb, r = rgb[0], g = rgb[1], b = rgb[2], A = o.alpha;
      var tanA = Math.tan(o.spread || 0.17);
      var ex = o.ax + dx * L, ey = o.ay + dy * L;
      var endHalf = Math.max(6, L * tanA);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      /* ① 외피 헤이즈 — apex 중심 radial gradient로 축 방향 감쇠, 넓은 원뿔 */
      var shell = ctx.createRadialGradient(o.ax, o.ay, 0, o.ax, o.ay, L);
      shell.addColorStop(0, 'rgba(' + r + ',' + g + ',' + b + ',' + (0.34 * A).toFixed(3) + ')');
      shell.addColorStop(0.28, 'rgba(' + r + ',' + g + ',' + b + ',' + (0.20 * A).toFixed(3) + ')');
      shell.addColorStop(0.62, 'rgba(' + r + ',' + g + ',' + b + ',' + (0.085 * A).toFixed(3) + ')');
      shell.addColorStop(1, 'rgba(' + r + ',' + g + ',' + b + ',0)');
      ctx.fillStyle = shell;
      ctx.beginPath();
      ctx.moveTo(o.ax, o.ay);
      ctx.lineTo(ex + px * endHalf, ey + py * endHalf);
      ctx.lineTo(ex - px * endHalf, ey - py * endHalf);
      ctx.closePath(); ctx.fill();
      /* ② 중간 볼륨 콘 — 3겹으로 좁혀 가며 밀도 상승 */
      var mids = [[0.68, 0.26], [0.42, 0.30], [0.24, 0.34]];
      for (var m = 0; m < mids.length; m++) {
        var hw = endHalf * mids[m][0];
        var lg = ctx.createLinearGradient(o.ax, o.ay, ex, ey);
        lg.addColorStop(0, 'rgba(' + r + ',' + g + ',' + b + ',' + (mids[m][1] * A).toFixed(3) + ')');
        lg.addColorStop(0.45, 'rgba(' + r + ',' + g + ',' + b + ',' + (mids[m][1] * 0.62 * A).toFixed(3) + ')');
        lg.addColorStop(0.82, 'rgba(' + r + ',' + g + ',' + b + ',' + (mids[m][1] * 0.22 * A).toFixed(3) + ')');
        lg.addColorStop(1, 'rgba(' + r + ',' + g + ',' + b + ',0)');
        ctx.fillStyle = lg;
        ctx.beginPath(); ctx.moveTo(o.ax, o.ay);
        ctx.lineTo(ex + px * hw, ey + py * hw); ctx.lineTo(ex - px * hw, ey - py * hw);
        ctx.closePath(); ctx.fill();
      }
      /* 3 선명한 화이트 코어 */
      var hc = Math.max(1.2, endHalf * 0.085);
      var cg = ctx.createLinearGradient(o.ax, o.ay, ex, ey);
      cg.addColorStop(0, 'rgba(255,255,255,' + (0.86 * A).toFixed(3) + ')');
      cg.addColorStop(0.5, 'rgba(255,255,255,' + (0.52 * A).toFixed(3) + ')');
      cg.addColorStop(0.86, 'rgba(255,250,240,' + (0.20 * A).toFixed(3) + ')');
      cg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = cg;
      ctx.beginPath(); ctx.moveTo(o.ax, o.ay);
      ctx.lineTo(ex + px * hc, ey + py * hc); ctx.lineTo(ex - px * hc, ey - py * hc);
      ctx.closePath(); ctx.fill();
      /* 4 끝단 플레어 / 디퓨전 */
      var sp = beamFlareSprite(o.hex);
      var fr = endHalf * (o.flare || 1.5);
      ctx.globalAlpha = Math.min(1, 0.72 * A);
      ctx.drawImage(sp, ex - fr, ey - fr, fr * 2, fr * 2);
      ctx.globalAlpha = 1;
      /* 5 공기 중 빛 먼지 보케 — 빔 안을 천천히 떠다니며 반짝인다 */
      var dust = beamDustSet(o.id, o.dust || 12), ds = beamDustSprite(o.hex);
      for (var k = 0; k < dust.length; k++) {
        var d = dust[k];
        var along = (d.a + now * 0.000012 * d.sp) % 1;
        if (along < 0.06) continue;
        var hwAt = along * L * tanA;
        var sway = Math.sin(now * 0.001 * d.tw + d.ph);
        var off = d.t * hwAt * 0.82 + sway * 6;
        var qx = o.ax + dx * (along * L) + px * off;
        var qy = o.ay + dy * (along * L) + py * off;
        var tw = 0.35 + 0.65 * Math.abs(Math.sin(now * 0.0016 * d.tw + d.ph));
        var sz = (3.4 + d.s * 4.2) * (1 + along * 0.5);
        ctx.globalAlpha = Math.min(1, A * 0.85 * tw * (0.35 + along * 0.75) * (0.55 + 0.45 * d.t));
        if (ctx.globalAlpha > 0.02) ctx.drawImage(ds, qx - sz, qy - sz, sz * 2, sz * 2);
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }
    function drawRotBeams(now) {
      if (!beamMode) return;
      var mr = monitorEl.getBoundingClientRect();
      var cx = mr.left + mr.width / 2, cy = mr.top + mr.height / 2;
      var club = beamMode === 'jackpot-club';
      var t = Math.max(0, (now - beamStart) / 1000);
      var fadeIn = Math.max(0, Math.min(1, (now - beamStart) / 240));
      var R = Math.hypot(mr.width, mr.height) / 2;
      var maxLen = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy)) * 1.22;
      var spin = t * beamSpeedDeg() * Math.PI / 180;
      var i, ang, depth, front, col, rgb, a;
      if (!club) {
        /* ── 5단계 꽝: 보드 바깥 원형 궤도에서 나오는 6개의 넓은 입체 원뿔 서치라이트 ── */
        var r0 = Math.hypot(mr.width, mr.height) * 0.47;
        var list = [];
        for (i = 0; i < 6; i++) {
          ang = spin + (i / 6) * Math.PI * 2 + 0.08 * Math.sin(t * 1.3 + i * 2.1);
          depth = Math.sin(ang);                       /* 원근: 뒤(위) -1 → 앞(아래) +1 */
          list.push({ i: i, ang: ang, depth: depth, front: (depth + 1) / 2 });
        }
        list.sort(function (a1, b1) { return a1.depth - b1.depth; });    /* 뒤 → 앞 순서로 그린다 */
        for (var q = 0; q < list.length; q++) {
          var o = list[q];
          col = BEAM_PAL[o.i % BEAM_PAL.length];
          rgb = hexRgb(col);
          a = (0.42 + 0.62 * o.front) * fadeIn * (0.86 + 0.14 * Math.sin(t * 2.4 + o.i * 1.1));
          drawBeamCone(now, {
            id: 'bust-' + o.i, key: 'bust-' + o.i, hex: col, rgb: rgb, ang: o.ang, alpha: a,
            ax: cx + Math.cos(o.ang) * r0, ay: cy + Math.sin(o.ang) * r0,
            len: maxLen * (0.62 + 0.36 * o.front), spread: 0.145 + 0.055 * o.front,
            flare: 1.35 + 0.55 * o.front, dust: 14
          });
        }
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        var bg = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 0.92);
        bg.addColorStop(0, (IS_YAIN ? 'rgba(255,186,104,' : 'rgba(140,196,255,') + (0.16 * fadeIn).toFixed(3) + ')');
        bg.addColorStop(0.55, (IS_YAIN ? 'rgba(206,92,30,' : 'rgba(90,150,255,') + (0.07 * fadeIn).toFixed(3) + ')');
        bg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(cx, cy, R * 0.92, 0, 6.2832); ctx.fill();
        ctx.restore();
        return;
      }
      /* ── 5단계 잭팟 나이트클럽: 2레이어 = 보드 뒤 깊은 3D 서치라이트 6 + 보드 위/가장자리 하이라이트 빔 4 = 10개 ── */
      var beat = Math.floor(t * 3.6);                  /* 0.28초 네온 컬러 체인지 */
      var backs = [];
      for (i = 0; i < 6; i++) { ang = spin + (i / 6) * Math.PI * 2; backs.push({ i: i, ang: ang, depth: Math.sin(ang) }); }
      backs.sort(function (a1, b1) { return a1.depth - b1.depth; });
      var rB = R * 0.98;                               /* 보드 실루엣 바로 뒤(모서리 바깥) */
      for (var b2 = 0; b2 < backs.length; b2++) {
        var ob = backs[b2];
        var fr = (ob.depth + 1) / 2;
        col = CLUB_PAL[(((beat + ob.i) % CLUB_PAL.length) + CLUB_PAL.length) % CLUB_PAL.length];
        rgb = hexRgb(col);
        a = (0.46 + 0.62 * fr) * fadeIn * (0.78 + 0.22 * Math.sin(t * 9 + ob.i * 1.3));
        drawBeamCone(now, {
          id: 'clubB-' + ob.i, hex: col, rgb: rgb, ang: ob.ang + 0.05 * Math.sin(t * 5 + ob.i), alpha: a,
          ax: cx + Math.cos(ob.ang) * rB, ay: cy + Math.sin(ob.ang) * rB,
          len: maxLen * (0.78 + 0.30 * fr), spread: 0.17 + 0.075 * fr,
          flare: 1.25 + 0.5 * fr, dust: 12
        });
      }
      /* 보드 위/가장자리를 스치는 하이라이트 빔 4 — 역회전 스윕, 가늘고 선명 */
      var edgeAnchors = [[0.5, 0.06], [0.95, 0.5], [0.5, 0.94], [0.05, 0.5]];
      for (i = 0; i < 4; i++) {
        var eAng = -spin * 0.62 + (i / 4) * Math.PI * 2 + 0.35;
        col = CLUB_PAL[(((beat * 2 + i * 2 + 1) % CLUB_PAL.length) + CLUB_PAL.length) % CLUB_PAL.length];
        rgb = hexRgb(col);
        var eFront = (Math.sin(eAng) + 1) / 2;
        a = (0.62 + 0.38 * eFront) * fadeIn * (0.8 + 0.2 * Math.sin(t * 11 + i * 1.7));
        drawBeamCone(now, {
          id: 'clubF-' + i, hex: col, rgb: rgb, ang: eAng, alpha: a,
          ax: mr.left + mr.width * edgeAnchors[i][0], ay: mr.top + mr.height * edgeAnchors[i][1],
          len: maxLen * 1.05, spread: 0.042 + 0.016 * eFront, flare: 0.85, dust: 8
        });
      }
      /* 광원 렌즈 플레어(보드 뒤 서치라이트 발원지) + 중앙 스파클 글로우 */
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (var f2 = 0; f2 < 6; f2++) {
        var fa = spin + (f2 / 6) * Math.PI * 2;
        var fr2 = (Math.sin(fa) + 1) / 2;
        var fc = CLUB_PAL[(((beat + f2) % CLUB_PAL.length) + CLUB_PAL.length) % CLUB_PAL.length];
        var fl = 26 + 26 * fr2 + 5 * Math.sin(t * 12 + f2 * 2);
        ctx.globalAlpha = (0.55 + 0.4 * fr2) * fadeIn;
        ctx.drawImage(beamFlareSprite(fc), cx + Math.cos(fa) * rB - fl, cy + Math.sin(fa) * rB - fl, fl * 2, fl * 2);
      }
      ctx.globalAlpha = 1;
      var cg2 = ctx.createRadialGradient(cx, cy, 0, cx, cy, 250);
      cg2.addColorStop(0, 'rgba(255,255,255,' + (0.30 * fadeIn).toFixed(3) + ')');
      cg2.addColorStop(0.35, (IS_YAIN ? 'rgba(255,120,40,' : 'rgba(255,90,190,') + (0.15 * fadeIn).toFixed(3) + ')');
      cg2.addColorStop(0.7, (IS_YAIN ? 'rgba(214,54,20,' : 'rgba(90,180,255,') + (0.07 * fadeIn).toFixed(3) + ')');
      cg2.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = cg2; ctx.beginPath(); ctx.arc(cx, cy, 250, 0, 6.2832); ctx.fill();
      /* 공기 먼지 스파클 24개 — 중앙에서 바깥으로 천천히 떠다닌다 */
      var spk = beamDustSet('club-spark', 24);
      for (var k2 = 0; k2 < spk.length; k2++) {
        var sd = spk[k2];
        var angS = sd.ph + t * (0.25 + 0.4 * sd.sp);
        var radS = (0.12 + 0.86 * ((sd.a + t * 0.05 * sd.sp) % 1)) * R * 1.8;
        var sx2 = cx + Math.cos(angS) * radS, sy2 = cy + Math.sin(angS) * radS * 0.62;
        if (sx2 < -20 || sx2 > W + 20 || sy2 < -20 || sy2 > H + 20) continue;
        var tw2 = Math.abs(Math.sin(t * (2.2 + sd.tw) + sd.ph));
        var sz2 = 4 + sd.s * 7 + tw2 * 5;
        ctx.globalAlpha = (0.30 + 0.70 * tw2) * fadeIn * Math.max(0, 1 - radS / (R * 2.1));
        ctx.drawImage(beamFlareSprite(k2 % 2 ? '#FFFFFF' : CLUB_PAL[k2 % CLUB_PAL.length]), sx2 - sz2, sy2 - sz2, sz2 * 2, sz2 * 2);
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    function tick(now) {
      rafId = 0;
      var dt = last ? Math.min(50, now - last) : 16; last = now;
      var f = dt / 16.667;
      /* emitters */
      for (var e = emitters.length - 1; e >= 0; e--) {
        var em = emitters[e];
        if (now > em.until) { emitters.splice(e, 1); continue; }
        if (now >= em.next) {
          em.next = now + em.every;
          if (em.kind === 'gold') {
            var cols = ['gold', 'amber', 'yellow'];
            parts.push({
              kind: 'conf', x: Math.random() * W, y: -14, vx: (Math.random() - 0.5) * 1.4, vy: 2.2 + Math.random() * 2.4, g: 0.045, drag: 0.995,
              size: 5 + Math.random() * 6, color: cols[(Math.random() * cols.length) | 0], rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.34,
              life: 2.6 + Math.random() * 1.6, age: 0, born: now, gold: true
            });
          } else if (em.kind === 'fever') {
            /* 15초 축제 내내 — 황금 동전 추임새 폭발 + 쏟아지는 동전·컨페티 */
            var mr = monitorEl.getBoundingClientRect();
            if (Math.random() < 0.72) {
              var fx0 = mr.left + mr.width * (0.22 + Math.random() * 0.56), fy0 = mr.top + mr.height * (0.28 + Math.random() * 0.46);
              coinBurst(fx0, fy0, 1 + ((Math.random() * 3) | 0), { power: 0.72, scale: 0.85 });
            }
            if (Math.random() < 0.55) spawnCoin(Math.random() * W, -24, (Math.random() - 0.5) * 1.6, 1.0 + Math.random() * 2.4, { g: 0.045, drag: 0.998, size: 20 + Math.random() * 42, life: 3.2 + Math.random() * 1.8 });
            if (Math.random() < 0.5) {
              parts.push({ kind: 'conf', x: Math.random() * W, y: -12, vx: (Math.random() - 0.5) * 1.6, vy: 1.6 + Math.random() * 2.4, g: 0.05, drag: 0.996,
                size: 5 + Math.random() * 6, color: ['red', 'gold', 'amber', 'magenta'][(Math.random() * 4) | 0], rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.36,
                life: 2.4 + Math.random() * 1.8, age: 0, born: now });
            }
            if (IS_YAIN) {
              /* 야인시대 15초 피날레 — 불티가 화면 아래·보드 위로 계속 피어오르고 연기가 피어오른다 */
              if (Math.random() < 0.85) emberBurst(mr.left + mr.width * (0.08 + Math.random() * 0.84), mr.top + mr.height * (0.42 + Math.random() * 0.56), 3, 1.05);
              if (Math.random() < 0.22) smokePuff(mr.left + mr.width * (0.1 + Math.random() * 0.8), mr.top + mr.height * 0.86, 1, 1.15);
            }
            if (IS_CASINO) {
              /* v35 카지노 로열 15초 피날레 — VIP 칩·다이아몬드 결정·스페이드 카드·샴페인 스파클 폭포 */
              if (Math.random() < 0.86) casinoGemBurst(mr.left + mr.width * (0.08 + Math.random() * 0.84), mr.top + mr.height * (0.18 + Math.random() * 0.66), 3, 0.95);
              if (Math.random() < 0.5) casinoCardBurst(mr.left + mr.width * (0.1 + Math.random() * 0.8), mr.top + mr.height * (0.25 + Math.random() * 0.4), 1, 0.9);
              if (Math.random() < 0.7) sparks(mr.left + mr.width * Math.random(), mr.top + mr.height * Math.random(), 2, Math.random() < 0.5 ? 'amber' : 'white');
            }
          }
        }
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      drawSpots(now);
      drawRotBeams(now);

      /* beams */
      for (var b = beams.length - 1; b >= 0; b--) {
        var bm = beams[b];
        var age = now - bm.t0;
        if (age < 0) continue;
        var p = clamp(age / bm.dur, 0, 1);
        var fadeP = age > bm.dur ? clamp(1 - (age - bm.dur) / bm.hold, 0, 1) : 1;
        if (fadeP <= 0) { beams.splice(b, 1); continue; }
        var ex = bm.x1 + (bm.x2 - bm.x1) * p, ey = bm.y1 + (bm.y2 - bm.y1) * p;
        var rgb = hexRgb(COLORS[bm.color] || bm.color);
        ctx.lineCap = 'round';
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + (0.16 * fadeP) + ')';
        ctx.lineWidth = bm.w * 5.2; ctx.beginPath(); ctx.moveTo(bm.x1, bm.y1); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.strokeStyle = 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + (0.38 * fadeP) + ')';
        ctx.lineWidth = bm.w * 2.1; ctx.beginPath(); ctx.moveTo(bm.x1, bm.y1); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.95 * fadeP) + ')';
        ctx.lineWidth = bm.w * 0.56; ctx.beginPath(); ctx.moveTo(bm.x1, bm.y1); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.globalCompositeOperation = 'source-over';
        /* 빔 끝 스파크 */
        if (p < 1 && Math.random() < 0.5) sparks(ex, ey, 1, bm.color);
        if (p >= 1 && age - bm.dur < 30) sparks(bm.x2, bm.y2, 10, bm.color);
      }

      /* particles */
      for (var i = parts.length - 1; i >= 0; i--) {
        var pt = parts[i];
        if (now < pt.born) continue;
        pt.age += dt / 1000;
        if (pt.age >= pt.life) { parts.splice(i, 1); continue; }
        pt.x += pt.vx * f; pt.y += pt.vy * f;
        pt.vy += pt.g * f; pt.vx *= Math.pow(pt.drag, f); pt.vy *= Math.pow(pt.drag, f);
        var lt = 1 - pt.age / pt.life;
        if (pt.kind === 'spark' || pt.kind === 'flash') {
          var sz = pt.size * (pt.kind === 'flash' ? (0.5 + pt.age / pt.life * 1.1) : (0.5 + lt * 0.8));
          ctx.globalAlpha = pt.kind === 'flash' ? Math.pow(lt, 1.5) : Math.min(1, lt * 1.25);
          ctx.globalCompositeOperation = 'lighter';
          ctx.drawImage(sprite(pt.color), pt.x - sz / 2, pt.y - sz / 2, sz, sz);
          ctx.globalCompositeOperation = 'source-over';
        } else if (pt.kind === 'conf') {
          pt.rot += pt.vr * f;
          ctx.globalAlpha = Math.min(1, lt * 2.4);
          ctx.save(); ctx.translate(pt.x, pt.y); ctx.rotate(pt.rot);
          var rgb2 = hexRgb(COLORS[pt.color] || pt.color);
          ctx.fillStyle = 'rgb(' + rgb2[0] + ',' + rgb2[1] + ',' + rgb2[2] + ')';
          if (pt.gold) { ctx.shadowColor = 'rgba(251,191,36,.8)'; ctx.shadowBlur = 8; }
          ctx.fillRect(-pt.size / 2, -pt.size * 0.32, pt.size, pt.size * 0.64);
          ctx.restore();
        } else if (pt.kind === 'coin') {
          pt.rot += pt.vr * f; pt.flip += pt.flipSpeed * f;
          var sx = 0.26 + 0.74 * Math.abs(Math.cos(pt.flip));
          var silverPt = pt.theme === 'silver';
          ctx.globalAlpha = Math.min(1, lt * 3.2);
          ctx.save(); ctx.translate(pt.x, pt.y); ctx.rotate(pt.rot);
          ctx.fillStyle = silverPt ? 'rgba(76,90,116,.95)' : 'rgba(126,78,6,.95)';
          ctx.beginPath(); ctx.ellipse(pt.size * 0.055 * (1.15 - sx), 0, pt.size / 2, pt.size / 2, 0, 0, 6.283); ctx.fill();
          ctx.scale(sx, 1);
          if (pt.size > 72) { ctx.shadowColor = silverPt ? 'rgba(150,222,255,.88)' : 'rgba(255,196,64,.8)'; ctx.shadowBlur = 8; }
          ctx.drawImage(coinSprite(pt.theme), -pt.size / 2, -pt.size / 2, pt.size, pt.size);
          if (silverPt && pt.size > 64) {
            /* v15 — 큰 실버 동전에만 반짝 글린트 1개(은빛·시안) — 프레임 부담 최소화 */
            ctx.globalCompositeOperation = 'lighter';
            var tw = 0.5 + 0.5 * Math.sin(pt.flip * 2.6 + pt.rot * 1.8);
            ctx.globalAlpha = Math.min(1, lt * 3.2) * (0.35 + 0.65 * tw);
            ctx.drawImage(sprite('ice'), pt.size * 0.14, -pt.size * 0.5, pt.size * 0.5, pt.size * 0.5);
            ctx.globalCompositeOperation = 'source-over';
          }
          ctx.restore();
        } else if (pt.kind === 'gem') {
          /* v35 카지노 로열 — 반짝이는 다이아몬드 결정 파편 */
          pt.rot += pt.vr * f;
          ctx.globalAlpha = Math.min(1, lt * 2.6);
          ctx.save(); ctx.translate(pt.x, pt.y); ctx.rotate(pt.rot);
          var gtw = 0.55 + 0.45 * Math.sin(pt.age * 9 + pt.rot * 2);
          ctx.shadowColor = 'rgba(150,220,255,' + (0.85 * gtw).toFixed(3) + ')'; ctx.shadowBlur = 12;
          ctx.drawImage(casinoGemSprite(), -pt.size / 2, -pt.size / 2, pt.size, pt.size);
          ctx.restore();
        } else if (pt.kind === 'card') {
          /* v35 카지노 로열 — 흩날리는 스페이드 에이스 카드 */
          pt.rot += pt.vr * f; pt.flip += pt.flipSpeed * f;
          var csx = 0.30 + 0.70 * Math.abs(Math.cos(pt.flip));
          ctx.globalAlpha = Math.min(1, lt * 2.8);
          ctx.save(); ctx.translate(pt.x, pt.y); ctx.rotate(pt.rot); ctx.scale(csx, 1);
          if (pt.size > 34) { ctx.shadowColor = 'rgba(255,214,90,.7)'; ctx.shadowBlur = 7; }
          var chh = pt.size * 88 / 64;
          ctx.drawImage(casinoCardSprite(), -pt.size / 2, -chh / 2, pt.size, chh);
          ctx.restore();
        } else if (pt.kind === 'ember') {
          /* v33 야인시대 불티 — 타오르며 위로 떠오르는 앰버 불꽃 */
          var emf = 0.5 + 0.5 * Math.abs(Math.sin(pt.age * 11 + pt.x * 0.07));
          var esz = pt.size * (0.7 + 0.5 * (1 - lt)) * 3.4;
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = Math.min(1, lt * 1.7) * emf;
          ctx.drawImage(sprite(pt.color), pt.x - esz / 2, pt.y - esz / 2, esz, esz);
          ctx.globalCompositeOperation = 'source-over';
        } else if (pt.kind === 'smoke') {
          /* v33 야인시대 연기 — 피어오르며 커지는 따뜻한 회갈색 연무 */
          var grow = pt.size * (1 + (1 - lt) * 1.35);
          var sgr = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, grow / 2);
          sgr.addColorStop(0, 'rgba(150,116,84,' + (0.20 * lt).toFixed(3) + ')');
          sgr.addColorStop(0.6, 'rgba(110,84,64,' + (0.10 * lt).toFixed(3) + ')');
          sgr.addColorStop(1, 'rgba(90,70,54,0)');
          ctx.globalAlpha = 1;
          ctx.fillStyle = sgr;
          ctx.beginPath(); ctx.arc(pt.x, pt.y, grow / 2, 0, 6.2832); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      if (parts.length || beams.length || emitters.length || beamMode) rafId = requestAnimationFrame(tick);
      else { running = false; ctx.clearRect(0, 0, W, H); }
    }

    function clear() {
      parts.length = 0; beams.length = 0; emitters.length = 0;
      spotUntil = 0; beamMode = null;
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      running = false;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
    }
    function status() {
      var coins = 0, silverCoins = 0, goldCoins = 0, gems = 0, cards = 0;
      for (var i = 0; i < parts.length; i++) { var k = parts[i].kind; if (k === 'coin') { coins++; if (parts[i].theme === 'silver') silverCoins++; else goldCoins++; } else if (k === 'gem') gems++; else if (k === 'card') cards++; }
      var now = performance.now();
      return { parts: parts.length, coins: coins, silverCoins: silverCoins, goldCoins: goldCoins, gems: gems, cards: cards, coinTheme: coinThemeNow(), beams: beams.length, emitters: emitters.length, coinCount: coinCount, coinBursts: coinBursts, megaBursts: megaBursts, feverCount: feverCount, feverActive: now < spotUntil, feverRemain: Math.max(0, Math.round(spotUntil - now)), beamMode: beamMode, beamDeg: beamMode ? +(((now - beamStart) / 1000 * beamSpeedDeg()) % 360).toFixed(1) : 0, beamSpeed: beamSpeedDeg(), beamCones: beamMode ? (beamMode === 'jackpot-club' ? 10 : 6) : 0, beamStyle: 'volumetric3d' };
    }
    /* 검증용 — 골드/실버 코인 스프라이트 실측(색 분포): 실버는 저채도 밀크·플래티넘 + 중앙 붉은 엠블럼 */
    function coinDebug() {
      var out = { theme: coinThemeNow(), imgLoaded: coinReady, goldReady: !!coinSpriteCv, silverReady: !!coinSpriteSilverCv, parts: {} };
      try {
        ['gold', 'silver'].forEach(function (t) {
          var s = coinSprite(t), g2 = s.getContext('2d'), d = g2.getImageData(0, 0, 128, 128).data;
          var n = 0, sr = 0, sg = 0, sb = 0, silverN = 0, goldN = 0, redN = 0;
          for (var i = 0; i < d.length; i += 4) {
            var r = d[i], gg = d[i + 1], b = d[i + 2], a = d[i + 3];
            if (a < 40) continue; n++; sr += r; sg += gg; sb += b;
            var mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
            if (mx - mn < 34 && mx > 130) silverN++;                       /* 저채도 밝은 회백·플래티넘 */
            if (r > 170 && gg > 110 && b < 110 && r - b > 90) goldN++;      /* 금색 */
            if (r > 130 && gg < 90 && b < 110 && r - gg > 70) redN++;       /* 붉은 엠블럼 */
          }
          out.parts[t] = { pixels: n, avg: n ? [Math.round(sr / n), Math.round(sg / n), Math.round(sb / n)] : null,
            silverFrac: n ? +(silverN / n).toFixed(3) : 0, goldFrac: n ? +(goldN / n).toFixed(3) : 0, redFrac: n ? +(redN / n).toFixed(3) : 0 };
        });
      } catch (e) { out.err = String(e); }
      return out;
    }
    return { burst: burst, fireworks: fireworks, sparks: sparks, laser: laser, goldShower: goldShower, confettiBurst: confettiBurst, clear: clear, coinBurst: coinBurst, coinMegaBurst: coinMegaBurst, jackpotFever: jackpotFever, status: status, setCoinTheme: setCoinTheme, coinDebug: coinDebug, coinSprite: coinSprite, setBeamMode: setBeamMode };
  })();

  /* ============================================================
     v34 — 2호기 포세이돈 전용: 심해 배경 라이브 레이어(Sea) + 상어 드로잉
     · 물고기 떼(원경·중경·근경 패럴랙스 · 꼬리 사인파 유영) · 상단 수면 빛줄기(god rays/caustics) · 심해 안개 · 미세 기포
     · 5단계 거대 상어(다관절 유영 실루엣+지느러미+강렬한 눈빛) — #app(z1) 뒤(z0) 심해 배경
     ============================================================ */
  /* 상어 드로잉 (로컬 단위 좌표: 몸 길이 1.0 · 꼬리 -0.5 ~ 코 +0.5) — Sea 배경 실루엣과 Storm 돌진 컷인이 공유 */
  function poseidonSharkDraw(c, cx, cy, len, dir, o) {
    o = o || {};
    var bend = o.bend == null ? 0.10 : o.bend;
    var phase = o.phase || 0;
    var jaw = o.jaw || 0;
    var alpha = o.alpha == null ? 1 : o.alpha;
    var bright = o.bright == null ? 0.4 : o.bright;
    var tilt = o.tilt || 0;
    if (alpha <= 0.004 || len <= 0) return;
    c.save();
    c.translate(cx, cy); c.rotate(tilt); c.scale(dir * len, len);
    c.globalAlpha = alpha;
    var N = 24, i, t;
    function spine(t) { return bend * Math.pow(t, 1.35) * Math.sin(t * 5.2 - phase); }
    function half(t) {
      if (t < 0.14) return 0.012 + (t / 0.14) * 0.088;
      if (t < 0.42) return 0.100 + ((t - 0.14) / 0.28) * 0.036;
      if (t < 0.86) return 0.136 - ((t - 0.42) / 0.44) * 0.086;
      return 0.050;
    }
    var top = [], bot = [];
    for (i = 0; i <= N; i++) {
      t = (i / N) * 0.86;
      top.push([0.5 - t, spine(t) - half(t)]);
      bot.push([0.5 - t, spine(t) + half(t)]);
    }
    function bodyPath() {
      c.beginPath(); c.moveTo(top[0][0], top[0][1]);
      for (var k = 1; k <= N; k++) c.lineTo(top[k][0], top[k][1]);
      for (var j = N; j >= 0; j--) c.lineTo(bot[j][0], bot[j][1]);
      c.closePath();
    }
    var bodyGrad = c.createLinearGradient(0, -0.15, 0, 0.15);
    if (bright > 0.42) {
      bodyGrad.addColorStop(0, '#07293E'); bodyGrad.addColorStop(0.34, '#0C4664'); bodyGrad.addColorStop(0.68, '#1B6C8C'); bodyGrad.addColorStop(1, '#A8DFEE');
    } else {
      bodyGrad.addColorStop(0, 'rgba(5,28,45,.96)'); bodyGrad.addColorStop(0.6, 'rgba(8,42,64,.94)'); bodyGrad.addColorStop(1, 'rgba(24,78,104,.90)');
    }
    /* 꼬리지느러미 — 꼬리뿌리에서 사인파로 크게 흔들 */
    var tb = [0.5 - 0.86, spine(0.86)];
    var sw = 0.62 * Math.sin(phase - 1.15);
    c.save(); c.translate(tb[0], tb[1]); c.rotate(sw);
    c.beginPath();
    c.moveTo(0.02, -0.04);
    c.quadraticCurveTo(-0.08, -0.105, -0.215, -0.185);
    c.quadraticCurveTo(-0.135, -0.06, -0.10, 0.0);
    c.quadraticCurveTo(-0.14, 0.07, -0.18, 0.155);
    c.quadraticCurveTo(-0.075, 0.095, 0.02, 0.045);
    c.closePath();
    c.fillStyle = bright > 0.42 ? '#0A3B57' : 'rgba(6,34,54,.95)'; c.fill();
    c.strokeStyle = 'rgba(150,232,255,' + (0.30 + bright * 0.4).toFixed(2) + ')'; c.lineWidth = 0.010; c.stroke();
    c.restore();
    /* 몸통 */
    bodyPath(); c.fillStyle = bodyGrad; c.fill();
    c.strokeStyle = 'rgba(130,224,248,' + (0.22 + bright * 0.45).toFixed(2) + ')'; c.lineWidth = 0.009; c.stroke();
    /* 등지느러미 */
    var dt2 = 0.40, dx = 0.5 - dt2, dy = spine(dt2) - half(dt2);
    c.beginPath();
    c.moveTo(dx + 0.060, dy + 0.010);
    c.quadraticCurveTo(dx + 0.018, dy - 0.072, dx - 0.062, dy - 0.150);
    c.quadraticCurveTo(dx - 0.034, dy - 0.070, dx - 0.082, dy + 0.012);
    c.closePath();
    c.fillStyle = bright > 0.42 ? '#0A3B57' : 'rgba(6,34,54,.95)'; c.fill();
    c.strokeStyle = 'rgba(160,236,255,' + (0.26 + bright * 0.4).toFixed(2) + ')'; c.lineWidth = 0.008; c.stroke();
    /* 가슴지느러미 (사인파 유영) */
    var pt = 0.30, px = 0.5 - pt, py = spine(pt) + half(pt) * 0.78;
    c.save(); c.translate(px, py); c.rotate(0.30 * Math.sin(phase + 0.6));
    c.beginPath(); c.moveTo(0.035, 0); c.quadraticCurveTo(-0.055, 0.060, -0.155, 0.135); c.quadraticCurveTo(-0.085, 0.045, -0.075, 0.0); c.closePath();
    c.fillStyle = bright > 0.42 ? '#0D4868' : 'rgba(7,38,58,.95)'; c.fill();
    c.strokeStyle = 'rgba(150,230,252,.32)'; c.lineWidth = 0.007; c.stroke();
    c.restore();
    /* 배지느러미(작은 것) */
    var pt2 = 0.56, px2 = 0.5 - pt2, py2 = spine(pt2) + half(pt2) * 0.9;
    c.save(); c.translate(px2, py2); c.rotate(0.22 * Math.sin(phase + 2.1));
    c.beginPath(); c.moveTo(0.02, 0); c.quadraticCurveTo(-0.03, 0.04, -0.085, 0.085); c.quadraticCurveTo(-0.04, 0.025, -0.045, 0); c.closePath();
    c.fillStyle = bright > 0.42 ? '#0C425F' : 'rgba(7,38,58,.92)'; c.fill();
    c.restore();
    /* 아가미 */
    if (bright > 0.3) {
      c.strokeStyle = 'rgba(2,16,28,' + (0.35 + bright * 0.3).toFixed(2) + ')'; c.lineWidth = 0.007;
      for (i = 0; i < 3; i++) {
        var gt = 0.17 + i * 0.035, gx = 0.5 - gt, gy = spine(gt);
        c.beginPath(); c.moveTo(gx + 0.012, gy - 0.045); c.quadraticCurveTo(gx - 0.012, gy, gx + 0.008, gy + 0.045); c.stroke();
      }
    }
    /* 등쪽 림라이트(수면 빛 반사) */
    c.beginPath(); c.moveTo(top[0][0], top[0][1]);
    for (i = 1; i <= N; i++) c.lineTo(top[i][0], top[i][1]);
    c.strokeStyle = 'rgba(190,246,255,' + (0.22 + bright * 0.55).toFixed(2) + ')'; c.lineWidth = 0.009; c.stroke();
    /* 입 — 열리면 검붉은 입속 + 날카로운 이빨 */
    var nY = spine(0.0);
    var mo = jaw * 0.095;
    var cornerX = 0.385, cornerY = spine(0.115) + 0.018;
    if (jaw > 0.03) {
      var lowX = 0.487, lowY = spine(0.02) + mo;
      c.beginPath(); c.moveTo(0.5, nY); c.lineTo(cornerX, cornerY); c.lineTo(lowX, lowY); c.closePath();
      c.fillStyle = 'rgba(74,10,18,.94)'; c.fill();
      /* 위 이빨 */
      c.fillStyle = 'rgba(248,252,255,.96)';
      var tn = 5, ti, aa, bb;
      for (ti = 0; ti < tn; ti++) {
        aa = ti / tn; bb = (ti + 0.55) / tn;
        var ux0 = 0.5 + (cornerX - 0.5) * aa, uy0 = nY + (cornerY - nY) * aa;
        var ux1 = 0.5 + (cornerX - 0.5) * bb, uy1 = nY + (cornerY - nY) * bb;
        c.beginPath(); c.moveTo(ux0, uy0); c.lineTo(ux1, uy1); c.lineTo((ux0 + ux1) / 2 + 0.004, (uy0 + uy1) / 2 + 0.022 * jaw); c.closePath(); c.fill();
      }
      /* 아래 이빨 */
      for (ti = 0; ti < 4; ti++) {
        aa = ti / 4; bb = (ti + 0.55) / 4;
        var lx0 = lowX + (cornerX - lowX) * aa, ly0 = lowY + (cornerY - lowY) * aa;
        var lx1 = lowX + (cornerX - lowX) * bb, ly1 = lowY + (cornerY - lowY) * bb;
        c.beginPath(); c.moveTo(lx0, ly0); c.lineTo(lx1, ly1); c.lineTo((lx0 + lx1) / 2 + 0.006, (ly0 + ly1) / 2 - 0.019 * jaw); c.closePath(); c.fill();
      }
    } else {
      c.beginPath(); c.moveTo(0.5, nY + 0.004); c.quadraticCurveTo(0.445, spine(0.06) + 0.024, cornerX, cornerY);
      c.strokeStyle = 'rgba(2,14,24,.72)'; c.lineWidth = 0.009; c.stroke();
    }
    /* 눈 — 강렬한 빛 */
    var et = 0.125, ex = 0.5 - et, ey = spine(et) - half(et) * 0.34;
    if (bright > 0.3) {
      c.beginPath(); c.arc(ex, ey, 0.016, 0, 6.2832);
      c.fillStyle = 'rgba(2,12,22,.9)'; c.fill();
    }
    c.beginPath(); c.arc(ex, ey, 0.0095, 0, 6.2832);
    c.fillStyle = jaw > 0.2 ? '#FFE9B0' : '#A8F1FF'; c.fill();
    if (jaw > 0.2) {
      var eg = c.createRadialGradient(ex, ey, 0, ex, ey, 0.06);
      eg.addColorStop(0, 'rgba(255,244,205,.95)'); eg.addColorStop(0.35, 'rgba(255,196,90,.5)'); eg.addColorStop(1, 'rgba(255,150,40,0)');
      c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = eg; c.beginPath(); c.arc(ex, ey, 0.06, 0, 6.2832); c.fill(); c.restore();
    }
    c.restore();
  }

  /* v35 — 3D 실사 백상아리 스프라이트(icons-poseidon/shark-3d.webp, 오른쪽을 향하는 원본) — 포세이돈 5단계 전용
     · 배경 서성이는 상어 + 1·2·3타 돌진 상어 모두 이 스프라이트로 그린다.
     · 오른쪽→왼쪽 돌진(dir=-1)은 ctx.scale(-1,1) 좌우 반전 · 미세 사인파 헤엄 회전/스케일 + 푸른 물거품 후광. */
  var poseidonSharkImg = new Image();
  poseidonSharkImg.src = 'icons-poseidon/shark-3d.webp';
  var poseidonSharkReady = false;
  /* v36 — '상어 출현 후 릴판 멈춤' 완치: 예전엔 상어를 그릴 때마다 ctx.filter = drop-shadow/brightness 를 걸었다.
     Canvas2D filter(특히 drop-shadow)는 모바일 GPU에서 프레임을 100ms+ 로 무너뜨려 화면 전체가 멈춘 것처럼 보였다.
     → 밝기+림글로우 버전을 이미지 로드 때 오프스크린 캔버스에 딱 1번 구워 두고, 매 프레임은 filter 없이 drawImage 두 장만 그린다. */
  var poseidonSharkGlowCv = null;
  function buildSharkGlow() {
    try {
      var iw = poseidonSharkImg.naturalWidth || 1093, ih = poseidonSharkImg.naturalHeight || 574;
      var gw = Math.min(560, iw), gh = Math.max(1, Math.round(ih * (gw / iw)));
      var oc = document.createElement('canvas'); oc.width = gw; oc.height = gh;
      var g = oc.getContext('2d');
      try { g.filter = 'brightness(1.24) saturate(1.14) contrast(1.05) drop-shadow(0 0 ' + Math.round(gw * 0.026) + 'px rgba(120,220,255,.62))'; } catch (e) {}
      g.drawImage(poseidonSharkImg, 0, 0, gw, gh);
      try { g.filter = 'none'; } catch (e2) {}
      poseidonSharkGlowCv = oc;
    } catch (e) { poseidonSharkGlowCv = null; }
  }
  poseidonSharkImg.onload = function () { poseidonSharkReady = true; try { buildSharkGlow(); } catch (e) {} };
  function poseidonSharkSpriteDraw(c, cx, cy, len, dir, o) {
    o = o || {};
    var alpha = o.alpha == null ? 1 : o.alpha;
    if (alpha <= 0.004 || len <= 0) return;
    if (!isFinite(cx) || !isFinite(cy) || !isFinite(len) || !isFinite(alpha)) return;
    if (!poseidonSharkReady) { poseidonSharkDraw(c, cx, cy, len, dir, o); return; }
    var img = poseidonSharkImg;
    var aspect = (img.naturalHeight || 574) / (img.naturalWidth || 1093);
    var h = len * aspect;
    var phase = o.phase || 0;
    var jaw = o.jaw || 0;
    var bright = o.bright == null ? 0.6 : o.bright;
    var tilt = o.tilt || 0;
    /* 물거품 후광 — 심해 속에서도 실사 상어 윤곽이 살아나도록(돌진 중 더 밝게) */
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = Math.min(1, alpha * (0.42 + 0.30 * bright + 0.22 * jaw));
    var halo = c.createRadialGradient(cx, cy, len * 0.04, cx, cy, len * 0.62);
    halo.addColorStop(0, 'rgba(96,196,244,.30)');
    halo.addColorStop(0.5, 'rgba(54,150,220,.13)');
    halo.addColorStop(1, 'rgba(30,110,190,0)');
    c.fillStyle = halo;
    c.beginPath(); c.ellipse(cx, cy, len * 0.62, h * 0.78, 0, 0, 6.2832); c.fill();
    c.restore();
    /* 미세 사인파 헤엄 — 몸통이 물결 따라 살짝 기울고 늘어난다 */
    var swimRot = Math.sin(phase * 1.15) * 0.030 + Math.sin(phase * 2.2 + 0.9) * 0.010;
    var swimStretch = 1 + Math.sin(phase * 2.3 + 0.7) * 0.016;
    var chomp = 1 + jaw * 0.040;
    c.save();
    c.translate(cx, cy); c.rotate(tilt); c.scale(dir, 1);   /* dir=-1 → 좌우 반전(오른쪽에서 왼쪽 돌진) */
    c.rotate(swimRot);
    c.scale(swimStretch * chomp, (1 + Math.cos(phase * 1.15) * 0.012));
    c.globalAlpha = alpha;
    c.drawImage(img, -len * 0.5, -h * 0.5, len, h);
    /* 발광 레이어 — 미리 구워 둔 글로우 캔버스를 가산 합성으로 한 번 더(매 프레임 filter 0) */
    if (poseidonSharkGlowCv && bright > 0.30) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = Math.min(1, alpha * (0.20 + 0.34 * bright + 0.22 * jaw));
      c.drawImage(poseidonSharkGlowCv, -len * 0.5, -h * 0.5, len, h);
      c.restore();
    }
    c.restore();
    /* 물거품 스트림(꽁무니) — 유영 방향 뒤로 옅은 거품 줄기 */
    if (bright > 0.62) {
      c.save(); c.globalCompositeOperation = 'lighter';
      var bx = cx - dir * len * 0.46, by = cy + Math.sin(phase * 1.3) * len * 0.02;
      var bg = c.createRadialGradient(bx, by, 0, bx, by, len * 0.20);
      bg.addColorStop(0, 'rgba(190,240,255,' + (0.22 * alpha).toFixed(3) + ')');
      bg.addColorStop(1, 'rgba(120,210,250,0)');
      c.fillStyle = bg; c.beginPath(); c.arc(bx, by, len * 0.20, 0, 6.2832); c.fill();
      c.restore();
    }
  }

  var Sea = (function () {
    if (!IS_POSEIDON) return { sharkEnter: function () {}, sharkLunge: function () {}, sharkExit: function () {}, scare: function () {}, status: function () { return { enabled: false }; } };
    var cv = document.createElement('canvas');
    cv.className = 'poseidon-sea'; cv.id = 'poseidonSea'; cv.setAttribute('aria-hidden', 'true');
    document.body.appendChild(cv);
    var ctx = cv.getContext('2d');
    var W = 0, H = 0, dpr = 1, raf = 0, last = 0, t0 = performance.now();
    var REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    function rnd(a, b) { return a + Math.random() * (b - a); }
    function hash(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
    function rgba(rgb, a) { return 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + Math.max(0, Math.min(1, a)).toFixed(3) + ')'; }
    function hsl2rgb(h, s, l) {
      h = ((h % 360) + 360) % 360 / 360;
      function f(n) {
        var k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l);
        return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
      }
      return [f(0), f(8), f(4)];
    }
    function resize() {
      /* v36: 2 → 1.5 — 거북·해파리까지 그려도 프레임이 무너지지 않도록 배경 캔버스 해상도 최적화 */
      dpr = Math.min(1.5, window.devicePixelRatio || 1);
      W = window.innerWidth; H = window.innerHeight;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    }
    window.addEventListener('resize', function () { resize(); });
    resize();

    /* ---------- 물고기 떼 (원경·중경·근경 패럴랙스) ---------- */
    var fish = [];
    var LAYERS = [
      { n: 14, size: [10, 18], speed: [10, 21], alpha: 0.66, top: [140, 212, 238], bot: [76, 158, 196], par: 4, bobA: 2.2, detail: 0 },
      { n: 11, size: [19, 34], speed: [24, 44], alpha: 0.80, top: [170, 226, 246], bot: [64, 142, 182], par: 9, bobA: 3.2, detail: 1 },
      { n: 7, size: [34, 58], speed: [46, 76], alpha: 0.92, top: [222, 246, 255], bot: [80, 166, 206], par: 16, bobA: 4.2, detail: 2 }
    ];
    function fishBandY() {
      /* 수면 위 밴드(상단 헤더 뒤 물) · 아래 밴드 · 전체 유영 — 보이는 물 영역에 물고기 떼가 자연스럽게 지나다니게 */
      var bandR = Math.random();
      if (bandR < 0.44) return H * (0.045 + Math.random() * 0.125);
      if (bandR < 0.68) return H * (0.795 + Math.random() * 0.16);
      return H * (0.05 + Math.random() * 0.88);
    }
    function initFish() {
      fish = [];
      for (var li = 0; li < LAYERS.length; li++) {
        var L = LAYERS[li];
        for (var i = 0; i < L.n; i++) {
          var dir = Math.random() < 0.5 ? 1 : -1;
          fish.push({
            layer: li, x: Math.random() * W, y: fishBandY(), homeY: 0, dir: dir,
            size: rnd(L.size[0], L.size[1]), speed: rnd(L.speed[0], L.speed[1]), phase: rnd(0, 6.28), bobF: rnd(0.5, 1.2), bobA: rnd(0.4, 1) * L.bobA,
            aspect: rnd(0.28, 0.40), wag: rnd(0.75, 1.15), lane: rnd(0.82, 1.18),
            baseSpeed: 0, fear: 0, fvx: 0, fvy: 0, away: false, awayUntil: 0, inA: 1
          });
          fish[fish.length - 1].homeY = fish[fish.length - 1].y;
          fish[fish.length - 1].speed0 = fish[fish.length - 1].speed;
        }
      }
    }
    initFish();
    /* ---------- 바다거북 (v36 — 영화 같은 입체 3~4마리: 앞지느러미 노젓기 · 등껍질 빛줄기 반사 · 원근 크기/속도) ---------- */
    var turtles = [];
    function initTurtles() {
      turtles = [];
      var specs = [
        { size: [104, 132], yF: [0.19, 0.33], speed: [15, 22], alpha: 0.86, par: 7, dir: 1 },    /* 중경 — 위쪽 물길 */
        { size: [84, 108], yF: [0.55, 0.68], speed: [12, 18], alpha: 0.76, par: 6, dir: -1 },   /* 중경 — 가운데 */
        { size: [50, 66], yF: [0.10, 0.21], speed: [8, 13], alpha: 0.68, par: 4, dir: -1 },     /* 원경 — 작고 흐릿 */
        { size: [128, 152], yF: [0.79, 0.89], speed: [20, 28], alpha: 0.92, par: 15, dir: 1 }   /* 근경 — 아래 물길 */
      ];
      for (var i = 0; i < specs.length; i++) {
        var s = specs[i];
        turtles.push({
          x: rnd(0.05, 0.95) * W, homeY: H * rnd(s.yF[0], s.yF[1]), y: 0,
          size: rnd(s.size[0], s.size[1]), speed: rnd(s.speed[0], s.speed[1]), dir: s.dir,
          alpha: s.alpha, par: s.par, phase: rnd(0, 6.28), paddle: rnd(0.85, 1.15), bobF: rnd(0.35, 0.6), bobA: rnd(4, 9),
          fear: 0, fvx: 0, fvy: 0, away: false, awayUntil: 0, tilt: 0, inA: 1
        });
        turtles[turtles.length - 1].y = turtles[turtles.length - 1].homeY;
      }
    }
    initTurtles();
    /* ---------- 발광 해파리 (v36 — 반투명 6마리: 우산 수축·이완 리듬 상승 + 흐느적 다중 촉수 + 청록/보라 생물발광) ---------- */
    var jellies = [];
    function initJellies() {
      jellies = [];
      var hues = [188, 198, 210, 268, 278, 252];
      for (var i = 0; i < 6; i++) {
        var size = 20 + (i % 3) * 11 + rnd(0, 9);            /* 20 ~ 50 */
        var hue = hues[i % hues.length];
        var tcount = 8 + (i % 3);
        var tent = [];
        for (var k = 0; k < tcount; k++) {
          tent.push({ a: (k / (tcount - 1) - 0.5) * 1.42 + rnd(-0.06, 0.06), len: rnd(0.85, 1.75), ph: rnd(0, 6.28), fr: rnd(0.8, 1.5), w: rnd(0.7, 1.25), oral: k < 3 });
        }
        jellies.push({
          x: rnd(0.04, 0.96) * W, y: rnd(0.08, 0.94) * H,
          size: size, hue: hue, c1: hsl2rgb(hue, 0.92, 0.72), c2: hsl2rgb(hue + 18, 0.95, 0.56), hi: hsl2rgb(hue, 1, 0.9),
          alpha: 0.65 + 0.25 * ((i % 3) / 2), par: 5 + i * 2.0,
          phase: rnd(0, 6.28), pulse: rnd(0.85, 1.2), rise: rnd(5.5, 11.5), drift: rnd(-4, 4),
          tent: tent, fear: 0, fvx: 0, fvy: 0, away: false, awayUntil: 0, inA: 1
        });
      }
    }
    initJellies();
    /* ---------- 기포 ---------- */
    var bubbles = [];
    function initBubbles() {
      bubbles = [];
      for (var i = 0; i < 16; i++) bubbles.push({ x: Math.random() * W, y: Math.random() * H, r: rnd(1.2, 3.8), sp: rnd(9, 26), ph: rnd(0, 6.28), wob: rnd(3, 9) });
    }
    initBubbles();
    /* ---------- 물세포(미세 플랑크톤·빛 알갱이) — 깊이별 반짝임 ---------- */
    var motes = [];
    function initMotes() {
      motes = [];
      for (var i = 0; i < 48; i++) {
        var d = Math.random();
        motes.push({ x: Math.random() * W, y: Math.random() * H, d: d, r: 0.7 + d * 2.6, vx: rnd(-6, 6) * (0.4 + d), vy: rnd(-7, 3) * (0.35 + d), ph: rnd(0, 6.28), tw: rnd(0.6, 2.1), par: 4 + d * 20 });
      }
    }
    initMotes();
    /* ---------- 놀람 도망(v36) — 번개가 내리꽂히는 순간 물고기·거북이·해파리가 사방으로 흩어져 화면 밖으로 도망쳤다가 몇 초 뒤 천천히 돌아온다 ---------- */
    var fear = { count: 0, lastAt: 0, lastPower: 0, lastX: 0, lastY: 0, until: 0 };
    var fleeBubbles = [];
    function startFlee(c, cx, cy, spdK) {
      if (c.away) return;
      var dx = c.x - cx, dy = c.y - cy, d = Math.hypot(dx, dy) || 1;
      var ang = Math.atan2(dy, dx) + rnd(-0.32, 0.32);
      /* 화면 밖(가장 가까운 변) 쪽으로 더 크게 꺾어 준다 — 사방으로 흩어지며 도망 */
      var sp = spdK * rnd(300, 470);
      c.fvx = Math.cos(ang) * sp; c.fvy = Math.sin(ang) * sp - rnd(18, 70);
      c.fear = 1;
    }
    function scare(x, y, power) {
      power = power || 3;
      var cx = (x == null) ? W * 0.5 : x, cy = (y == null) ? H * 0.42 : y;
      var now = performance.now();
      fear.count++; fear.lastAt = now; fear.lastPower = power; fear.lastX = cx; fear.lastY = cy;
      fear.until = now + 900 + power * 90;
      var i;
      for (i = 0; i < fish.length; i++) startFlee(fish[i], cx, cy, 0.90 + Math.random() * 0.45);
      for (i = 0; i < turtles.length; i++) startFlee(turtles[i], cx, cy, 0.78 + Math.random() * 0.30);
      for (i = 0; i < jellies.length; i++) startFlee(jellies[i], cx, cy, 0.66 + Math.random() * 0.26);
    }
    function spawnFleeBubble(x, y, vx, vy, big) {
      if (fleeBubbles.length > 90) return;
      fleeBubbles.push({ x: x + rnd(-4, 4), y: y + rnd(-3, 3), vx: vx * 0.10 + rnd(-14, 14), vy: vy * 0.10 + rnd(-18, 6), r: big ? rnd(1.6, 3.4) : rnd(0.8, 2.0), life: rnd(0.45, 1.05), age: 0 });
    }
    function drawFleeBubbles(dt) {
      if (!fleeBubbles.length) return;
      var f = dt / 16.667;
      ctx.save();
      for (var i = fleeBubbles.length - 1; i >= 0; i--) {
        var b = fleeBubbles[i];
        b.age += dt / 1000;
        if (b.age >= b.life) { fleeBubbles.splice(i, 1); continue; }
        b.x += b.vx * f * 0.12 * 1.4; b.y += b.vy * f * 0.12 * 1.4 - 0.2 * f;
        var lt = 1 - b.age / b.life;
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r * (0.7 + 0.5 * lt), 0, 6.2832);
        ctx.strokeStyle = rgba([190, 244, 255], 0.42 * lt); ctx.lineWidth = 1; ctx.stroke();
        ctx.fillStyle = rgba([235, 252, 255], 0.5 * lt); ctx.beginPath(); ctx.arc(b.x - b.r * 0.3, b.y - b.r * 0.3, Math.max(0.4, b.r * 0.26), 0, 6.2832); ctx.fill();
      }
      ctx.restore();
    }
    /* 도망 이동 공통 — 화면 밖으로 나가면 잠시 사라졌다가(awayUntil) 몇 초 뒤 가장자리에서 천천히 돌아온다 */
    function moveFlee(c, now, dt, margin) {
      if (c.fear) {
        c.x += c.fvx * dt / 1000; c.y += c.fvy * dt / 1000;
        var damp = Math.pow(0.994, dt / 16.667);
        c.fvx *= damp; c.fvy *= damp;
        if (c.x < -margin || c.x > W + margin || c.y < -margin || c.y > H + margin) {
          c.fear = 0; c.away = true; c.awayUntil = now + rnd(1500, 3400); c.fvx = 0; c.fvy = 0;
        }
        return true;
      }
      if (c.away) {
        if (now >= c.awayUntil) {
          c.away = false;
          /* 자기 진행 방향의 반대쪽 가장자리에서 천천히 다시 들어온다 */
          if (c.dir > 0) c.x = -40 - rnd(0, 60); else c.x = W + 40 + rnd(0, 60);
          if (c.homeY != null) c.y = c.homeY + rnd(-0.04, 0.04) * H;
          c.inA = 0;
        }
        return false;
      }
      return false;
    }

    /* ---------- 배경 물 이미지(일렁이는 수면) ---------- */
    var waterImg = new Image(); waterImg.src = 'icons-poseidon/bg.webp';
    var waterReady = false;
    waterImg.onload = function () { waterReady = true; };
    function drawWater(now) {
      var t = (now - t0) / 1000;
      ctx.fillStyle = '#03131f'; ctx.fillRect(0, 0, W, H);
      if (waterReady) {
        var iw = waterImg.naturalWidth || 756, ih = waterImg.naturalHeight || 1344;
        var sc = Math.max(W / iw, H / ih) * (1.055 + 0.014 * Math.sin(t * 0.19));
        var dw = iw * sc, dh = ih * sc;
        var ox = (W - dw) / 2 + Math.sin(t * 0.13) * 12 + par.x * 5;
        var oy = -4 + Math.cos(t * 0.11) * 9 + par.y * 3;
        ctx.save();
        ctx.translate(W / 2, H / 2); ctx.rotate(Math.sin(t * 0.085) * 0.007); ctx.translate(-W / 2, -H / 2);
        ctx.drawImage(waterImg, ox, oy, dw, dh);
        ctx.restore();
      }
      /* 기존 CSS 배경 그라데이션과 동일한 톤 — 아래로 갈수록 깊은 심해 */
      var g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, 'rgba(2,22,38,.10)');
      g.addColorStop(0.34, 'rgba(2,18,32,.42)');
      g.addColorStop(0.70, 'rgba(2,14,26,.78)');
      g.addColorStop(1, 'rgba(1,10,20,.92)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    function drawMotes(now, dt) {
      var t = (now - t0) / 1000;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < motes.length; i++) {
        var m = motes[i];
        if (!REDUCED) {
          m.x += m.vx * dt / 1000; m.y += m.vy * dt / 1000;
          if (m.x < -8) m.x = W + 8; else if (m.x > W + 8) m.x = -8;
          if (m.y < -8) m.y = H + 8; else if (m.y > H + 8) m.y = -8;
        }
        var tw = Math.pow(0.5 + 0.5 * Math.sin(t * m.tw + m.ph), 2.2);
        var a = (0.16 + 0.55 * tw) * (0.35 + 0.55 * m.d);
        var mx = m.x + par.x * m.par, my = m.y + par.y * m.par * 0.5;
        ctx.fillStyle = 'rgba(225,250,255,' + (a * 0.85).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(mx, my, m.r * (0.7 + 0.5 * tw), 0, 6.2832); ctx.fill();
        ctx.fillStyle = 'rgba(140,225,250,' + (a * 0.22).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(mx, my, m.r * (2.4 + m.d * 2.2), 0, 6.2832); ctx.fill();
      }
      ctx.restore();
    }

    /* ---------- 포인터 패럴랙스 ---------- */
    var par = { tx: 0, ty: 0, x: 0, y: 0 };
    window.addEventListener('pointermove', function (e) {
      par.tx = ((e.clientX || W / 2) / W - 0.5) * 2; par.ty = ((e.clientY || H / 2) / H - 0.5) * 2;
    }, { passive: true });

    /* ---------- 상어 상태 (v36: 가감속 곡선 유영 · 진입→선회→돌진→충격 반동→잠수 후퇴 + 기포 궤적) ---------- */
    var shark = { on: false, a: 0, x: 0, yOff: 0, vx: 0, vy: 0, dir: 1, phase: 0, lunge: null, jaw: 0, tilt: 0, ready: false, turn: null, trail: [], trailAt: 0, mode: 'idle' };
    function seaRect() {
      var ar = app.getBoundingClientRect();
      return { x: ar.left + monitorEl.offsetLeft, y: ar.top + monitorEl.offsetTop, w: monitorEl.offsetWidth, h: monitorEl.offsetHeight };
    }
    function sharkLen() { return (baseW() || 300) * 1.56; }
    function baseW() { return monitorEl.offsetWidth || 300; }
    function sharkEnter() {
      if (shark.on) return;
      var r = seaRect();
      shark.on = true; shark.a = 0; shark.ready = true;
      shark.x = r.x + r.w * 0.5 - 0.35 * r.w; shark.dir = 1; shark.phase = 0; shark.jaw = 0; shark.lunge = null;
      shark.vx = 0; shark.vy = 0; shark.yOff = 0; shark.tilt = 0; shark.turn = null; shark.trail = []; shark.trailAt = 0; shark.mode = 'prowl';
    }
    function sharkExit() { shark.on = false; shark.a = 0; shark.lunge = null; shark.jaw = 0; shark.ready = false; shark.vx = 0; shark.vy = 0; shark.yOff = 0; shark.tilt = 0; shark.turn = null; shark.trail = []; shark.mode = 'idle'; }
    function sharkLunge(side, leadMs, power) {
      if (!shark.on) sharkEnter();
      var now = performance.now();
      var lead = Math.max(160, leadMs || 400);
      /* 출발 위치를 현재 유영 위치로 고정 + 약간 반대쪽으로 '움츠렸다가' 돌진하도록 시작점 저장 */
      shark.lunge = { side: side, t0: now, lead: lead, tHit: now + lead, power: power || 1, startX: shark.x, startY: shark.yOff, startDir: shark.dir };
      shark.turn = null;
      shark.mode = 'lunge';
    }
    function easeInOutCubic(u) { return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; }
    function easeInCubic(u) { return u * u * u; }
    function easeOutCubic(u) { return 1 - Math.pow(1 - u, 3); }
    function updateShark(now, dt) {
      if (!shark.on) return;
      var r = seaRect();
      var len = sharkLen();
      var f = dt / 16.667;
      /* 방어 — 어떤 경우에도 좌표가 NaN 이 되면 안 된다(그리기 예외 → 캔버스 누수 방지) */
      if (!isFinite(shark.x)) shark.x = r.x + r.w * 0.5;
      if (!isFinite(shark.yOff)) shark.yOff = 0;
      if (!isFinite(shark.vx)) shark.vx = 0;
      if (!isFinite(shark.jaw)) shark.jaw = 0;
      if (!isFinite(shark.tilt)) shark.tilt = 0;
      if (!isFinite(shark.phase)) shark.phase = 0;
      shark.a += (1 - shark.a) * Math.min(1, dt / 420);
      if (!isFinite(shark.a)) shark.a = 0;
      if (shark.lunge) {
        var lg = shark.lunge;
        var sideDir = lg.side === 'left' ? 1 : -1;
        var xStart = lg.side === 'left' ? (r.x - len * 0.62) : (r.x + r.w + len * 0.62);
        var xHit = lg.side === 'left' ? (r.x - len * 0.50 + 18) : (r.x + r.w + len * 0.50 - 18);
        var p = (now - lg.t0) / lg.lead;
        var sway = Math.sin(Math.min(1, Math.max(0, p)) * Math.PI);
        if (p < 0.40) {
          /* ① 진입 — 살짝 뒤로 움츠렸다가(반동) 부드럽게 가속해 시작점으로. 꼬리 흔들림 빠르게 */
          var u = Math.max(0, Math.min(1, p / 0.40));
          var wind = Math.sin(Math.min(1, u / 0.30) * Math.PI) * (1 - u);     /* 앞 30% 구간에서 뒤로 살짝 */
          var e = easeInOutCubic(u);
          shark.x = lg.startX + (xStart - lg.startX) * e - sideDir * len * 0.10 * wind;
          shark.yOff = lg.startY * (1 - e) - r.h * 0.03 * wind;
          shark.tilt = -sideDir * 0.05 * wind + sideDir * 0.06 * e;
          shark.jaw = Math.max(0, shark.jaw - 0.08 * f);
          shark.phase += dt * 0.0065;
        } else if (p < 1) {
          /* ② 돌진 — 점점 가속(가속도 곡선) + 아래로 파고들었다가 솟구치는 궤적, 아가리 활짝 */
          var c2 = Math.max(0, Math.min(1, (p - 0.40) / 0.60));
          var e2 = c2 < 0.5 ? 2 * c2 * c2 : 1 - Math.pow(-2 * c2 + 2, 2) / 2;   /* easeInOutQuad 사다리꼴 */
          var e3 = e2 * 0.55 + easeInCubic(c2) * 0.45;                           /* 후반 가속 강조 */
          shark.x = xStart + (xHit - xStart) * e3;
          shark.yOff = lg.startY * (1 - e2) + Math.sin(c2 * Math.PI) * r.h * 0.055;
          shark.tilt = sideDir * (0.05 + 0.13 * c2);
          shark.jaw = Math.max(0, Math.min(1, shark.jaw + (c2 - 0.30) / 0.42 * 0.22 * f + (c2 > 0.30 ? 0.02 : -0.05)));
          shark.phase += dt * 0.0095;
        } else {
          /* ③ 충격 → 반동 → 물러나며 잠수, 아가리 닫고 페이드아웃 */
          var q = Math.max(0, Math.min(1, (now - lg.tHit) / (lg.power >= 3 ? 560 : 430)));
          var hold = q < 0.14;
          if (hold) { shark.x = xHit; shark.jaw = 1; shark.tilt = sideDir * 0.16; }
          else {
            var q2 = (q - 0.14) / 0.86;
            var back = easeOutCubic(q2);
            var bounce = Math.sin(q2 * Math.PI * 2) * (1 - q2) * len * 0.045;     /* 튕기는 반동 */
            shark.x = xHit - sideDir * (len * 0.40 * back + bounce);
            shark.yOff = Math.sin(q2 * Math.PI * 0.85) * r.h * 0.085;           /* 잠수 하강 */
            shark.tilt = -sideDir * (0.12 * Math.sin(q2 * Math.PI));             /* 고개 숙이며 후퇴 */
            shark.jaw = Math.max(0, 1 - q2 * 2.4);
          }
          shark.phase += dt * 0.0045;
          if (q >= 1) { shark.lunge = null; shark.dir = -sideDir; shark.vx = -sideDir * len * 0.25; shark.turn = null; shark.mode = 'prowl'; shark.jaw = 0; }
        }
        if (shark.lunge) shark.dir = sideDir;
        shark.vy = 0;
      } else {
        /* ④ 서성임 — 가감속 곡선 유영: 속도는 sin 파형으로 부드럽게 오르내리고, 경계에 닿으면 잠수하며 U턴 */
        var left = r.x + r.w * 0.5 - r.w * 0.82, right = r.x + r.w * 0.5 + r.w * 0.82;
        if (shark.turn) {
          var tg = shark.turn;
          var tp = Math.min(1, (now - tg.t0) / tg.dur);
          shark.vx = tg.v0 * Math.cos(tp * Math.PI / 2) * 0.98;
          if (tp >= 0.5 && shark.dir === tg.fromDir) shark.dir = -tg.fromDir;
          shark.yOff = tg.y0 + Math.sin(tp * Math.PI) * r.h * 0.10;   /* 잠수 아크 */
          shark.tilt = -tg.fromDir * Math.sin(tp * Math.PI) * 0.20;   /* 고개 숙여 도는 느낌 */
          shark.phase += dt * 0.0034;
          shark.x += shark.vx * dt / 1000;
          if (tp >= 1) { shark.turn = null; shark.vx = 0; }
        } else {
          var wander = 0.72 + 0.34 * Math.sin(now / 2300 + 0.7);      /* 가감속 곡선 유영 */
          var target = shark.dir * r.w * 0.145 * wander;
          shark.vx += (target - shark.vx) * Math.min(1, dt / 520);
          shark.x += shark.vx * dt / 1000;
          /* 천천히 위아래로 물결치며 유영 */
          var wantY = Math.sin(now / 2600 + 1.2) * r.h * 0.035;
          shark.yOff += (wantY - shark.yOff) * Math.min(1, dt / 900);
          shark.tilt = Math.sin(now / 2100) * 0.045 + shark.vx / (r.w * 1.4) * 0.10;
          shark.phase += dt * (0.0022 + Math.abs(shark.vx) / (r.w * 900));
          /* 경계 근처 → 감속 후 U턴 잠수 */
          var edge = r.w * 0.10;
          if ((shark.dir > 0 && shark.x > right - edge) || (shark.dir < 0 && shark.x < left + edge)) {
            shark.vx *= Math.pow(0.86, f);
            if ((shark.dir > 0 && shark.x >= right) || (shark.dir < 0 && shark.x <= left)) {
              shark.turn = { t0: now, dur: 1050 + Math.random() * 350, fromDir: shark.dir, v0: shark.vx, y0: shark.yOff };
            }
          }
          shark.jaw *= Math.pow(0.88, f);
        }
      }
      /* 유영 궤적 기포(웨이크) — 꽁무니에서 옅은 기포가 흩어짐 */
      if (now - shark.trailAt > (shark.lunge ? 42 : 130)) {
        shark.trailAt = now;
        var cyT = seaRect().y + seaRect().h / 2;
        shark.trail.push({ x: shark.x - shark.dir * len * 0.40, y: cyT + shark.yOff + rnd(-len * 0.05, len * 0.05), r: rnd(1.4, 3.6), age: 0, life: rnd(0.6, 1.25) });
        if (shark.trail.length > 34) shark.trail.shift();
      }
      for (var ti = shark.trail.length - 1; ti >= 0; ti--) {
        var tr = shark.trail[ti];
        tr.age += dt / 1000;
        if (tr.age >= tr.life) { shark.trail.splice(ti, 1); continue; }
        tr.y -= 10 * dt / 1000; tr.x += Math.sin(now / 400 + ti) * 0.4 * f;
      }
    }

    /* ---------- v41 실사 3D 생물 스프라이트 3종 (assets/ · 외부 URL 0) ----------
       · poseidon-turtle-3d.webp / poseidon-jellyfish-3d.webp / poseidon-fish-3d.webp
       · 원본 downloads/*-3d-real.png 의 외곽 순수 검정(#000)만 flood-fill + soft edge + un-premultiply 로 알파 투명 처리
       · 원본은 모두 '오른쪽을 향하는' 자세 → 왼쪽으로 움직일 때 좌우 반전(scale -1)해 거꾸로 헤엄치지 않게 한다 */
    var SPR = {
      turtle: { img: new Image(), ready: false, src: 'assets/poseidon-turtle-3d.webp', aspect: 448 / 900 },
      jelly: { img: new Image(), ready: false, src: 'assets/poseidon-jellyfish-3d.webp', aspect: 691 / 806 },
      fish: { img: new Image(), ready: false, src: 'assets/poseidon-fish-3d.webp', aspect: 595 / 900 }
    };
    (function () {
      for (var k in SPR) {
        (function (S) {
          S.img.onload = function () { S.aspect = (this.naturalHeight || 1) / (this.naturalWidth || 1); S.ready = true; };
          S.img.src = S.src;
        })(SPR[k]);
      }
    })();

    /* ---------- v42 — 생물 부위별 살랑 움직임 (경량 캔버스 슬라이스 변형) ----------
       · 통짜 drawImage 1장 → 가는 스트립/셀 조각으로 나눠 조각마다 미세한 변위를 주는 '연속 변위장' 방식
       · 조각 경계는 서로 맞닿게(0.5px 격자 타일) 그려 이음새 없이 매끄럽게 — 변위는 이웃 조각끼리 연속으로 이어진다
       · 포세이돈(data-machine="poseidon") 배경 캔버스 안에서만 실행 — 다른 머신은 이 코드에 진입하지 않는다 */
    var SEA_SLICES = { turtle: 0, fish: 0, jelly: 0 };   /* 이번 프레임에 그린 조각 수 (검증용) */

    /* 물고기 꼬리: 뒤쪽 절반~꼬리 세로 스트립이 헤엄 박자에 맞춘 사인파로 흔들린다 (머리 쪽 u>0.72 는 안정) */
    function fishStripDy(f, u, tm) {
      if (u >= 0.72) return 0;
      var ramp = Math.pow((0.72 - u) / 0.72, 1.35);                 /* 꼬리 끝(u=0)으로 갈수록 커진다 */
      var om = (f.fear ? 0.0052 : 0.0033) * f.wag;                  /* 놀람 도피 중엔 꼬리도 더 빠르게 */
      return ramp * Math.sin(om * tm - 3.1 * u + f.phase);
    }

    /* ---------- 물고기 그리기 (v41 실사 열대어 + v42 꼬리 스트립 살랑) ---------- */
    function drawFish(f, now) {
      var S = SPR.fish; if (!S.ready) return;
      var L = LAYERS[f.layer];
      var px = par.x * L.par, py = par.y * L.par * 0.45;
      var t = now - t0;
      var y = f.y + Math.sin(t * 0.0006 * f.bobF + f.phase) * f.bobA + py;
      var x = f.x + px;
      var w = f.size * (f.fear ? 1.16 : 1.24);            /* 몸통이 높은 실사 열대어 — 기존 무리 크기감 유지 */
      var h = w * S.aspect;
      var wag = Math.sin(t * (f.fear ? 0.0048 : 0.0032) * f.wag + f.phase);
      ctx.save();
      ctx.translate(x, y);
      if (f.fear) {
        ctx.rotate(Math.atan2(f.fvy, f.fvx));
        if (f.fvx < 0) ctx.scale(1, -1);                   /* 왼쪽으로 도망칠 때 상하 반전 — 바로 선 자세 */
      } else {
        ctx.scale(f.dir, 1);                               /* dir=-1 → 좌우 반전(왼쪽을 향한 채 왼쪽으로 유영) */
      }
      ctx.globalAlpha = L.alpha * (f.inA == null ? 1 : f.inA);
      var nS = f.layer === 2 ? 8 : (f.layer === 1 ? 5 : 1);   /* 원경 작은 물고기는 통짜(성능) */
      if (nS <= 1) {
        ctx.rotate(wag * (f.fear ? 0.10 : 0.055));
        ctx.drawImage(S.img, -w * 0.5, -h * 0.5, w, h);
      } else {
        ctx.rotate(wag * (f.fear ? 0.040 : 0.020));         /* 머리 쪽 안정 — 온몸 회전은 아주 작게 */
        var SWf = S.img.naturalWidth || 560, SHf = S.img.naturalHeight || 370;
        var ampF = h * (f.fear ? 0.100 : 0.068);            /* 꼬리 끝 세로 진폭 (몸 높이의 ~7%, 살짝) */
        for (var i = 0; i < nS; i++) {
          var u0 = i / nS, u1 = (i + 1) / nS, uc = (u0 + u1) * 0.5;
          var xa = -w * 0.5 + Math.round(u0 * w * 2) / 2, xb = -w * 0.5 + Math.round(u1 * w * 2) / 2;
          var dyF = ampF * fishStripDy(f, uc, t);
          ctx.drawImage(S.img, u0 * SWf, 0, (u1 - u0) * SWf, SHf, xa, -h * 0.5 + dyF, xb - xa, h);
        }
        SEA_SLICES.fish += nS;
      }
      ctx.restore();
    }

    /* 바다거북 다리: 등껍질·머리(상단)는 고정, 앞지느러미(팔)·뒷지느러미(다리)가 어깨/엉덩이를 축으로 느리게 노젓는다
       · 셀(열×밴드)마다 '축 회전' 변위( dx=−θ·(y−py), dy=θ·(x−px) )를 코사인 종 모양 가중치로 부드럽게 준다 */
    var TURTLE_PADDLES = [
      /* cu·wu = 가로 영역(정규화 0~1) · pu·pv = 회전 축(어깨/엉덩이) · v0 = 축 높이(이 위는 고정) · ax = 회전 폭(rad) */
      { cu: 0.515, wu: 0.195, pu: 0.630, pv: 0.500, v0: 0.48, ax: 0.075, om: 1.15, ph: 0.00 },   /* 앞지느러미(몸통 쪽 큰 팔) */
      { cu: 0.755, wu: 0.125, pu: 0.735, pv: 0.460, v0: 0.44, ax: 0.068, om: 1.15, ph: 0.55 },   /* 앞지느러미(오른쪽 팔) */
      { cu: 0.090, wu: 0.110, pu: 0.160, pv: 0.440, v0: 0.42, ax: 0.070, om: 0.86, ph: 1.25 },   /* 뒷지느러미(왼쪽 다리) */
      { cu: 0.245, wu: 0.062, pu: 0.240, pv: 0.480, v0: 0.46, ax: 0.055, om: 0.86, ph: 2.05 }    /* 뒷지느러미(안쪽 다리) */
    ];
    function turtleCellDisp(u, v, ts, tr, w, h) {
      var X = (u - 0.5) * w, Y = (v - 0.5) * h, dx = 0, dy = 0;
      for (var i = 0; i < TURTLE_PADDLES.length; i++) {
        var F = TURTLE_PADDLES[i];
        if (v <= F.v0) continue;
        var du = Math.abs(u - F.cu); if (du >= F.wu) continue;
        var bu = 0.5 + 0.5 * Math.cos(Math.PI * du / F.wu);       /* 가로: 종 모양(가장자리에서 0) */
        var bv = (v - F.v0) / (0.98 - F.v0); if (bv > 1) bv = 1;
        var k = bu * bv * bv * (3 - 2 * bv);                       /* 세로: 축에서 아래(지느러미 끝)로 갈수록 커진다 */
        var th = F.ax * Math.sin(ts * F.om * tr.paddle + tr.phase + F.ph);
        dx += -th * (Y - (F.pv - 0.5) * h) * k;
        dy += th * (X - (F.pu - 0.5) * w) * k;
      }
      return { x: dx, y: dy };
    }

    /* ---------- 바다거북 그리기 (v41 실사 3D + v42 팔·다리 셀 슬라이스 노젓기) ---------- */
    function drawTurtle(tr, now, dt) {
      var S = SPR.turtle; if (!S.ready) return;
      var t = (now - t0) / 1000;
      var px = par.x * tr.par, py = par.y * tr.par * 0.4;
      var x = tr.x + px, y = tr.y + py;
      var w = tr.size * 1.5, h = w * S.aspect;
      var flip = tr.dir < 0 ? -1 : 1;
      var alpha = tr.alpha * (tr.inA == null ? 1 : tr.inA);
      var pad = Math.sin(t * 1.5 * tr.paddle + tr.phase);      /* 앞지느러미 노젓는 리듬 */
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(tr.tilt + (tr.fear ? 0 : Math.sin(t * 0.42 * tr.bobF + tr.phase) * 0.045));
      ctx.scale(flip * (1 + pad * 0.012), 1 - pad * 0.010);   /* 아주 미세한 노젓기 스케일 호흡 */
      ctx.globalAlpha = alpha;
      /* 몸 뒤 은은한 잔물결 후광 */
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      var hg = ctx.createRadialGradient(0, 0, 0, 0, 0, w * 0.62);
      hg.addColorStop(0, 'rgba(94,208,230,.13)'); hg.addColorStop(0.55, 'rgba(60,170,210,.05)'); hg.addColorStop(1, 'rgba(40,140,200,0)');
      ctx.fillStyle = hg; ctx.beginPath(); ctx.ellipse(0, 0, w * 0.62, h * 0.82, 0, 0, 6.2832); ctx.fill();
      ctx.restore();
      /* 등껍질·머리 윗면(고정) 1장 + 아래 절반은 열×밴드 셀로 나눠 지느러미만 부드럽게 노젓는다 */
      var SWt = S.img.naturalWidth || 560, SHt = S.img.naturalHeight || 279;
      var V0t = 0.40;
      var splitY = Math.round(h * V0t * 2) / 2, srcSplitY = Math.round(SHt * V0t);
      ctx.drawImage(S.img, 0, 0, SWt, srcSplitY, -w * 0.5, -h * 0.5, w, splitY);
      var near = tr.par > 10 || tr.size > 90;
      var nC = near ? 12 : 6, nB = near ? 3 : 2;
      for (var c = 0; c < nC; c++) {
        var u0 = c / nC, u1 = (c + 1) / nC, uc = (u0 + u1) * 0.5;
        var xa = -w * 0.5 + Math.round(u0 * w * 2) / 2, xb = -w * 0.5 + Math.round(u1 * w * 2) / 2;
        for (var b = 0; b < nB; b++) {
          var v0 = V0t + (1 - V0t) * b / nB, v1 = V0t + (1 - V0t) * (b + 1) / nB, vc = (v0 + v1) * 0.5;
          var d = turtleCellDisp(uc, vc, t, tr, w, h);
          var ya = -h * 0.5 + Math.round(v0 * h * 2) / 2, yb = -h * 0.5 + Math.round(v1 * h * 2) / 2;
          var sya = srcSplitY + (SHt - srcSplitY) * b / nB, syb = srcSplitY + (SHt - srcSplitY) * (b + 1) / nB;
          /* 오른쪽·아래로 0.6px 살짝 겹쳐 이웃 셀 변위 차로 생길 수 있는 실금을 덮는다(불투명 몸통이라 겹침 티 0) */
          ctx.drawImage(S.img, u0 * SWt, sya, (u1 - u0) * SWt, syb - sya, xa + d.x, ya + d.y, xb - xa + 0.6, yb - ya + 0.6);
        }
      }
      SEA_SLICES.turtle += nC * nB + 1;
      ctx.restore();
    }

    /* 발광 해파리 전용 오프스크린 캔버스 — 촉수 행 스트립을 source-over 로 이어 붙인 뒤 메인 캔버스에 'lighter' 로 한 번에 합성
       (가산 합성 위에서 조각이 겹치면 밝은 줄이 생기므로, 조각은 오프스크린에서 맞닿게 그리고 마지막에 한 번만 더한다) */
    var JELLY_TMP = (function () {
      var c = document.createElement('canvas'); c.width = 256; c.height = 256;
      return { cv: c, ctx: c.getContext('2d'), half: 128 };
    })();
    /* 촉수 웨이브: 아래로 갈수록 진폭이 커지고 위상이 늦어진다 */
    function jellyTentDx(j, v, w, ts) {
      var V0 = 0.34;
      if (v <= V0) return 0;
      var rv = Math.pow((v - V0) / (1 - V0), 1.25);
      return w * 0.052 * rv * Math.sin(1.45 * ts - 2.6 * v + j.phase * 0.6);
    }

    /* ---------- 발광 해파리 그리기 (v41 실사 3D + v42 우산 수축·이완 + 촉수 가로 스트립 웨이브) ---------- */
    function drawJelly(j, now, dt) {
      var S = SPR.jelly; if (!S.ready) return;
      var t = (now - t0) / 1000;
      var px = par.x * j.par, py = par.y * j.par * 0.4;
      var x = j.x + px, y = j.y + py;
      var s = j.size;
      var c = 0.5 + 0.5 * Math.sin(j.phase);                 /* 0 이완 ~ 1 수축 */
      var k = (c - 0.5) * 2;                                 /* -1 .. 1 */
      var w = s * 2.35, h = w * S.aspect;
      var alpha = j.alpha * (j.inA == null ? 1 : j.inA);
      if (alpha <= 0.004) return;
      var SWj = S.img.naturalWidth || 560, SHj = S.img.naturalHeight || 480;
      var V0j = 0.34;                                        /* 이 위 = 우산(몸통) · 아래 = 촉수(다리) */
      var nR = s > 32 ? 5 : 3;
      var tc = JELLY_TMP.ctx, hf = JELLY_TMP.half;
      tc.setTransform(1, 0, 0, 1, 0, 0);
      tc.clearRect(0, 0, 256, 256);
      tc.save();
      tc.translate(hf, hf);
      var splitY = Math.round(h * V0j * 2) / 2, srcSplitY = Math.round(SHj * V0j);
      tc.drawImage(S.img, 0, 0, SWj, srcSplitY, -w * 0.5, -h * 0.5, w, splitY);   /* 우산(고정부) — 호흡은 바깥 스케일 */
      for (var r = 0; r < nR; r++) {
        var v0 = V0j + (1 - V0j) * r / nR, v1 = V0j + (1 - V0j) * (r + 1) / nR, vc = (v0 + v1) * 0.5;
        var ya = -h * 0.5 + Math.round(v0 * h * 2) / 2, yb = -h * 0.5 + Math.round(v1 * h * 2) / 2;
        var sya = srcSplitY + (SHj - srcSplitY) * r / nR, syb = srcSplitY + (SHj - srcSplitY) * (r + 1) / nR;
        var dxJ = jellyTentDx(j, vc, w, t);
        tc.drawImage(S.img, 0, sya, SWj, syb - sya, -w * 0.5 + dxJ, ya, w, yb - ya);
      }
      tc.restore();
      SEA_SLICES.jelly += nR + 1;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';              /* 검정 위 발광을 그대로 더하는 방식 — 심해에서 은은하게 빛난다 */
      ctx.translate(x, y + Math.sin(j.phase) * s * 0.08);    /* 살짝 위아래로 둥실 */
      ctx.rotate(Math.sin(t * 0.32 + j.phase * 0.5) * 0.09 + (j.drift || 0) * 0.012);
      ctx.scale(1 - 0.055 * k, 1 + 0.045 * k);               /* 우산 수축(가로 ↓ 세로 ↑) · 이완(가로 ↑ 세로 ↓) 호흡 */
      ctx.globalAlpha = Math.min(1, alpha * 1.06);
      ctx.drawImage(JELLY_TMP.cv, -hf, -hf);
      ctx.restore();
    }

    /* ---------- 수면 빛줄기(god rays) + 카우스틱 + 수면 굴절 오버레이 ---------- */
    function drawGodRays(now) {
      var t = (now - t0) / 1000;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      var Hr = Math.min(H * 0.80, 780);
      var rm = REDUCED ? 0.55 : 1;
      /* 빛줄기 9개 — 가장자리가 부드러운 3겹(넓은 확산 → 중간 → 밝은 심)
         v36: 그라데이션 3개를 한 번만 만들어 두고 줄기마다 globalAlpha 로만 밝기를 준다(모바일 프레임 부담↓) */
      var rayGs = [null, null, null];
      for (var ly = 0; ly < 3; ly++) {
        var ak = ly === 0 ? 0.45 : (ly === 1 ? 0.78 : 1.25);
        var gr = ctx.createLinearGradient(0, 0, 0, Hr);
        gr.addColorStop(0, rgba([204, 250, 255], 0.10 * ak));
        gr.addColorStop(0.42, rgba([140, 232, 248], 0.052 * ak));
        gr.addColorStop(1, rgba([96, 204, 232], 0));
        rayGs[ly] = gr;
      }
      for (var i = 0; i < 9; i++) {
        var bx = W * (-0.02 + i * 0.125) + Math.sin(t * 0.11 + i * 1.7) * W * 0.04;
        var wTop = W * (0.022 + 0.026 * hash(i * 3.1 + 1));
        var sway = Math.sin(t * 0.09 + i * 2.3) * W * 0.11;
        var a = (0.062 + 0.040 * Math.sin(t * 0.27 + i * 1.3)) * rm;
        if (a < 0.012) a = 0.012;
        ctx.globalAlpha = Math.min(1, a / 0.10);
        for (var ly2 = 0; ly2 < 3; ly2++) {
          var wk = ly2 === 0 ? 2.1 : (ly2 === 1 ? 1.05 : 0.44);
          var wt = wTop * wk;
          ctx.fillStyle = rayGs[ly2];
          ctx.beginPath(); ctx.moveTo(bx - wt, -10); ctx.lineTo(bx + wt, -10);
          ctx.lineTo(bx + wt * 3.6 + sway, Hr); ctx.lineTo(bx - wt * 3.6 + sway, Hr);
          ctx.closePath(); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      /* 수면 굴절 광대 — 천천히 흐르는 넓은 물빛 띠 (배경 물 일렁임) */
      for (var b = 0; b < 4; b++) {
        var by = H * (0.2 + b * 0.16) + Math.sin(t * 0.18 + b * 1.4) * H * 0.02;
        var bxc = (W * (0.3 + b * 0.18)) + Math.sin(t * 0.16 + b * 2.1) * W * 0.12;
        var bw = W * (0.34 + 0.08 * hash(b * 2.7));
        var ba = 0.028 + 0.018 * Math.sin(t * 0.4 + b * 1.9);
        var bg2 = ctx.createLinearGradient(0, by - 26, 0, by + 26);
        bg2.addColorStop(0, rgba([120, 220, 245], 0));
        bg2.addColorStop(0.5, rgba([150, 235, 252], ba * rm));
        bg2.addColorStop(1, rgba([120, 220, 245], 0));
        ctx.fillStyle = bg2;
        ctx.beginPath(); ctx.ellipse(bxc, by, bw, 22, Math.sin(t * 0.1 + b) * 0.06, 0, 6.2832); ctx.fill();
      }
      /* 수면 카우스틱 잔결 — 상단 0~120px 부근 흔들리는 밝은 물결선 */
      ctx.lineCap = 'round';
      for (var k = 0; k < 9; k++) {
        var y0 = 8 + k * 12 + Math.sin(t * 0.4 + k) * 3;
        var ck = 0.068 + 0.05 * (0.5 + 0.5 * Math.sin(t * 0.55 + k * 1.4));
        ctx.beginPath();
        for (var x = -20; x <= W + 20; x += 18) {
          var yy = y0 + Math.sin(x * 0.030 + t * (0.7 + k * 0.12) + k * 1.9) * 5.5 + Math.sin(x * 0.012 - t * 0.5 + k) * 4;
          if (x === -20) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
        }
        ctx.strokeStyle = rgba([218, 251, 255], ck * rm);
        ctx.lineWidth = 2.3; ctx.stroke();
        ctx.strokeStyle = rgba([190, 246, 255], ck * 0.7 * rm);
        ctx.lineWidth = 5.5; ctx.stroke();
      }
      ctx.restore();
    }
    /* 심해 안개 — 레이어 사이를 부드럽게 블렌딩 */
    function drawFogBand(now, cx, cy, rx, ry, alpha) {
      var t = (now - t0) / 1000;
      var gx = cx + Math.sin(t * 0.07) * W * 0.10;
      var g = ctx.createRadialGradient(gx, cy, 0, gx, cy, Math.max(rx, ry));
      g.addColorStop(0, rgba([18, 74, 104], alpha));
      g.addColorStop(0.55, rgba([10, 52, 82], alpha * 0.5));
      g.addColorStop(1, rgba([6, 34, 60], 0));
      ctx.save(); ctx.translate(gx, cy); ctx.scale(1, ry / Math.max(rx, ry)); ctx.translate(-gx, -cy);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(gx, cy, Math.max(rx, ry), 0, 6.2832); ctx.fill();
      ctx.restore();
    }
    function drawBubbles(now, dt) {
      ctx.save();
      for (var i = 0; i < bubbles.length; i++) {
        var b = bubbles[i];
        if (!REDUCED) b.y -= b.sp * dt / 1000;
        if (b.y < -12) { b.y = H + 12; b.x = Math.random() * W; }
        var bx = b.x + Math.sin((now - t0) / 900 + b.ph) * b.wob + par.x * 10;
        ctx.beginPath(); ctx.arc(bx, b.y, b.r, 0, 6.2832);
        ctx.strokeStyle = rgba([186, 240, 255], 0.30); ctx.lineWidth = 1; ctx.stroke();
        ctx.beginPath(); ctx.arc(bx - b.r * 0.32, b.y - b.r * 0.32, Math.max(0.5, b.r * 0.28), 0, 6.2832);
        ctx.fillStyle = rgba([230, 250, 255], 0.55); ctx.fill();
      }
      ctx.restore();
    }

    function updateCreatures(now, dt) {
      var i, c;
      if (REDUCED) dt = 0;
      for (i = 0; i < fish.length; i++) {
        c = fish[i];
        if (moveFlee(c, now, dt, 80)) {
          if (Math.random() < 0.30) spawnFleeBubble(c.x - (c.fvx >= 0 ? 1 : -1) * c.size * 0.4, c.y, c.fvx, c.fvy, false);
        } else if (!c.away) {
          c.x += c.dir * c.speed * dt / 1000;
          if (c.x > W + 70) c.x = -70; else if (c.x < -70) c.x = W + 70;
          c.y += (c.homeY - c.y) * Math.min(1, dt / 700);
        }
        if (c.inA < 1) c.inA = Math.min(1, c.inA + dt / 650);
      }
      for (i = 0; i < turtles.length; i++) {
        c = turtles[i];
        if (moveFlee(c, now, dt, 140)) {
          if (Math.random() < 0.35) spawnFleeBubble(c.x - c.dir * c.size * 0.5, c.y, c.fvx, c.fvy, true);
          c.tilt += ((c.fvy >= 0 ? 0.28 : -0.28) - c.tilt) * Math.min(1, dt / 220);
        } else if (!c.away) {
          c.x += c.dir * c.speed * dt / 1000;
          if (c.x > W + 130) c.x = -130; else if (c.x < -130) c.x = W + 130;
          var wantY = c.homeY + Math.sin((now - t0) / 1000 * c.bobF + c.phase) * c.bobA;
          c.y += (wantY - c.y) * Math.min(1, dt / 600);
          c.tilt += (0 - c.tilt) * Math.min(1, dt / 500);
        }
        if (c.inA < 1) c.inA = Math.min(1, c.inA + dt / 900);
      }
      for (i = 0; i < jellies.length; i++) {
        c = jellies[i];
        if (moveFlee(c, now, dt, 110)) {
          if (Math.random() < 0.30) spawnFleeBubble(c.x, c.y + c.size * 0.4, c.fvx, c.fvy, false);
        } else if (!c.away) {
          /* 우산 수축(밪날) 리듬으로 위로 상승 + 좌우 미세 표류 */
          var ctr = Math.max(0, Math.cos(c.phase));
          c.phase += dt / 1000 * (1.05 + 0.45 * c.pulse + (c.fear ? 2.2 : 0));
          c.y -= c.rise * (0.45 + 0.85 * ctr) * dt / 1000;
          c.x += (c.drift + Math.sin((now - t0) / 1000 * 0.25 + c.phase * 0.2) * 5) * dt / 1000;
          if (c.y < -c.size * 3.4) { c.y = H + c.size * 3; c.x = rnd(0.04, 0.96) * W; }
          if (c.x < -40) c.x = W + 40; else if (c.x > W + 40) c.x = -40;
        }
        if (c.inA < 1) c.inA = Math.min(1, c.inA + dt / 900);
      }
    }

    function drawSharkWake(now, r, cy) {
      if (!shark.on || !shark.trail.length) return;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < shark.trail.length; i++) {
        var b = shark.trail[i];
        var lt = 1 - b.age / b.life;
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r * (0.8 + 0.5 * (1 - lt)), 0, 6.2832);
        ctx.strokeStyle = 'rgba(186,240,255,' + (0.30 * lt * shark.a).toFixed(3) + ')'; ctx.lineWidth = 1; ctx.stroke();
        ctx.fillStyle = 'rgba(230,250,255,' + (0.24 * lt * shark.a).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(b.x - b.r * 0.3, b.y - b.r * 0.3, Math.max(0.4, b.r * 0.3), 0, 6.2832); ctx.fill();
      }
      ctx.restore();
    }

    function frame(now) {
      raf = 0;
      try {
        if (document.hidden) { last = now; raf = requestAnimationFrame(frame); return; }
        var dt = last ? Math.min(50, now - last) : 16.7; last = now;
        if (W !== window.innerWidth || H !== window.innerHeight) { resize(); initFish(); initTurtles(); initJellies(); initBubbles(); initMotes(); }
        par.x += (par.tx - par.x) * Math.min(1, dt / 180); par.y += (par.ty - par.y) * Math.min(1, dt / 180);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        SEA_SLICES.turtle = 0; SEA_SLICES.fish = 0; SEA_SLICES.jelly = 0;   /* v42 — 이번 프레임 조각 수 리셋 */
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
        /* 배경 물 자체가 살짝 유영하듯 일렁임(느린 scale·pan·rotate) — 캔버스 고정 레이어라 릴판 좌표 무영향 */
        drawWater(now);
        updateCreatures(now, dt);

        /* 원경 물고기 + 원경 안개 */
        var i;
        for (i = 0; i < fish.length; i++) if (fish[i].layer === 0 && !fish[i].away) drawFish(fish[i], now);
        drawFogBand(now, W * 0.28, H * 0.34, W * 0.72, H * 0.20, 0.26);
        /* 중경 물고기 */
        for (i = 0; i < fish.length; i++) if (fish[i].layer === 1 && !fish[i].away) drawFish(fish[i], now);
        /* v36 — 발광 해파리(뒤쪽 3마리) */
        for (i = 0; i < 3; i++) if (jellies[i] && !jellies[i].away) drawJelly(jellies[i], now, dt);
        /* v36 — 바다거북 원경·중경 */
        for (i = 0; i < turtles.length; i++) if (turtles[i].par <= 10 && !turtles[i].away) drawTurtle(turtles[i], now, dt);
        drawFogBand(now, W * 0.74, H * 0.66, W * 0.80, H * 0.22, 0.22);
        /* 배경 상어 — 릴판 뒤 심해 */
        if (shark.on) {
          updateShark(now, dt);
          var r = seaRect();
          var len = sharkLen();
          var cy = r.y + r.h / 2 + shark.yOff;
          var sa = shark.a * (0.86 + 0.14 * shark.jaw);
          poseidonSharkSpriteDraw(ctx, shark.x, cy, len, shark.dir, { bend: 0.105, phase: shark.phase, jaw: shark.jaw, alpha: 0.97 * sa, bright: 0.5 + 0.3 * shark.jaw, tilt: shark.tilt });
          drawSharkWake(now, r, cy);
          /* 심해 속에서도 윤곽이 보이도록 은은한 생물 발광 후광 */
          ctx.save(); ctx.globalCompositeOperation = 'lighter';
          for (var gi = 0; gi < 5; gi++) {
            var gx2 = shark.x + shark.dir * len * (-0.30 + gi * 0.16);
            var gr2 = len * (0.11 + 0.03 * (gi % 2));
            var gg = ctx.createRadialGradient(gx2, cy, 0, gx2, cy, gr2);
            gg.addColorStop(0, 'rgba(96,214,246,' + (0.13 * shark.a).toFixed(3) + ')');
            gg.addColorStop(1, 'rgba(60,170,230,0)');
            ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(gx2, cy, gr2, 0, 6.2832); ctx.fill();
          }
          ctx.restore();
          /* 눈빛 — 3D 스프라이트 실사 눈 위치(몸통 앞쪽 상단) */
          var ex = shark.x + shark.dir * len * 0.302, ey = cy - len * 0.092;
          ctx.save(); ctx.globalCompositeOperation = 'lighter';
          var egR = len * (0.075 + 0.06 * shark.jaw);
          var eg = ctx.createRadialGradient(ex, ey, 0, ex, ey, egR);
          eg.addColorStop(0, shark.jaw > 0.2 ? 'rgba(255,244,205,.98)' : 'rgba(196,250,255,.95)');
          eg.addColorStop(0.38, shark.jaw > 0.2 ? 'rgba(255,180,70,.5)' : 'rgba(110,230,255,.42)');
          eg.addColorStop(1, 'rgba(60,180,240,0)');
          ctx.fillStyle = eg; ctx.beginPath(); ctx.arc(ex, ey, egR, 0, 6.2832); ctx.fill();
          ctx.restore();
        }
        /* 근경 물고기 */
        for (i = 0; i < fish.length; i++) if (fish[i].layer === 2 && !fish[i].away) drawFish(fish[i], now);
        /* v36 — 바다거북 근경 + 발광 해파리(앞쪽 3마리) */
        for (i = 0; i < turtles.length; i++) if (turtles[i].par > 10 && !turtles[i].away) drawTurtle(turtles[i], now, dt);
        for (i = 3; i < jellies.length; i++) if (jellies[i] && !jellies[i].away) drawJelly(jellies[i], now, dt);
        /* 물세포(플랑크톤·빛 알갱이) — 천천히 떠다니며 반짝 */
        drawMotes(now, dt);
        /* 기포 */
        drawBubbles(now, dt);
        drawFleeBubbles(dt);
        /* 상단 수면 빛줄기 + 카우스틱 + 굴절 광대 */
        drawGodRays(now);
      } catch (e) {
        /* 배경 루프는 어떤 오류에도 멈추지 않는다 — 오류로 프레임이 중단돼도 캔버스 상태(save 스택·합성 모드)가 새지 않게 초기화 */
        try { cv.width = cv.width; } catch (e0) {}
      }
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);

    function status() {
      var counts = [0, 0, 0], fleeing = 0, awayN = 0, i;
      for (i = 0; i < fish.length; i++) { counts[fish[i].layer]++; if (fish[i].fear) fleeing++; if (fish[i].away) awayN++; }
      for (i = 0; i < turtles.length; i++) { if (turtles[i].fear) fleeing++; if (turtles[i].away) awayN++; }
      for (i = 0; i < jellies.length; i++) { if (jellies[i].fear) fleeing++; if (jellies[i].away) awayN++; }
      return {
        enabled: true, canvas: { cls: cv.className, w: cv.width, h: cv.height, z: getComputedStyle(cv).zIndex, display: getComputedStyle(cv).display },
        fish: { far: counts[0], mid: counts[1], near: counts[2], total: fish.length, sample: fish.length ? { x: +fish[0].x.toFixed(1), y: +fish[0].y.toFixed(1), size: +fish[0].size.toFixed(1), speed: +fish[0].speed.toFixed(1) } : null },
        turtles: { n: turtles.length, sizes: turtles.map(function (t) { return Math.round(t.size); }), sample: turtles.length ? { x: +turtles[0].x.toFixed(1), y: +turtles[0].y.toFixed(1), dir: turtles[0].dir, phase: +turtles[0].phase.toFixed(2) } : null },
        jellies: { n: jellies.length, hues: jellies.map(function (j) { return j.hue; }), sample: jellies.length ? { x: +jellies[0].x.toFixed(1), y: +jellies[0].y.toFixed(1), size: Math.round(jellies[0].size), phase: +jellies[0].phase.toFixed(2) } : null },
        fear: { count: fear.count, power: fear.lastPower, lastAt: Math.round(fear.lastAt), x: Math.round(fear.lastX), y: Math.round(fear.lastY), fleeing: fleeing, away: awayN, active: performance.now() < fear.until, bubbles: fleeBubbles.length },
        bubbles: bubbles.length, motes: motes.length, rays: 9, fogBands: 2, waterReady: waterReady, parts: { turtle: SEA_SLICES.turtle, fish: SEA_SLICES.fish, jelly: SEA_SLICES.jelly, enabled: true }, sprites: { turtle3d: SPR.turtle.ready, jelly3d: SPR.jelly.ready, fish3d: SPR.fish.ready, turtleSrc: SPR.turtle.src, jellySrc: SPR.jelly.src, fishSrc: SPR.fish.src, turtleAspect: +SPR.turtle.aspect.toFixed(3), jellyAspect: +SPR.jelly.aspect.toFixed(3), fishAspect: +SPR.fish.aspect.toFixed(3) },
        shark: { on: shark.on, alpha: +shark.a.toFixed(3), x: Math.round(shark.x), dir: shark.dir, jaw: +shark.jaw.toFixed(2), lunge: shark.lunge ? { side: shark.lunge.side, tHitIn: Math.round(shark.lunge.tHit - performance.now()) } : null, len: Math.round(sharkLen()), sprite3d: poseidonSharkReady, spriteSrc: 'icons-poseidon/shark-3d.webp', mode: shark.mode, vx: Math.round(shark.vx), yOff: Math.round(shark.yOff), tilt: +shark.tilt.toFixed(3), turning: !!shark.turn, trail: shark.trail.length, glowBaked: !!poseidonSharkGlowCv },
        par: { x: +par.x.toFixed(2), y: +par.y.toFixed(2) }
      };
    }
    return { sharkEnter: sharkEnter, sharkLunge: sharkLunge, sharkExit: sharkExit, scare: scare, status: status };
  })();

  /* ============================================================
     v34 — 2호기 포세이돈 전용: 3D 영화 볼류메트릭 번개 + 릴판 강진동 + 테두리 지지직 잔상
     · html[data-machine="poseidon"](?theme=poseidon) 전용 — 1호기 적토마 · 3호기 야인시대는 완전 무영향(코드 진입 0)
     · 1~5단계 진입 순간: 상단 심해 폭풍 구름에서 릴판(#monitor)으로 굵은 주 번개가 수직 강타
       (백색 고온 코어 + 넓은 플라즈마 외부 발광 + 공기중 블룸 + 잔번개 가지 + 구름/화면 플래시 + 충격파 링 + 스파크 파편)
     · 강타 프레임: #monitor 다축 감쇠 진동(±10~14px · ±1.2° · 0.55~0.75초) + 저역 썬더 SFX(runDecisive 통과)
     · 번개 직후 ~ 예시 종료까지: #monitor 네 변 테두리를 따라 단계 색 전기 아크가 지지직(Canvas2D 실시간)
     · 예시 종료(setActiveStage(0)) 즉시 아크 소등 + 진동 해제 + 캔버스 비움
     v37 — 단계별 번개·전류·스파크 색 = 기준 슬롯 단계 색과 통일: 1 빨강 #ff2e3b / 2 주황 #ff8c1a / 3 노랑 #ffd23f / 4 초록 #29f08a / 5 파랑 #2eb8ff (+ 백색 코어)
     v37 — 1~4단계는 같은 색 번개가 두 번 연속 내리꽂힌다: 1타 → 약 0.56~0.60초 뒤 2타 (off()·새 strike()·상어 진입 때 예약된 2타 타이머 즉시 취소)
     ============================================================ */
  var Storm = (function () {
    if (!IS_POSEIDON) return { strike: function () {}, setStage: function () {}, off: function () {}, status: function () { return { enabled: false }; }, ink: function () { return { count: 0, sum: 0 }; }, sharkSmash: function () { return Promise.resolve({ disabled: true }); }, sharkEnter: function () {}, holdAutoSmash: function () {}, waitSharkSmash: function () { return Promise.resolve({ none: true }); } };
    var cv = document.createElement('canvas');
    cv.className = 'poseidon-storm'; cv.id = 'poseidonStorm'; cv.setAttribute('aria-hidden', 'true');
    document.body.appendChild(cv);
    var ctx = cv.getContext('2d');
    var W = 0, H = 0, dpr = 1;
    var TWO_PI = Math.PI * 2;
    var REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    function hexToRgb(hex) {
      if (!hex || hex.charAt(0) !== '#') return [255, 255, 255];
      return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
    }
    function rgba(rgb, a) { return 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + Math.max(0, Math.min(1, a)).toFixed(3) + ')'; }
    function rnd(a, b) { return a + Math.random() * (b - a); }
    function hash(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
    function mkPal(main, hi, core) {
      return { main: main, hi: hi, core: core || '#ffffff', rgb: hexToRgb(main), rgbHi: hexToRgb(hi), rgbCore: hexToRgb(core || '#ffffff') };
    }
    /* v37 — 기준 슬롯 단계 색(1 빨강 · 2 주황 · 3 노랑 · 4 초록 · 5 파랑)과 100% 일치. 5단계는 파랑 단색(보라 보조 팔레트 제거) */
    var PAL = {
      1: [mkPal('#ff2e3b', '#ff9aa4', '#fff5f5')],
      2: [mkPal('#ff8c1a', '#ffd79a', '#fff8ee')],
      3: [mkPal('#ffd23f', '#fff3a8', '#fffef2')],
      4: [mkPal('#29f08a', '#b0ffd6', '#f5fffa')],
      5: [mkPal('#2eb8ff', '#b8e8ff', '#f5fbff')]
    };
    function palOf(stage, idx) { var arr = PAL[stage] || PAL[1]; return arr[idx && arr.length > 1 ? 1 : 0]; }
    /* 단계별 강도 — 진동 0.55~0.75초 · 초반 강진 ±10~14px · 미세 회전 ±1.2°
       · 1~3단계: 약~중 번개 · 4단계: 핵심 시그니처 초강력 에메랄드 더블 번개 · 5단계: 번개 대신 상어 3연타(arcs만 유지) */
    var STAGE_FX = {
      1: { dispK: 0.082, branches: 4, arcs: 5, sparks: 36, lwK: 0.92, thunder: 0.95, double: false, shake: { dur: 600, amp: 15.0, rot: 1.55 } },
      2: { dispK: 0.092, branches: 4, arcs: 6, sparks: 44, lwK: 1.00, thunder: 1.00, double: false, shake: { dur: 620, amp: 15.6, rot: 1.62 } },
      /* v36 — 3단계 큰 번개 대폭 강화: 굵기 1.32배 · 잔가지 9 · 주줄기+보조줄기 2갈래 · 스파크 110 · 진동 20.5px · 충격파 확대 (v37 색 = 노랑 #ffd23f) */
      3: { dispK: 0.126, branches: 9, arcs: 10, sparks: 112, lwK: 1.34, thunder: 1.16, double: true, heavy: true, shake: { dur: 780, amp: 20.6, rot: 2.05 } },
      4: { dispK: 0.132, branches: 10, arcs: 12, sparks: 96, lwK: 1.42, thunder: 1.22, double: true, shake: { dur: 720, amp: 18.0, rot: 1.80 } },
      5: { arcs: 12 }
    };
    var FLICK = [[0, 150, 1.0], [175, 300, 0.88], [330, 445, 0.68]];   /* 리턴 스트로크 창 — 창마다 번개 모양 재생성 */
    var STRIKE_LIFE = 1050;
    /* v37 — 1~4단계 2연속 번개: 1타 후 2타까지 간격(ms). 560~600ms 시점은 1타 잔광이 거의 걷혀(약 10~13%) 화면이 살짝 비고, 바로 2타가 새로 내리꽃힌다 */
    var STRIKE2_MS = { 1: 560, 2: 560, 3: 600, 4: 600 };
    var strike2Timer = 0, strike2Stage = 0, strike2Due = 0, strike2Seq = 0;
    function clearStrike2() { if (strike2Timer) { clearTimeout(strike2Timer); strike2Timer = 0; } strike2Stage = 0; strike2Due = 0; }

    var stage = 0;                       /* 현재 지속 테두리 아크 단계 (0 = 소등) */
    var strikes = [], arcs = [], sparks = [], rings = [];
    var shake = null, shakeStat = null;
    var baseRect = null, perimCache = null, perimKey = '';
    var raf = 0, running = false, lastNow = 0, arcSeq = 0;
    var glowCache = {};
    var stats = { strikes: 0, offs: 0, arcFrames: 0, arcDraws: 0, lastStage: 0, lastStrikeAt: 0, lastOffAt: 0, stagesSeen: {}, hits: 0, shatters: 0, sharkEnters: 0 };
    var lastChannelK = 0;

    /* ---------- v34 5단계: 거대 상어 3연타 · 모니터 유리 균열/파쇄 상태 ---------- */
    var glass = { level: 0, shattered: false, cracks: [], shards: [], rim: [], origin: null, area: null };
    var smash = null;               /* { t0, hits:[{k,side,tHit,impact}], promise, resolve, defer, auto } */
    var holdSmash = false;          /* runAllRedmaJackpot 15초 빌드업 중 자동 3연타 금지 플래그 */
    var smashTimers = [];
    var flashScreen = null;         /* { t0, dur } 3타 파쇄 순간 전체 화면 섬광 */
    var smashCount = 0, shatterCount = 0;
    function clearSmashTimers() { for (var i = 0; i < smashTimers.length; i++) clearTimeout(smashTimers[i]); smashTimers.length = 0; }

    function resize() {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = window.innerWidth; H = window.innerHeight;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    }
    window.addEventListener('resize', function () { resize(); });
    resize();

    function glow(hex) {
      if (glowCache[hex]) return glowCache[hex];
      var c = document.createElement('canvas'); c.width = c.height = 64;
      var g = c.getContext('2d'); var rgb = hexToRgb(hex);
      var gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,255,255,0.95)');
      gr.addColorStop(0.22, rgba(rgb, 0.82));
      gr.addColorStop(0.55, rgba(rgb, 0.30));
      gr.addColorStop(1, rgba(rgb, 0));
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      glowCache[hex] = c; return c;
    }
    /* additive radial glow — 그리기 전 composite 'lighter' 상태에서 호출 */
    function drawGlow(hex, x, y, r, alpha) {
      if (alpha <= 0.004 || r <= 0.5) return;
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.drawImage(glow(hex), x - r, y - r, r * 2, r * 2);
      ctx.globalAlpha = 1;
    }
    function refreshBaseRect() {
      if (shake) return;
      var b = monitorEl.getBoundingClientRect();
      if (b.width > 0 && b.height > 0) baseRect = { x: b.left, y: b.top, w: b.width, h: b.height };
    }

    /* ---------- 번개 줄기 기하 ---------- */
    function makePath(x0, y0, x1, y1, disp, levels) {
      var pts = [[x0, y0], [x1, y1]];
      var d = disp;
      for (var lv = 0; lv < levels; lv++) {
        var np = [];
        for (var i = 0; i < pts.length - 1; i++) {
          var a = pts[i], b = pts[i + 1];
          var mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
          var dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
          var off = (Math.random() * 2 - 1) * d;
          np.push(a);
          np.push([mx + (-dy / len) * off, my + (dx / len) * off]);
        }
        np.push(pts[pts.length - 1]);
        pts = np; d *= 0.52;
      }
      return pts;
    }
    function traceSmooth(c, pts) {
      c.beginPath();
      c.moveTo(pts[0][0], pts[0][1]);
      if (pts.length === 2) { c.lineTo(pts[1][0], pts[1][1]); return; }
      for (var i = 1; i < pts.length - 1; i++) {
        var mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
        c.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
      }
      c.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
    }
    function makeBranch(pts, idx, len, lwK, pal, depth) {
      var i = Math.max(1, Math.min(pts.length - 2, idx));
      var p = pts[i], prev = pts[i - 1], nxt = pts[i + 1];
      var tang = Math.atan2(nxt[1] - prev[1], nxt[0] - prev[0]);
      var side = Math.random() < 0.5 ? -1 : 1;
      var ang = tang + side * rnd(0.45, 1.0);
      if (Math.sin(ang) < 0.2) ang = Math.PI / 2 + side * rnd(0.35, 0.95);
      var ex = p[0] + Math.cos(ang) * len, ey = p[1] + Math.sin(ang) * len;
      var bp = makePath(p[0], p[1], ex, ey, len * 0.24, 3);
      var br = { pts: bp, lwK: lwK, pal: pal, sub: null };
      if (depth < 1 && Math.random() < 0.6) {
        var si = 1 + Math.floor(Math.random() * Math.max(1, bp.length - 3));
        br.sub = makeBranch(bp, si, len * 0.45, lwK * 0.62, pal, depth + 1);
      }
      return br;
    }
    function genStrikeGeometry(st) {
      var rect = baseRect; if (!rect) return;
      var w = rect.w, h = rect.h, cx = rect.x + w / 2, cy = rect.y + h / 2;
      var n = st.stage, fx = STAGE_FX[n];
      /* v37 — 2타(seq === 2)는 1타와 확실히 다른 번개로 보이게 꽂히는 자리(ox)와 시작 기울기(fromK)를 반대쪽으로 비킨다 */
      var seq2 = st.seq === 2, sgn = st.side || 1, oxK = seq2 ? sgn * 0.15 * w : 0;
      st.bolts = [];
      var defs;
      if (n === 4) {
        /* 4단계 핵심 시그니처 — 좌우에서 꽂히는 에메랄드 더블 볼탐 번개 */
        defs = [
          { pal: palOf(4, 0), ox: rnd(-w * 0.07, w * 0.07) + oxK, oy: rnd(-h * 0.05, h * 0.05), fromK: (seq2 ? 0.23 : -0.21) + rnd(-0.05, 0.05), dispK: fx.dispK, branches: fx.branches, lwK: 1.0 },
          { pal: palOf(4, 0), ox: rnd(-w * 0.10, w * 0.10) + oxK, oy: rnd(-h * 0.04, h * 0.04), fromK: (seq2 ? -0.28 : 0.28) + rnd(-0.05, 0.05), dispK: fx.dispK * 0.80, branches: 6, lwK: 0.72 }
        ];
      } else if (n === 3) {
        /* v36 — 3단계 큰 번개 강화: 굵은 주 번개 + 옆에서 내리꽂히는 보조 번개 2갈래(더 굵고 · 더 크게 · 가지 9개) (v37 색 = 노랑 #ffd23f) */
        defs = [
          { pal: palOf(3, 0), ox: rnd(-w * 0.05, w * 0.05) + oxK, oy: rnd(-h * 0.03, h * 0.03), fromK: (seq2 ? -0.18 : 0.0) + rnd(-0.10, 0.10), dispK: fx.dispK, branches: fx.branches, lwK: 1.0, heavy: true },
          { pal: palOf(3, 0), ox: rnd(-w * 0.17, w * 0.17) + oxK, oy: rnd(-h * 0.05, h * 0.05), fromK: (seq2 ? 0.18 : 0.0) + rnd(-0.30, 0.30), dispK: fx.dispK * 0.86, branches: 5, lwK: 0.66, heavy: false }
        ];
      } else {
        defs = [{ pal: palOf(n, 0), ox: rnd(-w * 0.07, w * 0.07) + oxK, oy: rnd(-h * 0.05, h * 0.05), fromK: (seq2 ? sgn * 0.24 : 0.0) + rnd(-0.13, 0.13), dispK: fx.dispK, branches: fx.branches, lwK: 1.0 }];
      }
      for (var d = 0; d < defs.length; d++) {
        var sp = defs[d];
        var ix = cx + sp.ox, iy = cy + sp.oy;
        var x0 = cx + sp.fromK * w, y0 = -28 - Math.random() * 14;
        var pts = makePath(x0, y0, ix, iy, w * sp.dispK, 4);
        pts[pts.length - 1] = [ix, iy];
        var branches = [], used = {};
        for (var b = 0; b < sp.branches; b++) {
          var idx = 2 + Math.floor(((b + 0.5) / sp.branches) * (pts.length - 5) + rnd(-1.5, 1.5));
          idx = Math.max(1, Math.min(pts.length - 3, idx));
          if (used[idx]) idx = Math.min(pts.length - 3, idx + 1);
          used[idx] = 1;
          var frac = idx / pts.length;
          var blen = w * (0.18 + Math.random() * 0.34) * (0.65 + frac * 0.5) * (sp.heavy ? 1.28 : 1);
          branches.push(makeBranch(pts, idx, blen, sp.lwK * (sp.heavy ? 0.62 : 0.55), sp.pal, 0));
        }
        var strands = [];
        var ns = sp.heavy ? 3 : 2;
        for (var s = 0; s < ns; s++) {
          strands.push(makePath(x0 + rnd(-w * 0.06, w * 0.06), y0 + rnd(-12, 0), ix + rnd(-w * 0.05, w * 0.05), iy + rnd(-h * 0.02, h * 0.02), w * sp.dispK * (sp.heavy ? 1.18 : 1.05), 4));
        }
        st.bolts.push({ ix: ix, iy: iy, pts: pts, strands: strands, branches: branches, pal: sp.pal, lwK: sp.lwK, heavy: !!sp.heavy, impactK: sp.heavy ? 1.30 : 1 });
      }
    }
    function channelK(age) {
      var i, w;
      for (i = 0; i < FLICK.length; i++) { w = FLICK[i]; if (age >= w[0] && age <= w[1]) return { k: w[2], idx: i }; }
      if (age < FLICK[0][0] || age > STRIKE_LIFE) return null;
      if (age > FLICK[2][1]) {
        var tail = 0.32 * Math.exp(-(age - FLICK[2][1]) / 130);
        return tail > 0.02 ? { k: tail, idx: 3 } : null;
      }
      return { k: 0.12, idx: (age < FLICK[1][0] ? 0 : 1) };
    }
    function flashK(age) {
      var w = channelK(age);
      if (!w) return 0;
      if (w.idx === 3) return w.k * 0.8;
      return w.k;
    }

    /* ---------- 강타 파티클 ---------- */
    function spawnRings(st, now) {
      var rect = baseRect; if (!rect) return;
      var maxR = Math.max(rect.w, rect.h) * (st.stage === 4 ? 1.45 : (st.stage === 3 ? 1.50 : 1.25));
      for (var i = 0; i < st.bolts.length; i++) {
        var b = st.bolts[i];
        rings.push({ t0: now + (i ? 80 : 0), x: b.ix, y: b.iy, rgb: b.pal.rgb, rgbHi: b.pal.rgbHi, dur: st.stage === 3 ? 760 : 680, maxR: maxR * (i ? 0.80 : 1) });
      }
    }
    function spawnSparks(st, now) {
      var fx = STAGE_FX[st.stage];
      for (var bi = 0; bi < st.bolts.length; bi++) {
        var b = st.bolts[bi];
        var n = Math.round(fx.sparks * (bi ? 0.62 : 1));
        for (var i = 0; i < n; i++) {
          var ang = Math.random() * TWO_PI, sp = rnd(2.4, 12.5) * (st.stage === 5 ? 1.12 : 1);
          var pal = b.pal;   /* v37 — 5단계도 파랑 단색(보라 보조 팔레트 PAL[5][1] 제거) */
          sparks.push({ x: b.ix + rnd(-6, 6), y: b.iy + rnd(-6, 6), vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - rnd(0.5, 2.4), g: rnd(0.16, 0.3), drag: 0.955, life: rnd(0.35, 0.95), age: 0, pal: pal, w: rnd(1.2, 2.9), len: rnd(1.5, 3.2) });
        }
      }
      ensureLoop();
    }
    function drawSparks(now, dt) {
      var f = dt / 16.667;
      for (var i = sparks.length - 1; i >= 0; i--) {
        var s = sparks[i];
        s.age += dt / 1000;
        if (s.age >= s.life) { sparks.splice(i, 1); continue; }
        s.vx *= Math.pow(s.drag, f); s.vy = s.vy * Math.pow(s.drag, f) + s.g * f;
        s.x += s.vx * f; s.y += s.vy * f;
        var lt = 1 - s.age / s.life;
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        ctx.strokeStyle = rgba(s.pal.rgb, 0.72 * lt); ctx.lineWidth = s.w; ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * s.len, s.y - s.vy * s.len); ctx.stroke();
        ctx.strokeStyle = rgba([255, 255, 255], 0.88 * lt); ctx.lineWidth = Math.max(0.8, s.w * 0.42); ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * s.len * 0.65, s.y - s.vy * s.len * 0.65); ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    function drawRings(now) {
      for (var i = rings.length - 1; i >= 0; i--) {
        var r = rings[i];
        var age = now - r.t0; if (age < 0) continue;
        var p = age / r.dur; if (p >= 1) { rings.splice(i, 1); continue; }
        var e = 1 - Math.pow(1 - p, 3);
        var rad = 14 + e * r.maxR;
        var a = Math.pow(1 - p, 1.6);
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = rgba(r.rgb, 0.20 * a); ctx.lineWidth = 16 * (1 - p) + 3; ctx.beginPath(); ctx.arc(r.x, r.y, rad, 0, TWO_PI); ctx.stroke();
        ctx.strokeStyle = rgba(r.rgbHi, 0.64 * a); ctx.lineWidth = 4.2 * (1 - p) + 1.2; ctx.beginPath(); ctx.arc(r.x, r.y, rad, 0, TWO_PI); ctx.stroke();
        ctx.strokeStyle = rgba([255, 255, 255], 0.80 * a); ctx.lineWidth = 1.6 * (1 - p) + 0.6; ctx.beginPath(); ctx.arc(r.x, r.y, rad * 0.985, 0, TWO_PI); ctx.stroke();
        ctx.restore();
      }
    }

    /* ---------- 번개 렌더 ---------- */
    function drawBranch(br, k, lwBase) {
      var pal = br.pal, lw = lwBase * br.lwK;
      ctx.globalCompositeOperation = 'source-over';
      traceSmooth(ctx, br.pts); ctx.strokeStyle = 'rgba(4,10,20,' + (0.22 * k).toFixed(3) + ')'; ctx.lineWidth = lw * 2.2; ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      traceSmooth(ctx, br.pts); ctx.strokeStyle = rgba(pal.rgb, 0.12 * k); ctx.lineWidth = lw * 3.8; ctx.stroke();
      traceSmooth(ctx, br.pts); ctx.strokeStyle = rgba(pal.rgb, 0.55 * k); ctx.lineWidth = lw * 1.5; ctx.stroke();
      traceSmooth(ctx, br.pts); ctx.strokeStyle = rgba(pal.rgbHi, 0.62 * k); ctx.lineWidth = lw * 0.9; ctx.stroke();
      traceSmooth(ctx, br.pts); ctx.strokeStyle = rgba([255, 255, 255], 0.85 * k); ctx.lineWidth = Math.max(1.0, lw * 0.38); ctx.stroke();
      if (br.sub) drawBranch(br.sub, k * 0.85, lwBase);
    }
    function drawBoltGeometry(b, k) {
      var rect = baseRect; if (!rect) return;
      var pal = b.pal, lw = Math.max(5.2, rect.w * 0.018) * b.lwK;
      ctx.save();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      /* ⓪ 밝은 릴 화면 위에서도 번개가 또렷하게 떠 보이는 어두운 대비 테두리 */
      ctx.globalCompositeOperation = 'source-over';
      traceSmooth(ctx, b.pts); ctx.strokeStyle = 'rgba(4,10,20,' + (0.34 * k).toFixed(3) + ')'; ctx.lineWidth = lw * 3.0; ctx.stroke();
      /* ② 공간에 겹쳐 흐르는 3D 필라멘트 스트랜드 (깊이감) */
      ctx.globalCompositeOperation = 'lighter';
      for (var s = 0; s < b.strands.length; s++) {
        traceSmooth(ctx, b.strands[s]); ctx.strokeStyle = rgba(pal.rgb, 0.11 * k); ctx.lineWidth = lw * 2.9; ctx.stroke();
        traceSmooth(ctx, b.strands[s]); ctx.strokeStyle = rgba(pal.rgbHi, 0.38 * k); ctx.lineWidth = lw * 0.95; ctx.stroke();
      }
      /* ①~③ 넓은 플라즈마 외피 → 진한 단계 색 몸통 → 얇은 백색 고온 코어 다층 렌더 */
      if (b.heavy) {
        /* v36 — 3단계 큰 번개: 공기 전체를 단계 색으로 물들이는 초광역 플라즈마 외피를 한 겹 더 */
        traceSmooth(ctx, b.pts); ctx.strokeStyle = rgba(pal.rgb, 0.055 * k); ctx.lineWidth = lw * 13.5; ctx.stroke();
        traceSmooth(ctx, b.pts); ctx.strokeStyle = rgba(pal.rgb, 0.10 * k); ctx.lineWidth = lw * 9.2; ctx.stroke();
      }
      traceSmooth(ctx, b.pts); ctx.strokeStyle = rgba(pal.rgb, 0.09 * k); ctx.lineWidth = lw * 7.8; ctx.stroke();
      traceSmooth(ctx, b.pts); ctx.strokeStyle = rgba(pal.rgb, 0.26 * k); ctx.lineWidth = lw * 4.4; ctx.stroke();
      traceSmooth(ctx, b.pts); ctx.strokeStyle = rgba(pal.rgb, 0.66 * k); ctx.lineWidth = lw * 2.3; ctx.stroke();
      traceSmooth(ctx, b.pts); ctx.strokeStyle = rgba(pal.rgbHi, 0.55 * k); ctx.lineWidth = lw * 1.3; ctx.stroke();
      traceSmooth(ctx, b.pts); ctx.strokeStyle = rgba([255, 255, 255], k); ctx.lineWidth = Math.max(1.8, lw * (b.heavy ? 0.42 : 0.32)); ctx.stroke();
      /* ④ 잔번개 가지 — 어두운 대비 + 다층 발광 */
      for (var i = 0; i < b.branches.length; i++) drawBranch(b.branches[i], k, lw);
      /* ⑤ 줄기 주변 공기 블룸(플라즈마 발광 덩어리) */
      var gstep = b.heavy ? 2 : 3;
      for (var j = 1; j < b.pts.length; j += gstep) {
        var p = b.pts[j];
        drawGlow(pal.main, p[0], p[1], lw * (6.5 + ((j * 7 + b.pts.length) % 5) * 1.15) * (b.heavy ? 1.30 : 1), (b.heavy ? 0.24 : 0.18) * k);
      }
      ctx.restore();
    }
    function drawImpact(b, k) {
      var rect = baseRect; if (!rect) return;
      var pal = b.pal, R = rect.w * 0.5 * (b.impactK || 1);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      drawGlow(pal.hi, b.ix, b.iy, R * 1.55, 0.38 * k);
      drawGlow(pal.main, b.ix, b.iy, R * 1.0, 0.55 * k);
      drawGlow('#ffffff', b.ix, b.iy, R * 0.42, 0.92 * k);
      /* 타격점 스타버스트 — 십자 직선 대신 짧고 날카로운 불규칙 광선 7갈래(3단계 큰 번개는 10갈래) */
      ctx.lineCap = 'round';
      var nRay = b.heavy ? 10 : 7;
      for (var i = 0; i < nRay; i++) {
        var ang = i * (TWO_PI / nRay) + 0.35 + hash(i * 5.3 + b.ix * 0.013) * 0.55;
        var L = R * (0.55 + hash(i * 2.1 + b.iy * 0.017) * 0.7) * k;
        var gx0 = b.ix + Math.cos(ang) * R * 0.14, gy0 = b.iy + Math.sin(ang) * R * 0.14;
        var gx1 = b.ix + Math.cos(ang) * L, gy1 = b.iy + Math.sin(ang) * L;
        var lg = ctx.createLinearGradient(gx0, gy0, gx1, gy1);
        lg.addColorStop(0, rgba([255, 255, 255], 0.78 * k));
        lg.addColorStop(0.5, rgba(pal.rgbHi, 0.5 * k));
        lg.addColorStop(1, rgba(pal.rgb, 0));
        ctx.strokeStyle = lg; ctx.lineWidth = (b.heavy ? 3.6 : 2.8) - i * 0.18;
        ctx.beginPath(); ctx.moveTo(gx0, gy0); ctx.lineTo(gx1, gy1); ctx.stroke();
      }
      ctx.restore();
    }
    function drawCloud(st, k) {
      if (k <= 0.01) return;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      var Hc = H * 0.52;
      var g = ctx.createLinearGradient(0, 0, 0, Hc);
      g.addColorStop(0, rgba(palOf(st.stage, 0).rgb, 0.46 * k));
      g.addColorStop(0.42, rgba(palOf(st.stage, 0).rgb, 0.16 * k));
      g.addColorStop(1, rgba(palOf(st.stage, 0).rgb, 0));
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, Hc);
      for (var i = 0; i < st.clouds.length; i++) {
        var c = st.clouds[i];
        drawGlow(c.pal.main, c.x, c.y, c.r, 0.34 * k * c.a);
      }
      if (st.stage === 5) {
        for (var j = 0; j < st.clouds.length; j += 2) { var c2 = st.clouds[j]; drawGlow(PAL[5][0].main, W - c2.x * 0.85, c2.y, c2.r * 0.8, 0.22 * k * c2.a); }   /* v37 — 5단계 = 파랑 단색 */
      }
      if (k > 0.55) { ctx.fillStyle = rgba([255, 255, 255], 0.10 * (k - 0.55) / 0.45); ctx.fillRect(0, 0, W, H); }
      ctx.restore();
    }
    function drawStrike(st, now) {
      var age = now - st.t0; if (age < 0) return;
      var win = channelK(age);
      lastChannelK = win ? win.k : 0;
      if (win && win.idx !== st.gen) {
        if (win.idx < 3) genStrikeGeometry(st);
        st.gen = win.idx;
      }
      var fk = flashK(age);
      drawCloud(st, fk);
      var dx = shake ? shake.curDx : 0, dy = shake ? shake.curDy : 0;
      ctx.save(); ctx.translate(dx, dy);
      if (win && win.k > 0.015) {
        for (var i = 0; i < st.bolts.length; i++) drawBoltGeometry(st.bolts[i], win.k);
        for (var j = 0; j < st.bolts.length; j++) drawImpact(st.bolts[j], Math.min(1, win.k * 1.1));
      }
      ctx.restore();
    }

    /* ---------- 릴판 테두리 전기 아크 (지속) ---------- */
    function buildPerim(rect, rad) {
      var x = rect.x, y = rect.y, w = rect.w, h = rect.h, r = Math.min(rad, w / 2, h / 2);
      var segs = [];
      function addL(x0, y0, x1, y1, nx, ny) { var len = Math.hypot(x1 - x0, y1 - y0); segs.push({ t: 'L', x0: x0, y0: y0, x1: x1, y1: y1, nx: nx, ny: ny, len: len }); }
      function addA(cx, cy, a0, a1) { segs.push({ t: 'A', cx: cx, cy: cy, a0: a0, a1: a1, len: Math.abs(a1 - a0) * r }); }
      addL(x + r, y, x + w - r, y, 0, -1);
      addA(x + w - r, y + r, -Math.PI / 2, 0);
      addL(x + w, y + r, x + w, y + h - r, 1, 0);
      addA(x + w - r, y + h - r, 0, Math.PI / 2);
      addL(x + w - r, y + h, x + r, y + h, 0, 1);
      addA(x + r, y + h - r, Math.PI / 2, Math.PI);
      addL(x, y + h - r, x, y + r, -1, 0);
      addA(x + r, y + r, Math.PI, 1.5 * Math.PI);
      var P = 0, i;
      for (i = 0; i < segs.length; i++) { segs[i].acc = P; P += segs[i].len; }
      var corners = [
        { x: x + w - r + r * Math.cos(-Math.PI / 4), y: y + r + r * Math.sin(-Math.PI / 4), nx: Math.SQRT1_2, ny: -Math.SQRT1_2, s: segs[1].acc + segs[1].len * 0.5 },
        { x: x + w - r + r * Math.cos(Math.PI / 4), y: y + h - r + r * Math.sin(Math.PI / 4), nx: Math.SQRT1_2, ny: Math.SQRT1_2, s: segs[3].acc + segs[3].len * 0.5 },
        { x: x + r + r * Math.cos(Math.PI * 0.75), y: y + h - r + r * Math.sin(Math.PI * 0.75), nx: -Math.SQRT1_2, ny: Math.SQRT1_2, s: segs[5].acc + segs[5].len * 0.5 },
        { x: x + r + r * Math.cos(Math.PI * 1.25), y: y + r + r * Math.sin(Math.PI * 1.25), nx: -Math.SQRT1_2, ny: -Math.SQRT1_2, s: segs[7].acc + segs[7].len * 0.5 }
      ];
      return { segs: segs, P: P, r: r, corners: corners, edges: [{ s0: segs[0].acc, s1: segs[0].acc + segs[0].len }, { s0: segs[2].acc, s1: segs[2].acc + segs[2].len }, { s0: segs[4].acc, s1: segs[4].acc + segs[4].len }, { s0: segs[6].acc, s1: segs[6].acc + segs[6].len }] };
    }
    function getPerim() {
      if (!baseRect) return null;
      var key = baseRect.x.toFixed(1) + ',' + baseRect.y.toFixed(1) + ',' + baseRect.w.toFixed(1) + ',' + baseRect.h.toFixed(1);
      if (!perimCache || perimKey !== key) { perimCache = buildPerim(baseRect, 27); perimKey = key; }
      return perimCache;
    }
    function perimAt(per, s, off, out) {
      var P = per.P; s = ((s % P) + P) % P;
      var segs = per.segs, sg = segs[segs.length - 1];
      for (var i = 0; i < segs.length; i++) { if (s >= segs[i].acc && s < segs[i].acc + segs[i].len) { sg = segs[i]; break; } }
      var local = s - sg.acc, u = sg.len ? local / sg.len : 0, px, py, nx, ny;
      if (sg.t === 'L') {
        px = sg.x0 + (sg.x1 - sg.x0) * u; py = sg.y0 + (sg.y1 - sg.y0) * u; nx = sg.nx; ny = sg.ny;
      } else {
        var ang = sg.a0 + (sg.a1 - sg.a0) * u;
        px = sg.cx + Math.cos(ang) * per.r; py = sg.cy + Math.sin(ang) * per.r; nx = Math.cos(ang); ny = Math.sin(ang);
      }
      out[0] = px + nx * off; out[1] = py + ny * off;
    }
    /* ---------- v36: 릴판 테두리 고급 3D 볼류메트릭 전류 ----------
       · 기존의 얇은 2D 지그재그 선을 버리고, ① outer radial halo(넓은 외곽 후광) ② electric mid-glow(단계 색 플라즈마)
         ③ incandescent white-hot core(백열 백색 심) 3중 구조로 다시 그린다
       · 테두리를 따라 고속 주행하는 에너지 펄스(핫스팟 구체 + 꼬리 잔광) + 모서리 충돌 시 튀는 방전 브러시/지그재그 스파크 + 미세 분기 아크 */
    function makeArc(now) {
      var per = getPerim(); if (!per) return null;
      var edge = arcSeq % 4; arcSeq++;
      var e = per.edges[edge];
      var len = per.P * rnd(0.05, 0.15) * (0.8 + stage * 0.07);
      var s0 = e.s0 + rnd(0.0, 0.88) * (e.s1 - e.s0);
      var runner = Math.random() < 0.5;
      return {
        s0: s0, len: len, seed: rnd(0, 1000), born: now, life: rnd(95, 240),
        amp: rnd(2.4, 4.4) + stage * 0.5, w: (0.86 + stage * 0.075) * rnd(0.82, 1.25),
        ci: (stage === 5 && Math.random() < 0.5) ? 1 : 0,
        vel: runner ? (Math.random() < 0.5 ? -1 : 1) * rnd(0.05, 0.17) * per.P / 1000 : 0,
        fork: Math.random() < 0.7, fork2: Math.random() < 0.45
      };
    }
    /* ⚡ 에너지 펄스(핫스팟 구체) — 테두리를 따라 고속 주행 */
    var pulses = [], zaps = [], arcsStage = -1;
    function pulseCount() { return stage >= 4 ? 6 : (stage === 3 ? 5 : 4); }
    function makePulse(now, i) {
      var per = getPerim(); if (!per) return null;
      var dir = (i % 2 === 0) ? 1 : -1;
      return { s: rnd(0, per.P), v: dir * rnd(0.42, 0.95) * (1 + stage * 0.07) * per.P / 1000, seed: rnd(0, 1000),
        r: rnd(1.0, 1.6) * (0.75 + stage * 0.06), ci: (stage === 5 && i % 2) ? 1 : 0, born: now, lastCorner: -1 };
    }
    function resetPulses(now) {
      pulses.length = 0;
      var n = pulseCount(), per = getPerim(); if (!per) return;
      for (var i = 0; i < n; i++) { var p = makePulse(now, i); if (p) { p.s = per.P * (i + 0.35) / n; p.born = now - 400; pulses.push(p); } }
    }
    function pci(pl) { return pl && pl.ci ? 1 : 0; }
    function spawnCornerZap(now, ci, power) {
      var per = getPerim(); if (!per || !per.corners) return;
      var c = per.corners[ci]; if (!c) return;
      var na = Math.atan2(c.ny, c.nx) + rnd(-0.55, 0.55);
      var len = rnd(14, 30) + stage * 3.2 + (power || 0) * 6;
      zaps.push({ x: c.x, y: c.y, ang: na, len: len, seed: rnd(0, 1000), born: now, life: rnd(70, 180), w: rnd(0.8, 1.35), ci: (stage === 5 && Math.random() < 0.5) ? 1 : 0 });
      if (zaps.length > 22) zaps.shift();
    }
    function spawnEdgeZap(now) {
      var per = getPerim(); if (!per) return;
      var s = rnd(0, per.P), tmp = [0, 0];
      perimAt(per, s, 0, tmp);
      var q = [0, 0]; perimAt(per, s + 2, 0, q);
      var tang = Math.atan2(q[1] - tmp[1], q[0] - tmp[0]);
      var side = Math.random() < 0.5 ? 1 : -1;
      var na = tang + side * Math.PI / 2 + rnd(-0.6, 0.6);
      zaps.push({ x: tmp[0], y: tmp[1], ang: na, len: rnd(7, 16) + stage * 1.6, seed: rnd(0, 1000), born: now, life: rnd(45, 120), w: rnd(0.7, 1.1), ci: (stage === 5 && Math.random() < 0.5) ? 1 : 0, brush: true });
      if (zaps.length > 22) zaps.shift();
    }
    function updateArcs(now, dt) {
      var i;
      if (stage !== arcsStage) { arcsStage = stage; resetPulses(now); }
      for (i = arcs.length - 1; i >= 0; i--) if (now > arcs[i].born + arcs[i].life) arcs.splice(i, 1);
      for (i = zaps.length - 1; i >= 0; i--) if (now > zaps[i].born + zaps[i].life) zaps.splice(i, 1);
      var target = (STAGE_FX[stage] && STAGE_FX[stage].arcs) || 0;
      var guard = 0;
      while (arcs.length < target && guard++ < 12) { var a = makeArc(now); if (!a) break; arcs.push(a); }
      for (i = 0; i < arcs.length; i++) arcs[i].s0 += arcs[i].vel * dt;
      /* 에너지 펄스 유지·주행 + 모서리 통과 시 방전 트리거 */
      var pt = pulseCount(), per = getPerim();
      while (pulses.length < pt) { var np = makePulse(now, pulses.length); if (!np) break; if (per) np.s = rnd(0, per.P); pulses.push(np); }
      if (pulses.length > pt) pulses.length = pt;
      if (per && per.corners) {
        for (i = 0; i < pulses.length; i++) {
          var pl = pulses[i];
          var prev = pl.s; pl.s += pl.v * dt;
          for (var c = 0; c < per.corners.length; c++) {
            var cs = per.corners[c].s;
            var crossed = pl.v > 0 ? (prev < cs && pl.s >= cs) : (prev > cs && pl.s <= cs);
            if (crossed) {
              spawnCornerZap(now, c, 1);
              var cc = per.corners[c];
              var nsp = 2 + (stage >> 1);
              for (var k = 0; k < nsp && sparks.length < 260; k++) {
                var spd = rnd(1.6, 5.2) * (1 + stage * 0.12), aa = Math.atan2(cc.ny, cc.nx) + rnd(-0.9, 0.9);
                sparks.push({ x: cc.x, y: cc.y, vx: Math.cos(aa) * spd, vy: Math.sin(aa) * spd, g: rnd(0.10, 0.22), drag: 0.93, life: rnd(0.18, 0.42), age: 0, pal: palOf(stage, pci(pl)), w: rnd(0.9, 1.8), len: rnd(1.2, 2.4) });
              }
            }
          }
        }
      }
      /* 가끔 가장자리 미세 방전 브러시 */
      if (Math.random() < 0.20 + stage * 0.035) spawnEdgeZap(now);
    }
    function drawArcs(now) {
      if (stage < 1) return;
      var per = getPerim(); if (!per) return;
      var bucket = Math.floor(now / 55);
      var pulse = 0.86 + 0.14 * Math.sin(now / 140);
      var tmp = [0, 0];
      var ai, i;
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (ai = 0; ai < arcs.length; ai++) {
        var arc = arcs[ai];
        var age = now - arc.born;
        var t = age / arc.life; if (t < 0 || t >= 1) continue;
        var inten = Math.min(1, Math.max(0, age) / 18) * Math.min(1, (1 - t) / 0.3) * (0.68 + 0.32 * hash(arc.seed + bucket * 7.31)) * pulse;
        if (inten <= 0.02) continue;
        var s0 = arc.s0, s1 = arc.s0 + arc.len;
        var K = Math.max(6, Math.round(arc.len / 7));
        var pts = [];
        for (i = 0; i <= K; i++) {
          var u = i / K, sv = s0 + (s1 - s0) * u;
          var taper = 0.30 + 0.70 * Math.sin(u * Math.PI);
          var off = (hash(arc.seed + i * 1.93 + bucket * 5.17) - 0.5) * 2 * arc.amp * taper;
          off += Math.sin(u * 9 + arc.seed + bucket * 0.7) * 0.8;
          perimAt(per, sv, off, tmp);
          pts.push([tmp[0], tmp[1]]);
        }
        var pal = palOf(stage, arc.ci);
        /* ① outer radial halo — 경로를 따라 부드러운 원형 글로우를 겹쳐 볼류메트릭 후광 */
        for (i = 1; i < K; i += 2) {
          var gg = hash(arc.seed * 3 + i + bucket);
          drawGlow(pal.main, pts[i][0], pts[i][1], (13 + stage * 1.7) * arc.w * (0.78 + gg * 0.5), 0.30 * inten);
        }
        /* ② electric mid-glow — 단계 색 플라즈마 몸통(넓은 외피 → 안쪽 밝은 색) */
        traceSmooth(ctx, pts); ctx.strokeStyle = rgba(pal.rgb, 0.15 * inten); ctx.lineWidth = 13.5 * arc.w; ctx.stroke();
        traceSmooth(ctx, pts); ctx.strokeStyle = rgba(pal.rgb, 0.42 * inten); ctx.lineWidth = 6.0 * arc.w; ctx.stroke();
        traceSmooth(ctx, pts); ctx.strokeStyle = rgba(pal.rgb, 0.78 * inten); ctx.lineWidth = 2.6 * arc.w; ctx.stroke();
        /* ③ incandescent white-hot core — 백열 백색 심 */
        traceSmooth(ctx, pts); ctx.strokeStyle = rgba(pal.rgbHi, 0.90 * inten); ctx.lineWidth = 1.5 * arc.w; ctx.stroke();
        traceSmooth(ctx, pts); ctx.strokeStyle = rgba([255, 255, 255], 0.98 * inten); ctx.lineWidth = 0.62 * arc.w; ctx.stroke();
        /* 공간을 비틀며 흐르는 미세 필라멘트(얇은 실오라기) — 3D 깊이감 */
        for (var fi2 = 0; fi2 < 2; fi2++) {
          var fpts = [], foff = (fi2 ? 1 : -1) * (2.0 + stage * 0.35);
          for (i = 0; i <= K; i++) {
            var u2 = i / K, sv2 = s0 + (s1 - s0) * u2;
            var wv = foff * (0.5 + 0.5 * Math.sin(u2 * Math.PI)) + (hash(arc.seed + i * 2.7 + bucket * 3.1 + fi2 * 7) - 0.5) * 3.2;
            perimAt(per, sv2, wv, tmp);
            fpts.push([tmp[0], tmp[1]]);
          }
          traceSmooth(ctx, fpts); ctx.strokeStyle = rgba(pal.rgbHi, 0.30 * inten); ctx.lineWidth = 0.9 * arc.w; ctx.stroke();
        }
        /* 잔가지(fork) — 2단 분기 */
        if (arc.fork) {
          var fb2 = Math.floor(bucket / 2);
          var fi = 1 + Math.floor(hash(arc.seed + 2.2 + fb2) * (K - 2));
          var fp = pts[fi], prevp = pts[Math.max(0, fi - 2)];
          var tang = Math.atan2(fp[1] - prevp[1], fp[0] - prevp[0]);
          var side = hash(arc.seed + 9 + bucket) < 0.5 ? -1 : 1;
          var fa = tang + side * (0.75 + hash(arc.seed + bucket * 1.3) * 0.7);
          var fl = 9 + hash(arc.seed + 4.4 + bucket) * (13 + stage * 2.6);
          var m1x = fp[0] + Math.cos(fa) * fl * 0.5 + (hash(arc.seed + bucket * 2 + 1) - 0.5) * 8;
          var m1y = fp[1] + Math.sin(fa) * fl * 0.5 + (hash(arc.seed + bucket * 2 + 2) - 0.5) * 8;
          var e1x = fp[0] + Math.cos(fa) * fl, e1y = fp[1] + Math.sin(fa) * fl;
          drawGlow(pal.main, e1x, e1y, 7 + stage, 0.34 * inten);
          ctx.beginPath(); ctx.moveTo(fp[0], fp[1]); ctx.lineTo(m1x, m1y); ctx.lineTo(e1x, e1y);
          ctx.strokeStyle = rgba(pal.rgb, 0.40 * inten); ctx.lineWidth = 3.4 * arc.w; ctx.stroke();
          ctx.strokeStyle = rgba(pal.rgbHi, 0.82 * inten); ctx.lineWidth = 1.3 * arc.w; ctx.stroke();
          ctx.strokeStyle = rgba([255, 255, 255], 0.9 * inten); ctx.lineWidth = 0.55 * arc.w; ctx.stroke();
          if (arc.fork2) {
            var fa2 = fa + side * (0.55 + hash(arc.seed + 6.6 + bucket) * 0.5);
            var fl2 = fl * 0.55;
            ctx.beginPath(); ctx.moveTo(m1x, m1y); ctx.lineTo(m1x + Math.cos(fa2) * fl2, m1y + Math.sin(fa2) * fl2);
            ctx.strokeStyle = rgba(pal.rgbHi, 0.66 * inten); ctx.lineWidth = 1.0 * arc.w; ctx.stroke();
          }
        }
        stats.arcDraws++;
      }

      /* ⚡ 고속 주행 에너지 펄스(핫스팟 구체) + 꼬리 잔광 */
      for (i = 0; i < pulses.length; i++) {
        var pl = pulses[i];
        var ppal = palOf(stage, pl.ci);
        var fade = Math.min(1, (now - pl.born) / 260);
        if (fade <= 0) continue;
        var tailN = 13;
        var trail = [];
        for (var tk = 0; tk <= tailN; tk++) {
          var sv3 = pl.s - (pl.v > 0 ? 1 : -1) * tk * (2.2 + stage * 0.28);
          var jit = tk ? Math.sin(tk * 1.9 + now / 42 + pl.seed) * (1.1 + tk * 0.16) : 0;
          perimAt(per, sv3, jit, tmp);
          trail.push([tmp[0], tmp[1]]);
        }
        /* 꼬리 — 뒤로 갈수록 얇고 어둡게 */
        for (tk = tailN; tk >= 1; tk--) {
          var q = 1 - tk / (tailN + 1);
          var tp = trail[tk];
          drawGlow(ppal.main, tp[0], tp[1], (5.5 + stage * 0.9 + tk * 0.45) * pl.r * (0.4 + q * 0.8), 0.42 * q * fade);
        }
        traceSmooth(ctx, trail);
        ctx.strokeStyle = rgba(ppal.rgb, 0.34 * fade); ctx.lineWidth = 4.6 * pl.r; ctx.stroke();
        ctx.strokeStyle = rgba(ppal.rgbHi, 0.72 * fade); ctx.lineWidth = 1.9 * pl.r; ctx.stroke();
        ctx.strokeStyle = rgba([255, 255, 255], 0.95 * fade); ctx.lineWidth = 0.8 * pl.r; ctx.stroke();
        /* 핫스팟 구체 — 백색 심 + 단계 색 후광 */
        var hp = trail[0];
        drawGlow(ppal.main, hp[0], hp[1], (16 + stage * 2.2) * pl.r * (0.9 + 0.16 * Math.sin(now / 60 + pl.seed)), 0.75 * fade);
        drawGlow(ppal.hi, hp[0], hp[1], (8.5 + stage * 1.1) * pl.r, 0.95 * fade);
        drawGlow('#ffffff', hp[0], hp[1], (4.2 + stage * 0.5) * pl.r, 1.0 * fade);
      }

      /* ⚡ 모서리·충돌점 미세 방전 브러시 */
      for (i = 0; i < zaps.length; i++) {
        var z = zaps[i];
        var za = (now - z.born) / z.life; if (za < 0 || za >= 1) continue;
        var zint = Math.min(1, (1 - za) * 1.4) * (0.65 + 0.35 * hash(z.seed + bucket * 1.7));
        var zp = palOf(stage, z.ci);
        var zx = z.x, zy = z.y;
        if (z.brush) {
          /* 짧은 털 같은 방전 브러시 — 4가닥이 부챗살처럼 튄다 */
          for (var bz = 0; bz < 4; bz++) {
            var ba = z.ang + (bz - 1.5) * 0.28 + (hash(z.seed + bz * 3.1 + bucket) - 0.5) * 0.5;
            var bl = z.len * (0.55 + hash(z.seed + bz * 5.7 + bucket) * 0.8);
            var bx1 = zx + Math.cos(ba) * bl, by1 = zy + Math.sin(ba) * bl;
            ctx.beginPath(); ctx.moveTo(zx, zy); ctx.lineTo(bx1, by1);
            ctx.strokeStyle = rgba(zp.rgb, 0.62 * zint); ctx.lineWidth = 1.9 * z.w; ctx.stroke();
            ctx.strokeStyle = rgba([255, 255, 255], 0.9 * zint); ctx.lineWidth = 0.8 * z.w; ctx.stroke();
          }
          drawGlow(zp.main, zx, zy, 6 + stage, 0.5 * zint);
        } else {
          /* 모서리에서 튀는 지그재그 미세 번개(2~3절) + 후광 */
          var za1 = z.ang, l1 = z.len * 0.42, l2 = z.len * 0.34, l3 = z.len * 0.26;
          var j1 = (hash(z.seed + bucket * 2.3) - 0.5) * 0.9, j2 = (hash(z.seed + bucket * 4.1) - 0.5) * 0.9;
          var p1x = zx + Math.cos(za1) * l1, p1y = zy + Math.sin(za1) * l1;
          var p2x = p1x + Math.cos(za1 + j1) * l2, p2y = p1y + Math.sin(za1 + j1) * l2;
          var p3x = p2x + Math.cos(za1 + j1 + j2) * l3, p3y = p2y + Math.sin(za1 + j1 + j2) * l3;
          drawGlow(zp.main, p2x, p2y, 8 + stage * 1.2, 0.48 * zint);
          drawGlow(zp.main, zx, zy, 13 + stage * 1.6, 0.6 * zint);
          drawGlow('#ffffff', zx, zy, 5 + stage * 0.4, 0.85 * zint);
          ctx.beginPath(); ctx.moveTo(zx, zy); ctx.lineTo(p1x, p1y); ctx.lineTo(p2x, p2y); ctx.lineTo(p3x, p3y);
          ctx.strokeStyle = rgba(zp.rgb, 0.42 * zint); ctx.lineWidth = 3.4 * z.w; ctx.stroke();
          ctx.strokeStyle = rgba(zp.rgbHi, 0.9 * zint); ctx.lineWidth = 1.5 * z.w; ctx.stroke();
          ctx.strokeStyle = rgba([255, 255, 255], 0.96 * zint); ctx.lineWidth = 0.7 * z.w; ctx.stroke();
        }
      }
      ctx.restore();
    }

    /* ============================================================
       v34 — 5단계: 거대 상어 3연타 → 모니터 유리 균열(1·2타) → 산산조각 파쇄(3타)
       ============================================================ */
    function glassArea() {
      var r = baseRect; if (!r) return null;
      var mx = Math.min(r.w * 0.26, Math.max(0, r.x));                       /* 좌우 바다 여백 포함 */
      var mx2 = Math.min(r.w * 0.26, Math.max(0, W - (r.x + r.w)));
      return { x: r.x - mx, y: r.y - 8, w: r.w + mx + mx2, h: r.h + 16 };
    }
    function crackRay(x0, y0, ang, len, seed) {
      var pts = [[x0, y0]];
      var steps = 7 + Math.floor(hash(seed) * 4);
      var stepLen = len / steps;
      var x = x0, y = y0;
      for (var i = 1; i <= steps; i++) {
        var a = ang + (hash(seed + i * 2.13) - 0.5) * 0.62;
        x += Math.cos(a) * stepLen * rnd(0.75, 1.25);
        y += Math.sin(a) * stepLen * rnd(0.75, 1.25);
        pts.push([x, y]);
      }
      return pts;
    }
    function jagLine(x0, y0, x1, y1, segs, amp, seed) {
      var pts = [[x0, y0]];
      var dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1;
      var nx = -dy / len, ny = dx / len;
      for (var i = 1; i < segs; i++) {
        var u = i / segs, off = (hash(seed + i * 3.7) - 0.5) * 2 * amp;
        pts.push([x0 + dx * u + nx * off, y0 + dy * u + ny * off]);
      }
      pts.push([x1, y1]);
      return pts;
    }
    function pointOnPolyline(pts, dist) {
      var acc = 0;
      for (var i = 1; i < pts.length; i++) {
        var d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        if (acc + d >= dist) { var u = (dist - acc) / (d || 1); return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * u, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * u]; }
        acc += d;
      }
      return pts[pts.length - 1].slice();
    }
    /* 균열 세대(level 1·2) 생성 — 부딪힌 쪽에서 안쪽으로 방사 + 거미줄 연결 */
    function genCracks(level, origin) {
      var r = baseRect, area = glassArea();
      var w = r.w, maxR = level >= 2 ? Math.max(area.w, area.h) * 0.62 : w * 0.44;
      var n = level >= 2 ? 13 : 8;
      glass.cracks = [];
      var rays = [];
      for (var i = 0; i < n; i++) {
        var spread = 2.0;
        var baseAng;
        if (origin.side === 'left') baseAng = -spread / 2 + (i + 0.5) / n * spread + rnd(-0.05, 0.05);
        else if (origin.side === 'right') baseAng = Math.PI - spread / 2 + (i + 0.5) / n * spread + rnd(-0.05, 0.05);
        else baseAng = (i / n) * TWO_PI + rnd(-0.08, 0.08);
        var len = maxR * rnd(0.45, 1.0) * (level >= 2 ? 1.05 : 0.92);
        var pts = crackRay(origin.x, origin.y, baseAng, len, Math.random() * 1000);
        rays.push({ pts: pts, ang: baseAng, len: len });
        glass.cracks.push(pts);
      }
      /* 거미줄 연결 링 — 2차 균열은 2겹 */
      var ringN = level >= 2 ? 2 : 1;
      for (var rn = 0; rn < ringN; rn++) {
        var frac = level >= 2 ? (rn === 0 ? 0.40 : 0.72) : 0.5;
        var ptsAt = [];
        for (var j = 0; j < rays.length; j++) ptsAt.push(pointOnPolyline(rays[j].pts, rays[j].len * frac * rnd(0.85, 1.1)));
        for (var j2 = 0; j2 < ptsAt.length; j2++) {
          var a = ptsAt[j2], b = ptsAt[(j2 + 1) % ptsAt.length];
          if (!a || !b) continue;
          var aa = Math.atan2(a[1] - origin.y, a[0] - origin.x), ab = Math.atan2(b[1] - origin.y, b[0] - origin.x);
          var gap = Math.abs(aa - ab); if (gap > Math.PI) gap = TWO_PI - gap;
          if (gap > 0.9) continue;
          glass.cracks.push(jagLine(a[0], a[1], b[0], b[1], 4, rnd(3, 8), rnd(0, 1000)));
        }
      }
      /* 충격점 칩 가시 */
      for (var k = 0; k < 8; k++) {
        var ang2 = rnd(0, TWO_PI), L = w * rnd(0.03, 0.085);
        glass.cracks.push(jagLine(origin.x, origin.y, origin.x + Math.cos(ang2) * L, origin.y + Math.sin(ang2) * L, 2, 2, rnd(0, 1000)));
      }
      glass.level = level;
      glass.origin = { x: origin.x, y: origin.y, side: origin.side };
      glass.area = area;
    }
    function drawCrackSet(now) {
      if (glass.level < 1 || glass.shattered || !glass.cracks.length) return;
      var area = glass.area || glassArea(); if (!area) return;
      var bucket = Math.floor(now / 90);
      ctx.save();
      ctx.beginPath(); ctx.rect(area.x, area.y, area.w, area.h); ctx.clip();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      var tw = 0.78 + 0.22 * Math.sin(now / 210);
      var lvl = glass.level;
      /* 어두운 골(밝은 화면에서도 균열이 또렷) */
      ctx.globalCompositeOperation = 'source-over';
      for (var i = 0; i < glass.cracks.length; i++) { traceSmooth(ctx, glass.cracks[i]); ctx.strokeStyle = 'rgba(2,10,18,.40)'; ctx.lineWidth = lvl >= 2 ? 3.0 : 2.2; ctx.stroke(); }
      /* 밝은 유리 균열선 + 글로우 */
      ctx.globalCompositeOperation = 'lighter';
      for (var i2 = 0; i2 < glass.cracks.length; i2++) {
        traceSmooth(ctx, glass.cracks[i2]); ctx.strokeStyle = 'rgba(110,220,255,' + (0.18 * tw).toFixed(3) + ')'; ctx.lineWidth = 6.4; ctx.stroke();
        traceSmooth(ctx, glass.cracks[i2]); ctx.strokeStyle = 'rgba(222,247,255,' + (0.80 * tw).toFixed(3) + ')'; ctx.lineWidth = lvl >= 2 ? 1.7 : 1.3; ctx.stroke();
        traceSmooth(ctx, glass.cracks[i2]); ctx.strokeStyle = 'rgba(255,255,255,' + (0.92 * tw).toFixed(3) + ')'; ctx.lineWidth = 0.7; ctx.stroke();
      }
      /* 유리 가루 글린트 */
      for (var g = 0; g < 10; g++) {
        var c = glass.cracks[Math.floor(hash(lvl * 7 + g * 1.7) * glass.cracks.length)];
        if (!c || c.length < 2) continue;
        var p = c[Math.floor(hash(lvl * 7 + g * 2.3 + bucket * 0.31) * (c.length - 1))];
        drawGlow('#dff6ff', p[0], p[1], 7 + hash(g) * 8, 0.32 + 0.34 * hash(g + bucket));
      }
      ctx.restore();
    }
    /* 3타 — 유리 산산조각 파편 + 가장자리 잔파편 */
    function spawnShards(origin, now) {
      var area = glass.area || glassArea();
      glass.shards = [];
      for (var i = 0; i < 78; i++) {
        var x = area.x + Math.random() * area.w, y = area.y + Math.random() * area.h;
        var ang = Math.atan2(y - origin.y, x - origin.x) + rnd(-0.75, 0.75);
        var sp = rnd(3.2, 13.5);
        var sides = 3 + Math.floor(Math.random() * 2);
        var sz = rnd(7, 25) * (Math.random() < 0.2 ? 1.5 : 1);
        var poly = [];
        for (var k = 0; k < sides; k++) { var a2 = k / sides * TWO_PI + rnd(-0.4, 0.4); poly.push([Math.cos(a2) * sz * rnd(0.55, 1), Math.sin(a2) * sz * rnd(0.45, 1)]); }
        glass.shards.push({ x: x, y: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - rnd(1, 4.5), g: rnd(0.28, 0.5), drag: 0.991, rot: Math.random() * 6.28, vr: rnd(-0.24, 0.24), poly: poly, life: rnd(1.15, 2.3), age: 0, born: now + rnd(0, 70), size: sz, glint: Math.random() < 0.35 });
      }
      glass.rim = [];
      for (var j = 0; j < 20; j++) {
        var sd = j % 4, rx, ry, tipx, tipy;
        if (sd === 0) { rx = area.x + Math.random() * area.w; ry = area.y; tipx = rx + rnd(-10, 10); tipy = ry + rnd(8, 24); }
        else if (sd === 1) { rx = area.x + Math.random() * area.w; ry = area.y + area.h; tipx = rx + rnd(-10, 10); tipy = ry - rnd(8, 24); }
        else if (sd === 2) { rx = area.x; ry = area.y + Math.random() * area.h; tipx = rx + rnd(8, 22); tipy = ry + rnd(-8, 8); }
        else { rx = area.x + area.w; ry = area.y + Math.random() * area.h; tipx = rx - rnd(8, 22); tipy = ry + rnd(-8, 8); }
        glass.rim.push([[rx - rnd(6, 16), ry + rnd(-4, 4)], [tipx, tipy], [rx + rnd(6, 16), ry + rnd(-4, 4)]]);
      }
    }
    function drawShards(now, dt) {
      if (!glass.shards.length && !glass.rim.length) return;
      var f = dt / 16.667;
      ctx.save();
      if (glass.rim.length && glass.shattered) {
        ctx.globalCompositeOperation = 'lighter';
        for (var r = 0; r < glass.rim.length; r++) {
          var p3 = glass.rim[r];
          ctx.beginPath(); ctx.moveTo(p3[0][0], p3[0][1]); ctx.lineTo(p3[1][0], p3[1][1]); ctx.lineTo(p3[2][0], p3[2][1]); ctx.closePath();
          ctx.fillStyle = 'rgba(150,225,250,.15)'; ctx.fill();
          ctx.strokeStyle = 'rgba(226,248,255,.55)'; ctx.lineWidth = 1; ctx.stroke();
        }
      }
      for (var i = glass.shards.length - 1; i >= 0; i--) {
        var s = glass.shards[i];
        if (now < s.born) continue;
        s.age += dt / 1000;
        if (s.age >= s.life) { glass.shards.splice(i, 1); continue; }
        s.vx *= Math.pow(s.drag, f); s.vy = s.vy * Math.pow(s.drag, f) + s.g * f;
        s.x += s.vx * f; s.y += s.vy * f; s.rot += s.vr * f;
        var lt = 1 - s.age / s.life;
        var al = Math.min(1, s.age * 9) * Math.min(1, lt * 1.6);
        ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.rot);
        ctx.beginPath(); ctx.moveTo(s.poly[0][0], s.poly[0][1]);
        for (var k = 1; k < s.poly.length; k++) ctx.lineTo(s.poly[k][0], s.poly[k][1]);
        ctx.closePath();
        ctx.fillStyle = 'rgba(' + (150 + (s.glint ? 70 : 0)) + ',232,255,' + (0.26 * al).toFixed(3) + ')';
        ctx.fill();
        ctx.strokeStyle = 'rgba(236,252,255,' + (0.82 * al).toFixed(3) + ')'; ctx.lineWidth = 1.25; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(s.poly[0][0], s.poly[0][1]); ctx.lineTo(s.poly[1][0], s.poly[1][1]); ctx.lineTo(0, 0); ctx.closePath();
        ctx.fillStyle = 'rgba(255,255,255,' + (0.34 * al).toFixed(3) + ')'; ctx.fill();
        ctx.restore();
        if (s.glint && Math.random() < 0.06) {
          ctx.save(); ctx.globalCompositeOperation = 'lighter'; drawGlow('#e6fbff', s.x, s.y, s.size * 1.3, 0.5 * al); ctx.restore();
        }
      }
      ctx.restore();
    }
    /* 상어 돌진 컷인 — Storm 캔버스(z61)에서 유리 균열보다 아래에 그려진다 */
    function drawSharkCutin(now) {
      if (!smash || !baseRect) return;
      var r = baseRect;
      for (var i = 0; i < smash.hits.length; i++) {
        var h = smash.hits[i];
        if (!h.impact) continue;
        var age = now - h.tHit;
        var len, dir, nx, cy = h.impact.y, alpha, jaw;
        if (h.k === 3) {
          /* 3타 — 화면을 가로지르는 대형 상어 스위프 */
          if (age < -460 || age > 740) continue;
          len = r.w * 1.72; dir = 1;
          var tHitX = r.x + r.w * 0.56;
          var xSt = r.x - len * 0.98, xEn = r.x + r.w + len * 0.98;
          if (age <= 0) { var p3 = 1 + age / 460; var e3 = Math.pow(Math.max(0, p3), 2.2); nx = xSt + (tHitX - xSt) * e3; }
          else { var q3 = Math.min(1, age / 620); var e4 = 1 - Math.pow(1 - q3, 2); nx = tHitX + (xEn - tHitX) * e4; }
          alpha = age < -300 ? Math.min(1, (age + 460) / 160) : (age > 420 ? Math.max(0, 1 - (age - 420) / 300) : 1);
          jaw = age < -80 ? Math.min(1, (age + 460) / 280) : (age < 300 ? 1 : Math.max(0, 1 - (age - 300) / 260));
          poseidonSharkSpriteDraw(ctx, nx - len * 0.5, cy, len, 1, { bend: 0.10, phase: now / 70, jaw: jaw, alpha: alpha, bright: 1, tilt: 0.08 });
          /* 눈빛 */
          ctx.save(); ctx.globalCompositeOperation = 'lighter'; drawGlow('#ffe9b0', nx - len * 0.20, cy - len * 0.092, len * 0.085, 0.55 * alpha); ctx.restore();
          continue;
        }
        if (age < -400 || age > 900) continue;
        len = r.w * 1.55;
        dir = h.side === 'left' ? 1 : -1;
        var noseHit = h.side === 'left' ? r.x + r.w * 0.44 : r.x + r.w * 0.56;
        var noseOut = h.side === 'left' ? (r.x - len * 0.92) : (r.x + r.w + len * 0.92);
        var nosePull = noseHit - dir * r.w * 0.46;   /* 뒤로는 살짝만 물러나며 페이드아웃 */
        if (age <= 0) {
          var p = 1 + age / 400; if (p < 0) p = 0;
          nx = noseOut + (noseHit - noseOut) * (p * p * p);
        } else if (age <= 240) {
          /* 타격 후 0.24초 버티며 물어뜯는 자세 유지 */
          nx = noseHit;
        } else {
          var q = Math.min(1, (age - 240) / 560);
          nx = noseHit + (nosePull - noseHit) * (1 - Math.pow(1 - q, 3));
        }
        alpha = age > 560 ? Math.max(0, 1 - (age - 560) / 320) : 1;
        jaw = age < -90 ? Math.min(1, 1 + (age + 90) / 140) : (age < 240 ? 1 : Math.max(0, 1 - (age - 240) / 420));
        var cx = nx - dir * len * 0.5;
        /* 속도 잔상 (돌진 중에만) */
        if (age > 0) { /* 잔상 유지 */ }
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
        for (var st = 0; st < 4; st++) {
          var sy = cy + (st - 1.5) * len * 0.052;
          var lg = ctx.createLinearGradient(cx - dir * len * 0.10, sy, cx - dir * len * 0.9, sy);
          lg.addColorStop(0, 'rgba(170,240,255,' + (0.22 * alpha).toFixed(3) + ')');
          lg.addColorStop(1, 'rgba(120,220,250,0)');
          ctx.strokeStyle = lg; ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.moveTo(cx - dir * len * 0.12, sy); ctx.lineTo(cx - dir * len * (0.58 + st * 0.09), sy); ctx.stroke();
        }
        ctx.restore();
        poseidonSharkSpriteDraw(ctx, cx, cy, len, dir, { bend: 0.085, phase: now / 95, jaw: jaw, alpha: alpha, bright: 1, tilt: dir * 0.10 });
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; drawGlow('#ffe9b0', nx - dir * len * 0.20, cy - len * 0.092, len * 0.085, 0.55 * alpha); ctx.restore();
      }
    }
    function spawnHitSparks(pt, n, power) {
      var pal = mkPal('#d6f6ff', '#ffffff', '#ffffff');
      for (var i = 0; i < n; i++) {
        var ang = Math.random() * TWO_PI, sp = rnd(2.0, 10.5) * (power || 1);
        sparks.push({ x: pt.x + rnd(-14, 14), y: pt.y + rnd(-14, 14), vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - rnd(0.4, 2.0), g: rnd(0.16, 0.3), drag: 0.955, life: rnd(0.35, 0.95), age: 0, pal: pal, w: rnd(1.2, 2.8), len: rnd(1.5, 3.0) });
      }
    }
    function startShakeParams(sh, now, tag) {
      if (REDUCED || !sh) return;
      /* 1차 하모닉 위상은 거의 0 — 첫 프레임부터 강진이 확실히 들어오게, 2차 하모닉만 랜덤 */
      shake = { t0: now, dur: sh.dur, amp: sh.amp, rotAmp: sh.rot, curDx: 0, curDy: 0, curRot: 0,
        ph0: rnd(-0.10, 0.10), ph1: rnd(-0.35, 0.35), ph2: rnd(-0.10, 0.10), ph3: rnd(-0.35, 0.35), ph4: rnd(-0.10, 0.10), ph5: rnd(-0.35, 0.35) };
      shakeStat = { stage: tag == null ? null : tag, dur: sh.dur, peakDx: 0, peakDy: 0, peakRot: 0, actualMs: 0, t0: now };
      ensureLoop();
    }
    function doSmashHit(k) {
      if (!baseRect) refreshBaseRect();
      if (!baseRect || !smash) return;
      var r = baseRect, now = performance.now();
      var hit = smash.hits[k - 1];
      var pt = { x: hit.side === 'left' ? r.x + r.w * 0.14 : r.x + r.w * 0.86, y: r.y + r.h * (k === 2 ? 0.44 : 0.52), side: hit.side };
      hit.impact = pt;
      smashCount++; stats.hits = (stats.hits || 0) + 1;
      try { if (Sea.scare) Sea.scare(pt.x, pt.y, 2 + k); } catch (e) {}
      var whiteRgb = [206, 244, 255], whiteHi = [255, 255, 255];
      var shP = k === 1 ? { dur: 640, amp: 17.0, rot: 1.85 } : (k === 2 ? { dur: 740, amp: 18.6, rot: 2.00 } : { dur: 860, amp: 20.0, rot: 2.15 });
      startShakeParams(shP, now, 50 + k);
      if (k === 1) {
        glass.shattered = false; genCracks(1, pt);
        rings.push({ t0: now, x: pt.x, y: pt.y, rgb: whiteRgb, rgbHi: whiteHi, dur: 620, maxR: r.w * 1.05 });
        spawnHitSparks(pt, 26, 0.9);
        try { runDecisive(function () { sfx.sharkHit(1); }, 'poseidon-shark-hit1'); } catch (e) {}
      } else if (k === 2) {
        genCracks(2, pt);
        rings.push({ t0: now, x: pt.x, y: pt.y, rgb: whiteRgb, rgbHi: whiteHi, dur: 680, maxR: r.w * 1.45 });
        spawnHitSparks(pt, 40, 1.1);
        try { runDecisive(function () { sfx.sharkHit(2); }, 'poseidon-shark-hit2'); } catch (e) {}
      } else {
        glass.area = glassArea(); glass.origin = pt; glass.level = 3; glass.shattered = true; glass.cracks = [];
        spawnShards(pt, now);
        spawnHitSparks(pt, 70, 1.5);
        rings.push({ t0: now, x: r.x + r.w / 2, y: r.y + r.h / 2, rgb: whiteRgb, rgbHi: whiteHi, dur: 780, maxR: Math.max(r.w, H * 0.55) * 1.15 });
        rings.push({ t0: now + 60, x: pt.x, y: pt.y, rgb: [150, 234, 255], rgbHi: whiteHi, dur: 700, maxR: r.w * 1.8 });
        flashScreen = { t0: now, dur: 420 };
        shatterCount++; stats.shatters = shatterCount;
        try { runDecisive(function () { sfx.sharkHit(3); }, 'poseidon-shark-hit3-shatter'); } catch (e) {}
      }
      ensureLoop();
    }
    /* 3타 파쇄 직후 — 자동 모드(자연 WILD×4 잭팟 · 단독 5단계 하이라이트) 피날레. runAllRedmaJackpot은 defer로 직접 이어받음 */
    function sharkFinale() {
      try { flash(); } catch (e) {}
      try { poseidonHeroShow(); } catch (e) {}
      try { bigShake(); } catch (e) {}
      try { FX.coinMegaBurst(); FX.fireworks(3); FX.goldShower(2400); } catch (e) {}
    }
    function finishSmash() {
      if (!smash) return;
      var s = smash; smash = null;
      if (!s.defer) sharkFinale();
      try { s.resolve({ defer: s.defer, auto: s.auto, hits: smashCount, shatters: shatterCount }); } catch (e) {}
    }
    function sharkSmash(opt) {
      opt = opt || {};
      if (smash) return smash.promise;
      if (!baseRect) refreshBaseRect();
      if (stage !== 5) { stage = 5; Sea.sharkEnter(); }
      var now = performance.now();
      var t1 = now + 460, t2 = now + 1500, t3 = now + 2640;
      smash = { t0: now, defer: !!opt.deferFinale, auto: !!opt.auto, hits: [{ k: 1, side: 'left', tHit: t1 }, { k: 2, side: 'right', tHit: t2 }, { k: 3, side: 'left', tHit: t3 }] };
      smash.promise = new Promise(function (res) { smash.resolve = res; });
      clearSmashTimers();
      Sea.sharkLunge('left', 460, 1);
      smashTimers.push(setTimeout(function () { if (smash) Sea.sharkLunge('right', 520, 2); }, t2 - 520 - now));
      smashTimers.push(setTimeout(function () { if (smash) Sea.sharkLunge('left', 520, 3); }, t3 - 520 - now));
      smashTimers.push(setTimeout(function () { if (smash) doSmashHit(1); }, t1 - now));
      smashTimers.push(setTimeout(function () { if (smash) doSmashHit(2); }, t2 - now));
      smashTimers.push(setTimeout(function () { if (smash) doSmashHit(3); }, t3 - now));
      smashTimers.push(setTimeout(function () { finishSmash(); }, t3 + 260 - now));
      ensureLoop();
      return smash.promise;
    }
    function sharkEnter() {
      clearStrike2();                         /* v37 — 상어(5단계) 진입 시 예약된 2타 번개는 취소 */
      var now = performance.now();
      if (!shake) refreshBaseRect();
      stage = 5;
      Sea.sharkEnter(); stats.sharkEnters++; stats.lastStage = 5; stats.stagesSeen[5] = (stats.stagesSeen[5] || 0) + 1;
      /* v36 — 상어 출현 순간 주변 바다 생물이 놀라 흩어짐 */
      try { if (Sea.scare) Sea.scare(baseRect ? baseRect.x + baseRect.w * 0.5 : null, baseRect ? baseRect.y + baseRect.h * 0.5 : null, 2); } catch (e) {}
      ensureLoop();
      if (holdSmash) { holdSmash = false; return; }   /* runAllRedmaJackpot 15초 빌드업: 잭팟 완성 순간에 sharkSmash가 직접 발동 */
      clearSmashTimers();
      smashTimers.push(setTimeout(function () { if (stage === 5 && !smash && !glass.shattered) sharkSmash({ auto: true }); }, 750));
    }
    function holdAutoSmash() { holdSmash = true; }
    function waitSharkSmash() { return smash ? smash.promise : Promise.resolve({ none: true }); }

    /* ---------- 진동 ---------- */
    function startShake(n, now) { startShakeParams(STAGE_FX[n].shake, now, n); }
    function applyShake(now) {
      if (!shake) return;
      var t = now - shake.t0;
      if (t >= shake.dur) {
        shakeStat.actualMs = Math.round(t);
        shake = null;
        monitorEl.style.transform = '';
        return;
      }
      var p = t / 1000;
      var env = Math.exp(-p / 0.18) * Math.max(0, 1 - Math.pow(t / shake.dur, 3));
      /* 부드러운 사각 진동(soft-square): 어떤 프레임레이트(60·30fps)에서도 초반 강진이 확실히 잡히도록 */
      function sq(t, f, a, b) {
        var s = Math.sin(TWO_PI * f * t + a);
        var v = Math.tanh ? Math.tanh(2.4 * s) : (2.4 * s) / (1 + Math.abs(2.4 * s));
        return v * (0.92 + 0.08 * Math.sin(TWO_PI * 2 * f * t + b));
      }
      var dx = shake.amp * env * sq(p, 8.5, shake.ph0, shake.ph1);
      var dy = shake.amp * env * sq(p * 1.06, 7.8, shake.ph2, shake.ph3);
      var rot = shake.rotAmp * env * sq(p * 0.9, 5.9, shake.ph4, shake.ph5);
      shake.curDx = dx; shake.curDy = dy; shake.curRot = rot;
      monitorEl.style.transform = 'translate3d(' + dx.toFixed(2) + 'px,' + dy.toFixed(2) + 'px,0) rotate(' + rot.toFixed(3) + 'deg)';
      if (Math.abs(dx) > shakeStat.peakDx) shakeStat.peakDx = Math.abs(dx);
      if (Math.abs(dy) > shakeStat.peakDy) shakeStat.peakDy = Math.abs(dy);
      if (Math.abs(rot) > shakeStat.peakRot) shakeStat.peakRot = Math.abs(rot);
    }

    /* ---------- 메인 루프 ---------- */
    function ensureLoop() {
      if (running) return;
      running = true; lastNow = 0;
      raf = requestAnimationFrame(tick);
    }
    function tick(now) {
      raf = 0;
      try {
        tickFrame(now);
      } catch (e) {
        /* v36 — 어떤 그리기 오류에도 루프가 죽어 '상어 출현 후 릴판 멈춤'처럼 보이지 않도록 방어 */
        running = false; lastNow = 0;
        try { monitorEl.style.transform = ''; } catch (e2) {}
        try { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.clearRect(0, 0, W, H); } catch (e3) {}
      }
    }
    function tickFrame(now) {
      var dt = lastNow ? Math.min(50, now - lastNow) : 16.7; lastNow = now;
      if (W !== window.innerWidth || H !== window.innerHeight) resize();

      applyShake(now);
      if (!shake) refreshBaseRect();
      else if (!baseRect) baseRect = { x: 0, y: 0, w: monitorEl.clientWidth, h: monitorEl.clientHeight };

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, W, H);
      lastChannelK = 0;

      var i;
      for (i = strikes.length - 1; i >= 0; i--) { if (now - strikes[i].t0 > STRIKE_LIFE) strikes.splice(i, 1); }
      for (i = 0; i < strikes.length; i++) drawStrike(strikes[i], now);
      /* 5단계 상어 돌진 컷인 → 유리 균열 → 유리 파편 */
      drawSharkCutin(now);
      drawCrackSet(now);
      drawShards(now, dt);
      drawRings(now);

      /* 테두리 전기 아크 — 흔들리는 릴판에 붙어 함께 흔들리도록 같은 변환 적용 */
      if (stage >= 1) {
        updateArcs(now, dt);
        var b = baseRect;
        if (b) {
          var cx = b.x + b.w / 2, cy = b.y + b.h / 2;
          var sdx = shake ? shake.curDx : 0, sdy = shake ? shake.curDy : 0, srot = shake ? shake.curRot : 0;
          ctx.save();
          ctx.translate(cx + sdx, cy + sdy);
          ctx.rotate(srot * Math.PI / 180);
          ctx.translate(-cx, -cy);
          drawArcs(now);
          ctx.restore();
          stats.arcFrames++;
        }
      } else { arcs.length = 0; pulses.length = 0; zaps.length = 0; }

      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      drawSparks(now, dt);
      /* 3타 파쇄 순간 전체 화면 섬광 */
      if (flashScreen) {
        var fa = now - flashScreen.t0;
        if (fa >= 0 && fa < flashScreen.dur) {
          var fk = Math.exp(-fa / 95) * Math.min(1, (flashScreen.dur - fa) / 60);
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = 'rgba(210,246,255,' + (0.55 * fk).toFixed(3) + ')';
          ctx.fillRect(0, 0, W, H);
          ctx.globalCompositeOperation = 'source-over';
        } else if (fa >= flashScreen.dur) flashScreen = null;
      }

      if (stage >= 1 || strikes.length || arcs.length || sparks.length || rings.length || shake || smash || glass.level || glass.shards.length || flashScreen) {
        raf = requestAnimationFrame(tick);
      } else {
        running = false; lastNow = 0;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);
      }
    }

    /* ---------- 공개 제어 ---------- */
    /* v37 — 번개 1타 발사(seq 1 = 1타 · 2 = 2타). 2타는 꽂히는 자리·시작 기울기를 1타와 다르게 새로 그린다 */
    function fireStrike(n, seq) {
      if (!STAGE_FX[n] || !STAGE_FX[n].dispK) return;
      var now = performance.now();
      if (!shake) refreshBaseRect();
      var fx = STAGE_FX[n];
      stage = n;
      var st = { t0: now, stage: n, gen: -1, bolts: [], clouds: [], seq: seq || 1, side: Math.random() < 0.5 ? -1 : 1 };
      var cw = W, ch = H, count = n === 4 ? 7 : 3 + n;
      for (var i = 0; i < count; i++) {
        st.clouds.push({ x: rnd(-0.05, 1.05) * cw, y: rnd(-0.02, 0.26) * ch, r: rnd(0.20, 0.46) * Math.min(cw, ch * 0.8), pal: palOf(n, 0), a: rnd(0.55, 1) });
      }
      genStrikeGeometry(st);
      strikes.push(st);
      spawnRings(st, now);
      spawnSparks(st, now);
      startShake(n, now);
      /* v36 — 번개가 내리꽂는 정확한 순간, 주변 물고기·거북이·해파리가 놀라 사방으로 흩어져 도망(3단계 이상) */
      if (n >= 3) { try { var hb = st.bolts[0]; if (hb && Sea.scare) Sea.scare(hb.ix, hb.iy, n); } catch (e) {} }
      /* 천둥 — SFX_GATE 결정적 효과음 통과 구간(runDecisive) 안에서 호출 → 천장 리미터 경유 (2타는 살짝 낮게) */
      try {
        runDecisive(function () { sfx.thunder(fx.thunder * (seq === 2 ? 0.92 : 1), 0); if (n === 4) sfx.thunder(fx.thunder * 0.6, 0.13); if (n === 3) sfx.thunder(fx.thunder * 0.55, 0.10); }, 'poseidon-thunder-' + n + (seq === 2 ? '-2' : ''));
      } catch (e) {}
      stats.strikes++; stats.lastStage = n; stats.lastStrikeAt = now; stats.stagesSeen[n] = (stats.stagesSeen[n] || 0) + 1;
      if (seq === 2) { stats.secondStrikes = (stats.secondStrikes || 0) + 1; stats.lastSecondAt = now; }
      ensureLoop();
    }
    function strike(n) {
      clearStrike2();                         /* v37 — 새 번개 요청이 오면 예약된 2타는 먼저 취소(중복 발사 방지) */
      if (n === 5) { sharkEnter(); return; }
      if (!STAGE_FX[n] || !STAGE_FX[n].dispK) return;
      fireStrike(n, 1);
      /* v37 — 1~4단계는 1타 → 약 0.56~0.60초 쉬었다가 같은 색 2타 (2타 예약은 off()·새 strike()·상어 진입·단계 변경 시 clearTimeout 으로 즉시 취소) */
      if (STRIKE2_MS[n]) {
        strike2Stage = n; strike2Due = performance.now() + STRIKE2_MS[n];
        var mySeq = ++strike2Seq;
        strike2Timer = setTimeout(function () {
          strike2Timer = 0;
          if (strike2Seq !== mySeq || strike2Stage !== n || stage !== n) return;   /* 그 사이 off()·다른 단계·새 strike()가 끼어들면 폐기(유령 번개 0) */
          strike2Stage = 0; strike2Due = 0;
          fireStrike(n, 2);
        }, STRIKE2_MS[n]);
      }
    }
    function setStage(n) {
      if (strike2Stage && strike2Stage !== n) clearStrike2();   /* v37 — 다른 단계로 바뀌면 예약된 2타 취소(같은 단계 재동기화는 유지) */
      if (n === 5) { clearStrike2(); if (stage !== 5) sharkEnter(); return; }
      if (!STAGE_FX[n]) return;
      stage = n; ensureLoop();
    }
    function off() {
      clearStrike2();                         /* v37 — 예약된 2타 번개 타이머 즉시 취소(끈 뒤 유령 번개 금지) */
      stage = 0; arcsStage = -1;
      clearSmashTimers();
      if (smash) { try { smash.resolve({ aborted: true }); } catch (e) {} smash = null; }
      strikes.length = 0; arcs.length = 0; sparks.length = 0; rings.length = 0; pulses.length = 0; zaps.length = 0;
      glass.level = 0; glass.shattered = false; glass.cracks = []; glass.shards = []; glass.rim = []; glass.origin = null; glass.area = null;
      flashScreen = null; lastChannelK = 0;
      shake = null;
      monitorEl.style.transform = '';
      try { Sea.sharkExit(); } catch (e) {}
      try { poseidonHeroHide(); } catch (e) {}
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      running = false; lastNow = 0;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, W, H);
      stats.offs++; stats.lastOffAt = performance.now();
    }
    function status() {
      var seaS = null; try { seaS = Sea.status(); } catch (e) {}
      return {
        enabled: true, stage: stage, running: running, channelK: +lastChannelK.toFixed(3),
        strikes: strikes.length, arcs: arcs.length, sparks: sparks.length, rings: rings.length, pulses: pulses.length, zaps: zaps.length,
        current: { style: 'v36-volumetric', pulses: pulses.length, zaps: zaps.length, pulseSpeed: pulses.length ? +Math.abs(pulses[0].v).toFixed(2) : 0 },
        shaking: !!shake, transform: monitorEl.style.transform || '',
        cur: shake ? { dx: +shake.curDx.toFixed(2), dy: +shake.curDy.toFixed(2), rot: +shake.curRot.toFixed(3) } : { dx: 0, dy: 0, rot: 0 },
        lastShake: shakeStat ? { stage: shakeStat.stage, dur: shakeStat.dur, peakDx: +shakeStat.peakDx.toFixed(2), peakDy: +shakeStat.peakDy.toFixed(2), peakRot: +shakeStat.peakRot.toFixed(3), actualMs: shakeStat.actualMs } : null,
        stats: { strikes: stats.strikes, offs: stats.offs, arcFrames: stats.arcFrames, arcDraws: stats.arcDraws, hits: stats.hits || 0, shatters: stats.shatters || 0, sharkEnters: stats.sharkEnters || 0, lastStage: stats.lastStage, lastStrikeAt: stats.lastStrikeAt, lastOffAt: stats.lastOffAt, stagesSeen: JSON.parse(JSON.stringify(stats.stagesSeen)), secondStrikes: stats.secondStrikes || 0, lastSecondAt: stats.lastSecondAt || 0 },
        seq2: { pending: !!strike2Timer, stage: strike2Stage, inMs: strike2Timer ? Math.max(0, Math.round(strike2Due - performance.now())) : null, gapMs: STRIKE2_MS[strike2Stage || stage] || 0 },
        palette: stage >= 1 ? [PAL[stage][0].main, PAL[stage][1] ? PAL[stage][1].main : null] : [],
        glass: { level: glass.level, shattered: glass.shattered, cracks: glass.cracks.length, shards: glass.shards.length, rim: glass.rim.length, origin: glass.origin ? { x: Math.round(glass.origin.x), y: Math.round(glass.origin.y), side: glass.origin.side } : null },
        smash: smash ? { active: true, defer: smash.defer, auto: smash.auto, elapsed: Math.round(performance.now() - smash.t0), hits: smash.hits.map(function (h) { return { k: h.k, side: h.side, inMs: Math.round(h.tHit - performance.now()), hit: !!h.impact }; }) } : null,
        shark: seaS ? seaS.shark : null,
        flashScreen: !!flashScreen,
        canvas: { cls: cv.className, w: cv.width, h: cv.height, display: getComputedStyle(cv).display, z: getComputedStyle(cv).zIndex },
        baseRect: baseRect ? { x: +baseRect.x.toFixed(1), y: +baseRect.y.toFixed(1), w: +baseRect.w.toFixed(1), h: +baseRect.h.toFixed(1) } : null
      };
    }
    /* 검증용 — 캔버스에 남은 잉크(알파>8 픽셀 수 / 알파 합) */
    function ink() {
      try {
        var d = ctx.getImageData(0, 0, cv.width, cv.height).data;
        var count = 0, sum = 0;
        for (var i = 3; i < d.length; i += 4) { if (d[i] > 8) { count++; sum += d[i]; } }
        return { count: count, sum: sum, w: cv.width, h: cv.height };
      } catch (e) { return { err: String(e), count: -1, sum: -1 }; }
    }
    return { strike: strike, setStage: setStage, off: off, status: status, ink: ink, sharkSmash: sharkSmash, sharkEnter: sharkEnter, holdAutoSmash: holdAutoSmash, waitSharkSmash: waitSharkSmash };
  })();

  /* ============================================================
     릴 구성 · 레이아웃
     ============================================================ */
  var INIT_GRID = [
    [6, 3, 2, 1],
    [4, 0, 7, 3],
    [2, 5, 0, 6],
    [1, 7, 4, 5]
  ];
  function cellHTML(sym) {
    var name = SYMS[sym];
    return '<div class="cell" data-sym="' + name + '"><img src="' + ICON_DIR + name + '.webp" alt="" draggable="false"></div>';
  }
  (function initReels() {
    for (var c = 0; c < 4; c++) {
      var reel = document.createElement('div');
      reel.className = 'reel'; reel.setAttribute('data-col', String(c));
      var strip = document.createElement('div');
      strip.className = 'reel-strip';
      var html = '';
      for (var r = 0; r < 4; r++) html += cellHTML(INIT_GRID[r][c]);
      strip.innerHTML = html;
      reel.appendChild(strip);
      reelsEl.appendChild(reel);
      reelEls.push(reel); stripEls.push(strip);
    }
    layout();
  })();

  function layout() {
    if (!reelEls.length) return;
    var gap = parseFloat(getComputedStyle(reelsEl).columnGap) || 6;
    var w = reelEls[0].clientWidth || 0;
    var firstCell = stripEls[0].firstElementChild;
    var cellH = firstCell ? firstCell.offsetHeight : w;
    pitch = cellH + gap;
    reelsEl.style.setProperty('--pitch', pitch + 'px');
    Mood.resize();
    if (lastResult && lastResult.lines && lastResult.lines.length && linesSvg.childNodes.length) drawWinLines(lastResult);
  }
  window.addEventListener('resize', function () { layout(); });
  if (window.ResizeObserver) { try { new ResizeObserver(function () { layout(); }).observe(reelsEl); } catch (e) {} }

  function cellAt(r, c) { var s = stripEls[c]; return s ? s.children[r] : null; }
  function cellCenter(idx) {
    var r = idx >> 2, c = idx & 3;
    var el = cellAt(r, c);
    var rr = reelsEl.getBoundingClientRect();
    if (!el) return [0, 0];
    var cr = el.getBoundingClientRect();
    return [cr.left + cr.width / 2 - rr.left, cr.top + cr.height / 2 - rr.top];
  }
  function cellCenterViewport(idx) {
    var r = idx >> 2, c = idx & 3;
    var el = cellAt(r, c);
    if (!el) return { x: 0, y: 0 };
    var cr = el.getBoundingClientRect();
    return { x: cr.left + cr.width / 2, y: cr.top + cr.height / 2 };
  }

  /* ---------- 무대 단계 ---------- */
  var STAGE_NAMES = ['', '화이팅', '가~즈아', '거의 다 왔어요.', '눈앞이에요', '잭팟~~ 기도'];
  /* 예고 단계 색(지속) — 0 시안 / 1 빨강 · 2 주황 · 3 노랑 · 4 초록 · 5 파랑.
     한 판이 끝나도 색은 유지되고, 더 높은 단계로 넘어갈 때만 바뀐다.
     실전에서 예시 스톱(꽝 · 0원)이면 0(시안)으로, 5단계 잭팟 완주 후에도 0(시안)으로 서서히 복귀. */
  var activeStage = 0, stageSpins = 0;
  var realStageGap = 0;   /* v44: 정식 모드 — 예시 종료 뒤 다음 1단계 진입까지 남은 쿨다운 스핀 */
  var spinSeq = 0;        /* v50: 스핀 번호 — 단계 전이 기록(stageTransitions)용 */
  var stageTransitions = [];   /* v50: 검증용 단계 전이 로그(최근 200건) — 일반 사다리 / WILD×4 예외 / 종료 복귀 구분 */
  /* v16 — 예시 진행 표시: activeStage 1~5 동안 상단에 '● ON N단계 예시중...' 고정 표시(천천히 깜빡임 · CSS stageDemoPulse),
     예시 종료(activeStage === 0) 되면 즉시 hidden 으로 깔끔하게 숨긴다 (보너스 지급 전·중 모두 포함) */
  function renderStageDemoNote(level) {
    if (!stageDemoNoteEl) return;
    var lv = level | 0;
    if (lv < 1 || lv > 5) {
      stageDemoNoteEl.hidden = true;
      stageDemoNoteEl.removeAttribute('data-stage');
      return;
    }
    stageDemoNoteEl.setAttribute('data-stage', String(lv));
    if (stageDemoTextEl) stageDemoTextEl.textContent = lv + '단계 예시중...';
    stageDemoNoteEl.hidden = false;
  }
  function applyStageVisual(level) {
    renderStageDemoNote(level);
    if (level === 0) { app.removeAttribute('data-stage'); Mood.reset(); return; }
    app.setAttribute('data-stage', String(level));
    /* v38 — 카지노 로열도 기준 단계 팔레트(1 빨강 · 2 주황 · 3 노랑 · 4 초록 · 5 파랑)로 통일 (야인시대·적토마와 동일) */
    if (level === 1) Mood.set({ palette: 'red', halo: 1.25, dual: 0 });
    else if (level === 2) Mood.set({ palette: 'orange', halo: 1.55, dual: 0 });
    else if (level === 3) Mood.set({ palette: 'yellow', halo: 1.95, dual: 1 });
    else if (level === 4) Mood.set({ palette: 'green', halo: 2.35, dual: 1 });
    else if (level === 5) Mood.set({ palette: 'blue', halo: 2.75, dual: 1 });
  }
  function setActiveStage(level, cause) {
    var lv = clamp(level | 0, 0, 5);
    var prev = activeStage;
    if (lv !== activeStage) stageSpins = 0;
    activeStage = lv;
    /* v50: 단계가 바뀐 순간을 기록 — 0→2 직행 0건 검증과 WILD×4 예외(5단계) 구분에 쓴다 */
    if (lv !== prev) {
      stageTransitions.push({ spin: spinSeq, from: prev, to: lv, cause: cause || 'set' });
      if (stageTransitions.length > 200) stageTransitions.shift();
    }
    /* v49 — 멀티 4분할(multi.html): 예시 단계 점등/상승(1~5)과 종료(0)를 부모에 알린다 → 금빛 테두리·소리 자동 포커스 */
    if (EMBED_MULTI && lv !== prev) {
      try { if (window.parent && window.parent !== window) window.parent.postMessage({ source: 'redgame-slot', type: 'rg-stage', machine: MACHINE, stage: lv }, '*'); } catch (e) {}
    }
    applyStageVisual(activeStage);
    Bgm.setStage(activeStage);   /* 0→5단계 배경음악 크로스페이드 — 단계가 끝날 때까지 계속 */
    /* v34 — 2호기 포세이돈 전용: 단계 진입 순간 3D 볼류메트릭 번개·강진동·테두리 지지직 잔상 (다른 머신은 no-op) */
    if (IS_POSEIDON) {
      if (lv >= 1 && lv > prev) Storm.strike(lv);
      else if (lv === 0) Storm.off();
      else if (lv >= 1) Storm.setStage(lv);
    }
    /* v35 — 4호기 카지노 로열 전용: 단계 진입 건배럴·레이저 스캔 + 서치라이트 (다른 머신은 no-op) */
    if (IS_CASINO) {
      if (lv === 0) { CasinoFx.off(); casinoHeroHide(); }
      else if (lv > prev) CasinoFx.setStage(lv, prev);
      else if (lv === curStageForFx) CasinoFx.sync();
      curStageForFx = lv;
    }
  }
  var curStageForFx = 0;
  function enterStage(n, cause) {
    if (n < 1 || n > 5) return;
    /* 색 점등은 오름차순으로만 — 이미 켜진 상위 단계 색은 낮은 예고에 덮이지 않는다 */
    if (n > activeStage) setActiveStage(n, cause || 'enter');
    /* v24: 축하 배너는 enterStage에서 무조건 띄우지 않고, 실제 '레드마 4개(가로/세로/대각선)'가 착지한 순간에만 띄움 */
    /* v12: 홀드 중에는 상위 단계가 켜져 있으므로 칩·화면 연출도 상위 단계를 유지(강등 표시 금지) */
    var show = Math.max(n, activeStage);
    stageChip.hidden = false;
    stageStep.textContent = show + '단계';
    stageName.textContent = STAGE_NAMES[show];
    stageChip.classList.remove('pop'); void stageChip.offsetWidth; stageChip.classList.add('pop');
    /* 3단계+ 화면 진동·스캔라인은 이 스핀 동안만 (data-live) — 지속 색(data-stage)과 분리해 idle 에서는 멈춤 */
    if (show >= 3) app.setAttribute('data-live', '1');
    if (n === 1 && show === 1) Mood.pulseCyan();
    if (show === 4) finalBadge.hidden = false;
    else if (show === 5) finalBadge.hidden = true;
    setHoofStage(show);
    stageSfx(n);
  }
  var stageLoop = null;
  function stopStageSfx() { if (stageLoop) { clearInterval(stageLoop); stageLoop = null; } }
  function stageSfx(n) {
    stopStageSfx();
    if (!state.sound) return;
    if (sfxBlock('stageSfx:' + n)) return;      /* v14 B안: 1~5단계 음악 중 단계 진입음(heart·drone·riser·whinny·neigh·pulse) 무음 */
    if (n === 1) { sfx.heart(0, 1.0); }
    else if (n === 2) { sfx.drone(0); sfx.heart(0, 1.05); sfx.heart(0.42, 0.95); }
    else if (n === 3) { sfx.heart(0, 0.9); playSample('whinny', 0.45); }
    else if (n === 4) {
      sfx.riser(0.9, 0, 0.04);
      playSample('neigh', 0.42);
      stageLoop = setInterval(function () {
        if (!state.sound) return;
        sfx.heart(0, 0.6); sfx.heart(0.14, 0.5);
        sfx.pulse(0.2, 1046, 0.024); sfx.pulse(0.3, 1319, 0.024); sfx.pulse(0.4, 1568, 0.024);
        sfx.riser(0.5, 0.1, 0.03);
      }, 480);
    }
  }
  /* v50 — 정식 운영(TEST_DEMO_CYCLE=false) 순차 사다리: 자연 예고 단계는 현재 단계 + 1 을 넘지 못한다
     · 0단계: ≥1,750(planTeaser 2+) 결과도 2단계로 직행하지 않고 반드시 1단계(빨강)만 먼저 점등 (0→1)
     · 1단계 활성 중: ≥1,750 결과에서 1→2 자연 승급 (2단계 이상으로는 오르지 않음 · 상한 REAL_STAGE_MAX=2)
     · 예시 종료 뒤 쿨다운(realStageGap) 중에는 plan 0 (기존 v44 그대로)
     · 반환 { plan, gap } — gap 은 0단계 쿨다운 중일 때만 1 감소 */
  function realStagePlan(planned, curStage, gapNow) {
    var st = curStage | 0, g = gapNow | 0, p = planned | 0;
    if (st === 0 && g > 0) return { plan: 0, gap: g - 1 };
    return { plan: Math.min(p, REAL_STAGE_MAX, st + 1), gap: g };
  }
  /* v44 — 정식 모드 예시 종료: 기본색(0)으로 복귀하고 다음 1단계 진입까지 쿨다운을 건다 */
  function retireRealStage() {
    realStageGap = REAL_STAGE_GAP_MIN + Math.floor(Math.random() * (REAL_STAGE_GAP_MAX - REAL_STAGE_GAP_MIN + 1));
    if (activeStage !== 0) setActiveStage(0, 'retire');
    applyStageVisual(0);
  }
  function resetStage() {
    app.removeAttribute('data-reach');
    app.removeAttribute('data-live');
    stageChip.hidden = true; finalBadge.hidden = true;
    stopStageSfx(); stopReachTension(); stopAllSlipTension(); Bgm.duck(false);
    reachState.on = false; reachState.rows = [];
    setHoofStage(0);
    for (var c = 0; c < 4; c++) reelEls[c].classList.remove('spot', 'reach-spot', 'reach-rolling');
    var rl = reelsEl.querySelectorAll('.cell.reach-lit');
    for (var i = 0; i < rl.length; i++) rl[i].classList.remove('reach-lit');
    reelsEl.classList.remove('has-reach');
    for (var j = 0; j < 4; j++) if (stripEls[j]) stripEls[j].style.removeProperty('--reach-loop');
    /* 예고 색(activeStage)은 판이 끝나도 그대로 유지 — 0일 때만 기본 시안 */
    applyStageVisual(activeStage);
  }
  function spotlightExpect(colFinals) {
    /* 3단계: 아직 돌고 있는 3·4열 중 백마(챔피언)·WILD가 기대되는 열 강조 */
    var spots = [];
    for (var c = 2; c < 4; c++) {
      var col = colFinals[c];
      for (var r = 0; r < 4; r++) { if (col[r] === 6 || col[r] === 7) { spots.push(c); break; } }
    }
    if (!spots.length) spots.push(3);
    for (var i = 0; i < spots.length; i++) reelEls[spots[i]].classList.add('spot');
  }

  /* ============================================================
     릴 회전 · 열별 순차 착지
     ============================================================ */
  /* 4열 착지 완료 감지 — 1·2·3·4열 전부 착지한 순간 딱 1번만 가로 파동 발동 (열별 발동 0) */
  var landState = { mask: 0, fired: false, strength: 1 };
  function startReelSpin() {
    landState.mask = 0; landState.fired = false; landState.strength = 1;
    reelsEl.classList.remove('all-redma-win');
    for (var c = 0; c < 4; c++) {
      var reel = reelEls[c], strip = stripEls[c];
      reel.classList.remove('landed', 'landing', 'tremor', 'spot', 'spinning', 'wild-aura', 'slip-hold');
      void reel.offsetWidth;
      var html = '';
      for (var i = 0; i < 8; i++) html += cellHTML((Math.random() * 8) | 0);
      strip.style.animation = '';
      strip.style.transition = 'none';
      strip.style.transform = '';
      strip.innerHTML = html;
      reel.classList.add('spinning');
      void strip.offsetWidth;
    }
  }

  /* v15(3D빔): 슬립으로 어긋난 1칸이 여러 바퀴(opt.turns × 8심볼) 고속 → 중속 → 슬로우 감속으로 돌다가 레드마(WILD)에서 '찰칵' 멈춘다
     opt: { turns: 바퀴 수, fromSym: 시작 심볼, onDone: 착지 콜백 } · ms: 회전 총 시간 */
  function rollCellToWild(cell, sym, ms, opt) {
    opt = opt || {};
    if (!cell) { if (opt.onDone) setTimeout(opt.onDone, ms || 600); return; }
    var name = SYMS[sym];
    var dur = Math.max(400, ms || 630);
    var NS = SYMS.length;                              /* 8심볼 = 1바퀴 */
    var turns = Math.max(2, opt.turns || 4);
    var N = turns * NS;                                /* 심볼 칸 수 이동량 */
    var seq = [opt.fromSym == null ? 0 : opt.fromSym]; /* 0번 = 지금 보이는 어긋난 심볼 (이어서 굴러가 자연스럽게 연결) */
    var prev = seq[0];
    for (var k = 1; k < N; k++) {
      var s = (Math.random() * NS) | 0;
      if (s === prev) s = (s + 1 + ((Math.random() * (NS - 1)) | 0)) % NS;
      seq.push(s); prev = s;
    }
    seq.push(sym);                                     /* 마지막 칸 = WILD */
    var h = cell.clientHeight || 60;
    var gap = Math.max(0, (pitch || 0) - h);
    var step = h + gap;
    var roll = document.createElement('div');
    roll.className = 'slip-roll';
    for (var q = 0; q < seq.length; q++) {
      var im = document.createElement('img');
      im.src = ICON_DIR + SYMS[seq[q]] + '.webp'; im.alt = ''; im.draggable = false;
      im.className = 'slip-seq';
      im.style.transform = 'translate3d(0,' + (q * step) + 'px,0)';
      roll.appendChild(im);
    }
    var oldImg = cell.querySelector('img');
    cell.classList.add('slip-rolling');
    if (oldImg) oldImg.classList.add('slip-out');
    cell.appendChild(roll);
    /* 속도 프로파일: 0~a 고속(1.0) → a~b 중속(0.36) → b~1 초긴장 감속(v2·(1-x)^1.8 → 0) */
    var a = 0.42, b = 0.68, v2 = 0.36, pw = 2.8;
    var I1 = a, I2 = (b - a) * v2, I3 = v2 * (1 - b) / pw, IT = I1 + I2 + I3;
    function prog(u) {
      if (u <= a) return (u) / IT;
      if (u <= b) return (I1 + (u - a) * v2) / IT;
      var x = (u - b) / (1 - b);
      return (I1 + I2 + v2 * (1 - b) * (1 - Math.pow(1 - x, pw)) / pw) / IT;
    }
    var t0 = performance.now(), done = false;
    function fin() {
      if (done) return; done = true;
      roll.style.filter = 'none';
      roll.style.transform = 'translate3d(0,' + (-N * step) + 'px,0)';
      if (opt.onDone) { try { opt.onDone(); } catch (e) {} }
    }
    function frame(now) {
      if (done) return;
      var u = clamp((now - t0) / dur, 0, 1);
      var pos = prog(u) * N;
      roll.style.transform = 'translate3d(0,' + (-pos * step).toFixed(2) + 'px,0)';
      /* 속도에 비례한 모션 블러 (px/초 → blur px) */
      var v = (u < a ? 1 : (u < b ? v2 : v2 * Math.pow(1 - (u - b) / (1 - b), 1.8))) / IT * N * step / (dur / 1000);
      var bl = Math.min(3.2, v / 1500);
      roll.style.filter = bl > 0.35 ? 'blur(' + bl.toFixed(2) + 'px)' : 'none';
      if (u < 1) requestAnimationFrame(frame); else fin();
    }
    requestAnimationFrame(frame);
    setTimeout(function () { if (!done && performance.now() - t0 >= dur + 260) fin(); }, dur + 400);   /* rAF 지연 대비 안전망 */
  }

  /* v13: 1칸 슬립 대기 — 금빛 맥동(slipPulse)·미세 진동(tremor)과 함께 점점 빨라지는 미니 클롭/하트 틱(240→110ms) + BGM duck 0.75 */
  var slipTension = {}, slipTensionCount = 0;
  function startSlipTension(col, durMs) {
    stopSlipTension(col);
    if (state.sound) { try { Bgm.duck(true, SLIP_DUCK_MUL); } catch (e) {} }
    var st = { on: true, t0: performance.now(), dur: Math.max(200, durMs || 1500), timer: null, tick: 0 };
    slipTension[col] = st;
    slipTensionCount++;
    function tick() {
      if (!st.on) return;
      var el = performance.now() - st.t0;
      if (el >= st.dur) return;
      var pl = clamp(el / st.dur, 0, 1);
      var p = Math.pow(pl, 1.55);   /* v15: 초반엔 느긋하게, 마지막에 바짝 조여드는 가속 틱 */
      var per = Math.round(SLIP_TICK_MS.from - (SLIP_TICK_MS.from - SLIP_TICK_MS.to) * p);   /* 320ms → 90ms */
      if (state.sound) {
        try {
          sfx.clop(0, 0.44 + 0.22 * p, 1.06 + p * 0.18);
          if (st.tick % 2 === 0) sfx.heart(0.012, 0.5 + 0.34 * p);
        } catch (e) {}
      }
      st.tick++;
      st.timer = setTimeout(tick, per);
    }
    tick();
    return st;
  }
  function stopSlipTension(col) {
    var st = slipTension[col]; if (!st) return;
    st.on = false; if (st.timer) { clearTimeout(st.timer); st.timer = null; }
    delete slipTension[col];
    slipTensionCount = Math.max(0, slipTensionCount - 1);
    if (slipTensionCount === 0) { try { Bgm.duck(false); } catch (e) {} }
  }
  function stopAllSlipTension() {
    for (var k in slipTension) { var st = slipTension[k]; st.on = false; if (st.timer) clearTimeout(st.timer); delete slipTension[k]; }
    slipTensionCount = 0;
    try { Bgm.duck(false); } catch (e) {}
  }

  function landColumn(c, finals, opt) {
    opt = opt || {};
    var m = opt.m || 3, dur = opt.dur || 300, mode = opt.mode || 'normal';
    return new Promise(function (resolve) {
      var reel = reelEls[c], strip = stripEls[c];
      reel.classList.remove('spinning', 'landed', 'reach-rolling');
      reel.classList.add('landing');
      if (mode === 'slip') {
        /* v12: 1칸만 어긋난 채 먼저 멈췄다가(opt.slipRow 행) → 그 1칸이 한 칸 더 돌며 레드마로 딸깍 */
        var sp = pitch || 60;
        var row = clamp(opt.slipRow == null ? 0 : opt.slipRow | 0, 0, 3);
        var X = opt.slipSym == null ? 6 : opt.slipSym;
        var slipped = finals.slice(); slipped[row] = X;
        var shtml = '';
        for (var sr = 0; sr < 4; sr++) shtml += cellHTML(slipped[sr]);
        for (var si = 0; si < m; si++) shtml += cellHTML((Math.random() * 8) | 0);
        strip.style.animation = 'none';
        strip.innerHTML = shtml;
        strip.style.transition = 'none';
        strip.style.transform = 'translate3d(0,' + (-m * sp) + 'px,0)';
        void strip.offsetWidth;
        var sdone = false, sphase = 1, sanim = null, snudge = null;
        var sframes = [{ transform: 'translate3d(0,' + (-m * sp) + 'px,0)' }, { transform: 'translate3d(0,0,0)' }];
        var stiming = { duration: dur, easing: 'cubic-bezier(.18,.86,.32,1)', fill: 'forwards' };
        if (strip.animate) { try { sanim = strip.animate(sframes, stiming); } catch (e) { sanim = null; } }
        if (!sanim) { strip.style.transition = 'transform ' + dur + 'ms ease-out'; strip.style.transform = 'translate3d(0,0,0)'; }
        function landedSlip() {
          if (sdone || sphase !== 1) return; sphase = 1.5;
          try { if (sanim) sanim.cancel(); } catch (e) {}
          strip.style.transition = 'none';
          strip.style.transform = '';
          var sh = ''; for (var r2 = 0; r2 < 4; r2++) sh += cellHTML(slipped[r2]);
          strip.innerHTML = sh;
          reel.classList.remove('landing'); reel.classList.add('landed', 'slip-hold');
          setTimeout(function () { reel.classList.remove('landed'); }, 440);
          sfx.stop(c, 1.0);
          if (opt.onSlip) { try { opt.onSlip(row); } catch (e) {} }
          var cell = strip.children[row];
          if (cell) cell.classList.add('slip-cell');
          var spinMs = opt.slipSpin != null ? opt.slipSpin : ((opt.slipPause == null ? 460 : opt.slipPause) + (opt.nudge == null ? 320 : opt.nudge));
          var turns = opt.slipTurns || 4;
          /* v15: 멈춘 1칸이 여러 바퀴 고속→중속→슬로우 감속으로 돌며 레드마로 '찰칵' — 회전 내내 금빛 맥동 + 미세 진동 + 가속 틱 + BGM duck 0.75 */
          reel.classList.add('tremor');
          startSlipTension(c, spinMs);
          (function () {
              var nms = spinMs;
              rollCellToWild(cell, finals[row], spinMs, { turns: turns, fromSym: opt.slipSym });
              snudge = setTimeout(function () {
              stopSlipTension(c);
              if (sdone) return; sdone = true;
              reel.classList.remove('tremor', 'landing', 'slip-hold');
              strip.style.transition = 'none'; strip.style.transform = '';
              var fh = ''; for (var r3 = 0; r3 < 4; r3++) fh += cellHTML(finals[r3]);
              strip.innerHTML = fh;
              reel.classList.add('landed');
              setTimeout(function () { reel.classList.remove('landed'); }, 460);
              landState.mask |= (1 << c);
              if (landState.mask === 15 && !landState.fired) {
                landState.fired = true;
                Mood.landPulse(c, landState.strength);
              }
              sfx.stop(c, 1.25);
              if (opt.onSnap) { try { opt.onSnap(row); } catch (e) {} }
              resolve();
              }, nms + 30);
          })();
        }
        if (sanim) sanim.onfinish = landedSlip;
        setTimeout(landedSlip, dur + 140);
        return;
      }
      var html = '';
      for (var r = 0; r < 4; r++) html += cellHTML(finals[r]);
      for (var i = 0; i < m; i++) html += cellHTML((Math.random() * 8) | 0);
      strip.style.animation = 'none';
      strip.innerHTML = html;
      var p = pitch || 60;
      strip.style.transition = 'none';
      strip.style.transform = 'translate3d(0,' + (-m * p) + 'px,0)';
      void strip.offsetWidth;
      var frames, timing;
      if (mode === 'superslow') {
        frames = [
          { transform: 'translate3d(0,' + (-m * p) + 'px,0)', offset: 0, easing: 'cubic-bezier(.16,.72,.28,1)' },
          { transform: 'translate3d(0,' + (-4 * p) + 'px,0)', offset: 0.46, easing: 'linear' },
          { transform: 'translate3d(0,' + (-4 * p) + 'px,0)', offset: 0.70, easing: 'cubic-bezier(.22,.64,.3,1)' },
          { transform: 'translate3d(0,0,0)', offset: 1 }
        ];
        timing = { duration: dur, fill: 'forwards' };
      } else if (mode === 'reach') {
        /* 리치 롱 스핀 → 슬로모션 감속 착지: 빠르게 구르다 단계적으로 느려지며 스르륵 정지 */
        frames = [
          { transform: 'translate3d(0,' + (-m * p) + 'px,0)', offset: 0, easing: 'cubic-bezier(.2,.66,.32,1)' },
          { transform: 'translate3d(0,' + (-4 * p) + 'px,0)', offset: 0.42, easing: 'cubic-bezier(.28,.12,.4,1)' },
          { transform: 'translate3d(0,' + (-1 * p) + 'px,0)', offset: 0.74, easing: 'cubic-bezier(.34,.06,.46,1)' },
          { transform: 'translate3d(0,0,0)', offset: 1 }
        ];
        timing = { duration: dur, fill: 'forwards' };
      } else {
        frames = [{ transform: 'translate3d(0,' + (-m * p) + 'px,0)' }, { transform: 'translate3d(0,0,0)' }];
        timing = { duration: dur, easing: (mode === 'slow' ? 'cubic-bezier(.13,.64,.24,1)' : 'cubic-bezier(.18,.86,.32,1)'), fill: 'forwards' };
      }
      var done = false, anim = null, tremorTimer = null;
      if (strip.animate) { try { anim = strip.animate(frames, timing); } catch (e) { anim = null; } }
      if (!anim) { strip.style.transition = 'transform ' + dur + 'ms ease-out'; strip.style.transform = 'translate3d(0,0,0)'; }
      function finish() {
        if (done) return; done = true;
        if (tremorTimer) clearTimeout(tremorTimer);
        try { if (anim) anim.cancel(); } catch (e) {}
        strip.style.transition = 'none';
        strip.style.transform = '';
        strip.innerHTML = '';
        var frag = '';
        for (var r2 = 0; r2 < 4; r2++) frag += cellHTML(finals[r2]);
        strip.innerHTML = frag;
        reel.classList.remove('landing', 'tremor');
        if (mode === 'reach') reel.classList.remove('reach-spot', 'spot', 'reach-rolling');
        reel.classList.add('landed');
        setTimeout(function () { reel.classList.remove('landed'); }, 440);
        if (mode === 'superslow' || mode === 'reach') { reel.classList.remove('spot'); }
        /* 착지 파동 — 1·2·3열은 0, 4열(1·2·3·4열) 전부 착지 완료된 순간 딱 1번만 (일반·슬로우·초슬로우·리치 롱스핀 모두) */
        var wStr = mode === 'reach' ? 1.35 : (mode === 'superslow' ? 1.25 : (mode === 'slow' ? 1.05 : 1));
        landState.mask |= (1 << c);
        if (wStr > landState.strength) landState.strength = wStr;
        if (landState.mask === 15 && !landState.fired) {
          landState.fired = true;
          Mood.landPulse(c, landState.strength);
        }
        if (mode === 'reach') {
          stopReachTension(); Bgm.duck(false); reachState.on = false;
          app.removeAttribute('data-reach');
          sfx.stop(c, 1.15);                         /* v13: 리치 착지 가중치 분산 1.15 + 0.85 */
          sfx.reachLand(!!(lastResult && lastResult.lines && lastResult.lines.some(function (l) { return l.kind === '4'; })), 0.85);
        } else {
          sfx.stop(c, mode === 'superslow' ? 1.25 : (mode === 'slow' ? 1.0 : 0.9));
        }
        resolve();
      }
      if (anim) anim.onfinish = finish;
      setTimeout(finish, dur + 140);
      if (mode === 'superslow') {
        tremorTimer = setTimeout(function () { reel.classList.add('tremor'); }, dur * 0.44);
      } else if (mode === 'reach') {
        tremorTimer = setTimeout(function () { reel.classList.add('tremor'); }, dur * 0.42);
      }
      if (c === 3) { /* 마지막 열 착지 시작 → 말발굽 비트 종료는 finish 뒤 아님, 여기서는 유지 */ }
    });
  }

  /* ============================================================
     당첨 표시 (라인 오버레이 · 카운트업 · 이펙트)
     ============================================================ */
  var LINE_COLORS = ['#FBBF24', '#22D3EE', '#F472B6', '#A78BFA', '#A3E635', '#FB923C', '#FFFFFF', '#38BDF8', '#FDE68A', '#F87171'];

  function clearWinVisuals() {
    linesSvg.innerHTML = '';
    reelsEl.classList.remove('has-win', 'has-reach', 'all-redma-win');
    var cells = reelsEl.querySelectorAll('.cell.win');
    for (var i = 0; i < cells.length; i++) cells[i].classList.remove('win');
    var rl = reelsEl.querySelectorAll('.cell.reach-lit');
    for (var k = 0; k < rl.length; k++) rl[k].classList.remove('reach-lit');
    for (var c = 0; c < 4; c++) reelEls[c].classList.remove('spot', 'reach-spot', 'reach-rolling');
    stopReachTension(); stopAllSlipTension(); Bgm.duck(false); reachState.on = false; reachState.rows = [];
    app.removeAttribute('data-reach');
    hideCelebrate();
  }

  function drawWinLines(res) {
    var W = reelsEl.clientWidth, H = reelsEl.clientHeight;
    linesSvg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    var svgNS = 'http://www.w3.org/2000/svg';
    linesSvg.innerHTML = '';
    for (var i = 0; i < res.lines.length; i++) {
      var l = res.lines[i];
      var col = LINE_COLORS[i % LINE_COLORS.length];
      var pl = document.createElementNS(svgNS, 'polyline');
      var pts = [];
      for (var k = 0; k < l.cells.length; k++) {
        var pt = cellCenter(l.cells[k]);
        pts.push(pt[0].toFixed(1) + ',' + pt[1].toFixed(1));
      }
      pl.setAttribute('points', pts.join(' '));
      pl.setAttribute('pathLength', '1');
      pl.setAttribute('class', 'win-line draw ' + (l.kind === '4' ? 'is-four' : 'is-three'));
      pl.style.stroke = col;
      pl.style.strokeDasharray = '1';
      pl.style.setProperty('--lc', col);
      pl.style.animationDelay = (i * 0.07) + 's, ' + (0.42 + i * 0.07) + 's';
      linesSvg.appendChild(pl);
      /* 끝점 도트 */
      var last = l.cells[l.cells.length - 1];
      var end = cellCenter(last);
      var dot = document.createElementNS(svgNS, 'circle');
      dot.setAttribute('cx', end[0].toFixed(1)); dot.setAttribute('cy', end[1].toFixed(1)); dot.setAttribute('r', '3.6');
      dot.style.setProperty('--lc', col);
      linesSvg.appendChild(dot);
    }
  }

  function showWins(res) {
    clearWinVisuals();
    if (!res.lines.length) return;
    var seen = {};
    for (var i = 0; i < res.lines.length; i++) {
      var l = res.lines[i];
      for (var k = 0; k < l.cells.length; k++) {
        var idx = l.cells[k];
        if (seen[idx]) continue; seen[idx] = 1;
        var cell = cellAt(idx >> 2, idx & 3);
        if (cell) cell.classList.add('win');
      }
    }
    drawWinLines(res);
    reelsEl.classList.add('has-win');
  }

  function winTier(res) {
    var tier = 0;
    for (var i = 0; i < res.lines.length; i++) {
      var l = res.lines[i], t;
      if (l.sym === 7) t = l.kind === '4' ? 4 : 3;
      else if (l.sym === 6) t = 3;
      else if (l.sym === 4 || l.sym === 5) t = 2;
      else t = 1;
      if (t > tier) tier = t;
    }
    return tier;
  }
  /* 단계 ↔ 보상 매칭 (헛티저 0%): 추첨 결과 등급이 그대로 예고 단계
     — v47: 배당 ×0.5 스케일(구 90,000/9,000/3,500/2,400 → 45,000/4,500/1,750/1,200)
     — 1단계 1,200~1,749 · 2단계 ≥ 1,750 · 20~1,199 소당첨은 stage 0(예고 없이 깔끔한 축하만) */
  function planTeaser(res) {
    if (res.hasJackpot) return 5;
    if (res.total >= 45000) return 4;
    if (res.total >= 4500) return 3;
    if (res.total >= 1750) return 2;
    if (res.total >= STAGE_1_MIN) return 1;
    return 0;
  }

  function winSummary(res) {
    var top = res.lines.slice().sort(function (a, b) { return b.amount - a.amount; })[0];
    var kindTxt;
    if (top.kind === '4') kindTxt = (top.sym === 7 ? MT('레드마 WILD ×4 잭팟') : top.name + ' 4매치');
    else kindTxt = top.name + ' 3매치';
    var extra = res.lines.length > 1 ? ' · ' + res.lines.length + '라인' : '';
    return kindTxt + extra;
  }

  function showCelebrate(kicker, title, tier) {
    cbKicker.textContent = kicker;
    cbTitle.textContent = title;
    cbAmount.textContent = '+0';
    celebrateEl.hidden = false;
    celebrateEl.setAttribute('data-cb-tier', String(tier));
    celebrateEl.style.animation = 'none'; void celebrateEl.offsetWidth; celebrateEl.style.animation = '';
  }
  function hideCelebrate() {
    celebrateEl.hidden = true;
    if (celebrateTimer) { clearTimeout(celebrateTimer); celebrateTimer = null; }
  }

  function setWinbar(cls, ico, main, sub) {
    winbarEl.className = 'winbar' + (cls ? ' ' + cls : '');
    /* v42 멀티 4분할: 안내 문구 줄은 숨기고, 당첨·리치일 때만 릴판 위에 작은 알약으로 띄운다 */
    if (EMBED_MULTI) winbarEl.classList.toggle('mf-win', /(^|\s)(win|reach)(\s|$)/.test(cls || ''));
    wbIco.textContent = ico || '🎰';
    wbMain.textContent = main || '';
    wbMain.style.color = ''; /* tier color via class */
    wbSub.textContent = sub || '';
  }

  function flash() {
    flashEl.classList.remove('go'); void flashEl.offsetWidth; flashEl.classList.add('go');
  }
  function bigShake() {
    app.classList.remove('shake-big'); void app.offsetWidth; app.classList.add('shake-big');
    setTimeout(function () { app.classList.remove('shake-big'); }, 560);
  }

  function countUp(total, dur, withCelebrate, keepWinbarMain) {
    /* v15: keepWinbarMain=true — 카운트업 중에도 승리바 큰 줄(1단계 보너스 지급중..)을 덮지 않는다 */
    return new Promise(function (resolve) {
      var from = state.balance - total;
      var t0 = performance.now();
      function step(now) {
        var p = Math.min(1, (now - t0) / dur);
        var e = 1 - Math.pow(1 - p, 2.4);
        var v = Math.round(total * e);
        /* v51 — 멀티 통합 지갑: 보유 레드 표시는 오직 rg-wallet-sync(마스터 잔액)만 반영한다 */
        if (!WALLET_MASTER) balanceEl.textContent = fmt(from + v);
        if (!keepWinbarMain) wbMain.textContent = '당첨 +' + fmt(v);
        if (withCelebrate) cbAmount.textContent = '+' + fmt(v) + ' 레드';
        if (p < 1) requestAnimationFrame(step);
        else {
          if (!WALLET_MASTER) balanceEl.textContent = fmt(state.balance);
          if (!keepWinbarMain) wbMain.textContent = '당첨 +' + fmt(total);
          if (withCelebrate) cbAmount.textContent = '+' + fmt(total) + ' 레드';
          resolve();
        }
      }
      requestAnimationFrame(step);
    });
  }

  /* ============================================================
     SPIN 실행
     ============================================================ */
  function winLinesViewport(res) {
    var out = [];
    for (var i = 0; i < res.lines.length; i++) {
      var pts = [];
      for (var k = 0; k < res.lines[i].cells.length; k++) {
        var c = cellCenterViewport(res.lines[i].cells[k]);
        pts.push([c.x, c.y]);
      }
      out.push(pts);
    }
    return out;
  }

  function fireWinFx(res, tier) {
    /* v14 B안: 1~5단계 음악 중에는 잔당첨(tier 1)을 무음으로 — BIG WIN(tier 2)·MEGA WIN(tier 3)·JACKPOT(tier 4)만
       runDecisive로 깨끗하게 통과시킨다 */
    if (tier === 1) {
      sfx.winLow();
      var c0 = cellCenterViewport(res.lines[0].cells[res.lines[0].cells.length - 1]);
      FX.sparks(c0.x, c0.y, 12, 'gold');
    } else if (tier === 2) {
      runDecisive(function () { sfx.winMid(); }, 'fireWinFx:tier2-BIGWIN');          /* BIG WIN — 유지 */
      FX.fireworks(3);
      var c2 = cellCenterViewport(res.lines[0].cells[res.lines[0].cells.length - 1]);
      FX.sparks(c2.x, c2.y, 16, 'cyan');
    } else if (tier === 3) {
      runDecisive(function () { sfx.winHigh(); }, 'fireWinFx:tier3-MEGAWIN');         /* MEGA WIN — 유지 */
      var lv = winLinesViewport(res);
      for (var i = 0; i < lv.length; i++) FX.laser(lv[i], 'ice', i * 140);
      FX.fireworks(2);
      bigShake();
    } else if (tier === 4) {
      runDecisive(function () {                            /* JACKPOT — 유지 */
        sfx.jackpot();
        playSample('neigh', 0.55);      /* v10: HTMLAudio 피크 완화 — WebAudio 합산과 겹쳐도 < 0.90 */
        playSample('bugle', 0.50, 0.05);
      }, 'fireWinFx:tier4-JACKPOT');
      var lv4 = winLinesViewport(res);
      for (var j = 0; j < lv4.length; j++) FX.laser(lv4[j], 'gold', j * 150);
      FX.fireworks(5);
      FX.goldShower(3200);
      flash();
      bigShake();
      setTimeout(function () { FX.confettiBurst(window.innerWidth * 0.22, window.innerHeight * 0.42, 26, ['gold', 'amber', 'magenta']); FX.confettiBurst(window.innerWidth * 0.78, window.innerHeight * 0.42, 26, ['gold', 'cyan', 'amber']); }, 260);
    }
  }

  /* ============================================================
     가로 3개 리치(텐파이) 판정 · 연출
     · 앞 3열(col 0,1,2) 착지 시 어느 가로줄이든 3매치(또는 WILD 만능 대체 포함) 형성 → 발동
     · 이미 맞은 가로 3칸은 은은하게 점등 유지 · 안 맞은 마지막 1열만 밝은 스포트라이트 + 롱 스핀
     ============================================================ */
  function sym3Match(a, b, c) {
    var E = Engine, W = E.WILD;
    for (var s = 0; s < E.N; s++) {
      var nat = false, ok = true, arr = [a, b, c];
      for (var i = 0; i < 3; i++) {
        var v = arr[i];
        if (v === s) { if (s !== W) nat = true; }
        else if (v !== W) { ok = false; break; }
      }
      if (!ok) continue;
      if (s === W) return W;
      if (nat) return s;
    }
    return -1;
  }
  function detectReach(colFinals) {
    var rows = [];
    for (var r = 0; r < 4; r++) {
      var s = sym3Match(colFinals[0][r], colFinals[1][r], colFinals[2][r]);
      if (s >= 0) rows.push({ row: r, sym: s, cells: [r * 4, r * 4 + 1, r * 4 + 2] });
    }
    return rows;
  }
  function triggerReach(rows, plan) {
    reachState.on = true; reachState.rows = rows; reachState.plan = plan;
    reelsEl.classList.add('has-reach');
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i].row;
      for (var c = 0; c < 3; c++) { var cl = cellAt(r, c); if (cl) cl.classList.add('reach-lit'); }
    }
    /* 안 맞은 마지막 1열만 밝은 스포트라이트 테두리로 집중 → 롱 스핀 */
    var lastReel = reelEls[3];
    lastReel.classList.remove('spinning', 'spot');
    lastReel.classList.add('reach-spot', 'reach-rolling');
    app.setAttribute('data-reach', '1');
    setWinbar('reach', '⚡', '가로 3개 리치!', '마지막 1열에 집중!');
    stopStageSfx();
    if (state.sound) {
      sfx.reachHit();
      Bgm.duck(true);          /* 기존 BGM은 0.60으로 살짝만 덕킹 → 소리가 뚝 끊기지 않게 */
    } else {
      stopHoof();              /* 소리 꺼짐 상태에서만 말발굽 정지 — 리치 중에도 말발굽은 계속 */
    }
    startReachTension();
  }

  /* ============================================================
     v16 — 실제 운영 네트워크 200판 게이트 (미연결 스텁 · TEST_DEMO_CYCLE=false 경로 전용)
     · 지금은 항상 null 반환 = 기존 순수 확률 그대로(영향 0).
     · 연결 지점(설계서 work/redmaslot-v16-design/NETWORK-200-DESIGN.md):
       ① 스핀 시작 시 Supabase RPC increment_slot_spin_and_check() → total_spins · spins_since_jackpot · stage4_open · stage5_open
       ② 체험/무료 모드: 4단계(고급) · 5단계(올 레드마 잭팟) 결과 차단 → total_spins 누적 200판 도달 시에만 5단계 잭팟 개방
       ③ 잭팟 당첨 확정 시 서버 RPC 가 spins_since_jackpot = 0 원자적 리셋
     ============================================================ */
  var NETWORK_JACKPOT_THRESHOLD = 200;
  function rollNetworkGate() {
    return null;   /* 미연결 스텁 — 서버 RPC 연결 시 이 자리에서 게이트 판정 결과를 반환한다 */
  }

  /* ============================================================
     v16 — 테스트 체험 모드: 6코스 6단계 사이클 (무한 순환)
     · 코스 1: 0단계(2~3판) → 1단계(3~4판) → 꽝(1단계 보너스 10,000 · 골드 · A안) → 0단계 복귀
     · 코스 2: 0 → 1 → 2단계 → 꽝(2단계 보너스 100,000 · 골드 · A안) → 0단계 복귀
     · 코스 3: 0 → 1 → 2 → 3단계 → 꽝(3단계 보너스 1,000,000 · 실버 · D안) → 0단계 복귀
     · 코스 4: 0 → 1 → 2 → 3 → 4단계 → 꽝(4단계 보너스 3,000,000 · 실버 · B안) → 0단계 복귀
     · 코스 5: 0 → 1 → 2 → 3 → 4 → 5단계 → 꽝(5단계 보너스 4,000,000 · 실버 · C안 · 350° 빔) → 0단계 복귀
     · 코스 6: 0 → 1 → 2 → 3 → 4 → 5단계 → 올 레드마 16칸 잭팟(3,000,000 · 황금 · 5단계 BGM 유지 · 클럽 빔 · 긴 슬립 15.3s) → 코스 1로 순환
     · 각 단계 진입 판은 대본 그리드(DEMO_GRIDS), 유지 판은 자연 추첨(현재 단계 이하 예고만 · 꽝 없음)
     · 꽝 판 = 당첨 없는 자연 추첨 → runStageBonus(activeStage) 가 그 단계 보너스를 3판 분할 지급
     ============================================================ */
  var demoPlan = null;
  function rollDemoSchedule(course) {
    var c = parseInt(course, 10);
    if (!(c >= 1 && c <= DEMO_COURSE_COUNT)) c = (demoCourse >= 1 && demoCourse <= DEMO_COURSE_COUNT) ? demoCourse : 1;
    var stages = Math.min(c, 5);                 /* 코스 1~5: 목표 단계까지 / 코스 6: 5단계까지 오른 뒤 잭팟 */
    var leadIn = DEMO_LEAD_MIN + Math.floor(Math.random() * (DEMO_LEAD_MAX - DEMO_LEAD_MIN + 1));
    var holds = [];
    for (var i = 0; i < stages; i++) holds.push(DEMO_HOLD_MIN + Math.floor(Math.random() * (DEMO_HOLD_MAX - DEMO_HOLD_MIN + 1)));
    var enters = [], m = leadIn + 1;
    for (var s = 0; s < stages; s++) { enters.push(m); m += holds[s]; }
    var endStep = m;                             /* 마지막 단계 hold 를 다 채운 다음 판 = 꽝(코스 1~5) 또는 잭팟(코스 6) */
    var isJackpot = (c === DEMO_COURSE_COUNT);
    demoCourse = c;
    demoPlan = {
      course: c, kind: isJackpot ? 'jackpot' : 'bust', label: DEMO_COURSE_LABELS[c],
      bustStage: isJackpot ? 0 : c, stages: stages,
      leadIn: leadIn, holds: holds, enters: enters,
      bustStep: isJackpot ? 0 : endStep, jackpotStep: isJackpot ? endStep : 0,
      endStep: endStep, total: endStep
    };
    return demoPlan;
  }
  function demoStageAt(step) {
    if (!demoPlan) rollDemoSchedule();
    var e = demoPlan.enters;
    for (var k = e.length - 1; k >= 0; k--) if (step >= e[k]) return k + 1;
    return 0;
  }
  function demoPhase(step) {
    if (!demoPlan) rollDemoSchedule();
    if (demoPlan.kind === 'jackpot' && step >= demoPlan.jackpotStep) return 'jackpot';
    if (demoPlan.kind === 'bust' && step >= demoPlan.bustStep) return 'bust';
    return 'ramp';
  }
  /* 꽝 판 — 당첨 0줄 · 리치 0인 자연 꽝 그리드 (400번 모두 빗나가면 안전망 그리드) */
  function demoLoseResult() {
    for (var i = 0; i < 400; i++) {
      var r = Engine.spin(rng);
      if (r.total === 0 && !r.lines.length && !r.hasJackpot) {
        var cols = [0, 1, 2, 3].map(function (c2) { return [r.grid[c2], r.grid[4 + c2], r.grid[8 + c2], r.grid[12 + c2]]; });
        if (!detectReach(cols).length) return r;
      }
    }
    var g = DEMO_LOSE_GRID.slice();
    var ev = Engine.evaluate(g); ev.grid = g;
    return ev;
  }
  function demoSpinResult(step) {
    var s = demoStageAt(step);
    /* 코스 마지막 판 — 코스 6: 올 레드마 16칸 잭팟 / 코스 1~5: 꽝(예시 스톱 보너스) */
    if (demoPlan.kind === 'jackpot' && step >= demoPlan.jackpotStep) {
      var ag = DEMO_GRIDS[5];
      var aev = Engine.evaluate(ag); aev.grid = ag.slice();
      return aev;
    }
    if (demoPlan.kind === 'bust' && step >= demoPlan.bustStep) return demoLoseResult();
    /* 5단계 진입 판 = 챔피언 백마 4매치(90,000) — 5단계 진입 기대감 */
    if (s === 5 && step === demoPlan.enters[4]) {
      var g5 = DEMO_GRIDS[4];
      var ev5 = Engine.evaluate(g5); ev5.grid = g5.slice();
      return ev5;
    }
    if (s === 1 && step === demoPlan.enters[0]) {
      var ge = REDMA4_ENTRY_GRIDS[redma4Pick % REDMA4_ENTRY_GRIDS.length];
      redma4Pick++;
      var eve = Engine.evaluate(ge); eve.grid = ge.slice();
      eve.isRedma4Entry = true;
      return eve;
    }
    if (s >= 2 && s <= 4 && step === demoPlan.enters[s - 1]) {
      var g = DEMO_GRIDS[s];
      var ev = Engine.evaluate(g); ev.grid = g.slice();
      return ev;
    }
    var cap = Math.min(s, 4);   /* 현재 켜진 단계 이하의 자연 결과만 — 상위 단계·조기 잭팟 금지 */
    for (var i = 0; i < 140; i++) {
      var r = Engine.spin(rng);
      if (planTeaser(r) > cap) continue;
      /* 쇼케이스 지속(hold) 판: 1~5단계 색이 램프 도중 꺼지지 않도록 꽝(0원)은 피하고 소당첨 이상만 */
      if (s >= 1 && !(r.total > 0)) continue;
      return r;
    }
    return Engine.spin(rng);
  }
  function renderDemoBadge(step) {
    if (!demoBadge) return;
    if (!TEST_DEMO_CYCLE) { demoBadge.hidden = true; return; }
    if (!demoPlan) rollDemoSchedule();
    demoBadge.hidden = false;
    if (demoCourseEl) demoCourseEl.textContent = '코스 ' + demoPlan.course + '/' + DEMO_COURSE_COUNT;
    if (demoStepEl) demoStepEl.textContent = String(step);
    if (demoTotalEl) demoTotalEl.textContent = String(demoPlan.total);
    if (demoHoldEl) demoHoldEl.textContent = ' · ' + demoPlan.label;   /* 배지에 현재 코스 목표를 한눈에: '코스 1/6 · 1단계 꽝' */
  }

  /* ============================================================
     v12 — 올 레드마 잭팟 · 15초 JACKPOT FEVER 분할 지급 · 단계 보너스 분할 지급
     ============================================================ */
  var feverState = { active: false, mode: '', total: 0, paid: 0, rounds: 0, plan: [], log: [], startAt: 0, endAt: 0 };
  var stageBonusState = { active: false, stage: 0, total: 0, paid: 0, rounds: 0, plan: [], log: [], startAt: 0, endAt: 0 };
  var jackpotInfo = null, lastStageBonus = null, accumRaf = 0;

  /* total 을 n판으로 나누는 분할 몫 — 합계 = total 정확히 일치 */
  function splitParts(total, n) {
    total = Math.round(total); n = Math.max(1, n | 0);
    var parts = [], weights = [], wsum = 0, i;
    if (total <= 0) { for (i = 0; i < n; i++) parts.push(0); return parts; }
    if (total < n) { for (i = 0; i < n; i++) parts.push(i === 0 ? total : 0); return parts; }
    for (i = 0; i < n; i++) { var w = 0.6 + Math.random() * 0.9; weights.push(w); wsum += w; }
    var acc = 0, unit = total >= 10000 ? 100 : 10;
    for (i = 0; i < n - 1; i++) {
      var amt = Math.round(total * weights[i] / wsum / unit) * unit;
      if (amt < unit) amt = unit;
      var capLeft = total - acc - unit * (n - 1 - i);
      if (amt > capLeft) amt = Math.max(unit, capLeft);
      parts.push(amt); acc += amt;
    }
    var last = total - acc;
    if (last < unit) {
      var base = Math.floor(total / n / unit) * unit;
      for (i = 0; i < n; i++) parts[i] = base;
      parts[n - 1] += total - base * n;
    } else parts.push(last);
    return parts;
  }

  function accumHTML(paid, total) {
    return '+' + fmt(paid) + (total ? '<span class="fb-total"> / ' + fmt(total) + '</span>' : '');
  }
  function showFeverBar(o) {
    if (!feverBanner) return;
    feverBanner.hidden = false;
    feverBanner.setAttribute('data-mode', o.mode || 'jackpot');
    if (feverKicker) feverKicker.textContent = o.kicker || 'JACKPOT FEVER';
    if (feverTitle) feverTitle.textContent = o.title || '';
    if (feverAccum) feverAccum.innerHTML = accumHTML(o.paid || 0, o.total || 0);
    if (feverSub) feverSub.textContent = o.sub || '';
    if (feverBar) feverBar.style.width = (o.total ? Math.min(100, (o.paid || 0) / o.total * 100) : 0).toFixed(1) + '%';
    if (o.animate) { feverBanner.style.animation = 'none'; void feverBanner.offsetWidth; feverBanner.style.animation = ''; }
  }
  function updateFeverBar(paid, total, sub, pct) {
    if (feverAccum) feverAccum.innerHTML = accumHTML(paid, total);
    if (feverSub && sub != null) feverSub.textContent = sub;
    if (feverBar) feverBar.style.width = Math.max(0, Math.min(100, pct == null ? (total ? paid / total * 100 : 0) : pct)).toFixed(1) + '%';
  }
  function hideFeverBar() { if (feverBanner) feverBanner.hidden = true; }
  /* ---------- v32 — 2호기 포세이돈 전용: 5단계 올 포세이돈(16칸) 잭팟 히어로 컷인 ----------
     · html[data-machine="poseidon"]에서만 동작(1호기 적토마 영향 0) · CSS: theme-poseidon.css .poseidon-jackpot-hero
     · 16칸 완성 순간 중앙에서 웅장하게 확대 등장 → 15초 JACKPOT FEVER 동안 상단에 위엄 있게 유지 → 피날레 종료 시 페이드아웃 */
  var poseidonHeroEl = $('poseidonJackpotHero');
  var poseidonHeroHideTimer = null;
  function poseidonHeroShow() {
    if (!IS_POSEIDON || !poseidonHeroEl) return;
    if (poseidonHeroHideTimer) { clearTimeout(poseidonHeroHideTimer); poseidonHeroHideTimer = null; }
    poseidonHeroEl.classList.remove('is-out');
    poseidonHeroEl.hidden = false;
    void poseidonHeroEl.offsetWidth;
    poseidonHeroEl.classList.add('show');
  }
  function poseidonHeroHide() {
    if (!IS_POSEIDON || !poseidonHeroEl || poseidonHeroEl.hidden) return;
    if (poseidonHeroHideTimer) return;   /* v35: 중복 호출(테스트 바 등)로 숨김 타이머가 겹쳐 새 강림을 덮지 않게 */
    poseidonHeroEl.classList.add('is-out');
    poseidonHeroHideTimer = setTimeout(function () {
      poseidonHeroHideTimer = null;
      poseidonHeroEl.hidden = true;
      poseidonHeroEl.classList.remove('show', 'is-out');
    }, 900);
  }
  /* ---------- v33 — 3호기 야인시대 전용: 5단계 잭팟 김두한 강림 연출 ----------
     · html[data-machine="yain"]에서만 동작(1·2호기 영향 0) · CSS: theme-yain.css .yain-jackpot-hero
     · 16칼 완성 순간 화면 중앙에 김두한(중절모·트렌치코트·불타는 앰버 아우라)이 웅장하게 강림 →
       15초 JACKPOT FEVER 동안 우측 상단 메달리온으로 내려앉아 유지 → 피날레 종료 시 페이드아웃 */
  var yainHeroEl = $('yainJackpotHero');
  var yainHeroHideTimer = null;
  function yainHeroShow() {
    if (!IS_YAIN || !yainHeroEl) return;
    if (yainHeroHideTimer) { clearTimeout(yainHeroHideTimer); yainHeroHideTimer = null; }
    yainHeroEl.classList.remove('is-out');
    yainHeroEl.hidden = false;
    void yainHeroEl.offsetWidth;
    yainHeroEl.classList.add('show');
  }
  function yainHeroHide() {
    if (!IS_YAIN || !yainHeroEl || yainHeroEl.hidden) return;
    if (yainHeroHideTimer) return;
    yainHeroEl.classList.add('is-out');
    yainHeroHideTimer = setTimeout(function () {
      yainHeroHideTimer = null;
      yainHeroEl.hidden = true;
      yainHeroEl.classList.remove('show', 'is-out');
    }, 900);
  }
  /* ---------- v35 — 4호기 카지노 로열 전용: 5단계 잭팟 턱시도 요원 강림 + 다이아·VIP 칩·스페이드 에이스 폭발 ----------
     · html[data-machine="casino"]에서만 동작(1·2·3호기 영향 0) · CSS: theme-casino.css .casino-jackpot-hero */
  var casinoHeroEl = $('casinoJackpotHero');
  var casinoHeroHideTimer = null;
  function casinoHeroShow() {
    if (!IS_CASINO || !casinoHeroEl) return;
    if (casinoHeroHideTimer) { clearTimeout(casinoHeroHideTimer); casinoHeroHideTimer = null; }
    casinoHeroEl.classList.remove('is-out');
    casinoHeroEl.hidden = false;
    void casinoHeroEl.offsetWidth;
    casinoHeroEl.classList.add('show');
  }
  function casinoHeroHide() {
    if (!IS_CASINO || !casinoHeroEl || casinoHeroEl.hidden) return;
    if (casinoHeroHideTimer) return;
    casinoHeroEl.classList.add('is-out');
    casinoHeroHideTimer = setTimeout(function () {
      casinoHeroHideTimer = null;
      casinoHeroEl.hidden = true;
      casinoHeroEl.classList.remove('show', 'is-out');
    }, 900);
  }
  /* ---------- v35 — 4호기 카지노 로열 전용: 1~5단계 건배럴 조리개 + 십자 레이저 스캔 + 4모서리 3D 서치라이트 ----------
     · html[data-machine="casino"]에서만 동작(1·2·3호기 무영향) · DOM: index.html #casinoStageFx · CSS: theme-casino.css
     · 단계 진입 순간: 금속 총구 조리개가 철컥! 회전하며 줌 → 십자 레이저 조준선이 릴판을 쓱 스캔 (CSS 1회 애니메이션)
     · 예시 유지 중: 릴판 네 모서리에서 단계 색 3D 볼류메트릭 서치라이트 + 레이저 프레임 교차 회전
     · 예시 종료(setActiveStage(0)): 즉시 소등 */
  var CasinoFx = (function () {
    var el = $('casinoStageFx');
    var cur = 0, enters = 0, lastEnterAt = 0;
    function noop() {}
    if (!IS_CASINO || !el) return { setStage: noop, off: noop, status: function () { return { enabled: false }; }, sync: noop };
    var varsEl = el;
    function sync() {
      try {
        var mr = monitorEl.getBoundingClientRect();
        varsEl.style.setProperty('--mx', mr.left.toFixed(1) + 'px');
        varsEl.style.setProperty('--my', mr.top.toFixed(1) + 'px');
        varsEl.style.setProperty('--mw', mr.width.toFixed(1) + 'px');
        varsEl.style.setProperty('--mh', mr.height.toFixed(1) + 'px');
        varsEl.style.setProperty('--mcx', (mr.left + mr.width / 2).toFixed(1) + 'px');
        varsEl.style.setProperty('--mcy', (mr.top + mr.height / 2).toFixed(1) + 'px');
      } catch (e) {}
    }
    function enter(n) {
      sync();
      cur = n; enters++; lastEnterAt = performance.now();
      el.classList.remove('is-on'); el.removeAttribute('data-stage');
      void el.offsetWidth;   /* 같은 단계 재진입도 애니메이션을 처음부터 재시작 */
      el.setAttribute('data-stage', String(n));
      el.setAttribute('data-enter', '1');
      el.classList.add('is-on');
      try { runDecisive(function () { if (sfx.barrelZoom) sfx.barrelZoom(n); else sfx.riser(0.6, 0, 0.06); }, 'casino-barrel-stage' + n); } catch (e) {}
      setTimeout(sync, 60);
    }
    function off() {
      cur = 0;
      el.classList.remove('is-on'); el.removeAttribute('data-stage'); el.removeAttribute('data-enter');
    }
    function setStage(lv, prev) {
      if (lv === 0) { off(); return; }
      if (lv >= 1 && lv > (prev || 0) && lv !== cur) enter(lv);
      else if (lv !== cur) enter(lv);
      else sync();
    }
    window.addEventListener('resize', function () { if (cur) sync(); });
    function status() {
      var cs = el ? window.getComputedStyle(el) : null;
      return {
        enabled: true, stage: cur, on: !!(el && el.classList.contains('is-on')), enters: enters, lastEnterAt: Math.round(lastEnterAt),
        opacity: cs ? +(+cs.opacity).toFixed(3) : 0, display: cs ? cs.display : 'none',
        vars: { mx: el ? el.style.getPropertyValue('--mx') : '', my: el ? el.style.getPropertyValue('--my') : '', mw: el ? el.style.getPropertyValue('--mw') : '', mh: el ? el.style.getPropertyValue('--mh') : '' }
      };
    }
    return { setStage: setStage, off: off, sync: sync, status: status };
  })();
  function animateFeverAccum(from, to, total, ms, sub) {
    if (accumRaf) { cancelAnimationFrame(accumRaf); accumRaf = 0; }
    var t0 = performance.now();
    function step(now) {
      var p = Math.min(1, (now - t0) / Math.max(1, ms));
      var e = 1 - Math.pow(1 - p, 2.2);
      var v = Math.round(from + (to - from) * e);
      updateFeverBar(v, total, sub, total ? v / total * 100 : 0);
      if (p < 1) accumRaf = requestAnimationFrame(step); else accumRaf = 0;
    }
    accumRaf = requestAnimationFrame(step);
  }

  function markWildAura(col) {
    var reel = reelEls[col]; if (!reel) return;
    reel.classList.add('wild-aura');
    for (var r = 0; r < 4; r++) { var cell = cellAt(r, col); if (cell) cell.classList.add('wild-lit'); }
  }
  function showAllRedmaWin() {
    reelsEl.classList.remove('has-reach');
    reelsEl.classList.add('all-redma-win');
    linesSvg.innerHTML = '';
    for (var r = 0; r < 4; r++) for (var c = 0; c < 4; c++) {
      var cell = cellAt(r, c);
      if (cell) cell.classList.add('win');
    }
    reelsEl.classList.add('has-win');
  }
  function feverSpinResult(r) {
    /* 분할 지급용 연속 그림 매칭 — 표시 전용 그리드 (지급액은 분할 몫으로 고정) */
    for (var i = 0; i < 200; i++) {
      var ev = Engine.spin(rng);
      if (ev.total > 0 && ev.lines.length >= 1 && !ev.hasJackpot) return ev;
    }
    var g = DEMO_GRIDS[1 + (r % 4)];
    var e2 = Engine.evaluate(g); e2.grid = g.slice(); return e2;
  }

  /* ---------- 올 레드마(16칸) 잭팟 연출 ---------- */
  async function runAllRedmaJackpot(res, colFinals, land, waitTo, jobs) {
    var t0 = performance.now();
    jackpotInfo = {
      grid: res.grid.slice(), total: res.total, lines: res.lines.length,
      startedAt: Math.round(performance.now()),
      slipRows: [JACKPOT_SLIP_ROWS[1], JACKPOT_SLIP_ROWS[2], JACKPOT_SLIP_ROWS[3]],
      slipCols: { '2': JACKPOT_SLIP_ROWS[1], '3': JACKPOT_SLIP_ROWS[2], '4': JACKPOT_SLIP_ROWS[3] },
      slipEvents: [], events: [], fever: null
    };
    function ev(name, extra) {
      var o = { t: Math.round(performance.now() - t0), name: name };
      if (extra) for (var k in extra) o[k] = extra[k];
      jackpotInfo.events.push(o);
      return o;
    }
    /* 5단계(파랑) 색·확정 축제 BGM 유지 — 다음 단계/복귀 전까지 계속 */
    if (IS_POSEIDON) Storm.holdAutoSmash();   /* v34 포세이돈: 15초 올 레드마 빌드업 중엔 상어 서성임만 — 16칸 완성 순간 3연타 */
    enterStage(5);
    app.setAttribute('data-jackpot', '1');
    setWinbar('jackpot', '👑', MT('올 레드마 잭팟!!'), MT('16칸 전부 레드마 WILD!'));
    stopStageSfx();
    if (state.sound) { sfx.reachHit(); }
    ev('jackpot-start', { stage: activeStage });

    /* ① 1열(첫 번째 세로줄): 4칸 전부 붉은 레드마 WILD 로 먼저 정지 + 붉은·골드 아우라 */
    await waitTo(T(300));
    var p0 = land(0, { m: 4, dur: T(520), mode: 'superslow' });
    p0.then(function () {
      markWildAura(0);
      ev('col0-landed', { col: 1, wild: 4 });
      try { var cc = cellCenterViewport(2); FX.burst(cc.x, cc.y, { n: 38, colors: ['gold', 'amber', 'red'], speed: 6.8 }); } catch (e) {}
      if (state.sound) sfx.winHigh();
      bigShake();
    });

    /* ② 2·3·4열: 1칸만 어긋난 채 먼저 멈췄다가 → 그 1칸이 여러 바퀴 돌며 '찰칵' 레드마로 맞는다
       v15(3D빔): 2열 ~3,800ms(5바퀴) → 3열 ~5,000ms(7바퀴) → 4열 ~6,400ms(9바퀴) — 순차 진행 = ~15초 빌드업!
       열마다 다른 행(2열 0행 · 3열 3행 · 4열 2행)에서 어긋난 채 고속→중속→슬로우 감속 후 16/16 완성 */
    var landDur = T(SLIP_LAND_MS);
    await waitTo(T(300) + T(520) + 150);             /* 1열 착지 직후 2열 슬립 시작 */
    for (let ci = 1; ci <= 3; ci++) {
      if (ci > 1) await wait(SLIP_GAP_MS);
      var row = JACKPOT_SLIP_ROWS[ci];
      var pr = land(ci, {
        m: 5, dur: landDur, mode: 'slip', slipRow: row, slipSym: JACKPOT_SLIP_SYMS[ci],
        slipSpin: SLIP_SPIN_MS[ci - 1], slipTurns: SLIP_TURNS[ci - 1],
        onSlip: function (r) {
          var e = { t: Math.round(performance.now() - t0), col: ci + 1, row: r };
          jackpotInfo.slipEvents.push(e);
          ev('slip', e);
          if (state.sound) sfx.clop(0, 0.6, 1.15);
        },
        onSnap: function (r) {
          ev('snap', { col: ci + 1, row: r });
          markWildAura(ci);
          try { var c0 = cellCenterViewport(r * 4 + ci); FX.sparks(c0.x, c0.y, 18, 'gold'); } catch (e2) {}
          if (state.sound) sfx.stop(ci, 1.15);
        }
      });
      jobs.push(pr);
      await pr;
    }
    await Promise.all(jobs.slice());
    stopHoof(); stopStageSfx(); stopReachTension(); Bgm.duck(false);
    await wait(60);

    /* ③ 16칸 전부 올 레드마 완성 — 황금 레드마 동전 대폭발 + 15초 JACKPOT FEVER 시작 */
    ev('all-redma', { cells: 16, wild: 16 });
    showAllRedmaWin();
    if (IS_POSEIDON) { try { await Storm.sharkSmash({ deferFinale: true }); } catch (e) {} }   /* v34 포세이돈: 상어 3연타 → 유리 파쇄 직후 잭팟 폭발·포세이돈 강림 */
    poseidonHeroShow();                             /* v32: 포세이돈 전용 잭팟 히어로 컷인 등장 (다른 머신은 무동작) */
    yainHeroShow();                                 /* v33: 야인시대 — 김두한 강림 연출 등장 (다른 머신은 무동작) */
    casinoHeroShow();                               /* v35: 카지노 로열 — 턱시도 요원 강림 컷인 (다른 머신은 무동작) */
    markWildAura(1); markWildAura(2); markWildAura(3);
    stopStageSfx(); stopHoof();
    flash(); bigShake();
    if (state.sound) {
      /* v14 B안: 올 레드마 잭팟 완성 팡파레(황금 동전 폭발·피날레 시작음) — 5단계 음악 위에서도 깨끗하게 발화.
         연출 앞의 잔효과음(reachHit·clop·stop·col0 winHigh·슬립 틱)은 게이트가 무음 처리 */
      runDecisive(function () {
        sfx.jackpot();
        playSample('neigh', 0.50);
        playSample('bugle', 0.45, 0.05);
      }, 'allRedma:jackpot-complete');
    }
    var feverStartAt = performance.now();
    /* ① 완성 순간 황금 동전 대폭발 + 스포트라이트 시작 (연속 추임새는 15초 피날레 시작과 함께) */
    bonusMode = false;                               /* v15: 5단계 잭팟 = 황금 레드마 동전 대폭발 */
    FX.coinMegaBurst();
    FX.setBeamMode('jackpot-club');                  /* v15: 나이트 클럽 초고속 회전 빔 (15초 피날레 끝까지) */
    FX.jackpotFever(JACKPOT_FEVER_MS, { skipMega: true, delayMs: 1150 });
    ev('mega-burst', { coins: FX.status().coinCount });
    await runJackpotFever(res, feverStartAt);
  }

  /* ---------- 잭팟 직후 약 15초 — 5단계 축제 음악 유지 + 릴 연속 회전 + 분할 지급 + 매 당첨 동전 폭발 ---------- */
  async function runJackpotFever(res, feverStartAt) {
    var total = res.total;
    var N = JACKPOT_FEVER_ROUNDS;
    var parts = splitParts(total, N);
    var endAt = feverStartAt + JACKPOT_FEVER_MS;
    feverState = { active: true, mode: 'jackpot', total: total, paid: 0, rounds: 0, plan: parts.slice(), log: [], startAt: Math.round(feverStartAt), endAt: Math.round(endAt), elapsed: 0 };
    if (jackpotInfo) jackpotInfo.fever = { startAt: Math.round(feverStartAt), endAt: Math.round(endAt), total: total, planned: parts.slice(), rounds: [], paid: 0, elapsed: 0 };
    var HOLD = 1150;   /* 올 레드마 16칸 + 동전 대폭발 감상 */
    await wait(Math.max(0, feverStartAt + HOLD - performance.now()));
    showFeverBar({ mode: 'jackpot', kicker: 'JACKPOT FEVER', title: MT('올 레드마 잭팟!'), total: total, paid: 0, sub: '0 / ' + N + '판 · 분할 지급 시작!', animate: true });
    var roundDur = Math.max(800, (endAt - (feverStartAt + HOLD)) / N);
    for (var r = 0; r < N; r++) {
      startReelSpin();
      startHoof();
      setWinbar('win jackpot', '👑', 'JACKPOT FEVER!', (r + 1) + ' / ' + N + '판 · 분할 당첨!');
      var ev = feverSpinResult(r);
      var cfinals = [];
      for (var c = 0; c < 4; c++) cfinals.push([ev.grid[c], ev.grid[4 + c], ev.grid[8 + c], ev.grid[12 + c]]);
      var fjobs = [];
      var fland = function (c, opt) { var pr = landColumn(c, cfinals[c], opt); fjobs.push(pr); return pr; };
      await wait(60);
      fland(0, { m: 3, dur: 190 });
      await wait(60); fland(1, { m: 3, dur: 190 });
      await wait(60); fland(2, { m: 4, dur: 200, mode: 'slow' });
      await wait(60); fland(3, { m: 4, dur: 230, mode: 'slow' });
      await Promise.all(fjobs);
      stopHoof();
      clearWinVisuals();
      showWins(ev);
      var amt = parts[r];
      /* v51 — 잭팟 분할 지급도 마스터 지갑에 원자적 합산 요청 */
      if (WALLET_MASTER) { state.lastWin = amt; await walletDelta(amt, 'jackpot'); walletStats.wins += amt; }
      else { state.balance += amt; persistBalance(); state.lastWin = amt; walletStats.wins += amt; }
      feverState.paid += amt; feverState.rounds = r + 1;
      var logEntry = { round: r + 1, amount: amt, at: Math.round(performance.now() - feverStartAt), lines: ev.lines.length, gridTotal: ev.total };
      feverState.log.push(logEntry);
      if (jackpotInfo && jackpotInfo.fever) { jackpotInfo.fever.rounds = feverState.log.slice(); jackpotInfo.fever.paid = feverState.paid; }
      /* 매 분할 당첨마다 황금 레드마 동전이 계속 팡팡 */
      var mr = monitorEl.getBoundingClientRect();
      var bcx = mr.left + mr.width * (0.3 + Math.random() * 0.4), bcy = mr.top + mr.height * (0.35 + Math.random() * 0.3);
      FX.coinBurst(bcx, bcy, 16 + (r === N - 1 ? 26 : 0), { power: 1.05 });
      FX.fireworks(r === N - 1 ? 2 : 1);
      FX.sparks(bcx, bcy, 14, 'gold');
      if (state.sound) {
        /* v14 B안: 피날레 마지막 판의 잭팟 팡파레만 유지, 중간 판 winMid(분할 카운트 틱)는 5단계 음악 중 무음 */
        if (r === N - 1) runDecisive(function () { sfx.jackpot(); }, 'fever:lastRound'); else sfx.winMid();
      }
      if (r === N - 1) bigShake();
      animateFeverAccum(feverState.paid - amt, feverState.paid, total, 420, (r + 1) + ' / ' + N + '판 · 누적 ' + fmt(feverState.paid) + ' 레드');
      await countUp(amt, 430, false);
      setWinbar('win jackpot', '👑', '당첨 +' + fmt(amt), (r + 1) + ' / ' + N + '판 · 누적 ' + fmt(feverState.paid) + ' / ' + fmt(total));
      updateFeverBar(feverState.paid, total, (r + 1) + ' / ' + N + '판 · 누적 ' + fmt(feverState.paid) + ' 레드', feverState.paid / total * 100);
      var target = feverStartAt + HOLD + roundDur * (r + 1);
      var remain = target - performance.now();
      if (remain > 0) await wait(remain);
    }
    /* 15초 종료 — 최종 정산 후 기본색·평시 BGM 복귀 */
    var elapsed = Math.round(performance.now() - feverStartAt);
    feverState.active = false; feverState.elapsed = elapsed;
    if (jackpotInfo && jackpotInfo.fever) { jackpotInfo.fever.elapsed = elapsed; jackpotInfo.fever.paid = feverState.paid; }
    updateFeverBar(feverState.paid, total, N + '판 분할 지급 완료 · 총 ' + fmt(feverState.paid) + ' 레드!', 100);
    recordLastJackpot(feverState.paid);              /* v20: 실제 잭팟 완료 시 전광판 최근 당첨자(닉네임 전체 공개) 갱신 */
    setWinbar('win jackpot', '👑', '잭팟 완료 +' + fmt(feverState.paid), MT('올 레드마 16칸 · ' + elapsed + 'ms 피날레'));
    FX.fireworks(3);
    await wait(240);
    FX.setBeamMode(null);                            /* v15: 클럽 빔 OFF */
    poseidonHeroHide();                             /* v32: 피날레 종료 → 히어로 페이드아웃 */
    yainHeroHide();                                 /* v33: 야인시대 김두한 강림 페이드아웃 */
    casinoHeroHide();                               /* v35: 카지노 로열 요원 강림 페이드아웃 */
    hideFeverBar();
    hideCelebrate();
    clearWinVisuals();
    app.removeAttribute('data-jackpot');
    resetStage();
    setActiveStage(0);
    applyStageVisual(0);
    stageChip.hidden = true; finalBadge.hidden = true;
  }

  /* ---------- 1~4단계 예시 스톱(꽝) — 단계 보너스를 몇 판에 나눠 연속 그림 매칭으로 분할 지급 후 기본색·평시 BGM 복귀 ---------- */
  /* v15 — 1·2단계 꽝 보너스 시작: ① 해당 단계 BGM 즉시 정지(0.12초 페이드아웃 → stop)
     ② 그 정지 시각에 A안 축하 음악(1단계 stage1-bonus-fanfare.mp3 · 2단계 stage2-bonus-fanfare.mp3) 단독 시작.
     반환 { stopPerf, startPerf(팡파레 0초), dur, played, ... } — 3판 타이밍의 기준 시각 */
  async function startStageBonusFanfare(stage) {
    var cfg = STAGE_FANFARE[stage], fst = fanfares[stage];
    var fs = STAGE_FAN_HOLD_SEC;               /* 해당 단계 BGM 페이드아웃 0.26초 */
    var cross = STAGE_FAN_CROSS_SEC;           /* 팡파레 equal-power fade-in 0.22초 */
    var lead = STAGE_FAN_CROSS_LEAD;           /* hold 시점 -0.14초부터 fade-in -> 빈틈 0.00초 */
    var out = { stage: stage, file: cfg.file, gain: cfg.gain, fadeSec: fs, crossSec: cross, crossLeadSec: lead,
      holdPerf: 0, stopPerf: 0, startPerf: 0, startAc: 0, silentPerf: 0, dur: 0, played: false, preloadWaitMs: 0 };
    var c0 = state.sound ? ac() : null;
    if (c0 && !(fst.buf && fst.ctx === c0)) {
      var w0 = performance.now();
      try { await loadFanfareBuffer(stage, c0); } catch (e) {}
      out.preloadWaitMs = Math.round(performance.now() - w0);
    }
    var c = (state.sound && AC && AC.state !== 'closed') ? AC : null;
    if (c && fst.buf && fst.ctx === c) {
      /* 1단계·2단계·3단계 공통 크로스페이드 전환 — 시각을 AC 시계로 함께 예약 */
      var holdAc = c.currentTime + lead + 0.005;   /* BGM 페이드아웃 시작(hold) 시각 */
      var fanAc = holdAc - lead;                   /* 팡파레 0초 = hold -0.14초 */
      var rec = playStageFanfare(stage, fanAc, { fadeIn: cross });   /* 0.22초 equal-power fade-in 으로 단독 시작 */
      if (rec) {
        var silentAc = Bgm.holdForFanfare(fs, cfg.tag, holdAc);       /* hold부터 0.26초 equal-power 페이드아웃 -> 완전 정지 */
        out.played = true; out.startPerf = rec.startPerf; out.startAc = +rec.startAc.toFixed(4); out.dur = +rec.dur.toFixed(3);
        out.holdPerf = Math.round(rec.startPerf + lead * 1000);       /* stopPerf = hold(페이드아웃 시작) 시각 — 이전 필드명 호환 */
        out.stopPerf = out.holdPerf;
        out.silentPerf = Math.round(out.holdPerf + fs * 1000);
        out.holdAc = +holdAc.toFixed(4); out.silentAc = +(silentAc || 0).toFixed(4);
        out.fadeIn = rec.fadeIn; out.expoRamp = !!rec.curveOk;
        return out;
      }
    }
    var tStop = performance.now();
    try { Bgm.holdForFanfare(fs, cfg.tag); } catch (e) {}
    out.holdPerf = Math.round(tStop); out.stopPerf = out.holdPerf;
    out.startPerf = Math.round(tStop + lead * 1000);
    out.silentPerf = Math.round(tStop + fs * 1000);
    return out;
  }
  async function runStageBonus(stage) {
    renderStageDemoNote(0);   /* v18: 꽝으로 보너스 지급이 시작되는 순간 '● ON N단계 예시중...' 예시불 즉시 OFF */
    var total = 0;
    try { total = Engine.evaluate(DEMO_GRIDS[stage]).total; } catch (e) { total = 0; }
    var cfg = STAGE_FANFARE[stage] || null;      /* v15: 1단계(빨강)·2단계(주황) 꽝 전용 — A안 축하 음악 · 'N단계 보너스 지급중..' (3~4단계는 기존 그대로) */
    if (cfg) total = cfg.total;                  /* 스톱 보너스 총액 — 1단계 5,000 · 2단계 50,000 레드 (v47 ×0.5 · 3판 분할 합계 정확 일치) */
    var N = STAGE_BONUS_ROUNDS;
    var parts = splitParts(total, N);
    var isFan = !!cfg;
    var startAt = performance.now();
    stageBonusState = { active: true, stage: stage, total: total, paid: 0, rounds: 0, plan: parts.slice(), log: [], startAt: Math.round(startAt), endAt: 0, elapsed: 0 };
    bonusMode = (stage === 5);                    /* v15: 5단계 꽝 = 실버 레드마 동전 판정 */
    if (stage === 5) FX.setBeamMode('stage5-bust');   /* v15: 5단계 꽝 = 350° 회전 네온 서치라이트 빔 ON */
    var fan0 = Math.round(startAt);              /* 팡파레 0초(performance.now 기준) — 강박 타이밍의 기준 */
    if (isFan) {
      var fan = await startStageBonusFanfare(stage); /* ① 해당 단계 BGM 즉시 정지 ② A안 단독 재생 */
      fan0 = fan.startPerf || Math.round(performance.now());
      stageBonusState.fanfare = fan;
      stageBonusState.beats = cfg.beats.slice();
      stageBonusState.label = cfg.label;
      showFeverBar({ mode: 'stage', kicker: 'STAGE BONUS', title: cfg.label, total: total, paid: 0, sub: '0 / ' + N + '판 · 분할 지급!', animate: true });
      setWinbar('win high', '🎁', cfg.label, '예시 스톱 · 총 ' + fmt(total) + ' 레드');
    } else {
      showFeverBar({ mode: 'stage', kicker: 'STAGE BONUS', title: stage + '단계 예시 스톱 보너스', total: total, paid: 0, sub: '0 / ' + N + '판 · 분할 지급!', animate: true });
      setWinbar('win high', '🎁', stage + '단계 보너스 분할 지급!', '예시 스톱 · 총 ' + fmt(total) + ' 레드');
    }
    if (state.sound) { sfx.reachHit(); }
    var roundDur = 1250;
    for (var r = 0; r < N; r++) {
      if (isFan) {
        /* 3/3판 '지급 완료'(카운트업 끝)가 A안 강박(1단계 2.20·4.35·6.55 / 2단계 2.175·4.315·6.42초)에 닿도록 — 스핀은 (강박 − 0.9초)에 시작 */
        var spinAt = fan0 + cfg.beats[r] - cfg.lead;
        var pre = spinAt - performance.now();
        if (pre > 0) await wait(pre);
      }
      startReelSpin(); startHoof();
      var ev = feverSpinResult(r);
      var cfinals = [];
      for (var c = 0; c < 4; c++) cfinals.push([ev.grid[c], ev.grid[4 + c], ev.grid[8 + c], ev.grid[12 + c]]);
      var fjobs = [];
      var fland = function (c, opt) { var pr = landColumn(c, cfinals[c], opt); fjobs.push(pr); return pr; };
      await wait(50);
      fland(0, { m: 3, dur: 190 });
      await wait(60); fland(1, { m: 3, dur: 190 });
      await wait(60); fland(2, { m: 4, dur: 200, mode: 'slow' });
      await wait(60); fland(3, { m: 4, dur: 230, mode: 'slow' });
      await Promise.all(fjobs);
      stopHoof();
      clearWinVisuals();
      showWins(ev);
      var amt = parts[r];
      /* v51 — 단계 보너스 분할 지급도 마스터 지갑에 원자적 합산 요청 */
      if (WALLET_MASTER) { state.lastWin = amt; await walletDelta(amt, 'stage-bonus'); walletStats.wins += amt; }
      else { state.balance += amt; persistBalance(); state.lastWin = amt; walletStats.wins += amt; }
      stageBonusState.paid += amt; stageBonusState.rounds = r + 1;
      stageBonusState.log.push({ round: r + 1, amount: amt, at: Math.round(performance.now() - startAt), lines: ev.lines.length });
      var mr = monitorEl.getBoundingClientRect();
      var silverCoin = stage >= 3;                /* v15 3단계 — 실버 레드마 동전 대폭발 (1·2단계는 기존 골드 그대로) */
      var coinTheme = silverCoin ? 'silver' : 'gold';
      if (silverCoin && r === N - 1) {
        FX.coinMegaBurst();                       /* 3/3판 최종 히트 — 실버 레드마 동전 대폭발 */
        FX.sparks(mr.left + mr.width / 2, mr.top + mr.height / 2, 22, 'ice');
      } else {
        FX.coinBurst(mr.left + mr.width * (0.3 + Math.random() * 0.4), mr.top + mr.height * (0.35 + Math.random() * 0.3), (10 + (r === N - 1 ? 14 : 0)) * (silverCoin ? 2 : 1), { power: silverCoin ? 1.08 : 0.9, theme: coinTheme });
        FX.sparks(mr.left + mr.width / 2, mr.top + mr.height / 2, silverCoin ? 18 : 12, silverCoin ? 'ice' : 'gold');
      }
      if (state.sound) { if (r === N - 1) sfx.winHigh(); else sfx.winMid(); }
      animateFeverAccum(stageBonusState.paid - amt, stageBonusState.paid, total, 380, (r + 1) + ' / ' + N + '판 · 누적 ' + fmt(stageBonusState.paid) + ' 레드');
      if (isFan) {
        /* 승리바 큰 줄은 'N단계 보너스 지급중..' 유지 — 이번 판 지급액은 작은 줄에 */
        setWinbar('win high', '🎁', cfg.label, '당첨 +' + fmt(amt) + ' · ' + (r + 1) + ' / ' + N + '판 · 누적 ' + fmt(stageBonusState.paid) + ' / ' + fmt(total));
        await countUp(amt, 380, false, true);
        updateFeverBar(stageBonusState.paid, total, (r + 1) + ' / ' + N + '판 · 누적 ' + fmt(stageBonusState.paid) + ' 레드', stageBonusState.paid / total * 100);
        stageBonusState.log[stageBonusState.log.length - 1].doneAt = Math.round(performance.now() - startAt);
        stageBonusState.log[stageBonusState.log.length - 1].beatAt = fan0 + cfg.beats[r];
      } else {
        await countUp(amt, 380, false);
        setWinbar('win high', '🎁', '당첨 +' + fmt(amt), (r + 1) + ' / ' + N + '판 · 누적 ' + fmt(stageBonusState.paid) + ' / ' + fmt(total));
        updateFeverBar(stageBonusState.paid, total, (r + 1) + ' / ' + N + '판 · 누적 ' + fmt(stageBonusState.paid) + ' 레드', stageBonusState.paid / total * 100);
        var target = startAt + roundDur * (r + 1);
        var remain = target - performance.now();
        if (remain > 0) await wait(remain);
      }
    }
    stageBonusState.active = false;
    if (isFan) {
      /* 3/3판 완료(최종 히트: 1단계 6.55초 · 2단계 6.42초) → 축하 음악이 자연스럽게 끝날 때까지(1단계 7.97초 · 2단계 8.80초) → 0단계 시안 기본 복귀 */
      var endPerf = fan0 + cfg.beats[N - 1] + cfg.coda;
      var coda = endPerf - performance.now();
      if (coda > 0) await wait(coda);
      await wait(80);
      stageBonusState.endAt = Math.round(performance.now());
      stageBonusState.elapsed = stageBonusState.endAt - stageBonusState.startAt;
      lastStageBonus = stageBonusState;
    } else {
      stageBonusState.endAt = Math.round(performance.now());
      stageBonusState.elapsed = stageBonusState.endAt - stageBonusState.startAt;
      lastStageBonus = stageBonusState;
      await wait(200);
    }
    hideFeverBar();
    clearWinVisuals();
    resetStage();
    setActiveStage(0);        /* 기본색·평시 BGM 복귀 (1·2단계는 BGM 홀드 중 → 여기서 단계만 0으로 기록) */
    if (stage === 5) FX.setBeamMode(null);       /* v15: 5단계 꽝 빔 OFF */
    bonusMode = false;
    applyStageVisual(0);
    stageChip.hidden = true; finalBadge.hidden = true;
    if (isFan) { try { Bgm.releaseFanfare(); } catch (e) {} }   /* v15: 팡파레 끝 → 0단계 시안 BGM 다시 켜기 */
  }

  /* 스핀 마무리 공용 꼬리 — 자동 스핀 예약·테스트 스텝 진행 */
  function finishSpin(demoOn, demoIdx) {
    if (demoOn) {
      if (!demoPlan) rollDemoSchedule();
      if (demoIdx >= demoPlan.total) {
        /* 코스 종료 — 다음 코스로 순환(6 → 1) · 새 코스 스케줄을 뽑고 1판부터 */
        rollDemoSchedule(demoPlan.course >= DEMO_COURSE_COUNT ? 1 : demoPlan.course + 1);
        demoStep = 1;
      } else {
        demoStep = demoIdx + 1;
      }
      renderDemoBadge(demoStep);
    }
    state.busy = false; state.spinning = false;
    updateActions();

    if (state.autoTotal > 0) {
      if (state.auto > 0 && state.balance >= BET) {
        autoTimer = setTimeout(function () { autoTimer = null; if (state.autoTotal > 0 && !state.busy) kickSpin(); }, 560);
      } else {
        if (state.auto > 0 && state.balance < BET) { toast('보유 레드가 부족해 자동 스핀을 멈췄습니다'); pulseRecharge(); }
        stopAuto();
      }
    }
  }

  var SPIN_SLOW = 1.5;   /* 릴 낙하 감속 배율 — 착지 간격·낙하 시간 모두 ×1.5 (1.45~1.6 요청) */
  function T(ms) { return Math.round(ms * SPIN_SLOW); }

  async function runSpin() {
    if (state.busy) { return; }
    if (!WALLET_MASTER && state.balance < BET) {
      toast('보유 레드가 부족합니다 · 무료 충전을 눌러 주세요');
      pulseRecharge();
      stopAuto();
      return;
    }
    state.busy = true; state.spinning = true;
    spinSeq++;
    if (state.autoTotal > 0) state.auto = Math.max(0, state.auto - 1);
    clearWinVisuals();
    FX.clear();
    setWinbar('', '🎰', '릴이 돌아갑니다…', '');
    if (WALLET_MASTER) {
      /* v51 — 베팅 차감은 마스터(multi.html)가 원자적으로 승인/거절 (거절 = rg-wallet-reject → 스핀 취소) */
      var betRes = await walletDelta(-BET, 'bet');
      if (!betRes || !betRes.ok) {
        state.busy = false; state.spinning = false;
        toast('보유 레드가 부족합니다 · 무료 충전을 눌러 주세요');
        pulseRecharge();
        stopAuto();
        updateActions();
        return;
      }
      walletStats.spins++; walletStats.bets += BET;
    } else {
      state.balance -= BET; persistBalance();
      walletStats.spins++; walletStats.bets += BET;
      balanceEl.textContent = fmt(state.balance);
    }
    addJpPool(JP_POOL_STEP);   /* v21: 스핀마다 전광판 +15,000 적립 (최대 3,000,000 · v47) */
    updateActions();

    /* ── 예고 지속(hold) 진행: 1~4단계면 이번 판 카운트 +1 (5단계는 잭팟 피날레 종료 때 기본색 복귀) ── */
    if (activeStage >= 1 && activeStage <= 4) stageSpins++;

    var demoOn = TEST_DEMO_CYCLE;
    var demoIdx = 0;
    if (demoOn) { if (!demoPlan) rollDemoSchedule(); demoIdx = demoStep; renderDemoBadge(demoIdx); }

    await wait(40);
    var res;
    if (forcedGrid) {
      var g = forcedGrid; forcedGrid = null;
      res = Engine.evaluate(g); res.grid = g;
    } else if (demoOn) {
      res = demoSpinResult(demoIdx);
    } else {
      /* v16 — 실제 운영(네트워크 200판) 게이트 진입점: 현재 스텁은 null → 기존 순수 확률 그대로(영향 0).
         연결 시 rollNetworkGate() 가 서버 RPC 판정(4·5단계 잭팟 차단 · 200판 도달 시 5단계 개방) 결과를 돌려준다 */
      var netGate = rollNetworkGate();
      if (netGate && netGate.forcedGrid) {
        var ng = netGate.forcedGrid.slice();
        res = Engine.evaluate(ng); res.grid = ng;
      } else {
        res = Engine.spin(rng);
      }
    }
    lastResult = res;
    var plan = planTeaser(res);
    /* v26: 레드마4 진입 판은 착지 전 1~4단계 불 절대 금지 */
    if (res.isRedma4Entry) plan = 0;
    /* v44 — 정식 운영 모드(v28 완전 잠금 해제): 결과 등급에 정확히 매칭되는 1·2단계 예시를 자연 출현시킨다
       · 레드마 WILD×4(4매치) 판은 착지 전 예고 없이 기존 그대로 → 축하 배너 → 5단계 JACKPOT 연출
       · 예시가 끝난 뒤 쿨다운(REAL_STAGE_GAP_MIN~MAX) 동안은 다시 켜지 않는다
       · 자연 예고 상한 REAL_STAGE_MAX(2) — 그 이상 등급은 예시 없이 당첨 연출만 (3단계 이상은 기존처럼 희소) */
    if (!demoOn) {
      var wild4Now = Array.isArray(res.lines) && res.lines.some(function (w) { return w && w.sym === 7 && w.kind === '4'; });
      /* v50 — 레드마 WILD×4(4매치)는 명시적 예외(약 1/2,441스핀): 착지 전 예고 없이 plan 0 → 결과 공개에서 축하 배너
         → 5단계 JACKPOT(아래 'wild4-jackpot') → retireRealStage 로 0 복귀. 일반 자연 예고 사다리와 분리한다 */
      if (wild4Now) plan = 0;
      else {
        /* v50 — 순차 사다리(0→1→2): 0단계에서 ≥1,750(planTeaser 2+)이 나와도 2단계로 직행하지 않고 1단계(빨강) 먼저 진입.
           2단계(주황) 승급은 오직 1단계(빨강) 활성 중일 때만 (1→2). 자연 등급 3+ 는 REAL_STAGE_MAX=2 상한 유지 */
        var ladder = realStagePlan(plan, activeStage, realStageGap);
        if (ladder.gap !== realStageGap) realStageGap = ladder.gap;
        plan = ladder.plan;
      }
    }
    var colFinals = [];
    for (var c = 0; c < 4; c++) colFinals.push([res.grid[c], res.grid[4 + c], res.grid[8 + c], res.grid[12 + c]]);
    var reachRows = detectReach(colFinals);
    /* v12: 16칸 전부 레드마 WILD → 올 레드마 잭팟 연출 · 5단계 진입 판 → 파랑 점등 */
    var allWild = !!(res.grid && res.grid.length === 16 && res.grid.every(function (s) { return s === 7; }));
    var jackpotSeq = !!(plan === 5 && res.hasJackpot && allWild);
    var stage5Entry = !!(demoOn && demoPlan && demoPlan.enters.length >= 5 && demoIdx === demoPlan.enters[4]);

    startReelSpin();
    startHoof();
    var t0 = performance.now();
    var waitTo = function (ms) { var d = ms - (performance.now() - t0); return d > 0 ? wait(d) : Promise.resolve(); };
    var jobs = [];
    var land = function (c, opt) { var pr = landColumn(c, colFinals[c], opt); jobs.push(pr); return pr; };
    var p2 = null;

    /* ── v12: 올 레드마(16칸) 잭팟 — 1열 먼저 정지 → 2·3·4열 서로 다른 행 1칸 슬립 → 동전 대폭발 → 15초 피날레 ── */
    if (jackpotSeq) {
      await waitTo(T(180));
      await runAllRedmaJackpot(res, colFinals, land, waitTo, jobs);
      finishSpin(demoOn, demoIdx);
      return;
    }
    if (stage5Entry) { await waitTo(T(300)); enterStage(5); }   /* 5단계 진입 — 파랑 + 5단계 축제 BGM */

    /* ── 1~3열: 계획 단계(plan)에 맞춘 순차 착지 — 간격·낙하 모두 ×1.5 감속 ── */
    if (plan === 0) {
      await waitTo(T(460)); land(0, { m: 3, dur: T(280) });
      await waitTo(T(620)); land(1, { m: 3, dur: T(280) });
      await waitTo(T(780)); p2 = land(2, { m: 3, dur: T(280) });
    } else if (plan === 1 && !res.isRedma4Entry) {
      await waitTo(T(340)); enterStage(1, 'ladder-plan1');
      await waitTo(T(720)); land(0, { m: 3, dur: T(300) });
      await waitTo(T(880)); land(1, { m: 3, dur: T(300) });
      await waitTo(T(1040)); p2 = land(2, { m: 3, dur: T(300) });
    } else if (plan === 1 && res.isRedma4Entry) {
      /* v25: 레드마 4개 진입 판은 4번째 레드마가 다 맞고 축하 배너가 끝난 뒤에야 1단계 불(enterStage(1)) 점등! */
      await waitTo(T(720)); land(0, { m: 3, dur: T(300) });
      await waitTo(T(880)); land(1, { m: 3, dur: T(300) });
      await waitTo(T(1040)); p2 = land(2, { m: 3, dur: T(300) });
    } else if (plan === 2) {
      await waitTo(T(340)); enterStage(1, 'ladder-plan2');
      await waitTo(T(720)); land(0, { m: 3, dur: T(300) });
      await waitTo(T(860)); enterStage(2, 'ladder-plan2');
      await waitTo(T(1020)); land(1, { m: 3, dur: T(320) });
      await waitTo(T(1480)); p2 = land(2, { m: 6, dur: T(640), mode: 'slow' });
    } else if (plan === 3) {
      await waitTo(T(340)); enterStage(1, 'ladder-plan3');
      await waitTo(T(720)); land(0, { m: 3, dur: T(300) });
      await waitTo(T(860)); enterStage(2, 'ladder-plan3');
      await waitTo(T(1020)); land(1, { m: 3, dur: T(320) });
      await waitTo(T(1240)); enterStage(3, 'ladder-plan3'); spotlightExpect(colFinals);
      await waitTo(T(1840)); p2 = land(2, { m: 7, dur: T(700), mode: 'slow' });
    } else { /* plan 4 · 5 */
      await waitTo(T(340)); enterStage(1, 'ladder-plan45');
      await waitTo(T(720)); land(0, { m: 3, dur: T(300) });
      await waitTo(T(860)); enterStage(2, 'ladder-plan45');
      await waitTo(T(1020)); land(1, { m: 3, dur: T(320) });
      await waitTo(T(1240)); enterStage(3, 'ladder-plan45'); spotlightExpect(colFinals);
      await waitTo(T(1840)); p2 = land(2, { m: 7, dur: T(700), mode: 'slow' });
      await waitTo(T(1960)); enterStage(4, 'ladder-plan45');
    }

    /* ── 마지막 1열(3열): 가로 3개 리치면 롱 스핀 + 슬로모션 착지 / 아니면 기존 순차 착지 ── */
    if (reachRows.length) {
      await p2;                                  /* 앞 3열 착지 완료 → 리치 발동 */
      triggerReach(reachRows, plan);
      await wait(res.isRedma4Entry ? 2600 : REACH_ROLL);   /* v24: 레드마 3개 후 4번째 칸 한참 더 쫄깃하게 회전! */
      land(3, { m: res.isRedma4Entry ? 11 : 8, dur: res.isRedma4Entry ? 1100 : REACH_LAND, mode: 'reach' });
    } else if (plan === 0) {
      await waitTo(T(940)); land(3, { m: 3, dur: T(280) });
    } else if (plan === 1) {
      await waitTo(T(1200)); land(3, { m: 3, dur: T(300) });
    } else if (plan === 2) {
      await waitTo(T(2040)); land(3, { m: 6, dur: T(640), mode: 'slow' });
    } else if (plan === 3) {
      await waitTo(T(2420)); land(3, { m: 7, dur: T(700), mode: 'slow' });
    } else {
      await waitTo(T(2180)); land(3, { m: 10, dur: T(1720), mode: 'superslow' });
    }
    await Promise.all(jobs);
    stopHoof();
    stopStageSfx();
    stopReachTension(); Bgm.duck(false);
    await wait(70);

    /* ---------- 결과 공개 ---------- */
    var tier = winTier(res);
    if (res.lines.length > 0) {
      showWins(res);
      var hasWild4Line = Array.isArray(res.lines) && res.lines.some(function (w) { return w && w.sym === 7 && w.kind === '4'; });
      var wildCount = Array.isArray(res.grid) ? res.grid.filter(function (v) { return v === 7; }).length : 0;
      if (hasWild4Line && wildCount < 16) {
        triggerEntryCelebration();   /* v26: 실제 res.lines 기준 가로/세로/대각선 레드마 4개 착지 직후에만 3초 축하 배너 + C안 EDM 팡파레! */
        await wait(3050);
        if (activeStage === 0) enterStage(1, 'wild4-entry');   /* 4개 다 맞고 축하 배너 끝난 뒤에만 1단계 불·예시중 점등! (v50: WILD×4 예외 경로) */
      }
      var tierCls = tier === 4 ? 'jackpot' : (tier === 3 ? 'high' : (tier === 2 ? 'mid' : ''));
      var dur = tier === 4 ? 2200 : (tier === 3 ? 1400 : (tier === 2 ? 1150 : 780));
      setWinbar('win ' + tierCls, tier === 4 ? '👑' : (tier >= 2 ? '🏆' : '✨'), '당첨 +0', winSummary(res));
      if (tier >= 2 && !res.isRedma4Entry) {
        if (tier === 2) showCelebrate(winSummary(res), 'BIG WIN', 2);
        else if (tier === 3) showCelebrate(winSummary(res), 'MEGA WIN', 3);
        else showCelebrate(MT('레드마 WILD ×4'), 'JACKPOT!', 4);
      }
      /* v51 — 당첨금도 마스터 지갑에 원자적 합산 요청 후 표시 (단독 모드는 기존 직접 반영 그대로) */
      if (WALLET_MASTER) { state.lastWin = res.total; await walletDelta(res.total, 'win'); walletStats.wins += res.total; }
      else { state.balance += res.total; persistBalance(); state.lastWin = res.total; walletStats.wins += res.total; }
      if (tier === 4 && !res.isRedma4Entry) enterStage(5, 'wild4-jackpot');   /* v50: 초희소 WILD×4 전용 5단계 — 일반 순차 사다리와 분리된 예외 */
      fireWinFx(res, tier);
      await countUp(res.total, dur, tier >= 2);
      /* 축하 배너 유지 시간 */
      var cbHold = tier === 4 ? 1500 : (tier === 3 ? 700 : (tier === 2 ? 450 : 0));
      var stageHold = plan >= 4 ? 700 : (plan >= 1 ? 450 : 0);
      await wait(Math.max(cbHold, stageHold));
      hideCelebrate();
      resetStage();
      if (tier === 4 && !res.isRedma4Entry) {
        if (IS_POSEIDON) { try { await Storm.waitSharkSmash(); } catch (e) {} }   /* v34 포세이돈: 상어 3연타·유리 파쇄 끝난 뒤에 5단계 종료(금·파편 소등) */
        if (demoOn) { setActiveStage(0); applyStageVisual(0); }   /* 테스트 코스: 비올레드마 자연 잭팟도 기본색·평시 BGM 복귀 */
        else retireRealStage();                                    /* v44 정식 모드: 기본색 복귀 + 다음 예시 쿨다운 시작 */
      }
      for (var c2 = 0; c2 < 4; c2++) reelEls[c2].classList.remove('spot');
    } else {
      if (activeStage >= 1) {
        if (!demoOn && activeStage <= REAL_STAGE_MAX) {
          /* v44 — 정식 모드: 자연 1·2단계 예시가 꽝으로 끝날 때 '예시 스톱 보너스'는 가끔만(REAL_STAGE_BONUS_PCT),
             대부분은 조용히 기본색으로 복귀하고 쿨다운 뒤 다음 1단계 예시를 시작한다 */
          var bonusPct = REAL_STAGE_BONUS_PCT[activeStage] || 0;
          var giveBonus = bonusPct > 0 && rng() < bonusPct;
          await wait(plan >= 1 ? 260 : 120);
          if (giveBonus) {
            await runStageBonus(activeStage);
          } else {
            setWinbar('lose', '🎰', '아쉽지만 다음 스핀에 도전!', '당첨 없음');
            await wait(360);
            resetStage();
          }
          retireRealStage();
        } else {
          /* v12: 1~4단계 예시 스톱(꽝) — 단계 보너스를 몇 판에 나눠 연속 그림 매칭으로 분할 지급 후 기본색·평시 BGM 복귀
             v15: 5단계 꽝(예시 스톱 보너스 200만 · v47)도 같은 경로 — C안 팡파레·실버 동전·350° 빔 */
          await wait(plan >= 1 ? 260 : 120);
          await runStageBonus(activeStage);
        }
      } else {
        setWinbar('lose', '🎰', '아쉽지만 다음 스핀에 도전!', '당첨 없음');
        await wait(plan >= 1 ? 480 : 220);
        resetStage();
      }
    }
    /* ── 실전 모드: 예고 지속(hold) 종료 판정 ──
       · 예고 단계(1~4)가 켜진 상태에서 꽝(예시 스톱 · totalWin 0)이면 단계 보너스 분할 지급 후 기본(시안)으로 서서히 복귀(runStageBonus 내부)
       · 꽝 없이 당첨만 이어져도 STAGE_HOLD_MAX(20)판 동안 상위 단계로 못 가면 그 판 종료와 함께 복귀
       · 더 높은 단계로 올라가면 즉시 승격(stageSpins = 0) · 5단계(잭팟)는 피날레 종료 때 복귀
       · 테스트 체험 모드는 스케줄(각 10~20판)대로 유지 — 미스 없이 쇼케이스 램프가 끊기지 않음 */
    if (!demoOn && activeStage >= 1 && activeStage <= 4) {
      if (!(res.total > 0) || stageSpins >= STAGE_HOLD_MAX) retireRealStage();
    }
    finishSpin(demoOn, demoIdx);
  }

  /* ============================================================
     버튼 · 자동 · 충전 · 토스트
     ============================================================ */
  function startAuto(n) {
    state.autoTotal = n; state.auto = n;
    updateAutoUI();
    if (!state.busy) kickSpin();
  }
  function stopAuto() {
    state.autoTotal = 0; state.auto = 0;
    if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; }
    updateAutoUI(); updateActions();
  }
  function updateAutoUI() {
    [[10, btnAuto10], [50, btnAuto50]].forEach(function (pair) {
      var n = pair[0], b = pair[1];
      var active = state.autoTotal === n;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
      b.disabled = state.autoTotal > 0 && !active;
      b.innerHTML = active ? ('■ 정지 <b>' + state.auto + ' / ' + state.autoTotal + '</b>') : ('AUTO <b>' + n + '</b>');
    });
  }
  function updateActions() {
    var autoOn = state.autoTotal > 0;
    /* v52 — 무료 충전(리필) 버튼은 항상 클릭 가능: disabled 금지 */
    if (btnRecharge) btnRecharge.disabled = false;
    if (state.busy) {
      spinBtn.disabled = !autoOn;
      spinBtn.classList.add('is-spinning');
      spinBtn.classList.toggle('is-stop', autoOn);
      spinLabel.textContent = autoOn ? '■ 자동 정지' : 'SPIN';
    } else {
      spinBtn.classList.remove('is-spinning');
      spinBtn.classList.toggle('is-stop', autoOn);
      spinBtn.disabled = !autoOn && state.balance < BET;
      spinLabel.textContent = autoOn ? '■ 자동 정지' : 'SPIN';
    }
    updateAutoUI();
  }
  function pulseRecharge() {
    btnRecharge.classList.remove('pulse'); void btnRecharge.offsetWidth; btnRecharge.classList.add('pulse');
  }
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    toastEl.style.animation = 'none'; void toastEl.offsetWidth; toastEl.style.animation = '';
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.hidden = true; }, 2400);
  }
  /* v36 — 스핀 시작 공용: 어떤 예외가 나도 state.busy 를 반드시 풀어 SPIN 버튼이 영구히 먹통이 되지 않게 */
  function kickSpin() {
    try {
      var pr = runSpin();
      if (pr && typeof pr.catch === 'function') {
        pr.catch(function () { state.busy = false; state.spinning = false; try { updateActions(); } catch (e2) {} });
      }
    } catch (e) {
      state.busy = false; state.spinning = false;
      try { updateActions(); } catch (e2) {}
    }
  }

  spinBtn.addEventListener('click', function () {
    if (state.busy) { if (state.autoTotal > 0) { stopAuto(); toast('자동 스핀을 정지합니다'); } return; }
    if (state.autoTotal > 0) { stopAuto(); return; }
    /* v36 — 예시 미리보기(?test=1)가 떠 있으면 즉시 접고 정상 스핀을 시작한다(예시 중에도 SPIN 항상 동작) */
    if (testPrev.active) { try { testPreviewCancel(); } catch (e) {} }
    sfx.click();
    kickSpin();
  });
  btnAuto10.addEventListener('click', function () {
    sfx.click();
    if (state.autoTotal === 10) { stopAuto(); return; }
    startAuto(10);
  });
  btnAuto50.addEventListener('click', function () {
    sfx.click();
    if (state.autoTotal === 50) { stopAuto(); return; }
    startAuto(50);
  });
  btnRecharge.addEventListener('click', function () {
    sfx.click();
    /* v52 — 통일 레드 정책: 500 이상이면 잔액 변경 0 + 안내 토스트 (버튼은 항상 클릭 가능) */
    if (state.balance >= REFILL_MIN_BALANCE) { toast(REFILL_GUARD_MSG); return; }
    if (state.busy) { toast('스핀이 끝난 뒤 충전할 수 있습니다'); return; }
    if (WALLET_MASTER) {
      /* v51 — 무료 충전도 마스터 지갑에 요청 (원자적) · v52: 부모도 masterBalance >= 500 이면 거절 → 동일 안내 토스트 */
      walletDelta(START_BALANCE - state.balance, 'recharge').then(function (r) {
        if (r && r.ok) { walletStats.charges++; toast(REFILL_DONE_MSG); }
        else { toast(REFILL_GUARD_MSG); }
      });
      return;
    }
    state.balance = START_BALANCE; persistBalance();
    balanceEl.textContent = fmt(state.balance);
    walletStats.charges++;
    toast(REFILL_DONE_MSG);
    updateActions();
  });
  btnSound.addEventListener('click', function () {
    state.sound = !state.sound;
    try { localStorage.setItem(LS_SOUND, state.sound ? '1' : '0'); } catch (e) {}
    renderSound();
    if (state.sound) {
      ac(); Bgm.start(); sfx.click();
      if (hoof.on) setHoofStage(Number(app.getAttribute('data-stage')) || 0);
      if (reachState.on) { Bgm.duck(true); startReachTension(); }
    } else { stopStageSfx(); stopSamples(); stopReachTension(); Bgm.stop(); }
  });
  function renderSound() {
    sndIco.textContent = state.sound ? '🔊' : '🔇';
    sndTxt.textContent = state.sound ? '소리 ON' : '소리 OFF';
    btnSound.classList.toggle('off', !state.sound);
    btnSound.setAttribute('aria-pressed', state.sound ? 'true' : 'false');
    /* v42 멀티 4분할: 이 칸이 소리 포커스면 제목 옆 🔊 점등 */
    if (msndDot) { msndDot.textContent = state.sound ? '🔊' : '🔇'; msndDot.classList.toggle('on', !!state.sound); }
    updateAudioGuide();       /* 소리 OFF면 "탭하여 소리 켜기" 배지도 즉시 숨김 (v11) */
    /* v32 멀티 슬롯: 부모(multi.html)가 머신별 음소거 상태를 동기화할 수 있게 알린다 */
    try { if (EMBED && window.parent && window.parent !== window) window.parent.postMessage({ source: 'redgame-redmaslot', type: 'rg-sound-state', machine: MACHINE, on: !!state.sound }, '*'); } catch (e) {}
  }
  /* v32 멀티 슬롯 → 머신 iframe 소리 제어(부모 요청) */
  function setSoundFromParent(on) {
    on = !!on;
    if (state.sound === on) { renderSound(); return; }
    state.sound = on;
    renderSound();
    if (on) {
      ac(); Bgm.start(); sfx.click();
      if (hoof && hoof.on) setHoofStage(Number(app.getAttribute('data-stage')) || 0);
      if (reachState && reachState.on) { Bgm.duck(true); startReachTension(); }
    } else { stopStageSfx(); stopSamples(); stopReachTension(); Bgm.stop(); }
  }

  /* ---------------- 테마 ---------------- */
  function applyTheme(t) {
    t = (t === 'light') ? 'light' : 'dark';
    if (IS_THEMED) t = 'dark';   /* v32/v33: 포세이돈·야인시대는 일러스트 고정 테마 */
    document.documentElement.setAttribute('data-theme', t);
    var isDark = t === 'dark';
    themeIco.textContent = isDark ? '☀' : '🌙';
    themeTxt.textContent = isDark ? '라이트' : '다크';
    if (metaTheme) metaTheme.setAttribute('content', isDark ? (IS_POSEIDON ? '#02121F' : (IS_YAIN ? '#170C06' : (IS_CASINO ? '#0A0910' : '#05080F'))) : '#F4F6FA');
    Mood.refresh && Mood.refresh();
  }
  btnTheme.addEventListener('click', function () {
    sfx.click();
    if (EMBED && window.parent !== window) {
      try { window.parent.postMessage({ source: 'redgame-redmaslot', type: 'rg-toggle-theme' }, '*'); } catch (e) {}
    } else {
      var t = curTheme() === 'dark' ? 'light' : 'dark';
      applyTheme(t);
      try { localStorage.setItem(LS_THEME, t); } catch (e) {}
    }
  });
  window.addEventListener('message', function (ev) {
    var d = ev.data;
    if (!d || typeof d !== 'object') return;
    if (d.type === 'rg-theme' && (d.theme === 'dark' || d.theme === 'light')) applyTheme(d.theme);
    /* v32 멀티 슬롯(multi.html) ↔ 머신 iframe 제어 */
    else if (d.type === 'rg-sound') setSoundFromParent(d.on);
    else if (d.type === 'rg-spin') { if (!state.busy) kickSpin(); }
    /* v51 — 단일 통합 지갑: 마스터 잔액 동기화 / 거절 응답 */
    else if (d.type === 'rg-wallet-sync') onWalletSync(d);
    else if (d.type === 'rg-wallet-reject') onWalletReject(d);
  });
  btnBack.addEventListener('click', function (ev) {
    ev.preventDefault();
    if (EMBED && window.parent !== window) {
      /* 멀티 슬롯(부모 iframe)에게 '뒤로' 위임 (허브=레드겜 닫기 / 멀티=대기 창으로) */
      try { window.parent.postMessage({ source: 'redgame-redmaslot', type: 'rg-back' }, '*'); } catch (e) {}
      return;
    }
    /* 2027-01-03 — 스탠드얼론 · 게임 팝업 iframe 모두: 슬롯 대기창(lobby.html)으로 복귀.
       홈페이지를 iframe 안에 중첩 로딩하지 않는다 (← 대기 창 은 항상 슬롯 대기창으로). */
    window.location.href = 'lobby.html?v=54';
  });

  /* ---------------- 배당표 모달 ---------------- */
  function buildPaytable() {
    var E = Engine;
    var probs = E.lineProbs();
    var gradeTxt = ['저배당', '저배당', '저배당', '저배당', '중배당', '중배당', '고배당', '특수'];
    var html = '';
    /* v11: 배당표 요약은 '당첨 빈도'부터 3장만 — 수익률·정책 문구는 표시하지 않는다 */
    /* v47: 당첨 빈도·4매치·백마·WILD×4 실측 갱신 (5M 스핀 시뮬 · 전수 열거 WILD×4 1/2,441) */
    html += '<div class="pay-summary">' +
      '<div class="ps-item"><span>당첨 빈도</span><strong>74.5%</strong><em>약 1.34스핀마다</em></div>' +
      '<div class="ps-item"><span>1스핀 베팅</span><strong>' + fmt(E.BET) + '<i>레드</i></strong><em>10라인 × ' + E.LINE_BET + '</em></div>' +
      '<div class="ps-item"><span>잭팟</span><strong>' + fmt(E.PAY4[7]) + '<i>레드</i></strong><em>WILD×4 · 약 2,440스핀마다</em></div>' +
      '</div>';
    html += '<h3 class="pay-h">심볼별 배당 · 가중치 (100칸 가중 스트립)</h3>';
    html += '<div class="pay-table-wrap"><table class="pay-table">' +
      '<colgroup><col class="c-sym"><col class="c-grade"><col class="c-wt"><col class="c-p4"><col class="c-pr4"><col class="c-p3"><col class="c-pr3"></colgroup>' +
      '<thead><tr>' +
      '<th>심볼</th><th>등급</th><th>가중치</th><th>4매치 배당</th><th>4매치 확률</th><th>3매치 배당</th><th>3매치 확률</th>' +
      '</tr></thead><tbody>';
    for (var s = 0; s < 8; s++) {
      html += '<tr data-sym="' + E.SYMBOLS[s] + '">' +
        '<td class="pt-sym"><span class="pt-sym-in"><img src="' + ICON_DIR + E.SYMBOLS[s] + '.webp" alt="" width="26" height="26"><span class="pt-nm"><b>' + E.NAMES[s] + '</b><em>' + E.EN[s] + '</em></span></span></td>' +
        '<td>' + gradeTxt[s] + '</td>' +
        '<td>' + E.WEIGHTS[s] + '칸</td>' +
        '<td class="pt-pay">' + fmt(E.PAY4[s]) + (s === 7 ? '<i>잭팟</i>' : '') + '</td>' +
        '<td>' + (probs[s].p4 * 100).toFixed(4) + '%</td>' +
        '<td class="pt-pay">' + fmt(E.PAY3[s]) + '</td>' +
        '<td>' + (probs[s].p3 * 100).toFixed(3) + '%</td></tr>';
    }
    html += '</tbody></table></div>';
    html += '<p class="pay-note">단위: 레드 · 라인베팅 ' + E.LINE_BET + '레드 기준 · 확률은 라인 1개 기준 (3매치 확률은 3칸 창 2개 합산)</p>';

    html += '<h3 class="pay-h">10라인 구성 — 가로 4 · 세로 4 · 대각선 2</h3><div class="line-grid">';
    for (var li = 0; li < 10; li++) {
      html += '<div class="line-mini"><span class="lm-name">' + E.LINE_NAMES[li] + '</span><div class="lm-board">';
      for (var i = 0; i < 16; i++) html += '<i class="' + (E.LINE_IDX[li].indexOf(i) >= 0 ? 'on' : '') + '"></i>';
      html += '</div></div>';
    }
    html += '</div>';

    html += '<ul class="pay-rules">' +
      '<li><b>추첨</b> — 4×4 16칸 각 칸을 100칸 가중치표에서 <b>독립적으로</b> 뽑습니다. 매 스핀 새로 섞입니다.</li>' +
      '<li><b>4매치</b> — 10라인 중 한 라인의 4칸이 모두 같은 심볼이면 지급. <b>레드마 WILD</b>는 모든 심볼을 대체합니다(자연 심볼 1개 이상 필요).</li>' +
      '<li><b>3매치 소당첨</b> — 라인 안의 3칸 창(1-2-3 · 2-3-4)에서 3칸이 같은 심볼이면 지급.</li>' +
      '<li><b>잭팟</b> — 한 라인에 레드마 WILD 4개 = <b>' + fmt(E.PAY4[7]) + ' 레드</b>.</li>' +
      '<li><b>지급</b> — 한 라인에서는 가장 높은 배당 1개만 지급하고, 여러 라인이 동시에 맞으면 모두 합산합니다.</li>' +
      '<li><b>당첨 빈도 74.5%</b> · 4매치 5.0스핀마다 · 백마 4매치 950스핀마다</li>' +
      '</ul>';

    /* 예시 단계 비주얼 가이드 — 그림·색상·한 줄 타이틀만 (금액·확률 스포일러 없음) */
    var GUIDE = [
      { n: 1, pal: 'red',    step: '1단계 · 빨강', title: '미세 맥동',    sub: '두근거림 시작',            on: [5, 10] },
      { n: 2, pal: 'orange', step: '2단계 · 주황', title: '이중 후광',    sub: '분위기 고조',              on: [5, 6, 9] },
      { n: 3, pal: 'yellow', step: '3단계 · 노랑', title: '🐴 히이잉~',   sub: '스포트라이트 · 고급 예고!', on: [4, 5, 6] },
      { n: 4, pal: 'green',  step: '4단계 · 초록', title: 'FINAL CHANCE', sub: '초긴장 돌파!',             on: [4, 5, 6, 7] },
      { n: 5, pal: 'blue',   step: '5단계 · 파랑', title: '대박 잭팟!',   sub: '팡파레 + 폭죽',            on: [0, 1, 2, 3] }
    ];
    html += '<h3 class="pay-h">예시 단계 — 이렇게 터집니다</h3><div class="stage-guide" role="list">';
    for (var gi = 0; gi < GUIDE.length; gi++) {
      var gd = GUIDE[gi];
      html += '<div class="sg-card sg-' + gd.n + ' pal-' + gd.pal + '" role="listitem">' +
        '<div class="sg-frame" aria-hidden="true"><span class="sg-reels">';
      for (var ci = 0; ci < 16; ci++) html += '<i class="' + (gd.on.indexOf(ci) >= 0 ? 'on' : '') + '"></i>';
      html += '</span></div>' +
        '<span class="sg-step">' + gd.step + '</span>' +
        '<strong class="sg-title">' + gd.title + '</strong>' +
        '<em class="sg-sub">' + gd.sub + '</em></div>';
    }
    html += '</div>';
    html += '<p class="pay-legal">본 게임은 <b>가상 레드(게임 내 포인트) 전용 오락 콘텐츠</b>입니다. 레드는 현금·상품으로 환전·양도·판매할 수 없으며, 유료로 구매할 수 없습니다. 실제 경마·베팅·적중 보상과 무관합니다.</p>';
    payBody.innerHTML = MT(html);   /* v32 포세이돈: 배당표 안 '레드마 WILD' 등 문구 자동 치환 */
  }
  function openPay() {
    payModal.hidden = false;
    document.body.style.overflow = 'hidden';
    setTimeout(function () { try { payClose.focus(); } catch (e) {} }, 30);
  }
  function closePay() {
    payModal.hidden = true;
    document.body.style.overflow = '';
  }
  btnInfo.addEventListener('click', function () { sfx.click(); openPay(); });
  payClose.addEventListener('click', closePay);
  payModal.addEventListener('click', function (ev) { if (ev.target && ev.target.getAttribute && ev.target.getAttribute('data-close')) closePay(); });
  window.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && !payModal.hidden) closePay(); });

  /* ============================================================
     초기화
     ============================================================ */
  /* v32 — 포세이돈 테마 정적 UI 치환(제목·배당표 제목·접근성 라벨) — 1호기(redma)는 무동작 */
  function applyMachineUI() {
    if (!IS_THEMED) return;
    document.documentElement.setAttribute('data-machine', MACHINE);
    document.documentElement.setAttribute('data-theme', 'dark');
    var back = $('btnBack');
    var tt = document.querySelector('.theme-toggle');
    if (IS_POSEIDON) {
      document.title = '[W] 포세이돈 · 4×4 · 10라인';
      var payT = $('payTitle'); if (payT) payT.textContent = '포세이돈 배당표';
      if (monitorEl) monitorEl.setAttribute('aria-label', '포세이돈 4×4 릴');
      var ft = $('feverTitle'); if (ft) ft.textContent = '올 포세이돈 잭팟!';
      var vb = $('verBadge'); if (vb) vb.setAttribute('title', '포세이돈 v54');
      if (back) { back.innerHTML = '<span aria-hidden="true">←</span> 대기 창'; back.setAttribute('aria-label', '대기 창으로 돌아가기'); }
    } else if (IS_YAIN) {
      document.title = '[W] 야인시대 · 4×4 · 10라인';
      var payT2 = $('payTitle'); if (payT2) payT2.textContent = '야인시대 배당표';
      if (monitorEl) monitorEl.setAttribute('aria-label', '야인시대 4×4 릴');
      var ft2 = $('feverTitle'); if (ft2) ft2.textContent = '올 김두한 잭팟!';
      var vb2 = $('verBadge'); if (vb2) vb2.setAttribute('title', '야인시대 v54');
      if (back) { back.innerHTML = '<span aria-hidden="true">←</span> 대기 창'; back.setAttribute('aria-label', '대기 창으로 돌아가기'); }
    } else if (IS_CASINO) {
      document.title = '[W] 카지노 로열 · 4×4 · 10라인';
      var payT3 = $('payTitle'); if (payT3) payT3.textContent = '카지노 로열 배당표';
      if (monitorEl) monitorEl.setAttribute('aria-label', '카지노 로열 4×4 릴');
      var ft3 = $('feverTitle'); if (ft3) ft3.textContent = '올 카지노 로열 잭팟!';
      var vb3 = $('verBadge'); if (vb3) vb3.setAttribute('title', '카지노 로열 v54');
      if (back) { back.innerHTML = '<span aria-hidden="true">←</span> 대기 창'; back.setAttribute('aria-label', '대기 창으로 돌아가기'); }
    }
    /* 포세이돈·야인시대는 일러스트 고정 테마 — 라이트/다크 토글 숨김 */
    if (tt) tt.style.display = 'none';
  }
  /* ---------- v35 — ?test=1 전용 플로팅 미리보기 바 (4개 머신 공통 · 일반 접속에는 DOM 생성 0 · position:fixed라 릴판 좌표 무영향)
     v36 개편 —
       · 1~5·JP 버튼 예시는 스스로 끝난다(자동 종료 후 깔끔 정리). 예전엔 data-live(화면 전체 appShakeHard 진동)가 영원히 남고
         activeStage 도 그대로 남아 '4단계 예시가 끝나지 않고 SPIN 이 먹통'처럼 보였다.
       · 예시 중 화면 전체 진동(data-live)은 잠깐(1.15초)만 → SPIN 버튼을 평소처럼 누를 수 있고, SPIN 을 누르면 미리보기를
         즉시 접고 정상 스핀을 시작한다.
       · 현재 단계가 높아도 1~5 버튼은 항상 그 단계를 새로 보여 준다(enterStage 는 상위 단계로만 올라 낮은 버튼이 먹통이던 문제).
       · ✕ 오른쪽에 '전체' 버튼 — 1 → 2 → 3 → 4 → 5 → JP(잭팟/강림) 자동 진행(포세이돈 5단계는 상어 3연타·유리 파쇄 완주 후 JP).
       · 진행 중 ✕ 를 누르면 예약된 모든 타이머·연출·오버레이를 즉시 정리한다. ------------------------------ */
  var TEST_PREV_MS = { 1: 3000, 2: 3000, 3: 3200, 4: 3600 };     /* 단계별 예시 감상 시간(ms) */
  var TEST_PREV_CALM_MS = 1150;                                   /* data-live(화면 전체 진동) 해제까지 */
  var TEST_HERO_HOLD_MS = 2900;                                   /* 포세이돈 강림 감상 */
  var TEST_JP_HOLD_MS = 5200;                                     /* 다른 머신 JP 폭발 감상 */
  var TEST_ALL_STEP_MS = [2900, 2900, 3100, 3300];               /* 전체 진행: 1~4단계 간격 */
  var testPrev = { active: false, seq: false, runId: 0, timers: [] };
  function testPrevCancelTimers() { for (var i = 0; i < testPrev.timers.length; i++) clearTimeout(testPrev.timers[i]); testPrev.timers.length = 0; }
  function testPrevAlive(my) { return testPrev.active && testPrev.runId === my; }
  function testJackpot() {
    if (IS_POSEIDON) {
      /* 포세이돈: 5단계 진입 → 번개·상어 3연타·유리 파쇄 → 포세이돈 강림 피날레 */
      enterStage(5); setActiveStage(5);
      return;
    }
    enterStage(5); setActiveStage(5);
    app.setAttribute('data-jackpot', '1');
    try { flash(); bigShake(); } catch (e) {}
    try { casinoHeroShow(); yainHeroShow(); } catch (e) {}
    try { FX.coinMegaBurst(); FX.setBeamMode('jackpot-club'); FX.jackpotFever(6000, { skipMega: true, delayMs: 900 }); } catch (e) {}
  }
  function testClear() {
    try { FX.clear(); } catch (e) {}
    try { poseidonHeroHide(); yainHeroHide(); casinoHeroHide(); } catch (e) {}
    try { Storm.off(); } catch (e) {}
    try { CasinoFx.off(); } catch (e) {}
    try { stopStageSfx(); stopHoof(); } catch (e) {}
    try { hideFeverBar(); hideCelebrate(); clearWinVisuals(); } catch (e) {}
    app.removeAttribute('data-jackpot');
    app.removeAttribute('data-live');
    setActiveStage(0); applyStageVisual(0);
    try { resetStage(); } catch (e) {}
    if (stageChip) stageChip.hidden = true;
    if (finalBadge) finalBadge.hidden = true;
  }
  /* 예시 미리보기 완전 취소(✕ · SPIN 진입 시) — 예약된 모든 타이머 무효화 + 연출 정리 */
  function testPreviewCancel() {
    testPrev.runId++;
    testPrev.active = false; testPrev.seq = false; testPrev.stage = 0;
    testPrevCancelTimers();
    try { testClear(); } catch (e) {}
  }
  function testPreviewFinish(my) {
    if (my != null && my !== testPrev.runId) return;
    testPrev.active = false; testPrev.seq = false; testPrev.stage = 0;
    testPrevCancelTimers();
    try { testClear(); } catch (e) {}
  }
  function testPrevCalmLater(my, alive) {
    testPrev.timers.push(setTimeout(function () { if (alive()) app.removeAttribute('data-live'); }, TEST_PREV_CALM_MS));
  }
  /* 포세이돈 5단계 — 상어 3연타·유리 파쇄가 끝날 때까지 대기(시작조차 안 하면 maxMs 뒤 통과) */
  function testWaitSmashDone(my, maxMs) {
    return new Promise(function (resolve) {
      var t0 = performance.now(), seen = false;
      (function poll() {
        if (!testPrevAlive(my)) { resolve(false); return; }
        var st = null; try { st = Storm.status(); } catch (e) {}
        var sm = (st && st.smash) ? st.smash : null;
        var sh = !!(st && st.glass && st.glass.shattered);
        if (sm) seen = true;
        var el = performance.now() - t0;
        if ((seen && !sm) || (sh && !sm) || el > maxMs) { resolve(true); return; }
        setTimeout(poll, 110);
      })();
    });
  }
  function testApplyStage(n) {
    /* 현재 단계와 무관하게 항상 그 단계를 새로 보여 준다 */
    try { enterStage(n); if (activeStage !== n) setActiveStage(n); } catch (e) {}
  }
  /* 단일 단계 예시 (1~5 · JP) — 스스로 끝나고 정리 */
  function testPreviewStage(n) {
    testPrevCancelTimers();
    var my = ++testPrev.runId;
    testPrev.active = true; testPrev.seq = false; testPrev.stage = n;
    try { testClear(); } catch (e) {}
    testApplyStage(n);
    testPrevCalmLater(my, function () { return testPrevAlive(my); });
    if (n <= 4) {
      testPrev.timers.push(setTimeout(function () { if (testPrevAlive(my)) testPreviewFinish(my); }, TEST_PREV_MS[n] || 3200));
    } else if (IS_POSEIDON) {
      testWaitSmashDone(my, 9000).then(function () {
        if (!testPrevAlive(my)) return;
        testPrev.timers.push(setTimeout(function () { if (testPrevAlive(my)) testPreviewFinish(my); }, TEST_HERO_HOLD_MS));
      });
    } else {
      testPrev.timers.push(setTimeout(function () { if (testPrevAlive(my)) testPreviewFinish(my); }, 3000));
    }
  }
  function testPreviewJackpot() {
    testPrevCancelTimers();
    var my = ++testPrev.runId;
    testPrev.active = true; testPrev.seq = false; testPrev.stage = 5;
    try { testClear(); } catch (e) {}
    try { testJackpot(); } catch (e) {}
    testPrevCalmLater(my, function () { return testPrevAlive(my); });
    if (IS_POSEIDON) {
      testWaitSmashDone(my, 9000).then(function () {
        if (!testPrevAlive(my)) return;
        testPrev.timers.push(setTimeout(function () { if (testPrevAlive(my)) testPreviewFinish(my); }, TEST_HERO_HOLD_MS));
      });
    } else {
      testPrev.timers.push(setTimeout(function () { if (testPrevAlive(my)) testPreviewFinish(my); }, TEST_JP_HOLD_MS));
    }
  }
  /* '전체' — 1 → 2 → 3 → 4 → 5 → JP(잭팟/강림) 자동 진행 후 깔끔 정리 (4개 머신 공통) */
  function testPreviewAll() {
    testPrevCancelTimers();
    var my = ++testPrev.runId;
    testPrev.active = true; testPrev.seq = true; testPrev.stage = 0;
    try { testClear(); } catch (e) {}
    var alive = function () { return testPrevAlive(my) && testPrev.seq; };
    async function run() {
      var n;
      for (n = 1; n <= 4; n++) {
        if (!alive()) return;
        testPrev.stage = n;
        testApplyStage(n);
        testPrevCalmLater(my, alive);
        await wait(TEST_ALL_STEP_MS[n - 1]);
      }
      if (!alive()) return;
      /* 5단계 */
      testPrev.stage = 5;
      testApplyStage(5);
      testPrevCalmLater(my, alive);
      if (IS_POSEIDON) {
        await testWaitSmashDone(my, 9000);          /* 상어 3연타 → 유리 파쇄 → 포세이돈 강림(피날레)까지 완주 */
        if (!alive()) return;
        await wait(TEST_HERO_HOLD_MS);
        if (!alive()) return;
        /* JP — 스톰을 깨끗이 리셋한 뒤 잭팟(상어 3연타 → 강림)을 처음부터 다시 완주 */
        try { Storm.off(); } catch (e) {}
        await wait(260);
        if (!alive()) return;
        testPrev.stage = 5;
        try { setActiveStage(5); } catch (e) {}
        testPrevCalmLater(my, alive);
        await testWaitSmashDone(my, 9000);
        if (!alive()) return;
        await wait(TEST_HERO_HOLD_MS);
      } else {
        await wait(3000);                            /* 5단계 색·연출 감상 */
        if (!alive()) return;
        testPrev.stage = 5;
        try { enterStage(5); if (activeStage !== 5) setActiveStage(5); } catch (e) {}
        try { testJackpot(); } catch (e) {}          /* JP — 잭팟 폭발 + 강림 컷인 */
        testPrevCalmLater(my, alive);
        await wait(TEST_JP_HOLD_MS);
      }
      if (!alive()) return;
      testPreviewFinish(my);
    }
    run().catch(function () { if (testPrev.runId === my) testPreviewFinish(my); });
  }
  /* v47 — 정식 오픈: ?test=1 미리보기 바 제거(비활성) — DOM 생성 0 */
  function buildTestBar() { return; }
  /* v42 — 멀티 4분할 초슬림 임베드(embed=multi / multi=1): JACKPOT 금액을 헤더 '제목'과 같은 1줄로 옮긴다 */
  function applyMultiEmbed() {
    if (!EMBED_MULTI) return;
    var br = document.querySelector('.brand-row');
    var jp = $('jpMarquee');
    if (br && jp && jp.parentNode !== br) br.appendChild(jp);
  }
  function init() {
    applyMachineUI();
    applyMultiEmbed();
    buildPaytable();
    applyTheme(document.documentElement.getAttribute('data-theme') || 'dark');
    renderSound();
    balanceEl.textContent = fmt(state.balance);
    setWinbar('', '🎰', 'SPIN을 눌러 4×4 · 10라인에 도전하세요', '');
    updateActions();
    layout();
    renderDemoBadge(demoStep);
    bindAudioGuide();
    ensureAudioWatchdog();
    Mood.start();
    /* 초기 레이아웃 확정 후 한 번 더 측정 (폰트 로드 영향) */
    setTimeout(layout, 250);
    if (document.fonts && document.fonts.ready) { document.fonts.ready.then(function () { layout(); }).catch(function () {}); }
    /* v47: buildTestBar() 비활성 — ?test=1 미리보기 바는 정식 오픈에서 제공하지 않는다 */
    buildTestBar();
    /* v51 — 멀티 통합 지갑: 준비 완료 알림 → 부모가 현재 마스터 잔액(rg-wallet-sync)을 보내 준다 */
    if (WALLET_MASTER) walletHello();
  }
  init();

  /* 검증용 핸들 (확률·배당에는 영향 없음) */
  window.__redmaslot = {
    engine: Engine,
    state: state,
    planTeaser: planTeaser,
    winTier: winTier,
    spinOnce: runSpin,
    forceNextGrid: function (g) { forcedGrid = g; },
    fireWinFx: fireWinFx,
    sfx: sfx,
    audioState: function () { return AC ? AC.state : 'none'; },
    audioRecoverInfo: function () { return { count: audioRecoverCount, last: audioRecoverLast, state: AC ? AC.state : 'none', watchdog: !!audioWatchdog, sfxMaster: SFX_MASTER_GAIN, guide: audioGuideShown, bgmRebinds: bgmRebindCount, stallWatch: !!bgmStallWatch, stallRestarts: bgmStallRestarts, stallLog: bgmStallLog.slice() }; },
    audioMeter: function () { var m = finalMeter(); return { rms: +m.rms.toFixed(5), peak: +m.peak.toFixed(4), clip: m.clip }; },
    sfxProbe: function () { return sfxBusMeter(); },
    sfxGate: function () {
      return {
        on: SFX_GATE.on, stage: activeStage, locked: activeStage >= 1, sound: state.sound,
        blocked: SFX_GATE.blocked, passed: SFX_GATE.passed, decisivePassed: SFX_GATE.decisivePassed, decisiveCalls: SFX_GATE.decisiveCalls, lateDropped: SFX_GATE.lateDropped,
        byName: JSON.parse(JSON.stringify(SFX_GATE.byName)), lastBlocked: SFX_GATE.lastBlocked, log: SFX_GATE.log.slice(), decisiveLog: SFX_GATE.decisiveLog.slice(),
        duckBlocked: Bgm.debug().duckBlocked, bgmDuck: Bgm.status().duck, bgmDucked: Bgm.status().ducked
      };
    },
    sfxGateSet: function (on) { SFX_GATE.on = !!on; return SFX_GATE.on; },
    sfxGateReset: function () { SFX_GATE.blocked = 0; SFX_GATE.passed = 0; SFX_GATE.decisivePassed = 0; SFX_GATE.decisiveCalls = 0; SFX_GATE.lateDropped = 0; SFX_GATE.byName = {}; SFX_GATE.lastBlocked = ''; SFX_GATE.log = []; SFX_GATE.decisiveLog = []; },
    runDecisive: runDecisive,
    _playSample: playSample,          /* 검증용 — 샘플 게이트 단독 확인 */
    _sfxBlockProbe: function () { return stageMusicOn(); },
    audioGraph: function () {
      return {
        ctx: AC ? AC.state : 'none', sameCtx: mixCtx === AC, sumGain: mixSum ? mixSum.gain.value : null, outGain: mixOut ? mixOut.gain.value : null,
        limiter: limNode ? { threshold: limNode.threshold.value, knee: limNode.knee.value, ratio: limNode.ratio.value, attack: limNode.attack.value, release: limNode.release.value, reduction: limNode.reduction } : null,
        limiterCfg: LIMITER_CFG, sfxMaster: SFX_MASTER_GAIN, sfxBusCtxSame: sfxBusCtx === AC,
        samples: Object.keys(sampleBuffers).map(function (k) { return [k, +sampleBuffers[k].buf.duration.toFixed(3), sampleBuffers[k].rate]; }),
        samplePlaying: samplePlaying.length, meterRms: +finalMeter().rms.toFixed(5), meterPeak: +finalMeter().peak.toFixed(4),
        gainBalance: { thud: 0.175, heart: 0.16, drone: 0.135, reachHit: 0.175, reachLand: 0.225, reachStop: 1.15, reachLandWeight: 0.85 }
      };
    },
    wakeAudio: wakeAudio,
    checkBgmStall: checkBgmStall,
    recoverAudioContext: recoverAudioContext,
    bgm: Bgm,
    mood: Mood,
    fx: FX,
    fxStatus: function () { return FX.status(); },
    detectReach: detectReach,
    REACH: { roll: REACH_ROLL, land: REACH_LAND },
    STAGE_BGM_FILES: STAGE_BGM_FILES,
    STAGE_BGM_LOOP: STAGE_BGM_LOOP,
    JACKPOT_SLIP_ROWS: JACKPOT_SLIP_ROWS,
    JACKPOT_SLIP: { start: T(SLIP_START_MS[0]), spinMs: SLIP_SPIN_MS.slice(), turns: SLIP_TURNS.slice(), landMs: T(SLIP_LAND_MS), gapMs: SLIP_GAP_MS, slipRows: [JACKPOT_SLIP_ROWS[1], JACKPOT_SLIP_ROWS[2], JACKPOT_SLIP_ROWS[3]], tick: SLIP_TICK_MS, duckMul: SLIP_DUCK_MUL },
    get jackpot() {
      return {
        info: jackpotInfo,
        get fever() { return feverState; },
        FEVER_MS: JACKPOT_FEVER_MS,
        FEVER_ROUNDS: JACKPOT_FEVER_ROUNDS,
        get active() { return !!(feverState && feverState.active); }
      };
    },
    get stageBonus() { return stageBonusState; },
    get lastStageBonus() { return lastStageBonus; },
    STAGE_BONUS_ROUNDS: STAGE_BONUS_ROUNDS,
    /* v15 — 1·2단계 꽝 전용 A안 축하 음악 검증용 */
    stage1Fanfare: function () { return fanfareStatus(1); },
    stage2Fanfare: function () { return fanfareStatus(2); },
    stage3Fanfare: function () { return fanfareStatus(3); },
    stage4Fanfare: function () { return fanfareStatus(4); },
    stage5Fanfare: function () { return fanfareStatus(5); },
    stageFanfare: function (stage) { return fanfareStatus(stage || 1); },
    coinDebug: function () { return FX.coinDebug(); },
    setCoinTheme: function (t) { return FX.setCoinTheme(t); },
    STAGE1_BONUS: { file: STAGE1_BONUS_FILE, gain: STAGE1_BONUS_GAIN, fadeSec: STAGE_FAN_HOLD_SEC, crossSec: STAGE_FAN_CROSS_SEC, crossLeadSec: STAGE_FAN_CROSS_LEAD, beatsMs: STAGE1_BONUS_BEATS.slice(), leadMs: STAGE1_BONUS_LEAD, codaMs: STAGE1_BONUS_CODA, label: STAGE1_BONUS_LABEL, total: STAGE_BONUS_TOTAL[1] },
    STAGE2_BONUS: { file: STAGE2_BONUS_FILE, gain: STAGE2_BONUS_GAIN, fadeSec: STAGE_FAN_HOLD_SEC, crossSec: STAGE_FAN_CROSS_SEC, crossLeadSec: STAGE_FAN_CROSS_LEAD, beatsMs: STAGE2_BONUS_BEATS.slice(), leadMs: STAGE2_BONUS_LEAD, codaMs: STAGE2_BONUS_CODA, label: STAGE2_BONUS_LABEL, total: STAGE_BONUS_TOTAL[2] },
    STAGE3_BONUS: { file: STAGE3_BONUS_FILE, gain: STAGE3_BONUS_GAIN, fadeSec: STAGE_FAN_HOLD_SEC, crossSec: STAGE_FAN_CROSS_SEC, crossLeadSec: STAGE_FAN_CROSS_LEAD, beatsMs: STAGE3_BONUS_BEATS.slice(), leadMs: STAGE3_BONUS_LEAD, codaMs: STAGE3_BONUS_CODA, label: STAGE3_BONUS_LABEL, total: STAGE_BONUS_TOTAL[3] },
    STAGE4_BONUS: { file: STAGE4_BONUS_FILE, gain: STAGE4_BONUS_GAIN, fadeSec: STAGE_FAN_HOLD_SEC, crossSec: STAGE_FAN_CROSS_SEC, crossLeadSec: STAGE_FAN_CROSS_LEAD, beatsMs: STAGE4_BONUS_BEATS.slice(), leadMs: STAGE4_BONUS_LEAD, codaMs: STAGE4_BONUS_CODA, label: STAGE4_BONUS_LABEL, total: STAGE_BONUS_TOTAL[4] },
    STAGE5_BONUS: { file: STAGE5_BONUS_FILE, gain: STAGE5_BONUS_GAIN, fadeSec: STAGE_FAN_HOLD_SEC, crossSec: STAGE_FAN_CROSS_SEC, crossLeadSec: STAGE_FAN_CROSS_LEAD, beatsMs: STAGE5_BONUS_BEATS.slice(), leadMs: STAGE5_BONUS_LEAD, codaMs: STAGE5_BONUS_CODA, label: STAGE5_BONUS_LABEL, total: STAGE_BONUS_TOTAL[5] },
    STAGE_FAN: { holdSec: STAGE_FAN_HOLD_SEC, crossSec: STAGE_FAN_CROSS_SEC, crossLeadSec: STAGE_FAN_CROSS_LEAD },
    demo: {
      enabled: TEST_DEMO_CYCLE,
      COURSES: DEMO_COURSE_COUNT,
      LABELS: DEMO_COURSE_LABELS.slice(),
      get course() { return demoPlan ? demoPlan.course : demoCourse; },
      get kind() { return demoPlan ? demoPlan.kind : ''; },
      get label() { return demoPlan ? demoPlan.label : ''; },
      get phase() { return demoPhase(demoStep); },
      get len() { return demoPlan ? demoPlan.total : 0; },
      get plan() { return demoPlan; },
      get milestones() {
        var o = {};
        if (demoPlan) {
          for (var s = 1; s <= demoPlan.stages; s++) o[demoPlan.enters[s - 1]] = { stage: s, grid: (s === 5 ? DEMO_GRIDS[4] : DEMO_GRIDS[s]) };
          if (demoPlan.kind === 'jackpot') o[demoPlan.jackpotStep] = { stage: 5, grid: DEMO_GRIDS[5], kind: 'jackpot' };
          else o[demoPlan.bustStep] = { stage: demoPlan.bustStage, grid: null, kind: 'bust' };
        }
        return o;
      },
      reroll: function () { return rollDemoSchedule(demoCourse); },
      startCourse: function (n) {
        var c = clamp(parseInt(n, 10) || 1, 1, DEMO_COURSE_COUNT);
        demoStep = 1;
        var p = rollDemoSchedule(c);
        renderDemoBadge(demoStep);
        return p;
      },
      get step() { return demoStep; },
      setStep: function (n) { demoStep = clamp(parseInt(n, 10) || 1, 1, (demoPlan ? demoPlan.total : 1)); renderDemoBadge(demoStep); },
      get on() { return reachState.on; }
    },
    NETWORK_JACKPOT_THRESHOLD: NETWORK_JACKPOT_THRESHOLD,
    rollNetworkGate: rollNetworkGate,
    DEMO_HOLD: { min: DEMO_HOLD_MIN, max: DEMO_HOLD_MAX, leadMin: DEMO_LEAD_MIN, leadMax: DEMO_LEAD_MAX },
    stageDemoNote: function () {
      var el = stageDemoNoteEl; if (!el) return null;
      var cs = window.getComputedStyle(el); var led = el.querySelector('.sdn-led');
      return { hidden: el.hidden, visible: !el.hidden && cs.display !== 'none', text: stageDemoTextEl ? stageDemoTextEl.textContent : '', stage: el.getAttribute('data-stage'),
        animName: cs.animationName, animDur: cs.animationDuration, opacity: +(+cs.opacity).toFixed(3),
        ledColor: led ? window.getComputedStyle(led).backgroundColor : null };
    },
    get busy() { return state.busy; },
    get activeStage() { return activeStage; },
    get realStageGap() { return realStageGap; },
    realStagePlan: realStagePlan,                    /* v50 순차 사다리 가드(시뮬레이션·검증용) */
    stageLog: function () { return stageTransitions.slice(); },
    get spinSeq() { return spinSeq; },
    REAL_STAGE: { MAX: REAL_STAGE_MAX, GAP_MIN: REAL_STAGE_GAP_MIN, GAP_MAX: REAL_STAGE_GAP_MAX, BONUS_PCT: REAL_STAGE_BONUS_PCT },
    get machine() { return MACHINE; },
    get iconDir() { return ICON_DIR; },
    wallet: {
      get master() { return WALLET_MASTER; },
      get synced() { return walletSynced; },
      get syncCount() { return walletSyncCount; },
      get pending() { return Object.keys(walletPending).length; },
      get stats() { return { spins: walletStats.spins, bets: walletStats.bets, wins: walletStats.wins, charges: walletStats.charges }; },
      delta: walletDelta
    },
    poseidonHero: function () {
      var el = poseidonHeroEl;
      if (!el) return null;
      var cs = window.getComputedStyle(el);
      return { hidden: !!el.hidden, show: el.classList.contains('show'), out: el.classList.contains('is-out'), display: cs.display, opacity: +(+cs.opacity).toFixed(3) };
    },
    poseidonStorm: function () { return Storm.status(); },
    poseidonStormInk: function () { return Storm.ink(); },
    poseidonSea: function () { return Sea.status(); },
    casinoFx: function () { return CasinoFx.status(); },
    casinoHero: function () {
      var el = casinoHeroEl;
      if (!el) return null;
      var cs = window.getComputedStyle(el);
      return { hidden: !!el.hidden, show: el.classList.contains('show'), out: el.classList.contains('is-out'), display: cs.display, opacity: +(+cs.opacity).toFixed(3) };
    },
    testJackpot: testJackpot,
    testClear: testClear,
    poseidonSharkSmash: function (opt) { return Storm.sharkSmash(opt || { auto: true }); },
    poseidonHoldSmash: function () { Storm.holdAutoSmash(); },
    yainHero: function () {
      var el = yainHeroEl;
      if (!el) return null;
      var cs = window.getComputedStyle(el);
      return { hidden: !!el.hidden, show: el.classList.contains('show'), out: el.classList.contains('is-out'), display: cs.display, opacity: +(+cs.opacity).toFixed(3) };
    },
    get stageSpins() { return stageSpins; },
    STAGE_HOLD: { min: STAGE_HOLD_MIN, max: STAGE_HOLD_MAX },
    setActiveStage: setActiveStage
  };
})();
