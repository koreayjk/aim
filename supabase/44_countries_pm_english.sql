-- ============================================================
-- 44_countries_pm_english.sql — 국가별 PM · 영문 조직도 · 말레이시아 지부
-- 실행 위치: aim 프로젝트 (lnrugwschlcesaaertgc)  (상태: 적용됨 2026-12-07, MCP)
--
--  1) 국가 목록(aim.countries): 대표가 관리자 화면에서 나라를 추가
--  2) PM = 직급 'PM' + 담당 국가(staff.country)
--       글로벌 PM/미국 PM → PM·US,  한국 PM → PM·KR
--  3) 프로젝트 지역(requests.region) = 국가 코드   GP→US, KP→KR
--  4) 재무 권한(is_finance)에 'PM' 포함
--  5) 조직도(org_members) 직책·본부를 영어로 + Johan Choi(말레이시아 지부 대표)
--  6) 공개 조직도 함수에 국가 정보 포함
--  7) 한국어 직원 이름 → 영문 (담당자·할일·교육기록·코멘트 작성자까지 함께)
-- ============================================================

-- 1) 국가 -------------------------------------------------------------
create table if not exists aim.countries (
  code       text primary key check (code ~ '^[A-Z]{2}$'),   -- ISO 2글자 (US, KR, MY …)
  name_en    text not null,
  name_ko    text,
  sort       int  not null default 0,
  created_at timestamptz not null default now()
);
alter table aim.countries enable row level security;
drop policy if exists ctry_read  on aim.countries;
drop policy if exists ctry_write on aim.countries;
create policy ctry_read  on aim.countries for select to authenticated using (aim.is_approved());
create policy ctry_write on aim.countries for all    to authenticated using (aim.is_owner()) with check (aim.is_owner());
revoke all on aim.countries from anon;
grant select, insert, update, delete on aim.countries to authenticated;
insert into aim.countries(code, name_en, name_ko, sort) values
  ('US','United States','미국',1), ('KR','Korea','한국',2), ('MY','Malaysia','말레이시아',3)
on conflict (code) do nothing;

-- 2) PM 담당 국가 -------------------------------------------------------
alter table aim.staff add column if not exists country text
  references aim.countries(code) on update cascade on delete set null;
update aim.staff set rank = 'PM', country = 'US' where rank in ('글로벌 PM','미국 PM');
update aim.staff set rank = 'PM', country = 'KR' where rank = '한국 PM';
update aim.staff set rank = 'PM'                 where rank = '프로젝트 매니저';

-- 3) 프로젝트 지역 = 국가 코드 ---------------------------------------------
update aim.requests set region = 'US' where region = 'GP';
update aim.requests set region = 'KR' where region = 'KP';
update aim.requests set region = null where region is not null and region not in (select code from aim.countries);
alter table aim.requests drop constraint if exists requests_region_fkey;
alter table aim.requests add constraint requests_region_fkey
  foreign key (region) references aim.countries(code) on update cascade on delete set null;

-- 4) 재무 권한: 'PM' 포함 (예전 이름도 계속 인정) ------------------------------
create or replace function aim.is_finance()
returns boolean language sql security definer stable set search_path = aim as $$
  select exists(select 1 from aim.staff
                 where id = auth.uid() and status = 'approved'
                   and (role = 'owner' or rank in ('PM','한국 PM','글로벌 PM','미국 PM','프로젝트 매니저')));
$$;
revoke execute on function aim.is_finance() from public, anon;
grant execute on function aim.is_finance() to authenticated;

-- 5) 조직도 영어 + 말레이시아 지부 대표 ---------------------------------------
update aim.org_members set title = case title
    when '이사장' then 'Chairman' when '부이사장' then 'Vice Chairman' when '이사' then 'Board Director'
    when '대표' then 'CEO' when '감사' then 'Auditor' when '고문' then 'Advisor' else title end;
update aim.org_members set scope = case scope
    when '한국본부' then 'Korea HQ' when '필리핀본부' then 'Philippines HQ' when '미국본부' then 'USA HQ' else scope end;
