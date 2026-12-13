/** Runs one `WidgetSpec` against a loaded sheet and shapes the answer for the charts. */
import type { Filter, Measure, WidgetResult, WidgetSpec } from '@tampak/core';
import { comparedPeriod, fillPeriods, lastMonth, type Period, type TimeStep } from './period';
import { type ColumnTypes, filterSql, measureSql, whereSql } from './query';
import { column, invalidSpec, join, param, raw, type Sql, sql } from './sql';

export type Run = (query: Sql) => Promise<Record<string, unknown>[]>;

const MAX_POINTS = 2000;
const MAX_CATEGORIES = 50;
const DONUT_SLICES = 6;
const MAX_GROUPS = 12;
export const OTHER = 'Lainnya';

type Context = { run: Run; source: Sql; columns: ColumnTypes; filters: Filter[] };

const number = (v: unknown): number | null =>
  v === null || v === undefined || !Number.isFinite(Number(v)) ? null : Number(v);
const text = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));

async function measureOnce(ctx: Context, measure: Measure, filters: Filter[]) {
  const [row] = await ctx.run(
    sql`SELECT ${measureSql(measure, ctx.columns)} AS v, count(*) AS n
        FROM ${ctx.source} ${whereSql(filters, ctx.columns)}`,
  );
  return { value: number(row?.v), rows: Number(row?.n ?? 0) };
}

async function kpi(ctx: Context, spec: WidgetSpec): Promise<WidgetResult> {
  const measure = spec.measures[0] as Measure;
  if (!spec.compare) {
    const { value } = await measureOnce(ctx, measure, ctx.filters);
    return { shape: 'number', value, period: null, comparison: null };
  }

  const x = spec.x as string;
  if (ctx.columns.get(x) !== 'DATE') throw invalidSpec();
  const chosen = ctx.filters.find((f) => f.column === x && f.op === 'between');
  // The other filters apply to both periods, the chosen period itself is replaced.
  const rest = ctx.filters.filter((f) => f !== chosen);
  let period: Period;
  if (chosen && chosen.op === 'between') {
    period = { from: String(chosen.from), to: String(chosen.to) };
  } else {
    const [row] = await ctx.run(
      sql`SELECT CAST(max(${column(x)}) AS VARCHAR) AS newest FROM ${ctx.source}
          ${whereSql(rest, ctx.columns)}`,
    );
    const newest = text(row?.newest);
    if (!newest) return { shape: 'number', value: null, period: null, comparison: null };
    period = lastMonth(newest);
  }

  const within = (p: Period): Filter[] => [
    ...rest,
    { column: x, op: 'between', from: p.from, to: p.to },
  ];
  const current = await measureOnce(ctx, measure, within(period));
  const before = await measureOnce(ctx, measure, within(comparedPeriod(period, spec.compare)));
  // No rows means no data, not zero.
  const value = before.rows === 0 ? null : before.value;
  const change =
    value === null || value === 0 || current.value === null
      ? null
      : (current.value - value) / Math.abs(value);
  return { shape: 'number', value: current.value, period, comparison: { value, change } };
}

async function timeSeries(ctx: Context, spec: WidgetSpec, x: string): Promise<WidgetResult> {
  const step: TimeStep = spec.time_unit ?? 'day';
  const bucket = sql`CAST(CAST(date_trunc(${raw(`'${step}'`)}, ${column(x)}) AS DATE) AS VARCHAR)`;
  const where = whereSql(ctx.filters, ctx.columns);
  const groups = spec.group_by ? await topGroups(ctx, spec) : null;
  const measures = spec.measures.map(
    (m, i) => sql`${measureSql(m, ctx.columns)} AS ${raw(`m${i}`)}`,
  );

  const select = groups
    ? sql`SELECT ${bucket} AS k, ${groups.expression} AS g, ${join(measures, ', ')}
          FROM ${ctx.source} ${where} GROUP BY 1, 2 ORDER BY 1, 2`
    : sql`SELECT ${bucket} AS k, ${join(measures, ', ')}
          FROM ${ctx.source} ${where} GROUP BY 1 ORDER BY 1`;
  // Rows without a date cannot be placed on a time axis.
  const rows = (await ctx.run(select)).filter((r) => r.k !== null);

  const present = [...new Set(rows.map((r) => String(r.k)))];
  let categories =
    fillPeriods(present[0] ?? '1', present.at(-1) ?? '0', step, MAX_POINTS) ?? present;
  if (spec.limit) categories = categories.slice(-spec.limit);
  // An empty period is zero for a count or a sum, and no data for an average or a ratio.
  const empty = (m: Measure) =>
    m.agg === 'sum' || m.agg === 'count' || m.agg === 'count_distinct' ? 0 : null;

  const series = (groups ? groups.names : spec.measures).map((entry, i) => {
    const measure = (groups ? spec.measures[0] : entry) as Measure;
    const byKey = new Map(
      rows
        .filter((r) => !groups || text(r.g) === entry)
        .map((r) => [String(r.k), number(r[groups ? 'm0' : `m${i}`])]),
    );
    return {
      name: groups ? (entry as string | null) : seriesName(spec, measure),
      values: categories.map((k) => (byKey.has(k) ? (byKey.get(k) ?? null) : empty(measure))),
    };
  });
  return { shape: 'series', categories, series, time_unit: step, has_other: false };
}

