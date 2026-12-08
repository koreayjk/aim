-- ============================================================
-- 55_into_continuous_docs.sql — 연속 참가 후속
--  · 여권 등 첨부 파기: 연속 참가면 마지막 차수 종료일 기준
--  · 파트너 화면 서류 진행률: 2차 이후 카드는 첫 차수 카드 서류를 따라감
-- ============================================================
create or replace function aim.into_purge_due()
returns table(id uuid, paths text[], reason text)
  language sql stable security definer set search_path = aim as $$
  select a.id,
         array(select f->>'path' from jsonb_array_elements(a.files) f where coalesce(f->>'path','') <> ''),
         case when p.end_date is not null then '캠프 종료(' || to_char(p.end_date,'YYYY-MM-DD') || ')'
              when a.student_id is null then '학생 미연결 90일'
              else '접수 400일' end
    from aim.into_applications a
    left join aim.into_students s on s.id = a.student_id
    left join lateral (
      select max(pg.end_date) end_date from aim.into_programs pg
       where pg.title = s.program
          or (s.cont_group is not null and pg.title in (select c.program from aim.into_students c where c.cont_group = s.cont_group))
    ) p on true
   where jsonb_array_length(a.files) > 0
     and (   (p.end_date is not null and p.end_date < current_date)
          or (a.student_id is null and a.created_at < now() - interval '90 days')
          or (p.end_date is null and a.created_at < now() - interval '400 days'));
$$;
revoke all on function aim.into_purge_due() from public, anon, authenticated;
grant execute on function aim.into_purge_due() to service_role;

create or replace function aim.into_partner_list()
returns table(id uuid, name text, grade text, program text, stage text, pay text,
              docs_done int, docs_total int, created_at timestamptz)
  language sql stable security definer set search_path = aim as $$
  select s.id, s.name, s.grade, s.program, s.stage, s.pay,
         (select count(*)::int from unnest(array['passport','esta','intl','dom','um','ins','consent','travel','medical']) k
           where d.docs->>k = 'done'),
         (select count(*)::int from unnest(array['passport','esta','intl','dom','um','ins','consent','travel','medical']) k
           where coalesce(d.docs->>k,'todo') <> 'na'),
         s.created_at
  from aim.into_students s
  cross join lateral (
    select coalesce((select p.docs from aim.into_students p
                      where s.cont_group is not null and coalesce(s.cont_seq,1) > 1
                        and p.cont_group = s.cont_group and p.cont_seq = 1 limit 1), s.docs) docs
  ) d
  where aim.into_level() = 'partner' and s.partner_id = auth.uid()
  order by s.created_at desc;
$$;

notify pgrst, 'reload schema';
