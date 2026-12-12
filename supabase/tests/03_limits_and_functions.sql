begin;
\ir helpers/users.psql
select no_plan();

-- Profile trigger. Metadata is filled in by whoever signs up, so it must have no effect.
insert into auth.users (id, email, raw_user_meta_data) values
  (gen_random_uuid(), 'm1@test.test', null),
  (gen_random_uuid(), 'm2@test.test', '[]'),
  (gen_random_uuid(), 'm3@test.test', '"text"'),
  (gen_random_uuid(), 'm4@test.test', '{"full_name": {"a": [1]}, "quota_mb": 9999, "id": "x"}'),
  (gen_random_uuid(), 'm5@test.test', jsonb_build_object('full_name', repeat('x', 100000), 'name', repeat('y', 5000)));
-- Only the users of this test, the local database may hold others.
create temp view signed_up as
  select p.* from profiles p join auth.users u on u.id = p.id where u.email ~ '^m[1-5]@test\.test$';
select is((select count(*) from signed_up), 5::bigint, 'every sign up gets a profile, whatever the metadata');
select is_empty($$ select * from signed_up where name is not null or quota_mb <> 15 or monthly_ai_limit is not null $$,
  'sign up metadata does not reach the profile');

select pg_temp.act_as(pg_temp.a());

insert into imports (id, file_name, size_bytes)
  values ('11111111-1111-4111-8111-111111111111', 'shop.xlsx', 1),
         ('11111111-1111-4111-8111-111111111112', 'other.xlsx', 1);
insert into sheets (id, import_id, name, table_area, header_row, row_count) values
  ('22222222-2222-4222-8222-222222222221', '11111111-1111-4111-8111-111111111111', 'Nov', 'A4:G316', 4, 312),
  ('22222222-2222-4222-8222-222222222222', '11111111-1111-4111-8111-111111111111', 'Dec', 'A1:B3', 1, 2),
  ('22222222-2222-4222-8222-222222222223', '11111111-1111-4111-8111-111111111112', 'Other', 'A1:B3', 1, 2);

select is((select storage_path from sheets where name = 'Nov'),
  '00000000-0000-4000-8000-00000000000a/22222222-2222-4222-8222-222222222221/v1.parquet',
  'storage_path has the agreed shape');
select is(pg_temp.run($$ update sheets set storage_path = 'x' $$), '428C9', 'storage_path cannot be written');

-- Values forged by the browser.
select is(pg_temp.run(q), '23514', label) from (values
  ('file name too long', $$ insert into imports (file_name, size_bytes) values (repeat('x', 256), 1) $$),
  ('file above 10 MB', $$ insert into imports (file_name, size_bytes) values ('x', 10485761) $$),
  ('table area that is not an area', $$ update sheets set table_area = 'A1:B3; drop' $$),
  ('column id with a quote', $$ insert into columns values ('22222222-2222-4222-8222-222222222221', 'c_a"b', auth.uid(), 'A', 'x', 'x', 'text', 'value', null, ',', 'day_first', 0, 1) $$),
  ('column id ending in a newline', $$ insert into columns values ('22222222-2222-4222-8222-222222222221', e'c_a\n', auth.uid(), 'A', 'x', 'x', 'text', 'value', null, ',', 'day_first', 0, 1) $$),
  ('column id of 41 characters', $$ insert into columns values ('22222222-2222-4222-8222-222222222221', 'c_' || repeat('a', 41), auth.uid(), 'A', 'x', 'x', 'text', 'value', null, ',', 'day_first', 0, 1) $$),
  ('aggregation on a column that is not a value', $$ insert into columns values ('22222222-2222-4222-8222-222222222221', 'c_a', auth.uid(), 'A', 'x', 'x', 'text', 'category', 'sum', ',', 'day_first', 0, 1) $$),
  ('dashboard title too long', $$ insert into dashboards (import_id, title) values ('11111111-1111-4111-8111-111111111112', repeat('x', 121)) $$),
  ('row_edits with a delete action', $$ insert into row_edits (sheet_id, row_key, action, data) values ('22222222-2222-4222-8222-222222222221', '1', 'delete', '{}') $$),
  ('row_edits holding an array', $$ insert into row_edits (sheet_id, row_key, action, data) values ('22222222-2222-4222-8222-222222222221', '1', 'update', '[]') $$),
  ('row_edits above 64 KB', $$ insert into row_edits (sheet_id, row_key, action, data) values ('22222222-2222-4222-8222-222222222221', '1', 'update', jsonb_build_object('c_1', repeat('x', 65536))) $$),
  ('template above 64 KB', $$ insert into templates (spec, fingerprint) values (jsonb_build_object('x', repeat('x', 65536)), 'x') $$),
  ('fingerprint too long', $$ insert into templates (spec, fingerprint) values ('{}', repeat('x', 201)) $$),
  ('alias too long', $$ insert into synonyms (template_key, alias) values ('total', repeat('x', 101)) $$),
  ('monthly limit of zero', $$ update profiles set monthly_ai_limit = 0 $$),
  ('profile name too long', $$ update profiles set name = repeat('x', 101) $$)
) t(label, q);

