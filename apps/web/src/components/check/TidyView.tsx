import { type DetectionOverrides, detectSheet, formatNumber, readAppError } from '@tampak/core';
import {
  Button,
  Card,
  cn,
  Input,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '@tampak/ui';
import { CircleAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { type SheetState, validArea } from '../../lib/checkModel';
import { formatCell } from '../../lib/present';

const ROWS_SHOWN = 50;
const COLUMNS_SHOWN = 30;

const letter = (index: number): string =>
  index < 26
    ? String.fromCharCode(65 + index)
    : `${letter(Math.floor(index / 26) - 1)}${letter(index % 26)}`;

const columnIndex = (letters: string) =>
  [...letters].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

type Props = {
  sheet: SheetState;
  fileName: string;
  onSave: (overrides: DetectionOverrides) => void;
  onCancel: () => void;
};

export function TidyView({ sheet, fileName, onSave, onCancel }: Props) {
  const [overrides, setOverrides] = useState<DetectionOverrides>(sheet.overrides);
  const [areaText, setAreaText] = useState(sheet.overrides.area ?? sheet.table.area);
  const [areaError, setAreaError] = useState<string>();

  const found = useMemo(() => {
    try {
      return { table: detectSheet(sheet.raw, overrides), error: null };
    } catch (e) {
      return {
        table: null,
        error:
          overrides.headerRow !== undefined
            ? 'Tidak ada tabel dengan pilihan ini. Pastikan baris judul berada di dalam area tabel.'
            : (readAppError(e)?.message ?? 'Area ini tidak bisa dibaca. Coba area lain.'),
      };
    }
  }, [sheet.raw, overrides]);
  const { table } = found;

  const bounds = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(table?.area ?? '');
  const firstColumn = bounds ? columnIndex(bounds[1] as string) : 0;
  const lastColumn = bounds ? columnIndex(bounds[3] as string) : -1;
  const discarded = new Set(table?.discarded.map((d) => d.row));
  const width = Math.min(
    COLUMNS_SHOWN,
    sheet.raw.cells.reduce((max, row) => Math.max(max, row.length), 0),
  );
  const columns = Array.from({ length: width }, (_, i) => i);
  // Starts a bit above the header when that sits far down.
  const start = Math.max(0, (table?.header_row ?? 1) - ROWS_SHOWN / 2);
  const rows = sheet.raw.cells.slice(start, start + ROWS_SHOWN);

  const applyArea = () => {
    const area = validArea(areaText);
    if (!area) {
      setAreaError('Tulis seperti di Excel, pojok kiri atas lalu pojok kanan bawah: A4:E320.');
      return;
    }
    setAreaError(undefined);
    setAreaText(area);
    // The header is looked for again inside the new area.
    setOverrides({ area });
  };

  const reset = () => {
    setOverrides({});
    setAreaError(undefined);
    try {
      setAreaText(detectSheet(sheet.raw).area);
    } catch {
      setAreaText('');
    }
  };

  const empty = !table || table.rows.length === 0;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="m-0 mb-2 text-eyebrow text-amber-text">CEK DATA, RAPIKAN TABEL</p>
        <h1 className="m-0 font-display text-display-md">Rapikan tabelmu</h1>
        <p className="m-0 mt-2 text-small break-words text-ink-muted">
          <span className="font-mono text-mono">{fileName}</span>, sheet {sheet.table.sheet_name}
        </p>
      </div>

      <Card as="section">
        <form
          className="flex flex-wrap items-start gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            applyArea();
          }}
        >
          <Input
            label="Area tabel"
            mono
            className="w-full sm:w-72"
            value={areaText}
            onChange={(e) => setAreaText(e.target.value)}
            error={areaError}
            hint="Pojok kiri atas sampai pojok kanan bawah, misalnya A4:E320."
          />
          <div className="flex flex-wrap gap-2 sm:mt-6.5">
            <Button type="submit" variant="secondary">
              Terapkan area
            </Button>
            <Button variant="secondary" onClick={reset}>
              Cari otomatis
            </Button>
          </div>
        </form>
      </Card>

      <div>
        <h2 className="m-0 text-heading">Pratinjau sheet</h2>
        <p className="m-0 mt-1 text-small text-ink-muted">
          Klik nomor baris untuk menjadikannya baris judul.
        </p>
        <ul className="m-0 mt-2 flex list-none flex-wrap gap-4 p-0 text-[13px]">
          <li className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="size-3.5 rounded-sm border border-teal bg-teal-soft"
            />
            Baris judul
          </li>
          <li className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="size-3.5 rounded-sm border border-line-strong bg-surface-200"
            />
            <span className="line-through">Dibuang</span>
          </li>
        </ul>
      </div>

      <Card padding="none" className="overflow-hidden">
        <Table label="Pratinjau sheet" minWidth={80 + columns.length * 140}>
          <TableHead>
            <TableRow>
              <TableHeaderCell className="px-3">Baris</TableHeaderCell>
              {columns.map((c) => (
                <TableHeaderCell key={c} className="px-3">
                  Kolom {letter(c)}
                </TableHeaderCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row, i) => {
              const number = start + i + 1;
              const header = table?.header_row === number;
              const outside =
                !table ||
                number < table.header_row ||
                number > Number(bounds?.[4] ?? 0) ||
                discarded.has(number);
              return (
                <TableRow
                  key={number}
                  className={header ? 'bg-teal-soft' : outside ? 'bg-surface-200' : undefined}
                >
                  <TableCell className="px-3 py-1">
                    <Button
                      variant="secondary"
                      size="sm"
                      className="min-w-14 px-3 font-mono"
                      aria-pressed={header}
                      aria-label={`Jadikan baris ${number} baris judul`}
                      onClick={() => setOverrides({ ...overrides, headerRow: number })}
                    >
                      {number}
                    </Button>
                  </TableCell>
                  {columns.map((c) => {
                    const value = row[c] ?? null;
                    const style = sheet.raw.styles[start + i]?.[c];
                    const dropped =
                      !header && (outside || c < firstColumn || c > lastColumn) && value !== null;
                    return (
                      <TableCell
                        key={c}
                        className={cn(
                          'relative',
                          'max-w-56 truncate px-3',
                          header && 'font-bold',
                          dropped && 'text-ink-muted line-through',
                        )}
                      >
                        {formatCell(
                          value,
                          style === 'date' ? 'date' : typeof value === 'number' ? 'number' : 'text',
                        )}
                        {dropped ? <span className="sr-only"> (dibuang)</span> : null}
                      </TableCell>
                    );
                  })}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>

      {table ? (
        <div className="grid gap-4 sm:grid-cols-3" aria-live="polite">
          <Card>
            <p className="m-0 text-[13px] text-ink-muted">Baris data terbaca</p>
            <p className="m-0 font-mono text-[22px]">{formatNumber(table.rows.length)}</p>
          </Card>
          <Card>
            <p className="m-0 text-[13px] text-ink-muted">Baris dibuang</p>
            <p className="m-0 font-mono text-[22px]">{formatNumber(table.discarded.length)}</p>
          </Card>
          <Card>
            <p className="m-0 text-[13px] text-ink-muted">Perlu dicek</p>
            <p className="m-0 mt-1 text-small font-semibold">
              {table.issues.length === 0
                ? 'Tidak ada'
                : `${formatNumber(table.issues.length)} sel tidak terbaca`}
            </p>
          </Card>
        </div>
      ) : null}

      {found.error || (table && table.rows.length === 0) ? (
        <p role="alert" className="m-0 flex items-start gap-2 text-small text-danger">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 flex-none" />
          {found.error ?? 'Tidak ada baris data di bawah baris judul ini. Pilih baris lain.'}
        </p>
      ) : null}

      <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
        <Button variant="secondary" onClick={onCancel}>
          Batal
        </Button>
        <Button disabled={empty} onClick={() => onSave(overrides)}>
          Simpan dan kembali
        </Button>
      </div>
    </div>
  );
}
