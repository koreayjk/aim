-- ============================================================
-- 32_safety.sql  — 데이터 안전 (2026-11)
-- 실행 위치: aim 프로젝트 SQL Editor  (상태: 적용됨 2026-11-30, MCP)
--
--  1) 새 칸: 통화·계약금·외주비·보류사유·첨부파일·고객링크 토큰·휴지통 등
--  2) 할일(checklist) 항목마다 고유 id 부여
--  3) 코멘트·할일·첨부를 "서버에서 이어붙이기" 함수 (동시 편집 시 덮어쓰기 방지)
--  4) 휴지통(soft delete): 이동·복구·영구삭제는 대표(owner)만
--  5) 공개 의뢰서 보호: 위험 칸 자동 정리 + 허니팟 + IP당 시간당 5건 제한
--  6) 권한 정리: 비로그인(anon)은 의뢰 "등록"만, 새 테이블은 기본 비공개
--  7) 견적번호 중복 방지(unique)
-- ============================================================

-- 1) 새 칸 ---------------------------------------------------
alter table aim.requests
  add column if not exists currency        text  not null default 'KRW',   -- 'KRW' | 'USD'
  add column if not exists deposit         numeric,                        -- 계약금
  add column if not exists deposit_paid_at date,                           -- 계약금 입금일
  add column if not exists cost            numeric,                        -- 외주비(원가)
  add column if not exists partner         text,                           -- 외주처 (예: 인투마케팅)
  add column if not exists invoice_no      text,                           -- 인보이스 번호
  add column if not exists hold_reason     text,                           -- 보류·취소 사유
  add column if not exists attachments     jsonb not null default '[]'::jsonb, -- [{path,name,size,type,at,who}]
  add column if not exists public_token    uuid  not null default gen_random_uuid(), -- 고객 진행상황 링크
  add column if not exists deleted_at      timestamptz,                    -- 휴지통
  add column if not exists deleted_by      text,
  add column if not exists client_ip       text,                           -- 공개 폼 IP 해시(속도 제한용)
  add column if not exists hp              text;                           -- 허니팟(사람은 비워둠)
create unique index if not exists requests_public_token_key on aim.requests(public_token);
create index if not exists requests_client_ip_idx on aim.requests(client_ip, created_at);

-- 2) 할일 항목 id -----------------------------------------------
update aim.requests r set checklist = (
  select coalesce(jsonb_agg(
           case when jsonb_typeof(e)='object' and not (e ? 'id')
                then e || jsonb_build_object('id', substr(replace(gen_random_uuid()::text,'-',''),1,12))
                else e end order by o), '[]'::jsonb)
  from jsonb_array_elements(r.checklist) with ordinality x(e,o))
where jsonb_typeof(r.checklist)='array' and jsonb_array_length(r.checklist)>0;

-- 3) 서버 측 이어붙이기 함수 (SECURITY INVOKER → 기존 RLS 그대로 적용) --------
create or replace function aim.req_add_comment(p_id bigint, p_comment jsonb)
returns jsonb language sql set search_path = aim as $$
  update aim.requests
     set comments = coalesce(comments,'[]'::jsonb) || jsonb_build_array(p_comment)
   where id = p_id
  returning comments;
$$;

create or replace function aim.req_task_add(p_id bigint, p_task jsonb)
returns jsonb language sql set search_path = aim as $$
  update aim.requests
     set checklist = coalesce(checklist,'[]'::jsonb) || jsonb_build_array(
           case when p_task ? 'id' then p_task
                else p_task || jsonb_build_object('id', substr(replace(gen_random_uuid()::text,'-',''),1,12)) end)
   where id = p_id
  returning checklist;
$$;

-- 한 할일만 수정: p_set 을 덮어쓰고 p_unset 키는 제거
create or replace function aim.req_task_patch(p_id bigint, p_tid text, p_set jsonb, p_unset text[] default '{}')
returns jsonb language sql set search_path = aim as $$
  update aim.requests r
     set checklist = (
       select coalesce(jsonb_agg(case when e->>'id' = p_tid then (e - p_unset) || p_set else e end order by o), '[]'::jsonb)
       from jsonb_array_elements(coalesce(r.checklist,'[]'::jsonb)) with ordinality x(e,o))
   where r.id = p_id
  returning r.checklist;
$$;

create or replace function aim.req_task_remove(p_id bigint, p_tid text)
returns jsonb language sql set search_path = aim as $$
  update aim.requests r
     set checklist = (
       select coalesce(jsonb_agg(e order by o) filter (where e->>'id' is distinct from p_tid), '[]'::jsonb)
       from jsonb_array_elements(coalesce(r.checklist,'[]'::jsonb)) with ordinality x(e,o))
   where r.id = p_id
  returning r.checklist;
$$;

create or replace function aim.req_add_attachment(p_id bigint, p_file jsonb)
returns jsonb language sql set search_path = aim as $$
  update aim.requests
     set attachments = coalesce(attachments,'[]'::jsonb) || jsonb_build_array(p_file)
   where id = p_id
  returning attachments;
$$;

