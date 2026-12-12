import { columnIdSchema, columnRoleSchema, columnTypeSchema, templateKeySchema } from './base.ts';
import { aggregationSchema } from './detection.ts';
import { checkWidgetShape, createWidgetSchemas } from './widget.ts';
import { z } from './zod.ts';

/** 60 for a clear alias, 40 for an ambiguous one. */
export const synonymWeightSchema = z.union([z.literal(40), z.literal(60)]);

const aliasSchema = z.record(z.string().min(1), synonymWeightSchema);

/** Template column key to its aliases and their weights. */
export const synonymsSchema = z.record(templateKeySchema, aliasSchema);
export type Synonyms = z.infer<typeof synonymsSchema>;

export const templateColumnSchema = z.strictObject({
  key: templateKeySchema,
  name: z.string().min(1),
  type: columnTypeSchema,
  role: columnRoleSchema,
  aggregation: aggregationSchema.optional(),
  required: z.boolean(),
  /** Overrides the shared dictionary for the same alias, in this template only. */
  synonyms: aliasSchema.optional(),
  /** Canonical value to every spelling treated as the same. */
  known_values: z.record(z.string(), z.array(z.string().min(1)).min(1)).optional(),
});
export type TemplateColumn = z.infer<typeof templateColumnSchema>;

const schemas = createWidgetSchemas(templateKeySchema);

const fallbackWidgetSchema = schemas.widgetBody.superRefine(checkWidgetShape);

export const templateWidgetSchema = schemas.widgetBody
  .extend({
    /** Used when a column of this widget is not mapped. */
    fallback: fallbackWidgetSchema.optional(),
  })
  .superRefine(checkWidgetShape);
export type TemplateWidget = z.infer<typeof templateWidgetSchema>;

type WidgetBody = z.infer<typeof fallbackWidgetSchema>;

/** Every column key a template widget refers to, without its `fallback`. */
export function usedKeys(w: WidgetBody): string[] {
  const keys = new Set<string>();
  const addFilters = (filters: WidgetBody['filters']) => {
    for (const f of filters ?? []) {
      keys.add(f.column);
      if ('other_column' in f) keys.add(f.other_column);
    }
  };
  if (w.x !== undefined) keys.add(w.x);
  if (w.group_by !== undefined) keys.add(w.group_by);
  addFilters(w.filters);
  for (const m of w.measures) {
    for (const base of 'a' in m ? [m.a, m.b] : [m]) {
      if ('column' in base) keys.add(base.column);
      addFilters(base.filters);
    }
  }
  return [...keys];
}

export const templateSchema = z
  .strictObject({
    id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
    version: z.number().int().min(1),
    name: z.string().min(1),
    industry: z.string().min(1),
    description: z.string().min(1),
    columns: z.array(templateColumnSchema).min(1),
    dashboard: z.strictObject({
      pages: z
        .array(
          z.strictObject({
            title: z.string().min(1),
            widgets: z.array(templateWidgetSchema).min(1),
          }),
        )
        .min(1),
    }),
    sample_file: z.string().optional(),
  })
  .superRefine((t, ctx) => {
    const known = new Set(t.columns.map((c) => c.key));
    if (known.size !== t.columns.length)
      ctx.addIssue({ code: 'custom', path: ['columns'], message: 'duplicate column key' });
    t.dashboard.pages.forEach((page, i) => {
      page.widgets.forEach((w, j) => {
        for (const body of w.fallback ? [w, w.fallback] : [w]) {
          for (const key of usedKeys(body)) {
            if (!known.has(key))
              ctx.addIssue({
                code: 'custom',
                path: ['dashboard', 'pages', i, 'widgets', j],
                message: `column "${key}" is not in the template`,
              });
          }
        }
      });
    });
  });
export type Template = z.infer<typeof templateSchema>;

/** `matched` from score 80, `needs_review` from 50 to 79, otherwise `unselected`. */
export const matchStatusSchema = z.enum(['matched', 'needs_review', 'unselected']);
export type MatchStatus = z.infer<typeof matchStatusSchema>;

export const mappingSchema = z.array(
  z.strictObject({
    key: templateKeySchema,
    column_id: columnIdSchema.nullable(),
    score: z.number().min(0).max(100),
    status: matchStatusSchema,
  }),
);
export type Mapping = z.infer<typeof mappingSchema>;

export const matchResultSchema = z.strictObject({
  template_id: z.string(),
  template_version: z.number().int().min(1),
  score: z.number().min(0).max(100),
  recommended: z.boolean(),
  mapping: mappingSchema,
});
export type MatchResult = z.infer<typeof matchResultSchema>;
