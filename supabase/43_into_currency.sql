-- ============================================================
-- 43_into_currency.sql — 캠프 정산 달러(USD) 지원
-- 상태: 적용됨 2026-11-30, MCP (대표 승인 후)
-- 실행 위치: aim 프로젝트 (lnrugwschlcesaaertgc)
--
--  · 청구·입금·환불(into_payments)과 지출(into_expenses)에 통화 칸 추가 (기본 KRW)
--  · 기존 기록은 모두 KRW 로 유지
--  · 파트너 커미션(into_commissions)은 한국 원천세 3.3% 기준이라 원화만 유지
--  · 화면은 원화·달러를 따로 합산 (환율 환산 없음)
-- ============================================================
alter table aim.into_payments add column if not exists currency text not null default 'KRW';
alter table aim.into_expenses add column if not exists currency text not null default 'KRW';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'into_payments_currency_chk') then
    alter table aim.into_payments add constraint into_payments_currency_chk check (currency in ('KRW','USD'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'into_expenses_currency_chk') then
    alter table aim.into_expenses add constraint into_expenses_currency_chk check (currency in ('KRW','USD'));
  end if;
end $$;
notify pgrst, 'reload schema';
