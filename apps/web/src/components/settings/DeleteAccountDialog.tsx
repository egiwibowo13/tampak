import { deleteAccount } from '@tampak/api';
import { Button, Checkbox, Dialog, useToast } from '@tampak/ui';
import { useMutation } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { useState } from 'react';
import { requireClient } from '../../lib/client';
import { errorMessage } from '../../lib/messages';
import { forgetUser } from '../../lib/offline';
import { BackupStatus } from './BackupStatus';
import { ErrorNote, Loading } from './ErrorNote';
import { useBackupDownload } from './useBackupDownload';

/** K15: at once and for good, after confirmation and an offer to download a backup. */
export function DeleteAccountDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [sure, setSure] = useState(false);
  const download = useBackupDownload();

  const remove = useMutation({
    mutationFn: () => deleteAccount(requireClient()),
    onSuccess: async () => {
      await forgetUser();
      toast({ title: 'Akunmu sudah dihapus', tone: 'success' });
      await router.navigate({ to: '/masuk' });
    },
  });
  const busy = remove.isPending || download.isPending;

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
      title="Hapus akun?"
      description="Semua dashboard, data, template, dan API key milikmu dihapus permanen sekarang juga. Ini tidak bisa dibatalkan."
      actions={
        <>
          <Button variant="secondary" size="sm" disabled={busy} onClick={onClose}>
            Batal
          </Button>
          <Button
            variant="danger"
            size="sm"
            disabled={!sure || download.isPending}
            loading={remove.isPending}
            loadingText="Menghapus akun"
            onClick={() => remove.mutate()}
          >
            Hapus akun selamanya
          </Button>
        </>
      }
    >
      <div className="flex flex-col items-start gap-3 rounded-md bg-surface-200 p-4">
        <p className="m-0 text-small">
          Masih butuh datanya? Unduh cadangan dulu. File itu bisa dipulihkan ke akun lain.
        </p>
        <Button
          variant="secondary"
          size="sm"
          loading={download.isPending}
          loadingText="Menyiapkan cadangan"
          disabled={remove.isPending}
          onClick={() => download.mutate()}
        >
          Unduh cadangan dulu
        </Button>
        <BackupStatus download={download} />
      </div>
      <Checkbox
        label="Aku mengerti datanya tidak bisa dikembalikan"
        checked={sure}
        disabled={remove.isPending}
        onCheckedChange={setSure}
      />
      {remove.isPending ? <Loading text="Menghapus akun, jangan tutup halaman ini" /> : null}
      {remove.isError ? <ErrorNote>{errorMessage(remove.error)}</ErrorNote> : null}
    </Dialog>
  );
}
