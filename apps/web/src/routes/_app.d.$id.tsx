import { Button, Card, useToast } from '@tampak/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { Download, RefreshCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { DashboardPages } from '../components/DashboardPages';
import { ReplaceDataDialog } from '../components/dashboard/ReplaceDataDialog';
import { loadDashboard, refreshCopy } from '../lib/dashboards';
import { compactSheets, exportExcel } from '../lib/edits';
import { errorMessage } from '../lib/messages';
import { useOnline } from '../lib/useOnline';
import { resetDataWorker } from '../lib/workers';

export const Route = createFileRoute('/_app/d/$id')({ component: DashboardPage });

function DashboardPage() {
  const { id } = Route.useParams();
  const { user } = Route.useRouteContext();
  const [replacing, setReplacing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const toast = useToast();
  const online = useOnline();
  const queryClient = useQueryClient();
  const dashboard = useQuery({
    queryKey: ['dashboard', user.id, id],
    // Opening also merges stored edits, which must finish before any file is loaded.
    queryFn: () => loadDashboard(user.id, id),
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
  });
  const reload = async () => {
    await dashboard.refetch();
  };
  const fromCopy = dashboard.data?.offline === true;
  const stale = useRef(false);
  const { refetch } = dashboard;

  useEffect(() => {
    if (fromCopy) stale.current = true;
    else if (stale.current && dashboard.data) {
      // Back from the copy: what was computed from it is loaded again from the server.
      stale.current = false;
      resetDataWorker();
      void queryClient.resetQueries({
        predicate: (q) => ['widget', 'months', 'rows'].includes(q.queryKey[0] as string),
      });
    }
  }, [fromCopy, dashboard.data, queryClient]);
  useEffect(() => {
    if (online && fromCopy) void refetch();
  }, [online, fromCopy, refetch]);

  if (dashboard.isPending) return <p className="m-0 text-small">Memuat dashboard</p>;
  if (dashboard.isError)
    return (
      <Card className="flex flex-col items-start gap-3">
        <p role="alert" className="m-0 text-small text-danger">
          {errorMessage(dashboard.error)}
        </p>
        <Link to="/">Kembali ke Dashboard saya</Link>
      </Card>
    );

  const { title, file_name, sheets, pages } = dashboard.data;
  const readOnly = !online || fromCopy ? 'Sedang offline, data hanya bisa dibaca.' : undefined;

  const download = async () => {
    setExporting(true);
    try {
      await exportExcel(title, sheets);
    } catch (e) {
      toast({ title: errorMessage(e), tone: 'error' });
    } finally {
      setExporting(false);
    }
  };
  const editsFull = async () => {
    if (await compactSheets(sheets)) await reload();
  };
  const replaced = async () => {
    await reload();
    void refreshCopy(user.id, id).catch(() => {});
  };

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <Link to="/">Dashboard saya</Link>
          <h1 className="m-0 mt-2 font-display text-display-md break-words sm:text-display-lg">
            {title}
          </h1>
          <p className="m-0 font-mono text-mono break-all text-ink-muted">{file_name}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            loading={exporting}
            loadingText="Menyiapkan file Excel"
            onClick={download}
          >
            <Download aria-hidden="true" className="size-4" />
            Export Excel
          </Button>
          {readOnly ? null : (
            <Button variant="secondary" size="sm" onClick={() => setReplacing(true)}>
              <RefreshCw aria-hidden="true" className="size-4" />
              Ganti data
            </Button>
          )}
        </div>
      </div>
      {fromCopy && online ? (
        <p role="status" className="m-0 rounded-md bg-amber-soft px-4 py-3 text-small">
          Server belum bisa dihubungi, jadi ini salinan di perangkat ini. Coba muat ulang halaman
          sebentar lagi.
        </p>
      ) : null}
      {replacing ? (
        <ReplaceDataDialog
          sheets={sheets}
          onClose={() => setReplacing(false)}
          onReplaced={replaced}
          onDone={() => {
            setReplacing(false);
            toast({ title: 'Data sudah diganti', tone: 'success' });
          }}
        />
      ) : null}
      <DashboardPages sheets={sheets} pages={pages} readOnly={readOnly} onEditsFull={editsFull} />
    </>
  );
}