-- What is limited is the stored size, so the content must be random to not compress away.
create function pg_temp.random_text(p_length int) returns text language sql volatile as $$
  select left(string_agg(md5(random()::text), ''), p_length) from generate_series(1, p_length / 32 + 1) $$;
select is(pg_temp.run(
  $$ insert into row_edits (sheet_id, row_key, action, data)
     select '22222222-2222-4222-8222-222222222221', n::text, 'insert', jsonb_build_object('c_1', pg_temp.random_text(60000))
     from generate_series(1, 60) n $$), 'TP001', 'row_edits: total per user is limited');
select is(pg_temp.run(
  $$ insert into synonyms (template_key, alias) select 'total', 'alias ' || n from generate_series(1, 5000) n $$),
  'TP001', 'synonyms: very many small rows are limited too');
select is(pg_temp.run(
  $$ insert into templates (spec, fingerprint) select '{}', n::text from generate_series(1, 100) n $$), '100',
  'templates: normal use is accepted');
select is(pg_temp.run($$ update templates set spec = jsonb_build_object('x', pg_temp.random_text(60000)) $$), 'TP001',
  'templates: growing through update is limited too');

insert into row_edits (sheet_id, row_key, action, data)
  select '22222222-2222-4222-8222-222222222222', n::text, 'update', '{}' from generate_series(1, 50) n;
select results_eq(
  $$ select row_key::int from row_edits order by created_at, id $$, $$ select generate_series(1, 50) $$,
  'row_edits: one insert with many rows stays in order');

-- create_dashboard
create function pg_temp.create_dashboard(p_import text, p_pages jsonb) returns text language sql as $$
  select pg_temp.run(format('select public.create_dashboard(%L, ''Shop'', %L)', p_import, p_pages)) $$;
create function pg_temp.page(p_sheet text) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('title', 'Nov', 'sheet_id', p_sheet, 'widgets', '[{"n": 1}, {"n": 2}]'::jsonb)) $$;

select is(pg_temp.create_dashboard('11111111-1111-4111-8111-111111111111', pg_temp.page('22222222-2222-4222-8222-222222222221')),
  'TP002', 'create_dashboard: rejected while files are missing');

select pg_temp.act_as_admin();
insert into storage.objects (bucket_id, name) values
  ('data', '00000000-0000-4000-8000-00000000000a/22222222-2222-4222-8222-222222222221/v1.parquet');
select pg_temp.act_as(pg_temp.a());
select is(pg_temp.create_dashboard('11111111-1111-4111-8111-111111111111', pg_temp.page('22222222-2222-4222-8222-222222222221')),
  'TP002', 'create_dashboard: rejected if only some files exist');
select pg_temp.act_as_admin();
insert into storage.objects (bucket_id, name) values
  ('data', '00000000-0000-4000-8000-00000000000a/22222222-2222-4222-8222-222222222222/v1.parquet');

select pg_temp.act_as(pg_temp.b());
select is(pg_temp.create_dashboard('11111111-1111-4111-8111-111111111111', pg_temp.page('22222222-2222-4222-8222-222222222221')),
  'TP002', 'create_dashboard: B cannot use the import of A');
select pg_temp.act_as_anon();
select is(pg_temp.run(
  $$ select public.create_dashboard('11111111-1111-4111-8111-111111111111', 'x', '[]') $$), '42501',
  'create_dashboard: anon is rejected');

select pg_temp.act_as(pg_temp.a());
select is(pg_temp.create_dashboard('11111111-1111-4111-8111-111111111111', pg_temp.page('22222222-2222-4222-8222-222222222223')),
  '23502', 'create_dashboard: a sheet of another import is rejected');
select is(pg_temp.create_dashboard('11111111-1111-4111-8111-111111111111', '[]'), '22023',
  'create_dashboard: no pages is rejected');
select is(pg_temp.create_dashboard('11111111-1111-4111-8111-111111111111', null), '22023',
  'create_dashboard: null pages is rejected');
select is((select count(*) from dashboards), 0::bigint, 'create_dashboard: a failure leaves no dashboard');
select is(pg_temp.create_dashboard('11111111-1111-4111-8111-111111111111',
    pg_temp.page('22222222-2222-4222-8222-222222222221') || pg_temp.page('22222222-2222-4222-8222-222222222222')),
  '1', 'create_dashboard: succeeds once every file exists');
select results_eq(
  $$ select p.position, w.position, (w.spec->>'n')::int from pages p join widgets w on w.page_id = p.id order by 1, 2 $$,
  $$ values (0, 0, 1), (0, 1, 2), (1, 0, 1), (1, 1, 2) $$, 'create_dashboard: order of pages and charts is kept');
select is(pg_temp.create_dashboard('11111111-1111-4111-8111-111111111111', pg_temp.page('22222222-2222-4222-8222-222222222221')),
  '23505', 'one import has only one dashboard');

select * from finish();
rollback;
