-- ============================================================
-- 41_into_finance.sql — 캠프(INTO) 매출·정산
-- 상태: ⏸ 작성만 됨 · 아직 적용 전 (대표 승인 후 적용)
-- 실행 위치: aim 프로젝트 (lnrugwschlcesaaertgc)
--
--  · 학생별 계약금액(into_billing) · 입금 기록(into_payments) · 지출(into_expenses)
--  · 권한: 캠프 "재정"(into_role='finance') + 대표만 읽기/쓰기. 운영(ops)·파트너는 접근 불가.
--  · 입금이 바뀌면 학생의 납부 상태(into_students.pay)를 자동으로 맞춤:
--      미납 → 계약금 입금 → 완납 / 환불
--  · 파트너 수수료율(B2C·B2B 기본값)은 into_fin_settings 'commission' 에 저장 (into_config 는 파트너도 읽음)
-- ============================================================

-- 1) 재정 권한 판별 (대표 포함 — into_level() 이 owner 를 'finance' 로 돌려줌)
create or replace function aim.into_finance() returns boolean
  language sql stable security definer set search_path = aim as $$
  select coalesce(aim.into_level() = 'finance', false);
$$;
revoke all on function aim.into_finance() from public, anon;
grant execute on function aim.into_finance() to authenticated;

-- 2) 학생별 계약 정보 (금액은 운영 권한자에게도 숨김 → 별도 테이블)
create table if not exists aim.into_billing (
  student_id      uuid primary key references aim.into_students(id) on delete cascade,
  price           numeric check (price is null or price >= 0),   -- 총 계약금액
  currency        text not null default 'KRW' check (currency in ('KRW','USD')),
  commission_rate numeric check (commission_rate is null or (commission_rate >= 0 and commission_rate <= 100)),  -- 파트너 수수료율 % (비우면 기본값)
  memo            text,
  updated_at      timestamptz not null default now()
);

-- 3) 입금 기록
create table if not exists aim.into_payments (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null references aim.into_students(id) on delete cascade,
  kind        text not null check (kind in ('계약금','잔금','추가','환불')),
  amount      numeric not null check (amount > 0),
  currency    text not null default 'KRW' check (currency in ('KRW','USD')),
  paid_on     date not null default current_date,
  method      text,                -- 계좌이체 · 카드 · Stripe · 현금 등
  memo        text,
  created_at  timestamptz not null default now(),
  created_by  uuid default auth.uid()
);
create index if not exists into_payments_student_idx on aim.into_payments(student_id);

-- 4) 지출 (학교비 · 항공 · 숙소 · 현지 운영 · 보험 · 파트너 수수료 · 마케팅 · 기타)
create table if not exists aim.into_expenses (
  id          uuid primary key default gen_random_uuid(),
  program     text,
  student_id  uuid references aim.into_students(id) on delete set null,
  partner_id  uuid references aim.staff(id) on delete set null,     -- 파트너 수수료일 때
  category    text not null check (category in ('학교·프로그램','항공','숙소','현지 운영','보험','파트너 수수료','마케팅','기타')),
  amount      numeric not null check (amount > 0),
  currency    text not null default 'KRW' check (currency in ('KRW','USD')),
  paid_on     date not null default current_date,
  vendor      text,
  memo        text,
  created_at  timestamptz not null default now(),
  created_by  uuid default auth.uid()
);
create index if not exists into_expenses_program_idx on aim.into_expenses(program);

-- 5) 권한: 재정 + 대표만
alter table aim.into_billing  enable row level security;
alter table aim.into_payments enable row level security;
alter table aim.into_expenses enable row level security;
drop policy if exists ib_fin on aim.into_billing;
drop policy if exists ip_fin on aim.into_payments;
drop policy if exists ie_fin on aim.into_expenses;
create policy ib_fin on aim.into_billing  for all to authenticated using (aim.into_finance()) with check (aim.into_finance());
create policy ip_fin on aim.into_payments for all to authenticated using (aim.into_finance()) with check (aim.into_finance());
create policy ie_fin on aim.into_expenses for all to authenticated using (aim.into_finance()) with check (aim.into_finance());
revoke all on aim.into_billing, aim.into_payments, aim.into_expenses from anon;
grant select, insert, update, delete on aim.into_billing, aim.into_payments, aim.into_expenses to authenticated;

drop trigger if exists into_billing_touch on aim.into_billing;
create trigger into_billing_touch before update on aim.into_billing for each row execute function aim.into_touch();

-- 6) 납부 상태 자동 반영
create or replace function aim.into_sync_pay(p_student uuid) returns void
  language plpgsql security definer set search_path = aim as $$
declare v_cur text; v_price numeric; v_in numeric; v_out numeric; v_net numeric; v_pay text;
begin
  select currency, price into v_cur, v_price from aim.into_billing where student_id = p_student;
  v_cur := coalesce(v_cur, 'KRW');
  select coalesce(sum(amount) filter (where kind <> '환불'), 0), coalesce(sum(amount) filter (where kind = '환불'), 0)
    into v_in, v_out from aim.into_payments where student_id = p_student and currency = v_cur;
  v_net := v_in - v_out;
  v_pay := case when v_out > 0 and v_net <= 0 then '환불'
                when v_net <= 0 then '미납'
                when v_price is not null and v_price > 0 and v_net >= v_price then '완납'
                else '계약금 입금' end;
  update aim.into_students set pay = v_pay where id = p_student and pay is distinct from v_pay;
end $$;
revoke all on function aim.into_sync_pay(uuid) from public, anon, authenticated;

create or replace function aim.into_pay_trg() returns trigger
  language plpgsql security definer set search_path = aim as $$
begin
  if tg_op in ('UPDATE','DELETE') then perform aim.into_sync_pay(old.student_id); end if;
  if tg_op in ('INSERT','UPDATE') then perform aim.into_sync_pay(new.student_id); end if;
  return null;
end $$;
revoke all on function aim.into_pay_trg() from public, anon, authenticated;
drop trigger if exists into_payments_sync on aim.into_payments;
create trigger into_payments_sync after insert or update or delete on aim.into_payments
  for each row execute function aim.into_pay_trg();
drop trigger if exists into_billing_sync on aim.into_billing;
create trigger into_billing_sync after insert or update or delete on aim.into_billing
  for each row execute function aim.into_pay_trg();

-- 7) 재정 설정 (파트너 수수료 기본값 등) — into_config 는 파트너도 읽을 수 있어서 별도 테이블
create table if not exists aim.into_fin_settings (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);
alter table aim.into_fin_settings enable row level security;
drop policy if exists ifs_fin on aim.into_fin_settings;
create policy ifs_fin on aim.into_fin_settings for all to authenticated using (aim.into_finance()) with check (aim.into_finance());
revoke all on aim.into_fin_settings from anon;
grant select, insert, update, delete on aim.into_fin_settings to authenticated;
insert into aim.into_fin_settings(key, value) values ('commission', jsonb_build_object('B2C', 0, 'B2B', 0))
on conflict (key) do nothing;

notify pgrst, 'reload schema';
