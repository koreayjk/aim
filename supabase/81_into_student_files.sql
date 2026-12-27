-- ============================================================
-- 81_into_student_files.sql — 학생별 출국 서류 파일 (ESTA 승인서 · 항공권 · 여행자보험 증서)
--  · 직원(ops · finance)이 학생 카드에서 올리고, 언제든 다시 열어 보거나 내려받음
--  · 파일은 비공개 버킷 into-docs 의 files/<학생 id>/... 에 저장 (열 때마다 5분짜리 링크)
-- ============================================================
create table if not exists aim.into_files (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null references aim.into_students(id) on delete cascade,
  doc         text not null check (doc in ('esta','ticket','ins','other')),
  name        text not null default '',
  path        text not null unique,
  size        bigint,
  mime        text,
  note        text,
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now()
);
create index if not exists into_files_student on aim.into_files(student_id, doc);

alter table aim.into_files enable row level security;
drop policy if exists into_files_ops_all on aim.into_files;
create policy into_files_ops_all on aim.into_files for all to authenticated
  using (aim.into_ops()) with check (aim.into_ops());
grant select, insert, update, delete on aim.into_files to authenticated;
revoke all on aim.into_files from anon;

-- 직원은 files/ 폴더에 올릴 수 있음 (기존: 신청서용 apply/ · esta/ 만 공개 업로드)
drop policy if exists "into docs ops upload" on storage.objects;
create policy "into docs ops upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'into-docs' and (storage.foldername(name))[1] = 'files' and aim.into_ops());
