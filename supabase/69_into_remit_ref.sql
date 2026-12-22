-- 69: 미국 송금 번호 + 미국 도착 확인
--  · 송금(out) 한 건마다 송금 번호 INTO-MMDD-n 자동 발급 → 인투유학 담당자가 해외송금 메모에 적음 → 미국 통장에서 번호로 찾기
--  · 우리(재정)가 미국 통장에 들어온 걸 보고 '도착 확인' (도착일 · 받은 달러) → 학생별 몫을 달러로 나눠 봄
--  · into_split 에 송금 번호 · 도착 여부 · 학생 몫 달러 추가

alter table aim.into_ledger
  add column if not exists ref_no text,
  add column if not exists arrived_at date,
  add column if not exists arrived_usd numeric check (arrived_usd is null or arrived_usd >= 0),
  add column if not exists arrive_memo text;
create unique index if not exists into_ledger_ref_no_uq on aim.into_ledger(ref_no) where ref_no is not null;

-- 송금 번호 발급 (기존 into_ledger_sync 앞에서 실행)
create or replace function aim.into_ledger_refno() returns trigger language plpgsql security definer set search_path to 'aim' as $$
declare n int; v text;
begin
  if new.kind = 'out' and (new.ref_no is null or new.ref_no = '') then
    select count(*) + 1 into n from aim.into_ledger where kind = 'out' and ref_no like 'INTO-' || to_char(new.date,'MMDD') || '-%';
    loop
      v := 'INTO-' || to_char(new.date,'MMDD') || '-' || n;
      exit when not exists (select 1 from aim.into_ledger where ref_no = v);
      n := n + 1;
    end loop;
    new.ref_no := v;
  end if;
  if new.kind <> 'out' then new.ref_no := null; new.arrived_at := null; new.arrived_usd := null; end if;
  return new;
end $$;
drop trigger if exists into_ledger_a_refno on aim.into_ledger;
create trigger into_ledger_a_refno before insert or update on aim.into_ledger for each row execute function aim.into_ledger_refno();

-- 이미 있는 송금에도 번호
update aim.into_ledger set ref_no = null where kind = 'out' and ref_no is null;

-- into_split: 송금 번호 · 도착 여부 · 학생 몫 달러
drop function if exists aim.into_split();
create function aim.into_split()
returns table(id uuid, name text, parent text, grade text, program text, stage text,
              received numeric, has_ref boolean, ref_name text, ref_fee numeric, ref_status text, ref_paid_at date,
              mk_fee numeric, mk_status text, mk_paid_at date,
              remit numeric, remitted numeric, remit_paid_at date,
              remit_refs text, remit_arrived boolean, remit_usd numeric)
language sql stable security definer set search_path to 'aim' as $$
  with b as (
    select s.*, p.referral_fee, p.marketing_fee,
      (s.partner_id is not null or coalesce(s.partner_note,'') <> '') as hasref,
      (coalesce(s.cont_seq,1) > 1 and exists (select 1 from aim.into_students x where x.cont_group = s.cont_group and x.cont_seq = 1)) as sec,
      (coalesce(s.grade,'') ~ '학부모|보호자|부모') as guardian,
      greatest(0,
        coalesce((select sum(amount) from aim.into_payments q where q.student_id = s.id and q.kind = 'receipt' and coalesce(q.item,'') in ('캠프비','계약금','잔금','')),0)
      - coalesce((select sum(amount) from aim.into_payments q where q.student_id = s.id and q.kind = 'refund'),0)) as recv,
      (select c from aim.into_commissions c where c.student_id = s.id and c.status <> '제외' order by c.created_at limit 1) as cm,
      exists (select 1 from aim.into_commissions c where c.student_id = s.id and c.status = '제외') as cx,
      (select o from aim.into_payouts o where o.student_id = s.id and o.kind = 'marketing') as mk,
      (select o from aim.into_payouts o where o.student_id = s.id and o.kind = 'remit') as rm
    from aim.into_students s left join aim.into_programs p on p.title = s.program
    where aim.into_ledger_ok() and s.stage in ('deposit','paid','prep','onsite','done')
  ), c as (
    select b.*,
      case when (b.cm).id is not null then (b.cm).net_amount
           when b.cx or b.guardian or b.sec or not b.hasref then 0
           else coalesce(b.referral_fee,0) end as refc,
      case when (b.mk).id is not null then (b.mk).amount
           when b.sec or b.guardian then 0 else coalesce(b.marketing_fee,0) end as mkc
    from b
  ), r as (
    select (a->>'student_id')::uuid as sid, l.ref_no, l.date, l.arrived_at,
           case when l.arrived_usd is not null and l.amount > 0 then l.arrived_usd * (a->>'amount')::numeric / l.amount end as usd
      from aim.into_ledger l, jsonb_array_elements(l.alloc) a where l.kind = 'out'
  )
  select c.id, c.name, c.parent, c.grade, c.program, c.stage,
         c.recv, c.hasref,
         coalesce((select st.name from aim.staff st where st.id = c.partner_id), c.partner_note),
         case when c.hasref then c.refc else 0 end,
         case when not c.hasref then null when (c.cm).id is not null then (c.cm).status when c.cx or c.refc = 0 then '없음' else '대기' end,
         (c.cm).paid_at,
         c.mkc,
         case when (c.mk).id is not null then (c.mk).status when c.mkc = 0 then '없음' else '예정' end,
         (c.mk).paid_at,
         greatest(0, c.recv - (case when c.hasref then c.refc else 0 end) - c.mkc),
         case when (c.rm).id is not null and (c.rm).status = '완료' then (c.rm).amount else 0 end,
         (c.rm).paid_at,
         (select string_agg(r.ref_no, ', ' order by r.date) from r where r.sid = c.id),
         case when exists (select 1 from r where r.sid = c.id) then not exists (select 1 from r where r.sid = c.id and r.arrived_at is null) else false end,
         (select round(sum(r.usd),2) from r where r.sid = c.id and r.usd is not null)
    from c
   order by c.program nulls last, c.name;
$$;
grant execute on function aim.into_split() to authenticated;
