import { readDashboard, type SavedSheet } from '@tampak/api';
import {
  type CellValue,
  type ColumnType,
  formatDate,
  formatNumber,
  formatPercent,
  formatRupiah,
} from '@tampak/core';
import {
  Button,
  Card,
  SegmentedTabs,
  SegmentedTabsPanel,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '@tampak/ui';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { requireClient } from '../lib/client';
import { errorMessage } from '../lib/messages';
import { readTable } from '../lib/workers';

export const Route = createFileRoute('/_app/d/$id')({ component: DashboardPage });

const PAGE_SIZE = 50;

function DashboardPage() {
  const { id } = Route.useParams();
  const { user } = Route.useRouteContext();
  const [sheetId, setSheetId] = useState<string>();
  const dashboard = useQuery({
    queryKey: ['dashboard', user.id, id],
    queryFn: () => readDashboard(requireClient(), id),
  });

  if (dashboard.isPending) return <p className="m-0 text-small">Memuat dashboard</p>;
  if (dashboard.isError)
    return (
      <Card className="flex flex-col items-start gap-3">
        <p role="alert" className="m-0 text-small text-danger">
          {errorMessage(dashboard.error)}
        </p>
        <Link to="/">Kembali ke Dashboard saya</Link>
      </Card>
    );

  const { title, file_name, sheets } = dashboard.data;
  const active = sheets.find((s) => s.id === sheetId) ?? sheets[0];
  return (
    <>
      <div>
        <Link to="/">Dashboard saya</Link>
        <h1 className="m-0 mt-2 font-display text-display-lg break-words">{title}</h1>
        <p className="m-0 font-mono text-mono break-all text-ink-muted">{file_name}</p>
      </div>
      {active && sheets.length === 1 ? <SheetTable sheet={active} /> : null}
      {active && sheets.length > 1 ? (
        <SegmentedTabs
          label="Sheet"
          items={sheets.map((s) => ({ value: s.id, label: s.name }))}
          value={active.id}
          onValueChange={setSheetId}
        >
          <SegmentedTabsPanel value={active.id} className="mt-4">
            <SheetTable key={active.id} sheet={active} />
          </SegmentedTabsPanel>
        </SegmentedTabs>
      ) : null}
    </>
  );
}

function formatCell(value: CellValue, type: ColumnType): string {
  if (value === null) return '';
  if (typeof value === 'number') {
    if (type === 'rupiah') return formatRupiah(value);
    if (type === 'percent') return formatPercent(value);
    return formatNumber(value);
  }
  return type === 'date' ? formatDate(String(value)) : String(value);
}

const isNumeric = (type: ColumnType) =>
  type === 'number' || type === 'rupiah' || type === 'percent';

function SheetTable({ sheet }: { sheet: SavedSheet }) {
  const [offset, setOffset] = useState(0);
  const rows = useQuery({
    queryKey: ['rows', sheet.id, sheet.data_version, offset],
    queryFn: () => readTable(sheet.id, sheet.data_version, { offset, limit: PAGE_SIZE }),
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
      <Table label={`Data sheet ${sheet.name}`} minWidth={sheet.columns.length * 140}>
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
            ? 'Sheet ini belum berisi baris data.'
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
