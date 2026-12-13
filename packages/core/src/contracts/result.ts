import { cellValueSchema, columnIdSchema, timeUnitSchema } from './base.ts';
import { z } from './zod.ts';

const nullableNumber = z.number().nullable();

/** `null` always means "no data", never 0. */
export const widgetResultSchema = z.discriminatedUnion('shape', [
  z.strictObject({
    shape: z.literal('number'),
    value: nullableNumber,
    /** Set when the number covers only part of the data, so the card can name it (K27). */
    period: z.strictObject({ from: z.string(), to: z.string() }).nullable(),
    comparison: z
      .strictObject({
        value: nullableNumber,
        /** Fraction: 0.12 means up 12%. `null` when the compared value is missing or 0. */
        change: nullableNumber,
      })
      .nullable(),
  }),
  z.strictObject({
    shape: z.literal('series'),
    /** First day of the period (`YYYY-MM-DD`) when `time_unit` is set. `null` for empty cells. */
    categories: z.array(z.string().nullable()),
    /**
     * With `group_by`, `name` is the group value. With several measures it is the column id of the
     * measure (`null` for a count). Otherwise `null`.
     */
    series: z.array(
      z.strictObject({ name: z.string().nullable(), values: z.array(nullableNumber) }),
    ),
    time_unit: timeUnitSchema.nullable(),
    /** The last category combines everything beyond `limit`. */
    has_other: z.boolean(),
  }),
  z.strictObject({ shape: z.literal('table'), total_rows: z.number().int().min(0) }),
]);
export type WidgetResult = z.infer<typeof widgetResultSchema>;

export const tableRowSchema = z.strictObject({
  row_id: z.string(),
  source: z.enum(['excel', 'web']),
  values: z.record(columnIdSchema, cellValueSchema),
});
export type TableRow = z.infer<typeof tableRowSchema>;

export const rowEditSchema = z.strictObject({
  id: z.uuid(),
  sheet_id: z.uuid(),
  row_key: z.string().min(1),
  action: z.enum(['update', 'insert']),
  /** Only the changed columns for `update`. Values are already converted to the column type. */
  data: z.record(columnIdSchema, cellValueSchema),
  created_at: z.iso.datetime({ offset: true }),
});
export type RowEdit = z.infer<typeof rowEditSchema>;
