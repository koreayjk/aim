-- 61: 저장소 정책에서 aim.requests 를 직접 읽으면 로그인 안 한 고객(anon)이 "permission denied for table requests"로 막힘.
--     링크 코드 확인을 SECURITY DEFINER 함수로 감싸서 고객 업로드(58)·내려받기(60) 정책이 실제로 동작하게 함.
create or replace function aim.client_folder_ok(p_folder text)
 returns boolean language sql stable security definer set search_path = aim as $$
  select exists (select 1 from aim.requests q where q.public_token::text = p_folder and q.deleted_at is null)
$$;
revoke all on function aim.client_folder_ok(text) from public;
grant execute on function aim.client_folder_ok(text) to anon, authenticated;

drop policy if exists rf_client_upload on storage.objects;
create policy rf_client_upload on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'request-files' and (storage.foldername(name))[1] = 'client'
              and aim.client_folder_ok((storage.foldername(name))[2]));

drop policy if exists rf_client_read on storage.objects;
create policy rf_client_read on storage.objects for select to anon, authenticated
  using (bucket_id = 'request-files' and (storage.foldername(name))[1] = 'client'
         and aim.client_folder_ok((storage.foldername(name))[2]));