-- 직원 이름 변경 → 프로젝트 담당자 + 할일 담당자 일괄 변경 (한 번에, 서버에서)
create or replace function aim.rename_person(p_old text, p_new text)
returns integer language plpgsql set search_path = aim as $$
declare n integer := 0; m integer := 0;
begin
  update aim.requests set assignee = p_new where assignee = p_old;
  get diagnostics n = row_count;
  update aim.requests r set checklist = (
      select jsonb_agg(case when e->>'a' = p_old then jsonb_set(e,'{a}',to_jsonb(p_new)) else e end order by o)
      from jsonb_array_elements(r.checklist) with ordinality x(e,o))
   where r.checklist @> jsonb_build_array(jsonb_build_object('a', p_old));
  get diagnostics m = row_count;
  return n + m;
end $$;

-- 4)+5) 저장 검사 트리거 -------------------------------------------------
create or replace function aim.req_guard()
returns trigger language plpgsql security definer set search_path = aim as $$
declare
  ip   text;
  ipn  integer;
  tot  integer;
begin
  if tg_op = 'UPDATE' then
    if new.deleted_at is distinct from old.deleted_at and not aim.is_owner() then
      raise exception '휴지통 이동·복구는 대표만 할 수 있습니다.' using errcode = '42501';
    end if;
    if new.public_token is distinct from old.public_token and not aim.is_owner() then
      new.public_token := old.public_token;
    end if;
    return new;
  end if;

  -- INSERT: 승인된 직원이 직접 추가하는 경우는 그대로
  if aim.is_approved() then
    new.hp := null;
    return new;
  end if;

  -- 공개 의뢰서 ----------------------------------------------
  if coalesce(new.hp,'') <> '' then
    return null;                      -- 봇: 조용히 버림(에러 없이 성공처럼 보임)
  end if;

  -- 직원만 정하는 칸은 모두 초기화
  new.created_at := now();
  new.status := '접수·견적';      new.source := 'web';
  new.assignee := null;            new.region := null;
  new.amount := null;  new.paid := false;  new.paid_at := null;  new.done_at := null;
  new.currency := 'KRW'; new.deposit := null; new.deposit_paid_at := null;
  new.cost := null; new.partner := null; new.invoice_no := null; new.hold_reason := null;
  new.notes := null;  new.site_url := null;  new.due_date := null;
  new.checklist := '[]'::jsonb;  new.comments := '[]'::jsonb;  new.stage_due := '{}'::jsonb;
  new.quote_no := null; new.quoted_at := null; new.quote_status := null; new.quote_data := null;
  new.deleted_at := null; new.deleted_by := null;
  new.public_token := gen_random_uuid();
  if coalesce(new.dba,'') not in ('@IM','무역','캠프','여행') then new.dba := '@IM'; end if;
  -- 첨부: 공개 업로드 폴더(req/) 경로만, 최대 10개
  new.attachments := coalesce((
      select jsonb_agg(e) from (
        select e from jsonb_array_elements(case when jsonb_typeof(new.attachments)='array' then new.attachments else '[]'::jsonb end) e
        where jsonb_typeof(e)='object' and e->>'path' like 'req/%'
        limit 10) s), '[]'::jsonb);

  -- 크기 제한
  if length(row_to_json(new)::text) > 60000 then
    raise exception '내용이 너무 깁니다. 줄여서 다시 보내 주세요.' using errcode = '22001';
  end if;

  -- 속도 제한: 같은 IP 시간당 5건, 전체 시간당 40건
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
end $$;

drop trigger if exists req_guard on aim.requests;
create trigger req_guard before insert or update on aim.requests
  for each row execute function aim.req_guard();

-- 영구 삭제는 대표만
drop policy if exists req_staff_delete on aim.requests;
drop policy if exists req_owner_delete on aim.requests;
create policy req_owner_delete on aim.requests for delete to authenticated using (aim.is_owner());

-- 6) 권한 정리 -------------------------------------------------
revoke all on all tables in schema aim from anon;
grant insert on aim.requests to anon;                       -- 공개 의뢰서 등록만
revoke truncate, references, trigger on all tables in schema aim from authenticated;
alter default privileges in schema aim revoke all on tables    from anon;
alter default privileges in schema aim revoke all on sequences from anon;
alter default privileges in schema aim revoke truncate, references, trigger on tables from authenticated;

-- 함수 실행 권한: 내부용 함수는 비로그인 호출 차단
revoke execute on function aim.handle_new_user() from public, anon, authenticated;
revoke execute on function aim.req_guard()       from public, anon, authenticated;
revoke execute on function aim.is_owner()        from public, anon;
revoke execute on function aim.is_approved()     from public, anon;
grant  execute on function aim.is_owner()        to authenticated;
grant  execute on function aim.is_approved()     to authenticated;
do $$
declare f text;
begin
  foreach f in array array[
    'aim.req_add_comment(bigint,jsonb)','aim.req_task_add(bigint,jsonb)',
    'aim.req_task_patch(bigint,text,jsonb,text[])','aim.req_task_remove(bigint,text)',
    'aim.req_add_attachment(bigint,jsonb)','aim.rename_person(text,text)']
  loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- 7) 견적번호 중복 방지
create unique index if not exists quotes_quote_no_key on aim.quotes(quote_no) where quote_no is not null;

notify pgrst, 'reload schema';
