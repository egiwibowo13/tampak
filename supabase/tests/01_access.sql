-- Reads the catalog, so tables added later are checked too without changing this test.
begin;
\ir helpers/users.psql
select plan(14);

create temp view public_tables as
  select c.oid, c.relname::text as name, c.relrowsecurity, c.relkind, c.relacl
  from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm', 'f');

select set_eq(
  $$ select name from public_tables $$,
  array['ai_keys', 'ai_usage', 'columns', 'dashboards', 'imports', 'pages', 'profiles',
        'row_edits', 'sheets', 'synonyms', 'templates', 'widgets'],
  'the public schema holds exactly the designed tables');

select is_empty(
  $$ select name from public_tables where relkind <> 'r' or not relrowsecurity $$,
  'no public table without RLS, and no view that bypasses it');

select is_empty(
  $$ select t.name, p.priv from public_tables t
     cross join unnest(array['select', 'insert', 'update', 'delete', 'truncate', 'references',
                             'trigger', 'maintain']) p(priv)
     where has_table_privilege('anon', t.oid, p.priv) $$,
  'anon has no privilege on any public table');

select is_empty(
  $$ select a.attrelid::regclass, a.attname from pg_attribute a
     join public_tables t on t.oid = a.attrelid
     where a.attnum > 0 and not a.attisdropped
       and has_column_privilege('anon', a.attrelid, a.attnum, 'select, insert, update, references') $$,
  'anon has no privilege on any column');

select is_empty(
  $$ select t.name, p.priv from public_tables t
     cross join unnest(array['truncate', 'references', 'trigger', 'maintain']) p(priv)
     where has_table_privilege('authenticated', t.oid, p.priv) $$,
  'authenticated cannot truncate, because RLS does not limit it');

select set_eq(
  $$ select t.name || ' ' || string_agg(p.priv, ',' order by p.position)
     from public_tables t
     cross join unnest(array['select', 'insert', 'update', 'delete']) with ordinality p(priv, position)
     where has_table_privilege('authenticated', t.oid, p.priv)
     group by t.name $$,
  array['ai_usage select', 'profiles select', 'imports select,insert,update,delete',
        'sheets select,insert,update', 'columns select,insert,update,delete',
        'dashboards select,insert,update', 'pages select,insert,update,delete',
        'widgets select,insert,update,delete', 'row_edits select,insert,update,delete',
        'templates select,insert,update,delete', 'synonyms select,insert,update,delete'],
  'authenticated privileges are exactly as designed');

select set_eq(
  $$ select a.attrelid::regclass || '.' || a.attname from pg_attribute a
     join public_tables t on t.oid = a.attrelid
     where a.attnum > 0 and not a.attisdropped and a.attacl is not null $$,
  array['profiles.name', 'profiles.monthly_ai_limit', 'ai_usage.input_tokens', 'ai_usage.output_tokens'],
  'column privileges exist only on name, the monthly limit, and the token counts');

select set_eq(
  $$ select t.name || ' ' || string_agg(p.priv, ',' order by p.position)
     from public_tables t
     cross join unnest(array['select', 'insert', 'update', 'delete', 'truncate'])
       with ordinality p(priv, position)
     where has_table_privilege('service_role', t.oid, p.priv)
     group by t.name $$,
  array['ai_keys select,insert,update,delete', 'ai_usage select,insert', 'profiles select'],
  'the secret key only reaches tables that Edge Functions use');

select set_eq(
  $$ select tablename::text from pg_policies where schemaname = 'public' $$,
  $$ select name from public_tables where name <> 'ai_keys' $$,
  'every table has a policy, except ai_keys');

select is_empty(
  $$ select tablename, policyname from pg_policies
     where schemaname in ('public', 'storage')
       and (roles <> '{authenticated}' or permissive <> 'PERMISSIVE') $$,
  'every policy is only for authenticated');

-- A foreign key to a public table must carry user_id on both sides.
select is_empty(
  $$ select k.conrelid::regclass, k.conname from pg_constraint k
     where k.contype = 'f'
       and k.connamespace = 'public'::regnamespace
       and k.confrelid <> 'auth.users'::regclass
       and not exists (
         select from unnest(k.conkey, k.confkey) p(child, parent)
         join pg_attribute x on x.attrelid = k.conrelid and x.attnum = p.child
         join pg_attribute y on y.attrelid = k.confrelid and y.attnum = p.parent
         where x.attname = 'user_id' and y.attname = 'user_id') $$,
  'every foreign key between tables includes user_id');

select is_empty(
  $$ select p.oid::regprocedure from pg_proc p
     where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute') $$,
  'anon cannot call any RPC');

select is_empty(
  $$ select p.oid::regprocedure from pg_proc p
     where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace)
       and ((p.prosecdef and p.pronamespace = 'public'::regnamespace)
         or not coalesce(p.proconfig @> array['search_path=""'], false)) $$,
  'no security definer in public, and every function pins search_path');

select ok(
  not has_schema_privilege('anon', 'private', 'usage')
    and not has_schema_privilege('authenticated', 'private', 'usage'),
  'the private schema is closed');

select * from finish();
rollback;
