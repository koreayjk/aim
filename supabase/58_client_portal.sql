-- =============================================================
-- 58 · 고객 진행 페이지 (status.html) 확장
--   · 단계 템플릿 (작업 종류별 단계 + 단계마다 기본 "우리가 할 일 / 고객님께 필요한 것")
--   · 프로젝트별 단계 변경 (requests.stages)
--   · 고객에게 보이는 항목 (client_items), 납품물 (deliverables), 고객 대화 (client_comments)
--   · 링크(public_token)로만 접근하는 공개 함수 + 고객 파일 올리기
--   · 고객이 댓글·자료를 올리면 직원에게만 알림 (aim-notify 'client')
-- =============================================================

-- ---------- 단계 템플릿 ----------
create table if not exists aim.pipeline_templates (
  name        text primary key,                 -- = requests.request_type (예: 홈페이지)
  kind        text not null default 'single' check (kind in ('single','batch')),
  stages      jsonb not null default '[]',      -- [{name, desc, we:[..], client:[..]}]
  unit_stages jsonb not null default '[]',      -- batch: 납품물 1개의 단계 이름들
  sort        int  not null default 0,
  active      boolean not null default true,
  updated_at  timestamptz not null default now()
);
alter table aim.pipeline_templates enable row level security;
drop policy if exists pt_read on aim.pipeline_templates;
create policy pt_read on aim.pipeline_templates for select using (aim.is_approved());
drop policy if exists pt_write on aim.pipeline_templates;
create policy pt_write on aim.pipeline_templates for all using (aim.is_admin()) with check (aim.is_admin());

insert into aim.pipeline_templates(name,kind,sort,stages,unit_stages) values
('홈페이지','single',1,'[
 {"name":"접수·견적","desc":"의뢰 내용을 확인하고 견적을 드려요","we":["요청 내용 검토","견적서 보내기"],"client":["견적 확인"]},
 {"name":"계약","desc":"계약과 계약금 확인","we":["계약서 보내기","필요한 자료 목록 안내"],"client":["계약서 확인·서명","계약금 입금"]},
 {"name":"개발","desc":"자료를 받아 디자인하고 전체 페이지를 만들어요","we":["메인 디자인 시안","전체 페이지 제작","모바일 화면","문의 폼·기능"],"client":["로고 파일","회사·단체 소개 문구","사진","메뉴별 내용","디자인 확인·의견"]},
 {"name":"검수","desc":"고객님이 확인하고 수정 요청을 주세요","we":["수정 사항 반영"],"client":["사이트 확인 후 수정 요청"]},
 {"name":"오픈","desc":"도메인을 연결하고 공개해요","we":["도메인 연결","검색 등록"],"client":["도메인 정보 (보유 시)"]},
 {"name":"완료","desc":"작업 완료","we":[],"client":[]}]','[]'),
('어플','single',2,'[
 {"name":"접수·견적","desc":"의뢰 내용을 확인하고 견적을 드려요","we":["요청 내용 검토","견적서 보내기"],"client":["견적 확인"]},
 {"name":"계약","desc":"계약과 계약금 확인","we":["계약서 보내기"],"client":["계약서 확인·서명","계약금 입금"]},
 {"name":"기획","desc":"화면과 기능을 정리해요","we":["기능 목록·화면 흐름 정리"],"client":["기능 목록 확인","로고·아이콘 자료"]},
 {"name":"개발","desc":"화면을 디자인하고 앱을 만들어요","we":["주요 화면 디자인","앱 개발"],"client":["디자인 확인·의견"]},
 {"name":"테스트","desc":"직접 써 보고 의견을 주세요","we":["테스트 버전 공유"],"client":["테스트 후 의견"]},
 {"name":"스토어 출시","desc":"App Store · Google Play에 올려요","we":["스토어 등록·심사"],"client":["개발자 계정 정보","앱 설명·스크린샷 확인"]},
 {"name":"완료","desc":"작업 완료","we":[],"client":[]}]','[]'),
