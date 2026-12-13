begin;
\ir helpers/users.psql
select no_plan();

select results_eq(
  $$ select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'data' $$,
  $$ values (false, 10485760::bigint, array['application/vnd.apache.parquet']) $$,
  'bucket data is private, 10 MB, and Parquet only');
select is((select count(*) from storage.buckets), 1::bigint, 'there is no other bucket');
select set_eq($$ select cmd from pg_policies where schemaname = 'storage' $$, array['SELECT', 'INSERT', 'DELETE'],
  'storage has no update policy');

-- The Storage server sets this for every request.
select set_config('storage.operation', 'storage.object.upload', true);
-- Without this a built in trigger rejects every delete through SQL, so the policy is not tested.
select set_config('storage.allow_delete_query', 'true', true);

create function pg_temp.upload(p_path text, p_bucket text default 'data', p_meta jsonb default null)
returns text language sql as $$
  select pg_temp.run(format('insert into storage.objects (bucket_id, name, user_metadata) values (%L, %L, %L)',
    p_bucket, p_path, p_meta)) $$;

select pg_temp.act_as(pg_temp.a());
insert into imports (id, file_name, size_bytes) values ('11111111-1111-4111-8111-11111111111a', 'a.xlsx', 1);
insert into sheets (id, import_id, name, table_area, header_row, row_count) values
  ('22222222-2222-4222-8222-22222222222a', '11111111-1111-4111-8111-11111111111a', 'A', 'A1:B3', 1, 2);
select pg_temp.act_as(pg_temp.b());
insert into imports (id, file_name, size_bytes) values ('11111111-1111-4111-8111-11111111111b', 'b.xlsx', 1);
insert into sheets (id, import_id, name, table_area, header_row, row_count) values
  ('22222222-2222-4222-8222-22222222222b', '11111111-1111-4111-8111-11111111111b', 'B', 'A1:B3', 1, 2);

select pg_temp.act_as(pg_temp.a());
select is(pg_temp.upload(pg_temp.a() || '/22222222-2222-4222-8222-22222222222a/v1.parquet'), '1',
  'A can upload to own sheet');

select pg_temp.act_as(pg_temp.b());
select is(pg_temp.upload(pg_temp.b() || '/22222222-2222-4222-8222-22222222222b/v1.parquet'), '1',
  'B can upload to own sheet');
select is(pg_temp.upload(pg_temp.b() || '/22222222-2222-4222-8222-22222222222b/v12.parquet'), '1',
  'the next version is accepted');
select is(pg_temp.upload(path), '42501', 'rejected: ' || label) from (values
  ('folder of A', pg_temp.a() || '/22222222-2222-4222-8222-22222222222a/v2.parquet'),
  ('folder of B but sheet of A', pg_temp.b() || '/22222222-2222-4222-8222-22222222222a/v1.parquet'),
  ('sheet that does not exist', pg_temp.b() || '/22222222-2222-4222-8222-22222222222c/v1.parquet'),
  ('leaving the folder with ..', pg_temp.b() || '/../' || pg_temp.a() || '/22222222-2222-4222-8222-22222222222a/v2.parquet'),
  ('.. inside the path', pg_temp.b() || '/22222222-2222-4222-8222-22222222222b/../v2.parquet'),
  ('no sheet folder', pg_temp.b() || '/v1.parquet'),
  ('extra folder', pg_temp.b() || '/22222222-2222-4222-8222-22222222222b/x/v1.parquet'),
  ('version 0', pg_temp.b() || '/22222222-2222-4222-8222-22222222222b/v0.parquet'),
  ('version that is not a number', pg_temp.b() || '/22222222-2222-4222-8222-22222222222b/vx.parquet'),
  ('other suffix', pg_temp.b() || '/22222222-2222-4222-8222-22222222222b/v2.parquet.exe'),
  ('a dot that is not a dot', pg_temp.b() || '/22222222-2222-4222-8222-22222222222b/v2xparquet'),
  ('newline at the end', pg_temp.b() || e'/22222222-2222-4222-8222-22222222222b/v2.parquet\n'),
  ('newline at the start', e'x\n' || pg_temp.b() || '/22222222-2222-4222-8222-22222222222b/v2.parquet'),
  ('leading slash', '/' || pg_temp.b() || '/22222222-2222-4222-8222-22222222222b/v2.parquet'),
  ('upper case', upper(pg_temp.b()::text) || '/22222222-2222-4222-8222-22222222222B/v2.parquet'),
  ('original file', pg_temp.b() || '/originals/x.xlsx')
) t(label, path);
select is(pg_temp.upload(pg_temp.b() || '/22222222-2222-4222-8222-22222222222b/v3.parquet', 'data', '{"x": 1}'), '42501',
  'rejected: free metadata');
select set_config('storage.operation', 'storage.object.sign_upload_url', true);
select is(pg_temp.upload(pg_temp.b() || '/22222222-2222-4222-8222-22222222222b/v3.parquet'), '42501',
  'rejected: signed upload URL');
select set_config('storage.operation', 'storage.object.upload', true);

select is((select count(*) from storage.objects), 2::bigint, 'B only sees own files');
select is(pg_temp.run($$ update storage.objects set metadata = '{}' $$), '0', 'B cannot overwrite any file');
select is(pg_temp.run(format('delete from storage.objects where name like %L', pg_temp.a() || '%')), '0',
  'B cannot delete files of A');
select is(pg_temp.run($$ update storage.buckets set public = true $$), '0', 'B cannot open the bucket');
select is(pg_temp.run($$ insert into storage.buckets (id, name, public) values ('x', 'x', true) $$), '42501',
  'B cannot create a bucket');
select is(pg_temp.run($$ delete from storage.objects $$), '2', 'B can delete own files');

select pg_temp.act_as_anon();
select is((select count(*) from storage.objects), 0::bigint, 'anon sees no file');
select is(pg_temp.upload(pg_temp.a() || '/22222222-2222-4222-8222-22222222222a/v2.parquet'), '42501',
  'anon cannot upload');
select is(pg_temp.run($$ delete from storage.objects $$), '0', 'anon cannot delete');

-- Another bucket must not be reachable through these policies.
select pg_temp.act_as_admin();
insert into storage.buckets (id, name) values ('other', 'other');
insert into storage.objects (bucket_id, name) values
  ('other', pg_temp.a() || '/22222222-2222-4222-8222-22222222222a/v1.parquet');
select is((select count(*) from storage.objects where bucket_id = 'data' and name like pg_temp.a() || '/%'),
  1::bigint, 'file of A is intact');
select pg_temp.act_as(pg_temp.a());
select is((select count(*) from storage.objects), 1::bigint, 'the read policy only applies to bucket data');
select is(pg_temp.upload(pg_temp.a() || '/22222222-2222-4222-8222-22222222222a/v9.parquet', 'other'), '42501',
  'the upload policy only applies to bucket data');
select is(pg_temp.run($$ delete from storage.objects where bucket_id = 'other' $$), '0',
  'the delete policy only applies to bucket data');

select * from finish();
rollback;
