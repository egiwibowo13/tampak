import { formatNumber, matchScore } from '@tampak/core';
import { SYNONYMS } from '@tampak/templates';
import {
  Card,
  Select,
  StatusPill,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '@tampak/ui';
import { LayoutGrid } from 'lucide-react';
import {
  assignColumn,
  choiceOf,
  chooseTemplate,
  finalColumns,
  optionOf,
  readCell,
  type SheetState,
} from '../../lib/checkModel';
import { formatCell } from '../../lib/present';
import { AreaCard, Notes, sampleOf } from './shared';

type Status = { status: 'success' | 'attention' | 'neutral'; text: string; reason: string };

function statusOf(sheet: SheetState, columnId: string): Status {
  const choice = choiceOf(sheet, columnId);
  const picked = sheet.picked.includes(columnId);
  if (choice === 'ignore') return { status: 'neutral', text: 'Diabaikan', reason: '' };
  if (choice === 'extra')
    return {
      status: 'neutral',
      text: 'Belum dipilih',
      reason: 'Disimpan sebagai kolom tambahan',
    };
  if (picked) return { status: 'success', text: 'Dipilih olehmu', reason: '' };
  const match = sheet.mapping.find((m) => m.column_id === columnId);
  return match?.status === 'matched'
    ? { status: 'success', text: 'Cocok otomatis', reason: 'Nama dan isinya cocok' }
    : { status: 'attention', text: 'Perlu dicek', reason: 'Pastikan pilihan ini benar' };
}

type Props = {
  sheet: SheetState;
  onChange: (next: SheetState) => void;
  onTidy: () => void;
};

export function TemplateTab({ sheet, onChange, onTidy }: Props) {
  const option = optionOf(sheet);
  const { template } = option;
  const columns = finalColumns(sheet);
  const mapped = sheet.mapping.filter((m) => m.column_id).length;
  const statuses = sheet.table.columns.map((c) => statusOf(sheet, c.id));
  const count = (status: Status['status']) => statuses.filter((s) => s.status === status).length;
  const required = template.columns.filter((c) => c.required).map((c) => c.name);
  const columnFor = (key: string) =>
    columns.find((c) => c.id === sheet.mapping.find((m) => m.key === key)?.column_id);
  // The preview shows required columns and the ones in use.
  const preview = template.columns.filter((c) => c.required || columnFor(c.key));

  return (
    <div className="flex flex-col gap-6">
      <Card as="section" className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <span className="flex size-11 flex-none items-center justify-center rounded-md bg-amber-soft">
            <LayoutGrid aria-hidden="true" className="size-6" />
          </span>
          <div className="min-w-0">
            <p className="m-0 text-[13px] leading-5 text-ink-muted">
              {option.personal
                ? 'Struktur yang kamu simpan untuk sheet'
                : option.recommended && template.id === sheet.options[0]?.template.id
                  ? 'Template paling cocok untuk sheet'
                  : 'Template untuk sheet'}{' '}
              <strong className="text-ink">{sheet.table.sheet_name}</strong>
            </p>
            <h2 className="m-0 text-title break-words">{template.name}</h2>
          </div>
        </div>
        <div className="flex w-full flex-wrap items-end gap-4 sm:w-auto">
          <div className="min-w-44 flex-1 text-[13px] leading-5">
            <p className="m-0 flex justify-between gap-3">
              <span>Kolom cocok</span>
              <strong>
                {formatNumber(mapped)} dari {formatNumber(template.columns.length)}
              </strong>
            </p>
            <progress
              aria-label="Kolom cocok"
              value={mapped}
              max={template.columns.length}
              className="mt-1.5 block h-2 w-full appearance-none overflow-hidden rounded-pill border-0 bg-surface-200 [&::-moz-progress-bar]:bg-teal [&::-webkit-progress-bar]:bg-surface-200 [&::-webkit-progress-value]:bg-teal"
            />
          </div>
          <Select
            label="Ganti template"
            className="w-full sm:w-64"
            value={template.id}
            onValueChange={(id) => onChange(chooseTemplate(sheet, id))}
            options={sheet.options.map((o) => ({
              value: o.template.id,
              label: o.personal ? `${o.template.name} (tersimpan)` : o.template.name,
            }))}
          />
        </div>
      </Card>

      <Card as="section" padding="none" className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-6 py-4">
          <div>
            <h2 className="m-0 text-body-lg font-bold">Pencocokan kolom</h2>
            <p className="m-0 text-small text-ink-muted">
              Kolom dari Excelmu di kiri, kolom template di kanan.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <StatusPill status="success">{formatNumber(count('success'))} cocok</StatusPill>
            <StatusPill status="attention">
              {formatNumber(count('attention'))} perlu dicek
            </StatusPill>
            <StatusPill status="neutral">{formatNumber(count('neutral'))} tidak dipilih</StatusPill>
          </div>
        </div>
        <Table label="Pencocokan kolom" minWidth={760}>
          <TableHead>
            <TableRow>
              <TableHeaderCell>Kolom di Excel</TableHeaderCell>
              <TableHeaderCell>Contoh isi</TableHeaderCell>
              <TableHeaderCell>Kolom template</TableHeaderCell>
              <TableHeaderCell>Status</TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {sheet.table.columns.map((column, i) => {
              const status = statuses[i] as Status;
              return (
                <TableRow key={column.id} attention={status.status === 'attention'}>
                  <TableCell>
                    <span className="rounded-sm bg-surface-200 px-2 py-0.5 font-mono text-mono">
                      {column.display_name}
                    </span>
                  </TableCell>
                  <TableCell className="max-w-52 truncate text-ink-muted">
                    {sampleOf(sheet, column)}
                  </TableCell>
                  <TableCell className="relative">
                    <Select
                      label={`Kolom template untuk ${column.display_name}`}
                      hideLabel
                      className="w-60"
                      tone={status.status === 'attention' ? 'attention' : 'normal'}
                      value={choiceOf(sheet, column.id)}
                      onValueChange={(choice) => onChange(assignColumn(sheet, column.id, choice))}
                      options={[
                        ...template.columns.map((target) => {
                          const fits = matchScore(column, target, SYNONYMS) > 0;
                          return {
                            value: `key:${target.key}`,
                            label: fits ? target.name : `${target.name} (isinya tidak cocok)`,
                            disabled: !fits,
                          };
                        }),
                        { value: 'extra', label: 'Simpan sebagai kolom tambahan' },
                        { value: 'ignore', label: 'Abaikan kolom' },
                      ]}
                    />
                  </TableCell>
                  <TableCell>
                    <StatusPill status={status.status}>{status.text}</StatusPill>
                    {status.reason ? (
                      <p className="m-0 mt-1 text-[12px] leading-4.5 text-ink-muted">
                        {status.reason}
                      </p>
                    ) : null}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        {required.length > 0 ? (
          <p className="m-0 border-t border-line px-6 py-3 text-[13px] leading-5 text-ink-muted">
            Kolom wajib template: {required.join(', ')}. Kolom lain boleh kosong.
          </p>
        ) : null}
      </Card>

      <Notes sheet={sheet} columns={columns} />

      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <Card as="section" className="min-w-0">
          <h2 className="m-0 text-body-lg font-bold">Hasil yang akan dibaca</h2>
          <p className="m-0 mb-3 text-small text-ink-muted">3 baris pertama setelah dicocokkan.</p>
          <Table label="Hasil yang akan dibaca" minWidth={preview.length * 120}>
            <TableHead>
              <TableRow>
                {preview.map((target) => (
                  <TableHeaderCell key={target.key} className="px-2.5">
                    {target.name}
                  </TableHeaderCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {sheet.table.rows.slice(0, 3).map((row, n) => (
                <TableRow key={sheet.table.row_numbers[n]}>
                  {preview.map((target) => {
                    const column = columnFor(target.key);
                    if (!column)
                      return (
                        <TableCell
                          key={target.key}
                          mono
                          className="relative px-2.5 text-amber-text"
                        >
                          ?<span className="sr-only"> belum dipilih</span>
                        </TableCell>
                      );
                    const index = sheet.table.columns.findIndex((c) => c.id === column.id);
                    return (
                      <TableCell key={target.key} mono className="px-2.5">
                        {formatCell(readCell(row[index] ?? null, column), column.type)}
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
        <AreaCard sheet={sheet} onTidy={onTidy} />
      </div>
    </div>
  );
}
