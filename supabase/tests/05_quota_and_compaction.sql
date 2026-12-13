begin;
\ir helpers/users.psql
select no_plan();

select set_config('storage.operation', 'storage.object.upload', true);

create function pg_temp.upload(p_path text) returns text language sql as $$
  select pg_temp.run(format('insert into storage.objects (bucket_id, name) values (''data'', %L)', p_path)) $$;
-- What the Storage server writes once a file has arrived.
create function pg_temp.arrived(p_path text, p_size bigint) returns void language sql as $$
  insert into storage.objects (bucket_id, name, metadata)
  values ('data', p_path, jsonb_build_object('size', p_size)) $$;

select pg_temp.act_as(pg_temp.a());
insert into imports (id, file_name, size_bytes) values ('11111111-1111-4111-8111-11111111111a', 'a.xlsx', 1);
insert into sheets (id, import_id, name, table_area, header_row, row_count) values
  ('22222222-2222-4222-8222-22222222222a', '11111111-1111-4111-8111-11111111111a', 'A', 'A1:B3', 1, 2);
select pg_temp.act_as(pg_temp.b());
insert into imports (id, file_name, size_bytes) values ('11111111-1111-4111-8111-11111111111b', 'b.xlsx', 1);
insert into sheets (id, import_id, name, table_area, header_row, row_count) values
  ('22222222-2222-4222-8222-22222222222b', '11111111-1111-4111-8111-11111111111b', 'B', 'A1:B3', 1, 2);

select pg_temp.act_as_admin();
select pg_temp.arrived(pg_temp.a() || '/22222222-2222-4222-8222-22222222222a/v1.parquet', 15 * 1048576 - 1);

select pg_temp.act_as(pg_temp.a());
select results_eq('select used_bytes, quota_bytes from storage_usage()',
  $$ values (15728639::bigint, 15728640::bigint) $$, 'usage counts the real file sizes');
select is(pg_temp.upload(pg_temp.a() || '/22222222-2222-4222-8222-22222222222a/v2.parquet'), '1',
  'one byte below the quota can still upload');
select pg_temp.act_as_admin();
update storage.objects set metadata = '{"size": 1}' where name like '%/22222222-2222-4222-8222-22222222222a/v2.parquet';

select pg_temp.act_as(pg_temp.a());
select is(pg_temp.upload(pg_temp.a() || '/22222222-2222-4222-8222-22222222222a/v3.parquet'), '42501',
  'at the quota nothing more is accepted');
select pg_temp.act_as(pg_temp.b());
select results_eq('select used_bytes from storage_usage()', $$ values (0::bigint) $$,
  'B does not count the files of A');
select is(pg_temp.upload(pg_temp.b() || '/22222222-2222-4222-8222-22222222222b/v1.parquet'), '1',
  'the quota of A does not block B');

-- compact_sheet. A has versions 1 and 2 in Storage, the sheet still points at 1.
select pg_temp.act_as(pg_temp.a());
insert into row_edits (id, sheet_id, row_key, action, data) values
  ('33333333-3333-4333-8333-333333333331', '22222222-2222-4222-8222-22222222222a', 'r2', 'update', '{}'),
  ('33333333-3333-4333-8333-333333333332', '22222222-2222-4222-8222-22222222222a', 'r3', 'update', '{}');

create function pg_temp.compact(p_version int) returns text language sql as $$
  select pg_temp.run(format(
    'select public.compact_sheet(%L, %s, 5, 10, %L)', '22222222-2222-4222-8222-22222222222a', p_version,
    array['33333333-3333-4333-8333-333333333331']::uuid[])) $$;

select pg_temp.act_as(pg_temp.b());
select is(pg_temp.compact(1), 'TP003', 'B cannot compact the sheet of A');
select pg_temp.act_as_anon();
select is(pg_temp.compact(1), '42501', 'anon cannot call compact_sheet');

select pg_temp.act_as(pg_temp.a());
select is(pg_temp.compact(7), 'TP003', 'a stale version is refused');
select is(pg_temp.compact(1), '1', 'compaction succeeds');
select results_eq('select data_version, row_count, size_bytes from sheets', $$ values (2, 5, 10) $$,
  'the sheet points at the new file');
select results_eq('select id from row_edits', $$ values ('33333333-3333-4333-8333-333333333332'::uuid) $$,
  'only the edits that were folded in are removed');
select is(pg_temp.compact(1), 'TP003', 'the same compaction cannot run twice');
select is(pg_temp.compact(2), 'TP002', 'without the new file nothing changes');
select results_eq('select data_version from sheets', $$ values (2) $$, 'the version stayed');

select * from finish();
rollback;
