-- =====================================================================
-- 🔴 레드마 AI · 레드(Red) 재화 원장 1단계 — Supabase SQL (v1)
-- 대상 프로젝트: redmaai (ref ggblsbarjqlquujqvfdw · 서울)
-- 파일: supabase/red_ledger_v1.sql
--
-- ⚠️ 이 환경(작업 에이전트)에는 DDL 권한이 없어 실 DB에 자동 반영하지 못했습니다.
--    Supabase 대시보드 → SQL Editor 에서 이 파일을 그대로 붙여넣고 1회 실행하세요.
--    (모든 문장이 if not exists / create or replace / drop ... if exists 로
--     다시 실행해도 안전한 멱등 스크립트입니다.)
--
-- 무엇이 추가되나 (1단계)
--   1) public.redma_red_wallets  — 회원별 현재 보유 레드(잔액) 테이블
--        · PK user_id (auth.users.id) · balance bigint >= 0 · updated_at
--        · RLS: 본인 행 또는 관리자만 SELECT. 클라이언트 직접 INSERT/UPDATE/DELETE 불가.
--   2) public.redma_red_ledger   — 불변(append-only) 감사 원장
--        · 일시(created_at) · 대상 회원(user_id) · 구분(kind: grant/revoke/game/refund)
--        · 변동액(delta, +/−) · 변동 후 잔액(balance_after) · 사유(reason)
--        · 처리 관리자(created_by, created_by_name) · 환경(env: working/prod) · 멱등키(ref_key)
--        · UPDATE / DELETE / TRUNCATE 를 트리거로 항상 차단(새 행만 누적).
--        · RLS: 본인 행 또는 관리자만 SELECT. 직접 INSERT/UPDATE/DELETE 정책 없음 + 권한 회수.
--   3) public.admin_adjust_red(...) — 관리자 전용 원자적 지급(+)/회수(−) RPC
--        · 로그인 + 관리자 확인 → 지갑 행 FOR UPDATE 잠금 → 음수 잔액 차단
--        · 지갑 UPDATE + 원장 INSERT 를 한 트랜잭션으로 처리(원자적)
--        · ref_key 로 멱등(같은 요청은 한 번만 반영)
--        · p_kind: grant(지급, +만) / revoke(회수, −만) / game(게임) / refund(환불)
--        · p_env : working(테스트) / prod(운영)  ← working(W) 어드민은 항상 'working' 기록
--   4) public.redma_red_summary(p_env) — 관리자 전용 요약 RPC
--        · 총 발행(issued = Σ delta>0) · 현재 유통(circulation = Σ delta) ·
--          누적 회수/소진(consumed = issued − circulation) · 건수
--        · all / prod / working 3구분을 한 번에 반환
--   5) 마이그레이션 표식 1행 — public.redma_site_settings key = 'red_ledger_v1'
--        · red_ledger_v1.sql 이 실행됐다는 표식(추가 INSERT 1행 · 기존 설정 키는 건드리지 않음).
--        · working(W) 어드민은 이 표식이 있으면 실DB 모드, 없으면 'SQL 적용 대기 —
--          미리보기(로컬 시뮬레이션)' 모드로 자동 동작한다(없는 테이블을 조회해 404 를
--          만들지 않기 위함).
--
-- 적용 전 확인(권장 · SQL Editor에서 먼저 1회, 읽기 전용):
--   select proname, prosrc from pg_proc where proname = 'redma_is_admin';
--   select column_name, data_type from information_schema.columns
--    where table_schema = 'public' and table_name = 'redma_profiles';
--   select * from information_schema.tables
--    where table_schema = 'public' and table_name in ('redma_red_wallets','redma_red_ledger');
--
-- ⚠️ 기존 테이블(redma_site_settings · redma_races · redma_profiles · 결제/구독 등)은
--    전혀 변경하지 않습니다(destructive 변경 0). 이 파일은 새 객체만 만듭니다.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) public.redma_red_wallets — 회원별 현재 보유 레드(잔액)
-- ---------------------------------------------------------------------
create table if not exists public.redma_red_wallets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  balance bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint redma_red_wallets_balance_nonneg check (balance >= 0)
);

comment on table public.redma_red_wallets is
  '🔴 레드마 AI 레드(Red) 재화 — 회원별 현재 보유 잔액. 변경은 public.admin_adjust_red() RPC(원장 redma_red_ledger 기록)로만 가능. 클라이언트 직접 쓰기 불가.';
