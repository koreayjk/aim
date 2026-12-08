-- ============================================================
-- 51_into_consent_sign.sql — 캠프 신청서 부모 전자서명: 여행 동의서 · 의료 위임장
--  · 차수별 인솔자 · 미국 현지 보호자 · 주소 · 연락처 (캠프·세미나 → 수정)
--  · 신청서 첨부 최대 12개 (여권 5 + 서명 2 …)
--  · 부모 두 분 서명 → 출국 서류 '여행 동의서' · '의료 위임장' 완료, 한 분만 → 진행 중
-- ============================================================
alter table aim.into_programs add column if not exists chaperone   text;   -- 인솔자
alter table aim.into_programs add column if not exists us_guardian text;   -- 미국 현지 보호자(캠프 디렉터 등)
alter table aim.into_programs add column if not exists us_address  text;   -- 미국 체류 주소
alter table aim.into_programs add column if not exists us_phone    text;   -- 미국 연락처

drop function if exists aim.into_open_programs();
create function aim.into_open_programs()
returns table(title text, start_date date, end_date date, status text, chaperone text, us_guardian text, us_address text, us_phone text)
  language sql stable security definer set search_path = aim as $$
  select p.title, p.start_date, p.end_date, p.status, p.chaperone, p.us_guardian, p.us_address, p.us_phone from aim.into_programs p
   where p.kind = 'camp' and p.status not in ('진행 중','종료')
     and coalesce(p.start_date, current_date) >= current_date
   order by p.start_date nulls last, p.title;
$$;
grant execute on function aim.into_open_programs() to anon, authenticated;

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
  -- 첨부: 비공개 저장소 apply/ · esta/ 경로만, 최대 12개
  f := coalesce((select jsonb_agg(e) from (
         select e from jsonb_array_elements(case when jsonb_typeof(p_files)='array' then p_files else '[]'::jsonb end) e
          where jsonb_typeof(e)='object' and (e->>'path' like 'apply/%' or e->>'path' like 'esta/%') limit 12) s), '[]'::jsonb);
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

create or replace function aim.into_apply_fill(p_student uuid, p_kind text, d jsonb, p_has_files boolean) returns void
  language plpgsql security definer set search_path = aim as $$
declare par text; ag jsonb := '{}'::jsonb; ok_consent boolean; sg jsonb; sdoc jsonb := '{}'::jsonb;
begin
  par := case when p_kind = 'camp' then
           nullif(btrim(coalesce(d->>'guardian_name','') || coalesce(' ('||nullif(d->>'guardian_relation','')||')','')),'') end;
  if p_kind = 'camp' and jsonb_typeof(d->'agency') = 'array' then
    select coalesce(jsonb_object_agg(x, true), '{}'::jsonb) into ag
      from jsonb_array_elements_text(d->'agency') x where x in ('flight','esta','ins');
  elsif p_kind = 'esta' then
    ag := '{"esta":true}'::jsonb;
  end if;
  ok_consent := p_kind = 'camp' and coalesce(d->>'consent','') = 'true' and coalesce(d->>'refund_ack','') = 'true';
  sg := case when p_kind = 'camp' and jsonb_typeof(d->'signatures') = 'object' then d->'signatures' end;
  if sg is not null then
    if coalesce(sg->>'father','') = 'true' and coalesce(sg->>'mother','') = 'true' then sdoc := '{"travel":"done","medical":"done"}'::jsonb;
    elsif coalesce(sg->>'father','') = 'true' or coalesce(sg->>'mother','') = 'true' then sdoc := '{"travel":"prog","medical":"prog"}'::jsonb;
    end if;
  end if;
  update aim.into_students s set
    profile = aim.into_profile_from(p_kind, d) || coalesce(s.profile,'{}'::jsonb),
    parent  = coalesce(nullif(s.parent,''), left(par,80)),
    phone   = coalesce(nullif(s.phone,''), nullif(regexp_replace(coalesce(d->>'guardian_phone',''),'\D','','g'),'')),
    grade   = coalesce(nullif(s.grade,''), nullif(left(d->>'school',60),'')),
    agency  = coalesce(s.agency,'{}'::jsonb) || ag,
    docs    = coalesce(s.docs,'{}'::jsonb)
              || case when p_kind = 'camp' and p_has_files and coalesce(s.docs->>'passport','todo') in ('todo','') then '{"passport":"prog"}'::jsonb else '{}'::jsonb end
              || case when ok_consent and coalesce(s.docs->>'consent','todo') <> 'na' then '{"consent":"done"}'::jsonb else '{}'::jsonb end
              || (select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) from jsonb_each(sdoc) e(k, v)
                   where coalesce(s.docs->>k,'todo') not in ('na','done'))
  where s.id = p_student;
end $$;
revoke all on function aim.into_apply_fill(uuid, text, jsonb, boolean) from public, anon, authenticated;

-- 파트너 화면 서류 진행률에 새 서류 포함
create or replace function aim.into_partner_list()
returns table(id uuid, name text, grade text, program text, stage text, pay text,
              docs_done int, docs_total int, created_at timestamptz)
  language sql stable security definer set search_path = aim as $$
  select s.id, s.name, s.grade, s.program, s.stage, s.pay,
         (select count(*)::int from unnest(array['passport','esta','intl','dom','um','ins','consent','travel','medical']) k
           where s.docs->>k = 'done'),
         (select count(*)::int from unnest(array['passport','esta','intl','dom','um','ins','consent','travel','medical']) k
           where coalesce(s.docs->>k,'todo') <> 'na'),
         s.created_at
  from aim.into_students s
  where aim.into_level() = 'partner' and s.partner_id = auth.uid()
  order by s.created_at desc;
$$;

notify pgrst, 'reload schema';
