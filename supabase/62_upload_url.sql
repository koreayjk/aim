-- 62: 큰 파일(영상·원본) 받는 곳 — 프로젝트마다 우리 쪽 구글 드라이브(또는 Dropbox 파일 요청) 폴더 링크
--  · 관리자 고객 진행 패널에서 입력 → 고객 진행 페이지에 "큰 파일 올리기" 버튼으로 보임
--  · http(s) 링크만 고객에게 내려 줌
alter table aim.requests add column if not exists upload_url text;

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
    'upload_url',   case when r.upload_url ~* '^https?://' then r.upload_url end,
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
