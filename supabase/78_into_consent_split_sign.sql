-- 78: 부모님이 떨어져 있을 때 한 분씩 따로 서명 — 받은 서명 합치기 · 서명 페이지에 누가 서명했는지 알려 주기
create or replace function aim.into_sign_kid(p_id uuid) returns jsonb
  language plpgsql stable security definer set search_path = aim as $$
declare st aim.into_students%rowtype; e jsonb; c jsonb; m jsonb; pg record; nm text; sg jsonb; sat timestamptz; rels text; acc text; ag record; parts jsonb;
begin
  select * into st from aim.into_students where id = p_id;
  if st.id is null then return null; end if;
  select a.data into e from aim.into_applications a where a.student_id = st.id and a.kind = 'esta' order by a.created_at desc limit 1;
  select a.data into c from aim.into_applications a where a.student_id = st.id and a.kind = 'camp' order by a.created_at desc limit 1;
  e := coalesce(e,'{}'::jsonb); c := coalesce(c,'{}'::jsonb); m := c->'passport_check'->'mrz';
  select string_agg(p.title, ' + ' order by p.start_date nulls last, p.title) titles,
         min(p.start_date) s, max(p.end_date) en,
         (array_agg(p.chaperone   order by p.start_date nulls last))[1] chaperone,
         (array_agg(p.us_guardian order by p.start_date nulls last))[1] guardian,
         (array_agg(p.us_address  order by p.start_date nulls last))[1] address,
         (array_agg(p.us_phone    order by p.start_date nulls last))[1] phone
    into pg
    from aim.into_programs p
   where p.title = st.program
      or (st.cont_group is not null and p.title in (select x.program from aim.into_students x where x.cont_group = st.cont_group));
  nm := coalesce(nullif(st.profile->>'name_en',''), nullif(c->>'name_en',''),
                 nullif(btrim(upper(coalesce(e->>'surname_en','') || ' ' || coalesce(e->>'given_en',''))),''));
  select a.data->'signatures', a.created_at into sg, sat from aim.into_applications a
   where a.student_id = st.id and a.kind in ('camp','sign') and jsonb_typeof(a.data->'signatures') = 'object'
   order by a.created_at desc limit 1;
  if coalesce(c->>'group_id','') <> '' then
    select string_agg(a.data->>'participant_label', ' ') into rels from aim.into_applications a
     where a.kind = 'camp' and a.data->>'group_id' = c->>'group_id' and a.data->>'participant' = 'parent';
    acc := case when rels like '%아버지%' and rels like '%어머니%' then 'both' when rels like '%아버지%' then 'father' when rels like '%어머니%' then 'mother' end;
  end if;
  acc := coalesce(nullif(sg->>'accompany',''), acc);
  -- 개인정보 · 환불 규정 동의 기록 (3쪽 확인서)
  select a.kind, a.created_at, a.data into ag from aim.into_applications a
   where a.student_id = st.id and a.kind in ('camp','sign') and a.data->>'consent' = 'true' and a.data->>'refund_ack' = 'true'
   order by a.created_at desc limit 1;
  -- 한 분씩 따로 서명: 지금까지 받은 아버지 · 어머니 서명 (그림은 주지 않고 이름 · 날짜만)
  select nullif(jsonb_strip_nulls(jsonb_build_object(
           'father', (select jsonb_build_object('name', coalesce(a.data->'signatures'->>'father_name',''), 'at', a.created_at) from aim.into_applications a
                       where a.student_id = st.id and a.kind in ('camp','sign') and a.data->'signatures'->>'father' = 'true'
                         and coalesce(a.data->'signatures'->>'accompany','') = '' order by a.created_at desc limit 1),
           'mother', (select jsonb_build_object('name', coalesce(a.data->'signatures'->>'mother_name',''), 'at', a.created_at) from aim.into_applications a
                       where a.student_id = st.id and a.kind in ('camp','sign') and a.data->'signatures'->>'mother' = 'true'
                         and coalesce(a.data->'signatures'->>'accompany','') = '' order by a.created_at desc limit 1))), '{}'::jsonb)
    into parts;
  return jsonb_strip_nulls(jsonb_build_object(
    'parts',        parts,
    'token',        st.apply_token,
    'accompany',    acc,
    'student_name', st.name,
    'grade',        nullif(st.grade,''),
    'program',      coalesce(pg.titles, st.program),
    'start',        pg.s, 'end', pg.en,
    'chaperone',    pg.chaperone, 'guardian', pg.guardian, 'address', pg.address, 'us_phone', pg.phone,
    'name_en',      nm,
    'birth',        coalesce(nullif(st.profile->>'birth',''), nullif(e->>'birth',''), nullif(c->>'birth','')),
    'passport_no',  coalesce(m->>'number', nullif(e->>'passport_no','')),
    'father_en',    coalesce(nullif(btrim(upper(coalesce(e->>'father_sur','') || ' ' || coalesce(e->>'father_given',''))),''),
                             case when c->>'guardian_relation' = '아버지' then nullif(upper(c->>'guardian_name_en'),'') end),
    'mother_en',    coalesce(nullif(btrim(upper(coalesce(e->>'mother_sur','') || ' ' || coalesce(e->>'mother_given',''))),''),
                             case when c->>'guardian_relation' = '어머니' then nullif(upper(c->>'guardian_name_en'),'') end),
    'contact',      nullif(st.phone,''),
    'consent_done', coalesce(st.docs->>'consent','') = 'done',
    'consent_at',   ag.created_at,
    'consent_via',  ag.kind,
    'consent_by',   case when ag.kind = 'camp' then nullif(btrim(coalesce(ag.data->>'guardian_name','') || coalesce(' (' || nullif(ag.data->>'guardian_relation','') || ')','')),'')
                         when ag.kind = 'sign' then nullif(concat_ws(' · ',
                           case when ag.data->'signatures'->>'father' = 'true' then '아버지 ' || coalesce(ag.data->'signatures'->>'father_name','') end,
                           case when ag.data->'signatures'->>'mother' = 'true' then '어머니 ' || coalesce(ag.data->'signatures'->>'mother_name','') end),'') end,
    'signed_at',    sat,
    'signed_by',    case when sg is not null then concat_ws(' · ',
                      case when sg->>'father' = 'true' then '아버지 ' || coalesce(sg->>'father_name','') end,
                      case when sg->>'mother' = 'true' then '어머니 ' || coalesce(sg->>'mother_name','') end) end
  ));
