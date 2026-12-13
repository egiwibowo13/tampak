/** Matching Excel columns to template columns (RI 8.3), and the fingerprint of a sheet (RI 8.4). */
import type { Column } from '../contracts/detection';
import type { MatchTemplates } from '../contracts/interfaces';
import type { Mapping, Synonyms, Template, TemplateColumn } from '../contracts/template';
import { jaroWinkler, normalizeName } from './similarity';

const SIMILAR = 0.85;
const SAME_NAME = 60;
const SIMILAR_NAME = 30;
const TYPE_FITS = 30;
const AUTOMATIC = 80;
const LOWEST = 50;
const RECOMMENDED_ABOVE = 70;

const NUMERIC = new Set(['number', 'rupiah']);

function typeFits(column: Column, target: TemplateColumn): boolean {
  if (column.type === target.type) return true;
  if (NUMERIC.has(column.type) && NUMERIC.has(target.type)) return true;
  // A code can be stored as a number.
  return target.role === 'key' && column.type === 'number';
}

/** 0 to 100. A type that does not fit always gives 0, whatever the name says. */
export function matchScore(column: Column, target: TemplateColumn, synonyms: Synonyms): number {
  if (!typeFits(column, target)) return 0;
  const name = normalizeName(column.original_name || column.display_name);
  const aliases = new Map<string, number>();
  // Order matters: the template overrides the shared dictionary for the same alias.
  for (const source of [synonyms[target.key], target.synonyms]) {
    for (const [alias, weight] of Object.entries(source ?? {}))
      aliases.set(normalizeName(alias), weight);
  }
  for (const own of [target.name, target.key.replaceAll('_', ' ')]) {
    const key = normalizeName(own);
    if (!aliases.has(key)) aliases.set(key, SAME_NAME);
  }
  const exact = aliases.get(name);
  const similar =
    exact === undefined && [...aliases.keys()].some((a) => jaroWinkler(name, a) > SIMILAR);
  return Math.min(100, (exact ?? (similar ? SIMILAR_NAME : 0)) + TYPE_FITS);
}

export const matchStatus = (score: number) =>
  score >= AUTOMATIC ? 'matched' : score >= LOWEST ? 'needs_review' : 'unselected';

/** The best pairs first, so no column is used twice. */
function mapColumns(columns: Column[], template: Template, synonyms: Synonyms): Mapping {
  const pairs = template.columns
    .flatMap((target, order) =>
      columns.map((column) => ({
        key: target.key,
        order,
        column,
        score: matchScore(column, target, synonyms),
        sameType: Number(column.type === target.type),
      })),
    )
    .filter((p) => p.score >= LOWEST)
    .sort(
      (a, b) => b.score - a.score || a.column.position - b.column.position || a.order - b.order,
    );

  const chosen = new Map<string, { id: string; score: number }>();
  const used = new Set<string>();
  for (const pair of pairs) {
    if (chosen.has(pair.key) || used.has(pair.column.id)) continue;
    chosen.set(pair.key, { id: pair.column.id, score: pair.score });
    used.add(pair.column.id);
  }
  return template.columns.map(({ key }) => {
    const found = chosen.get(key);
    const score = found?.score ?? 0;
    return { key, column_id: found?.id ?? null, score, status: matchStatus(score) };
  });
}

/** Every template with its mapping, the recommended and best matching ones first. */
export const matchTemplates: MatchTemplates = (columns, templates, synonyms) =>
  templates
    .map((template) => {
      const mapping = mapColumns(columns, template, synonyms);
      const required = new Set(template.columns.filter((c) => c.required).map((c) => c.key));
      // Without required columns, the mapped ones count.
      const counted = mapping.filter((m) =>
        required.size > 0 ? required.has(m.key) : m.column_id !== null,
      );
      const score = counted.reduce((sum, m) => sum + m.score, 0) / Math.max(1, counted.length);
      return {
        template_id: template.id,
        template_version: template.version,
        score,
        recommended: score > RECOMMENDED_ABOVE && counted.every((m) => m.column_id !== null),
        mapping,
      };
    })
    .sort(
      (a, b) =>
        Number(b.recommended) - Number(a.recommended) ||
        b.score - a.score ||
        b.mapping.filter((m) => m.column_id).length - a.mapping.filter((m) => m.column_id).length ||
        a.template_id.localeCompare(b.template_id),
    );

/** The same sheet name, column names in the same order, and types give the same fingerprint. */
export function fingerprint(sheetName: string, columns: Column[]): string {
  const text = JSON.stringify([
    normalizeName(sheetName),
    ...[...columns]
      .sort((a, b) => a.position - b.position)
      .map((c) => [normalizeName(c.original_name), c.type]),
  ]);
  // FNV 1a, 64 bit. It only has to tell layouts apart, it protects nothing.
  let hash = 0xcbf29ce484222325n;
  for (let i = 0; i < text.length; i++) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(text.charCodeAt(i))) * 0x100000001b3n);
  }
  return `v1-${hash.toString(16).padStart(16, '0')}`;
}
