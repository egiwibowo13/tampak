import { type BackupContents, restoreBackup } from '@tampak/api';
import { formatNumber } from '@tampak/core';
import { Button, Card, Dialog } from '@tampak/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { type ChangeEvent, useRef, useState } from 'react';
import { requireClient } from '../../lib/client';
import { errorMessage } from '../../lib/messages';
import { BackupStatus } from './BackupStatus';
import { ErrorNote, Loading } from './ErrorNote';
import { useBackupDownload } from './useBackupDownload';

const count = (c: { dashboards: number; templates: number }) =>
  `${formatNumber(c.dashboards)} dashboard dan ${formatNumber(c.templates)} template`;

export function BackupCard() {
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [chosen, setChosen] = useState<BackupContents | null>(null);
  const download = useBackupDownload();

  const open = useMutation({
    gcTime: 0,
    mutationFn: async (file: File) => {
      const { unpackBackup } = await import('@tampak/data/backup');
      return unpackBackup(new Uint8Array(await file.arrayBuffer()));
    },
    onSuccess: (contents) => {
      if (contents.dashboards.length > 0 || contents.templates.length > 0) setChosen(contents);
    },
  });

  const restore = useMutation({
    gcTime: 0,
    mutationFn: (contents: BackupContents) => restoreBackup(requireClient(), contents),
    onSuccess: () => {
      setChosen(null);
      void queryClient.invalidateQueries();
    },
  });

  const pick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // So that picking the same file again is noticed.
    e.target.value = '';
    if (!file) return;
    restore.reset();
    download.reset();
    open.mutate(file);
  };

  const nothingInside =
    open.data && open.data.dashboards.length === 0 && open.data.templates.length === 0;

  return (
    <Card as="section" aria-labelledby="backup-title" padding="lg" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0 flex-[1_1_260px]">
          <h2 id="backup-title" className="m-0 text-title">
            Cadangan data
          </h2>
          <p className="m-0 mt-1 text-small text-ink-muted">
            Simpan semua dashboard dan template dalam satu file .zip. API key tidak ikut.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            ref={input}
            type="file"
            accept=".zip,application/zip"
            aria-label="Pilih file cadangan"
            className="sr-only"
            tabIndex={-1}
            onChange={pick}
          />
          <Button
            variant="secondary"
            size="sm"
            loading={open.isPending}
            loadingText="Membaca cadangan"
            disabled={download.isPending}
            onClick={() => input.current?.click()}
          >
            Pulihkan cadangan
          </Button>
          <Button
            size="sm"
            loading={download.isPending}
            loadingText="Menyiapkan cadangan"
            onClick={() => {
              open.reset();
              restore.reset();
              download.mutate();
            }}
          >
            Unduh cadangan
          </Button>
        </div>
      </div>

      <BackupStatus download={download} />
      {open.isError ? <ErrorNote>{errorMessage(open.error)}</ErrorNote> : null}
      {nothingInside ? (
        <p role="status" className="m-0 text-small">
          Cadangan ini kosong, jadi tidak ada yang ditambahkan.
        </p>
      ) : null}
      {restore.data ? (
        <p role="status" className="m-0 text-small">
          {count(restore.data)} sudah ditambahkan.{' '}
          <Link to="/" className="inline-flex min-h-11 items-center font-semibold">
            Lihat Dashboard saya
          </Link>
        </p>
      ) : null}

      <Dialog
        open={chosen !== null}
        onOpenChange={(next) => {
          if (!next && !restore.isPending) {
            setChosen(null);
            restore.reset();
          }
        }}
        title="Pulihkan cadangan ini?"
        description="Isi cadangan ditambahkan ke akunmu. Yang sudah ada tidak diubah atau dihapus, jadi dashboard yang sama akan menjadi dobel."
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              disabled={restore.isPending}
              onClick={() => {
                setChosen(null);
                restore.reset();
              }}
            >
              Batal
            </Button>
            <Button
              size="sm"
              loading={restore.isPending}
              loadingText="Memulihkan cadangan"
              onClick={() => {
                if (chosen) restore.mutate(chosen);
              }}
            >
              Tambahkan ke akunku
            </Button>
          </>
        }
      >
        {chosen ? (
          <p className="m-0 font-semibold">
            Isi file:{' '}
            {count({ dashboards: chosen.dashboards.length, templates: chosen.templates.length })}.
          </p>
        ) : null}
        {chosen && chosen.templates.length > 0 ? (
          <p className="m-0 text-small text-ink-muted">
            Template yang sudah ada di akunmu tidak diganti.
          </p>
        ) : null}
        {restore.isPending ? <Loading text="Memulihkan, jangan tutup halaman ini" /> : null}
        {restore.isError ? <ErrorNote>{errorMessage(restore.error)}</ErrorNote> : null}
      </Dialog>
    </Card>
  );
}
