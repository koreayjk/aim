-- 71: 취소 대체 처리
--  · kind 'refund' : 인투유학 통장에서 학생에게 돌려준 돈 (통장 출금) → 학생 결제에 '환불'로 자동 기록
--  · kind 'swap'   : 취소한 학생(A)이 이미 미국에 보낸 몫을 다른 학생(B·C)에게 옮긴 기록 (통장 돈은 안 움직임)
--                    실제 옮기기는 미국 송금 줄(out)의 alloc 을 바꿔서 하고, 여기엔 내역서용 기록과 되돌리기용 정보(meta)를 남김
--  · alloc 의 student_id 가 null 인 항목 = 미국에 미리 가 있지만 아직 주인이 없는 돈(미배정)

alter table aim.into_ledger drop constraint if exists into_ledger_kind_check;
alter table aim.into_ledger add constraint into_ledger_kind_check check (kind in ('in','out','refund','swap'));
alter table aim.into_ledger add column if not exists meta jsonb not null default '{}'::jsonb;

create or replace function aim.into_ledger_sync() returns trigger language plpgsql security definer set search_path to 'aim' as $$
declare v_pay uuid;
begin
  if tg_op = 'DELETE' then
    if old.payment_id is not null then
      delete from aim.into_payments where id = old.payment_id and (memo like '인투유학 입금%' or memo like '인투유학 환불%');
    end if;
    return old;
  end if;
  new.updated_at := now();
  if new.kind = 'out' then new.student_id := null; new.payment_id := null; return new; end if;
  if new.kind = 'swap' then new.payment_id := null; return new; end if;

  -- 학생이 바뀌었거나, 빠졌거나, '결제에 기록'을 껐으면 예전 연결 정리
  if tg_op = 'UPDATE' and old.payment_id is not null
     and (new.student_id is distinct from old.student_id or not new.pay_sync or new.kind is distinct from old.kind) then
    delete from aim.into_payments where id = old.payment_id and (memo like '인투유학 입금%' or memo like '인투유학 환불%');
    new.payment_id := null;
  end if;
  if new.student_id is null or not new.pay_sync then new.payment_id := null; return new; end if;

  if new.payment_id is not null then
    update aim.into_payments set amount = new.amount, paid_at = new.date,
           item = case when new.kind = 'in' then coalesce(new.item, item) else item end,
           label = case when new.kind = 'in' then coalesce(new.item, label) else label end
     where id = new.payment_id;
    return new;
  end if;

  if new.kind = 'refund' then
    insert into aim.into_payments(student_id, kind, item, label, amount, paid_at, currency, memo, created_by)
    values (new.student_id, 'refund', '캠프비', '환불', new.amount, new.date, 'KRW',
            '인투유학 환불' || coalesce(' · ' || nullif(new.memo,''), ''), auth.uid())
    returning id into v_pay;
    new.payment_id := v_pay;
    return new;
  end if;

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
