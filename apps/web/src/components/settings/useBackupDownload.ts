import { collectBackup } from '@tampak/api';
import { useMutation } from '@tanstack/react-query';
import { requireClient } from '../../lib/client';

export type Downloaded = { empty: boolean; dashboards: number; skippedWidgets: number };

const pad = (n: number) => String(n).padStart(2, '0');

function save(bytes: Uint8Array, name: string) {
  const url = URL.createObjectURL(new Blob([bytes.slice()], { type: 'application/zip' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // The browser reads the blob after the click returns.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Collects everything of the user and hands the `.zip` to the browser. */
export function useBackupDownload() {
  return useMutation({
    // The backup holds all the data, so it is not kept after use.
    gcTime: 0,
    mutationFn: async (): Promise<Downloaded> => {
      const { contents, skipped_widgets } = await collectBackup(requireClient());
      const dashboards = contents.dashboards.length;
      const empty = dashboards === 0 && contents.templates.length === 0;
      if (!empty) {
        const { packBackup } = await import('@tampak/data/backup');
        const now = new Date();
        const date = `${now.getFullYear()}_${pad(now.getMonth() + 1)}_${pad(now.getDate())}`;
        save(packBackup(contents, now), `cadangan_tampak_${date}.zip`);
      }
      return { empty, dashboards, skippedWidgets: skipped_widgets };
    },
  });
}
