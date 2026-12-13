import type { Column, DetectionOverrides, DetectionResult, RawSheet } from './detection.ts';
import type { TableRow, WidgetResult } from './result.ts';
import type { Mapping, MatchResult, Synonyms, Template } from './template.ts';
import type { Filter, WidgetSpec } from './widget.ts';

/** `packages/core`. Pure functions, no I/O. */
export type DetectSheet = (sheet: RawSheet, overrides?: DetectionOverrides) => DetectionResult;
export type MatchTemplates = (
  columns: Column[],
  templates: Template[],
  synonyms: Synonyms,
) => MatchResult[];
export type BindTemplate = (template: Template, mapping: Mapping, sheetId: string) => BoundPage[];
export type AutoDashboard = (columns: Column[], sheetId: string) => WidgetSpec[];
export type BoundPage = { title: string; widgets: WidgetSpec[] };

/** The part of the browser `File` in use, so that `core` needs no DOM types. */
export type InputFile = {
  readonly name: string;
  readonly size: number;
  arrayBuffer(): Promise<ArrayBuffer>;
};

/** `packages/excel`, runs in a Web Worker. */
export interface ExcelReader {
  /** Hidden sheets are returned too, with `hidden: true`. */
  readWorkbook(file: InputFile): Promise<RawSheet[]>;
}

export type TablePage = { rows: TableRow[]; total_rows: number };
export type TableRequest = {
  offset: number;
  limit: number;
  filters?: Filter[];
  sort?: { column: string; direction: 'asc' | 'desc' };
};

/** `packages/data`, runs in a Web Worker. */
export interface DataEngine {
  toParquet(result: DetectionResult, columns: Column[]): Promise<Uint8Array>;
  loadSheet(sheetId: string, version: number): Promise<void>;
  queryWidget(spec: WidgetSpec, globalFilters: Filter[]): Promise<WidgetResult>;
  queryTable(sheetId: string, request: TableRequest): Promise<TablePage>;
}
