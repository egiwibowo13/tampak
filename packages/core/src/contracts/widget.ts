import { columnIdSchema, timeUnitSchema } from './base.ts';
import { z } from './zod.ts';

export const widgetKindSchema = z.enum([
  'kpi',
  'line',
  'area',
  'bar',
  'bar_horizontal',
  'donut',
  'ranking',
  'table',
]);
export type WidgetKind = z.infer<typeof widgetKindSchema>;

const compareOpSchema = z.enum(['lt', 'lte', 'gt', 'gte']);
const compareValueSchema = z.union([z.string(), z.number()]);

/**
 * Stored specs refer to columns by id (`c_...`), template specs by `key`. The shape is the same, so
 * the schema is built from the kind of column reference.
 */
export function createWidgetSchemas<K extends z.ZodType<string>>(column: K) {
  const filter = z.union([
    z.strictObject({
      column,
      op: z.literal('in'),
      values: z.array(z.string()).min(1),
      /** Ignore case and surrounding spaces. Set by `bindTemplate` from `known_values`. */
      loose: z.boolean().optional(),
    }),
    /** Both ends are included. */
    z.strictObject({
      column,
      op: z.literal('between'),
      from: compareValueSchema,
      to: compareValueSchema,
    }),
    z.strictObject({ column, op: compareOpSchema, value: compareValueSchema }),
    z.strictObject({ column, op: compareOpSchema, other_column: column }),
  ]);

  const baseMeasure = z.union([
    z.strictObject({
      agg: z.enum(['sum', 'avg', 'min', 'max', 'count_distinct']),
      column,
      filters: z.array(filter).optional(),
    }),
    z.strictObject({ agg: z.literal('count'), filters: z.array(filter).optional() }),
  ]);

  const measure = z.union([
    baseMeasure,
    z.strictObject({ agg: z.enum(['ratio', 'difference']), a: baseMeasure, b: baseMeasure }),
  ]);

  const widgetBody = z.strictObject({
    version: z.literal(1),
    kind: widgetKindSchema,
    title: z.string().trim().min(1).max(120),
    /** Category or time axis. For `kpi`, the time column used by `compare`. */
    x: column.optional(),
    /** More than one means several series. Empty for `table`. */
    measures: z.array(measure).max(6),
    group_by: column.optional(),
    time_unit: timeUnitSchema.optional(),
    filters: z.array(filter).max(20).optional(),
    sort: z.enum(['asc', 'desc']).optional(),
    limit: z.number().int().min(1).max(1000).optional(),
    /**
     * Computed from the global `between` filter on column `x`. Without that filter the comparison
     * is `null`.
     */
    compare: z.enum(['previous_period', 'previous_year']).optional(),
    format: z.enum(['rupiah', 'number', 'percent']).optional(),
  });

  return { filter, baseMeasure, measure, widgetBody };
}

type WidgetShape = {
  kind: WidgetKind;
  measures: unknown[];
  x?: string | undefined;
  group_by?: string | undefined;
  compare?: string | undefined;
};

/** Rules across fields, shared by stored specs and template specs. */
export function checkWidgetShape(w: WidgetShape, ctx: z.RefinementCtx): void {
  const fail = (path: string, message: string) =>
    ctx.addIssue({ code: 'custom', path: [path], message });

  if (w.kind === 'table') {
    if (w.measures.length > 0) fail('measures', 'table takes no measures');
    return;
  }
  if (w.measures.length === 0) fail('measures', `${w.kind} needs at least one measure`);
  if (w.kind === 'kpi') {
    if (w.measures.length > 1) fail('measures', 'kpi takes a single measure');
    if (w.group_by !== undefined) fail('group_by', 'kpi takes no group_by');
    if (w.compare !== undefined && w.x === undefined) fail('x', 'compare needs a time column in x');
    return;
  }
  if (w.x === undefined) fail('x', `${w.kind} needs x`);
  if (w.compare !== undefined) fail('compare', 'compare is only for kpi');
  if (w.group_by !== undefined && w.measures.length > 1)
    fail('group_by', 'group_by only works with a single measure');
  if ((w.kind === 'donut' || w.kind === 'ranking') && w.measures.length > 1)
    fail('measures', `${w.kind} takes a single measure`);
  if ((w.kind === 'donut' || w.kind === 'ranking') && w.group_by !== undefined)
    fail('group_by', `${w.kind} takes no group_by`);
}

const schemas = createWidgetSchemas(columnIdSchema);

export const filterSchema = schemas.filter;
export type Filter = z.infer<typeof filterSchema>;

export const baseMeasureSchema = schemas.baseMeasure;
export type BaseMeasure = z.infer<typeof baseMeasureSchema>;

export const measureSchema = schemas.measure;
export type Measure = z.infer<typeof measureSchema>;

export const widgetSpecSchema = schemas.widgetBody
  .extend({ sheet_id: z.string().min(1) })
  .superRefine(checkWidgetShape);
export type WidgetSpec = z.infer<typeof widgetSpecSchema>;
