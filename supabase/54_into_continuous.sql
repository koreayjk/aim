-- ============================================================
-- 54_into_continuous.sql — 두 차수 연속 참가(약 2달)
--  · 차수마다 학생 카드 한 장씩, 같은 cont_group 으로 연결 (cont_seq 1, 2 …)
--  · 캠프비는 차수별 합계, 계약금 · 소개 수수료 · 인투유학 · 대행료 · 출국 서류는 첫 차수 카드에서 한 번만
--  · 같은 학생 재신청은 같은 차수 카드에만 연결
-- ============================================================
alter table aim.into_students add column if not exists cont_group uuid;
alter table aim.into_students add column if not exists cont_seq   smallint;
create index if not exists into_students_cont_idx on aim.into_students(cont_group);

create or replace function aim.into_apply(p_kind text, p_data jsonb, p_files jsonb default '[]'::jsonb,
                                          p_token uuid default null, p_hp text default null)
returns jsonb language plpgsql security definer set search_path = aim as $$
declare
  ip text; iph text; n int; tot int;
  d jsonb := coalesce(p_data,'{}'::jsonb);
  f jsonb; sid uuid; tok uuid; progs text[]; prog text; nm text; gph text; own text; src text;
  st aim.into_students%rowtype; lg jsonb; grp uuid; i int; pid uuid; ptoken uuid; pr text; nprog int;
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
      -- 같은 학생 · 같은 차수가 이미 있으면 그 카드에 연결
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
  if p_kind = 'camp' and grp is not null then
    update aim.into_students c set profile = coalesce(p.profile,'{}'::jsonb) || coalesce(c.profile,'{}'::jsonb),
           parent = coalesce(c.parent, p.parent), grade = coalesce(nullif(c.grade,''), p.grade)
      from aim.into_students p where p.id = sid and c.cont_group = grp and c.id <> sid;
  end if;
  return jsonb_build_object('ok', true, 'token', tok);
end $$;
revoke all on function aim.into_apply(text, jsonb, jsonb, uuid, text) from public;
grant execute on function aim.into_apply(text, jsonb, jsonb, uuid, text) to anon, authenticated;

-- 신윤 학생 1차 · 2차 연결
with g as (select gen_random_uuid() id)
update aim.into_students s set cont_group = g.id, cont_seq = case when s.program = '2027 겨울 스쿨링 1차' then 1 else 2 end
  from g where s.name = '신윤' and s.program in ('2027 겨울 스쿨링 1차','2027 겨울 스쿨링 2차') and s.cont_group is null;

notify pgrst, 'reload schema';