comment on column public.redma_red_wallets.balance is
  '현재 보유 레드(정수, 0 이상). 원장(redma_red_ledger)의 변동 합계와 항상 같아야 한다.';

-- updated_at 자동 갱신 트리거
create or replace function public.redma_red_wallets_touch()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists redma_red_wallets_touch on public.redma_red_wallets;
create trigger redma_red_wallets_touch
  before update on public.redma_red_wallets
  for each row execute function public.redma_red_wallets_touch();

-- RLS: 본인 지갑 또는 관리자만 조회. 쓰기 정책은 만들지 않는다(기본 거부 + 권한 회수).
alter table public.redma_red_wallets enable row level security;

drop policy if exists redma_red_wallets_select on public.redma_red_wallets;
create policy redma_red_wallets_select on public.redma_red_wallets
  for select to authenticated
  using (user_id = (select auth.uid()) or public.redma_is_admin());

revoke all on table public.redma_red_wallets from public, anon, authenticated;
grant select on table public.redma_red_wallets to authenticated;
grant all on table public.redma_red_wallets to service_role;

-- ---------------------------------------------------------------------
-- 2) public.redma_red_ledger — 불변(append-only) 감사 원장
-- ---------------------------------------------------------------------
create table if not exists public.redma_red_ledger (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null,
  delta bigint not null,
  balance_after bigint not null,
  reason text not null,
  created_by uuid references auth.users(id) on delete set null,
  created_by_name text not null default '',
  env text not null default 'working',
  ref_key text,
  constraint redma_red_ledger_kind_chk check (kind in ('grant', 'revoke', 'game', 'refund')),
  constraint redma_red_ledger_delta_nonzero_chk check (delta <> 0),
  constraint redma_red_ledger_balance_after_nonneg_chk check (balance_after >= 0),
  constraint redma_red_ledger_reason_nonempty_chk check (length(btrim(reason)) > 0),
  constraint redma_red_ledger_env_chk check (env in ('working', 'prod')),
  constraint redma_red_ledger_ref_key_key unique (ref_key)
);

comment on table public.redma_red_ledger is
  '🔴 레드마 AI 레드(Red) 불변 감사 원장(append-only). 새 행만 누적되며 UPDATE·DELETE·TRUNCATE 는 트리거로 항상 차단된다. 기록은 public.admin_adjust_red() RPC(SECURITY DEFINER)로만 INSERT 되고, 클라이언트·anon·authenticated 직접 쓰기 권한은 없다.';
comment on column public.redma_red_ledger.kind is
  '구분: grant=지급(+) · revoke=회수(−) · game=게임 · refund=환불.';
comment on column public.redma_red_ledger.delta is
  '변동액(부호 포함): 지급 +, 회수 −. 0 불가.';
comment on column public.redma_red_ledger.balance_after is
  '이 기록 직후의 회원 보유 잔액(원장 시점 스냅샷, 0 이상).';
comment on column public.redma_red_ledger.created_by_name is
  '처리 관리자 표시 이름 스냅샷(닉네임 → 이메일 순). 회원 정보가 바뀌어도 감사 기록은 그대로 남는다.';
comment on column public.redma_red_ledger.env is
  '발생 환경: working(테스트 · redmaai-working) / prod(운영 · redmaai.com).';
comment on column public.redma_red_ledger.ref_key is
  '중복 처리 방지용 멱등 키. 같은 ref_key 로 다시 요청하면 새 행 없이 기존 결과를 돌려준다.';

create index if not exists redma_red_ledger_user_created_idx
  on public.redma_red_ledger (user_id, created_at desc);
create index if not exists redma_red_ledger_created_idx
  on public.redma_red_ledger (created_at desc, id desc);
create index if not exists redma_red_ledger_env_created_idx
  on public.redma_red_ledger (env, created_at desc, id desc);

-- 불변 트리거: UPDATE / DELETE 차단 (누가 실행하든 · service_role 포함)
create or replace function public.redma_red_ledger_block_change()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'red_ledger_immutable: redma_red_ledger is append-only (UPDATE/DELETE is not allowed)'
    using errcode = '42501';
end;
$$;

-- 불변 트리거: TRUNCATE 차단
create or replace function public.redma_red_ledger_block_truncate()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'red_ledger_immutable: redma_red_ledger is append-only (TRUNCATE is not allowed)'
    using errcode = '42501';
end;
$$;

drop trigger if exists redma_red_ledger_no_update_delete on public.redma_red_ledger;
create trigger redma_red_ledger_no_update_delete
  before update or delete on public.redma_red_ledger
  for each row execute function public.redma_red_ledger_block_change();

