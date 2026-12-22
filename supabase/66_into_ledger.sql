-- 66: 인투유학(한국 수납·송금 대행) 입금·송금 장부
--  · 인투유학 담당자 계정 = staff.role 'agent' (파트너처럼 회사 데이터는 못 보고 장부만)
--  · 장부 into_ledger: 입금(in) / 미국 송금(out)
--  · 학생에 연결한 입금은 학생 결제(into_payments 입금)로 자동 반영 — 같은 금액 기록이 이미 있으면 그걸 연결(중복 없음)

-- 1) 인투유학 계정은 회사 직원 권한에서 제외 (파트너와 같게)
create or replace function aim.is_approved() returns boolean language sql stable security definer set search_path to 'aim' as $$
  select exists(select 1 from aim.staff
                where id = auth.uid() and status = 'approved' and coalesce(role,'staff') not in ('partner','agent'));
$$;
create or replace function aim.is_admin() returns boolean language sql stable security definer set search_path to 'aim' as $$
  select exists(select 1 from aim.staff where id = auth.uid() and status = 'approved'
                and coalesce(role,'staff') not in ('partner','agent') and (is_admin or role = 'owner'));
$$;
create or replace function aim.in_unit(p_unit text) returns boolean language sql stable security definer set search_path to 'aim' as $$
  select exists(select 1 from aim.staff where id = auth.uid() and status = 'approved'
                and coalesce(role,'staff') not in ('partner','agent') and (is_admin or role = 'owner' or p_unit = any(units)));
$$;
create or replace function aim.org_public() returns json language sql stable security definer set search_path to 'aim' as $$
  select json_build_object(
    'staff', coalesce((select json_agg(json_build_object('name',name,'rank',rank,'department',department,'country',country) order by created_at) from aim.staff where status='approved' and coalesce(role,'staff') not in ('partner','agent')), '[]'::json),
    'members', coalesce((select json_agg(json_build_object('name',name,'title',title,'scope',scope,'tier',tier) order by tier, sort) from aim.org_members), '[]'::json),
    'countries', coalesce((select json_agg(json_build_object('code',code,'name',name_en) order by sort, code) from aim.countries), '[]'::json));
$$;
create or replace function aim.into_level() returns text language sql stable security definer set search_path to 'aim' as $$
  select case
           when s.status <> 'approved' then null
           when s.role = 'partner' then 'partner'
           when s.role = 'agent' then 'agent'
           when s.is_admin or s.role = 'owner' then 'finance'
           when 'camp' = any(s.units) or s.into_role in ('ops','finance') then 'ops'
           else null end
    from aim.staff s where s.id = auth.uid();
$$;
create or replace function aim.into_ledger_ok() returns boolean language sql stable security definer set search_path to 'aim' as $$
  select coalesce(aim.into_level() in ('finance','agent'), false);
$$;

-- 2) 장부
create table if not exists aim.into_ledger(
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('in','out')),       -- in 입금 · out 미국 송금
  date        date not null,
  payer       text,                                             -- 입금자명 (통장에 찍힌 이름)
  amount      numeric not null check (amount >= 0),             -- 입금액 / 미국본부로 보낸 금액 (원)
  fee         numeric not null default 0 check (fee >= 0),      -- 해외송금 수수료 (원)
  student_id  uuid references aim.into_students(id) on delete set null,
  item        text,                                             -- 계약금 / 잔금 / 캠프비 …
  ref_name    text,                                             -- 소개처 (학생 연결이 없을 때 직접)
  ref_fee     numeric check (ref_fee is null or ref_fee >= 0),  -- 소개 수수료 (비우면 학생 기준 자동)
  payment_id  uuid,                                             -- 연결된 학생 결제(into_payments)
  memo        text,
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists into_ledger_date_idx on aim.into_ledger(date);
create index if not exists into_ledger_student_idx on aim.into_ledger(student_id);
alter table aim.into_ledger enable row level security;
drop policy if exists ild_rw on aim.into_ledger;
create policy ild_rw on aim.into_ledger for all using (aim.into_ledger_ok()) with check (aim.into_ledger_ok());
grant select, insert, update, delete on aim.into_ledger to authenticated;

