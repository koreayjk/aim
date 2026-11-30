-- ============================================================
-- 40_into_camp.sql
-- 캠프(INTO Global Education) 사업부 — INTO 상담관리(into.html)
--  · 학생·학부모 상담 + 출국 서류 테이블
--  · 권한: 대표(owner) / 캠프 운영(into_role='ops') / 캠프 재정(into_role='finance')
--          / 파트너(role='partner' = 상담실장·학원장)
--  · 보안 수정: 파트너 계정은 기존 의뢰·견적·계약·교육·조직도에 접근 불가
-- 실행 위치: aim 프로젝트 (lnrugwschlcesaaertgc)
-- ============================================================

-- 1) 직원 테이블에 캠프 권한·파트너 정보
alter table aim.staff add column if not exists into_role    text;   -- null | 'ops' | 'finance'
alter table aim.staff add column if not exists partner_kind text;   -- 'B2C'(개인 상담실장) | 'B2B'(학원)
alter table aim.staff add column if not exists partner_org  text;   -- 학원명 등
do $$ begin
  alter table aim.staff add constraint staff_into_role_chk check (into_role is null or into_role in ('ops','finance'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table aim.staff add constraint staff_partner_kind_chk check (partner_kind is null or partner_kind in ('B2C','B2B'));
exception when duplicate_object then null; end $$;

-- 2) 보안: "승인된 직원" 판별에서 파트너 제외
--    (기존 의뢰·견적·계약·교육·조직도·직원목록 정책이 모두 이 함수를 씀)
create or replace function aim.is_approved() returns boolean
  language sql stable security definer set search_path = aim as $$
  select exists(select 1 from aim.staff
                where id = auth.uid() and status = 'approved' and coalesce(role,'staff') <> 'partner');
$$;

-- 조직도 공개 함수에서도 파트너 제외
create or replace function aim.org_public() returns json
  language sql stable security definer set search_path = aim as $$
  select json_build_object(
    'staff', coalesce((select json_agg(json_build_object('name',name,'rank',rank,'department',department) order by created_at)
                       from aim.staff where status='approved' and coalesce(role,'staff') <> 'partner'), '[]'::json),
    'members', coalesce((select json_agg(json_build_object('name',name,'title',title,'scope',scope,'tier',tier) order by tier, sort)
                         from aim.org_members), '[]'::json)
  );
$$;

-- 3) 캠프 권한 판별
create or replace function aim.into_level() returns text
  language sql stable security definer set search_path = aim as $$
  select case
           when s.status <> 'approved' then null
           when s.role = 'owner'       then 'finance'
           when s.role = 'partner'     then 'partner'
           when s.into_role in ('ops','finance') then s.into_role
           else null end
  from aim.staff s where s.id = auth.uid();
$$;
create or replace function aim.into_ops() returns boolean
  language sql stable security definer set search_path = aim as $$
  select coalesce(aim.into_level() in ('ops','finance'), false);
$$;
grant execute on function aim.into_level() to authenticated;
grant execute on function aim.into_ops()   to authenticated;

-- 4) 학생·학부모 상담 테이블
create table if not exists aim.into_students (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(name) between 1 and 80),
  grade       text,
  program     text,
  stage       text not null default 'inquiry'
              check (stage in ('inquiry','consult','deposit','paid','prep','onsite','done','hold')),
  parent      text,
  phone       text,
  channel     text,
  source      text,
  partner_id  uuid references aim.staff(id) on delete set null,   -- 소개한 파트너 계정
  partner_note text,                                              -- 계정 없는 소개자 이름
  owner       text,                                               -- 담당자 이름
  region      text default 'KR' check (region in ('KR','US')),
  pay         text default '미납',
  next        text,
  next_date   date,
  docs        jsonb not null default '{}'::jsonb,
  log         jsonb not null default '[]'::jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid default auth.uid()
);
create index if not exists into_students_partner_idx on aim.into_students(partner_id);
create index if not exists into_students_stage_idx   on aim.into_students(stage);

alter table aim.into_students enable row level security;
drop policy if exists ist_ops_all on aim.into_students;
create policy ist_ops_all on aim.into_students for all to authenticated
  using (aim.into_ops()) with check (aim.into_ops());
-- 파트너는 테이블에 직접 접근하지 않고 아래 함수(into_partner_*)로만 조회·등록

create or replace function aim.into_touch() returns trigger
  language plpgsql set search_path = aim as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists into_students_touch on aim.into_students;
create trigger into_students_touch before update on aim.into_students
  for each row execute function aim.into_touch();

