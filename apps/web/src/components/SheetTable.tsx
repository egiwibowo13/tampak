import type { SavedSheet } from '@tampak/api';
import { type ColumnType, type Filter, formatNumber } from '@tampak/core';
import {
  Button,
  Card,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '@tampak/ui';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { errorMessage } from '../lib/messages';
import { formatCell } from '../lib/present';
import { readTable } from '../lib/workers';

const PAGE_SIZE = 50;

const isNumeric = (type: ColumnType) =>
  type === 'number' || type === 'rupiah' || type === 'percent';

type Props = { sheet: SavedSheet; title: string; filters: Filter[] };

export function SheetTable({ sheet, title, filters }: Props) {
  const [offset, setOffset] = useState(0);
  const rows = useQuery({
    queryKey: ['rows', sheet.id, sheet.data_version, offset, filters],
    queryFn: () => readTable(sheet.id, sheet.data_version, { offset, limit: PAGE_SIZE, filters }),
    placeholderData: keepPreviousData,
  });

  if (rows.isPending) return <p className="m-0 text-small">Menghitung data</p>;
  if (rows.isError)
    return (
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <p role="alert" className="m-0 text-small text-danger">
          {errorMessage(rows.error)}
        </p>
        <Button variant="secondary" size="sm" onClick={() => rows.refetch()}>
          Coba lagi
        </Button>
      </Card>
    );

  const { total_rows } = rows.data;
  return (
    <Card padding="none" className="overflow-hidden">
      <h2 className="m-0 border-b border-line px-6 py-4 text-body-lg font-bold">{title}</h2>
      <Table label={title} minWidth={sheet.columns.length * 140}>
        <TableHead>
          <TableRow>
            {sheet.columns.map((c) => (
              <TableHeaderCell key={c.id} align={isNumeric(c.type) ? 'right' : 'left'}>
                {c.display_name}
              </TableHeaderCell>
            ))}
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.data.rows.map((row) => (
            <TableRow key={row.row_id}>
              {sheet.columns.map((c) => (
                <TableCell
                  key={c.id}
                  mono={isNumeric(c.type)}
                  align={isNumeric(c.type) ? 'right' : 'left'}
                >
                  {formatCell(row.values[c.id] ?? null, c.type)}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-6 py-3">
        <p className="m-0 text-small text-ink-muted" aria-live="polite">
          {total_rows === 0
            ? 'Belum ada baris data untuk ditampilkan.'
            : `Baris ${formatNumber(offset + 1)} sampai ${formatNumber(Math.min(offset + PAGE_SIZE, total_rows))} dari ${formatNumber(total_rows)}`}
        </p>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={offset === 0}
            onClick={() => setOffset(offset - PAGE_SIZE)}
          >
            Sebelumnya
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={offset + PAGE_SIZE >= total_rows}
            onClick={() => setOffset(offset + PAGE_SIZE)}
          >
            Berikutnya
          </Button>
        </div>
      </div>
    </Card>
  );
}
