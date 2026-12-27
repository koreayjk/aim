-- ============================================================
-- 80_into_parent_docs_lock.sql — 부모님이 온라인으로 낸 동의서 결과는 관리자가 바꿀 수 없게
--  · into_parent_docs(학생): 신청서 · 서명 링크에서 나온 결과 (입소·환불 동의서 · 여행 동의서 · 의료 위임장)
--      개인정보 · 환불 규정 동의 → consent 완료
--      부모님 두 분 서명(같이 · 따로) → 여행 · 의료 완료 / 한 분 동반 + 다른 분 서명 → 여행 완료 · 의료 해당 없음
--      두 분 동반 · 성인 참가자 → 여행 · 의료 해당 없음
--      (한 분만 서명 = '진행 중'은 잠그지 않음 — 종이 서명본 등으로 직원이 마무리)
--  · 학생 docs가 바뀔 때마다 이 값으로 되돌림 (화면이 오래돼 있어도, 실수로 눌러도)
--  · 바꿔야 하면 그 신청서를 지우면 잠금이 풀림
-- ============================================================
create or replace function aim.into_parent_docs(p_id uuid) returns jsonb
language sql stable security definer set search_path = aim as $$
  with f as (
    select
      bool_or(a.data->>'consent' = 'true' and a.data->>'refund_ack' = 'true') ok,
      bool_or(a.data->'signatures'->>'accompany' = 'both') both_go,
      bool_or(a.data->'signatures'->>'accompany' in ('father','mother')
              and a.data->'signatures'->>(case a.data->'signatures'->>'accompany' when 'father' then 'mother' else 'father' end) = 'true') one_go,
      bool_or(a.data->'signatures'->>'father' = 'true' and coalesce(a.data->'signatures'->>'accompany','') = '') fa,
      bool_or(a.data->'signatures'->>'mother' = 'true' and coalesce(a.data->'signatures'->>'accompany','') = '') mo,
      bool_or(a.data->>'consent_na' = 'true' and jsonb_typeof(a.data->'signatures') is distinct from 'object') adult
    from aim.into_applications a
    where a.student_id = p_id and a.kind in ('camp','sign'))
  select coalesce(jsonb_strip_nulls(jsonb_build_object(
    'consent', case when ok then 'done' end,
    'travel',  case when fa and mo then 'done' when one_go then 'done' when both_go or adult then 'na' end,
    'medical', case when fa and mo then 'done' when one_go or both_go or adult then 'na' end)), '{}'::jsonb)
  from f;
$$;
revoke all on function aim.into_parent_docs(uuid) from public, anon;
grant execute on function aim.into_parent_docs(uuid) to authenticated;

create or replace function aim.into_docs_lock_trg() returns trigger
language plpgsql security definer set search_path = aim as $$
declare l jsonb;
begin
  if new.docs is distinct from old.docs then
    l := aim.into_parent_docs(new.id);
    if l <> '{}'::jsonb then new.docs := coalesce(new.docs,'{}'::jsonb) || l; end if;
  end if;
  return new;
end $$;
drop trigger if exists into_docs_lock on aim.into_students;
create trigger into_docs_lock before update of docs on aim.into_students
  for each row execute function aim.into_docs_lock_trg();
