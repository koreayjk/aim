-- 72: 증빙 서류(송금 내역서 · Invoice · Receipt)에 들어갈 회사 정보
--  · aim.into_config key 'docs' = {kr:{…인투유학}, us:{…IM America}}
--  · 읽기: 기존 icfg_read (캠프 권한 있는 사람 모두 · 인투유학 담당자 포함)
--  · 쓰기: 장부 권한(finance · agent)도 'docs' 키만 고칠 수 있게
drop policy if exists icfg_docs_ins on aim.into_config;
drop policy if exists icfg_docs_upd on aim.into_config;
create policy icfg_docs_ins on aim.into_config for insert to authenticated with check (key = 'docs' and aim.into_ledger_ok());
create policy icfg_docs_upd on aim.into_config for update to authenticated using (key = 'docs' and aim.into_ledger_ok()) with check (key = 'docs' and aim.into_ledger_ok());
