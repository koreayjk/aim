-- ============================================================
-- 46_into_forms.sql — 캠프 신청서 · ESTA 신청서를 홈페이지에서 직접 받기
-- 실행 위치: aim 프로젝트 (lnrugwschlcesaaertgc)
--
--  1) into_applications: 온라인으로 받은 신청서 원본 (캠프 신청 / ESTA)
--  2) into_students.apply_token: 학생별 개인 링크 (ESTA 링크에 붙여 자동 연결)
--  3) aim.into_open_programs(): 신청서에 보여 줄 모집 중 캠프 차수 (비로그인 허용)
--  4) aim.into_apply(kind, data, files, token, hp): 비로그인 제출 → 학생 자동 등록/연결
--       · 허니팟, IP당 시간당 6건 · 전체 시간당 80건 제한, 필수값·동의 확인
--       · 캠프 신청: 같은 이름+보호자 연락처 학생이 있으면 그 학생에 연결, 없으면 '상담 진행'으로 새로 등록
--       · ESTA: 개인 링크(token)로 학생 연결 → 출국 서류 ESTA '진행 중'으로
--  5) 여권 사진 전용 비공개 저장소 into-docs: 비로그인은 올리기만, 보기는 캠프 운영 이상만
--  6) 안내 조건 'ESTA 미제출일 때' 추가 + 'ESTA 신청서 작성 안내' 기본 문구
-- ============================================================

-- 1) 신청서 원본 ---------------------------------------------------------------
create table if not exists aim.into_applications (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('camp','esta')),
  student_id  uuid references aim.into_students(id) on delete set null,
  data        jsonb not null default '{}'::jsonb,
  files       jsonb not null default '[]'::jsonb,       -- [{path,name,size,type}]
  reviewed    boolean not null default false,
  client_ip   text,
  created_at  timestamptz not null default now()
);
create index if not exists into_applications_student_idx on aim.into_applications(student_id);
create index if not exists into_applications_ip_idx on aim.into_applications(client_ip, created_at);
alter table aim.into_applications enable row level security;
drop policy if exists iap_ops on aim.into_applications;
create policy iap_ops on aim.into_applications for all to authenticated using (aim.into_ops()) with check (aim.into_ops());
revoke all on aim.into_applications from anon;
grant select, update, delete on aim.into_applications to authenticated;

-- 2) 학생별 개인 링크 토큰 ------------------------------------------------------
alter table aim.into_students add column if not exists apply_token uuid not null default gen_random_uuid();
create unique index if not exists into_students_apply_token_key on aim.into_students(apply_token);

-- 3) 신청서에 보일 차수 ----------------------------------------------------------
create or replace function aim.into_open_programs()
returns table(title text, start_date date, end_date date, status text)
  language sql stable security definer set search_path = aim as $$
  select p.title, p.start_date, p.end_date, p.status from aim.into_programs p
   where p.kind = 'camp' and p.status not in ('진행 중','종료')
     and coalesce(p.start_date, current_date) >= current_date
   order by p.start_date nulls last, p.title;
$$;
grant execute on function aim.into_open_programs() to anon, authenticated;

-- 4) 제출 ---------------------------------------------------------------------
create or replace function aim.into_apply(p_kind text, p_data jsonb, p_files jsonb default '[]'::jsonb,
                                          p_token uuid default null, p_hp text default null)
returns jsonb language plpgsql security definer set search_path = aim as $$
declare
  ip text; iph text; n int; tot int;
  d jsonb := coalesce(p_data,'{}'::jsonb);
  f jsonb; sid uuid; tok uuid; progs text[]; prog text; nm text; gph text; own text; src text;
  st aim.into_students%rowtype; lg jsonb;
