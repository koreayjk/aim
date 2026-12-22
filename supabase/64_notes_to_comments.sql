-- 64: '진행 메모'(requests.notes)를 내부 코멘트로 합침 — 관리자 화면에서 메모 칸을 없앰
--  · 메모가 있던 프로젝트마다 첫 코멘트로 {who:'진행 메모', memo:true} 를 추가 (한 번만)
--  · notes 컬럼 값은 그대로 남겨 둠 (화면에서는 안 씀)
update aim.requests r
   set comments = jsonb_build_array(jsonb_build_object('who','진행 메모','text',btrim(r.notes),'at',to_char(r.created_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"'),'memo',true))
                  || coalesce(r.comments,'[]'::jsonb)
 where coalesce(btrim(r.notes),'') <> ''
   and not exists (select 1 from jsonb_array_elements(coalesce(r.comments,'[]'::jsonb)) e where (e->>'memo')='true');
