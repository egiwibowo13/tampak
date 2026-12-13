/** `bindTemplate` and `autoDashboard`: from a template or from column roles to widgets (RI 10.3). */
import type { Column } from '../contracts/detection';
import type { AutoDashboard, BindTemplate } from '../contracts/interfaces';
import { type Template, type TemplateWidget, usedKeys } from '../contracts/template';
import type { Filter, Measure, WidgetSpec } from '../contracts/widget';

type Body = NonNullable<TemplateWidget['fallback']>;

function bindWidget(
  body: Body,
  template: Template,
  ids: Map<string, string>,
  sheetId: string,
): WidgetSpec | null {
  if (usedKeys(body).some((key) => !ids.has(key))) return null;
  const id = (key: string) => ids.get(key) as string;

  const filter = (f: NonNullable<Body['filters']>[number]): Filter => {
    const known = template.columns.find((c) => c.key === f.column)?.known_values;
    if ('other_column' in f)
      return { ...f, column: id(f.column), other_column: id(f.other_column) };
    if (f.op === 'in' && known) {
      // Every spelling of the chosen values, compared without case or extra spaces.
      const values = f.values.flatMap((v) => [v, ...(known[v] ?? [])]);
      return { op: 'in', column: id(f.column), values: [...new Set(values)], loose: true };
    }
    return { ...f, column: id(f.column) };
  };
  const filters = (list: Body['filters']) => (list ? { filters: list.map(filter) } : {});
  type Base = Extract<Body['measures'][number], { agg: 'count' } | { column: string }>;
  const base = (m: Base) =>
    'column' in m
      ? { ...m, column: id(m.column), ...filters(m.filters) }
      : { ...m, ...filters(m.filters) };

  const { x, group_by, measures, filters: own, ...rest } = body;
  delete (rest as { fallback?: unknown }).fallback;
  return {
    ...rest,
    sheet_id: sheetId,
    ...(x === undefined ? {} : { x: id(x) }),
    ...(group_by === undefined ? {} : { group_by: id(group_by) }),
    ...filters(own),
    measures: measures.map((m) =>
      'a' in m ? { agg: m.agg, a: base(m.a), b: base(m.b) } : base(m),
    ) as Measure[],
  };
}

/** Widgets whose columns are not mapped use their `fallback`, or are left out. */
export const bindTemplate: BindTemplate = (template, mapping, sheetId) => {
  const ids = new Map(mapping.flatMap((m) => (m.column_id ? [[m.key, m.column_id]] : [])));
  return template.dashboard.pages
    .map((page) => ({
      title: page.title,
      widgets: page.widgets.flatMap((w) => {
        const bound =
          bindWidget(w, template, ids, sheetId) ??
          (w.fallback ? bindWidget(w.fallback, template, ids, sheetId) : null);
        return bound ? [bound] : [];
      }),
    }))
    .filter((page) => page.widgets.length > 0);
};

const MAX_CARDS = 4;
const MAX_BARS = 3;

const short = (text: string) => (text.length > 120 ? `${text.slice(0, 117)}...` : text);

const measureOf = (column: Column): Measure => ({
  agg: column.aggregation ?? 'sum',
  column: column.id,
});

/** A column already called "Total harga" needs no second "Total". */
function cardTitle({ display_name, aggregation }: Column): string {
  if (aggregation === 'avg') return `Rata rata ${display_name}`;
  return /^total\b/i.test(display_name) ? display_name : `Total ${display_name}`;
}

/** For a sheet that matches no template. */
export const autoDashboard: AutoDashboard = (columns, sheetId) => {
  const values = columns.filter((c) => c.role === 'value');
  const categories = columns.filter((c) => c.role === 'category');
  const time = columns.find((c) => c.role === 'time' && c.type === 'date');
  const widget = (w: Omit<WidgetSpec, 'version' | 'sheet_id' | 'title'>, title: string) => ({
    version: 1 as const,
    sheet_id: sheetId,
    title: short(title),
    ...w,
  });
  const first = values[0];
  const main: Measure = first ? measureOf(first) : { agg: 'count' };
  const mainName = first?.display_name ?? 'Jumlah baris';

  const cards = values
    .slice(0, MAX_CARDS)
    .map((c) => widget({ kind: 'kpi', measures: [measureOf(c)] }, cardTitle(c)));
  if (cards.length === 0)
    cards.push(widget({ kind: 'kpi', measures: [{ agg: 'count' }] }, 'Jumlah baris'));

  const line = time
    ? [
        widget(
          { kind: 'line', x: time.id, time_unit: 'month', measures: [main] },
          `${mainName} per bulan`,
        ),
      ]
    : [];
  const bars = categories
    .slice(0, MAX_BARS)
    .map((c) =>
      widget({ kind: 'bar', x: c.id, measures: [main] }, `${mainName} per ${c.display_name}`),
    );
  // The ranking prefers a category that has no bar chart of its own.
  const ranked = categories[MAX_BARS] ?? categories.at(-1);
  const ranking =
    ranked && first
      ? [
          widget(
            { kind: 'ranking', x: ranked.id, measures: [main], limit: 10 },
            `10 ${ranked.display_name} teratas`,
          ),
        ]
      : [];

  return [
    ...cards,
    ...line,
    ...bars,
    ...ranking,
    widget({ kind: 'table', measures: [] }, 'Data lengkap'),
  ];
};
