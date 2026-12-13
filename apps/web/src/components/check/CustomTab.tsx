import {
  type Aggregation,
  autoDashboard,
  type Column,
  type ColumnRole,
  type ColumnType,
  formatNumber,
  type WidgetKind,
} from '@tampak/core';
import {
  Badge,
  Card,
  cn,
  Input,
  ROLE_INFO,
  Select,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '@tampak/ui';
import type { ReactNode } from 'react';
import { type SheetState, setRole, setType } from '../../lib/checkModel';
import { AreaCard, Notes, sampleOf } from './shared';

const ROLES: { value: ColumnRole; name: string; hint: string }[] = [
  { value: 'time', name: 'Waktu', hint: 'Dipakai untuk grafik tren' },
  { value: 'category', name: 'Kategori', hint: 'Untuk mengelompokkan data' },
  { value: 'value', name: 'Nilai', hint: 'Dihitung di grafik dan KPI' },
  { value: 'key', name: 'Kode atau nomor', hint: 'Tidak dijumlahkan' },
  { value: 'ignore', name: 'Tidak dipakai', hint: 'Tidak masuk dashboard' },
];

const TYPES: { value: ColumnType; label: string }[] = [
  { value: 'text', label: 'Teks' },
  { value: 'number', label: 'Angka' },
  { value: 'rupiah', label: 'Rupiah' },
  { value: 'percent', label: 'Persen' },
  { value: 'date', label: 'Tanggal' },
];

const AGGREGATIONS: { value: Aggregation; label: string }[] = [
  { value: 'sum', label: 'Jumlah' },
  { value: 'avg', label: 'Rata rata' },
  { value: 'min', label: 'Minimum' },
  { value: 'max', label: 'Maksimum' },
];

const KINDS: Record<WidgetKind, string> = {
  kpi: 'KPI',
  line: 'Garis',
  area: 'Area',
  bar: 'Batang',
  bar_horizontal: 'Batang',
  donut: 'Donat',
  ranking: 'Top 10',
  table: 'Tabel',
};

type Props = {
  sheet: SheetState;
  onChange: (next: SheetState) => void;
  onTidy: () => void;
  /** Help with filling in the table, shown above it. */
  assistant?: ReactNode;
};

export function CustomTab({ sheet, onChange, onTidy, assistant }: Props) {
  const { columns } = sheet;
  const update = (next: Column) =>
    onChange({ ...sheet, columns: columns.map((c) => (c.id === next.id ? next : c)) });
  const used = columns.filter((c) => c.role !== 'ignore').length;
  const widgets = autoDashboard(columns, 'preview');

  return (
    <div className="flex flex-col gap-6">
      {assistant}

      <Card as="section" padding="none" className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line px-6 py-4">
          <div>
            <h2 className="m-0 text-body-lg font-bold">Kolom dan perannya</h2>
            <p className="m-0 text-small text-ink-muted">
              Peran setiap kolom sudah kami tebak dari isinya. Ubah jika kurang tepat.
            </p>
          </div>
          <ul
            aria-label="Arti peran"
            className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-[13px] leading-5 text-ink-muted"
          >
            {ROLES.map((r) => (
              <li key={r.value}>
                <strong className="font-semibold text-ink">{r.name}</strong>: {r.hint.toLowerCase()}
              </li>
            ))}
          </ul>
        </div>
        <Table label="Kolom dan perannya" minWidth={900}>
          <TableHead>
            <TableRow>
              <TableHeaderCell>Kolom di Excel</TableHeaderCell>
              <TableHeaderCell className="px-3">Peran</TableHeaderCell>
              <TableHeaderCell className="px-3">Nama di dashboard</TableHeaderCell>
              <TableHeaderCell className="px-3">Tipe data</TableHeaderCell>
              <TableHeaderCell className="px-3">Cara hitung</TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {columns.map((column) => {
              const source = column.original_name || `Kolom ${column.source_column}`;
              const info = ROLE_INFO[column.role];
              const Icon = info.icon;
              return (
                <TableRow
                  key={column.id}
                  className={column.role === 'ignore' ? 'bg-surface-100' : undefined}
                >
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <span
                        aria-hidden="true"
                        className={cn(
                          'inline-flex size-9 flex-none items-center justify-center rounded-md',
                          info.classes,
                        )}
                      >
                        <Icon className="size-4.5" strokeWidth={1.75} />
                      </span>
                      <div className="w-40 min-w-0">
                        <p className="m-0 truncate font-mono text-mono">{source}</p>
                        <p className="m-0 truncate text-[12px] leading-4.5 text-ink-muted">
                          {sampleOf(sheet, column)}
                        </p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="relative px-3">
                    <Select
                      label={`Peran kolom ${source}`}
                      hideLabel
                      className="w-48"
                      value={column.role}
                      onValueChange={(v) => update(setRole(column, v as ColumnRole))}
                      options={ROLES.map((r) => ({ value: r.value, label: r.name }))}
                    />
                  </TableCell>
                  <TableCell className="relative px-3">
                    <Input
                      label={`Nama untuk ${source}`}
                      hideLabel
                      className="w-40"
                      value={column.display_name}
                      maxLength={200}
                      onChange={(e) => update({ ...column, display_name: e.target.value })}
                    />
                  </TableCell>
                  <TableCell className="relative px-3">
                    <Select
                      label={`Tipe data ${source}`}
                      hideLabel
                      className="w-32"
                      value={column.type}
                      onValueChange={(v) => update(setType(column, v as ColumnType))}
                      options={TYPES}
                    />
                  </TableCell>
                  <TableCell className="relative px-3">
                    {column.role === 'value' ? (
                      <Select
                        label={`Cara hitung ${source}`}
                        hideLabel
                        className="w-36"
                        value={column.aggregation ?? 'sum'}
                        onValueChange={(v) => update({ ...column, aggregation: v as Aggregation })}
                        options={AGGREGATIONS}
                      />
                    ) : (
                      <span className="text-[13px] text-ink-muted">
                        {column.role === 'category'
                          ? 'Hitung baris per kategori'
                          : 'Tidak dihitung'}
                      </span>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        <p className="m-0 border-t border-line px-6 py-3 text-[13px] leading-5 text-ink-muted">
          {formatNumber(used)} kolom dipakai, {formatNumber(columns.length - used)} tidak dipakai,{' '}
          {formatNumber(sheet.table.rows.length)} baris data
        </p>
      </Card>

      <Notes sheet={sheet} columns={columns} />

      <div className="grid gap-4 md:grid-cols-2">
        <AreaCard sheet={sheet} onTidy={onTidy} />
        <Card as="section">
          <h2 className="m-0 text-body font-bold">Dashboard yang akan dibuat</h2>
          <p className="m-0 mb-3 text-[13px] leading-5 text-ink-muted">
            Berubah mengikuti peran kolom.
          </p>
          <ul className="m-0 flex list-none flex-col gap-2 p-0 text-small">
            {widgets.map((w, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: the list is rebuilt as a whole
              <li key={i} className="flex items-center gap-2.5">
                <Badge className="min-w-14 flex-none justify-center">{KINDS[w.kind]}</Badge>
                <span className="min-w-0 break-words">{w.title}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
