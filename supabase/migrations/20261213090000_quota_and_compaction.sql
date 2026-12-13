-- What the app shows. RLS limits both tables to the caller.
create function public.storage_usage() returns table (used_bytes bigint, quota_bytes bigint)
language sql security invoker set search_path = '' stable as $$
  select
    coalesce((select sum((o.metadata->>'size')::bigint) from storage.objects o
              where o.bucket_id = 'data'), 0)::bigint,
    coalesce((select p.quota_mb from public.profiles p where p.id = (select auth.uid())), 0)::bigint
      * 1048576
$$;
revoke all on function public.storage_usage() from public, anon, service_role;
grant execute on function public.storage_usage() to authenticated;

-- Switches a sheet to the Parquet file that already holds the edits. It only succeeds if nobody else
-- did so since the browser read version `p_version`, and removes only the edits it was told about, so
-- edits made meanwhile stay.
create function public.compact_sheet(
  p_sheet_id uuid, p_version int, p_row_count int, p_size_bytes int, p_edit_ids uuid[]
) returns int
language plpgsql security invoker set search_path = '' as $$
declare
  v_path text;
begin
  update public.sheets
    set data_version = p_version + 1, row_count = p_row_count, size_bytes = p_size_bytes
    where id = p_sheet_id and data_version = p_version
    returning storage_path into v_path;
  if v_path is null then
    raise exception using errcode = 'TP003', message = 'the sheet version has changed';
  end if;

  if not exists (select from storage.objects o where o.bucket_id = 'data' and o.name = v_path) then
    raise exception using errcode = 'TP002', message = 'the new file is missing';
  end if;

  delete from public.row_edits where sheet_id = p_sheet_id and id = any (p_edit_ids);
  return p_version + 1;
end $$;
revoke all on function public.compact_sheet(uuid, int, int, int, uuid[]) from public, anon, service_role;
grant execute on function public.compact_sheet(uuid, int, int, int, uuid[]) to authenticated;
