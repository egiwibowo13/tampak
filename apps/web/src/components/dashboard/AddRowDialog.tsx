import { newRowKey, type SavedSheet } from '@tampak/api';
import type { ColumnType } from '@tampak/core';
import { Button, Dialog, Input } from '@tampak/ui';
import { CircleAlert } from 'lucide-react';
import { type FormEvent, useId, useState } from 'react';
import { addRow } from '../../lib/edits';
import { errorMessage } from '../../lib/messages';

const HINTS: Partial<Record<ColumnType, string>> = {
  date: 'Contoh: 22/11/2026',
  rupiah: 'Angka saja, contoh: 15000',
  percent: 'Contoh: 12,5',
};

type Props = {
  sheet: SavedSheet;
  onClose: () => void;
  onAdded: (result: { full: boolean }) => Promise<void>;
};

export function AddRowDialog({ sheet, onClose, onAdded }: Props) {
  const formId = useId();
  // One key for this form, so trying again never adds the row twice.
  const [rowKey] = useState(newRowKey);
  const [input, setInput] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const columns = sheet.columns.filter((c) => c.role !== 'ignore');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const result = await addRow(sheet, rowKey, input);
      await onAdded(result);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
      setSaving(false);
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) onClose();
      }}
      title="Tambah baris"
      description="Kolom yang tidak diisi akan dibiarkan kosong."
      actions={
        <>
          <Button variant="secondary" disabled={saving} onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" form={formId} loading={saving} loadingText="Menyimpan baris">
            Simpan baris
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} className="flex flex-col gap-3">
        {columns.map((c) => (
          <Input
            key={c.id}
            label={c.display_name}
            hint={HINTS[c.type]}
            inputMode={c.type === 'text' || c.type === 'date' ? 'text' : 'decimal'}
            value={input[c.id] ?? ''}
            onChange={(e) => setInput({ ...input, [c.id]: e.target.value })}
          />
        ))}
      </form>
      {error ? (
        <p role="alert" className="m-0 flex items-start gap-2 text-small text-danger">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 flex-none" />
          {error}
        </p>
      ) : null}
    </Dialog>
  );
}
