import { readDashboard } from '@tampak/api';
import { Card, SegmentedTabs, SegmentedTabsPanel } from '@tampak/ui';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { Widgets } from '../components/Widgets';
import { requireClient } from '../lib/client';
import { errorMessage } from '../lib/messages';

export const Route = createFileRoute('/_app/d/$id')({ component: DashboardPage });

function DashboardPage() {
  const { id } = Route.useParams();
  const { user } = Route.useRouteContext();
  const [pageId, setPageId] = useState<string>();
  const dashboard = useQuery({
    queryKey: ['dashboard', user.id, id],
    queryFn: () => readDashboard(requireClient(), id),
  });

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
  return (
    <>
      <div>
        <Link to="/">Dashboard saya</Link>
        <h1 className="m-0 mt-2 font-display text-display-lg break-words">{title}</h1>
        <p className="m-0 font-mono text-mono break-all text-ink-muted">{file_name}</p>
      </div>
      {active && sheet && pages.length === 1 ? (
        <Widgets sheet={sheet} items={active.widgets} />
      ) : null}
      {active && sheet && pages.length > 1 ? (
        <SegmentedTabs
          label="Sheet"
          items={pages.map((p) => ({ value: p.id, label: p.title }))}
          value={active.id}
          onValueChange={setPageId}
        >
          <SegmentedTabsPanel value={active.id} className="mt-4">
            <Widgets key={active.id} sheet={sheet} items={active.widgets} />
          </SegmentedTabsPanel>
        </SegmentedTabs>
      ) : null}
    </>
  );
}
