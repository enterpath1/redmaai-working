# 레드겜 5색 개성 타이틀 로고 v2 (2026-12-27)

`레드겜` 허브 카드(`index.html` `#view-redgame`)와 5개 게임 상단바(`games/*/index.html`)에 쓰는
게임별 전용 투명 엠블럼 · 전용 서체입니다. (원본 시안: `work_redgame_logos_v2/showcase.html`)

## 엠블럼 (512×512 RGBA → 고품질 투명 WebP q95 · alpha_quality 100)
| 파일 | 게임 | 팔레트 |
|---|---|---|
| `01-blind-race.webp` | 블라인드 레이스 | 딥 크림슨 & 실버 `#E11D48` `#94A3B8` `#FFFFFF` |
| `02-crossword.webp` | 경마 가로세로 낱말퍼즐 | 로열 블루 & 아이스 화이트 `#2563EB` `#60A5FA` `#FFFFFF` |
| `03-ladder.webp` | 레드마 사다리 | 일렉트릭 오렌지 & 옐로우 `#F97316` `#FACC15` `#1F2937` |
| `04-mario.webp` | 레드마리오 | 아케이드 레드 · 시안 · 골드 `#EF4444` `#06B6D4` `#FACC15` |
| `05-jigsaw.webp` | 경마 질주조각 | 비비드 에메랄드 & 민트 `#10B981` `#34D399` `#FEF08A` |

원본 PNG(흰 배경 제거본): `work_redgame_logos_v2/icons/0{1..5}-*.png` (배경 제거 스크립트 `work_redgame_logos_v2/make_icons.py`).
이 폴더의 WebP는 그 PNG를 품질 손실 없이(알파 0차이) 변환한 파일입니다.

## 전용 서체 (Google Fonts OFL · 타이틀 글자만 서브셋)
| 파일 | @font-face | 원본 |
|---|---|---|
| `g01-myeongjo.woff2` | `RG-Cinema` | 명조 계열 (시네마 타이틀) |
| `g03-blackhan.woff2` | `RG-Speed` | Black Han Sans |
| `g04-jua.woff2` | `RG-Arcade` | Jua |
| `g05-dohyeon.woff2` | `RG-Jigsaw` | Do Hyeon |

서브셋 원본: `work_redgame_logos_v2/fonts/` — 외부 CDN 없이 로컬에서 즉시 로드됩니다.
