-- 77: 서명 페이지에 개인정보 · 환불 규정 동의 기록 (동의서 PDF 3쪽 확인서용)
create or replace function aim.into_sign_kid(p_id uuid) returns jsonb
  language plpgsql stable security definer set search_path = aim as $$
declare st aim.into_students%rowtype; e jsonb; c jsonb; m jsonb; pg record; nm text; sg jsonb; sat timestamptz; rels text; acc text; ag record;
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
  return jsonb_strip_nulls(jsonb_build_object(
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
