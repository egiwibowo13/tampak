import { type AiKeyStatus, type AiProvider, deleteAiKey, saveAiKey } from '@tampak/api';
import { formatDate } from '@tampak/core';
import { Button, Card, Dialog, Input, Select, StatusPill, useToast } from '@tampak/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { requireClient } from '../../lib/client';
import { errorMessage } from '../../lib/messages';
import { ErrorNote } from './ErrorNote';
import { PROVIDER_NOTES, PROVIDERS } from './providers';

type Props = { status: AiKeyStatus; queryKey: readonly unknown[] };

export function AiKeyCard({ status, queryKey }: Props) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [choice, setChoice] = useState('auto');
  const [apiKey, setApiKey] = useState('');
  const [missing, setMissing] = useState(false);
  const [removing, setRemoving] = useState(false);

  const refresh = (next: AiKeyStatus) => {
    queryClient.setQueryData(queryKey, next);
    // Testing a key counts as one call (K26).
    void queryClient.invalidateQueries({ queryKey: ['ai-usage'] });
  };

  const save = useMutation({
    // The key stays in memory only as long as this screen needs it.
    gcTime: 0,
    mutationFn: () =>
      saveAiKey(
        requireClient(),
        apiKey.trim(),
        choice === 'auto' ? undefined : (choice as AiProvider),
      ),
    onSuccess: (next) => {
      setApiKey('');
      refresh(next);
    },
  });

  const remove = useMutation({
    mutationFn: () => deleteAiKey(requireClient()),
    onSuccess: (next) => {
      save.reset();
      refresh(next);
      setRemoving(false);
      toast({ title: 'API key sudah dihapus', tone: 'success' });
    },
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (save.isPending) return;
    const empty = apiKey.trim() === '';
    setMissing(empty);
    if (!empty) save.mutate();
  };

  const note = status.connected ? PROVIDER_NOTES[status.provider] : undefined;

  return (
    <Card as="section" aria-labelledby="ai-key-title" padding="lg" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="ai-key-title" className="m-0 text-title">
          API key
        </h2>
        <StatusPill status={status.connected ? 'success' : 'neutral'}>
          {status.connected ? 'Terhubung' : 'Belum terhubung'}
        </StatusPill>
      </div>

      {status.connected ? (
        <dl className="m-0 flex flex-wrap gap-x-10 gap-y-3 rounded-md bg-surface-200 p-4">
          <div>
            <dt className="text-[13px] leading-5 text-ink-muted">Penyedia</dt>
            <dd className="m-0 font-bold">{PROVIDERS[status.provider].name}</dd>
          </div>
          <div>
            <dt className="text-[13px] leading-5 text-ink-muted">4 karakter terakhir</dt>
            <dd className="m-0 font-mono text-mono">{status.last_four}</dd>
          </div>
          <div>
            <dt className="text-[13px] leading-5 text-ink-muted">Disimpan</dt>
            <dd className="m-0">{formatDate(status.updated_at)}</dd>
          </div>
        </dl>
      ) : null}
      {note ? <p className="m-0 text-small text-ink-muted">{note}</p> : null}

      {save.isSuccess ? (
        <div
          role="status"
          className="flex items-start gap-3 rounded-md bg-teal-soft p-4 text-small"
        >
          <Check aria-hidden="true" className="mt-0.5 size-5 flex-none text-success" />
          <span>
            <strong>Koneksi berhasil.</strong> Tombol Usulkan struktur di langkah Cek data sekarang
            bisa dipakai.
          </span>
        </div>
      ) : null}

      <form onSubmit={submit} noValidate className="flex flex-wrap items-start gap-3">
        <Select
          label="Penyedia"
          className="flex-[0_1_220px] max-sm:flex-[1_1_100%]"
          value={choice}
          onValueChange={setChoice}
          options={[
            { value: 'auto', label: 'Deteksi otomatis' },
            ...Object.entries(PROVIDERS).map(([value, p]) => ({ value, label: p.name })),
          ]}
        />
        <Input
          label={status.connected ? 'Ganti dengan API key lain' : 'Tempel API key'}
          type="password"
          mono
          autoComplete="off"
          spellCheck={false}
          maxLength={512}
          className="min-w-0 flex-[1_1_280px]"
          value={apiKey}
          onChange={(e) => {
            setApiKey(e.target.value);
            setMissing(false);
          }}
          {...(missing ? { error: 'Tempel API key dulu.' } : {})}
        />
        <Button
          type="submit"
          className="sm:mt-6.5"
          loading={save.isPending}
          loadingText="Mengetes API key"
        >
          Simpan dan tes
        </Button>
      </form>
      {save.isError ? <ErrorNote>{errorMessage(save.error)}</ErrorNote> : null}

      {status.connected ? (
        <Button
          variant="danger"
          size="sm"
          className="self-start"
          onClick={() => {
            remove.reset();
            setRemoving(true);
          }}
        >
          Hapus API key
        </Button>
      ) : null}

      <Dialog
        open={removing}
        onOpenChange={(open) => {
          if (!open && !remove.isPending) setRemoving(false);
        }}
        title="Hapus API key?"
        description="Fitur AI berhenti sampai kamu menempel key lagi. Dashboard dan datamu tidak berubah."
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              disabled={remove.isPending}
              onClick={() => setRemoving(false)}
            >
              Batal
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={remove.isPending}
              onClick={() => remove.mutate()}
            >
              Hapus key
            </Button>
          </>
        }
      >
        {remove.isError ? <ErrorNote>{errorMessage(remove.error)}</ErrorNote> : null}
      </Dialog>
    </Card>
  );
}
