-- ============================================================
-- 49_into_agency_prefill.sql — 캠프 신청서에 출국 대행 선택 합치기 + ESTA 신청서 자동 채움
--  1) 캠프 신청서의 대행 선택(항공권·ESTA·여행자보험)을 학생 정보(agency)에 자동 반영
--     ESTA 신청서가 들어오면 ESTA 대행도 켬
--  2) aim.into_esta_prefill(token): 학생 개인 링크로 ESTA 신청서를 열면
--     캠프 신청서·여권 판독 결과로 이름·여권번호·생년월일 등을 미리 채움 (비로그인, 토큰 필요)
-- ============================================================

create or replace function aim.into_apply_fill(p_student uuid, p_kind text, d jsonb, p_has_files boolean) returns void
  language plpgsql security definer set search_path = aim as $$
declare par text; ag jsonb := '{}'::jsonb;
begin
  par := case when p_kind = 'camp' then
           nullif(btrim(coalesce(d->>'guardian_name','') || coalesce(' ('||nullif(d->>'guardian_relation','')||')','')),'') end;
  if p_kind = 'camp' and jsonb_typeof(d->'agency') = 'array' then
    select coalesce(jsonb_object_agg(x, true), '{}'::jsonb) into ag
      from jsonb_array_elements_text(d->'agency') x where x in ('flight','esta','ins');
  elsif p_kind = 'esta' then
    ag := '{"esta":true}'::jsonb;
  end if;
  update aim.into_students s set
    profile = aim.into_profile_from(p_kind, d) || coalesce(s.profile,'{}'::jsonb),
    parent  = coalesce(nullif(s.parent,''), left(par,80)),
    phone   = coalesce(nullif(s.phone,''), nullif(regexp_replace(coalesce(d->>'guardian_phone',''),'\D','','g'),'')),
    grade   = coalesce(nullif(s.grade,''), nullif(left(d->>'school',60),'')),
    agency  = coalesce(s.agency,'{}'::jsonb) || ag,
    docs    = coalesce(s.docs,'{}'::jsonb)
              || case when p_kind = 'camp' and p_has_files and coalesce(s.docs->>'passport','todo') in ('todo','') then '{"passport":"prog"}'::jsonb else '{}'::jsonb end
  where s.id = p_student;
end $$;
revoke all on function aim.into_apply_fill(uuid, text, jsonb, boolean) from public, anon, authenticated;

create or replace function aim.into_esta_prefill(p_token uuid) returns jsonb
  language plpgsql stable security definer set search_path = aim as $$
declare st aim.into_students%rowtype; d jsonb; m jsonb; nm text;
begin
  if p_token is null then return null; end if;
  select * into st from aim.into_students where apply_token = p_token;
  if st.id is null then return null; end if;
  select a.data into d from aim.into_applications a
   where a.student_id = st.id and a.kind = 'camp' order by a.created_at desc limit 1;
  d := coalesce(d, '{}'::jsonb);
  m := d->'passport_check'->'mrz';
  nm := coalesce(nullif(st.profile->>'name_en',''), nullif(d->>'name_en',''));
  return jsonb_strip_nulls(jsonb_build_object(
    'student_name', st.name,
    'surname_en',   coalesce(m->>'surname', nullif(split_part(nm,' ',1),'')),
    'given_en',     coalesce(m->>'given', nullif(btrim(substr(nm, length(split_part(nm,' ',1))+1)),'')),
    'passport_no',  m->>'number',
    'passport_expiry', coalesce(m->>'expiry', st.profile->>'passport_expiry'),
    'birth',        coalesce(m->>'birth', st.profile->>'birth', d->>'birth'),
    'sex',          coalesce(case m->>'sex' when 'M' then '남자' when 'F' then '여자' end, st.profile->>'sex', d->>'sex'),
    'phone',        coalesce(nullif(d->>'guardian_phone',''), st.phone),
    'addr_en',      coalesce(nullif(d->>'addr_en',''), st.profile->>'addr_en'),
    'emer_name',    coalesce(nullif(upper(d->>'guardian_name_en'),''), st.profile->>'guardian_name_en'),
    'emer_phone',   nullif(d->>'guardian_phone',''),
    'has_passport', exists(select 1 from aim.into_applications a where a.student_id = st.id and jsonb_array_length(a.files) > 0)
                    or coalesce(st.docs->>'passport','todo') in ('prog','done'),
    'esta_done',    exists(select 1 from aim.into_applications a where a.student_id = st.id and a.kind = 'esta')
  ));
end $$;
revoke all on function aim.into_esta_prefill(uuid) from public;
grant execute on function aim.into_esta_prefill(uuid) to anon, authenticated;

notify pgrst, 'reload schema';