insert into aim.org_members(name, title, scope, tier, sort)
select 'Johan Choi', 'Branch Representative', 'Malaysia', 'branch', 0
where not exists (select 1 from aim.org_members where name = 'Johan Choi');

-- 6) 공개 조직도: 국가 포함 ---------------------------------------------------
create or replace function aim.org_public() returns json
  language sql stable security definer set search_path = aim as $$
  select json_build_object(
    'staff', coalesce((select json_agg(json_build_object('name',name,'rank',rank,'department',department,'country',country) order by created_at)
                       from aim.staff where status='approved' and coalesce(role,'staff') <> 'partner'), '[]'::json),
    'members', coalesce((select json_agg(json_build_object('name',name,'title',title,'scope',scope,'tier',tier) order by tier, sort)
                         from aim.org_members), '[]'::json),
    'countries', coalesce((select json_agg(json_build_object('code',code,'name',name_en) order by sort, code)
                           from aim.countries), '[]'::json)
  );
$$;
grant execute on function aim.org_public() to anon, authenticated;

-- 7) 직원 이름 영문화 -----------------------------------------------------------
do $$
declare
  m text[] := array[
    '김주엘','Juel Kim',      '박요엘','Yoel Park',     '박종민','Jongmin Park',  '박지민','Jimin Park',
    '이은총','Eunchong Lee',  '이주환','Juhwan Lee',    '정하준','Hajun Jung',    '조요셉','Joseph Cho',
    '진승용','Seungyong Jin', '최윤우','Yunwoo Choi',   '최찬수','Chansu Choi',   '하영광','Younggwang Ha',
    '이준호','Junho Lee',     '조건호','Gunho Cho'];
  i int; o text; n text;
begin
  for i in 1..array_length(m,1) by 2 loop
    o := m[i]; n := m[i+1];
    update aim.staff set name = n where name = o;
    perform aim.rename_person(o, n);                       -- 프로젝트 담당자 + 할일 담당자
    -- 교육: 완료자(done_by.name), 느낀점 작성자(notes.who), 느낀점 반응(notes.reactions)
    update aim.trainings t set
      done_by = (select coalesce(jsonb_agg(case when e->>'name' = o then jsonb_set(e,'{name}',to_jsonb(n)) else e end order by k),'[]'::jsonb)
                   from jsonb_array_elements(t.done_by) with ordinality x(e,k)),
      notes = (select coalesce(jsonb_agg(
                 (case when e->>'who' = o then jsonb_set(e,'{who}',to_jsonb(n)) else e end)
                 || case when jsonb_typeof(e->'reactions') = 'object' then jsonb_build_object('reactions',
                      (select coalesce(jsonb_object_agg(rk, (select coalesce(jsonb_agg(case when v #>> '{}' = o then to_jsonb(n) else v end), '[]'::jsonb)
                                                              from jsonb_array_elements(case when jsonb_typeof(rv)='array' then rv else '[]'::jsonb end) v)), '{}'::jsonb)
                         from jsonb_each(e->'reactions') r(rk, rv)))
                    else '{}'::jsonb end
               order by k),'[]'::jsonb)
               from jsonb_array_elements(t.notes) with ordinality x(e,k))
    where jsonb_typeof(t.done_by) = 'array' and jsonb_typeof(t.notes) = 'array'
      and (t.done_by::text like '%'||o||'%' or t.notes::text like '%'||o||'%');
    -- 프로젝트 코멘트 작성자
    update aim.requests r set comments = (
        select jsonb_agg(case when e->>'who' = o then jsonb_set(e,'{who}',to_jsonb(n)) else e end order by k)
        from jsonb_array_elements(r.comments) with ordinality x(e,k))
     where jsonb_typeof(r.comments) = 'array' and r.comments @> jsonb_build_array(jsonb_build_object('who', o));
  end loop;
end $$;

notify pgrst, 'reload schema';
