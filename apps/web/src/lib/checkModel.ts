import type { SavedTemplate } from '@tampak/api';
/**
 * The choices made on the check screen and what they turn into. Detection, matching, and widget
 * building live in core. This only keeps the choices and hands them over.
 */
import {
  autoDashboard,
  type BoundPage,
  bindTemplate,
  type CellValue,
  type Column,
  type ColumnRole,
  type ColumnType,
  convertValue,
  type DetectionOverrides,
  type DetectionResult,
  detectSheet,
  fingerprint,
  type Mapping,
  matchTemplates,
  type RawSheet,
  type Template,
  templateSchema,
  type WidgetSpec,
} from '@tampak/core';
import { SYNONYMS, TEMPLATES } from '@tampak/templates';

export type Tab = 'template' | 'custom';
export type TemplateOption = {
  template: Template;
  mapping: Mapping;
  recommended: boolean;
  personal: boolean;
};

export type SheetState = {
  raw: RawSheet;
  table: DetectionResult;
  overrides: DetectionOverrides;
  /** Fingerprint of the table as found without any correction, which is what a next upload gives. */
  autoFingerprint: string;
  /** Saved structure first, then the official templates, best match first. */
  options: TemplateOption[];
  tab: Tab;
  /** The tab picked when the file was read, marked as suggested. */
  suggested: Tab;
  templateId: string;
  mapping: Mapping;
  /** Columns the user changed on the template tab. */
  picked: string[];
  ignored: string[];
  /** Columns as edited on the own structure tab. */
  columns: Column[];
  remember: boolean;
  templateName: string;
};

const NUMERIC: ReadonlySet<ColumnType> = new Set(['number', 'rupiah', 'percent']);

/** A personal template keeps the columns in sheet order, so they are matched by position. */
const positionMapping = (template: Template, columns: Column[]): Mapping =>
  template.columns.map((c, i) => ({
    key: c.key,
    column_id: columns[i]?.id ?? null,
    score: columns[i] ? 100 : 0,
    status: columns[i] ? 'matched' : 'unselected',
  }));

export function createSheet(
  raw: RawSheet,
  table: DetectionResult,
  saved: SavedTemplate[],
  title: string,
): SheetState {
  const print = fingerprint(table.sheet_name, table.columns);
  const own = saved.find(
    (s) => s.fingerprint === print && s.template.columns.length === table.columns.length,
  );
  const official = matchTemplates(table.columns, TEMPLATES, SYNONYMS).flatMap((m) => {
    const template = TEMPLATES.find((t) => t.id === m.template_id);
    return template
      ? [{ template, mapping: m.mapping, recommended: m.recommended, personal: false }]
      : [];
  });
  const options: TemplateOption[] = own
    ? [
        {
          template: own.template,
          mapping: positionMapping(own.template, table.columns),
          recommended: true,
          personal: true,
        },
        ...official,
      ]
    : official;
  const best = options[0] as TemplateOption;
  const tab: Tab = best.recommended ? 'template' : 'custom';
  return {
    raw,
    table,
    overrides: {},
    autoFingerprint: print,
    options,
    tab,
    suggested: tab,
    templateId: best.template.id,
    mapping: best.mapping,
    picked: [],
    ignored: [],
    columns: table.columns,
    remember: true,
    templateName: (own?.template.name ?? title).slice(0, 80),
  };
}

export const optionOf = (sheet: SheetState): TemplateOption =>
  sheet.options.find((o) => o.template.id === sheet.templateId) ??
  (sheet.options[0] as TemplateOption);

export function chooseTemplate(sheet: SheetState, templateId: string): SheetState {
  const option = sheet.options.find((o) => o.template.id === templateId);
  if (!option) return sheet;
  return { ...sheet, templateId, mapping: option.mapping, picked: [], ignored: [] };
}

/**
 * The template picked in the gallery, on a sheet that has at least one of its required columns. A
 * file with one sheet always gets it, so the user sees what is still missing.
 */
export function preferTemplate(
  sheet: SheetState,
  templateId: string,
  onlySheet: boolean,
): SheetState {
  const option = sheet.options.find((o) => o.template.id === templateId);
  if (!option) return sheet;
  const fits = option.template.columns.some(
    (c) => c.required && option.mapping.some((m) => m.key === c.key && m.column_id),
  );
  if (!fits && !onlySheet) return sheet;
  return { ...chooseTemplate(sheet, templateId), tab: 'template' };
}

/** What one Excel column is used for on the template tab: a template key, `extra`, or `ignore`. */
export function choiceOf(sheet: SheetState, columnId: string): string {
  if (sheet.ignored.includes(columnId)) return 'ignore';
  const found = sheet.mapping.find((m) => m.column_id === columnId);
  return found ? `key:${found.key}` : 'extra';
}

