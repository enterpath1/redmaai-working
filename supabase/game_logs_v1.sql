-- =====================================================================
-- 📜 레드마 AI · 전 게임 통합 로그 1단계 — Supabase SQL (v1)
-- 대상 프로젝트: redmaai (ref ggblsbarjqlquujqvfdw · 서울)
-- 파일: supabase/game_logs_v1.sql
--
-- ⚠️ 이 환경(작업 에이전트)에는 DDL 권한이 없어 실 DB에 자동 반영하지 못했습니다.
--    Supabase 대시보드 → SQL Editor 에서 이 파일을 그대로 붙여넣고 1회 실행하세요.
--    (모든 문장이 if not exists / create or replace / drop ... if exists 로
--     다시 실행해도 안전한 멱등 스크립트입니다.)
--
-- 무엇이 추가되나 (1단계)
--   1) public.redma_game_logs — 전 게임(바카라 · 슬롯 · 레드마컵 · 고스톱 …) 통합 불변 감사 로그
--        · 시각(created_at) · 환경(env: working/prod) · 게임(game) · 유저(user_key · nickname)
--        · 방/판(room_code · round_ref) · 결과(outcome: WIN/LOSE/PUSH/TIE/JACKPOT/INFO)
--        · 베팅 합계(bet_total) · 지급 합계(payout_total) · 손익(net_delta = payout_total − bet_total)
--        · 전 잔액(balance_before) → 후 잔액(balance_after)
--        · 베팅 상세(bet_detail jsonb) · 실제 결과 상세(result_detail jsonb)
--        · UPDATE / DELETE / TRUNCATE 를 트리거로 항상 차단(새 행만 누적 · 수정·삭제 불가).
--        · RLS: 정책 없음(기본 거부) + 권한 회수 → anon·authenticated 직접 SELECT/INSERT/UPDATE/DELETE 불가.
--          조회는 관리자 전용 RPC(admin_list_game_logs)로만, 기록은 log_game_round RPC 로만.
--   2) public.log_game_round(...) — 게임 기록 전용 INSERT RPC (append-only)
--        · 로그인 사용자(authenticated) 호출 가능 · 입력값 검증(게임·결과·금액·상세 크기)
--        · net_delta 는 항상 payout_total − bet_total 로 검증·저장(증거 내부 정합성 보장)
--        · p_env 는 'working' | 'prod'. 관리자가 아니면 항상 'working' 으로 고정(prod 위조 방지).
--        · user_key 가 비어 있으면 로그인 사용자 uid 로 채운다.
--   3) public.admin_list_game_logs(...) — 관리자 전용 조회 RPC (요약 + 행 목록)
--        · red_ledger_v1.sql 의 관리자 검증 패턴 그대로: auth.uid() + redma_profiles.role = 'admin'
--        · 필터: env · game · outcome · user(아이디/닉네임 부분검색) · from/to(created_at 범위) · limit
--        · 반환: { ok, rows[], summary{rounds, bet_total, payout_total, net_delta, house_net},
--                  total_count, limit, server_time }
--        · summary 는 같은 필터의 '전체' 합계(limit 과 무관) — 순손익(하우스) = 총 베팅 − 총 지급
--   4) 마이그레이션 표식 1행 — public.redma_site_settings key = 'game_logs_v1'
--        · working(W) 어드민은 이 표식이 있으면 실DB 모드, 없으면
--          "game_logs_v1.sql 실행 전 — 실행 즉시 실DB 실시간 조회 시작" 배너 모드로 자동 동작한다
--          (없는 테이블을 조회해 404 를 만들지 않기 위함 · 콘솔 에러 0).
--
-- 적용 전 확인(권장 · SQL Editor에서 먼저 1회, 읽기 전용):
--   select column_name, data_type from information_schema.columns
--    where table_schema = 'public' and table_name = 'redma_profiles';
--   select column_name, data_type from information_schema.columns
--    where table_schema = 'public' and table_name = 'redma_site_settings';
--   select * from information_schema.tables
--    where table_schema = 'public' and table_name = 'redma_game_logs';
--
-- ⚠️ 기존 테이블(redma_site_settings · redma_profiles · redma_red_wallets · redma_red_ledger ·
--    redma_races · 결제/구독 등)은 전혀 변경하지 않습니다(destructive 변경 0). 이 파일은 새 객체만 만듭니다.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) public.redma_game_logs — 전 게임 통합 불변(append-only) 감사 로그
-- ---------------------------------------------------------------------
create table if not exists public.redma_game_logs (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  env text not null default 'working',
  game text not null,
  user_key text not null default '',
  nickname text not null default '',
  room_code text,
  round_ref text,
  outcome text not null default 'INFO',
  bet_total bigint not null default 0,
  payout_total bigint not null default 0,
  net_delta bigint not null default 0,
  balance_before bigint not null default 0,
  balance_after bigint not null default 0,
  bet_detail jsonb not null default '{}'::jsonb,
  result_detail jsonb not null default '{}'::jsonb,
  constraint redma_game_logs_env_chk check (env in ('working', 'prod')),
  constraint redma_game_logs_outcome_chk check (outcome in ('WIN', 'LOSE', 'PUSH', 'TIE', 'JACKPOT', 'INFO')),
  constraint redma_game_logs_game_nonempty_chk check (char_length(btrim(game)) between 1 and 40),
  constraint redma_game_logs_bet_nonneg_chk check (bet_total >= 0),
  constraint redma_game_logs_payout_nonneg_chk check (payout_total >= 0),
  constraint redma_game_logs_net_consistent_chk check (net_delta = payout_total - bet_total),
  constraint redma_game_logs_balance_nonneg_chk check (balance_before >= 0 and balance_after >= 0),
  constraint redma_game_logs_user_key_len_chk check (char_length(user_key) <= 120),
  constraint redma_game_logs_nickname_len_chk check (char_length(nickname) <= 80),
  constraint redma_game_logs_room_len_chk check (room_code is null or char_length(room_code) <= 60),
  constraint redma_game_logs_round_len_chk check (round_ref is null or char_length(round_ref) <= 80),
  constraint redma_game_logs_bet_detail_type_chk check (jsonb_typeof(bet_detail) in ('object', 'array')),
  constraint redma_game_logs_result_detail_type_chk check (jsonb_typeof(result_detail) in ('object', 'array'))
);

