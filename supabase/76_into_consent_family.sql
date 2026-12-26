-- ============================================================
-- 76_into_consent_family.sql — 동의서 서명 링크를 가족 단위로
--  · 가족 = 보호자 연락처(숫자만)가 같은 학생 (연속 참가는 첫 차수 카드만, 보류·종료 제외)
--  · 만 18세 미만(생년월일 모르면 '학부모'가 아닌 학생)만 서명 대상 아이
--  · 링크 하나로 아이들 모두 보여 주고, 부모님은 한 번만 서명 → 아이마다 'sign' 접수 (페이지가 아이별로 보냄)
--  · 가족 중 성인 참가자(학부모 등)는 여행 동의서 · 의료 위임장 '해당 없음', 환불 규정에 동의하면 입소·환불 동의서 완료
--  · 아이 카드의 보호자 이름과 같은 성인 참가자가 있으면 '함께 가는 부모'로 미리 고름
-- ============================================================
create or replace function aim.into_is_child(s aim.into_students) returns boolean
  language sql stable set search_path = aim as $$
  select case when coalesce(s.profile->>'birth','') ~ '^\d{4}-\d\d-\d\d$'
              then age(current_date, (s.profile->>'birth')::date) < interval '18 years'
              else coalesce(btrim(s.grade),'') <> '학부모' end;
$$;

create or replace function aim.into_family(p_id uuid) returns setof aim.into_students
  language sql stable security definer set search_path = aim as $$
  select x.* from aim.into_students x, aim.into_students me
   where me.id = p_id
     and (x.id = me.id
          or (regexp_replace(coalesce(me.phone,''),'\D','','g') <> ''
              and regexp_replace(coalesce(x.phone,''),'\D','','g') = regexp_replace(coalesce(me.phone,''),'\D','','g')
              and coalesce(x.cont_seq,1) = 1 and x.stage not in ('hold','done')))
   order by x.created_at;
$$;
revoke all on function aim.into_family(uuid) from public, anon, authenticated;

-- 아이 한 명의 서명 페이지 정보 (73 · 75의 into_sign_prefill 본문)
create or replace function aim.into_sign_kid(p_id uuid) returns jsonb
  language plpgsql stable security definer set search_path = aim as $$
declare st aim.into_students%rowtype; e jsonb; c jsonb; m jsonb; pg record; nm text; sg jsonb; sat timestamptz; rels text; acc text;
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
    'signed_at',    sat,
    'signed_by',    case when sg is not null then concat_ws(' · ',
                      case when sg->>'father' = 'true' then '아버지 ' || coalesce(sg->>'father_name','') end,
                      case when sg->>'mother' = 'true' then '어머니 ' || coalesce(sg->>'mother_name','') end) end
  ));
end $$;
revoke all on function aim.into_sign_kid(uuid) from public, anon, authenticated;

-- 서명 페이지: 연 학생(첫 아이) 정보 + family(아이들) + adults(성인 참가자)
create or replace function aim.into_sign_prefill(p_token uuid) returns jsonb
  language plpgsql stable security definer set search_path = aim as $$
