-- ============================================================
-- 79_into_student_merge.sql
--  · 관리자 화면이 학생의 출국 서류(docs) · 대행(agency) · 기록(log)을 통째로 덮어쓰지 않도록
--    바뀐 칸만 보내면 서버에서 지금 값에 합침 (그 사이 부모님이 서명해서 바뀐 값이 지워지던 문제)
--  · 동의서 서명 링크를 복사하면(= 부모님께 보냄) 아직 미착수인 동의서 칸을 '진행 중'으로
--  둘 다 security invoker — 지금처럼 RLS(직원 권한)가 그대로 적용됨
-- ============================================================
create or replace function aim.into_student_merge(p_id uuid, p_docs jsonb default '{}'::jsonb,
                                                  p_agency jsonb default '{}'::jsonb, p_log jsonb default '[]'::jsonb)
returns void language sql security invoker set search_path = aim as $$
  update aim.into_students s set
    docs   = coalesce(s.docs,'{}'::jsonb)   || case when jsonb_typeof(p_docs)   = 'object' then p_docs   else '{}'::jsonb end,
    agency = coalesce(s.agency,'{}'::jsonb) || case when jsonb_typeof(p_agency) = 'object' then p_agency else '{}'::jsonb end,
    log    = coalesce(s.log,'[]'::jsonb)    || case when jsonb_typeof(p_log)    = 'array'  then p_log    else '[]'::jsonb end
  where s.id = p_id;
$$;
revoke all on function aim.into_student_merge(uuid, jsonb, jsonb, jsonb) from public, anon;
grant execute on function aim.into_student_merge(uuid, jsonb, jsonb, jsonb) to authenticated;

create or replace function aim.into_sign_link_sent(p_ids uuid[]) returns int
language sql security invoker set search_path = aim as $$
  with u as (
    update aim.into_students s set
      docs = coalesce(s.docs,'{}'::jsonb) || (select coalesce(jsonb_object_agg(k, 'prog'), '{}'::jsonb)
                                                from unnest(array['consent','travel','medical']) k where coalesce(s.docs->>k,'todo') in ('todo','')),
      log  = coalesce(s.log,'[]'::jsonb) || jsonb_build_array(jsonb_build_object('at', now(), 'by', auth.uid(),
               'text', '🔗 동의서 서명 링크를 부모님께 보냄 (안내 문구 복사) — 서명 기다리는 중'))
    where s.id = any(p_ids)
      and exists (select 1 from unnest(array['consent','travel','medical']) k where coalesce(s.docs->>k,'todo') in ('todo',''))
    returning 1)
  select count(*)::int from u;
$$;
revoke all on function aim.into_sign_link_sent(uuid[]) from public, anon;
grant execute on function aim.into_sign_link_sent(uuid[]) to authenticated;
