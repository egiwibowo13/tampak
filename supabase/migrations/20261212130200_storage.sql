insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('data', 'data', false, 10485760, array['application/vnd.apache.parquet'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- The only path shape: {user_id}/{sheet_id}/v{version}.parquet
create policy "data: read own" on storage.objects for select to authenticated
  using (
    bucket_id = 'data'
    and name ~ ('^' || (select auth.uid())::text
      || '/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/v[1-9][0-9]{0,8}\.parquet$')
  );

create policy "data: delete own" on storage.objects for delete to authenticated
  using (
    bucket_id = 'data'
    and name ~ ('^' || (select auth.uid())::text
      || '/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/v[1-9][0-9]{0,8}\.parquet$')
  );

-- There is no update policy, so an existing version cannot be overwritten or moved.
create policy "data: upload own" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'data'
    -- A signed upload URL is only checked when it is created, and then uploads as admin. With it a
    -- user could get past a check that changed afterwards, such as the quota.
    and storage.allow_only_operation('object.upload')
    -- Free metadata can be up to 1 MB per file and is stored in the database.
    and coalesce(user_metadata, '{}'::jsonb) = '{}'::jsonb
    -- case makes sure the cast to uuid only happens on a path with the right shape.
    and case
      when name ~ ('^' || (select auth.uid())::text
        || '/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/v[1-9][0-9]{0,8}\.parquet$')
      then exists (
        select from public.sheets s
        where s.id = (storage.foldername(objects.name))[2]::uuid
          and s.user_id = (select auth.uid())
      )
      else false
    end
  );
