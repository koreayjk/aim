-- ============================================================
-- 37_finance_split.sql — 금액·정산 데이터를 대표·PM 전용으로 분리 (2026-11)
-- 상태: 적용됨 2026-11-30, MCP (aim_37_finance_split_a → 관리자 페이지 배포 → aim_37_finance_split_b)
--
-- 왜 테이블을 나누나?
--   DB 권한(RLS)은 "행" 단위라서, 한 의뢰의 이름은 보이고 금액만 숨기는 게 불가능합니다.
--   그래서 금액 칸들을 aim.request_money 로 옮기고, 이 테이블은 대표·PM만 읽고 쓸 수 있게 했습니다.
--   유지보수 계약(aim.contracts)도 대표·PM만 (삭제는 대표만).
--
-- 권한 기준: aim.is_finance() = 승인된 직원 중 role='owner' 또는 rank in (한국 PM, 글로벌 PM, 미국 PM, 프로젝트 매니저)
-- ============================================================

-- [A] -------------------------------------------------------
create or replace function aim.is_finance()
returns boolean language sql security definer stable set search_path = aim as $$
  select exists(select 1 from aim.staff
                 where id = auth.uid() and status = 'approved'
                   and (role = 'owner' or rank in ('한국 PM','글로벌 PM','미국 PM','프로젝트 매니저')));
$$;
revoke execute on function aim.is_finance() from public, anon;
grant execute on function aim.is_finance() to authenticated;

create table if not exists aim.request_money (
  request_id      bigint primary key references aim.requests(id) on delete cascade,
  currency        text not null default 'KRW',
  amount          numeric,
  deposit         numeric,
  deposit_paid_at date,
  paid            boolean not null default false,
  paid_at         date,
  cost            numeric,
  partner         text,
  invoice_no      text,
  updated_at      timestamptz not null default now()
);
-- (A 단계에서 기존 requests 의 금액 칸을 복사 — 9건)

create or replace function aim.touch_updated_at() returns trigger language plpgsql set search_path = aim as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists request_money_touch on aim.request_money;
create trigger request_money_touch before update on aim.request_money for each row execute function aim.touch_updated_at();

alter table aim.request_money enable row level security;
drop policy if exists rm_read on aim.request_money;
drop policy if exists rm_write on aim.request_money;
create policy rm_read  on aim.request_money for select to authenticated using (aim.is_finance());
create policy rm_write on aim.request_money for all    to authenticated using (aim.is_finance()) with check (aim.is_finance());
revoke all on aim.request_money from anon;
grant select, insert, update, delete on aim.request_money to authenticated;

drop policy if exists ct_read   on aim.contracts;
drop policy if exists ct_insert on aim.contracts;
drop policy if exists ct_update on aim.contracts;
create policy ct_read   on aim.contracts for select to authenticated using (aim.is_finance());
create policy ct_insert on aim.contracts for insert to authenticated with check (aim.is_finance());
create policy ct_update on aim.contracts for update to authenticated using (aim.is_finance()) with check (aim.is_finance());

-- [B] -------------------------------------------------------
-- aim.req_guard() 에서 금액 칸 정리 줄 제거 (나머지는 35_client_token.sql 과 동일)
alter table aim.requests
  drop column if exists amount,
  drop column if exists paid,
  drop column if exists paid_at,
  drop column if exists currency,
  drop column if exists deposit,
  drop column if exists deposit_paid_at,
  drop column if exists cost,
  drop column if exists partner,
  drop column if exists invoice_no;

notify pgrst, 'reload schema';
