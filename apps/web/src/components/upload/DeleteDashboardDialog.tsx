import { type DashboardSummary, deleteDashboard } from '@tampak/api';
import { Button, Dialog, useToast } from '@tampak/ui';
import { useMutation } from '@tanstack/react-query';
import { CircleAlert } from 'lucide-react';
import { requireClient } from '../../lib/client';
import { errorMessage } from '../../lib/messages';

type Props = {
  dashboard: DashboardSummary;
  onClose: () => void;
  /** Reload the list. The dialog stays busy until this is done. */
  onDeleted: () => Promise<unknown>;
};

/** Render only while a dashboard is chosen, so an old error never shows for another one. */
export function DeleteDashboardDialog({ dashboard, onClose, onDeleted }: Props) {
  const toast = useToast();
  const remove = useMutation({
    mutationFn: async () => {
      await deleteDashboard(requireClient(), dashboard.id);
      await onDeleted();
    },
    onSuccess: () => {
      toast({ title: 'Dashboard sudah dihapus', tone: 'success' });
      onClose();
    },
  });

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !remove.isPending) onClose();
      }}
      title="Hapus dashboard ini?"
      description="Semua data dan file dari dashboard ini ikut terhapus permanen dan tidak bisa dikembalikan. File Excel di perangkatmu tidak berubah."
      actions={
        <>
          <Button variant="secondary" size="sm" disabled={remove.isPending} onClick={onClose}>
            Batal
          </Button>
          <Button
            variant="danger"
            size="sm"
            loading={remove.isPending}
            onClick={() => remove.mutate()}
          >
            Hapus permanen
          </Button>
        </>
      }
    >
      <p className="m-0 font-semibold break-words">{dashboard.title}</p>
      {remove.isError ? (
        <p role="alert" className="m-0 flex items-start gap-2 text-small text-danger">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 flex-none" />
          {errorMessage(remove.error)}
        </p>
      ) : null}
    </Dialog>
  );
}