drop trigger if exists redma_red_ledger_no_truncate on public.redma_red_ledger;
create trigger redma_red_ledger_no_truncate
  before truncate on public.redma_red_ledger
  for each statement execute function public.redma_red_ledger_block_truncate();

-- RLS: 회원은 본인 행만 · 관리자는 전체 SELECT. INSERT/UPDATE/DELETE 정책 없음(기본 거부) + 권한 회수.
alter table public.redma_red_ledger enable row level security;

drop policy if exists redma_red_ledger_select on public.redma_red_ledger;
create policy redma_red_ledger_select on public.redma_red_ledger
  for select to authenticated
  using (user_id = (select auth.uid()) or public.redma_is_admin());

-- 쓰기 권한은 어떤 API 역할에도 주지 않는다(INSERT 는 SECURITY DEFINER RPC 안에서만).
revoke all on table public.redma_red_ledger from public, anon, authenticated, service_role;
grant select on table public.redma_red_ledger to authenticated;
grant select on table public.redma_red_ledger to service_role;

-- ---------------------------------------------------------------------
-- 3) RPC: public.admin_adjust_red — 관리자 전용 원자적 레드 지급(+)/회수(−)
--    p_target_user_id : 대상 회원 uuid (redma_profiles.user_id)
--    p_delta          : 변동액(부호 포함). grant 는 +, revoke 는 −, game/refund 는 0 아님
--    p_kind           : grant | revoke | game | refund
--    p_reason         : 사유(필수 · 공백 불가 · 200자 이하)
--    p_ref_key        : 멱등 키(선택 · 같은 값 재요청 시 기존 결과 반환)
--    p_env            : working(기본) | prod
-- ---------------------------------------------------------------------
create or replace function public.admin_adjust_red(
  p_target_user_id uuid,
  p_delta bigint,
  p_kind text,
  p_reason text,
  p_ref_key text default null,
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
  v_kind text := lower(btrim(coalesce(p_kind, '')));
  v_reason text := btrim(coalesce(p_reason, ''));
  v_ref text := nullif(btrim(coalesce(p_ref_key, '')), '');
  v_env text := lower(btrim(coalesce(nullif(p_env, ''), 'working')));
  v_actor_name text := '';
  v_bal bigint := 0;
  v_after bigint := 0;
  v_row public.redma_red_ledger;
begin
  -- 1) 로그인 + 관리자 확인 (redma_profiles.role = 'admin')
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select exists(
    select 1 from public.redma_profiles p where p.user_id = v_uid and p.role = 'admin'
  ) into v_is_admin;
  if not v_is_admin then
    raise exception 'admin_only' using errcode = '42501';
  end if;

  -- 2) 입력 검증
  if p_target_user_id is null then
    raise exception 'target_required' using errcode = '22004';
  end if;
  if p_delta is null or p_delta = 0 then
    raise exception 'delta_required_nonzero' using errcode = '22023';
  end if;
  if p_delta > 1000000000 or p_delta < -1000000000 then
    raise exception 'delta_too_large' using errcode = '22023';
  end if;
  if v_kind not in ('grant', 'revoke', 'game', 'refund') then
    raise exception 'invalid_kind' using errcode = '22023';
  end if;
  if v_kind = 'grant' and p_delta <= 0 then
    raise exception 'invalid_sign' using errcode = '22023';
  end if;
  if v_kind = 'revoke' and p_delta >= 0 then
    raise exception 'invalid_sign' using errcode = '22023';
  end if;
  if v_reason = '' then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  if char_length(v_reason) > 200 then
    raise exception 'reason_too_long' using errcode = '22023';
  end if;
  if v_env not in ('working', 'prod') then
    raise exception 'invalid_env' using errcode = '22023';
  end if;

  -- 3) 대상 회원(프로필) 존재 확인 + 처리 관리자 표시명 스냅샷
  perform 1 from public.redma_profiles p where p.user_id = p_target_user_id;
  if not found then
    raise exception 'profile_not_found' using errcode = 'P0002';
  end if;
  select coalesce(nullif(btrim(p.nickname), ''), nullif(btrim(p.email), ''), '관리자')
    into v_actor_name
    from public.redma_profiles p where p.user_id = v_uid;

  -- 4) 지갑 행 확보 + FOR UPDATE 잠금 (같은 회원의 동시 지급·회수를 직렬화)
  insert into public.redma_red_wallets (user_id) values (p_target_user_id)
    on conflict (user_id) do nothing;
  select w.balance into v_bal
    from public.redma_red_wallets w
    where w.user_id = p_target_user_id
    for update;

  -- 5) 멱등: 같은 ref_key 는 한 번만 반영 (행 잠금 뒤 조회하므로 경합에도 안전)
  if v_ref is not null then
    select * into v_row from public.redma_red_ledger l where l.ref_key = v_ref limit 1;
    if found then
      if v_row.user_id <> p_target_user_id or v_row.kind <> v_kind or v_row.delta <> p_delta then
        raise exception 'duplicate_ref_key' using errcode = '23505';
      end if;
      return jsonb_build_object(
        'ok', true, 'idempotent', true,
        'log_id', v_row.id, 'user_id', v_row.user_id,
        'delta', v_row.delta, 'balance_after', v_row.balance_after, 'balance', v_bal,
        'kind', v_row.kind, 'reason', v_row.reason, 'env', v_row.env,
        'created_at', v_row.created_at
      );
    end if;
  end if;

  -- 6) 음수 잔액 방지
  v_after := v_bal + p_delta;
  if v_after < 0 then
    raise exception 'insufficient_red (balance %, delta %)', v_bal, p_delta using errcode = 'P0001';
  end if;

  -- 7) 지갑 UPDATE + 원장 INSERT (한 트랜잭션 · 원자적)
  begin
    update public.redma_red_wallets set balance = v_after where user_id = p_target_user_id;

    insert into public.redma_red_ledger
      (user_id, kind, delta, balance_after, reason, created_by, created_by_name, env, ref_key)
    values
      (p_target_user_id, v_kind, p_delta, v_after, v_reason, v_uid, coalesce(v_actor_name, ''), v_env, v_ref)
    returning * into v_row;
  exception when unique_violation then
    -- 다른 회원에게 같은 ref_key 가 동시에 쓰인 경우: 위 update 까지 함께 롤백된다.
    raise exception 'duplicate_ref_key' using errcode = '23505';
  end;

  return jsonb_build_object(
    'ok', true, 'idempotent', false,
    'log_id', v_row.id, 'user_id', v_row.user_id,
    'delta', v_row.delta, 'balance_after', v_row.balance_after, 'balance', v_after,
    'kind', v_row.kind, 'reason', v_row.reason, 'env', v_row.env,
    'created_by', v_row.created_by, 'created_by_name', v_row.created_by_name,
    'created_at', v_row.created_at
  );
