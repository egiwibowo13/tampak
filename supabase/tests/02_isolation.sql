-- User B and anon attack every table of user A.
begin;
\ir helpers/users.psql
select no_plan();

create function pg_temp.id(p_table text, p_owner text, p_number int default 1) returns uuid
language sql immutable as $$ select md5(p_table || p_owner || p_number)::uuid $$;

create function pg_temp.owner(p text) returns uuid language sql immutable as
  $$ select case p when 'a' then pg_temp.a() else pg_temp.b() end $$;

-- Insert one row. p_parents names the owner of the parent per column, by default p_owner.
create function pg_temp.insert_sql(
  p_table text, p_owner text, p_number int default 1, p_parents jsonb default '{}'
) returns text language plpgsql as $$
declare
  u text := quote_literal(pg_temp.owner(p_owner));
  i text := quote_literal(pg_temp.id(p_table, p_owner, p_number));
  imp text := quote_literal(pg_temp.id('imports', coalesce(p_parents->>'import_id', p_owner), p_number));
  she text := quote_literal(pg_temp.id('sheets', coalesce(p_parents->>'sheet_id', p_owner)));
  das text := quote_literal(pg_temp.id('dashboards', coalesce(p_parents->>'dashboard_id', p_owner)));
  pag text := quote_literal(pg_temp.id('pages', coalesce(p_parents->>'page_id', p_owner)));
