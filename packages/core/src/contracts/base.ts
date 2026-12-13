import { z } from './zod.ts';

export const columnTypeSchema = z.enum(['text', 'number', 'rupiah', 'percent', 'date']);
export type ColumnType = z.infer<typeof columnTypeSchema>;

export const columnRoleSchema = z.enum(['time', 'category', 'value', 'key', 'ignore']);
export type ColumnRole = z.infer<typeof columnRoleSchema>;

export const timeUnitSchema = z.enum(['day', 'week', 'month', 'year']);
export type TimeUnit = z.infer<typeof timeUnitSchema>;

/** Unique within one sheet, and used as the Parquet column name. */
export const columnIdSchema = z.string().regex(/^c_[a-z0-9]{1,40}$/);

/** Column key inside a template, such as `date` or `clock_in`. */
export const templateKeySchema = z.string().regex(/^[a-z][a-z0-9_]{0,39}$/);

/**
 * Value of one cell. Dates are always `YYYY-MM-DD`, times are always `HH:MM`, and percentages are
 * always fractions (12.5% is stored as 0.125).
 */
export const cellValueSchema = z.union([z.string(), z.number(), z.boolean(), z.null()]);
export type CellValue = z.infer<typeof cellValueSchema>;
