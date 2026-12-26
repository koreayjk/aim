-- ============================================================
-- 75_into_consent_one_parent.sql — 부모 한 분이 같이 갈 때 동의서
--  · signatures.accompany = 'father' | 'mother' : 같이 가지 않는 분만 서명 → 여행 동의서 완료, 의료 위임장 해당 없음
--  · signatures.accompany = 'both' (서명 링크에서 '두 분 모두 같이 감') → 여행 동의서 · 의료 위임장 해당 없음
--  · 서명 링크: 캠프 신청서에서 이미 개인정보 · 환불 규정에 동의한 학생은 다시 묻지 않음
--  · into_sign_prefill: 캠프 신청서의 부모 참가자로 accompany 미리 알려 줌
-- ============================================================
create or replace function aim.into_sign_prefill(p_token uuid) returns jsonb
  language plpgsql stable security definer set search_path = aim as $$
declare st aim.into_students%rowtype; e jsonb; c jsonb; m jsonb; pg record; nm text; sg jsonb; sat timestamptz; rels text; acc text;
begin
  if p_token is null then return null; end if;
  select * into st from aim.into_students where apply_token = p_token;
  if st.id is null then return null; end if;
  if st.cont_group is not null and coalesce(st.cont_seq,1) > 1 then
    select * into st from aim.into_students where cont_group = st.cont_group and cont_seq = 1 limit 1;
  end if;
  select a.data into e from aim.into_applications a where a.student_id = st.id and a.kind = 'esta' order by a.created_at desc limit 1;
  select a.data into c from aim.into_applications a where a.student_id = st.id and a.kind = 'camp' order by a.created_at desc limit 1;
  e := coalesce(e,'{}'::jsonb); c := coalesce(c,'{}'::jsonb); m := c->'passport_check'->'mrz';
  -- 프로그램 (연속 참가면 첫 차수 시작 ~ 마지막 차수 끝)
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
  -- 이미 서명했는지
  select a.data->'signatures', a.created_at into sg, sat from aim.into_applications a
   where a.student_id = st.id and a.kind in ('camp','sign') and jsonb_typeof(a.data->'signatures') = 'object'
   order by a.created_at desc limit 1;
  -- 같이 가는 부모 (캠프 신청서에 부모 참가자가 같이 있었으면)
  if coalesce(c->>'group_id','') <> '' then
    select string_agg(a.data->>'participant_label', ' ') into rels from aim.into_applications a
     where a.kind = 'camp' and a.data->>'group_id' = c->>'group_id' and a.data->>'participant' = 'parent';
    acc := case when rels like '%아버지%' and rels like '%어머니%' then 'both' when rels like '%아버지%' then 'father' when rels like '%어머니%' then 'mother' end;
  end if;
  acc := coalesce(nullif(sg->>'accompany',''), acc);
  return jsonb_strip_nulls(jsonb_build_object(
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
revoke all on function aim.into_sign_prefill(uuid) from public;
grant execute on function aim.into_sign_prefill(uuid) to anon, authenticated;

create or replace function aim.into_apply(p_kind text, p_data jsonb, p_files jsonb default '[]'::jsonb,
                                          p_token uuid default null, p_hp text default null)
returns jsonb language plpgsql security definer set search_path = aim as $$
declare
  ip text; iph text; n int; tot int;
  d jsonb := coalesce(p_data,'{}'::jsonb);
  f jsonb; sid uuid; tok uuid; progs text[]; prog text; nm text; gph text; own text; src text;
  st aim.into_students%rowtype; lg jsonb; grp uuid; i int; pid uuid; ptoken uuid; pr text; nprog int;
begin
  if coalesce(p_hp,'') <> '' then return jsonb_build_object('ok',true); end if;
  if p_kind not in ('camp','esta','sign') then raise exception '잘못된 신청서입니다.' using errcode='22023'; end if;
  if length(d::text) > 40000 then raise exception '내용이 너무 깁니다.' using errcode='22001'; end if;
  f := coalesce((select jsonb_agg(e) from (
         select e from jsonb_array_elements(case when jsonb_typeof(p_files)='array' then p_files else '[]'::jsonb end) e
          where jsonb_typeof(e)='object' and (e->>'path' like 'apply/%' or e->>'path' like 'esta/%') limit 12) s), '[]'::jsonb);
  begin ip := btrim(split_part(coalesce((current_setting('request.headers', true))::json->>'x-forwarded-for',''), ',', 1));
  exception when others then ip := ''; end;
  iph := case when ip <> '' then md5(ip || 'into-salt-2026') end;
  if iph is not null then
    select count(*) into n from aim.into_applications where client_ip = iph and created_at > now() - interval '1 hour';
    if n >= 20 then raise exception '제출이 너무 많습니다. 잠시 후 다시 시도해 주세요.' using errcode='P0001'; end if;
  end if;
  select count(*) into tot from aim.into_applications where created_at > now() - interval '1 hour';
  if tot >= 150 then raise exception '신청이 많아 잠시 접수를 멈췄습니다. 잠시 후 다시 시도해 주세요.' using errcode='P0001'; end if;

  if p_kind = 'camp' then
    nm  := left(btrim(coalesce(d->>'name','')), 80);
    gph := regexp_replace(coalesce(d->>'guardian_phone',''), '\D', '', 'g');
    if nm = '' or gph = '' then raise exception '지원자 성명과 보호자 연락처는 꼭 적어 주세요.' using errcode='22023'; end if;
    if coalesce((d->>'consent')::boolean,false) is not true then raise exception '개인정보 수집·이용에 동의해 주셔야 신청할 수 있습니다.' using errcode='22023'; end if;
    if coalesce((d->>'refund_ack')::boolean,false) is not true then raise exception '취소·환불 규정을 확인해 주세요.' using errcode='22023'; end if;
    select array_agg(x order by pg.start_date nulls last, x) into progs
      from jsonb_array_elements_text(case when jsonb_typeof(d->'programs')='array' then d->'programs' else '[]'::jsonb end) x
      join aim.into_programs pg on pg.title = x and pg.kind = 'camp';
    if progs is null or array_length(progs,1) is null then raise exception '희망하는 캠프 차수를 골라 주세요.' using errcode='22023'; end if;
    prog := progs[1];
    nprog := array_length(progs,1);
    grp := case when nprog > 1 then gen_random_uuid() end;
    for i in 1..nprog loop
      pr := progs[i]; st := null;
      select * into st from aim.into_students
       where lower(btrim(name)) = lower(nm) and regexp_replace(coalesce(phone,''),'\D','','g') = gph and program = pr
       order by created_at desc limit 1;
      lg := jsonb_build_object('at', now(), 'by', null, 'text',
              '📝 온라인 신청서 접수 · ' || pr
              || case when nprog > 1 then ' (연속 ' || i || '/' || nprog || ' · ' || array_to_string(progs, ' → ') || ')' else '' end
              || case when coalesce(d->>'participant','') = 'parent' then ' · 부모 참가자' else '' end
              || case when coalesce(d->>'group_text','') <> '' then E'\n함께 신청: ' || left(d->>'group_text',300) else '' end
              || case when coalesce(d->>'source','') <> '' then E'\n알게 된 경로: ' || left(d->>'source',200) else '' end
              || case when i > 1 then E'\n계약금 · 소개 수수료 · 인투유학 · 대행료 · 출국 서류는 첫 차수 카드에서 한 번만' else '' end);
      if st.id is not null then
        pid := st.id;
        update aim.into_students set log = coalesce(log,'[]'::jsonb) || jsonb_build_array(lg),
               cont_group = coalesce(grp, cont_group), cont_seq = case when grp is not null then i else cont_seq end
         where id = pid;
        select apply_token into ptoken from aim.into_students where id = pid;
      else
        select coalesce((value->'owners'->>0), '본사 상담팀') into own from aim.into_config where key = 'options';
        src := left(btrim(coalesce(d->>'source','')), 200);
        insert into aim.into_students(name, grade, program, stage, parent, phone, channel, source, partner_note, owner, region, pay, next, next_date, log, cont_group, cont_seq)
        values (nm, left(coalesce(d->>'school',''),60), pr, 'consult',
                case when coalesce(d->>'participant','') = 'parent' then null else left(btrim(coalesce(d->>'guardian_name','') || coalesce(' ('||nullif(d->>'guardian_relation','')||')','')),80) end,
                gph, '카카오톡', '기타', nullif(src,''), coalesce(own,'본사 상담팀'), 'KR', '미납',
                case when i = 1 then '온라인 신청서 확인 · 계약금 안내' else '연속 참가 — 잔금 안내 (계약금은 첫 차수에서)' end,
                current_date, jsonb_build_array(lg), grp, case when grp is not null then i end)
        returning id, apply_token into pid, ptoken;
      end if;
      if i = 1 then sid := pid; tok := ptoken; end if;
    end loop;
  elsif p_kind = 'sign' then
    -- 동의서 서명: 학생 개인 링크로만
    if p_token is not null then select * into st from aim.into_students where apply_token = p_token; end if;
    if st.id is null then raise exception '링크가 올바르지 않아요. 담당 선생님께 새 링크를 받아 주세요.' using errcode='22023'; end if;
    if st.cont_group is not null and coalesce(st.cont_seq,1) > 1 then
      select * into st from aim.into_students where cont_group = st.cont_group and cont_seq = 1 limit 1;
    end if;
    -- 개인정보 · 환불 규정: 캠프 신청서에서 이미 동의했으면 다시 묻지 않음
    if coalesce(st.docs->>'consent','') <> 'done' then
      if coalesce((d->>'consent')::boolean,false) is not true then raise exception '개인정보 수집·이용에 동의해 주세요.' using errcode='22023'; end if;
      if coalesce((d->>'refund_ack')::boolean,false) is not true then raise exception '취소·환불 규정을 확인해 주세요.' using errcode='22023'; end if;
    end if;
    if jsonb_typeof(d->'signatures') is distinct from 'object' then raise exception '부모님 서명이 필요해요.' using errcode='22023'; end if;
    pr := coalesce(d->'signatures'->>'accompany','');
    if pr not in ('','father','mother','both') then raise exception '잘못된 요청입니다.' using errcode='22023'; end if;
    if pr <> 'both' then
      if coalesce(btrim(d->>'name_en'),'') = '' then raise exception '학생 영문 이름을 적어 주세요.' using errcode='22023'; end if;
      if pr in ('father','mother') and coalesce(d->'signatures'->>(case pr when 'father' then 'mother' else 'father' end),'') <> 'true' then
        raise exception '함께 가지 않는 분의 서명이 필요해요.' using errcode='22023'; end if;
      if not (coalesce(d->'signatures'->>'father','') = 'true' or coalesce(d->'signatures'->>'mother','') = 'true') then
        raise exception '부모님 서명이 필요해요.' using errcode='22023'; end if;
      if not exists (select 1 from jsonb_array_elements(f) x where x->>'key' = 'sign') then
        raise exception '서명 그림을 올리지 못했어요. 다시 시도해 주세요.' using errcode='22023'; end if;
    end if;
    sid := st.id; tok := st.apply_token;
    update aim.into_students set log = coalesce(log,'[]'::jsonb) || jsonb_build_array(jsonb_build_object('at',now(),'by',null,'text',
             case when pr = 'both' then '✍️ 동의서: 부모님 두 분이 함께 가신다고 알려 주심 (여행 동의서 · 의료 위임장 필요 없음)'
             else '✍️ 동의서 온라인 서명 · ' || concat_ws(' · ',
               case when d->'signatures'->>'father' = 'true' then '아버지 ' || coalesce(d->'signatures'->>'father_name','') end,
               case when d->'signatures'->>'mother' = 'true' then '어머니 ' || coalesce(d->'signatures'->>'mother_name','') end)
             || case pr when 'father' then ' (아버지가 함께 감)' when 'mother' then ' (어머니가 함께 감)' else '' end end))
     where id = sid;
  else
    if p_token is not null then select * into st from aim.into_students where apply_token = p_token; end if;
    if st.id is null and coalesce(d->>'student_name','') <> '' and coalesce(d->>'birth','') <> '' then
      select * into st from aim.into_students where lower(btrim(name)) = lower(btrim(d->>'student_name')) and coalesce(profile->>'birth','') = d->>'birth' order by created_at desc limit 1;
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
  if p_kind = 'camp' and grp is not null then
    update aim.into_students c set profile = coalesce(p.profile,'{}'::jsonb) || coalesce(c.profile,'{}'::jsonb),
           parent = coalesce(c.parent, p.parent), grade = coalesce(nullif(c.grade,''), p.grade)
      from aim.into_students p where p.id = sid and c.cont_group = grp and c.id <> sid;
  end if;
  return jsonb_build_object('ok', true, 'token', tok);
end $$;
revoke all on function aim.into_apply(text, jsonb, jsonb, uuid, text) from public;
grant execute on function aim.into_apply(text, jsonb, jsonb, uuid, text) to anon, authenticated;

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
end $$;
revoke all on function aim.into_apply_fill(uuid, text, jsonb, boolean) from public, anon, authenticated;