begin
  if coalesce(p_hp,'') <> '' then return jsonb_build_object('ok',true); end if;          -- 봇: 조용히 무시
  if p_kind not in ('camp','esta') then raise exception '잘못된 신청서입니다.' using errcode='22023'; end if;
  if length(d::text) > 40000 then raise exception '내용이 너무 깁니다.' using errcode='22001'; end if;
  -- 첨부: 비공개 저장소 apply/ · esta/ 경로만, 최대 6개
  f := coalesce((select jsonb_agg(e) from (
         select e from jsonb_array_elements(case when jsonb_typeof(p_files)='array' then p_files else '[]'::jsonb end) e
          where jsonb_typeof(e)='object' and (e->>'path' like 'apply/%' or e->>'path' like 'esta/%') limit 6) s), '[]'::jsonb);
  -- 속도 제한
  begin ip := btrim(split_part(coalesce((current_setting('request.headers', true))::json->>'x-forwarded-for',''), ',', 1));
  exception when others then ip := ''; end;
  iph := case when ip <> '' then md5(ip || 'into-salt-2026') end;
  if iph is not null then
    select count(*) into n from aim.into_applications where client_ip = iph and created_at > now() - interval '1 hour';
    if n >= 6 then raise exception '제출이 너무 많습니다. 잠시 후 다시 시도해 주세요.' using errcode='P0001'; end if;
  end if;
  select count(*) into tot from aim.into_applications where created_at > now() - interval '1 hour';
  if tot >= 80 then raise exception '신청이 많아 잠시 접수를 멈췄습니다. 잠시 후 다시 시도해 주세요.' using errcode='P0001'; end if;

  if p_kind = 'camp' then
    nm  := left(btrim(coalesce(d->>'name','')), 80);
    gph := regexp_replace(coalesce(d->>'guardian_phone',''), '\D', '', 'g');
    if nm = '' or gph = '' then raise exception '지원자 성명과 보호자 연락처는 꼭 적어 주세요.' using errcode='22023'; end if;
    if coalesce((d->>'consent')::boolean,false) is not true then raise exception '개인정보 수집·이용에 동의해 주셔야 신청할 수 있습니다.' using errcode='22023'; end if;
    if coalesce((d->>'refund_ack')::boolean,false) is not true then raise exception '취소·환불 규정을 확인해 주세요.' using errcode='22023'; end if;
    select array_agg(x) into progs from jsonb_array_elements_text(case when jsonb_typeof(d->'programs')='array' then d->'programs' else '[]'::jsonb end) x
      where x in (select title from aim.into_programs where kind='camp');
    if progs is null or array_length(progs,1) is null then raise exception '희망하는 캠프 차수를 골라 주세요.' using errcode='22023'; end if;
    prog := progs[1];
    -- 같은 학생이 이미 있으면 연결
    select * into st from aim.into_students
     where lower(btrim(name)) = lower(nm) and regexp_replace(coalesce(phone,''),'\D','','g') = gph
     order by created_at desc limit 1;
    lg := jsonb_build_object('at', now(), 'by', null, 'text',
            '📝 온라인 신청서 접수 · ' || array_to_string(progs, ' + ')
            || case when array_length(progs,1) > 1 then ' (연속 참가 — 두 번째 차수는 확인 후 따로 등록)' else '' end
            || case when coalesce(d->>'source','') <> '' then E'\n알게 된 경로: ' || left(d->>'source',200) else '' end);
    if st.id is not null then
      sid := st.id; tok := st.apply_token;
      update aim.into_students set log = coalesce(log,'[]'::jsonb) || jsonb_build_array(lg) where id = sid;
    else
      select coalesce((value->'owners'->>0), '본사 상담팀') into own from aim.into_config where key = 'options';
      src := left(btrim(coalesce(d->>'source','')), 200);
      insert into aim.into_students(name, grade, program, stage, parent, phone, channel, source, partner_note, owner, region, pay, next, next_date, log)
      values (nm, left(coalesce(d->>'school',''),60), prog, 'consult',
              left(btrim(coalesce(d->>'guardian_name','') || coalesce(' ('||nullif(d->>'guardian_relation','')||')','')),80),
              gph, '카카오톡', '기타', nullif(src,''), coalesce(own,'본사 상담팀'), 'KR', '미납',
              '온라인 신청서 확인 · 계약금 안내', current_date, jsonb_build_array(lg))
      returning id, apply_token into sid, tok;
    end if;
  else
    -- ESTA: 개인 링크로 학생 연결 (없으면 이름으로 찾아봄)
    if p_token is not null then select * into st from aim.into_students where apply_token = p_token; end if;
    if st.id is null and coalesce(d->>'student_name','') <> '' then
      select * into st from aim.into_students where lower(btrim(name)) = lower(btrim(d->>'student_name')) order by created_at desc limit 1;
    end if;
    if coalesce(d->>'surname_en','') = '' or coalesce(d->>'passport_no','') = '' then
      raise exception '영문 성명과 여권번호는 꼭 적어 주세요.' using errcode='22023'; end if;
    if st.id is not null then
      sid := st.id; tok := st.apply_token;
      update aim.into_students
         set docs = coalesce(docs,'{}'::jsonb) || case when coalesce(docs->>'esta','todo') in ('todo','') then '{"esta":"prog"}'::jsonb else '{}'::jsonb end,
             log  = coalesce(log,'[]'::jsonb) || jsonb_build_array(jsonb_build_object('at',now(),'by',null,'text','🛂 ESTA 신청서 온라인 접수'))
       where id = sid;
    end if;
  end if;

  insert into aim.into_applications(kind, student_id, data, files, client_ip) values (p_kind, sid, d, f, iph);
  return jsonb_build_object('ok', true, 'token', tok);
end $$;
revoke all on function aim.into_apply(text, jsonb, jsonb, uuid, text) from public;
grant execute on function aim.into_apply(text, jsonb, jsonb, uuid, text) to anon, authenticated;

-- 5) 여권 사진 비공개 저장소 -------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('into-docs','into-docs', false, 10485760,
        array['image/png','image/jpeg','image/webp','image/heic','image/heif','application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "into docs public upload" on storage.objects;
drop policy if exists "into docs ops read"      on storage.objects;
drop policy if exists "into docs ops delete"    on storage.objects;
create policy "into docs public upload" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'into-docs' and (storage.foldername(name))[1] in ('apply','esta'));
create policy "into docs ops read" on storage.objects for select to authenticated
  using (bucket_id = 'into-docs' and aim.into_ops());
create policy "into docs ops delete" on storage.objects for delete to authenticated
  using (bucket_id = 'into-docs' and aim.into_ops());

-- 6) 안내: ESTA 미제출 조건 + 기본 문구 -----------------------------------------------
alter table aim.into_notice_templates drop constraint if exists into_notice_templates_cond_check;
alter table aim.into_notice_templates add constraint into_notice_templates_cond_check
  check (cond in ('always','unpaid_deposit','unpaid_airfare','unpaid_balance','no_esta'));
insert into aim.into_notice_templates (program, title, anchor, offset_days, cond, sort, body)
select null, 'ESTA 신청서 작성 안내', 'start_date', -35, 'no_esta', 9,
  E'안녕하세요 {학부모}님, INTO 유학센터입니다.\n{학생} 학생의 미국 입국을 위한 ESTA(전자여행허가) 신청을 진행하려고 합니다.\n아래 링크에서 신청서를 작성해 주세요. (5분 정도 걸립니다)\n\n{ESTA링크}\n\n여권 사진면도 함께 올려 주시면 됩니다. 감사합니다.'
where not exists (select 1 from aim.into_notice_templates where title = 'ESTA 신청서 작성 안내');

notify pgrst, 'reload schema';
