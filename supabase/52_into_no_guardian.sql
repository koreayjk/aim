-- 52_into_no_guardian.sql — 인솔자·현지 보호자 정보가 필요 없는 차수(비전트립 등)
alter table aim.into_programs add column if not exists no_guardian boolean not null default false;
update aim.into_programs set no_guardian = true where title = '비전트립';
notify pgrst, 'reload schema';