('홍보물','single',3,'[
 {"name":"접수·견적","desc":"의뢰 내용을 확인하고 견적을 드려요","we":["견적서 보내기"],"client":["견적 확인"]},
 {"name":"계약","desc":"계약과 계약금 확인","we":[],"client":["계약금 입금"]},
 {"name":"시안","desc":"디자인 시안을 보여 드려요","we":["디자인 시안"],"client":["문구·사진 자료","로고 파일"]},
 {"name":"수정","desc":"의견을 반영해요","we":["수정 반영"],"client":["시안 의견"]},
 {"name":"인쇄·납품","desc":"인쇄하고 전달해요","we":["인쇄 발주","납품"],"client":["최종 확인 (인쇄 전)","받을 주소"]},
 {"name":"완료","desc":"작업 완료","we":[],"client":[]}]','[]'),
('영상','single',4,'[
 {"name":"접수·견적","desc":"의뢰 내용을 확인하고 견적을 드려요","we":["견적서 보내기"],"client":["견적 확인"]},
 {"name":"계약","desc":"계약과 계약금 확인","we":[],"client":["계약금 입금"]},
 {"name":"기획·대본","desc":"내용과 대본을 정리해요","we":["기획안·대본 작성"],"client":["전달할 내용·참고 영상","대본 확인"]},
 {"name":"촬영·소스","desc":"촬영하거나 소스를 모아요","we":["촬영·소스 준비"],"client":["사진·영상 자료","로고 파일"]},
 {"name":"편집","desc":"편집해서 1차 영상을 보여 드려요","we":["1차 편집본"],"client":[]},
 {"name":"수정","desc":"의견을 반영해요","we":["수정 반영"],"client":["1차 영상 의견"]},
 {"name":"납품","desc":"최종 영상을 전달해요","we":["최종 파일 전달"],"client":["최종 확인"]},
 {"name":"완료","desc":"작업 완료","we":[],"client":[]}]','[]'),
('영상 정기','batch',5,'[
 {"name":"접수·견적","desc":"의뢰 내용을 확인하고 견적을 드려요","we":["견적서 보내기"],"client":["견적 확인"]},
 {"name":"계약","desc":"계약과 제작 일정 확정","we":["월별 제작 일정 안내"],"client":["계약금 입금","주제 목록·참고 자료"]},
 {"name":"제작 진행","desc":"편마다 기획 → 제작 → 확인 → 납품으로 진행해요","we":[],"client":[]},
 {"name":"완료","desc":"모든 영상 납품 완료","we":[],"client":[]}]','["기획","제작","고객 확인","수정","납품"]')
on conflict (name) do nothing;

-- ---------- 프로젝트별 단계 (없으면 템플릿 단계) ----------
alter table aim.requests add column if not exists stages jsonb;

-- ---------- 고객에게 보이는 항목 ----------
create table if not exists aim.client_items (
  id             bigserial primary key,
  request_id     bigint not null references aim.requests(id) on delete cascade,
  deliverable_id bigint,
  stage          text,
  side           text not null check (side in ('we','client')),
  title          text not null check (length(title) between 1 and 200),
  note           text,
  done           boolean not null default false,
  done_at        timestamptz,
  answer         text,
  files          jsonb not null default '[]',
  submitted_at   timestamptz,
  sort           int not null default 0,
  created_at     timestamptz not null default now()
);
create index if not exists client_items_req on aim.client_items(request_id);

