-- ============================================================
-- 57_business_units_admins.sql — 직원 소속 회사(사업부) · 총관리자
--  · business_units: 회사(사업부) 목록. 새 회사가 생기면 여기에 한 줄 추가
--  · staff.units: 직원이 속한 회사 (복수 가능: IT · 캠프·유학 둘 다 등)
--  · staff.is_admin: 총관리자 — 매출·정산은 총관리자만
-- ============================================================
create table if not exists aim.business_units (
  key        text primary key,
  name       text not null,          -- 정식 이름 (예: IM Genesis)
  short      text not null,          -- 짧은 표시 (예: IT)
  color      text not null default '#1E3C78',
  icon       text,
  sort       int  not null default 0,
  active     boolean not null default true,
  created_at timestamptz not null default now()
);
insert into aim.business_units(key, name, short, color, icon, sort) values
  ('it',   'IM Genesis',      'IT',       '#1E3C78', '💻', 1),
  ('camp', 'INTO 캠프·유학',  '캠프·유학', '#B8731A', '🎒', 2)
on conflict (key) do nothing;

alter table aim.staff add column if not exists units    text[]  not null default '{}';
alter table aim.staff add column if not exists is_admin boolean not null default false;

-- 총관리자 판단
create or replace function aim.is_admin() returns boolean
  language sql stable security definer set search_path = aim as $$
  select exists(select 1 from aim.staff where id = auth.uid() and status = 'approved'
                and coalesce(role,'staff') <> 'partner' and (is_admin or role = 'owner'));
$$;
grant execute on function aim.is_admin() to authenticated;

-- 소속 회사 판단 (총관리자는 모든 회사)
create or replace function aim.in_unit(p_unit text) returns boolean
  language sql stable security definer set search_path = aim as $$
  select exists(select 1 from aim.staff where id = auth.uid() and status = 'approved'
                and coalesce(role,'staff') <> 'partner' and (is_admin or role = 'owner' or p_unit = any(units)));
$$;
grant execute on function aim.in_unit(text) to authenticated;

-- IM Genesis 매출·정산 (계약·금액·외부매출) → 총관리자만
create or replace function aim.is_finance() returns boolean
  language sql stable security definer set search_path = aim as $$
  select aim.is_admin();
$$;

-- 캠프 권한: 총관리자 = 재정(매출·정산 포함), 캠프 소속 = 운영, 파트너 = 파트너
create or replace function aim.into_level() returns text
  language sql stable security definer set search_path = aim as $$
  select case
           when s.status <> 'approved' then null
           when s.role = 'partner' then 'partner'
           when s.is_admin or s.role = 'owner' then 'finance'
           when 'camp' = any(s.units) or s.into_role in ('ops','finance') then 'ops'
           else null end
    from aim.staff s where s.id = auth.uid();
$$;

create or replace function aim.into_people()
returns table(id uuid, name text, role text, partner_kind text, partner_org text)
  language sql stable security definer set search_path = aim as $$
  select s.id, s.name, s.role, s.partner_kind, s.partner_org from aim.staff s
   where aim.into_ops() and s.status = 'approved'
     and (s.role in ('partner','owner') or s.is_admin or s.into_role is not null or 'camp' = any(s.units))
   order by s.name;
$$;

-- 직원 관리(승인·소속·직급 변경)는 총관리자
drop policy if exists staff_owner_update on aim.staff;
create policy staff_owner_update on aim.staff for update using (aim.is_admin()) with check (aim.is_admin());

alter table aim.business_units enable row level security;
drop policy if exists bu_read on aim.business_units;
create policy bu_read on aim.business_units for select using (aim.is_approved());
drop policy if exists bu_write on aim.business_units;
create policy bu_write on aim.business_units for all using (aim.is_admin()) with check (aim.is_admin());
grant select on aim.business_units to authenticated;
grant insert, update, delete on aim.business_units to authenticated;

-- 총관리자 3명
update aim.staff set is_admin = true
 where lower(email) in ('koreayjk@gmail.com','jeonmihwa911@gmail.com','kanghyeon0626@gmail.com');

-- 기존 직원 소속 채우기 (처음 한 번): IT 부서·PM·대표 → IT, 캠프 권한 → 캠프·유학
update aim.staff s set units = (
    select coalesce(array_agg(u order by u desc), '{}') from (
      select 'it' u where s.department is not null or s.rank in ('PM','한국 PM','글로벌 PM','미국 PM','프로젝트 매니저','대표','디자인 디렉터','테크 디렉터','마케팅 디렉터') or s.role = 'owner'
      union select 'camp' where s.into_role in ('ops','finance') or s.role = 'owner') x)
 where s.units = '{}' and coalesce(s.role,'staff') <> 'partner';

notify pgrst, 'reload schema';
