-- ============================================================
-- 74_staff_delete.sql — 승인 대기 · 접근 정지 계정을 직원 목록에서 삭제
--  · 관리자만 · 본인/대표(owner)는 삭제 불가 · 재직(승인) 중인 직원은 먼저 '접근 정지'
--  · 직원 행만 지움 (로그인 계정은 같은 프로젝트의 다른 앱과 같이 쓰므로 남김)
--    → 그 사람이 다시 로그인하면 '승인 대기'로 다시 올라옴
-- ============================================================
create or replace function aim.staff_delete(p_id uuid) returns void
  language plpgsql security definer set search_path = aim as $$
declare s aim.staff%rowtype;
begin
  if not aim.is_admin() then raise exception '관리자만 삭제할 수 있어요.' using errcode='42501'; end if;
  if p_id = auth.uid() then raise exception '본인 계정은 삭제할 수 없어요.' using errcode='22023'; end if;
  select * into s from aim.staff where id = p_id;
  if s.id is null then return; end if;
  if s.role = 'owner' then raise exception '대표 계정은 삭제할 수 없어요.' using errcode='22023'; end if;
  if s.status = 'approved' then raise exception '재직 중인 직원은 먼저 접근 정지한 뒤 삭제해 주세요.' using errcode='22023'; end if;
  delete from aim.staff where id = p_id;
end $$;
revoke all on function aim.staff_delete(uuid) from public, anon;
grant execute on function aim.staff_delete(uuid) to authenticated;