declare st aim.into_students%rowtype; kids jsonb; adults jsonb; first uuid; base jsonb; acc text; fa text; mo text;
begin
  if p_token is null then return null; end if;
  select * into st from aim.into_students where apply_token = p_token;
  if st.id is null then return null; end if;
  if st.cont_group is not null and coalesce(st.cont_seq,1) > 1 then
    select * into st from aim.into_students where cont_group = st.cont_group and cont_seq = 1 limit 1;
  end if;
  -- 아이들 (연 학생이 아이면 맨 앞)
  select jsonb_agg(aim.into_sign_kid(f.id) order by (f.id = st.id) desc, f.created_at), (array_agg(f.id order by (f.id = st.id) desc, f.created_at))[1]
    into kids, first
    from aim.into_family(st.id) f where aim.into_is_child(f);
  -- 성인 참가자 (아이 카드의 보호자와 이름이 같으면 부모)
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('name', a.name, 'name_en', nullif(a.profile->>'name_en',''),
           'rel', case when exists (select 1 from aim.into_family(st.id) k where aim.into_is_child(k)
                                     and (btrim(coalesce(k.parent,'')) = btrim(a.name)
                                          or (coalesce(a.profile->>'name_en','') <> '' and upper(coalesce(k.profile->>'guardian_name_en','')) = upper(a.profile->>'name_en'))))
                       then case a.profile->>'sex' when '여자' then 'mother' when '남자' then 'father' end end)) order by a.created_at)
    into adults
    from aim.into_family(st.id) a where not aim.into_is_child(a);
  base := aim.into_sign_kid(coalesce(first, st.id));
  select max(x->>'name_en') filter (where x->>'rel' = 'father'), max(x->>'name_en') filter (where x->>'rel' = 'mother'),
         case when bool_or(x->>'rel' = 'father') and bool_or(x->>'rel' = 'mother') then 'both'
              when bool_or(x->>'rel' = 'father') then 'father' when bool_or(x->>'rel' = 'mother') then 'mother' end
    into fa, mo, acc
    from jsonb_array_elements(coalesce(adults,'[]'::jsonb)) x;
  return base || jsonb_strip_nulls(jsonb_build_object(
    'family', coalesce(kids, jsonb_build_array(base)),
    'adults', adults,
    'accompany', coalesce(base->>'accompany', acc),
    'father_en', coalesce(base->>'father_en', fa),
    'mother_en', coalesce(base->>'mother_en', mo)));
end $$;
revoke all on function aim.into_sign_prefill(uuid) from public;
grant execute on function aim.into_sign_prefill(uuid) to anon, authenticated;

-- 'sign' 접수 뒤: 가족 중 성인 참가자 서류 정리 (into_apply의 sign 분기에서 호출)
create or replace function aim.into_sign_family_adults(p_id uuid, d jsonb) returns void
  language plpgsql security definer set search_path = aim as $$
declare ok boolean := coalesce(d->>'consent','') = 'true' and coalesce(d->>'refund_ack','') = 'true';
begin
  update aim.into_students s set
    docs = coalesce(s.docs,'{}'::jsonb)
           || case when coalesce(s.docs->>'travel','todo')  not in ('na','done') then '{"travel":"na"}'::jsonb  else '{}'::jsonb end
           || case when coalesce(s.docs->>'medical','todo') not in ('na','done') then '{"medical":"na"}'::jsonb else '{}'::jsonb end
           || case when ok and coalesce(s.docs->>'consent','todo') not in ('na','done') then '{"consent":"done"}'::jsonb else '{}'::jsonb end,
    log = coalesce(s.log,'[]'::jsonb) || jsonb_build_array(jsonb_build_object('at', now(), 'by', null, 'text',
            '✍️ 가족 동의서 서명 접수 — 성인 참가자라 여행 동의서 · 의료 위임장은 해당 없음' || case when ok then ' · 환불 규정 동의' else '' end))
  from aim.into_family(p_id) f
  where s.id = f.id and not aim.into_is_child(f)
    and (coalesce(s.docs->>'travel','todo') not in ('na','done') or coalesce(s.docs->>'medical','todo') not in ('na','done')
         or (ok and coalesce(s.docs->>'consent','todo') not in ('na','done')));
end $$;
revoke all on function aim.into_sign_family_adults(uuid, jsonb) from public, anon, authenticated;

-- 신청서 → 학생 카드 반영 (75 + 가족 성인 참가자)
create or replace function aim.into_apply_fill(p_student uuid, p_kind text, d jsonb, p_has_files boolean) returns void
  language plpgsql security definer set search_path = aim as $$
declare par text; ag jsonb := '{}'::jsonb; ok_consent boolean; sg jsonb; sdoc jsonb := '{}'::jsonb; lg jsonb;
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
    if coalesce(sg->>'father','') = 'true' and coalesce(sg->>'mother','') = 'true' then sdoc := '{"travel":"done","medical":"done"}'::jsonb;
    elsif coalesce(sg->>'father','') = 'true' or coalesce(sg->>'mother','') = 'true' then sdoc := '{"travel":"prog","medical":"prog"}'::jsonb;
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