begin
  return case p_table
    when 'imports' then format(
      'insert into imports (id, user_id, file_name, size_bytes) values (%s, %s, ''shop.xlsx'', 1)', i, u)
    when 'sheets' then format(
      'insert into sheets (id, user_id, import_id, name, table_area, header_row, row_count)
       values (%s, %s, %s, ''Nov'', ''A1:B3'', 1, 2)', i, u, imp)
    when 'columns' then format(
      'insert into columns (sheet_id, id, user_id, source_column, original_name, display_name, type, role,
         decimal_separator, date_order, position, confidence)
       values (%s, ''c_%s%s'', %s, ''A'', ''Total'', ''Total'', ''rupiah'', ''value'', '','',
         ''day_first'', 0, 90)', she, p_owner, p_number, u)
    when 'dashboards' then format(
      'insert into dashboards (id, user_id, import_id, title) values (%s, %s, %s, ''Shop'')', i, u, imp)
    when 'pages' then format(
      'insert into pages (id, user_id, dashboard_id, sheet_id, title) values (%s, %s, %s, %s, ''Nov'')',
      i, u, das, she)
    when 'widgets' then format(
      'insert into widgets (id, user_id, page_id, spec) values (%s, %s, %s, ''{}'')', i, u, pag)
    when 'row_edits' then format(
      'insert into row_edits (id, user_id, sheet_id, row_key, action, data)
       values (%s, %s, %s, ''1'', ''update'', ''{}'')', i, u, she)
    when 'templates' then format(
      'insert into templates (id, user_id, spec, fingerprint) values (%s, %s, ''{}'', ''x'')', i, u)
    when 'synonyms' then format(
      'insert into synonyms (id, user_id, template_key, alias) values (%s, %s, ''total'', ''revenue %s'')',
      i, u, p_number)
  end;
end $$;

create function pg_temp.content(p_table text, p_owner text) returns text language plpgsql as $$
declare v text;
begin
  execute format('select coalesce(string_agg(t::text, e''\n'' order by t::text), '''') from public.%I t
                  where user_id = $1', p_table) into v using pg_temp.owner(p_owner);
  return v;
end $$;

create temp table targets (position int, name text, parents text[], can_delete boolean);
insert into targets values
  (1, 'imports', '{}', true),
  (2, 'sheets', '{import_id}', false),
  (3, 'columns', '{sheet_id}', true),
  (4, 'dashboards', '{import_id}', false),
  (5, 'pages', '{dashboard_id,sheet_id}', true),
  (6, 'widgets', '{page_id}', true),
  (7, 'row_edits', '{sheet_id}', true),
  (8, 'templates', '{}', true),
  (9, 'synonyms', '{}', true);

select set_eq(
  $$ select name from targets $$,
  $$ select relname::text from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'
       and relname not in ('profiles', 'ai_keys', 'ai_usage') $$,
  'every user owned table is in the target list');

do $$
declare t record;
begin
  for t in select * from targets order by position loop
    execute pg_temp.insert_sql(t.name, 'a');
    execute pg_temp.insert_sql(t.name, 'b');
  end loop;
  -- A second import so dashboards and sheets can be tried without a unique clash.
  execute pg_temp.insert_sql('imports', 'a', 2);
  execute pg_temp.insert_sql('imports', 'b', 2);
end $$;

create function pg_temp.attack(p_table text, p_parents text[], p_can_delete boolean)
returns setof text language plpgsql as $$
declare
  a constant text := quote_literal(pg_temp.a());
  b constant text := quote_literal(pg_temp.b());
  v_before text := pg_temp.content(p_table, 'a');
  v_own_b text;
  v_parent text;
  v_result text;
begin
  execute format('select count(*) from public.%I where user_id = %s', p_table, b) into v_own_b;

  perform pg_temp.act_as(pg_temp.b());
  execute format('select count(*) from public.%I where user_id = %s', p_table, a) into v_result;
  return next is(v_result, '0', p_table || ': B does not see rows of A');
  execute format('select count(*) from public.%I', p_table) into v_result;
  return next is(v_result, v_own_b, p_table || ': B sees all own rows');

  return next is(
    pg_temp.run(format('update public.%I set user_id = user_id where user_id = %s', p_table, a)),
    '0', p_table || ': B cannot change rows of A');
  return next is(
    pg_temp.run(format('update public.%I set user_id = %s where user_id = %s', p_table, b, a)),
    '0', p_table || ': B cannot take rows of A');
  return next is(
    pg_temp.run(format('delete from public.%I where user_id = %s', p_table, a)),
    case when p_can_delete then '0' else '42501' end, p_table || ': B cannot delete rows of A');
  return next is(
    pg_temp.run(pg_temp.insert_sql(p_table, 'a', 2)),
    '42501', p_table || ': B cannot write in the name of A');
  return next is(
    pg_temp.run(format('update public.%I set user_id = %s where user_id = %s', p_table, a, b)),
    '42501', p_table || ': B cannot move own rows to A');

  foreach v_parent in array p_parents loop
    return next is(
      pg_temp.run(pg_temp.insert_sql(p_table, 'b', 2, jsonb_build_object(v_parent, 'a'))),
      '23503', format('%s: B cannot attach to %s of A', p_table, v_parent));
    return next is(
      pg_temp.run(format('update public.%I set %I = %L where user_id = %s', p_table, v_parent,
        pg_temp.id(case v_parent when 'import_id' then 'imports' when 'sheet_id' then 'sheets'
                     when 'dashboard_id' then 'dashboards' else 'pages' end, 'a',
                   case v_parent when 'import_id' then 2 else 1 end), b)),
      '23503', format('%s: B cannot move own rows to %s of A', p_table, v_parent));
  end loop;

  -- Positive control: the attacks above fail because of ownership, not because the SQL is wrong.
  return next is(pg_temp.run(pg_temp.insert_sql(p_table, 'b', 3)),
    '1', p_table || ': B can write own rows');

  perform pg_temp.act_as_anon();
  return next is(pg_temp.run(format('select from public.%I', p_table)),
    '42501', p_table || ': anon cannot read');
  return next is(pg_temp.run(pg_temp.insert_sql(p_table, 'a', 2)),
    '42501', p_table || ': anon cannot write');
  return next is(pg_temp.run(format('update public.%I set user_id = user_id', p_table)),
    '42501', p_table || ': anon cannot change');
  return next is(pg_temp.run(format('delete from public.%I', p_table)),
    '42501', p_table || ': anon cannot delete');

  perform pg_temp.act_as(pg_temp.a());
  return next is(pg_temp.content(p_table, 'a'), v_before, p_table || ': data of A is intact as seen by A');
  perform pg_temp.act_as_admin();
  return next is(pg_temp.content(p_table, 'a'), v_before, p_table || ': no planted row in the account of A');
end $$;

select s.* from targets t, pg_temp.attack(t.name, t.parents, t.can_delete) s;

-- Tables with special rules.
delete from profiles where id in (pg_temp.a(), pg_temp.b());
insert into profiles (id, name) values (pg_temp.a(), 'Ann'), (pg_temp.b(), 'Ben');
insert into ai_keys (user_id, provider, ciphertext, iv, key_version, last_four)
  select u, 'openai', 'AAAA', 'AAAAAAAAAAAAAAAA', 1, 'wxyz' from unnest(array[pg_temp.a(), pg_temp.b()]) u;
insert into ai_usage (user_id, feature, provider)
  select u, 'suggest-structure', 'openai' from unnest(array[pg_temp.a(), pg_temp.b()]) u;

select pg_temp.act_as(pg_temp.b());

select results_eq('select id, quota_mb from profiles', $$ values (pg_temp.b(), 15) $$,
  'profiles: B only sees own profile');
select is(pg_temp.run('update profiles set quota_mb = 9999 where id = auth.uid()'), '42501',
  'profiles: B cannot raise own quota');
select is(pg_temp.run('update profiles set name = ''x'', quota_mb = 9999'), '42501',
  'profiles: quota cannot be slipped in with the name');
select is(pg_temp.run(format('update profiles set name = ''x'' where id = %L', pg_temp.a())), '0',
  'profiles: B cannot change the name of A');
select is(pg_temp.run('update profiles set name = ''Ben B'', monthly_ai_limit = 100'), '1',
  'profiles: B can change own name and monthly limit');
select is(pg_temp.run('update profiles set monthly_ai_limit = null'), '1',
  'profiles: B can remove own monthly limit');
select is(pg_temp.run(format('update profiles set id = %L', pg_temp.a())), '42501',
  'profiles: B cannot replace own profile id');
select is(pg_temp.run('delete from profiles'), '42501',
  'profiles: cannot be deleted and created again');
select is(pg_temp.run(
    format('insert into profiles (id, quota_mb) values (%L, 9999) on conflict (id) do update set quota_mb = 9999',
      pg_temp.b())), '42501',
  'profiles: upsert does not get past the quota');

select is(pg_temp.run('select from ai_keys'), '42501', 'ai_keys: B cannot read, not even own');
select is(pg_temp.run('insert into ai_keys (user_id, provider, ciphertext, iv, key_version, last_four)
    values (auth.uid(), ''openai'', ''AAAA'', ''AAAAAAAAAAAAAAAA'', 1, ''wxyz'')'), '42501',
  'ai_keys: B cannot write');
select is(pg_temp.run('update ai_keys set key_version = 2'), '42501', 'ai_keys: B cannot change');
select is(pg_temp.run('delete from ai_keys'), '42501', 'ai_keys: B cannot delete directly');

select results_eq('select user_id from ai_usage', $$ values (pg_temp.b()) $$,
  'ai_usage: B only sees own usage');
select is(pg_temp.run('delete from ai_usage'), '42501', 'ai_usage: B cannot reset the hourly limit');
select is(pg_temp.run('update ai_usage set created_at = now() - interval ''1 day'''), '42501',
  'ai_usage: B cannot move the time back');
select is(pg_temp.run('insert into ai_usage (user_id, feature, provider) values (auth.uid(), ''x'', ''openai'')'),
  '42501', 'ai_usage: B cannot write');
select is(pg_temp.run(format(
    'insert into ai_usage (user_id, feature, provider) values (%L, ''x'', ''openai'')', pg_temp.a())),
  '42501', 'ai_usage: B cannot use up the limit of A');
select is(pg_temp.run('truncate ai_usage'), '42501', 'ai_usage: B cannot truncate');

select pg_temp.act_as_anon();
select is(pg_temp.run('select from ' || t), '42501', t || ': anon cannot read')
  from unnest(array['profiles', 'ai_keys', 'ai_usage']) t;

select pg_temp.act_as_admin();
select results_eq(
  format('select name, quota_mb, monthly_ai_limit from profiles where id = %L', pg_temp.a()),
  $$ values ('Ann', 15, null::int) $$, 'profiles: profile of A is intact');
select is((select count(*) from ai_usage where user_id = pg_temp.a()), 1::bigint,
  'ai_usage: record of A is intact');

-- Deleting a dashboard: one imports row takes everything below it (K18).
select pg_temp.act_as(pg_temp.a());
select is(pg_temp.run(format('delete from imports where id = %L', pg_temp.id('imports', 'a'))), '1',
  'A can delete own import');
select pg_temp.act_as_admin();
select is(
  (select count(*) from (
    select user_id from sheets union all select user_id from columns
    union all select user_id from dashboards union all select user_id from pages
    union all select user_id from widgets union all select user_id from row_edits) t
   where user_id = pg_temp.a()),
  0::bigint, 'deleting imports empties everything below');
select cmp_ok((select count(*) from widgets where user_id = pg_temp.b()), '>', 0::bigint,
  'data of B is not deleted');

delete from auth.users where id = pg_temp.b();
select is(
  (select count(*) from (
    select id from profiles union all select user_id from imports union all select user_id from templates
    union all select user_id from synonyms union all select user_id from ai_keys
    union all select user_id from ai_usage) t(u) where u = pg_temp.b()),
  0::bigint, 'deleting an account empties every table');

select * from finish();
rollback;
