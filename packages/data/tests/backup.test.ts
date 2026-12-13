import type { Column, Template, WidgetSpec } from '@tampak/core';
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { type Backup, packBackup, unpackBackup } from '../src/backup';

const column: Column = {
  id: 'c_1',
  source_column: 'A',
  original_name: 'a"b (Rp)',
  display_name: 'a"b (Rp)',
  type: 'rupiah',
  role: 'value',
  aggregation: 'sum',
  text_format: { decimal: ',', date_order: 'day_first' },
  position: 0,
  confidence: 90,
};
const spec: WidgetSpec = {
  version: 1,
  kind: 'kpi',
  title: 'Total',
  sheet_id: 's1',
  measures: [{ agg: 'sum', column: 'c_1' }],
};
const template: Template = {
  id: 'mine',
  version: 1,
  name: 'Mine',
  industry: 'x',
  description: 'x',
  columns: [{ key: 'total', name: 'Total', type: 'rupiah', role: 'value', required: true }],
  dashboard: {
    pages: [{ title: 'p', widgets: [{ version: 1, kind: 'table', title: 't', measures: [] }] }],
  },
};
const bytes = strToU8('PAR1 anything PAR1');

const backup: Backup = {
  dashboards: [
    {
      title: 'Toko',
      file_name: 'toko.xlsx',
      size_bytes: 100,
      sheets: [
        {
          id: 's1',
          name: 'Nov',
          table_area: 'A1:A3',
          header_row: 1,
          row_count: 2,
          columns: [column],
          edits: [{ row_key: 'w_1', action: 'insert', data: { c_1: null } }],
          bytes,
        },
      ],
      pages: [{ title: 'Nov', sheet_id: 's1', widgets: [spec] }],
    },
  ],
  templates: [{ fingerprint: 'f1', template }],
};

const fails = (zip: Uint8Array, code = 'file_corrupt') =>
  expect(() => unpackBackup(zip)).toThrow(expect.objectContaining({ code }));

describe('backup file', () => {
  it('comes back the same', () => {
    expect(unpackBackup(packBackup(backup))).toEqual(backup);
  });

  it('can be empty', () => {
    const empty = { dashboards: [], templates: [] };
    expect(unpackBackup(packBackup(empty))).toEqual(empty);
  });

  it('refuses files that are not a backup', () => {
    fails(new Uint8Array());
    fails(strToU8('not a zip at all'));
    fails(zipSync({ 'other.txt': strToU8('x') }));
    fails(zipSync({ 'manifest.json': strToU8('{') }));
    fails(zipSync({ 'manifest.json': strToU8('{"format":"tampak-backup","version":1}') }));
    fails(packBackup(backup).slice(0, 100));
  });

  it('names a backup from a newer version', () => {
    const manifest = strToU8('{"format":"tampak-backup","version":2,"anything":true}');
    fails(zipSync({ 'manifest.json': manifest }), 'unsupported_format');
  });

  it('refuses damaged data, unknown references, and unsafe column ids', () => {
    const changes: ((d: Backup['dashboards'][number]) => void)[] = [
      (d) => Object.assign(d.sheets[0] ?? {}, { bytes: strToU8('PAR1 cut') }),
      (d) => Object.assign(d.pages[0] ?? {}, { sheet_id: 'other' }),
      (d) => Object.assign(d.sheets[0]?.columns[0] ?? {}, { id: 'c_1"; DROP' }),
      (d) => Object.assign(d, { pages: [] }),
    ];
    for (const change of changes) {
      const copy = structuredClone(backup);
      for (const dashboard of copy.dashboards) change(dashboard);
      fails(packBackup(copy));
    }
  });

  it('refuses a zip that unpacks to far more than a backup can hold', () => {
    fails(zipSync({ 'manifest.json': new Uint8Array(65 * 1024 * 1024) }));
  });
});
