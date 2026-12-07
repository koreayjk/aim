-- ============================================================
-- 48_staff_request_access.sql — 다른 앱(svm)으로 먼저 가입한 계정도 직원 승인 목록에 보이게
--  · 원인: handle_new_user()가 app='svm' 가입자는 staff 행을 만들지 않음
--          → 같은 이메일로 관리자 페이지에 로그인하면 '승인 대기'만 보이고 목록에는 안 나옴
--  · staff_request_access(): 관리자 페이지에 로그인했는데 staff 행이 없으면 '승인 대기'로 등록
--  · Johan Choi: 말레이시아 PM으로 승인, 조직도의 Branch Representative 항목 삭제
-- ============================================================
create or replace function aim.staff_request_access() returns void
  language plpgsql security definer set search_path = aim as $$
declare u record;
begin
  if auth.uid() is null then return; end if;
  select id, email, raw_user_meta_data->>'name' as name into u from auth.users where id = auth.uid();
  if u.id is null then return; end if;
  insert into aim.staff(id, email, name) values (u.id, u.email, nullif(btrim(u.name),''))
  on conflict (id) do nothing;
end $$;
revoke all on function aim.staff_request_access() from public, anon;
grant execute on function aim.staff_request_access() to authenticated;

insert into aim.staff(id, email, name, status, rank, country)
select u.id, u.email, 'Johan Choi', 'approved', 'PM', 'MY'
  from auth.users u where lower(u.email) = 'imtv2414@gmail.com'
on conflict (id) do update set name = 'Johan Choi', status = 'approved', rank = 'PM', country = 'MY';

delete from aim.org_members where name = 'Johan Choi' and tier = 'branch';
