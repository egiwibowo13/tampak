import { type PreparedReplacement, prepareRowReplacement, type SavedSheet } from '@tampak/api';
import { AppError, formatNumber } from '@tampak/core';
import { Button, Dialog, Dropzone } from '@tampak/ui';
import { CircleAlert, LoaderCircle } from 'lucide-react';
import { useState } from 'react';
import { requireClient } from '../../lib/client';
import { readTables } from '../../lib/importFile';
import { errorMessage } from '../../lib/messages';
import { dataApi } from '../../lib/workers';

type Plan = {
  items: { name: string; replacement: PreparedReplacement }[];
  /** Sheets of the new file that the dashboard does not have. */
  extra: string[];
};

type State =
  | { step: 'pick'; error?: string }
  | { step: 'reading' }
  | { step: 'confirm'; plan: Plan }
  | { step: 'saving'; plan: Plan };

const quoted = (names: string[]) => names.join(', ');

/** Reads the new file for every sheet first. Nothing is stored until the user confirms. */
async function prepare(file: File, sheets: SavedSheet[]): Promise<Plan> {
  const tables = (await readTables(file)).sheets.map((s) => s.table);
  const found = sheets.map((sheet) => ({
    sheet,
    table: tables.find((t) => t.sheet_name.slice(0, 255) === sheet.name),
  }));
  const missing = found.filter((f) => !f.table).map((f) => f.sheet.name);
  if (missing.length > 0)
    throw new AppError(
      'invalid_request',
      `File baru tidak punya sheet ${quoted(missing)}. Samakan nama sheetnya dengan file lama, lalu upload lagi.`,
    );

  const engine = await dataApi();
  const items = [];
  for (const { sheet, table } of found) {
    if (!table) continue;
    items.push({
      name: sheet.name,
      replacement: await prepareRowReplacement(requireClient(), engine, {
        sheet_id: sheet.id,
        columns: sheet.columns,
        table,
      }),
    });
  }
  const names = new Set(sheets.map((s) => s.name));
  return {
    items,
    extra: tables.map((t) => t.sheet_name).filter((n) => !names.has(n.slice(0, 255))),
  };
}

type Props = {
  sheets: SavedSheet[];
  onClose: () => void;
  /** Some or all sheets were stored, so the dashboard has to be read again. */
  onReplaced: () => Promise<void>;
  onDone: () => void;
};

export function ReplaceDataDialog({ sheets, onClose, onReplaced, onDone }: Props) {
  const [state, setState] = useState<State>({ step: 'pick' });
  const busy = state.step === 'reading' || state.step === 'saving';

  const pick = async (file: File) => {
    setState({ step: 'reading' });
    try {
      setState({ step: 'confirm', plan: await prepare(file, sheets) });
    } catch (e) {
      setState({ step: 'pick', error: errorMessage(e) });
    }
  };

  const commit = async (plan: Plan) => {
    setState({ step: 'saving', plan });
    const done: string[] = [];
    try {
      for (const { name, replacement } of plan.items) {
        await replacement.commit();
        done.push(name);
      }
    } catch (e) {
      const rest = plan.items.map((i) => i.name).filter((n) => !done.includes(n));
      if (done.length > 0) await onReplaced();
      setState({
        step: 'pick',
        error:
          done.length > 0
            ? `Sheet ${quoted(done)} sudah diganti, tetapi ${quoted(rest)} belum. ${errorMessage(e)} Pilih file yang sama lagi untuk menyelesaikannya.`
            : errorMessage(e),
      });
      return;
    }
    await onReplaced();
    onDone();
  };

  const plan = state.step === 'confirm' || state.step === 'saving' ? state.plan : null;

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
      title="Ganti data"
      description={
        plan
          ? 'Cek ringkasannya sebelum data lama diganti.'
          : `Pilih file Excel terbaru dengan nama sheet yang sama: ${quoted(sheets.map((s) => s.name))}. Baris yang kamu tambahkan di sini tetap disimpan.`
      }
      actions={
        <>
          <Button variant="secondary" disabled={busy} onClick={onClose}>
            Batal
          </Button>
          {plan ? (
            <Button
              onClick={() => commit(plan)}
              loading={state.step === 'saving'}
              loadingText="Mengganti data"
            >
              Ganti data sekarang
            </Button>
          ) : null}
        </>
      }
    >
      {state.step === 'pick' ? (
        <>
          {state.error ? (
            <p role="alert" className="m-0 flex items-start gap-2 text-small text-danger">
              <CircleAlert aria-hidden="true" className="mt-0.5 size-4 flex-none" />
              {state.error}
            </p>
          ) : null}
          <Dropzone onFile={pick} />
        </>
      ) : null}
      {state.step === 'reading' ? (
        <p role="status" className="m-0 flex items-center gap-2 text-small">
          <LoaderCircle
            aria-hidden="true"
            className="size-5 animate-spin motion-reduce:animate-none"
          />
          Membaca file baru
        </p>
      ) : null}
      {plan ? (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {plan.items.map(({ name, replacement: { summary } }) => (
            <li key={name} className="rounded-md border border-line px-4 py-3 text-small">
              <strong className="break-words">{name}</strong>
              <ul className="m-0 mt-1 flex list-disc flex-col gap-1 pl-5">
                <li>Setelah diganti: {formatNumber(summary.row_count)} baris</li>
                {summary.kept_web_rows > 0 ? (
                  <li>{formatNumber(summary.kept_web_rows)} baris dari web tetap disimpan</li>
                ) : null}
                {summary.lost_edited_rows > 0 ? (
                  <li className="text-danger">
                    Perubahan yang kamu buat di {formatNumber(summary.lost_edited_rows)} baris dari
                    Excel akan hilang
                  </li>
                ) : null}
                {summary.ignored_columns.length > 0 ? (
                  <li>Kolom baru tidak diikutkan: {quoted(summary.ignored_columns)}</li>
                ) : null}
                {summary.unreadable_cells > 0 ? (
                  <li>
                    {formatNumber(summary.unreadable_cells)} sel tidak bisa dibaca dan akan kosong
                  </li>
                ) : null}
              </ul>
            </li>
          ))}
          {plan.extra.length > 0 ? (
            <li className="text-small text-ink-muted">
              Sheet baru tidak diikutkan: {quoted(plan.extra)}
            </li>
          ) : null}
        </ul>
      ) : null}
    </Dialog>
  );
}
