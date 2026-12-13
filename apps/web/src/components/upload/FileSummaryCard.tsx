import { formatFileSize, formatNumber } from '@tampak/core';
import { Button, Card } from '@tampak/ui';
import { Check, FileSpreadsheet } from 'lucide-react';
import type { FileSummary } from './summary';

type Props = { file: File; summary: FileSummary; onContinue: () => void };

export function FileSummaryCard({ file, summary, onContinue }: Props) {
  return (
    <Card as="section" padding="none" aria-labelledby="sheets-found" className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-6 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <FileSpreadsheet aria-hidden="true" className="size-6 flex-none text-teal" />
          <div className="min-w-0">
            <div className="font-mono text-mono break-all">{file.name}</div>
            <div className="text-small text-ink-muted">
              {formatFileSize(file.size)} · {formatNumber(summary.sheets.length)} sheet terbaca
            </div>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 text-label text-success">
          <Check aria-hidden="true" className="size-4.5" />
          Siap dibuat
        </span>
      </div>
      <h2 id="sheets-found" className="m-0 px-6 pt-4 pb-1 text-label text-ink-muted">
        Sheet yang kami temukan
      </h2>
      <ul className="m-0 list-none px-6 pt-0 pb-2">
        {summary.sheets.map((s) => (
          <li
            key={s.name}
            className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-3.5 last:border-b-0"
          >
            <span className="min-w-0 font-semibold break-words">{s.name}</span>
            <span className="text-small text-ink-muted">
              {formatNumber(s.rows)} baris · {formatNumber(s.columns)} kolom
            </span>
          </li>
        ))}
      </ul>
      {summary.skipped.length > 0 ? (
        <p className="m-0 px-6 pb-4 text-small break-words text-ink-muted">
          Sheet tanpa data tidak dipakai: {summary.skipped.join(', ')}.
        </p>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-surface-200 px-6 py-4">
        <span className="text-small text-ink-muted">
          Belum ada yang disimpan. Cek dulu hasil bacaannya.
        </span>
        <Button onClick={onContinue}>Lanjut cek data</Button>
      </div>
    </Card>
  );
}
