-- ============================================================
-- 50_into_consent_auto.sql — 캠프 신청서에서 개인정보 동의 + 취소·환불 규정 확인을 하면
--   출국 서류 '입소·환불 동의서'를 자동으로 '완료'
--   (직원이 '해당 없음'으로 둔 경우는 그대로)
-- ============================================================
create or replace function aim.into_apply_fill(p_student uuid, p_kind text, d jsonb, p_has_files boolean) returns void
  language plpgsql security definer set search_path = aim as $$
declare par text; ag jsonb := '{}'::jsonb; ok_consent boolean;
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
  update aim.into_students s set
    profile = aim.into_profile_from(p_kind, d) || coalesce(s.profile,'{}'::jsonb),
    parent  = coalesce(nullif(s.parent,''), left(par,80)),
    phone   = coalesce(nullif(s.phone,''), nullif(regexp_replace(coalesce(d->>'guardian_phone',''),'\D','','g'),'')),
    grade   = coalesce(nullif(s.grade,''), nullif(left(d->>'school',60),'')),
    agency  = coalesce(s.agency,'{}'::jsonb) || ag,
    docs    = coalesce(s.docs,'{}'::jsonb)
              || case when p_kind = 'camp' and p_has_files and coalesce(s.docs->>'passport','todo') in ('todo','') then '{"passport":"prog"}'::jsonb else '{}'::jsonb end
              || case when ok_consent and coalesce(s.docs->>'consent','todo') <> 'na' then '{"consent":"done"}'::jsonb else '{}'::jsonb end
  where s.id = p_student;
end $$;
revoke all on function aim.into_apply_fill(uuid, text, jsonb, boolean) from public, anon, authenticated;

-- 이미 들어온 캠프 신청서에도 반영
update aim.into_students s set docs = coalesce(s.docs,'{}'::jsonb) || '{"consent":"done"}'::jsonb
 where coalesce(s.docs->>'consent','todo') not in ('done','na')
   and exists (select 1 from aim.into_applications a where a.student_id = s.id and a.kind = 'camp'
                and a.data->>'consent' = 'true' and a.data->>'refund_ack' = 'true');