end $$;
revoke all on function aim.into_sign_kid(uuid) from public, anon, authenticated;

create or replace function aim.into_apply_fill(p_student uuid, p_kind text, d jsonb, p_has_files boolean) returns void
  language plpgsql security definer set search_path = aim as $$
declare par text; ag jsonb := '{}'::jsonb; ok_consent boolean; sg jsonb; sdoc jsonb := '{}'::jsonb; lg jsonb; fa boolean; mo boolean;
begin
  par := case when p_kind = 'camp' then
           nullif(btrim(coalesce(d->>'guardian_name','') || coalesce(' ('||nullif(d->>'guardian_relation','')||')','')),'') end;
  if p_kind = 'camp' and jsonb_typeof(d->'agency') = 'array' then
    select coalesce(jsonb_object_agg(x, true), '{}'::jsonb) into ag
      from jsonb_array_elements_text(d->'agency') x where x in ('flight','esta','ins');
  elsif p_kind = 'esta' then
    ag := '{"esta":true}'::jsonb;
  end if;
  ok_consent := p_kind in ('camp','sign') and coalesce(d->>'consent','') = 'true' and coalesce(d->>'refund_ack','') = 'true';
  sg := case when p_kind in ('camp','sign') and jsonb_typeof(d->'signatures') = 'object' then d->'signatures' end;
  if p_kind = 'camp' and coalesce(d->>'consent_na','') = 'true' and sg is null then sdoc := '{"travel":"na","medical":"na"}'::jsonb; end if;
  if sg is not null and coalesce(sg->>'accompany','') = 'both' then
    sdoc := '{"travel":"na","medical":"na"}'::jsonb;
  elsif sg is not null and coalesce(sg->>'accompany','') in ('father','mother') then
    -- 부모 한 분이 같이 감: 같이 가지 않는 분이 서명하면 여행 동의서 완료 · 의료 위임장은 해당 없음
    if coalesce(sg->>(case sg->>'accompany' when 'father' then 'mother' else 'father' end),'') = 'true' then sdoc := '{"travel":"done","medical":"na"}'::jsonb; end if;
  elsif sg is not null then
    -- 한 분씩 따로 서명해도 앞서 받은 서명과 합쳐서 판단
    fa := coalesce(sg->>'father','') = 'true' or exists (select 1 from aim.into_applications a where a.student_id = p_student and a.kind in ('camp','sign')
            and a.data->'signatures'->>'father' = 'true' and coalesce(a.data->'signatures'->>'accompany','') = '');
    mo := coalesce(sg->>'mother','') = 'true' or exists (select 1 from aim.into_applications a where a.student_id = p_student and a.kind in ('camp','sign')
            and a.data->'signatures'->>'mother' = 'true' and coalesce(a.data->'signatures'->>'accompany','') = '');
    if fa and mo then sdoc := '{"travel":"done","medical":"done"}'::jsonb;
    elsif fa or mo then sdoc := '{"travel":"prog","medical":"prog"}'::jsonb;
    end if;
  end if;
  if p_kind = 'paper' and jsonb_typeof(d->'docs') = 'array' then
    select coalesce(jsonb_object_agg(x, 'done'), '{}'::jsonb) into sdoc
      from jsonb_array_elements_text(d->'docs') x where x in ('consent','travel','medical');
    lg := jsonb_build_object('at', now(), 'by', auth.uid(), 'text', '📄 종이 동의서 서명본 올림 · ' ||
            coalesce((select string_agg(case x when 'consent' then '입소·환불 동의서' when 'travel' then '여행 동의서' else '의료 위임장' end, ' · ')
                        from jsonb_array_elements_text(d->'docs') x where x in ('consent','travel','medical')), ''));
  end if;
  update aim.into_students s set
    profile = aim.into_profile_from(p_kind, d) || coalesce(s.profile,'{}'::jsonb),
    parent  = case when coalesce(d->>'participant','') = 'parent' then s.parent else coalesce(nullif(s.parent,''), left(par,80)) end,
    phone   = coalesce(nullif(s.phone,''), nullif(regexp_replace(coalesce(d->>'guardian_phone',''),'\D','','g'),'')),
    grade   = coalesce(nullif(s.grade,''), nullif(left(d->>'school',60),'')),
    agency  = coalesce(s.agency,'{}'::jsonb) || ag,
    docs    = coalesce(s.docs,'{}'::jsonb)
              || case when p_kind = 'camp' and p_has_files and coalesce(s.docs->>'passport','todo') in ('todo','') then '{"passport":"prog"}'::jsonb else '{}'::jsonb end
              || case when ok_consent and coalesce(s.docs->>'consent','todo') <> 'na' then '{"consent":"done"}'::jsonb else '{}'::jsonb end
              || (select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) from jsonb_each(sdoc) e(k, v)
                   where coalesce(s.docs->>k,'todo') not in ('na','done')),
    log     = case when lg is not null then coalesce(s.log,'[]'::jsonb) || jsonb_build_array(lg) else s.log end
  where s.id = p_student;
  -- 가족 동의서: 성인 참가자 서류 정리
  if p_kind = 'sign' then perform aim.into_sign_family_adults(p_student, d); end if;
end $$;
revoke all on function aim.into_apply_fill(uuid, text, jsonb, boolean) from public, anon, authenticated;
