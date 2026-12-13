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
  useToast,
} from '@tampak/ui';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { saveCell } from '../lib/edits';
import { errorMessage } from '../lib/messages';
import { editText, formatCell } from '../lib/present';
import { readTable } from '../lib/workers';
import { AddRowDialog } from './dashboard/AddRowDialog';
import { EditableCell } from './dashboard/EditableCell';

const PAGE_SIZE = 50;

const isNumeric = (type: ColumnType) =>
  type === 'number' || type === 'rupiah' || type === 'percent';

type Props = {
  sheet: SavedSheet;
  title: string;
  filters: Filter[];
  /** Why the data cannot be changed here. Without it the table is editable. */
  readOnly?: string;
  /** Enough edits are stored to merge them into the file. */
  onEditsFull?: () => void;
};

export function SheetTable({ sheet, title, filters, readOnly, onEditsFull }: Props) {
  const [offset, setOffset] = useState(0);
  const [adding, setAdding] = useState(false);
  const queryClient = useQueryClient();
  const toast = useToast();
  const rows = useQuery({
    queryKey: ['rows', sheet.id, sheet.data_version, offset, filters],
    queryFn: () => readTable(sheet.id, sheet.data_version, { offset, limit: PAGE_SIZE, filters }),
    placeholderData: keepPreviousData,
  });

  /** Charts, months, and this table are computed again after an edit. */
  const changed = async ({ full }: { full: boolean }) => {
    await Promise.all(
      ['widget', 'months', 'rows'].map((name) =>
        queryClient.invalidateQueries({ queryKey: [name, sheet.id] }),
      ),
    );
    if (full) onEditsFull?.();
  };

  if (rows.isPending) return <p className="m-0 text-small">Menghitung data</p>;
  if (rows.isError)
    return (
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <p role="alert" className="m-0 text-small text-danger">
          {errorMessage(rows.error)}
        </p>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            // The file may have been replaced in another tab.
            void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
            void rows.refetch();
          }}
        >
          Coba lagi
        </Button>
      </Card>
    );

  const { total_rows } = rows.data;
  const added = async (result: { full: boolean }) => {
    await changed(result);
    // New rows go to the end, so the table jumps there. A period filter may hide them.
    if (filters.length === 0) setOffset(Math.floor(total_rows / PAGE_SIZE) * PAGE_SIZE);
    toast({
      title: 'Baris ditambahkan',
      description:
        filters.length > 0
          ? 'Kalau belum terlihat, pilih Semua data di Periode.'
          : 'Baris baru ada di bagian bawah tabel.',
      tone: 'success',
    });
  };
  const hasWebRows = rows.data.rows.some((r) => r.source === 'web');
  return (
    <Card padding="none" className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-6 py-4">
        <div className="min-w-0">
          <h2 className="m-0 text-body-lg font-bold break-words">{title}</h2>
          <p className="m-0 text-small text-ink-muted">
            {readOnly ?? 'Klik sebuah isian untuk mengubahnya.'}
          </p>
        </div>
        {readOnly ? null : (
          <Button variant="secondary" size="sm" onClick={() => setAdding(true)}>
            <Plus aria-hidden="true" className="size-4" />
            Tambah baris
          </Button>
        )}
      </div>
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
          {rows.data.rows.map((row, i) => (
            <TableRow key={row.row_id} attention={row.source === 'web'}>
              {sheet.columns.map((c) =>
                readOnly ? (
                  <TableCell
                    key={c.id}
                    align={isNumeric(c.type) ? 'right' : 'left'}
                    mono={isNumeric(c.type)}
                    className={isNumeric(c.type) ? 'whitespace-nowrap' : undefined}
                  >
                    {formatCell(row.values[c.id] ?? null, c.type)}
                  </TableCell>
                ) : (
                  <TableCell key={c.id} className="px-3 py-0.5">
                    <EditableCell
                      column={c.display_name}
                      row={offset + i + 1}
                      shown={formatCell(row.values[c.id] ?? null, c.type)}
                      initial={editText(row.values[c.id] ?? null, c.type)}
                      numeric={isNumeric(c.type)}
                      onSave={async (typed) =>
                        changed(await saveCell(sheet, row.row_id, c.id, typed))
                      }
                    />
                  </TableCell>
                ),
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-6 py-3">
        <p className="m-0 text-small text-ink-muted" aria-live="polite">
          {total_rows === 0
            ? 'Belum ada baris data untuk ditampilkan.'
            : `Baris ${formatNumber(offset + 1)} sampai ${formatNumber(Math.min(offset + PAGE_SIZE, total_rows))} dari ${formatNumber(total_rows)}`}
          {hasWebRows ? '. Baris yang disorot kamu tambahkan dari web.' : null}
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
      {adding && !readOnly ? (
        <AddRowDialog sheet={sheet} onClose={() => setAdding(false)} onAdded={added} />
      ) : null}
    </Card>
  );
}
