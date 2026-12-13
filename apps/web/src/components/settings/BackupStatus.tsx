import { formatNumber } from '@tampak/core';
import { errorMessage } from '../../lib/messages';
import { ErrorNote, Loading } from './ErrorNote';
import type { useBackupDownload } from './useBackupDownload';

export function BackupStatus({ download }: { download: ReturnType<typeof useBackupDownload> }) {
  if (download.isPending) return <Loading text="Menyiapkan cadangan, jangan tutup halaman ini" />;
  if (download.isError) return <ErrorNote>{errorMessage(download.error)}</ErrorNote>;
  if (!download.data) return null;
  const { empty, skippedWidgets } = download.data;
  return (
    <p role="status" className="m-0 text-small">
      {empty
        ? 'Belum ada dashboard atau template untuk dicadangkan.'
        : 'Cadangan sudah diunduh. Cek folder unduhan di perangkatmu.'}
      {skippedWidgets > 0
        ? ` ${formatNumber(skippedWidgets)} grafik tidak ikut. Muat ulang halaman, lalu unduh lagi.`
        : ''}
    </p>
  );
}
