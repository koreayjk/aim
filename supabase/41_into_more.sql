-- ============================================================
-- 41_into_more.sql
-- INTO 캠프: 캠프·세미나 차수 / 업무보드 / 매뉴얼·자료실 / 입금·미수 / 파트너 커미션
--  · 운영(ops·finance·owner): 차수·업무·매뉴얼
--  · 재정(finance·owner)만: 입금·미수·커미션
--  · 파트너: 본인 커미션·공개 홍보자료만 (함수로)
-- 실행 위치: aim 프로젝트 (lnrugwschlcesaaertgc)
-- ============================================================

create or replace function aim.into_fin() returns boolean
  language sql stable security definer set search_path = aim as $$
  select coalesce(aim.into_level() = 'finance', false);
$$;
grant execute on function aim.into_fin() to authenticated;

-- 학생: 출국 행정 대행 선택 + 항공편 메모
alter table aim.into_students add column if not exists agency jsonb not null default '{}'::jsonb;  -- {"flight":true,"esta":true,"ins":false}
alter table aim.into_students add column if not exists flight text;

-- 1) 캠프·세미나 차수
create table if not exists aim.into_programs (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null default 'camp' check (kind in ('camp','seminar')),
  title       text not null check (length(title) between 1 and 120),
  start_date  date,
  end_date    date,
  status      text not null default '준비 중',
  capacity    int,
  price_student  numeric,
  price_guardian numeric,
  location    text,
  schedule    text,
  notes       text,
  checklist   jsonb not null default '[]'::jsonb,   -- [{"t":"포스터","who":"본사","done":true}]
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- 2) 업무보드
create table if not exists aim.into_tasks (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (length(title) between 1 and 200),
  owner       text,
  region      text default 'KR' check (region in ('KR','US')),
  program     text,
  due         date,
  status      text not null default 'todo' check (status in ('todo','doing','review','done')),
  memo        text,
  done_at     timestamptz,
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- 3) 매뉴얼·자료실
create table if not exists aim.into_docs (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null default 'manual' check (kind in ('manual','resource')),
  title       text not null check (length(title) between 1 and 200),
  category    text,
  status      text not null default '초안',
  url         text check (url is null or url ~ '^https://'),
  body        text,
  partner_visible boolean not null default false,
  updated_by  uuid default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- 4) 입금·청구 (재정 전용)
create table if not exists aim.into_payments (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null references aim.into_students(id) on delete cascade,
  kind        text not null check (kind in ('charge','receipt','refund')),
  label       text,
  amount      numeric not null check (amount >= 0),
  paid_at     date default current_date,
  memo        text,
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now()
);
create index if not exists into_payments_student_idx on aim.into_payments(student_id);

-- 5) 파트너 커미션 (재정 전용, 금액 = 실수령 보장액 KRW)
create table if not exists aim.into_commissions (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid references aim.into_students(id) on delete set null,
  partner_id  uuid references aim.staff(id) on delete set null,
  payee_name  text,
  payee_kind  text check (payee_kind is null or payee_kind in ('B2C','B2B')),
  net_amount  numeric not null check (net_amount >= 0),
  status      text not null default '대기' check (status in ('대기','지급 예정','지급 완료','제외')),
  due_date    date,
  paid_at     date,
  memo        text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists into_commissions_partner_idx on aim.into_commissions(partner_id);

-- updated_at 자동
do $$ declare t text; begin
  foreach t in array array['into_programs','into_tasks','into_docs','into_commissions'] loop
    execute format('drop trigger if exists %I on aim.%I', t||'_touch', t);
    execute format('create trigger %I before update on aim.%I for each row execute function aim.into_touch()', t||'_touch', t);
  end loop;
end $$;

-- RLS
alter table aim.into_programs    enable row level security;
alter table aim.into_tasks       enable row level security;
alter table aim.into_docs        enable row level security;
alter table aim.into_payments    enable row level security;
alter table aim.into_commissions enable row level security;
drop policy if exists ipg_ops on aim.into_programs;    create policy ipg_ops on aim.into_programs    for all to authenticated using (aim.into_ops()) with check (aim.into_ops());
drop policy if exists itk_ops on aim.into_tasks;       create policy itk_ops on aim.into_tasks       for all to authenticated using (aim.into_ops()) with check (aim.into_ops());
drop policy if exists idc_ops on aim.into_docs;        create policy idc_ops on aim.into_docs        for all to authenticated using (aim.into_ops()) with check (aim.into_ops());
drop policy if exists ipy_fin on aim.into_payments;    create policy ipy_fin on aim.into_payments    for all to authenticated using (aim.into_fin()) with check (aim.into_fin());
drop policy if exists icm_fin on aim.into_commissions; create policy icm_fin on aim.into_commissions for all to authenticated using (aim.into_fin()) with check (aim.into_fin());

grant select, insert, update, delete on aim.into_programs, aim.into_tasks, aim.into_docs, aim.into_payments, aim.into_commissions to authenticated;
revoke all on aim.into_programs, aim.into_tasks, aim.into_docs, aim.into_payments, aim.into_commissions from anon;

-- 파트너: 본인 커미션
create or replace function aim.into_partner_commissions()
returns table(id uuid, student_name text, program text, net_amount numeric, status text, due_date date, paid_at date)
  language sql stable security definer set search_path = aim as $$
  select c.id, s.name, s.program, c.net_amount, c.status, c.due_date, c.paid_at
  from aim.into_commissions c left join aim.into_students s on s.id = c.student_id
  where aim.into_level() = 'partner' and c.partner_id = auth.uid() and c.status <> '제외'
  order by coalesce(c.due_date, c.created_at::date) desc;
$$;
-- 파트너: 공개 홍보자료
create or replace function aim.into_partner_resources()
returns table(id uuid, title text, category text, url text, body text, updated_at timestamptz)
  language sql stable security definer set search_path = aim as $$
  select d.id, d.title, d.category, d.url, d.body, d.updated_at from aim.into_docs d
  where aim.into_level() = 'partner' and d.partner_visible
  order by d.updated_at desc;
$$;
revoke all on function aim.into_partner_commissions() from public, anon;
revoke all on function aim.into_partner_resources()   from public, anon;
grant execute on function aim.into_partner_commissions() to authenticated;
grant execute on function aim.into_partner_resources()   to authenticated;
