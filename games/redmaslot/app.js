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
  var EMBED = params.get('embed') === '1';
  /* v32 — 2호기 포세이돈 / v33 — 3호기 야인시대: ?theme=poseidon|yain 하나로 테마 전환(engine.js·1~5단계 예시 음악·배율 로직 100% 공유) */
  var MACHINE = (params.get('theme') === 'poseidon') ? 'poseidon' : (params.get('theme') === 'yain' ? 'yain' : 'redma');
  var IS_POSEIDON = MACHINE === 'poseidon';
  var IS_YAIN = MACHINE === 'yain';
  var IS_THEMED = IS_POSEIDON || IS_YAIN;
  var ICON_DIR = IS_POSEIDON ? 'icons-poseidon/' : (IS_YAIN ? 'icons-yain/' : 'icons/');
  var FORCE_MUTE = params.get('mute') === '1';   /* v32 멀티 슬롯: 2호기 기본 음소거 */
  function MT(s) {
    s = String(s);
    if (IS_POSEIDON) return s.replace(/레드마/g, '포세이돈').replace(/REDMA/g, 'POSEIDON');
    if (IS_YAIN) return s.replace(/레드마/g, '김두한').replace(/REDMA/g, 'KIM DU-HAN').replace(/백마 4매치/g, '시라소니 4매치');
    return s;
  }
  /* 2호기 포세이돈 · 3호기 야인시대 8종 심볼 이름 — Engine.NAMES/EN 배열을 그 자리에서 교체해 배당표·당첨 메시지가 자동 치환된다(engine.js 파일은 그대로 공유) */
  (function () {
    if (!IS_POSEIDON && !IS_YAIN) return;
    var KN, KNE;
    if (IS_POSEIDON) {
      KN = ['진주 조개', '고대 닻', '에메랄드 불가사리', '소라 뿔나팔', '심해 보물상자', '해마 왕관', '황금 삼지창', '포세이돈 WILD'];
      KNE = ['PEARL SHELL', 'SEA ANCHOR', 'EMERALD STARFISH', 'CONCH HORN', 'SUNKEN TREASURE', 'ROYAL SEAHORSE', 'GOLDEN TRIDENT', 'POSEIDON WILD'];
    } else {
      /* v33 야인시대 — 엔진 슬롯 인덱스 그대로(배율·가중치 100% 동일): 0 일본 병사 · 1 신상사 · 2 쌍칼 · 3 구마적 · 4 하야시 · 5 이정재 · 6 시라소니 · 7 김두한 WILD */
      KN = ['일본 병사', '신상사', '쌍칼', '구마적', '하야시', '이정재', '시라소니', '김두한 WILD'];
      KNE = ['JAPANESE SOLDIER', 'SANG-SA', 'SSANG-KAL', 'KUMAJEOK', 'HAYASHI', 'LEE JUNG-JAE', 'SIRASONI', 'KIM DU-HAN WILD'];
    }
    for (var i = 0; i < Engine.NAMES.length; i++) { Engine.NAMES[i] = KN[i]; Engine.EN[i] = KNE[i]; }
  })();
  var START_BALANCE = 1000000;
  var BET = Engine.BET;                 /* 1스핀 1,000 레드 */
  var LS_BAL = 'redma_slot_balance_v1';
  var LS_SOUND = 'redma_slot_sound_v1';
  var LS_THEME = 'redma_slot_theme_v1';
  var SYMS = Engine.SYMBOLS;

  /* ★ 테스트 체험 모드 (스위치 한 줄) — true: v16 6코스 테스트 사이클 / false: 실제 운영(순수 확률 + 네트워크 200판 게이트) */
  var TEST_DEMO_CYCLE = false;   /* v27: 정식 운영 모드 ON — 테스트 코스 배지 숨김 + 순수 확률 플레이 전환 */
  /* 실제 운영 예고 단계 지속(hold) — 한 단계 색은 최소 10판 ~ 최대 20판(매번 랜덤) 유지 (TEST_DEMO_CYCLE=false 경로 전용) */
  var STAGE_HOLD_MIN = 10;
  var STAGE_HOLD_MAX = 20;
  /* v16 — 테스트 6코스 사이클: 코스 1~5 = 1~5단계 꽝(예시 스톱 보너스) · 코스 6 = 5단계 올 레드마 잭팟 → 다시 코스 1로 무한 순환
     · 0단계 시작 대기 2~3판 · 각 단계 유지(hold) 3~4판 — 6코스를 짧고 경쾌하게 반복 */
  var DEMO_COURSE_COUNT = 6;
  var DEMO_COURSE_LABELS = ['', '1단계 꽝', '2단계 꽝', '3단계 꽝', '4단계 꽝', '5단계 꽝', '5단계 잭팟'];
  var DEMO_LEAD_MIN = 2, DEMO_LEAD_MAX = 3;
  var DEMO_HOLD_MIN = 3, DEMO_HOLD_MAX = 4;
  /* 1단계(빨강) 예고 문턱 — 4×4·10라인 시뮬레이션 60만 스핀 실측: total ≥ 2,400 & < 3,500 = 6.30% (약 15.9스핀에 1번 · 10~20스핀 구간). 배당은 0줄 변경 */
  var STAGE_1_MIN = 2400;
  /* v12: 올 레드마(16칸 전부 WILD) 잭팟 — 10라인 모두 WILD×4 = 6,000,000 레드 */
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
  /* v15 — 3단계(🟡 노랑) 꽝 전용: D안(148 BPM · 9.00초 · -14.0 LUFS · 강박 2.20·4.40·6.60초) — 1·2단계 패턴 그대로 + 0.22초 크로스페이드 · 100만 레드 · 실버 레드마 동전 */
  var STAGE3_BONUS_FILE = 'audio/stage3-bonus-fanfare.mp3';
  var STAGE3_BONUS_GAIN = 0.26;                              /* 1·2단계와 동일 게인 (BGM 0.20과 균일) */
  var STAGE3_BONUS_BEATS = [2200, 4400, 6600];              /* D안 강박(ms, 팡파레 파일 0초 기준) */
  var STAGE3_BONUS_LEAD = 900;                              /* 스핀 시작 → 4열 착지·카운트업 완료까지 ≈ 0.9초 */
  var STAGE3_BONUS_CODA = 2400;                             /* 6.60초 최종 히트 + 2.40초 = 9.00초 — 파일 자연 마무리와 정확히 일치 → 0단계 복귀 */
  var STAGE3_BONUS_LABEL = '3단계 보너스 지급중..';           /* 문구 — 배너 큰 제목·승리바 큰 줄 정확히 이 문구 */
  /* v15 — 4단계(🟢 초록) 꽝 전용: B안(156 BPM · 9.20초 · -14.0 LUFS · 강박 2.20·4.40·6.60초) — 3단계 D안 패턴 그대로 + 0.22초 크로스페이드 · 300만 레드 · 실버 레드마 동전 */
  var STAGE4_BONUS_FILE = 'audio/stage4-bonus-fanfare.mp3';
  var STAGE4_BONUS_GAIN = 0.26;                              /* 1·2·3단계와 동일 게인 (BGM 0.20과 균일) */
  var STAGE4_BONUS_BEATS = [2200, 4400, 6600];              /* B안 강박(ms, 팡파레 파일 0초 기준) */
  var STAGE4_BONUS_LEAD = 900;                              /* 스핀 시작 → 4열 착지·카운트업 완료까지 ≈ 0.9초 */
  var STAGE4_BONUS_CODA = 2600;                             /* 6.60초 최종 히트 + 2.60초 = 9.20초 — 파일 자연 마무리와 정확히 일치 → 0단계 복귀 */
  var STAGE4_BONUS_LABEL = '4단계 보너스 지급중..';           /* 문구 — 배너 큰 제목·승리바 큰 줄 정확히 이 문구 */
  /* v15 — 5단계(🔵 파랑) 꽝 전용: C안(반전 강박 비트 · 15.00초 · -14.0 LUFS · 강박 3.80·7.60·11.40초) — 4단계 패턴 그대로 + 0.22초 크로스페이드 · 400만 레드 · 실버 레드마 동전 + 350° 회전 빔 */
  var STAGE5_BONUS_FILE = 'audio/stage5-bonus-fanfare.mp3';
  var STAGE5_BONUS_GAIN = 0.26;                              /* 1~4단계와 동일 게인 (BGM 0.20과 균일) */
  var STAGE5_BONUS_BEATS = [3800, 7600, 11400];             /* C안 강박(ms, 팡파레 파일 0초 기준) */
  var STAGE5_BONUS_LEAD = 1000;                             /* 스핀 시작 → 4열 착지·카운트업 완료까지 ≈ 1.0초 */
  var STAGE5_BONUS_CODA = 3600;                             /* 11.40초 최종 히트 + 3.60초 = 15.00초 — 파일 자연 마무리와 정확히 일치 → 0단계 복귀 */
  var STAGE5_BONUS_LABEL = '5단계 보너스 지급중..';           /* 문구 — 배너 큰 제목·승리바 큰 줄 정확히 이 문구 */
  /* v15 — 단계별 스톱 보너스 지급 총액(1단계 10,000 · 2단계 100,000 · 3단계 100만 · 4단계 300만 · 5단계 400만) — 3판 분할 합계 = total 정확 일치 */
  var STAGE_BONUS_TOTAL = { 1: 10000, 2: 100000, 3: 1000000, 4: 3000000, 5: 4000000 };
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
    5: ALL_WILD_GRID                           /* 5단계 · 올 레드마 16칸 잭팟 6,000,000 */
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
  var LS_LAST_JP = IS_POSEIDON ? 'redmaslot_last_jackpot_poseidon_v1' : (IS_YAIN ? 'redmaslot_last_jackpot_yain_v1' : 'redmaslot_last_jackpot_v1');
  var LS_JP_POOL = IS_POSEIDON ? 'redmaslot_jp_pool_poseidon_v1' : (IS_YAIN ? 'redmaslot_jp_pool_yain_v1' : 'redmaslot_jp_pool_v1');
  var JP_POOL_MAX = 6000000;
  var JP_POOL_STEP = 30000;   /* 200판 × 30,000 = 6,000,000 (유저 화면엔 판수 비노출 · 숫자만 실시간 상승) */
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
    var sb = parseInt(localStorage.getItem(LS_BAL), 10);
    if (isFinite(sb) && sb >= 0) state.balance = sb;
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
  function persistBalance() { try { localStorage.setItem(LS_BAL, String(state.balance)); } catch (e) {} }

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
    var palCache = {}, stopsNow = null;   /* stopsNow: 현재 표시 중인 RGB 스톱(단계 전환 시 서서히 크로스페이드) */
    function rgbOf(hex) {
      return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
    }
    function palStops() {
      var th = curTheme(), key = th + ':' + palette;
      if (!palCache[key]) {
        var src = (PALS[th] && PALS[th][palette]) || PALS[th]['default'];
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

    /* v12: 황금 레드마 동전 대폭발 · 15초 잭팟 피날레 스포트라이트 */
    var coinImg = new Image(); coinImg.src = ICON_DIR + 'wild.webp';
    var coinReady = false, coinSpriteCv = null, coinSpriteSilverCv = null;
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
    function coinSprite(theme) {
      if (IS_YAIN) return yainCoinSprite(theme);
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
        gr.addColorStop(0, (IS_YAIN ? 'rgba(255,200,112,' : 'rgba(255,241,190,') + ((IS_YAIN ? 0.36 : 0.30) * cf[3] * fade).toFixed(3) + ')');
        gr.addColorStop(0.45, (IS_YAIN ? 'rgba(255,146,54,' : 'rgba(255,214,120,') + ((IS_YAIN ? 0.16 : 0.13) * cf[3] * fade).toFixed(3) + ')');
        gr.addColorStop(1, (IS_YAIN ? 'rgba(255,146,54,0)' : 'rgba(255,214,120,0)'));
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
      var coins = 0, silverCoins = 0, goldCoins = 0;
      for (var i = 0; i < parts.length; i++) if (parts[i].kind === 'coin') { coins++; if (parts[i].theme === 'silver') silverCoins++; else goldCoins++; }
      var now = performance.now();
      return { parts: parts.length, coins: coins, silverCoins: silverCoins, goldCoins: goldCoins, coinTheme: coinThemeNow(), beams: beams.length, emitters: emitters.length, coinCount: coinCount, coinBursts: coinBursts, megaBursts: megaBursts, feverCount: feverCount, feverActive: now < spotUntil, feverRemain: Math.max(0, Math.round(spotUntil - now)), beamMode: beamMode, beamDeg: beamMode ? +(((now - beamStart) / 1000 * beamSpeedDeg()) % 360).toFixed(1) : 0, beamSpeed: beamSpeedDeg(), beamCones: beamMode ? (beamMode === 'jackpot-club' ? 10 : 6) : 0, beamStyle: 'volumetric3d' };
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
    if (level === 1) Mood.set({ palette: 'red', halo: 1.25, dual: 0 });
    else if (level === 2) Mood.set({ palette: 'orange', halo: 1.55, dual: 0 });
    else if (level === 3) Mood.set({ palette: 'yellow', halo: 1.95, dual: 1 });
    else if (level === 4) Mood.set({ palette: 'green', halo: 2.35, dual: 1 });
    else if (level === 5) Mood.set({ palette: 'blue', halo: 2.75, dual: 1 });
  }
  function setActiveStage(level) {
    var lv = clamp(level | 0, 0, 5);
    if (lv !== activeStage) stageSpins = 0;
    activeStage = lv;
    applyStageVisual(activeStage);
    Bgm.setStage(activeStage);   /* 0→5단계 배경음악 크로스페이드 — 단계가 끝날 때까지 계속 */
  }
  function enterStage(n) {
    if (n < 1 || n > 5) return;
    /* 색 점등은 오름차순으로만 — 이미 켜진 상위 단계 색은 낮은 예고에 덮이지 않는다 */
    if (n > activeStage) setActiveStage(n);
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
     — 1단계 문턱은 1,800(저배당 4매치급) 이상. 40~1,799 소당첨은 stage 0(예고 없이 깔끔한 축하만) */
  function planTeaser(res) {
    if (res.hasJackpot) return 5;
    if (res.total >= 90000) return 4;
    if (res.total >= 9000) return 3;
    if (res.total >= 3500) return 2;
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
        balanceEl.textContent = fmt(from + v);
        if (!keepWinbarMain) wbMain.textContent = '당첨 +' + fmt(v);
        if (withCelebrate) cbAmount.textContent = '+' + fmt(v) + ' 레드';
        if (p < 1) requestAnimationFrame(step);
        else {
          balanceEl.textContent = fmt(state.balance);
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
     · 코스 6: 0 → 1 → 2 → 3 → 4 → 5단계 → 올 레드마 16칸 잭팟(6,000,000 · 황금 · 5단계 BGM 유지 · 클럽 빔 · 긴 슬립 15.3s) → 코스 1로 순환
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
    yainHeroEl.classList.add('is-out');
    yainHeroHideTimer = setTimeout(function () {
      yainHeroHideTimer = null;
      yainHeroEl.hidden = true;
      yainHeroEl.classList.remove('show', 'is-out');
    }, 900);
  }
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
    poseidonHeroShow();                             /* v32: 포세이돈 전용 잭팟 히어로 컷인 등장 (다른 머신은 무동작) */
    yainHeroShow();                                 /* v33: 야인시대 — 김두한 강림 연출 등장 (다른 머신은 무동작) */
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
      state.balance += amt; persistBalance(); state.lastWin = amt;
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
    if (cfg) total = cfg.total;                  /* 스톱 보너스 총액 — 1단계 10,000 · 2단계 100,000 레드 (3판 분할 합계 정확 일치) */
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
      state.balance += amt; persistBalance(); state.lastWin = amt;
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
        autoTimer = setTimeout(function () { autoTimer = null; if (state.autoTotal > 0 && !state.busy) runSpin(); }, 560);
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
    if (state.balance < BET) {
      toast('보유 레드가 부족합니다 · 무료 충전을 눌러 주세요');
      pulseRecharge();
      stopAuto();
      return;
    }
    state.busy = true; state.spinning = true;
    if (state.autoTotal > 0) state.auto = Math.max(0, state.auto - 1);
    clearWinVisuals();
    FX.clear();
    setWinbar('', '🎰', '릴이 돌아갑니다…', '');
    state.balance -= BET; persistBalance();
    addJpPool(JP_POOL_STEP);   /* v21: 스핀마다 전광판 +30,000 적립 (최대 6,000,000) */
    balanceEl.textContent = fmt(state.balance);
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
    /* v26/v28: ① 레드마4 진입 판은 착지 전 1~4단계 불 절대 금지
                ② 정식 운영 모드에서 아직 예시 시작 전(activeStage === 0)에는 일반 소당첨으로 1~4단계가 저절로 켜지지 않도록 완전 잠금! */
    if (res.isRedma4Entry || (!demoOn && activeStage === 0)) plan = 0;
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
      await waitTo(T(340)); enterStage(1);
      await waitTo(T(720)); land(0, { m: 3, dur: T(300) });
      await waitTo(T(880)); land(1, { m: 3, dur: T(300) });
      await waitTo(T(1040)); p2 = land(2, { m: 3, dur: T(300) });
    } else if (plan === 1 && res.isRedma4Entry) {
      /* v25: 레드마 4개 진입 판은 4번째 레드마가 다 맞고 축하 배너가 끝난 뒤에야 1단계 불(enterStage(1)) 점등! */
      await waitTo(T(720)); land(0, { m: 3, dur: T(300) });
      await waitTo(T(880)); land(1, { m: 3, dur: T(300) });
      await waitTo(T(1040)); p2 = land(2, { m: 3, dur: T(300) });
    } else if (plan === 2) {
      await waitTo(T(340)); enterStage(1);
      await waitTo(T(720)); land(0, { m: 3, dur: T(300) });
      await waitTo(T(860)); enterStage(2);
      await waitTo(T(1020)); land(1, { m: 3, dur: T(320) });
      await waitTo(T(1480)); p2 = land(2, { m: 6, dur: T(640), mode: 'slow' });
    } else if (plan === 3) {
      await waitTo(T(340)); enterStage(1);
      await waitTo(T(720)); land(0, { m: 3, dur: T(300) });
      await waitTo(T(860)); enterStage(2);
      await waitTo(T(1020)); land(1, { m: 3, dur: T(320) });
      await waitTo(T(1240)); enterStage(3); spotlightExpect(colFinals);
      await waitTo(T(1840)); p2 = land(2, { m: 7, dur: T(700), mode: 'slow' });
    } else { /* plan 4 · 5 */
      await waitTo(T(340)); enterStage(1);
      await waitTo(T(720)); land(0, { m: 3, dur: T(300) });
      await waitTo(T(860)); enterStage(2);
      await waitTo(T(1020)); land(1, { m: 3, dur: T(320) });
      await waitTo(T(1240)); enterStage(3); spotlightExpect(colFinals);
      await waitTo(T(1840)); p2 = land(2, { m: 7, dur: T(700), mode: 'slow' });
      await waitTo(T(1960)); enterStage(4);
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
        if (activeStage === 0) enterStage(1);   /* 4개 다 맞고 축하 배너 끝난 뒤에만 1단계 불·예시중 점등! */
      }
      var tierCls = tier === 4 ? 'jackpot' : (tier === 3 ? 'high' : (tier === 2 ? 'mid' : ''));
      var dur = tier === 4 ? 2200 : (tier === 3 ? 1400 : (tier === 2 ? 1150 : 780));
      setWinbar('win ' + tierCls, tier === 4 ? '👑' : (tier >= 2 ? '🏆' : '✨'), '당첨 +0', winSummary(res));
      if (tier >= 2 && !res.isRedma4Entry) {
        if (tier === 2) showCelebrate(winSummary(res), 'BIG WIN', 2);
        else if (tier === 3) showCelebrate(winSummary(res), 'MEGA WIN', 3);
        else showCelebrate(MT('레드마 WILD ×4'), 'JACKPOT!', 4);
      }
      state.balance += res.total; persistBalance(); state.lastWin = res.total;
      if (tier === 4 && !res.isRedma4Entry) enterStage(5);
      fireWinFx(res, tier);
      await countUp(res.total, dur, tier >= 2);
      /* 축하 배너 유지 시간 */
      var cbHold = tier === 4 ? 1500 : (tier === 3 ? 700 : (tier === 2 ? 450 : 0));
      var stageHold = plan >= 4 ? 700 : (plan >= 1 ? 450 : 0);
      await wait(Math.max(cbHold, stageHold));
      hideCelebrate();
      resetStage();
      if (tier === 4 && !res.isRedma4Entry) { setActiveStage(0); applyStageVisual(0); }   /* 비올레드마 자연 잭팟도 기본색·평시 BGM 복귀 */
      for (var c2 = 0; c2 < 4; c2++) reelEls[c2].classList.remove('spot');
    } else {
      if (activeStage >= 1) {
        /* v12: 1~4단계 예시 스톱(꽝) — 단계 보너스를 몇 판에 나눠 연속 그림 매칭으로 분할 지급 후 기본색·평시 BGM 복귀
           v15: 5단계 꽝(예시 스톱 보너스 400만)도 같은 경로 — C안 팡파레·실버 동전·350° 빔 */
        await wait(plan >= 1 ? 260 : 120);
        await runStageBonus(activeStage);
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
      if (!(res.total > 0) || stageSpins >= STAGE_HOLD_MAX) setActiveStage(0);
    }
    finishSpin(demoOn, demoIdx);
  }

  /* ============================================================
     버튼 · 자동 · 충전 · 토스트
     ============================================================ */
  function startAuto(n) {
    state.autoTotal = n; state.auto = n;
    updateAutoUI();
    if (!state.busy) runSpin();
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

  spinBtn.addEventListener('click', function () {
    if (state.busy) { if (state.autoTotal > 0) { stopAuto(); toast('자동 스핀을 정지합니다'); } return; }
    if (state.autoTotal > 0) { stopAuto(); return; }
    sfx.click();
    runSpin();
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
    if (state.busy) { toast('스핀이 끝난 뒤 충전할 수 있습니다'); return; }
    if (state.balance >= START_BALANCE) { toast('보유 레드가 충분합니다 (최대 1,000,000)'); return; }
    state.balance = START_BALANCE; persistBalance();
    balanceEl.textContent = fmt(state.balance);
    toast('무료 충전 완료 · 1,000,000 레드');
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
    if (metaTheme) metaTheme.setAttribute('content', isDark ? (IS_POSEIDON ? '#02121F' : (IS_YAIN ? '#170C06' : '#05080F')) : '#F4F6FA');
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
    else if (d.type === 'rg-spin') { if (!state.busy) runSpin(); }
  });
  btnBack.addEventListener('click', function (ev) {
    ev.preventDefault();
    if (EMBED && window.parent !== window) {
      /* 허브·멀티 슬롯 부모에게 '뒤로' 위임 (허브=레드겜 닫기 / 멀티=대기 창으로) */
      try { window.parent.postMessage({ source: 'redgame-redmaslot', type: 'rg-back' }, '*'); } catch (e) {}
      return;
    }
    if (IS_THEMED) { window.location.href = 'lobby.html?v=33'; return; }
    location.href = '../../index.html#redgame';
  });

  /* ---------------- 배당표 모달 ---------------- */
  function buildPaytable() {
    var E = Engine;
    var probs = E.lineProbs();
    var gradeTxt = ['저배당', '저배당', '저배당', '저배당', '중배당', '중배당', '고배당', '특수'];
    var html = '';
    /* v11: 배당표 요약은 '당첨 빈도'부터 3장만 — 수익률·정책 문구는 표시하지 않는다 */
    html += '<div class="pay-summary">' +
      '<div class="ps-item"><span>당첨 빈도</span><strong>71.4%</strong><em>약 1.4스핀마다</em></div>' +
      '<div class="ps-item"><span>1스핀 베팅</span><strong>' + fmt(E.BET) + '<i>레드</i></strong><em>10라인 × ' + E.LINE_BET + '</em></div>' +
      '<div class="ps-item"><span>잭팟</span><strong>' + fmt(E.PAY4[7]) + '<i>레드</i></strong><em>WILD×4 · 4,167스핀마다</em></div>' +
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
      '<li><b>당첨 빈도 71.4%</b> · 4매치 5.5스핀마다 · 백마 4매치 806스핀마다</li>' +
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
      var vb = $('verBadge'); if (vb) vb.setAttribute('title', '포세이돈 v33');
      if (back) { back.innerHTML = '<span aria-hidden="true">←</span> 대기 창'; back.setAttribute('aria-label', '대기 창으로 돌아가기'); }
    } else if (IS_YAIN) {
      document.title = '[W] 야인시대 · 4×4 · 10라인';
      var payT2 = $('payTitle'); if (payT2) payT2.textContent = '야인시대 배당표';
      if (monitorEl) monitorEl.setAttribute('aria-label', '야인시대 4×4 릴');
      var ft2 = $('feverTitle'); if (ft2) ft2.textContent = '올 김두한 잭팟!';
      var vb2 = $('verBadge'); if (vb2) vb2.setAttribute('title', '야인시대 v33');
      if (back) { back.innerHTML = '<span aria-hidden="true">←</span> 대기 창'; back.setAttribute('aria-label', '대기 창으로 돌아가기'); }
    }
    /* 포세이돈·야인시대는 일러스트 고정 테마 — 라이트/다크 토글 숨김 */
    if (tt) tt.style.display = 'none';
  }
  function init() {
    applyMachineUI();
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
    get machine() { return MACHINE; },
    get iconDir() { return ICON_DIR; },
    poseidonHero: function () {
      var el = poseidonHeroEl;
      if (!el) return null;
      var cs = window.getComputedStyle(el);
      return { hidden: !!el.hidden, show: el.classList.contains('show'), out: el.classList.contains('is-out'), display: cs.display, opacity: +(+cs.opacity).toFixed(3) };
    },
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
