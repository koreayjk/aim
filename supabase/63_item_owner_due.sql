-- 63: 항목별 담당자·마감일 + 프로젝트 총 담당자를 고객 화면에
--  · client_items.owner: 비우면 프로젝트 담당자(requests.assignee)를 따라감 · due: 마감일
--  · public_status: 'assignee'(총 담당자 이름), items[].owner(저희가 하는 일만) · items[].due
alter table aim.client_items add column if not exists owner text;
alter table aim.client_items add column if not exists due date;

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
    'assignee',     nullif(btrim(coalesce(r.assignee,'')),''),
    'upload_url',   case when r.upload_url ~* '^https?://' then r.upload_url end,
    'created_at',   r.created_at,
    'done_at',      r.done_at,
    'dba',          r.dba,
    'hold_reason',  case when r.status in ('보류','취소') then r.hold_reason end,
    'tasks_total',  (select count(*) from jsonb_array_elements(coalesce(r.checklist,'[]'::jsonb))),
    'tasks_done',   (select count(*) from jsonb_array_elements(coalesce(r.checklist,'[]'::jsonb)) e
                      where e->>'s' = '끝' or e->>'d' = 'true'),
    'items', coalesce((select json_agg(json_build_object('id',i.id,'stage',i.stage,'side',i.side,'title',i.title,'note',i.note,
                 'done',i.done,'answer',i.answer,'due',i.due,'owner',case when i.side='we' then coalesce(nullif(btrim(coalesce(i.owner,'')),''),nullif(btrim(coalesce(r.assignee,'')),'')) end,'files',aim._pub_files(i.files, p_token),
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