-- ---------- 납품물 (여러 편·정기 작업) ----------
create table if not exists aim.deliverables (
  id          bigserial primary key,
  request_id  bigint not null references aim.requests(id) on delete cascade,
  batch       text,                                   -- 예: 2026-12, 1회차
  no          int,
  title       text not null check (length(title) between 1 and 200),
  stage       text,
  due         date,
  url         text,
  note        text,
  sort        int not null default 0,
  done_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists deliverables_req on aim.deliverables(request_id);
alter table aim.client_items drop constraint if exists client_items_deliv_fk;
alter table aim.client_items add constraint client_items_deliv_fk foreign key (deliverable_id) references aim.deliverables(id) on delete cascade;

-- ---------- 고객 대화 ----------
create table if not exists aim.client_comments (
  id             bigserial primary key,
  request_id     bigint not null references aim.requests(id) on delete cascade,
  stage          text,
  deliverable_id bigint references aim.deliverables(id) on delete cascade,
  author         text not null check (author in ('client','staff')),
  name           text,
  staff_id       uuid,
  body           text not null check (length(body) between 1 and 2000),
  files          jsonb not null default '[]',
  seen_at        timestamptz,
  created_at     timestamptz not null default now()
);
create index if not exists client_comments_req on aim.client_comments(request_id, created_at);

alter table aim.client_items    enable row level security;
alter table aim.deliverables    enable row level security;
alter table aim.client_comments enable row level security;
do $$ declare t text; begin
  foreach t in array array['client_items','deliverables','client_comments'] loop
    execute format('drop policy if exists %1$s_staff on aim.%1$s', t);
    execute format('create policy %1$s_staff on aim.%1$s for all using (aim.is_approved()) with check (aim.is_approved())', t);
  end loop;
end $$;
grant select, insert, update, delete on aim.pipeline_templates, aim.client_items, aim.deliverables, aim.client_comments to authenticated;
grant usage, select on all sequences in schema aim to authenticated;

-- 링크 새로 만들기: 총관리자도 가능 (기존: 대표만)
create or replace function aim.req_guard()
 returns trigger language plpgsql security definer set search_path to 'aim' as $function$
declare
  ip   text;
  ipn  integer;
  tot  integer;
begin
  if tg_op = 'UPDATE' then
    if new.deleted_at is distinct from old.deleted_at and not aim.is_owner() then
      raise exception '휴지통 이동·복구는 대표만 할 수 있습니다.' using errcode = '42501';
    end if;
    if new.public_token is distinct from old.public_token and not aim.is_admin() then
      new.public_token := old.public_token;
    end if;
    return new;
  end if;
  if aim.is_approved() then
    new.hp := null;
    return new;
  end if;
  if coalesce(new.hp,'') <> '' then
    return null;
  end if;
  new.created_at := now();
  new.status := '접수·견적';      new.source := 'web';
  new.assignee := null;            new.region := null;
  new.done_at := null;             new.hold_reason := null;
  new.notes := null;  new.site_url := null;  new.due_date := null;
  new.checklist := '[]'::jsonb;  new.comments := '[]'::jsonb;  new.stage_due := '{}'::jsonb;
  new.quote_no := null; new.quoted_at := null; new.quote_status := null; new.quote_data := null;
  new.deleted_at := null; new.deleted_by := null;
  new.stages := null;
  new.public_token := coalesce(new.public_token, gen_random_uuid());
  if coalesce(new.dba,'') not in ('@IM','무역','캠프','여행') then new.dba := '@IM'; end if;
  new.attachments := coalesce((
      select jsonb_agg(e) from (
        select e from jsonb_array_elements(case when jsonb_typeof(new.attachments)='array' then new.attachments else '[]'::jsonb end) e
        where jsonb_typeof(e)='object' and e->>'path' like 'req/%'
        limit 10) s), '[]'::jsonb);
  if length(row_to_json(new)::text) > 60000 then
    raise exception '내용이 너무 깁니다. 줄여서 다시 보내 주세요.' using errcode = '22001';
  end if;
  begin
    ip := btrim(split_part(coalesce((current_setting('request.headers', true))::json->>'x-forwarded-for',''), ',', 1));
  exception when others then ip := '';
  end;
  new.client_ip := case when ip <> '' then md5(ip || 'aim-salt-2026') end;
  if new.client_ip is not null then
    select count(*) into ipn from aim.requests
     where client_ip = new.client_ip and created_at > now() - interval '1 hour';
    if ipn >= 5 then
      raise exception '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.' using errcode = 'P0001';
    end if;
  end if;
  select count(*) into tot from aim.requests where source = 'web' and created_at > now() - interval '1 hour';
  if tot >= 40 then
    raise exception '요청이 많아 잠시 접수를 멈췄습니다. 잠시 후 다시 시도해 주세요.' using errcode = 'P0001';
  end if;
  new.hp := null;
  return new;
end $function$;

-- ---------- 공개 함수 (링크 토큰으로만) ----------
create or replace function aim.public_status(p_token uuid)
 returns json language sql stable security definer set search_path to 'aim' as $$
  select json_build_object(
    'org_name',     r.org_name,
    'request_type', coalesce(r.request_type,'홈페이지'),
    'kind',         coalesce(t.kind,'single'),
    'status',       coalesce(r.status,'접수·견적'),
    'stages',       coalesce(r.stages, (select jsonb_agg(s->>'name') from jsonb_array_elements(t.stages) s)),
    'stage_desc',   (select jsonb_object_agg(s->>'name', coalesce(s->>'desc','')) from jsonb_array_elements(coalesce(t.stages,'[]'::jsonb)) s),
    'unit_stages',  coalesce(t.unit_stages,'[]'::jsonb),
    'stage_due',    coalesce(r.stage_due,'{}'::jsonb),
    'site_url',     r.site_url,
    'created_at',   r.created_at,
    'done_at',      r.done_at,
    'dba',          r.dba,
    'hold_reason',  case when r.status in ('보류','취소') then r.hold_reason end,
    'tasks_total',  (select count(*) from jsonb_array_elements(coalesce(r.checklist,'[]'::jsonb))),
    'tasks_done',   (select count(*) from jsonb_array_elements(coalesce(r.checklist,'[]'::jsonb)) e
                      where e->>'s' = '끝' or e->>'d' = 'true'),
    'items', coalesce((select json_agg(json_build_object('id',i.id,'stage',i.stage,'side',i.side,'title',i.title,'note',i.note,
                 'done',i.done,'answer',i.answer,'files',(select coalesce(jsonb_agg(jsonb_build_object('name',f->>'name')),'[]'::jsonb) from jsonb_array_elements(i.files) f),
                 'submitted_at',i.submitted_at,'deliverable_id',i.deliverable_id) order by i.sort, i.id)
               from aim.client_items i where i.request_id = r.id),'[]'),
    'deliverables', coalesce((select json_agg(json_build_object('id',d.id,'batch',d.batch,'no',d.no,'title',d.title,'stage',d.stage,
                 'due',d.due,'url',d.url,'note',d.note,'done_at',d.done_at) order by d.batch desc nulls last, d.no, d.sort, d.id)
               from aim.deliverables d where d.request_id = r.id),'[]'),
    'comments', coalesce((select json_agg(json_build_object('id',c.id,'stage',c.stage,'deliverable_id',c.deliverable_id,'author',c.author,
                 'name',c.name,'body',c.body,'files',(select coalesce(jsonb_agg(jsonb_build_object('name',f->>'name')),'[]'::jsonb) from jsonb_array_elements(c.files) f),
                 'created_at',c.created_at) order by c.created_at)
               from (select * from aim.client_comments where request_id = r.id order by created_at desc limit 300) c),'[]'))
  from aim.requests r
  left join aim.pipeline_templates t on t.name = coalesce(r.request_type,'홈페이지')
  where r.public_token = p_token and r.deleted_at is null;
$$;

-- 고객이 올린 파일 목록 정리 (자기 링크 폴더 안의 파일만)
create or replace function aim._client_files(p_token uuid, p_files jsonb)
 returns jsonb language sql immutable as $$
  select coalesce((select jsonb_agg(jsonb_build_object('path',f->>'path','name',left(coalesce(f->>'name','file'),120),
           'size',(f->>'size')::bigint,'type',left(coalesce(f->>'type',''),80)))
    from (select f from jsonb_array_elements(case when jsonb_typeof(p_files)='array' then p_files else '[]'::jsonb end) f
          where jsonb_typeof(f)='object' and f->>'path' like 'client/'||p_token::text||'/%' limit 10) s),'[]'::jsonb);
$$;

create or replace function aim.public_comment(p_token uuid, p_body text, p_name text default null,
  p_stage text default null, p_deliverable bigint default null, p_files jsonb default '[]')
 returns json language plpgsql security definer set search_path to 'aim' as $$
declare r aim.requests; n int; c aim.client_comments;
begin
  select * into r from aim.requests where public_token = p_token and deleted_at is null;
  if not found then raise exception '링크를 찾을 수 없어요.' using errcode='P0002'; end if;
  if coalesce(btrim(p_body),'') = '' then raise exception '내용을 입력해 주세요.' using errcode='22023'; end if;
  select count(*) into n from aim.client_comments where request_id = r.id and author='client' and created_at > now() - interval '1 hour';
  if n >= 30 then raise exception '잠시 후 다시 시도해 주세요.' using errcode='P0001'; end if;
  if p_deliverable is not null and not exists(select 1 from aim.deliverables where id=p_deliverable and request_id=r.id) then
    p_deliverable := null;
  end if;
  insert into aim.client_comments(request_id, stage, deliverable_id, author, name, body, files)
  values (r.id, left(p_stage,60), p_deliverable, 'client', left(nullif(btrim(p_name),''),40), left(btrim(p_body),2000), aim._client_files(p_token, p_files))
  returning * into c;
  return json_build_object('id',c.id,'created_at',c.created_at);
end $$;

create or replace function aim.public_item_submit(p_token uuid, p_item bigint, p_answer text default null, p_files jsonb default '[]')
 returns json language plpgsql security definer set search_path to 'aim' as $$
declare r aim.requests; i aim.client_items;
begin
  select * into r from aim.requests where public_token = p_token and deleted_at is null;
  if not found then raise exception '링크를 찾을 수 없어요.' using errcode='P0002'; end if;
  select * into i from aim.client_items where id = p_item and request_id = r.id and side = 'client';
  if not found then raise exception '항목을 찾을 수 없어요.' using errcode='P0002'; end if;
  update aim.client_items set
    answer = coalesce(left(nullif(btrim(p_answer),''),4000), answer),
    files  = (files || aim._client_files(p_token, p_files)),
    submitted_at = now()
  where id = i.id returning * into i;
  return json_build_object('id',i.id,'submitted_at',i.submitted_at);
end $$;

revoke all on function aim.public_comment(uuid,text,text,text,bigint,jsonb) from public;
revoke all on function aim.public_item_submit(uuid,bigint,text,jsonb) from public;
grant execute on function aim.public_status(uuid) to anon, authenticated;
grant execute on function aim.public_comment(uuid,text,text,text,bigint,jsonb) to anon, authenticated;
grant execute on function aim.public_item_submit(uuid,bigint,text,jsonb) to anon, authenticated;

-- ---------- 고객 파일: request-files 버킷의 client/<링크토큰>/ 폴더로만 ----------
drop policy if exists rf_client_upload on storage.objects;
create policy rf_client_upload on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'request-files'
    and (storage.foldername(name))[1] = 'client'
    and exists (select 1 from aim.requests q where q.public_token::text = (storage.foldername(name))[2] and q.deleted_at is null));
