-- ============================================================
-- 45_into_flow.sql — 캠프 진행 자동화: 결제 항목 · 분배/송금 · 안내 일정
-- 상태: ⏸ 작성만 됨 · 아직 적용 전 (대표 승인 후 적용)
-- 실행 위치: aim 프로젝트 (lnrugwschlcesaaertgc)
--
--  1) 차수(into_programs)에 금액·마감 설정
--       계약금 · 소개 수수료 · 인투마케팅 · 계약금 환불 마감일 · 항공비 마감일 · 잔금 마감일
--  2) 청구·입금(into_payments)에 항목(item): 캠프비 · 계약금 · 항공비 · 잔금 · 기타
--  3) 분배·송금(into_payouts): 인투마케팅 · 미국 송금  (소개 수수료는 기존 into_commissions)
--  4) 안내 문구(into_notice_templates) + 보낸 기록(into_notice_log) — 공지완료 체크
--  5) 납부 요약 함수(into_pay_summary): 운영 담당도 "누가 무엇을 냈는지"만 볼 수 있게
--  권한: 금액 원장·분배는 재정(finance)+대표만 / 안내 일정은 캠프 운영 이상
-- ============================================================

-- 1) 차수 설정 --------------------------------------------------------------
alter table aim.into_programs
  add column if not exists deposit_amount numeric,   -- 계약금 (예: 1,000,000)
  add column if not exists referral_fee   numeric,   -- 소개 수수료 (학원·소개자, 예: 1,000,000)
  add column if not exists marketing_fee  numeric,   -- 인투마케팅 (예: 500,000)
  add column if not exists refund_cutoff  date,      -- 이날부터 계약금 환불 불가
  add column if not exists airfare_due    date,      -- 항공비 납부 마감
  add column if not exists balance_due    date;      -- 잔금 납부 마감

-- 2) 청구·입금 항목 ------------------------------------------------------------
alter table aim.into_payments add column if not exists item text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'into_payments_item_chk') then
    alter table aim.into_payments add constraint into_payments_item_chk
      check (item is null or item in ('캠프비','계약금','항공비','잔금','기타'));
  end if;
end $$;

-- 3) 분배·송금 ---------------------------------------------------------------
create table if not exists aim.into_payouts (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null references aim.into_students(id) on delete cascade,
  kind        text not null check (kind in ('marketing','remit')),   -- 인투마케팅 / 미국 송금
  amount      numeric not null check (amount >= 0),
  currency    text not null default 'KRW' check (currency in ('KRW','USD')),
  status      text not null default '예정' check (status in ('예정','완료')),
  paid_at     date,
  memo        text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (student_id, kind)
);
drop trigger if exists into_payouts_touch on aim.into_payouts;
create trigger into_payouts_touch before update on aim.into_payouts for each row execute function aim.into_touch();
alter table aim.into_payouts enable row level security;
drop policy if exists ipo_fin on aim.into_payouts;
create policy ipo_fin on aim.into_payouts for all to authenticated using (aim.into_fin()) with check (aim.into_fin());
revoke all on aim.into_payouts from anon;
grant select, insert, update, delete on aim.into_payouts to authenticated;