end;
$$;

revoke all on function public.admin_adjust_red(uuid, bigint, text, text, text, text) from public, anon;
grant execute on function public.admin_adjust_red(uuid, bigint, text, text, text, text) to authenticated;

-- ---------------------------------------------------------------------
-- 4) RPC: public.redma_red_summary — 관리자 전용 요약 (총 발행 · 현재 유통 · 누적 회수/소진)
--    · issued      = Σ delta (delta > 0)          → 총 발행 레드(누적 지급/발행 합계)
--    · circulation = Σ delta                      → 현재 유통 잔액(전 회원 보유 합계)
--    · consumed    = issued − circulation         → 누적 회수/소진 레드
--    · by_env.all / prod / working 3구분 동시 반환
-- ---------------------------------------------------------------------
create or replace function public.redma_red_summary(p_env text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_is_admin boolean := false;
  v_by jsonb := '{}'::jsonb;
  v_key text;
  v_issued bigint := 0;
  v_circ bigint := 0;
  v_cnt bigint := 0;
  v_wallet_total bigint := 0;
  v_wallet_holders bigint := 0;
  v_env text := lower(btrim(coalesce(p_env, '')));
  v_sel text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select exists(
    select 1 from public.redma_profiles p where p.user_id = v_uid and p.role = 'admin'
  ) into v_is_admin;
  if not v_is_admin then
    raise exception 'admin_only' using errcode = '42501';
  end if;
  if v_env <> '' and v_env not in ('working', 'prod', 'all') then
    raise exception 'invalid_env' using errcode = '22023';
  end if;

  foreach v_key in array array['all', 'prod', 'working'] loop
    select
      coalesce(sum(l.delta) filter (where l.delta > 0), 0),
      coalesce(sum(l.delta), 0),
      count(*)
    into v_issued, v_circ, v_cnt
    from public.redma_red_ledger l
    where v_key = 'all' or l.env = v_key;

    v_by := v_by || jsonb_build_object(v_key, jsonb_build_object(
      'issued', v_issued,
      'circulation', v_circ,
      'consumed', v_issued - v_circ,
      'entries', v_cnt
    ));
  end loop;

  select coalesce(sum(w.balance), 0), count(*) filter (where w.balance > 0)
    into v_wallet_total, v_wallet_holders
    from public.redma_red_wallets w;

  -- 요청 환경 선택(없거나 'all' 이면 all)
  v_sel := case when v_env in ('prod', 'working') then v_env else 'all' end;

  return jsonb_build_object(
    'ok', true,
    'env', nullif(v_env, ''),
    'issued', (v_by -> v_sel) -> 'issued',
    'circulation', (v_by -> v_sel) -> 'circulation',
    'consumed', (v_by -> v_sel) -> 'consumed',
    'entries', (v_by -> v_sel) -> 'entries',
    'by_env', v_by,
    'wallet_total', v_wallet_total,
    'wallet_holders', v_wallet_holders,
    'server_time', now()
  );
end;
$$;

revoke all on function public.redma_red_summary(text) from public, anon;
grant execute on function public.redma_red_summary(text) to authenticated;

-- ---------------------------------------------------------------------
-- 5) 마이그레이션 표식 (추가 1행 · 기존 key 는 그대로)
--    · working(W) 어드민의 자동 모드 판별용: 이 행이 있으면 실DB 모드, 없으면 미리보기.
--    · 테이블·RPC 생성이 모두 끝난 뒤 마지막에 넣는다(실패 시 함께 롤백되지는 않지만,
--      이 스크립트를 끝까지 실행해야만 표식이 생긴다).
-- ---------------------------------------------------------------------
insert into public.redma_site_settings (key, value, updated_at)
values (
  'red_ledger_v1',
  jsonb_build_object('applied', true, 'version', '1.0', 'applied_at', now()),
  now()
)
on conflict (key) do update
  set value = excluded.value,
      updated_at = excluded.updated_at;

