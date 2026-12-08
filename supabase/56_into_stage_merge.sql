-- ============================================================
-- 56_into_stage_merge.sql — 캠프생 진행 단계 정리
--  접수·상담(consult) → 계약금 입금(deposit) → 완납(paid) → 출국 체크(prep) → 종료(done) / 보류·취소(hold)
--  예전 값 inquiry → consult, onsite → prep 으로 자동 합침 (파트너 등록 등 기존 경로 포함)
-- ============================================================
create or replace function aim.into_stage_norm() returns trigger language plpgsql set search_path = aim as $$
begin
  if new.stage = 'inquiry' then new.stage := 'consult'; end if;
  if new.stage = 'onsite'  then new.stage := 'prep';    end if;
  return new;
end $$;
drop trigger if exists into_stage_norm on aim.into_students;
create trigger into_stage_norm before insert or update of stage on aim.into_students
  for each row execute function aim.into_stage_norm();
alter table aim.into_students alter column stage set default 'consult';
update aim.into_students set stage = 'consult' where stage = 'inquiry';
update aim.into_students set stage = 'prep'    where stage = 'onsite';
