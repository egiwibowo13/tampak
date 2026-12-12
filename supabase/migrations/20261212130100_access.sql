-- RLS on every table, grants written out, and one policy that matches `user_id` to the caller.
-- Composite foreign keys `(parent_id, user_id)` already stop a user from hanging a row under
-- someone else's parent, which RLS alone does not.

alter table public.profiles enable row level security;
alter table public.imports enable row level security;
alter table public.sheets enable row level security;
alter table public.columns enable row level security;
alter table public.dashboards enable row level security;
alter table public.pages enable row level security;
alter table public.widgets enable row level security;
alter table public.row_edits enable row level security;
alter table public.templates enable row level security;
alter table public.synonyms enable row level security;
alter table public.ai_keys enable row level security;
alter table public.ai_usage enable row level security;

revoke all on all tables in schema public from anon, authenticated, service_role;

-- Tables with plain ownership. Sheets and dashboards cannot be deleted one by one, because the
-- Storage files would stay behind. They go with their import.
grant select, insert, update, delete on public.imports, public.columns, public.pages,
  public.widgets, public.row_edits, public.templates, public.synonyms to authenticated;
grant select, insert, update on public.sheets, public.dashboards to authenticated;

do $$
declare
  t text;
begin
  foreach t in array array['imports', 'sheets', 'columns', 'dashboards', 'pages', 'widgets',
    'row_edits', 'templates', 'synonyms']
  loop
    execute format(
      'create policy "own rows" on public.%I for all to authenticated
         using (user_id = (select auth.uid()))
         with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;

-- A profile is created by the trigger on auth.users. Users change only their name and their
-- monthly limit, never quota_mb.
grant select on public.profiles to authenticated;
grant update (name, monthly_ai_limit) on public.profiles to authenticated;
create policy "own profile read" on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy "own profile update" on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Users can only read their usage. If they could delete it, the hourly limit could be reset.
grant select on public.ai_usage to authenticated;
create policy "own usage read" on public.ai_usage for select to authenticated
  using (user_id = (select auth.uid()));

-- ai_keys: no grant and no policy for anon or authenticated. Only Edge Functions reach it,
-- and the secret key is not limited by RLS, so every query there filters by user_id itself.
grant select, insert, update, delete on public.ai_keys to service_role;
grant select, insert on public.ai_usage to service_role;
grant select on public.profiles to service_role;