comment on table public.redma_game_logs is
  '📜 레드마 AI 전 게임 통합 불변 감사 로그(append-only). 한 판(라운드)마다 1행 — 게임·유저·방/판·베팅·결과·전/후 잔액·상세 증거(JSON). UPDATE·DELETE·TRUNCATE 는 트리거로 항상 차단되며, 기록은 public.log_game_round() RPC 로만 INSERT 된다. 클라이언트·anon·authenticated 직접 읽기/쓰기 권한은 없다(관리자 조회는 public.admin_list_game_logs() RPC).';
comment on column public.redma_game_logs.created_at is
  '판 기록 시각(서버 시각 · timestamptz).';
comment on column public.redma_game_logs.env is
  '발생 환경: working(테스트 · redmaai-working) / prod(운영 · redmaai.com).';
comment on column public.redma_game_logs.game is
  '게임 식별자: baccarat | slot | redmacup | gostop | 기타(새 게임은 자유 문자열, 40자 이하).';
comment on column public.redma_game_logs.user_key is
  '유저 식별 키(아이디·이메일·세션키 등 · 120자 이하). 비어 있으면 기록자 auth.uid() 로 채워진다.';
comment on column public.redma_game_logs.nickname is
  '유저 표시 닉네임 스냅샷(80자 이하).';
comment on column public.redma_game_logs.room_code is
  '방/테이블 코드(선택 · 예: A102, 2인방 코드).';
comment on column public.redma_game_logs.round_ref is
  '슈/판 번호(선택 · 예: 슈3-7, R12).';
comment on column public.redma_game_logs.outcome is
  '정산 결과: WIN | LOSE | PUSH | TIE | JACKPOT | INFO.';
comment on column public.redma_game_logs.bet_total is
  '이 판 총 베팅액(0 이상 정수 · 레드 단위).';
comment on column public.redma_game_logs.payout_total is
  '이 판 총 지급액(0 이상 정수 · 레드 단위 · 원금 반환 포함).';
comment on column public.redma_game_logs.net_delta is
  '유저 기준 순손익 = payout_total − bet_total (양수=유저 이득, 음수=유저 손실). 하우스 순손익은 −net_delta = bet_total − payout_total.';