/** A template column is used by one Excel column at most, so picking it takes it from the other. */
export function assignColumn(sheet: SheetState, columnId: string, choice: string): SheetState {
  const mapping: Mapping = sheet.mapping.map((m) => {
    if (choice === `key:${m.key}`)
      return { key: m.key, column_id: columnId, score: 100, status: 'matched' };
    return m.column_id === columnId
      ? { key: m.key, column_id: null, score: 0, status: 'unselected' }
      : m;
  });
  const others = sheet.ignored.filter((id) => id !== columnId);
  return {
    ...sheet,
    mapping,
    ignored: choice === 'ignore' ? [...others, columnId] : others,
    picked: sheet.picked.includes(columnId) ? sheet.picked : [...sheet.picked, columnId],
  };
}

/** Keeps type, role, and aggregation of one column consistent with each other. */
function normalized(column: Column): Column {
  const { aggregation, ...rest } = column;
  if (column.role !== 'value') return rest;
  return { ...rest, aggregation: aggregation ?? (column.type === 'percent' ? 'avg' : 'sum') };
}

export function setType(column: Column, type: ColumnType): Column {
  let role: ColumnRole = column.role;
  if (role !== 'ignore') {
    if (type === 'date') role = 'time';
    else if (NUMERIC.has(type) && (role === 'time' || role === 'category')) role = 'value';
    else if (type === 'text' && (role === 'time' || role === 'value')) role = 'category';
  }
  return normalized({ ...column, type, role });
}

export function setRole(column: Column, role: ColumnRole): Column {
  let { type } = column;
  if (role === 'value' && !NUMERIC.has(type)) type = 'number';
  if (role === 'time') type = 'date';
  return normalized({ ...column, type, role });
}

export type Suggestion = Pick<Column, 'id' | 'type' | 'role' | 'display_name'>;

/**
 * Puts the AI suggestion on the own structure tab. Type and role are kept consistent the same way as
 * for a choice made by hand, and a name that is already taken gets a number.
 */
