/**
 * The backup file: a `.zip` with `manifest.json` and one Parquet file per sheet. A backup comes back
 * from the user's computer, so everything in it is checked before use.
 */
import {
  AppError,
  type Column,
  columnSchema,
  LIMITS,
  type RowEdit,
  rowEditSchema,
  type Template,
  templateSchema,
  type WidgetSpec,
  widgetSpecSchema,
} from '@tampak/core';
import { strFromU8, strToU8, type Unzipped, unzipSync, type Zippable, zipSync } from 'fflate';

const FORMAT = 'tampak-backup';
const VERSION = 1;
const MANIFEST = 'manifest.json';
const MB = 1024 * 1024;
/** Above the 15 MB quota plus a manifest, so that only a forged or wrong file is refused. */
const MAX_ZIP = 50 * MB;
const MAX_UNPACKED = 64 * MB;

type SheetEntry = {
  /** The id at the time of the backup. Pages and widgets point at it. */
  id: string;
  name: string;
  table_area: string;
  header_row: number;
  row_count: number;
  columns: Column[];
  /** Edits not yet compacted, oldest first. */
  edits: Pick<RowEdit, 'row_key' | 'action' | 'data'>[];
};
type DashboardEntry = {
  title: string;
  file_name: string;
  size_bytes: number;
  sheets: SheetEntry[];
  pages: { title: string; sheet_id: string; widgets: WidgetSpec[] }[];
};
type TemplateEntry = { fingerprint: string; template: Template };
type Manifest = {
  format: typeof FORMAT;
  version: typeof VERSION;
  created_at: string;
  dashboards: DashboardEntry[];
  templates: TemplateEntry[];
};

export type BackupSheet = SheetEntry & { bytes: Uint8Array };
export type BackupDashboard = Omit<DashboardEntry, 'sheets'> & { sheets: BackupSheet[] };
export type Backup = {
  /** Oldest first. */
  dashboards: BackupDashboard[];
  templates: TemplateEntry[];
};

const corrupt = () =>
  new AppError(
    'file_corrupt',
    'File ini rusak atau bukan cadangan Tampak. Pilih file .zip yang diunduh dari Tampak.',
  );

/** Each reader returns the checked value or throws `file_corrupt`. */
type Read<T> = (value: unknown) => T;

const text: Read<string> = (v) => {
  if (typeof v !== 'string' || v.length === 0) throw corrupt();
  return v;
};
const count: Read<number> = (v) => {
  if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < 0) throw corrupt();
  return v;
};
const list = <T>(v: unknown, item: Read<T>): T[] => {
  if (!Array.isArray(v)) throw corrupt();
  return v.map(item);
};
const object: Read<Record<string, unknown>> = (v) => {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw corrupt();
  return v as Record<string, unknown>;
};
/** The shapes shared with the rest of the app are checked with their own schemas. */
const shaped =
  <T>(schema: { safeParse(v: unknown): { success: boolean; data?: T } }): Read<T> =>
  (v) => {
    const parsed = schema.safeParse(v);
    if (!parsed.success) throw corrupt();
    return parsed.data as T;
  };

const editSchema = rowEditSchema.pick({ row_key: true, action: true, data: true });

const sheetEntry: Read<SheetEntry> = (v) => {
  const s = object(v);
  return {
    id: text(s.id),
    name: text(s.name),
    table_area: text(s.table_area),
    header_row: count(s.header_row),
    row_count: count(s.row_count),
    columns: list(s.columns, shaped<Column>(columnSchema)),
    edits: list(s.edits, shaped<SheetEntry['edits'][number]>(editSchema)),
  };
};

const dashboardEntry: Read<DashboardEntry> = (v) => {
  const d = object(v);
  const entry = {
    title: text(d.title),
    file_name: text(d.file_name),
    size_bytes: count(d.size_bytes),
    sheets: list(d.sheets, sheetEntry),
    pages: list(d.pages, (value) => {
      const p = object(value);
      return {
        title: text(p.title),
        sheet_id: text(p.sheet_id),
        widgets: list(p.widgets, shaped<WidgetSpec>(widgetSpecSchema)),
      };
    }),
  };
  const ids = new Set(entry.sheets.map((s) => s.id));
  const known = entry.pages.every(
    (p) => ids.has(p.sheet_id) && p.widgets.every((w) => ids.has(w.sheet_id)),
  );
  if (!known || entry.sheets.length === 0 || entry.pages.length === 0) throw corrupt();
  return entry;
};

const templateEntry: Read<TemplateEntry> = (v) => {
  const t = object(v);
  return {
    fingerprint: text(t.fingerprint),
    template: shaped<Template>(templateSchema)(t.template),
  };
};

const sheetFile = (dashboard: number, sheet: number) => `data/${dashboard}-${sheet}.parquet`;

export function packBackup(backup: Backup, now = new Date()): Uint8Array {
  const files: Zippable = {};
  const dashboards = backup.dashboards.map((d, i) => ({
    ...d,
    sheets: d.sheets.map(({ bytes, ...sheet }, j) => {
      // Parquet is already compressed.
      files[sheetFile(i, j)] = [bytes, { level: 0 }];
      return sheet;
    }),
  }));
  const manifest: Manifest = {
    format: FORMAT,
    version: VERSION,
    created_at: now.toISOString(),
    dashboards,
    templates: backup.templates,
  };
  files[MANIFEST] = strToU8(JSON.stringify(manifest));
  return zipSync(files);
}

function unzip(bytes: Uint8Array): Unzipped {
  if (bytes.byteLength > MAX_ZIP) throw corrupt();
  let total = 0;
  try {
    return unzipSync(bytes, {
      filter: (file) => {
        total += file.originalSize;
        if (total > MAX_UNPACKED) throw corrupt();
        return true;
      },
    });
  } catch {
    throw corrupt();
  }
}

function readManifest(file: Uint8Array | undefined): Omit<Manifest, 'created_at'> {
  if (!file) throw corrupt();
  let json: unknown;
  try {
    json = JSON.parse(strFromU8(file));
  } catch {
    throw corrupt();
  }
  const manifest = object(json);
  if (manifest.format !== FORMAT) throw corrupt();
  if (count(manifest.version) > VERSION)
    throw new AppError(
      'unsupported_format',
      'Cadangan ini dibuat oleh Tampak versi yang lebih baru. Muat ulang halaman, lalu coba lagi.',
    );
  return {
    format: FORMAT,
    version: VERSION,
    dashboards: list(manifest.dashboards, dashboardEntry),
    templates: list(manifest.templates, templateEntry),
  };
}

const isParquet = (bytes: Uint8Array) => {
  const marker = (part: Uint8Array) => String.fromCharCode(...part) === 'PAR1';
  return bytes.length >= 8 && marker(bytes.subarray(0, 4)) && marker(bytes.subarray(-4));
};

/** @throws {AppError} `file_corrupt` or `unsupported_format` */
export function unpackBackup(zip: Uint8Array): Backup {
  const files = unzip(zip);
  const manifest = readManifest(files[MANIFEST]);
  return {
    templates: manifest.templates,
    dashboards: manifest.dashboards.map((d, i) => ({
      ...d,
      sheets: d.sheets.map((sheet, j) => {
        const bytes = files[sheetFile(i, j)];
        if (!bytes || bytes.length > LIMITS.fileSize || !isParquet(bytes)) throw corrupt();
        return { ...sheet, bytes };
      }),
    })),
  };
}