-- 4) 안내 일정 ---------------------------------------------------------------
create table if not exists aim.into_notice_templates (
  id          uuid primary key default gen_random_uuid(),
  program     text,                       -- 비우면 모든 캠프 차수에 적용
  title       text not null check (length(title) between 1 and 120),
  anchor      text not null default 'start_date'
              check (anchor in ('signup','refund_cutoff','airfare_due','balance_due','start_date','end_date')),
  offset_days int  not null default 0,    -- 음수 = 기준일 며칠 전, 양수 = 며칠 후
  cond        text not null default 'always'
              check (cond in ('always','unpaid_deposit','unpaid_airfare','unpaid_balance')),
  body        text not null default '',
  active      boolean not null default true,
  sort        int  not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create table if not exists aim.into_notice_log (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null references aim.into_students(id) on delete cascade,
  template_id uuid not null references aim.into_notice_templates(id) on delete cascade,
  sent_at     timestamptz not null default now(),
  sent_by     uuid default auth.uid(),
  unique (student_id, template_id)
);
drop trigger if exists into_notice_templates_touch on aim.into_notice_templates;
create trigger into_notice_templates_touch before update on aim.into_notice_templates for each row execute function aim.into_touch();
alter table aim.into_notice_templates enable row level security;
alter table aim.into_notice_log       enable row level security;
drop policy if exists int_ops on aim.into_notice_templates;
drop policy if exists inl_ops on aim.into_notice_log;
create policy int_ops on aim.into_notice_templates for all to authenticated using (aim.into_ops()) with check (aim.into_ops());
create policy inl_ops on aim.into_notice_log       for all to authenticated using (aim.into_ops()) with check (aim.into_ops());
revoke all on aim.into_notice_templates, aim.into_notice_log from anon;
grant select, insert, update, delete on aim.into_notice_templates, aim.into_notice_log to authenticated;

-- 기본 안내 문구 (모든 캠프 공통 · 관리자 화면에서 고쳐 쓰기)
insert into aim.into_notice_templates (program, title, anchor, offset_days, cond, sort, body)
select null, v.title, v.anchor, v.off, v.cond, v.sort, v.body from (values
 ('신청 감사 · 계약금 안내', 'signup', 0, 'unpaid_deposit', 1,
  E'안녕하세요 {학부모}님, INTO 유학센터입니다.\n{학생} 학생의 [{프로그램}] 신청 감사드립니다.\n\n등록 확정을 위해 계약금 {계약금}을 입금 부탁드립니다.\n· 입금 계좌: (계좌 정보를 적어 주세요)\n· 계약금 환불 가능 기한: {환불마감일}까지\n\n궁금하신 점은 언제든 편하게 말씀해 주세요. 감사합니다.'),
 ('계약금 환불 마감 안내', 'refund_cutoff', -3, 'always', 2,
  E'안녕하세요 {학부모}님, INTO 유학센터입니다.\n[{프로그램}] 계약금 환불 가능 기한이 {환불마감일}까지입니다.\n이후에는 계약금 환불이 어려운 점 안내드립니다.\n\n참가 여부에 변동이 있으시면 기한 전에 꼭 연락 부탁드립니다.'),
 ('항공비 납부 안내', 'airfare_due', -7, 'unpaid_airfare', 3,
  E'안녕하세요 {학부모}님, INTO 유학센터입니다.\n{학생} 학생의 항공권 발권을 위해 항공비 {항공비}를 {항공비마감일}까지 입금 부탁드립니다.\n(항공비는 캠프비와 별도입니다.)\n· 입금 계좌: (계좌 정보를 적어 주세요)\n\n감사합니다.'),
 ('항공비 마감일 확인', 'airfare_due', 0, 'unpaid_airfare', 4,
  E'안녕하세요 {학부모}님, 오늘({항공비마감일})이 {학생} 학생 항공비 납부 마감일입니다.\n입금 확인이 아직 되지 않아 연락드립니다. 확인 부탁드립니다. 감사합니다.'),
 ('잔금 납부 안내', 'balance_due', -7, 'unpaid_balance', 5,
  E'안녕하세요 {학부모}님, INTO 유학센터입니다.\n[{프로그램}] 잔금 {잔금}을 {잔금마감일}까지 입금 부탁드립니다.\n· 입금 계좌: (계좌 정보를 적어 주세요)\n\n감사합니다.'),
 ('잔금 마감일 확인', 'balance_due', 0, 'unpaid_balance', 6,
  E'안녕하세요 {학부모}님, 오늘({잔금마감일})이 [{프로그램}] 잔금 납부 마감일입니다.\n아직 입금 확인이 되지 않아 연락드립니다. 확인 부탁드립니다. 감사합니다.'),
 ('출국 준비 · OT 안내', 'start_date', -14, 'always', 7,
  E'안녕하세요 {학부모}님, INTO 유학센터입니다.\n[{프로그램}] 출발({출발일})이 2주 앞으로 다가왔습니다.\n출국 준비물과 오리엔테이션 일정을 안내드립니다.\n(준비물 · OT 일정을 적어 주세요)'),
 ('출국 전날 최종 안내', 'start_date', -1, 'always', 8,
  E'안녕하세요 {학부모}님, 내일({출발일}) {학생} 학생이 출발합니다.\n여권 · 항공권 · 준비물을 다시 한 번 확인 부탁드립니다.\n공항 미팅 장소와 시간: (적어 주세요)\n좋은 여정 되도록 끝까지 함께하겠습니다.')
) as v(title, anchor, off, cond, sort, body)
where not exists (select 1 from aim.into_notice_templates);

-- 5) 납부 요약 (운영 담당용: 금액 원장 없이 "누가 무엇을 냈는지"만) ---------------
create or replace function aim.into_pay_summary()
returns table(student_id uuid, camp_charged numeric, camp_paid numeric, deposit_paid numeric,
              airfare_charged numeric, airfare_paid numeric, refunded numeric)
  language sql stable security definer set search_path = aim as $$
  select p.student_id,
    coalesce(sum(p.amount) filter (where p.kind='charge'  and coalesce(p.item,'캠프비') <> '항공비'),0),
    coalesce(sum(p.amount) filter (where p.kind='receipt' and coalesce(p.item,'') in ('캠프비','계약금','잔금','')),0),
    coalesce(sum(p.amount) filter (where p.kind='receipt' and p.item='계약금'),0),
    coalesce(sum(p.amount) filter (where p.kind='charge'  and p.item='항공비'),0),
    coalesce(sum(p.amount) filter (where p.kind='receipt' and p.item='항공비'),0),
    coalesce(sum(p.amount) filter (where p.kind='refund'),0)
  from aim.into_payments p
  where aim.into_ops()
  group by p.student_id;
$$;
revoke all on function aim.into_pay_summary() from public, anon;
grant execute on function aim.into_pay_summary() to authenticated;

notify pgrst, 'reload schema';