comment on column public.redma_game_logs.balance_before is
  '베팅 전 잔액(0 이상 정수).';
comment on column public.redma_game_logs.balance_after is
  '정산 후 잔액(0 이상 정수). 정상 기록이면 balance_before + net_delta = balance_after.';
comment on column public.redma_game_logs.bet_detail is
  '베팅 내역 JSON(예: {"player":10000,"tie":5000}).';
comment on column public.redma_game_logs.result_detail is
  '실제 결과 상세 JSON(예: {"playerCards":["9S","KD"],"bankerCards":["2H","7C"],"winner":"tie","note":"PUSH 원금 반환"}).';

-- 조회 인덱스 4종
create index if not exists redma_game_logs_env_created_idx
  on public.redma_game_logs (env, created_at desc, id desc);
create index if not exists redma_game_logs_game_created_idx
  on public.redma_game_logs (game, created_at desc, id desc);
create index if not exists redma_game_logs_user_key_idx
  on public.redma_game_logs (user_key);
create index if not exists redma_game_logs_outcome_idx
  on public.redma_game_logs (outcome);

-- 불변 트리거: UPDATE / DELETE 차단 (누가 실행하든 · service_role 포함)
create or replace function public.redma_game_logs_block_change()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'game_logs_immutable: redma_game_logs is append-only (UPDATE/DELETE is not allowed)'
    using errcode = '42501';
end;
$$;

-- 불변 트리거: TRUNCATE 차단
create or replace function public.redma_game_logs_block_truncate()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'game_logs_immutable: redma_game_logs is append-only (TRUNCATE is not allowed)'
    using errcode = '42501';
end;
$$;

drop trigger if exists redma_game_logs_no_update_delete on public.redma_game_logs;
create trigger redma_game_logs_no_update_delete
  before update or delete on public.redma_game_logs
  for each row execute function public.redma_game_logs_block_change();

drop trigger if exists redma_game_logs_no_truncate on public.redma_game_logs;
create trigger redma_game_logs_no_truncate
  before truncate on public.redma_game_logs
  for each statement execute function public.redma_game_logs_block_truncate();

-- RLS: 정책을 하나도 만들지 않는다(기본 거부) + 권한 회수 → anon·authenticated 직접 SELECT/INSERT/UPDATE/DELETE 불가.
-- 관리자 조회는 SECURITY DEFINER RPC(admin_list_game_logs), 기록은 SECURITY DEFINER RPC(log_game_round)로만.
alter table public.redma_game_logs enable row level security;

drop policy if exists redma_game_logs_deny_all on public.redma_game_logs;

revoke all on table public.redma_game_logs from public, anon, authenticated, service_role;
grant select on table public.redma_game_logs to service_role;

