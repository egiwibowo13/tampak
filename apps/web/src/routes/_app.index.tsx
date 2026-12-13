import { type DashboardSummary, listDashboards } from '@tampak/api';
import { formatNumber } from '@tampak/core';
import { Button, Card } from '@tampak/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link, useRouter } from '@tanstack/react-router';
import { LoaderCircle, Trash2, Upload } from 'lucide-react';
import { useState } from 'react';
import { DeleteDashboardDialog } from '../components/upload/DeleteDashboardDialog';
import { Welcome } from '../components/upload/Welcome';
import { requireClient } from '../lib/client';
import { clearDraft, setDraft } from '../lib/draft';
import { errorMessage } from '../lib/messages';

export const Route = createFileRoute('/_app/')({ component: Home });

function Home() {
  const router = useRouter();
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const [deleting, setDeleting] = useState<DashboardSummary | null>(null);
  const queryKey = ['dashboards', user.id];
  const dashboards = useQuery({
    queryKey,
    queryFn: () => listDashboards(requireClient()),
    refetchOnMount: 'always',
  });

  const openUpload = (file: File) => {
    setDraft({ file });
    void router.navigate({ to: '/upload' });
  };

  if (dashboards.data?.length === 0) return <Welcome onFile={openUpload} />;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="m-0 font-display text-display-md md:text-display-lg">Dashboard saya</h1>
        <Button asChild>
          <Link to="/upload" onClick={clearDraft}>
            <Upload aria-hidden="true" className="size-5" />
            Upload file Excel
          </Link>
        </Button>
      </div>

      {dashboards.isPending ? (
        <p role="status" className="m-0 flex items-center gap-2 text-small text-ink-muted">
          <LoaderCircle
            aria-hidden="true"
            className="size-5 animate-spin motion-reduce:animate-none"
          />
          Memuat dashboard
        </p>
      ) : dashboards.isError ? (
        <Card className="flex flex-wrap items-center justify-between gap-3">
          <p role="alert" className="m-0 text-small text-danger">
            {errorMessage(dashboards.error)}
          </p>
          <Button variant="secondary" size="sm" onClick={() => dashboards.refetch()}>
            Coba lagi
          </Button>
        </Card>
      ) : (
        <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2">
          {dashboards.data.map((d) => (
            <li key={d.id} className="min-w-0">
              <Card className="flex h-full flex-col gap-1">
                <Link to="/d/$id" params={{ id: d.id }} className="text-title break-words">
                  {d.title}
                </Link>
                <span className="font-mono text-mono break-all text-ink-muted">{d.file_name}</span>
                <span className="text-small text-ink-muted">
                  {formatNumber(d.sheets.length)} sheet,{' '}
                  {formatNumber(d.sheets.reduce((sum, s) => sum + s.row_count, 0))} baris
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  aria-label={`Hapus dashboard ${d.title}`}
                  className="mt-3 self-end"
                  onClick={() => setDeleting(d)}
                >
                  <Trash2 aria-hidden="true" className="size-4" />
                  Hapus
                </Button>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {deleting ? (
        <DeleteDashboardDialog
          dashboard={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={() => queryClient.invalidateQueries({ queryKey })}
        />
      ) : null}
    </>
  );
}