export function applySuggestions(sheet: SheetState, suggestions: Suggestion[]): SheetState {
  const byId = new Map(suggestions.map((s) => [s.id, s]));
  const taken = new Set<string>();
  const columns = sheet.columns.map((column) => {
    const found = byId.get(column.id);
    const base = (found?.display_name ?? column.display_name).trim().slice(0, 190);
    let name = base;
    for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${base} ${n}`;
    taken.add(name.toLowerCase());
    if (!found) return { ...column, display_name: name };
    return setRole({ ...column, type: found.type, display_name: name }, found.role);
  });
  return { ...sheet, columns };
}

/** The columns that will be saved. */
export function finalColumns(sheet: SheetState): Column[] {
  if (sheet.tab === 'custom')
    return sheet.columns.map((c) => ({ ...c, display_name: c.display_name.trim() }));
  const { template } = optionOf(sheet);
  return sheet.table.columns.map((column) => {
    if (sheet.ignored.includes(column.id)) return normalized({ ...column, role: 'ignore' });
    const key = sheet.mapping.find((m) => m.column_id === column.id)?.key;
    const target = template.columns.find((c) => c.key === key);
    if (!target) return column;
    const { aggregation: _, ...rest } = column;
    return normalized({
      ...rest,
      type: target.type,
      role: target.role,
      ...(target.aggregation ? { aggregation: target.aggregation } : {}),
    });
  });
}

/** One dashboard page per sheet, unless the template itself has more. */
export function pagesFor(sheet: SheetState, sheetId: string): BoundPage[] {
  const title = sheet.table.sheet_name.trim().slice(0, 120) || 'Sheet';
  if (sheet.tab === 'template') {
    const pages = bindTemplate(optionOf(sheet).template, sheet.mapping, sheetId);
    if (pages.length === 1) return [{ title, widgets: pages[0]?.widgets ?? [] }];
    if (pages.length > 1)
      return pages.map((p) => ({ ...p, title: `${title} ${p.title}`.slice(0, 120) }));
  }
  return [{ title, widgets: autoDashboard(finalColumns(sheet), sheetId) }];
}

/** What stops the dashboard from being made, as a text for the user. `null` when nothing does. */
export function problemOf(sheet: SheetState): string | null {
  if (sheet.tab === 'template') {
    const missing = optionOf(sheet)
      .template.columns.filter(
        (c) => c.required && !sheet.mapping.some((m) => m.key === c.key && m.column_id),
      )
      .map((c) => c.name);
    return missing.length > 0
      ? `Pilih kolom untuk ${missing.join(', ')}, atau pakai Struktur sendiri.`
      : null;
  }
  const names = sheet.columns.map((c) => c.display_name.trim().toLowerCase());
  if (names.some((n) => !n)) return 'Isi nama untuk setiap kolom.';
  if (names.some((n) => n.length > 200)) return 'Pendekkan nama kolom yang lebih dari 200 huruf.';
  if (new Set(names).size < names.length)
    return 'Ada nama kolom yang sama. Beri nama yang berbeda.';
  return null;
}

/** Excel row numbers whose cell in this column cannot be read as the given type. */
export function unreadableRows(table: DetectionResult, column: Column): number[] {
  const index = table.columns.findIndex((c) => c.id === column.id);
  if (index < 0 || column.type === 'text') return [];
  return table.rows.flatMap((row, n) => {
    const value = row[index] ?? null;
    if (value === null || String(value).trim() === '') return [];
    return convertValue(value, column.type, column.text_format) === null
      ? [table.row_numbers[n] as number]
      : [];
  });
}

/** A cell the way the dashboard will read it, or the text as it is when it cannot be read. */
export function readCell(value: CellValue, column: Column): CellValue {
  return convertValue(value, column.type, column.text_format) ?? value;
}

type TemplatePage = Template['dashboard']['pages'][number];
type TemplateWidget = TemplatePage['widgets'][number];

/** Stored widgets point at column ids, template widgets at column keys. */
function toTemplateWidget(spec: WidgetSpec, keys: Map<string, string>): TemplateWidget {
  const key = (id: string) => keys.get(id) ?? id;
  const filter = (f: NonNullable<WidgetSpec['filters']>[number]) =>
    'other_column' in f
      ? { ...f, column: key(f.column), other_column: key(f.other_column) }
      : { ...f, column: key(f.column) };
  type Base = Extract<WidgetSpec['measures'][number], { agg: 'count' } | { column: string }>;
  const base = (m: Base) => ({
    ...m,
    ...('column' in m ? { column: key(m.column) } : {}),
    ...(m.filters ? { filters: m.filters.map(filter) } : {}),
  });
  const { sheet_id: _, x, group_by, filters, measures, ...rest } = spec;
  return {
    ...rest,
    ...(x === undefined ? {} : { x: key(x) }),
    ...(group_by === undefined ? {} : { group_by: key(group_by) }),
    ...(filters ? { filters: filters.map(filter) } : {}),
    measures: measures.map((m) =>
      'a' in m ? { agg: m.agg, a: base(m.a), b: base(m.b) } : base(m),
    ) as TemplateWidget['measures'],
  };
}

/** A next upload can only be recognized while no correction changed what the table looks like. */
export const canRemember = (sheet: SheetState): boolean =>
  fingerprint(sheet.table.sheet_name, sheet.table.columns) === sheet.autoFingerprint;

/** The personal template for one confirmed sheet (RI 8.4). */
export function personalTemplate(sheet: SheetState): SavedTemplate {
  const columns = finalColumns(sheet);
  const keys = new Map(columns.map((c, i) => [c.id, `col_${i + 1}`]));
  const name =
    (sheet.tab === 'template' ? optionOf(sheet).template.name : sheet.templateName.trim()) ||
    'Template pribadi';
  const template = templateSchema.parse({
    id: `personal-${sheet.autoFingerprint.replaceAll('_', '-')}`,
    version: 1,
    name,
    industry: 'Pribadi',
    description: 'Struktur yang kamu simpan.',
    columns: columns.map((c) => ({
      key: keys.get(c.id),
      name: c.display_name,
      type: c.type,
      role: c.role,
      required: false,
      ...(c.aggregation ? { aggregation: c.aggregation } : {}),
    })),
    dashboard: {
      pages: pagesFor(sheet, 'template').map((p) => ({
        title: p.title,
        widgets: p.widgets.map((w) => toTemplateWidget(w, keys)),
      })),
    },
  });
  return { fingerprint: sheet.autoFingerprint, template };
}

/** Applies the clean up choices. The column choices start over, because the columns may differ. */
export function redetect(
  sheet: SheetState,
  overrides: DetectionOverrides,
  saved: SavedTemplate[],
): SheetState {
  const table = detectSheet(sheet.raw, overrides);
  const next = createSheet(sheet.raw, table, saved, sheet.templateName);
  return {
    ...next,
    overrides,
    autoFingerprint: sheet.autoFingerprint,
    tab: sheet.tab,
    suggested: sheet.suggested,
    remember: sheet.remember,
  };
}

/** `A4:G316` in the right order, or `null`. */
export function validArea(text: string): string | null {
  const area = text.replace(/\s/g, '').toUpperCase();
  const match = /^([A-Z]{1,3})([1-9]\d*):([A-Z]{1,3})([1-9]\d*)$/.exec(area);
  if (!match) return null;
  const [, c1 = '', r1 = '', c2 = '', r2 = ''] = match;
  const columnsInOrder = c1.length < c2.length || (c1.length === c2.length && c1 <= c2);
  return columnsInOrder && Number(r1) <= Number(r2) ? area : null;
}