update storage.buckets set file_size_limit = 26214400,
  allowed_mime_types = array_cat(allowed_mime_types, array['video/mp4','video/quicktime','audio/mpeg','audio/mp4','image/heif'])
  where id = 'request-files' and not ('video/mp4' = any(coalesce(allowed_mime_types,'{}')));

-- ---------- 직원 알림 (고객이 댓글·자료를 올리면) ----------
create or replace function aim.notify_client_event()
 returns trigger language plpgsql security definer set search_path to 'aim','extensions' as $$
declare kind text;
begin
  if tg_table_name = 'client_comments' then
    if new.author <> 'client' then return new; end if;
    kind := 'comment';
  else
    if new.submitted_at is null or new.submitted_at is not distinct from old.submitted_at then return new; end if;
    kind := 'item';
  end if;
  perform net.http_post(
    url     := 'https://lnrugwschlcesaaertgc.supabase.co/functions/v1/aim-notify',
    body    := jsonb_build_object('type','client','kind',kind,'id',new.id),
    headers := jsonb_build_object('Content-Type','application/json',
      'Authorization','Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxucnVnd3NjaGxjZXNhYWVydGdjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA0ODczNzgsImV4cCI6MjA5NjA2MzM3OH0.JTpEUF2TO2NcuS1ak04hqd2IYfZ2bYn40L3EaLIwVGw'),
    timeout_milliseconds := 8000);
  return new;
exception when others then
  return new;
end $$;
drop trigger if exists client_comment_notify on aim.client_comments;
create trigger client_comment_notify after insert on aim.client_comments for each row execute function aim.notify_client_event();
drop trigger if exists client_item_notify on aim.client_items;
create trigger client_item_notify after update on aim.client_items for each row execute function aim.notify_client_event();