-- ---------------------------------------------------------------------
-- 2) RPC: public.log_game_round — 게임 1판 기록 전용 INSERT (append-only)
--    · 게임 클라이언트가 판 종료 시 1회 호출. INSERT 외의 동작 없음.
--    · p_net_delta 는 생략(null) 가능 — 항상 payout_total − bet_total 로 계산·검증 저장.
--    · p_env: working(기본) | prod. 관리자가 아니면 항상 'working' 으로 고정.
-- ---------------------------------------------------------------------
create or replace function public.log_game_round(
  p_game text,
  p_user_key text default '',
  p_nickname text default '',
  p_room_code text default null,
  p_round_ref text default null,
  p_outcome text default 'INFO',
  p_bet_total bigint default 0,
  p_payout_total bigint default 0,
  p_net_delta bigint default null,
  p_balance_before bigint default 0,
  p_balance_after bigint default 0,
  p_bet_detail jsonb default '{}'::jsonb,
  p_result_detail jsonb default '{}'::jsonb,
  p_env text default 'working'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_is_admin boolean := false;
  v_game text := lower(btrim(coalesce(p_game, '')));
  v_outcome text := upper(btrim(coalesce(p_outcome, 'INFO')));
  v_env text := lower(btrim(coalesce(nullif(p_env, ''), 'working')));
  v_user text := btrim(coalesce(p_user_key, ''));
  v_nick text := btrim(coalesce(p_nickname, ''));
  v_room text := nullif(btrim(coalesce(p_room_code, '')), '');
  v_round text := nullif(btrim(coalesce(p_round_ref, '')), '');
  v_bet bigint := coalesce(p_bet_total, 0);
  v_payout bigint := coalesce(p_payout_total, 0);
  v_net bigint := 0;
  v_before bigint := coalesce(p_balance_before, 0);
  v_after bigint := coalesce(p_balance_after, 0);
  v_bet_detail jsonb := coalesce(p_bet_detail, '{}'::jsonb);
  v_result_detail jsonb := coalesce(p_result_detail, '{}'::jsonb);
  v_row public.redma_game_logs;
begin
  -- 1) 로그인 확인 (게임 기록은 로그인 세션에서만)
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  -- 2) 입력 검증
  if v_game = '' then
    raise exception 'game_required' using errcode = '22023';
  end if;
  if char_length(v_game) > 40 then
    raise exception 'game_too_long' using errcode = '22023';
  end if;
  if v_outcome not in ('WIN', 'LOSE', 'PUSH', 'TIE', 'JACKPOT', 'INFO') then
    raise exception 'invalid_outcome' using errcode = '22023';
  end if;
  if v_env not in ('working', 'prod') then
    raise exception 'invalid_env' using errcode = '22023';
  end if;
  if v_bet < 0 or v_payout < 0 then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  if v_bet > 1000000000000 or v_payout > 1000000000000 then
    raise exception 'amount_too_large' using errcode = '22023';
  end if;
  if v_before < 0 or v_after < 0 then
    raise exception 'invalid_balance' using errcode = '22023';
  end if;
  if v_before > 1000000000000 or v_after > 1000000000000 then
    raise exception 'balance_too_large' using errcode = '22023';
  end if;
  v_net := v_payout - v_bet;
  if p_net_delta is not null and p_net_delta <> v_net then
    raise exception 'net_delta_mismatch (net_delta % <> payout % - bet %)', p_net_delta, v_payout, v_bet
      using errcode = '22023';
  end if;
  if char_length(v_user) > 120 or char_length(v_nick) > 80 then
    raise exception 'user_too_long' using errcode = '22023';
  end if;
  if v_room is not null and char_length(v_room) > 60 then
    raise exception 'room_code_too_long' using errcode = '22023';
  end if;
  if v_round is not null and char_length(v_round) > 80 then
    raise exception 'round_ref_too_long' using errcode = '22023';
  end if;
  if jsonb_typeof(v_bet_detail) not in ('object', 'array') then
    raise exception 'invalid_bet_detail' using errcode = '22023';
  end if;
  if jsonb_typeof(v_result_detail) not in ('object', 'array') then
    raise exception 'invalid_result_detail' using errcode = '22023';
  end if;
  if char_length(v_bet_detail::text) > 8000 or char_length(v_result_detail::text) > 8000 then
    raise exception 'detail_too_large' using errcode = '22023';
  end if;

  -- 3) 환경·유저키 보정
  --    · 관리자 여부와 무관하게, 관리자가 아니면 'prod' 기록 위조를 막기 위해 'working' 으로 고정
  select exists(
    select 1 from public.redma_profiles p where p.user_id = v_uid and p.role = 'admin'
  ) into v_is_admin;
  if not v_is_admin then
    v_env := 'working';
  end if;
  if v_user = '' then
    v_user := v_uid::text;
  end if;

  -- 4) INSERT (append-only)
  insert into public.redma_game_logs
    (env, game, user_key, nickname, room_code, round_ref, outcome,
     bet_total, payout_total, net_delta, balance_before, balance_after,
     bet_detail, result_detail)
  values
    (v_env, v_game, v_user, v_nick, v_room, v_round, v_outcome,
     v_bet, v_payout, v_net, v_before, v_after,
     v_bet_detail, v_result_detail)
  returning * into v_row;

  return jsonb_build_object(
    'ok', true,
    'log_id', v_row.id,
    'created_at', v_row.created_at,
    'env', v_row.env,
    'game', v_row.game,
    'outcome', v_row.outcome,
    'bet_total', v_row.bet_total,
    'payout_total', v_row.payout_total,
    'net_delta', v_row.net_delta,
    'balance_before', v_row.balance_before,
    'balance_after', v_row.balance_after
  );
