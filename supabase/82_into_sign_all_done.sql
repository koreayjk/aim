-- ============================================================
-- 82_into_sign_all_done.sql — 서명 링크 prefill에 'all_done' 추가
--  · 입소·환불 동의서 완료 + 여행 동의서 · 의료 위임장이 완료(또는 해당 없음)이면 true
--  · sign.html이 이미 끝난 가족에게 서명 폼 대신 '모두 끝났어요' 화면을 보여 줌 (중복 서명 방지)
--  · 기존 into_sign_kid 정의(78)에 한 줄만 더함
-- ============================================================
do $mig$
declare d text;
begin
  d := pg_get_functiondef('aim.into_sign_kid(uuid)'::regprocedure);
  if position('''all_done''' in d) = 0 then
    d := replace(d,
      $q$'consent_done', coalesce(st.docs->>'consent','') = 'done',$q$,
      $q$'consent_done', coalesce(st.docs->>'consent','') = 'done',
    'all_done',     coalesce(st.docs->>'consent','') = 'done' and coalesce(st.docs->>'travel','') in ('done','na') and coalesce(st.docs->>'medical','') in ('done','na'),$q$);
    if position('''all_done''' in d) = 0 then raise exception 'into_sign_kid: pattern not found'; end if;
    execute d;
  end if;
end $mig$;
