import { Button, Card, SegmentedTabs, SegmentedTabsPanel, useToast } from '@tampak/ui';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { Download, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { ReplaceDataDialog } from '../components/dashboard/ReplaceDataDialog';
import { Widgets } from '../components/Widgets';
import { compactSheets, exportExcel, openDashboard } from '../lib/edits';
import { errorMessage } from '../lib/messages';

export const Route = createFileRoute('/_app/d/$id')({ component: DashboardPage });

function DashboardPage() {
  const { id } = Route.useParams();
  const { user } = Route.useRouteContext();
  const [pageId, setPageId] = useState<string>();
  const [replacing, setReplacing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const toast = useToast();
  const dashboard = useQuery({
    queryKey: ['dashboard', user.id, id],
    // Opening also merges stored edits, which must finish before any file is loaded.
    queryFn: () => openDashboard(id),
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
  });
  const reload = async () => {
    await dashboard.refetch();
  };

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
  const active = pages.find((p) => p.id === pageId) ?? pages[0];
  const sheet = sheets.find((s) => s.id === active?.sheet_id);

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
          <Button variant="secondary" size="sm" onClick={() => setReplacing(true)}>
            <RefreshCw aria-hidden="true" className="size-4" />
            Ganti data
          </Button>
        </div>
      </div>
      {replacing ? (
        <ReplaceDataDialog
          sheets={sheets}
          onClose={() => setReplacing(false)}
          onReplaced={reload}
          onDone={() => {
            setReplacing(false);
            toast({ title: 'Data sudah diganti', tone: 'success' });
          }}
        />
      ) : null}
      {active && sheet && pages.length === 1 ? (
        <Widgets sheet={sheet} items={active.widgets} onEditsFull={editsFull} />
      ) : null}
      {active && sheet && pages.length > 1 ? (
        <SegmentedTabs
          label="Sheet"
          items={pages.map((p) => ({ value: p.id, label: p.title }))}
          value={active.id}
          onValueChange={setPageId}
        >
          <SegmentedTabsPanel value={active.id} className="mt-4">
            <Widgets key={active.id} sheet={sheet} items={active.widgets} onEditsFull={editsFull} />
          </SegmentedTabsPanel>
        </SegmentedTabs>
      ) : null}
    </>
  );
}
