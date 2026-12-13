/**
 * The dashboards of `/demo` (K13). The sample files ship with the app and go through the same steps
 * as an upload, but the result stays in this tab: nothing is stored and nothing is sent.
 */
import type { Dashboard } from '@tampak/api';
import { TEMPLATES } from '@tampak/templates';
import { createSheet, finalColumns, pagesFor, preferTemplate } from './checkModel';
import { readTables } from './importFile';
import { keepLocalSheet, toParquet } from './workers';

const FILES = import.meta.glob<string>('../../../../packages/templates/samples/*.xlsx', {
  eager: true,
  import: 'default',
  query: '?url&no-inline',
});

const fileOf = (templateId: string) =>
  Object.entries(FILES).find(([path]) => path.endsWith(`/${templateId}.xlsx`))?.[1];

export const DEMOS = TEMPLATES.filter((t) => fileOf(t.id)).map((t) => ({
  id: t.id,
  name: t.name,
}));

export type Demo = Pick<Dashboard, 'title' | 'sheets' | 'pages'>;

/** Sheet ids have the shape the data engine expects. They never reach the server. */
const sheetId = (demo: number, sheet: number) =>
  `00000000-0000-4000-8000-${String(demo * 100 + sheet).padStart(12, '0')}`;

export async function loadDemo(templateId: string): Promise<Demo> {
  const demo = DEMOS.findIndex((d) => d.id === templateId);
  const url = fileOf(templateId);
  const response = url ? await fetch(url) : undefined;
  if (!response?.ok) throw new Error(`Sample file of ${templateId} could not be loaded`);
  const file = new File([await response.blob()], `${templateId}.xlsx`);
  const title = DEMOS[demo]?.name ?? 'Contoh';

  const sheets: Demo['sheets'] = [];
  const pages: Demo['pages'] = [];
  for (const [i, { raw, table }] of (await readTables(file)).sheets.entries()) {
    const sheet = preferTemplate(createSheet(raw, table, [], title), templateId, true);
    const columns = finalColumns(sheet);
    const bytes = await toParquet(sheet.table, columns);
    const id = sheetId(demo + 1, i);
    keepLocalSheet(id, bytes);
    sheets.push({
      id,
      name: table.sheet_name,
      table_area: table.area,
      header_row: table.header_row,
      row_count: table.rows.length,
      size_bytes: bytes.byteLength,
      data_version: 1,
      columns,
    });
    for (const page of pagesFor(sheet, id))
      pages.push({
        id: `${id}-${pages.length}`,
        title: page.title,
        sheet_id: id,
        widgets: page.widgets.map((spec, n) => ({ id: `${id}-${pages.length}-${n}`, spec })),
      });
  }
  return { title, sheets, pages };
}