-- 5) 목록 설정(프로그램·담당자·유입 경로)
create table if not exists aim.into_config (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);
alter table aim.into_config enable row level security;
drop policy if exists icfg_read  on aim.into_config;
drop policy if exists icfg_write on aim.into_config;
create policy icfg_read  on aim.into_config for select to authenticated using (aim.into_level() is not null);
create policy icfg_write on aim.into_config for all    to authenticated using (aim.into_ops()) with check (aim.into_ops());

insert into aim.into_config(key, value) values
 ('options', jsonb_build_object(
   'programs', jsonb_build_array('2026 가을 스쿨링','2027 겨울 스쿨링 1차','2027 겨울 스쿨링 2차','보딩 프로그램','블린 트랙','미국 유학','비전트립'),
   'owners',   jsonb_build_array('본사 상담팀','모세','줄리엣','윌리엄','에녹','유니스'),
   'sources',  jsonb_build_array('유튜브 미국 유학 LIVE','블로그','인스타그램','지인 소개','설명회','상담실장 소개 (B2C)','학원 연계 (B2B)','IM선교회','재참가','기타')))
on conflict (key) do nothing;

-- 6) 파트너 전용 함수 — 본인 소개 학생만, 필요한 칸만
create or replace function aim.into_partner_list()
returns table(id uuid, name text, grade text, program text, stage text, pay text,
              docs_done int, docs_total int, created_at timestamptz)
  language sql stable security definer set search_path = aim as $$
  select s.id, s.name, s.grade, s.program, s.stage, s.pay,
         (select count(*)::int from unnest(array['passport','esta','intl','dom','um','ins','consent']) k
           where s.docs->>k = 'done'),
         (select count(*)::int from unnest(array['passport','esta','intl','dom','um','ins','consent']) k
           where coalesce(s.docs->>k,'todo') <> 'na'),
         s.created_at
  from aim.into_students s
  where aim.into_level() = 'partner' and s.partner_id = auth.uid()
  order by s.created_at desc;
$$;

create or replace function aim.into_partner_add(p jsonb) returns uuid
  language plpgsql security definer set search_path = aim as $$
declare v_id uuid; v_kind text; v_name text;
begin
  if aim.into_level() is distinct from 'partner' then
    raise exception '파트너 계정만 사용할 수 있습니다.' using errcode = '42501';
  end if;
  v_name := btrim(coalesce(p->>'name',''));
  if v_name = '' or length(v_name) > 80 then
    raise exception '학생 이름을 확인해 주세요.' using errcode = '22023';
  end if;
  if (select count(*) from aim.into_students where partner_id = auth.uid() and created_at > now() - interval '1 hour') >= 30 then
    raise exception '등록이 너무 많습니다. 잠시 후 다시 시도해 주세요.' using errcode = 'P0001';
  end if;
  select partner_kind into v_kind from aim.staff where id = auth.uid();
  insert into aim.into_students(name, grade, program, stage, parent, phone, channel, source, partner_id, next, log, created_by)
  values (v_name,
          left(p->>'grade', 40), left(p->>'program', 80), 'inquiry',
          left(p->>'parent', 80), left(p->>'phone', 40), left(p->>'channel', 40),
          case when v_kind = 'B2B' then '학원 연계 (B2B)' else '상담실장 소개 (B2C)' end,
          auth.uid(), left(p->>'memo', 300),
          jsonb_build_array(jsonb_build_object('at', now(), 'by', auth.uid(), 'text', '파트너 소개 등록'
              || case when coalesce(p->>'memo','') <> '' then E'\n' || left(p->>'memo', 1000) else '' end)),
          auth.uid())
  returning id into v_id;
  return v_id;
end $$;

revoke all on function aim.into_partner_list()     from public, anon;
revoke all on function aim.into_partner_add(jsonb) from public, anon;
grant execute on function aim.into_partner_list()     to authenticated;
grant execute on function aim.into_partner_add(jsonb) to authenticated;

-- 7) 캠프 화면에서 쓸 사람 목록(이름만) — 운영 권한자용
create or replace function aim.into_people()
returns table(id uuid, name text, role text, partner_kind text, partner_org text)
  language sql stable security definer set search_path = aim as $$
  select s.id, s.name, s.role, s.partner_kind, s.partner_org from aim.staff s
  where aim.into_ops() and s.status = 'approved'
    and (s.role = 'partner' or s.role = 'owner' or s.into_role is not null)
  order by s.name;
$$;
revoke all on function aim.into_people() from public, anon;
grant execute on function aim.into_people() to authenticated;

grant select, insert, update, delete on aim.into_students to authenticated;
grant select, insert, update, delete on aim.into_config   to authenticated;
revoke all on aim.into_students from anon;
revoke all on aim.into_config   from anon;
