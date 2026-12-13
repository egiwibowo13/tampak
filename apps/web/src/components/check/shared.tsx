import { type Column, formatNumber } from '@tampak/core';
import { Button, Card } from '@tampak/ui';
import { CircleAlert } from 'lucide-react';
import { readCell, type SheetState, unreadableRows } from '../../lib/checkModel';
import { formatCell } from '../../lib/present';

/** Two different values from the column, to recognize it by. */
export function sampleOf(sheet: SheetState, column: Column): string {
  const index = sheet.table.columns.findIndex((c) => c.id === column.id);
  const found = new Set<string>();
  for (const row of sheet.table.rows) {
    const value = row[index] ?? null;
    if (value === null || String(value).trim() === '') continue;
    found.add(formatCell(readCell(value, column), column.type));
    if (found.size === 2) break;
  }
  return [...found].join(', ');
}

const rowList = (rows: number[]) => {
  const shown = rows.slice(0, 3).map((n) => formatNumber(n));
  if (rows.length > 3) return `${shown.join(', ')}, dan lainnya`;
  return shown.length > 1 ? `${shown.slice(0, -1).join(', ')} dan ${shown.at(-1)}` : shown[0];
};

function notesOf(sheet: SheetState, columns: Column[]): string[] {
  const has = (code: string) => sheet.table.warnings.some((w) => w.code === code);
  const notes: string[] = [];
  if (has('weak_header'))
    notes.push('Kami kurang yakin dengan baris judulnya. Periksa lewat Rapikan tabel.');
  if (has('other_table'))
    notes.push(
      'Ada tabel lain di sheet ini dan hanya satu yang dibaca. Periksa areanya lewat Rapikan tabel.',
    );
  if (has('months_across'))
    notes.push(
      'Bulan tersusun ke samping, jadi grafik tren tidak bisa dibuat. Susun satu bulan per baris di Excel, lalu upload lagi.',
    );
  if (has('ambiguous_date'))
    notes.push('Tanggal bisa dibaca dua cara. Kami membacanya sebagai hari, bulan, lalu tahun.');
  for (const column of columns) {
    if (column.role === 'ignore') continue;
    const rows = unreadableRows(sheet.table, column);
    if (rows.length > 0)
      notes.push(
        `${formatNumber(rows.length)} sel di kolom ${column.display_name} tidak terbaca dan akan dikosongkan. Periksa baris ${rowList(rows)}.`,
      );
  }
  return notes;
}

export function Notes({ sheet, columns }: { sheet: SheetState; columns: Column[] }) {
  const notes = notesOf(sheet, columns);
  if (notes.length === 0) return null;
  return (
    <Card as="section" className="flex flex-col gap-2">
      <h2 className="m-0 flex items-center gap-2 text-body-lg font-bold text-amber-text">
        <CircleAlert aria-hidden="true" className="size-5 flex-none" />
        Perlu dicek
      </h2>
      <ul className="m-0 flex flex-col gap-1 pl-5 text-small">
        {notes.map((note) => (
          <li key={note}>{note}</li>
        ))}
      </ul>
    </Card>
  );
}

export function AreaCard({ sheet, onTidy }: { sheet: SheetState; onTidy: () => void }) {
  const { header_row, area, discarded, rows } = sheet.table;
  return (
    <Card as="section" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 text-body font-bold">Area tabel</h2>
        <Button variant="secondary" size="sm" onClick={onTidy}>
          Rapikan tabel
        </Button>
      </div>
      <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-small">
        <dt className="text-ink-muted">Baris judul</dt>
        <dd className="m-0 font-semibold">Baris {formatNumber(header_row)}</dd>
        <dt className="text-ink-muted">Area</dt>
        <dd className="m-0 font-mono text-mono break-all">{area}</dd>
        <dt className="text-ink-muted">Data</dt>
        <dd className="m-0">{formatNumber(rows.length)} baris</dd>
        <dt className="text-ink-muted">Dibuang</dt>
        <dd className="m-0">
          {discarded.length === 0
            ? 'Tidak ada'
            : `${formatNumber(discarded.length)} baris kosong, total, atau catatan`}
        </dd>
      </dl>
    </Card>
  );
}
