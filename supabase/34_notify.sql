-- ============================================================
-- 34_notify.sql — 자동 알림 (2026-11)
-- 실행 위치: aim 프로젝트 SQL Editor  (상태: 적용됨 2026-11-30, MCP)
--
--  1) notify_log: 이메일 중복 발송 방지 기록
--  2) 새 공개 의뢰 → Edge Function(aim-notify) 호출 → 이메일
--  3) 매일 아침(텍사스 07:05) 마감 지남 프로젝트에 시스템 코멘트 자동 기록
--     (기존: 대표가 관리자 페이지를 열 때만 기록 → 이제 서버가 매일)
--  4) 매일 아침(텍사스 07:10) 요약 이메일
--  ※ 이메일은 Edge Function 비밀값 RESEND_API_KEY 를 넣어야 실제로 발송됩니다.
-- ============================================================
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

create table if not exists aim.notify_log (
  kind    text not null,
  ref     text not null,
  sent_at timestamptz not null default now(),
  primary key (kind, ref)
);
alter table aim.notify_log enable row level security;   -- 정책 없음 = 서비스 키만 접근
revoke all on aim.notify_log from anon, authenticated;

-- 2) 새 의뢰 알림 -------------------------------------------
create or replace function aim.notify_new_request()
returns trigger language plpgsql security definer set search_path = aim, extensions as $$
begin
  perform net.http_post(
    url     := 'https://lnrugwschlcesaaertgc.supabase.co/functions/v1/aim-notify',
    body    := jsonb_build_object('type','new','id',new.id),
    headers := jsonb_build_object(
      'Content-Type','application/json',
      'Authorization','Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxucnVnd3NjaGxjZXNhYWVydGdjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA0ODczNzgsImV4cCI6MjA5NjA2MzM3OH0.JTpEUF2TO2NcuS1ak04hqd2IYfZ2bYn40L3EaLIwVGw'),
    timeout_milliseconds := 8000);
  return new;
exception when others then
  return new;   -- 알림 실패가 의뢰 접수를 막지 않도록
end $$;
revoke execute on function aim.notify_new_request() from public, anon, authenticated;
drop trigger if exists req_notify_new on aim.requests;
create trigger req_notify_new after insert on aim.requests
  for each row when (new.source = 'web' and new.deleted_at is null)
  execute function aim.notify_new_request();

-- 3) 마감 지남 시스템 코멘트 (매일) ----------------------------
create or replace function aim.cron_overdue()
returns integer language plpgsql security definer set search_path = aim as $$
declare d date := (now() at time zone 'America/Chicago')::date; n integer;
begin
  update aim.requests r
     set comments = coalesce(r.comments,'[]'::jsonb) || jsonb_build_array(jsonb_build_object(
           'who','시스템','sys',true,'at',now(),
           'text','⚠️ 마감기한('||x.due||')이 지났습니다 ('||(d - x.due::date)||'일 지남). 상태를 업데이트하거나 마감일을 조정해 주세요.'))
    from (select id, coalesce(stage_due->>coalesce(status,'접수·견적'), due_date::text) as due from aim.requests) x
   where x.id = r.id
     and r.deleted_at is null
     and coalesce(r.status,'') not in ('완료','취소','보류')
     and x.due ~ '^\d{4}-\d{2}-\d{2}$'
     and x.due::date < d
     and not exists (select 1 from jsonb_array_elements(coalesce(r.comments,'[]'::jsonb)) c
                      where c->>'sys' = 'true' and position('마감기한('||x.due||')' in coalesce(c->>'text','')) > 0);
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function aim.cron_overdue() from public, anon, authenticated;

-- 4) 일정 등록 (UTC 기준: 13:05 / 13:10 = 텍사스 07:05 / 07:10, 서머타임엔 08:05 / 08:10)
do $$
begin
  perform cron.unschedule(jobid) from cron.job where jobname in ('aim-overdue-comments','aim-daily-digest');
end $$;
select cron.schedule('aim-overdue-comments', '5 13 * * *', $c$ select aim.cron_overdue(); $c$);
select cron.schedule('aim-daily-digest', '10 13 * * *', $c$
  select net.http_post(
    url     := 'https://lnrugwschlcesaaertgc.supabase.co/functions/v1/aim-notify',
    body    := '{"type":"daily"}'::jsonb,
    headers := '{"Content-Type":"application/json","Authorization":"Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxucnVnd3NjaGxjZXNhYWVydGdjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA0ODczNzgsImV4cCI6MjA5NjA2MzM3OH0.JTpEUF2TO2NcuS1ak04hqd2IYfZ2bYn40L3EaLIwVGw"}'::jsonb,
    timeout_milliseconds := 20000);
$c$);
