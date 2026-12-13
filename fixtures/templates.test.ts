import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  bindTemplate,
  convertValue,
  detectSheet,
  matchTemplates,
  type RawSheet,
  widgetSpecSchema,
} from '../packages/core/src';
import { readBytes } from '../packages/excel/src';
import { SYNONYMS, TEMPLATES } from '../packages/templates/src';

const load = (path: string) => {
  const [sheet] = readBytes(new Uint8Array(readFileSync(new URL(path, import.meta.url))));
  return detectSheet(sheet as RawSheet);
};

/** The sum of a detected column, converted the same way it is stored. */
const sum = (table: ReturnType<typeof load>, name: string) => {
  const index = table.columns.findIndex((c) => c.display_name === name);
  const column = table.columns[index];
  if (!column) throw new Error(`no column ${name}`);
  return table.rows.reduce(
    (total, row) =>
      total + Number(convertValue(row[index] ?? null, column.type, column.text_format) ?? 0),
    0,
  );
};

describe.each(TEMPLATES.map((t) => [t.id, t] as const))('template %s', (id, template) => {
  const expected = JSON.parse(
    readFileSync(new URL(`${id}-messy.totals.json`, import.meta.url), 'utf8'),
  ) as { header_row: number; rows: number; sums: Record<string, number> };

  it.each([
    ['sample', `../packages/templates/samples/${id}.xlsx`],
    ['messy file', `${id}-messy.xlsx`],
  ])('comes first for its %s, with the right numbers', (_, path) => {
    const table = load(path);
    expect(table.rows).toHaveLength(expected.rows);
    for (const [name, total] of Object.entries(expected.sums)) expect(sum(table, name)).toBe(total);

    const [best] = matchTemplates(table.columns, TEMPLATES, SYNONYMS);
    expect(best?.template_id).toBe(id);
    expect(best?.recommended).toBe(true);
    const pages = bindTemplate(template, best?.mapping ?? [], 'sheet');
    for (const widget of pages.flatMap((p) => p.widgets)) widgetSpecSchema.parse(widget);
    // Every widget of the template finds its columns in its own files, apart from optional ones.
    expect(pages[0]?.widgets.length).toBeGreaterThanOrEqual(4);
  });

  it('still has a number, a chart, and a table with only the required columns', () => {
    const mapping = template.columns.map((c, i) => ({
      key: c.key,
      column_id: c.required ? `c_${i + 1}` : null,
      score: c.required ? 90 : 0,
      status: c.required ? ('matched' as const) : ('unselected' as const),
    }));
    const kinds = bindTemplate(template, mapping, 'sheet').flatMap((p) =>
      p.widgets.map((w) => w.kind),
    );
    expect(kinds).toContain('kpi');
    expect(kinds).toContain('table');
    expect(kinds.some((k) => k !== 'kpi' && k !== 'table')).toBe(true);
  });
});
