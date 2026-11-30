-- ============================================================
-- 35_client_token.sql — 공개 의뢰서가 만든 고객 진행 링크 토큰을 그대로 사용 (2026-11)
-- 상태: 적용됨 2026-11-30, MCP.  (32_safety.sql 의 aim.req_guard() 를 이 버전으로 교체)
-- ============================================================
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
  new.public_token := coalesce(new.public_token, gen_random_uuid());   -- 의뢰서가 만든 무작위 UUID 허용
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
revoke execute on function aim.req_guard() from public, anon, authenticated;