end;
$$;

revoke all on function public.log_game_round(text, text, text, text, text, text, bigint, bigint, bigint, bigint, bigint, jsonb, jsonb, text) from public, anon;
grant execute on function public.log_game_round(text, text, text, text, text, text, bigint, bigint, bigint, bigint, bigint, jsonb, jsonb, text) to authenticated;

-- ---------------------------------------------------------------------
-- 3) RPC: public.admin_list_game_logs — 관리자 전용 조회 (필터 + 요약 + 행 목록)
--    p_env     : working(기본) | prod | all
--    p_game    : null/all = 전체 · 그 밖엔 game 값 일치(소문자)
--    p_outcome : null/all = 전체 · WIN|LOSE|PUSH|TIE|JACKPOT|INFO
--    p_user    : 아이디(user_key)·닉네임 부분검색(대소문자 무시)
--    p_from    : created_at >= p_from (nullable)
--    p_to      : created_at <  p_to   (nullable · 상한 미포함)
--    p_limit   : 최대 행 수(기본 500 · 1~5000 로 보정)
-- ---------------------------------------------------------------------
create or replace function public.admin_list_game_logs(
  p_env text default 'working',
  p_game text default null,
  p_outcome text default null,
  p_user text default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_limit integer default 500
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_is_admin boolean := false;
  v_env text := lower(btrim(coalesce(nullif(p_env, ''), 'working')));
  v_game text := nullif(lower(btrim(coalesce(p_game, ''))), '');
  v_outcome text := nullif(upper(btrim(coalesce(p_outcome, ''))), '');
  v_user text := nullif(btrim(coalesce(p_user, '')), '');
  v_q text := null;
  v_limit integer := greatest(1, least(coalesce(p_limit, 500), 5000));
  v_rows jsonb := '[]'::jsonb;
  v_rounds bigint := 0;
  v_bet bigint := 0;
  v_payout bigint := 0;
  v_net bigint := 0;
begin
  -- 1) 로그인 + 관리자 확인 (red_ledger_v1.sql 과 동일한 패턴)
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select exists(
    select 1 from public.redma_profiles p where p.user_id = v_uid and p.role = 'admin'
  ) into v_is_admin;
  if not v_is_admin then
    raise exception 'admin_only' using errcode = '42501';
  end if;

  -- 2) 필터 정규화
  if v_env = 'all' then
    v_env := 'all';
  elsif v_env not in ('working', 'prod') then
    raise exception 'invalid_env' using errcode = '22023';
  end if;
  if v_game = 'all' then v_game := null; end if;
  if v_outcome = 'all' then v_outcome := null; end if;
  if v_outcome is not null and v_outcome not in ('WIN', 'LOSE', 'PUSH', 'TIE', 'JACKPOT', 'INFO') then
    raise exception 'invalid_outcome' using errcode = '22023';
  end if;
  if v_user is not null then
    v_q := '%' || replace(replace(replace(v_user, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;

  -- 3) 요약 (같은 필터의 전체 합계 · limit 무관)
  select
    count(*),
    coalesce(sum(g.bet_total), 0),
    coalesce(sum(g.payout_total), 0),
    coalesce(sum(g.net_delta), 0)
  into v_rounds, v_bet, v_payout, v_net
  from public.redma_game_logs g
  where (v_env = 'all' or g.env = v_env)
    and (v_game is null or g.game = v_game)
    and (v_outcome is null or g.outcome = v_outcome)
    and (v_q is null or g.user_key ilike v_q or g.nickname ilike v_q)
    and (p_from is null or g.created_at >= p_from)
    and (p_to is null or g.created_at < p_to);

  -- 4) 행 목록 (최신순 · limit)
  select coalesce(jsonb_agg(t.j), '[]'::jsonb)
  into v_rows
  from (
    select to_jsonb(g) as j, g.created_at, g.id
    from public.redma_game_logs g
    where (v_env = 'all' or g.env = v_env)
      and (v_game is null or g.game = v_game)
      and (v_outcome is null or g.outcome = v_outcome)
      and (v_q is null or g.user_key ilike v_q or g.nickname ilike v_q)
      and (p_from is null or g.created_at >= p_from)
      and (p_to is null or g.created_at < p_to)
    order by g.created_at desc, g.id desc
    limit v_limit
  ) t;

  return jsonb_build_object(
    'ok', true,
    'rows', v_rows,
    'summary', jsonb_build_object(
      'rounds', v_rounds,
      'bet_total', v_bet,
      'payout_total', v_payout,
      'net_delta', v_net,
      'house_net', v_bet - v_payout
    ),
    'total_count', v_rounds,
    'limit', v_limit,
    'env', v_env,
    'server_time', now()
  );
end;
$$;

revoke all on function public.admin_list_game_logs(text, text, text, text, timestamptz, timestamptz, integer) from public, anon;
grant execute on function public.admin_list_game_logs(text, text, text, text, timestamptz, timestamptz, integer) to authenticated;

-- ---------------------------------------------------------------------
-- 4) 마이그레이션 표식 (추가 1행 · 기존 key 는 그대로)
--    · working(W) 어드민의 자동 모드 판별용: 이 행이 있으면 실DB 모드, 없으면 '실행 전' 배너.
--    · 테이블·RPC 생성이 모두 끝난 뒤 마지막에 넣는다.
-- ---------------------------------------------------------------------
insert into public.redma_site_settings (key, value, updated_at)
values (
  'game_logs_v1',
  jsonb_build_object('applied', true, 'version', '1.0', 'applied_at', now()),
  now()
)
on conflict (key) do update
  set value = excluded.value,
      updated_at = excluded.updated_at;