-- 3) 학생 결제 자동 반영
create or replace function aim.into_ledger_sync() returns trigger language plpgsql security definer set search_path to 'aim' as $$
declare v_pay uuid; v_old_memo text;
begin
  if tg_op = 'DELETE' then
    if old.payment_id is not null then
      delete from aim.into_payments where id = old.payment_id and memo like '인투유학 입금%';   -- 장부가 만든 기록만 지움
    end if;
    return old;
  end if;
  new.updated_at := now();
  if new.kind <> 'in' then new.student_id := null; new.payment_id := null; return new; end if;

  -- 학생이 바뀌었거나 빠졌으면 예전 연결 정리
  if tg_op = 'UPDATE' and old.payment_id is not null and (new.student_id is distinct from old.student_id) then
    delete from aim.into_payments where id = old.payment_id and memo like '인투유학 입금%';
    new.payment_id := null;
  end if;
  if new.student_id is null then new.payment_id := null; return new; end if;

  if new.payment_id is not null then
    update aim.into_payments set amount = new.amount, paid_at = new.date,
           item = coalesce(new.item, item), label = coalesce(new.item, label)
     where id = new.payment_id;
    return new;
  end if;

  -- 우리가 먼저 적어 둔 같은 금액의 입금 기록이 있으면 연결 (중복 방지)
  select p.id into v_pay from aim.into_payments p
   where p.student_id = new.student_id and p.kind = 'receipt' and p.amount = new.amount
     and not exists (select 1 from aim.into_ledger l where l.payment_id = p.id and l.id <> new.id)
   order by abs(p.paid_at - new.date) limit 1;
  if v_pay is not null then
    update aim.into_payments set paid_at = new.date where id = v_pay;
  else
    insert into aim.into_payments(student_id, kind, item, label, amount, paid_at, currency, memo, created_by)
    values (new.student_id, 'receipt', new.item, new.item, new.amount, new.date, 'KRW',
            '인투유학 입금' || coalesce(' · ' || nullif(new.payer,''), ''), auth.uid())
    returning id into v_pay;
  end if;
  new.payment_id := v_pay;
  return new;
end $$;
drop trigger if exists into_ledger_sync_iu on aim.into_ledger;
create trigger into_ledger_sync_iu before insert or update on aim.into_ledger for each row execute function aim.into_ledger_sync();
drop trigger if exists into_ledger_sync_d on aim.into_ledger;
create trigger into_ledger_sync_d after delete on aim.into_ledger for each row execute function aim.into_ledger_sync();

-- 4) 인투유학 담당자가 보는 학생 목록 (연결용) — 이름·학부모·프로그램·소개처·소개 수수료만
create or replace function aim.into_ledger_students()
returns table(id uuid, name text, parent text, grade text, program text, referrer text, ref_fee numeric)
language sql stable security definer set search_path to 'aim' as $$
  select s.id, s.name, s.parent, s.grade, s.program,
         coalesce((select st.name from aim.staff st where st.id = s.partner_id), s.partner_note) as referrer,
         case
           when exists (select 1 from aim.into_commissions c where c.student_id = s.id and c.status <> '제외')
             then (select sum(c.net_amount) from aim.into_commissions c where c.student_id = s.id and c.status <> '제외')
           when exists (select 1 from aim.into_commissions c where c.student_id = s.id and c.status = '제외') then 0
           when s.partner_id is null and coalesce(s.partner_note,'') = '' then 0
           when coalesce(s.grade,'') ~ '학부모|보호자|부모' then 0
           when coalesce(s.cont_seq,1) > 1 then 0
           else coalesce((select p.referral_fee from aim.into_programs p where p.title = s.program limit 1), 0)
         end as ref_fee
    from aim.into_students s
   where aim.into_ledger_ok() and s.stage not in ('hold')
   order by s.name;
$$;
grant execute on function aim.into_ledger_students() to authenticated;
