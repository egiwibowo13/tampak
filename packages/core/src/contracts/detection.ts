import { cellValueSchema, columnIdSchema, columnRoleSchema, columnTypeSchema } from './base.ts';
import { z } from './zod.ts';

/** Hint from the Excel cell format. `null` for an empty cell. */
export const cellStyleSchema = z.enum(['general', 'date', 'time', 'currency', 'percent', 'error']);
export type CellStyle = z.infer<typeof cellStyleSchema>;

/** Zero based, both ends included. */
export const cellRangeSchema = z.strictObject({
  row_start: z.number().int().min(0),
  col_start: z.number().int().min(0),
  row_end: z.number().int().min(0),
  col_end: z.number().int().min(0),
});
export type CellRange = z.infer<typeof cellRangeSchema>;

/**
 * Sheet content as is. `cells[i][j]` is Excel row i+1 and column j+1. Rows may differ in length.
 * `styles` has the same size as `cells`. Date cells are already `YYYY-MM-DD`, text is not parsed.
 */
export const rawSheetSchema = z.strictObject({
  name: z.string(),
  index: z.number().int().min(0),
  hidden: z.boolean(),
  cells: z.array(z.array(cellValueSchema)),
  styles: z.array(z.array(cellStyleSchema.nullable())),
  merges: z.array(cellRangeSchema),
});
export type RawSheet = z.infer<typeof rawSheetSchema>;

/** How to read text cells. Decided per column, not per cell. */
export const textFormatSchema = z.strictObject({
  decimal: z.enum([',', '.']),
  date_order: z.enum(['day_first', 'month_first']),
});
export type TextFormat = z.infer<typeof textFormatSchema>;

export const aggregationSchema = z.enum(['sum', 'avg', 'min', 'max', 'count_distinct']);
export type Aggregation = z.infer<typeof aggregationSchema>;

export const columnSchema = z.strictObject({
  id: columnIdSchema,
  /** Excel column letter, such as `C`. */
  source_column: z.string().regex(/^[A-Z]{1,3}$/),
  original_name: z.string(),
  display_name: z.string().min(1),
  type: columnTypeSchema,
  role: columnRoleSchema,
  /** Only for role `value`. */
  aggregation: aggregationSchema.optional(),
  text_format: textFormatSchema,
  position: z.number().int().min(0),
  confidence: z.number().min(0).max(100),
});
export type Column = z.infer<typeof columnSchema>;

/** A cell that does not fit its column type. `row` is the Excel row number. */
export const cellIssueSchema = z.strictObject({
  column: columnIdSchema,
  row: z.number().int().min(1),
  value: z.string(),
});
export type CellIssue = z.infer<typeof cellIssueSchema>;

export const detectionWarningSchema = z.strictObject({
  code: z.enum([
    'bad_cells',
    'ambiguous_date',
    'other_table',
    'weak_header',
    'empty_header',
    'duplicate_header',
    'months_across',
    'row_limit_exceeded',
  ]),
  column: columnIdSchema.optional(),
  count: z.number().int().optional(),
});
export type DetectionWarning = z.infer<typeof detectionWarningSchema>;

export const detectionResultSchema = z.strictObject({
  sheet_name: z.string(),
  sheet_index: z.number().int().min(0),
  /** Table area including the header row, such as `A4:G316`. */
  area: z.string().regex(/^[A-Z]{1,3}[1-9]\d*:[A-Z]{1,3}[1-9]\d*$/),
  /** Excel row number of the header. For stacked headers, the lowest one. */
  header_row: z.number().int().min(1),
  header_row_count: z.number().int().min(1).max(3),
  columns: z.array(columnSchema),
  /**
   * Cleaned data rows, in the order of `columns`. Values are **not** converted yet, so the user can
   * change a type without reading the file again. Use `convertValue` from core.
   */
  rows: z.array(z.array(cellValueSchema)),
  /** Excel row number of each entry in `rows`. */
  row_numbers: z.array(z.number().int().min(1)),
  discarded: z.array(
    z.strictObject({
      row: z.number().int().min(1),
      reason: z.enum(['empty', 'total', 'repeated_header', 'note']),
    }),
  ),
  issues: z.array(cellIssueSchema),
  warnings: z.array(detectionWarningSchema),
  confidence: z.number().min(0).max(100),
});
export type DetectionResult = z.infer<typeof detectionResultSchema>;

/** User choices from the clean up screen. `headerRow` is an Excel row number. */
export type DetectionOverrides = { headerRow?: number; area?: string };