const seriesName = (spec: WidgetSpec, measure: Measure) =>
  spec.measures.length > 1 && 'column' in measure ? measure.column : null;

/** The biggest groups keep their own series, the rest are combined. */
async function topGroups(ctx: Context, spec: WidgetSpec) {
  const name = sql`CAST(${column(spec.group_by as string)} AS VARCHAR)`;
  const rows = await ctx.run(
    sql`SELECT ${name} AS g, ${measureSql(spec.measures[0] as Measure, ctx.columns)} AS v
        FROM ${ctx.source} ${whereSql(ctx.filters, ctx.columns)}
        GROUP BY 1 ORDER BY 2 DESC NULLS LAST, 1`,
  );
  if (rows.length <= MAX_GROUPS) return { expression: name, names: rows.map((r) => text(r.g)) };
  const kept = rows.slice(0, MAX_GROUPS - 1).map((r) => text(r.g));
  const listed = join(
    kept.filter((g) => g !== null).map((g) => param(g as string)),
    ', ',
  );
  const nullKept = raw(kept.includes(null) ? `WHEN ${name.text} IS NULL THEN NULL` : '');
  const expression = sql`CASE ${nullKept} WHEN ${name} IN (${listed}) THEN ${name} ELSE ${raw(`'${OTHER}'`)} END`;
  return { expression, names: [...kept, OTHER] };
}

async function categorySeries(ctx: Context, spec: WidgetSpec, x: string): Promise<WidgetResult> {
  const key = sql`CAST(${column(x)} AS VARCHAR)`;
  const where = whereSql(ctx.filters, ctx.columns);
  const measures = spec.measures.map(
    (m, i) => sql`${measureSql(m, ctx.columns)} AS ${raw(`m${i}`)}`,
  );
  const direction = raw(spec.sort === 'asc' ? 'ASC' : 'DESC');
  const limit = spec.limit ?? (spec.kind === 'donut' ? DONUT_SLICES : MAX_CATEGORIES);
  const rows = await ctx.run(
    sql`SELECT ${key} AS k, ${join(measures, ', ')} FROM ${ctx.source} ${where}
        GROUP BY 1 ORDER BY m0 ${direction} NULLS LAST, 1 LIMIT ${raw(String(Math.floor(limit) + 1))}`,
  );
  const cut = rows.length > limit;
  const shown = rows.slice(0, limit);
  const categories = shown.map((r) => text(r.k));
  const groups = spec.group_by ? await topGroups(ctx, spec) : null;

  let series: { name: string | null; values: (number | null)[] }[];
  if (groups) {
    const found = await ctx.run(
      sql`SELECT ${key} AS k, ${groups.expression} AS g, ${measures[0] as Sql} FROM ${ctx.source}
          ${where} GROUP BY 1, 2`,
    );
    series = groups.names.map((name) => ({
      name,
      values: categories.map((k) =>
        number(found.find((r) => text(r.k) === k && text(r.g) === name)?.m0),
      ),
    }));
  } else {
    series = spec.measures.map((m, i) => ({
      name: seriesName(spec, m),
      values: shown.map((r) => number(r[`m${i}`])),
    }));
  }

  // Only a donut shows parts of a whole, so only there is the remainder added as one slice. It is
  // computed from its own rows, because averages and distinct counts cannot be added up.
  const hasOther = cut && spec.kind === 'donut';
  if (hasOther) {
    const listed = categories.filter((c) => c !== null).map((c) => param(c as string));
    const inShown = listed.length > 0 ? sql`${key} IN (${join(listed, ', ')})` : raw('false');
    const isShown = categories.includes(null)
      ? sql`(${key} IS NULL OR ${inShown})`
      : sql`coalesce(${inShown}, false)`;
    const conditions = [
      ...ctx.filters.map((f) => sql`(${filterSql(f, ctx.columns)})`),
      sql`NOT ${isShown}`,
    ];
    const [rest] = await ctx.run(
      sql`SELECT ${measures[0] as Sql} FROM ${ctx.source} WHERE ${join(conditions, ' AND ')}`,
    );
    categories.push(OTHER);
    series[0]?.values.push(number(rest?.m0));
  }
  return { shape: 'series', categories, series, time_unit: null, has_other: hasOther };
}

export async function runWidget(
  run: Run,
  source: Sql,
  columns: ColumnTypes,
  spec: WidgetSpec,
  globalFilters: Filter[],
): Promise<WidgetResult> {
  // A filter from the page applies only to sheets that have its column.
  const filters = [...(spec.filters ?? []), ...globalFilters.filter((f) => columns.has(f.column))];
  const ctx: Context = { run, source, columns, filters };
  if (spec.kind === 'table') {
    const [row] = await run(sql`SELECT count(*) AS n FROM ${source} ${whereSql(filters, columns)}`);
    return { shape: 'table', total_rows: Number(row?.n ?? 0) };
  }
  if (spec.kind === 'kpi') return kpi(ctx, spec);
  const x = spec.x as string;
  const type = columns.get(x);
  if (!type) throw invalidSpec();
  return type === 'DATE' ? timeSeries(ctx, spec, x) : categorySeries(ctx, spec, x);
}
