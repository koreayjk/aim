-- ============================================================
-- 47_into_profile_purge.sql — 신청서 내용 학생 정보 자동 입력 + 여권 사본 자동 파기
-- 실행 위치: aim 프로젝트 (lnrugwschlcesaaertgc)
--
--  1) into_students.profile: 영문 이름·성별·생년월일·주소·학생 연락처·보호자 영문 성함·이메일·여권 만료일
--     캠프/ESTA 신청서가 들어오면 자동으로 채움 (직원이 이미 적은 값은 덮어쓰지 않음)
--     학부모(성함·관계)·연락처·학년도 비어 있으면 채움. 여권 사진이 오면 출국 서류 '여권 확인'을 '진행 중'으로
--  2) 여권 사본 자동 파기 — 매일 1회 (into-purge 함수가 저장소에서 파일 삭제)
--       · 학생의 캠프 종료일이 지나면 그 학생 신청서의 여권 파일 삭제
--       · 학생에 연결되지 않은 신청서는 접수 90일 후, 차수를 못 찾는 경우 접수 400일 후
--     신청서 원본(글자 내용)은 동의서대로 캠프 종료 1년 후 삭제
-- ============================================================

-- 1) 학생 기본 정보 ---------------------------------------------------------------
alter table aim.into_students add column if not exists profile jsonb not null default '{}'::jsonb;

create or replace function aim.into_profile_from(p_kind text, d jsonb) returns jsonb
  language sql immutable set search_path = aim as $$
  select jsonb_strip_nulls(case when p_kind = 'camp' then jsonb_build_object(
      'name_en',          nullif(upper(btrim(d->>'name_en')),''),
      'sex',              nullif(d->>'sex',''),
      'birth',            nullif(d->>'birth',''),
      'student_phone',    nullif(regexp_replace(coalesce(d->>'phone',''),'\D','','g'),''),
      'addr_ko',          nullif(btrim(d->>'addr_ko'),''),
      'addr_en',          nullif(btrim(d->>'addr_en'),''),
      'guardian_name_en', nullif(upper(btrim(d->>'guardian_name_en')),''))
    else jsonb_build_object(
      'name_en',          nullif(upper(btrim(coalesce(d->>'surname_en','') || ' ' || coalesce(d->>'given_en',''))),''),
      'sex',              nullif(d->>'sex',''),
      'birth',            nullif(d->>'birth',''),
      'email',            nullif(btrim(d->>'email'),''),
      'addr_en',          nullif(btrim(concat_ws(', ', nullif(d->>'addr_en',''), nullif(d->>'city_en',''), nullif(d->>'state_en',''))),''),
      'passport_expiry',  nullif(d->>'passport_expiry',''))
    end);
$$;

-- 신청서 1건을 학생에 반영 (빈 칸만 채움)
create or replace function aim.into_apply_fill(p_student uuid, p_kind text, d jsonb, p_has_files boolean) returns void
  language plpgsql security definer set search_path = aim as $$
declare par text;
begin
  par := case when p_kind = 'camp' then
           nullif(btrim(coalesce(d->>'guardian_name','') || coalesce(' ('||nullif(d->>'guardian_relation','')||')','')),'') end;
  update aim.into_students s set
    profile = aim.into_profile_from(p_kind, d) || coalesce(s.profile,'{}'::jsonb),
    parent  = coalesce(nullif(s.parent,''), left(par,80)),
    phone   = coalesce(nullif(s.phone,''), nullif(regexp_replace(coalesce(d->>'guardian_phone',''),'\D','','g'),'')),
    grade   = coalesce(nullif(s.grade,''), nullif(left(d->>'school',60),'')),
    docs    = coalesce(s.docs,'{}'::jsonb)
              || case when p_has_files and coalesce(s.docs->>'passport','todo') in ('todo','') then '{"passport":"prog"}'::jsonb else '{}'::jsonb end
  where s.id = p_student;
end $$;
revoke all on function aim.into_apply_fill(uuid, text, jsonb, boolean) from public, anon, authenticated;

-- 신청서가 학생에 연결될 때마다(제출·직원이 연결) 자동 반영
create or replace function aim.into_app_fill_trg() returns trigger
  language plpgsql security definer set search_path = aim as $$
