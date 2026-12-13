begin;
\ir helpers/users.psql
select no_plan();

insert into ai_usage (id, user_id, feature, provider) values
  ('33333333-3333-4333-8333-33333333333a', pg_temp.a(), 'suggest-structure', 'openai'),
  ('33333333-3333-4333-8333-33333333333b', pg_temp.b(), 'suggest-structure', 'openai');

-- The `ai` function writes the token counts after the call, and nothing else.
set local role service_role;
select is(pg_temp.run($$ update ai_usage set input_tokens = 10, output_tokens = 20
  where id = '33333333-3333-4333-8333-33333333333a' $$), '1', 'service_role: writes the token counts');
select is(pg_temp.run(q), '42501', label) from (values
  ('service_role: cannot move a call back in time', $$ update ai_usage set created_at = now() - interval '1 day' $$),
  ('service_role: cannot move a call to another user', $$ update ai_usage set user_id = gen_random_uuid() $$),
  ('service_role: cannot delete calls', $$ delete from ai_usage $$)
) t(label, q);

-- B attacks the counts of A.
select pg_temp.act_as(pg_temp.b());
select is(pg_temp.run($$ update ai_usage set input_tokens = 0, output_tokens = 0 $$), '42501',
  'ai_usage: a user cannot change token counts');
select pg_temp.act_as_anon();
select is(pg_temp.run($$ update ai_usage set input_tokens = 0 $$), '42501',
  'ai_usage: anon cannot change token counts');

-- Deleting an account: every row of the user goes with auth.users, and no row of anyone else.
select pg_temp.act_as_admin();
create function pg_temp.fill(p_user uuid) returns void language plpgsql as $$
declare v_import uuid := gen_random_uuid(); v_sheet uuid := gen_random_uuid();
  v_dashboard uuid := gen_random_uuid(); v_page uuid := gen_random_uuid();
begin
  insert into imports (id, user_id, file_name, size_bytes) values (v_import, p_user, 'x.xlsx', 1);
  insert into sheets (id, user_id, import_id, name, table_area, header_row, row_count)
    values (v_sheet, p_user, v_import, 'x', 'A1:B3', 1, 2);
  insert into columns values (v_sheet, 'c_a', p_user, 'A', 'x', 'x', 'text', 'category', null, ',', 'day_first', 0, 1);
  insert into dashboards (id, user_id, import_id, title) values (v_dashboard, p_user, v_import, 'x');
  insert into pages (id, user_id, dashboard_id, sheet_id, title) values (v_page, p_user, v_dashboard, v_sheet, 'x');
  insert into widgets (user_id, page_id, spec) values (p_user, v_page, '{}');
  insert into row_edits (user_id, sheet_id, row_key, action, data) values (p_user, v_sheet, '1', 'update', '{}');
  insert into templates (user_id, spec, fingerprint) values (p_user, '{}', 'x');
  insert into synonyms (user_id, template_key, alias) values (p_user, 'total', 'x');
  insert into ai_keys (user_id, provider, ciphertext, iv, key_version, last_four)
    values (p_user, 'openai', 'QUJD', 'QUJDREVGR0hJSktM', 1, 'abcd');
end $$;
select pg_temp.fill(pg_temp.a());
select pg_temp.fill(pg_temp.b());

-- Every table in `public` must hold a user, so a new table cannot be forgotten here.
create function pg_temp.rows_of(p_user uuid) returns table (name text, total bigint)
language plpgsql as $$
declare t text;
begin
  for t in select relname from pg_class
    where relnamespace = 'public'::regnamespace and relkind = 'r' order by relname
  loop
    return query execute format('select %L::text, count(*) from public.%I where %I = $1',
      t, t, case when t = 'profiles' then 'id' else 'user_id' end) using p_user;
  end loop;
end $$;
select is_empty($$ select * from pg_temp.rows_of(pg_temp.a()) where total = 0 $$,
  'A has a row in every table');
create temp table before_b as select * from pg_temp.rows_of(pg_temp.b());

delete from auth.users where id = pg_temp.a();
select is_empty($$ select * from pg_temp.rows_of(pg_temp.a()) where total > 0 $$,
  'no row of A is left in any table');
select results_eq($$ select * from pg_temp.rows_of(pg_temp.b()) order by name $$,
  $$ select * from before_b order by name $$, 'nothing of B is deleted');

select * from finish();
rollback;