-- ---------------------------------------------------------------------
-- 6) 확인용 (실행 후 SQL Editor에서 복붙 · 읽기 전용)
-- ---------------------------------------------------------------------
-- select column_name, data_type, is_nullable, column_default
--   from information_schema.columns
--  where table_schema = 'public' and table_name in ('redma_red_wallets', 'redma_red_ledger')
--  order by table_name, ordinal_position;
-- select tablename, policyname, cmd, roles, qual from pg_policies
--  where schemaname = 'public' and tablename in ('redma_red_wallets', 'redma_red_ledger');
-- select tgname, tgrelid::regclass from pg_trigger
--  where tgrelid in ('public.redma_red_wallets'::regclass, 'public.redma_red_ledger'::regclass) and not tgisinternal;
-- select p.proname, p.prosecdef, pg_get_function_identity_arguments(p.oid) as args
--   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--  where n.nspname = 'public' and p.proname in ('admin_adjust_red', 'redma_red_summary', 'redma_is_admin');
--
-- 🔒 보안 검증(로그인 세션에서 확인 · 읽기 전용):
--   select public.redma_red_summary(null);                    -- 관리자만 성공 · 비관리자는 admin_only
--   select * from public.redma_red_ledger order by created_at desc limit 20;
--   -- (비관리자) select public.admin_adjust_red('<uuid>', 100, 'grant', 'x', 'test-1', 'working'); → admin_only 오류
--   -- (관리자 · 같은 ref_key 2회) → 첫 요청만 반영, 두 번째는 idempotent:true · 잔액 변화 없음
--   -- (관리자 · 잔액보다 큰 회수) → insufficient_red 오류
--   -- (직접) update public.redma_red_ledger set reason = 'x'; → red_ledger_immutable 오류
--   -- (직접) delete from public.redma_red_ledger;            → red_ledger_immutable 오류
--   -- (직접) insert into public.redma_red_ledger(...)        → permission denied / RLS 위반
--   -- (직접) update public.redma_red_wallets set balance = 999999; → permission denied
--
-- 되돌리기(필요 시 · 승인 없이는 실행하지 않음):
--   delete from public.redma_site_settings where key = 'red_ledger_v1';
--   drop function if exists public.redma_red_summary(text);
--   drop function if exists public.admin_adjust_red(uuid, bigint, text, text, text, text);
--   drop table if exists public.redma_red_ledger;
--   drop table if exists public.redma_red_wallets;
--   drop function if exists public.redma_red_ledger_block_change();
--   drop function if exists public.redma_red_ledger_block_truncate();
--   drop function if exists public.redma_red_wallets_touch();
-- =====================================================================