begin
  if new.student_id is not null and (tg_op = 'INSERT' or old.student_id is distinct from new.student_id) then
    perform aim.into_apply_fill(new.student_id, new.kind, new.data, jsonb_array_length(coalesce(new.files,'[]'::jsonb)) > 0);
  end if;
  return new;
end $$;
revoke all on function aim.into_app_fill_trg() from public, anon, authenticated;
drop trigger if exists into_app_fill on aim.into_applications;
create trigger into_app_fill after insert or update of student_id on aim.into_applications
  for each row execute function aim.into_app_fill_trg();

-- 이미 들어온 신청서도 반영
select aim.into_apply_fill(a.student_id, a.kind, a.data, jsonb_array_length(a.files) > 0)
  from aim.into_applications a where a.student_id is not null order by a.created_at;

-- 2) 여권 사본 자동 파기 -----------------------------------------------------------
create or replace function aim.into_purge_due()
returns table(id uuid, paths text[], reason text)
  language sql stable security definer set search_path = aim as $$
  select a.id,
         array(select f->>'path' from jsonb_array_elements(a.files) f where coalesce(f->>'path','') <> ''),
         case when p.end_date is not null then '캠프 종료(' || to_char(p.end_date,'YYYY-MM-DD') || ')'
              when a.student_id is null then '학생 미연결 90일'
              else '접수 400일' end
    from aim.into_applications a
    left join aim.into_students s on s.id = a.student_id
    left join lateral (select max(pg.end_date) end_date from aim.into_programs pg where pg.title = s.program) p on true
   where jsonb_array_length(a.files) > 0
     and (   (p.end_date is not null and p.end_date < current_date)
          or (a.student_id is null and a.created_at < now() - interval '90 days')
          or (p.end_date is null and a.created_at < now() - interval '400 days'));
$$;

create or replace function aim.into_purge_mark(p_id uuid, p_reason text) returns void
  language plpgsql security definer set search_path = aim as $$
declare sid uuid; n int;
begin
  update aim.into_applications set files = '[]'::jsonb,
         data = data || jsonb_build_object('files_purged_at', now(), 'files_purged_reason', p_reason)
   where id = p_id and jsonb_array_length(files) > 0
  returning student_id, 1 into sid, n;
  if n = 1 and sid is not null then
    update aim.into_students set log = coalesce(log,'[]'::jsonb) || jsonb_build_array(jsonb_build_object(
      'at', now(), 'by', null, 'text', '🗑 여권 사본 자동 파기 · ' || coalesce(p_reason,'')))
     where id = sid;
  end if;
end $$;

-- 캠프 종료 1년 지난 신청서 원본 삭제 (파일은 위에서 이미 삭제됨)
create or replace function aim.into_purge_old_apps() returns int
  language plpgsql security definer set search_path = aim as $$
declare n int;
begin
  delete from aim.into_applications a
   where jsonb_array_length(a.files) = 0
     and (   exists (select 1 from aim.into_students s join aim.into_programs pg on pg.title = s.program
                      where s.id = a.student_id and pg.end_date < current_date - interval '1 year')
          or a.created_at < now() - interval '2 years');
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function aim.into_purge_due()            from public, anon, authenticated;
revoke all on function aim.into_purge_mark(uuid, text) from public, anon, authenticated;
revoke all on function aim.into_purge_old_apps()       from public, anon, authenticated;
grant execute on function aim.into_purge_due()            to service_role;
grant execute on function aim.into_purge_mark(uuid, text) to service_role;

do $$ begin
  perform cron.unschedule(jobid) from cron.job where jobname in ('into-purge-files','into-purge-apps');
end $$;
-- 매일 한국시간 새벽 3:17 (UTC 18:17)
select cron.schedule('into-purge-files', '17 18 * * *', $c$
  select net.http_post(
    url     := 'https://lnrugwschlcesaaertgc.supabase.co/functions/v1/into-purge',
    body    := '{}'::jsonb,
    headers := '{"Content-Type":"application/json","Authorization":"Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxucnVnd3NjaGxjZXNhYWVydGdjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA0ODczNzgsImV4cCI6MjA5NjA2MzM3OH0.JTpEUF2TO2NcuS1ak04hqd2IYfZ2bYn40L3EaLIwVGw"}'::jsonb,
    timeout_milliseconds := 30000);
$c$);
select cron.schedule('into-purge-apps', '27 18 * * *', $c$ select aim.into_purge_old_apps(); $c$);

notify pgrst, 'reload schema';