-- ---------------------------------------------------------------------
-- 5) 확인용 (실행 후 SQL Editor에서 복붙 · 읽기 전용)
-- ---------------------------------------------------------------------
-- select column_name, data_type, is_nullable, column_default
--   from information_schema.columns
--  where table_schema = 'public' and table_name = 'redma_game_logs'
--  order by ordinal_position;
-- select tablename, policyname, cmd, roles, qual from pg_policies
--  where schemaname = 'public' and tablename = 'redma_game_logs';
-- select tgname, tgrelid::regclass from pg_trigger
--  where tgrelid = 'public.redma_game_logs'::regclass and not tgisinternal;
-- select p.proname, p.prosecdef, pg_get_function_identity_arguments(p.oid) as args
--   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--  where n.nspname = 'public' and p.proname in ('log_game_round', 'admin_list_game_logs');
-- select * from public.redma_site_settings where key = 'game_logs_v1';
--
-- 🔒 보안 검증(로그인 세션에서 확인 · 읽기 전용):
--   select public.admin_list_game_logs('working', null, null, null, null, null, 50);  -- 관리자만 성공 · 비관리자는 admin_only
--   -- (비관리자) select public.admin_list_game_logs();            → admin_only 오류
--   -- (anon)     select * from public.redma_game_logs limit 1;      → permission denied / RLS 위반
--   -- (직접)     update public.redma_game_logs set outcome='WIN';   → game_logs_immutable 오류
--   -- (직접)     delete from public.redma_game_logs;                → game_logs_immutable 오류
--   -- (직접)     insert into public.redma_game_logs(game,outcome) values('baccarat','WIN'); → permission denied / RLS 위반
--   -- (로그인)   select public.log_game_round('baccarat','admin@redmaai.com','관리자','A102','슈1-1','WIN',10000,20000,null,100000,110000,'{"player":10000}'::jsonb,'{"winner":"player"}'::jsonb,'working');
--   -- (관리자)   select public.log_game_round('baccarat','x','x',null,null,'LOSE',5000,0,null,110000,105000,'{}'::jsonb,'{}'::jsonb,'prod'); → env='prod' 저장
--   -- (비관리자) 같은 호출의 p_env='prod' → 'working' 으로 고정 저장
--
-- 되돌리기(필요 시 · 승인 없이는 실행하지 않음):
--   delete from public.redma_site_settings where key = 'game_logs_v1';
--   drop function if exists public.admin_list_game_logs(text, text, text, text, timestamptz, timestamptz, integer);
--   drop function if exists public.log_game_round(text, text, text, text, text, text, bigint, bigint, bigint, bigint, bigint, jsonb, jsonb, text);
--   drop table if exists public.redma_game_logs;
--   drop function if exists public.redma_game_logs_block_change();
--   drop function if exists public.redma_game_logs_block_truncate();
-- =====================================================================
