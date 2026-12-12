-- Sign up metadata is filled in by whoever signs up, so it is not read at all.
create function private.create_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end $$;
revoke all on function private.create_profile() from public;

create trigger create_profile after insert on auth.users
  for each row execute function private.create_profile();

create function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
revoke all on function private.touch_updated_at() from public;

create trigger touch_updated_at before update on public.dashboards
  for each row execute function private.touch_updated_at();

-- A size limit per row does not limit the number of rows, and the database is only 500 MB for all
-- users. The argument is KB per user in one table. All limits together are about 8 MB.
create function private.limit_size() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_bytes bigint;
begin
  if v_user is null then
    return null;
  end if;
  -- Without this lock, concurrent requests all see the same free space.
  perform pg_advisory_xact_lock(hashtextextended('tampak:size:' || v_user::text, 0));
  execute format('select coalesce(sum(pg_column_size(t)), 0) from %I.%I t where t.user_id = $1',
    tg_table_schema, tg_table_name) into v_bytes using v_user;
  if v_bytes > tg_argv[0]::bigint * 1024 then
    raise exception using errcode = 'TP001', message = 'per user table size limit reached';
  end if;
  return null;
end $$;
revoke all on function private.limit_size() from public;

create trigger limit_size after insert or update on public.imports
  for each statement execute function private.limit_size(200);
create trigger limit_size after insert or update on public.sheets
  for each statement execute function private.limit_size(500);
create trigger limit_size after insert or update on public.columns
  for each statement execute function private.limit_size(2048);
create trigger limit_size after insert or update on public.dashboards
  for each statement execute function private.limit_size(200);
create trigger limit_size after insert or update on public.pages
  for each statement execute function private.limit_size(300);
create trigger limit_size after insert or update on public.widgets
  for each statement execute function private.limit_size(2048);
create trigger limit_size after insert or update on public.row_edits
  for each statement execute function private.limit_size(2048);
create trigger limit_size after insert or update on public.templates
  for each statement execute function private.limit_size(512);
create trigger limit_size after insert or update on public.synonyms
  for each statement execute function private.limit_size(200);

-- Dashboard, pages, and charts are created in one transaction, and only after every sheet file
-- exists. An interrupted save therefore never shows up as a dashboard.
-- p_pages: [{ "title": text, "sheet_id": uuid, "widgets": [WidgetSpec, ...] }, ...]
create function public.create_dashboard(p_import_id uuid, p_title text, p_pages jsonb) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_id uuid;
begin
  if jsonb_typeof(p_pages) is distinct from 'array' or jsonb_array_length(p_pages) = 0 then
    raise exception using errcode = '22023', message = 'p_pages must contain pages';
  end if;

  if not exists (select from public.sheets s where s.import_id = p_import_id)
    or exists (
      select from public.sheets s
      where s.import_id = p_import_id
        and not exists (
          select from storage.objects o where o.bucket_id = 'data' and o.name = s.storage_path
        )
    )
  then
    raise exception using errcode = 'TP002', message = 'import data is incomplete';
  end if;

  insert into public.dashboards (import_id, title) values (p_import_id, p_title) returning id into v_id;

  -- left join: a sheet outside this import becomes null, and not null then rejects it.
  with input_pages as (
    select gen_random_uuid() as id, p.body, p.position
    from jsonb_array_elements(p_pages) with ordinality p(body, position)
  ), new_pages as (
    insert into public.pages (id, dashboard_id, sheet_id, title, position)
    select p.id, v_id, s.id, p.body->>'title', p.position - 1
    from input_pages p
    left join public.sheets s
      on s.id = (p.body->>'sheet_id')::uuid and s.import_id = p_import_id
  )
  insert into public.widgets (page_id, spec, position)
  select p.id, w.spec, w.position - 1
  from input_pages p
  cross join jsonb_array_elements(p.body->'widgets') with ordinality w(spec, position);

  return v_id;
end $$;
revoke all on function public.create_dashboard(uuid, text, jsonb) from public, anon, service_role;
grant execute on function public.create_dashboard(uuid, text, jsonb) to authenticated;
