-- Trigger functions live here so that they never become RPCs in the Data API.
create schema private;
revoke all on schema private from public;

-- Without this a new table grants TRUNCATE to anon, and TRUNCATE is not limited by RLS.
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  revoke all on functions from anon, authenticated, service_role, public;

-- Everything the browser writes can be forged, so every column has a check. The checks mirror the
-- schemas in packages/core/src/contracts, and the database is only 500 MB for all users.

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  -- Null until the user fills it in. Never derived from the email or from sign up metadata.
  name text check (char_length(name) between 1 and 100),
  quota_mb int not null default 15 check (quota_mb between 0 and 100000),
  -- In calls. Null means no monthly limit. The limit of 60 calls per hour (K9) is not stored here.
  monthly_ai_limit int check (monthly_ai_limit between 1 and 100000),
  created_at timestamptz not null default now()
);

-- Root of one upload. Deleting this row deletes everything below it (K18). An import without a
-- dashboard means saving did not finish.
create table public.imports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  file_name text not null check (char_length(file_name) between 1 and 255),
  size_bytes int not null check (size_bytes between 0 and 10485760),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create index on public.imports (user_id);

create table public.sheets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  import_id uuid not null,
  name text not null check (char_length(name) between 1 and 255),
  position int not null default 0 check (position between 0 and 1000),
  table_area text not null
    check (table_area ~ '^[A-Z]{1,3}[1-9][0-9]{0,6}:[A-Z]{1,3}[1-9][0-9]{0,6}$'),
  header_row int not null check (header_row between 1 and 1048576),
  row_count int not null check (row_count between 0 and 1000000),
  size_bytes int not null default 0 check (size_bytes between 0 and 10485760),
  data_version int not null default 1 check (data_version between 1 and 999999999),
  -- Where the Parquet file of the current version lives in the bucket `data`.
  storage_path text not null
    generated always as (user_id::text || '/' || id::text || '/v' || data_version::text || '.parquet') stored,
  unique (id, user_id),
  foreign key (import_id, user_id) references public.imports (id, user_id) on delete cascade
);
create index on public.sheets (user_id);
create index on public.sheets (import_id, user_id);

-- Mirrors `columnSchema` in packages/core. An id is only unique within one sheet.
create table public.columns (
  sheet_id uuid not null,
  id text not null check (id ~ '^c_[a-z0-9]{1,40}$'),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  source_column text not null check (source_column ~ '^[A-Z]{1,3}$'),
  original_name text not null check (char_length(original_name) <= 500),
  display_name text not null check (char_length(display_name) between 1 and 200),
  type text not null check (type in ('text', 'number', 'rupiah', 'percent', 'date')),
  role text not null check (role in ('time', 'category', 'value', 'key', 'ignore')),
  aggregation text check (aggregation in ('sum', 'avg', 'min', 'max', 'count_distinct')),
  decimal_separator text not null check (decimal_separator in (',', '.')),
  date_order text not null check (date_order in ('day_first', 'month_first')),
  position int not null check (position between 0 and 1000),
  confidence double precision not null check (confidence between 0 and 100),
  primary key (sheet_id, id),
  foreign key (sheet_id, user_id) references public.sheets (id, user_id) on delete cascade,
  -- Only a value column has an aggregation.
  check (aggregation is null or role = 'value')
);
create index on public.columns (user_id);

create table public.dashboards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  import_id uuid not null,
  title text not null check (char_length(title) between 1 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  -- One upload is one dashboard (K18).
  unique (import_id, user_id),
  foreign key (import_id, user_id) references public.imports (id, user_id) on delete cascade
);
create index on public.dashboards (user_id);

create table public.pages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  dashboard_id uuid not null,
  sheet_id uuid not null,
  title text not null check (char_length(title) between 1 and 120),
  position int not null default 0 check (position between 0 and 1000),
  unique (id, user_id),
  foreign key (dashboard_id, user_id) references public.dashboards (id, user_id) on delete cascade,
  foreign key (sheet_id, user_id) references public.sheets (id, user_id) on delete cascade
);
create index on public.pages (user_id);
create index on public.pages (dashboard_id, user_id);
create index on public.pages (sheet_id, user_id);

create table public.widgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  page_id uuid not null,
  -- A WidgetSpec. The database only checks the size, the shape is checked with Zod when read.
  spec jsonb not null check (jsonb_typeof(spec) = 'object' and octet_length(spec::text) <= 32768),
  position int not null default 0 check (position between 0 and 1000),
  foreign key (page_id, user_id) references public.pages (id, user_id) on delete cascade
);
create index on public.widgets (user_id);
create index on public.widgets (page_id, user_id);

-- Applied in order of created_at, then id. clock_timestamp() tells rows of one insert apart,
-- while now() is the same for a whole transaction.
create table public.row_edits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  sheet_id uuid not null,
  row_key text not null check (char_length(row_key) between 1 and 100),
  action text not null check (action in ('update', 'insert')),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 65536),
  created_at timestamptz not null default clock_timestamp(),
  foreign key (sheet_id, user_id) references public.sheets (id, user_id) on delete cascade
);
create index on public.row_edits (user_id);
create index on public.row_edits (sheet_id, user_id, created_at, id);

-- templates and synonyms only hold rows of users. The official ones ship in the frontend bundle.
create table public.templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  version int not null default 1 check (version >= 1),
  -- A Template. The database only checks the size, the shape is checked with Zod when read.
  spec jsonb not null check (jsonb_typeof(spec) = 'object' and octet_length(spec::text) <= 65536),
  fingerprint text not null check (char_length(fingerprint) between 1 and 200),
  created_at timestamptz not null default now()
);
create index on public.templates (user_id, fingerprint);

create table public.synonyms (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  template_key text not null check (template_key ~ '^[a-z][a-z0-9_]{0,39}$'),
  alias text not null check (char_length(alias) between 1 and 100),
  -- 60 for a clear alias, 40 for an ambiguous one, as in `synonymWeightSchema`.
  weight int not null default 60 check (weight in (40, 60)),
  unique (user_id, template_key, alias)
);

-- Only for Edge Functions. The providers are the same as in functions/_shared/providers.ts.
create table public.ai_keys (
  user_id uuid primary key references auth.users on delete cascade,
  provider text not null check (
    provider in ('anthropic', 'openai', 'gemini', 'deepseek', 'glm_global', 'glm_china', 'openrouter')
  ),
  -- Base64. The IV is always 12 bytes, which is 16 characters without padding.
  ciphertext text not null check (ciphertext ~ '^[A-Za-z0-9+/]+={0,2}$' and length(ciphertext) <= 2048),
  iv text not null check (iv ~ '^[A-Za-z0-9+/]{16}$'),
  key_version int not null check (key_version >= 1),
  last_four text not null check (char_length(last_four) = 4),
  updated_at timestamptz not null default now()
);

-- No content, only counts. Written by Edge Functions, users can only read it.
create table public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  feature text not null check (feature ~ '^[a-z][a-z_-]{0,39}$'),
  provider text not null check (
    provider in ('anthropic', 'openai', 'gemini', 'deepseek', 'glm_global', 'glm_china', 'openrouter')
  ),
  input_tokens int not null default 0 check (input_tokens >= 0),
  output_tokens int not null default 0 check (output_tokens >= 0),
  created_at timestamptz not null default now()
);
create index on public.ai_usage (user_id, created_at);
