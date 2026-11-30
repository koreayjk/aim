-- ============================================================
-- 33_workflow.sql — 워크플로우 확장 (2026-11)
-- 실행 위치: aim 프로젝트 SQL Editor  (상태: 적용됨 2026-11-30, MCP)
--
--  1) 유지보수·호스팅·도메인 계약 테이블 (갱신일·도메인 만료 관리)
--  2) 의뢰 첨부파일 저장소(Storage 버킷 request-files, 비공개)
--     - 공개 의뢰서: req/ 폴더에 업로드만 가능 (읽기 불가)
--     - 승인 직원: 읽기·업로드, 삭제는 대표만
--  3) 고객용 진행상황 조회 함수 public_status(token)
-- ============================================================

-- 1) 계약 ----------------------------------------------------
create table if not exists aim.contracts (
  id            bigint generated always as identity primary key,
  request_id    bigint references aim.requests(id) on delete set null,
  dba           text not null default '@IM',
  org_name      text not null,
  kind          text not null default '유지보수',   -- 유지보수 | 호스팅 | 도메인 | 기타
  fee           numeric,
  currency      text not null default 'KRW',
  cycle         text not null default '연',         -- 월 | 연 | 1회
  start_date    date,
  renew_date    date,
  domain        text,
  domain_expiry date,
  auto_renew    boolean not null default false,
  active        boolean not null default true,
  notes         text,
  created_at    timestamptz not null default now()
);
alter table aim.contracts enable row level security;
drop policy if exists ct_read   on aim.contracts;
drop policy if exists ct_insert on aim.contracts;
drop policy if exists ct_update on aim.contracts;
drop policy if exists ct_delete on aim.contracts;
create policy ct_read   on aim.contracts for select to authenticated using (aim.is_approved());
create policy ct_insert on aim.contracts for insert to authenticated with check (aim.is_approved());
create policy ct_update on aim.contracts for update to authenticated using (aim.is_approved()) with check (aim.is_approved());
create policy ct_delete on aim.contracts for delete to authenticated using (aim.is_owner());
revoke all on aim.contracts from anon;
grant select, insert, update, delete on aim.contracts to authenticated;

-- 2) 첨부파일 버킷 -------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('request-files', 'request-files', false, 10485760, array[
  'image/png','image/jpeg','image/webp','image/gif','image/svg+xml','image/heic',
  'application/pdf','application/zip','application/x-zip-compressed',
  'application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint','application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/x-hwp','application/haansofthwp','application/vnd.hancom.hwp','application/octet-stream',
  'text/plain','text/plain;charset=UTF-8'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists rf_public_upload on storage.objects;
drop policy if exists rf_staff_upload  on storage.objects;
drop policy if exists rf_staff_read    on storage.objects;
drop policy if exists rf_owner_delete  on storage.objects;
create policy rf_public_upload on storage.objects for insert to anon
  with check (bucket_id = 'request-files' and (storage.foldername(name))[1] = 'req');
create policy rf_staff_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'request-files' and ((storage.foldername(name))[1] = 'req' or aim.is_approved()));
create policy rf_staff_read on storage.objects for select to authenticated
  using (bucket_id = 'request-files' and aim.is_approved());
create policy rf_owner_delete on storage.objects for delete to authenticated
  using (bucket_id = 'request-files' and aim.is_owner());

-- 3) 고객용 진행상황 -----------------------------------------
create or replace function aim.public_status(p_token uuid)
returns json language sql security definer stable set search_path = aim as $$
  select json_build_object(
    'org_name',     r.org_name,
    'request_type', coalesce(r.request_type,'홈페이지'),
    'status',       coalesce(r.status,'접수·견적'),
    'stage_due',    coalesce(r.stage_due,'{}'::jsonb),
    'site_url',     r.site_url,
    'created_at',   r.created_at,
    'done_at',      r.done_at,
    'dba',          r.dba,
    'hold_reason',  case when r.status in ('보류','취소') then r.hold_reason end,
    'tasks_total',  (select count(*) from jsonb_array_elements(coalesce(r.checklist,'[]'::jsonb))),
    'tasks_done',   (select count(*) from jsonb_array_elements(coalesce(r.checklist,'[]'::jsonb)) e
                      where e->>'s' = '끝' or e->>'d' = 'true'))
  from aim.requests r
  where r.public_token = p_token and r.deleted_at is null;
$$;
revoke execute on function aim.public_status(uuid) from public;
grant  execute on function aim.public_status(uuid) to anon, authenticated;

notify pgrst, 'reload schema';
