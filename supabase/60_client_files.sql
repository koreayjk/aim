-- 60: 고객 대화에 직원이 파일 첨부 + 고객이 자기 프로젝트 폴더 파일을 내려받기
--  · 파일 위치: request-files/client/<링크 코드>/...  (고객 업로드 · 직원이 고객 대화에 붙인 파일)
--  · 고객(anon)은 링크 코드가 살아 있는 프로젝트의 자기 폴더만 읽을 수 있음 (임시 다운로드 링크 생성용)
--  · public_status 는 그 폴더 안 파일에만 경로를 내려 줌 — 직원 전용 첨부(staff/…)는 이름도 경로도 안 나감

drop policy if exists rf_client_read on storage.objects;
create policy rf_client_read on storage.objects for select to anon, authenticated
  using (bucket_id = 'request-files' and (storage.foldername(name))[1] = 'client'
         and exists (select 1 from aim.requests q
                     where q.public_token::text = (storage.foldername(objects.name))[2] and q.deleted_at is null));

create or replace function aim._pub_files(p_files jsonb, p_token uuid)
 returns jsonb language sql immutable set search_path = pg_catalog as $$
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
           'name', f->>'name',
           'path', case when f->>'path' like 'client/' || p_token::text || '/%' then f->>'path' end))), '[]'::jsonb)
  from jsonb_array_elements(case when jsonb_typeof(p_files)='array' then p_files else '[]'::jsonb end) f
$$;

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
                 'done',i.done,'answer',i.answer,'files',aim._pub_files(i.files, p_token),
                 'submitted_at',i.submitted_at,'deliverable_id',i.deliverable_id) order by i.sort, i.id)
               from aim.client_items i where i.request_id = r.id),'[]'),
    'deliverables', coalesce((select json_agg(json_build_object('id',d.id,'batch',d.batch,'no',d.no,'title',d.title,'stage',d.stage,
                 'due',d.due,'url',d.url,'note',d.note,'done_at',d.done_at) order by d.batch desc nulls last, d.no, d.sort, d.id)
               from aim.deliverables d where d.request_id = r.id),'[]'),
    'comments', coalesce((select json_agg(json_build_object('id',c.id,'stage',c.stage,'deliverable_id',c.deliverable_id,'author',c.author,
                 'name',c.name,'body',c.body,'files',aim._pub_files(c.files, p_token),
                 'created_at',c.created_at) order by c.created_at)
               from (select * from aim.client_comments where request_id = r.id order by created_at desc limit 300) c),'[]'))
  from aim.requests r
  left join aim.pipeline_templates t on t.name = coalesce(r.request_type,'홈페이지')
  where r.public_token = p_token and r.deleted_at is null;
$$;
