-- 67: 분배·송금 + 인투유학 장부 합치기 — 미국 송금은 장부에서 학생을 골라 묶어서 기록
--  · into_ledger.alloc: 송금 한 건에 포함된 학생과 금액 [{student_id, amount}]
--  · 송금을 저장하면 그 학생들의 '미국 송금'(into_payouts remit)이 자동으로 완료
--  · into_split(): 학생별 분배(받은 캠프비 · 소개 수수료 · 인투유학 · 미국 송금) — 인투유학 담당자와 재정이 같이 봄
--  · into_split_set(): 소개 수수료·인투유학 금액과 지급 완료를 저장 (인투유학 담당자도 가능)

alter table aim.into_ledger add column if not exists alloc jsonb not null default '[]'::jsonb;

-- 1) 송금 묶음 → 학생별 '미국 송금' 기록 맞추기
create or replace function aim.into_remit_recalc(p_student uuid) returns void
language plpgsql security definer set search_path to 'aim' as $$
declare v_sum numeric; v_date date;
begin
  select coalesce(sum((a->>'amount')::numeric),0), max(l.date) into v_sum, v_date
    from aim.into_ledger l, jsonb_array_elements(l.alloc) a
   where l.kind = 'out' and (a->>'student_id')::uuid = p_student;
  if v_sum > 0 then
    insert into aim.into_payouts(student_id, kind, amount, status, paid_at, memo)
    values (p_student, 'remit', v_sum, '완료', v_date, '인투유학 장부 송금')
    on conflict (student_id, kind) do update
      set amount = excluded.amount, status = '완료', paid_at = excluded.paid_at, memo = '인투유학 장부 송금';
  else
    delete from aim.into_payouts where student_id = p_student and kind = 'remit' and memo = '인투유학 장부 송금';
  end if;
end $$;

create or replace function aim.into_ledger_alloc_sync() returns trigger
language plpgsql security definer set search_path to 'aim' as $$
declare v uuid;
begin
  for v in
    select distinct (a->>'student_id')::uuid from (
      select jsonb_array_elements(case when tg_op <> 'INSERT' and old.kind = 'out' then old.alloc else '[]'::jsonb end) a
      union all
      select jsonb_array_elements(case when tg_op <> 'DELETE' and new.kind = 'out' then new.alloc else '[]'::jsonb end)
    ) t where a ? 'student_id'
  loop
    perform aim.into_remit_recalc(v);
  end loop;
  return null;
end $$;
drop trigger if exists into_ledger_alloc_t on aim.into_ledger;
create trigger into_ledger_alloc_t after insert or update or delete on aim.into_ledger
  for each row execute function aim.into_ledger_alloc_sync();

-- 2) 학생별 분배 (into.js splitOf 와 같은 규칙)
create or replace function aim.into_split()
returns table(id uuid, name text, parent text, grade text, program text, stage text,
              received numeric, has_ref boolean, ref_name text, ref_fee numeric, ref_status text, ref_paid_at date,
              mk_fee numeric, mk_status text, mk_paid_at date,
              remit numeric, remitted numeric, remit_paid_at date)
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
         (c.rm).paid_at
    from c
   order by c.program nulls last, c.name;
$$;
grant execute on function aim.into_split() to authenticated;

-- 3) 소개 수수료 · 인투유학 금액 / 지급 완료 저장
create or replace function aim.into_split_set(p_student uuid, p_kind text, p_amount numeric, p_paid boolean)
returns void language plpgsql security definer set search_path to 'aim' as $$
declare s aim.into_students; v_c uuid; v_cs text;
begin
  if not aim.into_ledger_ok() then raise exception '권한이 없습니다.' using errcode = '42501'; end if;
  if p_amount is not null and p_amount < 0 then raise exception '금액을 확인해 주세요.' using errcode = '22023'; end if;
  select * into s from aim.into_students where id = p_student;
  if s.id is null then raise exception '학생을 찾을 수 없습니다.' using errcode = '22023'; end if;

  if p_kind = 'ref' then
    select id, status into v_c, v_cs from aim.into_commissions where student_id = p_student and status <> '제외' order by created_at limit 1;
    if v_c is null then select id, status into v_c, v_cs from aim.into_commissions where student_id = p_student order by created_at limit 1; end if;
    if v_c is null then
      insert into aim.into_commissions(student_id, partner_id, payee_name, net_amount, status, paid_at, memo)
      values (p_student, s.partner_id, case when s.partner_id is null then s.partner_note end, coalesce(p_amount,0),
              case when coalesce(p_amount,0) = 0 then '제외' when p_paid then '지급 완료' else '대기' end,
              case when p_paid and coalesce(p_amount,0) > 0 then current_date end,
              '분배·송금에서 입력 · ' || coalesce(s.program,''));
    else
      update aim.into_commissions set
        net_amount = coalesce(p_amount, net_amount),
        status = case when coalesce(p_amount, net_amount) = 0 then '제외' when p_paid then '지급 완료' else '대기' end,
        paid_at = case when p_paid and coalesce(p_amount, net_amount) > 0 then coalesce(paid_at, current_date) else null end
      where id = v_c;
    end if;
  elsif p_kind = 'mk' then
    insert into aim.into_payouts(student_id, kind, amount, status, paid_at)
    values (p_student, 'marketing', coalesce(p_amount,0), case when p_paid then '완료' else '예정' end, case when p_paid then current_date end)
    on conflict (student_id, kind) do update set
      amount = coalesce(p_amount, aim.into_payouts.amount),
      status = case when p_paid then '완료' else '예정' end,
      paid_at = case when p_paid then coalesce(aim.into_payouts.paid_at, current_date) else null end;
  else
    raise exception '알 수 없는 항목입니다.' using errcode = '22023';
  end if;
end $$;
grant execute on function aim.into_split_set(uuid, text, numeric, boolean) to authenticated;
