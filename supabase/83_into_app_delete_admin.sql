-- 83: 온라인 신청서 삭제는 관리자(대표·관리자 계정)만
-- 지금까지는 캠프 담당자 누구나 조회·수정·삭제가 가능했음 (iap_ops = ALL).
-- 조회·추가·수정은 그대로 캠프 담당자, 삭제만 관리자(into_level() = 'finance')로 좁힘.
-- 자동 정리 함수(into_purge_old_apps)는 SECURITY DEFINER라 영향 없음.

drop policy if exists iap_ops on aim.into_applications;
drop policy if exists iap_sel on aim.into_applications;
drop policy if exists iap_ins on aim.into_applications;
drop policy if exists iap_upd on aim.into_applications;
drop policy if exists iap_del_admin on aim.into_applications;

create policy iap_sel on aim.into_applications for select using (aim.into_ops());
create policy iap_ins on aim.into_applications for insert with check (aim.into_ops());
create policy iap_upd on aim.into_applications for update using (aim.into_ops()) with check (aim.into_ops());
create policy iap_del_admin on aim.into_applications for delete using (aim.into_level() = 'finance');
