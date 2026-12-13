/** `WidgetSpec` to DuckDB SQL (RI 10.2). Column types come from the loaded Parquet file. */
import type { BaseMeasure, Filter, Measure } from '@tampak/core';
import { column, invalidSpec, join, param, raw, type Sql, sql } from './sql';

export type ColumnTypes = ReadonlyMap<string, string>;

const OPERATORS = { lt: '<', lte: '<=', gt: '>', gte: '>=' } as const;

function typeOf(columns: ColumnTypes, id: string): string {
  const type = columns.get(id);
  if (!type || id.startsWith('_')) throw invalidSpec();
  return type;
}

/** A filter value converted to the type of its column. */
function typed(type: string, value: string | number): Sql {
  if (type === 'DOUBLE') {
    const n = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(n)) throw invalidSpec();
    return sql`CAST(${param(n)} AS DOUBLE)`;
  }
  if (type === 'DATE') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value))) throw invalidSpec();
    return sql`CAST(${param(String(value))} AS DATE)`;
  }
  return param(String(value));
}

export function filterSql(filter: Filter, columns: ColumnTypes): Sql {
  const type = typeOf(columns, filter.column);
  const name = column(filter.column);
  if (filter.op === 'in') {
    const asText = sql`CAST(${name} AS VARCHAR)`;
    const left = filter.loose ? sql`lower(trim(${asText}))` : asText;
    const values = filter.values.map((v) => param(filter.loose ? v.trim().toLowerCase() : v));
    return sql`${left} IN (${join(values, ', ')})`;
  }
  if (filter.op === 'between')
    return sql`${name} BETWEEN ${typed(type, filter.from)} AND ${typed(type, filter.to)}`;
  const operator = raw(OPERATORS[filter.op]);
  if ('other_column' in filter) {
    if (typeOf(columns, filter.other_column) !== type) throw invalidSpec();
    return sql`${name} ${operator} ${column(filter.other_column)}`;
  }
  return sql`${name} ${operator} ${typed(type, filter.value)}`;
}

const all = (filters: Filter[], columns: ColumnTypes): Sql =>
  join(
    filters.map((f) => sql`(${filterSql(f, columns)})`),
    ' AND ',
  );

export const whereSql = (filters: Filter[], columns: ColumnTypes): Sql =>
  filters.length > 0 ? sql`WHERE ${all(filters, columns)}` : raw('');

function baseSql(measure: BaseMeasure, columns: ColumnTypes): Sql {
  const only = measure.filters?.length
    ? sql` FILTER (WHERE ${all(measure.filters, columns)})`
    : raw('');
  if (measure.agg === 'count') return sql`CAST(count(*)${only} AS DOUBLE)`;
  const type = typeOf(columns, measure.column);
  const name = column(measure.column);
  if (measure.agg === 'count_distinct') return sql`CAST(count(DISTINCT ${name})${only} AS DOUBLE)`;
  if (type !== 'DOUBLE') throw invalidSpec();
  return sql`CAST(${raw(measure.agg)}(${name})${only} AS DOUBLE)`;
}

/** A ratio is computed from the two totals, never as an average of ratios per row. */
export function measureSql(measure: Measure, columns: ColumnTypes): Sql {
  if (!('a' in measure)) return baseSql(measure, columns);
  const a = baseSql(measure.a, columns);
  const b = baseSql(measure.b, columns);
  return measure.agg === 'ratio' ? sql`${a} / nullif(${b}, 0)` : sql`${a} - ${b}`;
}
