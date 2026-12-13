import { type Column, columnSchema, type WidgetSpec, widgetSpecSchema } from '@tampak/core';
import type { TampakClient } from './client.ts';
import { appError, databaseError, unwrap } from './errors.ts';
import { deleteImport } from './imports.ts';

const TITLE_LENGTH = 120;

export type NewDashboard = {
  import_id: string;
  title: string;
  pages: { title: string; sheet_id: string; widgets: WidgetSpec[] }[];
};

export type DashboardSummary = {
  id: string;
  title: string;
  file_name: string;
  created_at: string;
  updated_at: string;
  sheets: { name: string; row_count: number }[];
};

export type SavedSheet = {
  id: string;
  name: string;
  table_area: string;
  header_row: number;
  row_count: number;
  size_bytes: number;
  data_version: number;
  columns: Column[];
};

export type Dashboard = {
  id: string;
  import_id: string;
  title: string;
  file_name: string;
  created_at: string;
  updated_at: string;
  sheets: SavedSheet[];
  pages: {
    id: string;
    title: string;
    sheet_id: string;
    /** `spec` is `null` when this app version cannot read it. */
    widgets: { id: string; spec: WidgetSpec | null }[];
  }[];
};

function checkTitle(title: string, label: string): string {
  const trimmed = title.trim();
  if (trimmed.length === 0 || trimmed.length > TITLE_LENGTH)
    throw appError('invalid_request', `${label} harus berisi 1 sampai ${TITLE_LENGTH} huruf.`);
  return trimmed;
}

const dashboardMissing = () =>
  appError('not_found', 'Dashboard ini tidak ditemukan. Mungkin sudah dihapus.');

const byPosition = (a: { position: number }, b: { position: number }) => a.position - b.position;

/**
 * Last step of saving an upload. The server rejects it while a sheet file is not uploaded. Safe to
 * repeat: if the earlier response was lost, the result is the id of the dashboard already made.
 */
export async function createDashboard(client: TampakClient, input: NewDashboard): Promise<string> {
  const pages = input.pages.map((p) => {
    const widgets = widgetSpecSchema.array().safeParse(p.widgets);
    if (!widgets.success) throw appError('invalid_request');
    return {
      title: checkTitle(p.title, 'Judul halaman'),
      sheet_id: p.sheet_id,
      widgets: widgets.data,
    };
  });
  const response = await client.rpc('create_dashboard', {
    p_import_id: input.import_id,
    p_title: checkTitle(input.title, 'Judul dashboard'),
    p_pages: pages,
  });
  if (response.error?.code === '23505')
    return unwrap(
      await client.from('dashboards').select('id').eq('import_id', input.import_id).single(),
    ).id;
  return unwrap(response);
}

/** Most recently changed first. */
export async function listDashboards(client: TampakClient): Promise<DashboardSummary[]> {
  const rows = unwrap(
    await client
      .from('dashboards')
      .select(
        'id, title, created_at, updated_at, imports!inner(file_name, sheets(name, row_count, position))',
      )
      .order('updated_at', { ascending: false }),
  );
  return rows.map(({ imports, ...d }) => ({
    ...d,
    file_name: imports.file_name,
    sheets: imports.sheets.sort(byPosition).map(({ name, row_count }) => ({ name, row_count })),
  }));
}

export async function readDashboard(client: TampakClient, id: string): Promise<Dashboard> {
  const response = await client
    .from('dashboards')
    .select(
      `id, import_id, title, created_at, updated_at,
       imports!inner(file_name, sheets(id, name, table_area, header_row, row_count, size_bytes,
         data_version, position, columns(id, source_column, original_name, display_name, type, role,
         aggregation, decimal_separator, date_order, position, confidence))),
       pages(id, title, sheet_id, position, widgets(id, spec, position))`,
    )
    .eq('id', id)
    .maybeSingle();
  // 22P02: the id in the page URL is not a UUID.
  if (response.error?.code === '22P02' || (!response.error && !response.data))
    throw dashboardMissing();
  const { imports, pages, ...d } = unwrap(response);

  return {
    ...d,
    file_name: imports.file_name,
    sheets: imports.sheets.sort(byPosition).map(({ columns, position: _, ...s }) => ({
      ...s,
      columns: readColumns(columns),
    })),
    pages: pages.sort(byPosition).map(({ widgets, position: _, ...p }) => ({
      ...p,
      widgets: widgets.sort(byPosition).map((w) => ({
        id: w.id,
        spec: widgetSpecSchema.safeParse(w.spec).data ?? null,
      })),
    })),
  };
}

type ColumnRow = {
  decimal_separator: string;
  date_order: string;
  aggregation: string | null;
  position: number;
};

function readColumns(rows: ColumnRow[]): Column[] {
  const parsed = columnSchema.array().safeParse(
    rows.sort(byPosition).map(({ decimal_separator, date_order, aggregation, ...c }) => ({
      ...c,
      ...(aggregation === null ? {} : { aggregation }),
      text_format: { decimal: decimal_separator, date_order },
    })),
  );
  if (!parsed.success) throw appError('unknown');
  return parsed.data;
}

export async function renameDashboard(
  client: TampakClient,
  id: string,
  title: string,
): Promise<void> {
  const response = await client
    .from('dashboards')
    .update({ title: checkTitle(title, 'Judul dashboard') })
    .eq('id', id)
    .select('id');
  if (unwrap(response).length === 0) throw dashboardMissing();
}

/** Deletes the data and files too (K18). A dashboard that is already gone counts as success. */
export async function deleteDashboard(client: TampakClient, id: string): Promise<void> {
  const { data, error, status } = await client
    .from('dashboards')
    .select('import_id')
    .eq('id', id)
    .maybeSingle();
  if (error) throw databaseError(error.code, status);
  if (data) await deleteImport(client, data.import_id);
}
