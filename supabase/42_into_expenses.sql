-- ============================================================
-- 42_into_expenses.sql — 캠프(INTO) 지출 기록
-- 상태: ⏸ 작성만 됨 · 아직 적용 전 (대표 승인 후 적용)
-- 실행 위치: aim 프로젝트 (lnrugwschlcesaaertgc)
--
--  · 41_into_more 의 정산(입금·미수·커미션)에 "지출"을 더해 프로그램별 순이익을 계산
--  · 권한: 재정(finance) + 대표만 (aim.into_fin(), 41_into_more 와 동일)
--  · 파트너 커미션은 into_commissions 에 있으므로 여기 넣지 않음 (이중 계산 방지)
-- ============================================================
create table if not exists aim.into_expenses (
  id          uuid primary key default gen_random_uuid(),
  program     text,                -- 학생의 program 과 같은 이름. 비우면 공통 비용
  student_id  uuid references aim.into_students(id) on delete set null,
  category    text not null check (category in ('학교·프로그램비','항공','숙소','현지 운영·식비','보험','인솔·인건비','마케팅·홍보','세미나 대관','기타')),
  amount      numeric not null check (amount > 0),   -- 원(KRW)
  paid_at     date not null default current_date,
  vendor      text,
  memo        text,
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists into_expenses_program_idx on aim.into_expenses(program);

drop trigger if exists into_expenses_touch on aim.into_expenses;
create trigger into_expenses_touch before update on aim.into_expenses for each row execute function aim.into_touch();

alter table aim.into_expenses enable row level security;
drop policy if exists iex_fin on aim.into_expenses;
create policy iex_fin on aim.into_expenses for all to authenticated using (aim.into_fin()) with check (aim.into_fin());
revoke all on aim.into_expenses from anon;
grant select, insert, update, delete on aim.into_expenses to authenticated;

notify pgrst, 'reload schema';
