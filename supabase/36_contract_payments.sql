-- ============================================================
-- 36_contract_payments.sql — 유지보수 계약 입금 기록 (2026-11)
-- 상태: 적용됨 2026-11-30, MCP
-- 매출 현황 대시보드에서 "유지보수 누적 매출"을 계산하기 위한 입금 이력
-- ============================================================
alter table aim.contracts add column if not exists payments jsonb not null default '[]'::jsonb;  -- [{date, amt, cur, note, who}]

create or replace function aim.contract_add_payment(p_id bigint, p_pay jsonb)
returns jsonb language sql set search_path = aim as $$
  update aim.contracts set payments = coalesce(payments,'[]'::jsonb) || jsonb_build_array(p_pay)
   where id = p_id returning payments;
$$;
revoke execute on function aim.contract_add_payment(bigint,jsonb) from public, anon;
grant execute on function aim.contract_add_payment(bigint,jsonb) to authenticated;
notify pgrst, 'reload schema';
