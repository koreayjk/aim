-- ============================================================
-- 38_external_revenue.sql — 외부 서비스 매출 연동 (IM 뉴스룸 구독료) (2026-11)
-- 상태: 적용됨 2026-11-30, MCP
--
-- [aim 프로젝트 (이 저장소)]
--   aim.external_revenue  : 외부 매출 (대표·PM만 읽기)
--   aim.ingest_tokens     : 보내는 쪽 비밀 키의 sha256 해시만 저장
--   aim.ingest_external(source, token, rows, full) : 키 확인 후 upsert (금액 0 이하 = 삭제, full = 전체 동기화)
--
-- [imcms 프로젝트 (IM 뉴스룸) — 같은 내용으로 적용됨]
--   vault 'aim_ingest_token'                : 비밀 키 (IM 뉴스룸 쪽 금고에만 존재)
--   private.aim_revenue_rows(payment_id)    : 결제 → 매출 행 (done: 금액-환불, 그 외 0, 테스트 모드 제외)
--   private.aim_push(rows, full)            : pg_net 으로 aim.ingest_external 호출
--   trigger aim_payment_sync on public.payments : 결제 생성·상태·금액·환불 변경 시 그 건만 즉시 전송
--   cron 'aim-revenue-full-sync' 매일 13:20 UTC : 전체 다시 맞추기
--   ※ 구독료만 연동. 광고 계약(ad_contracts)은 각 매체 수익이므로 제외.
-- ============================================================
create table if not exists aim.external_revenue (
  source text not null, ext_id text not null, paid_on date not null, amount numeric not null,
  gross numeric, refunded numeric not null default 0, currency text not null default 'KRW',
  client text, kind text, memo text, synced_at timestamptz not null default now(),
  primary key (source, ext_id)
);
alter table aim.external_revenue enable row level security;
create policy xr_read on aim.external_revenue for select to authenticated using (aim.is_finance());
revoke all on aim.external_revenue from anon, authenticated;
grant select on aim.external_revenue to authenticated;

create table if not exists aim.ingest_tokens (source text primary key, token_hash text not null, created_at timestamptz not null default now());
alter table aim.ingest_tokens enable row level security;
revoke all on aim.ingest_tokens from anon, authenticated;
-- insert into aim.ingest_tokens values ('imnewsroom', '<sha256 of vault secret>');  (적용됨)

-- aim.ingest_external(...) 본문은 MCP 마이그레이션 aim_38_external_revenue 참고 (security definer, anon 실행 허용 · 키로 보호)

-- [2026-11-30 추가 · imcms] 내부 체험용 매체 'IM 체험뉴스'(outlet d444b098-a94d-432e-96ae-2bf57555004a)는 매출에서 제외.
--   private.aim_revenue_rows() 에서 해당 매체 결제는 amount 0 으로 보내 aim 쪽에서 삭제되게 함.
