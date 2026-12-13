import { listDashboards } from '@tampak/api';
import { formatNumber } from '@tampak/core';
import { Button, Card, Dropzone, EmptyState } from '@tampak/ui';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link, useRouter } from '@tanstack/react-router';
import { CircleAlert, LayoutDashboard, LoaderCircle } from 'lucide-react';
import { useState } from 'react';
import { requireClient } from '../lib/client';
import { type ImportStep, importFile } from '../lib/importFile';
import { errorMessage } from '../lib/messages';

export const Route = createFileRoute('/_app/')({ component: Home });

const STEPS: Record<ImportStep, string> = {
  read: 'Membaca file',
  prepare: 'Menyiapkan data',
  save: 'Menyimpan ke akunmu',
};

function Home() {
  const router = useRouter();
  const { user } = Route.useRouteContext();
  const [step, setStep] = useState<ImportStep | null>(null);
  const [error, setError] = useState<string | null>(null);
  const dashboards = useQuery({
    queryKey: ['dashboards', user.id],
    queryFn: () => listDashboards(requireClient()),
    refetchOnMount: 'always',
  });

  const upload = async (file: File) => {
    setError(null);
    setStep('read');
    try {
      const id = await importFile(file, setStep);
      await router.navigate({ to: '/d/$id', params: { id } });
    } catch (e) {
      setError(errorMessage(e));
      setStep(null);
    }
  };

  return (
    <>
      <h1 className="m-0 font-display text-display-lg">Dashboard saya</h1>
      <Dropzone onFile={upload} disabled={step !== null} />
      <div aria-live="polite">
        {step ? (
          <p className="m-0 flex items-center gap-2 text-small">
            <LoaderCircle
              aria-hidden="true"
              className="size-5 animate-spin motion-reduce:animate-none"
            />
            {STEPS[step]}
          </p>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="m-0 flex items-start gap-2 text-small text-danger">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 flex-none" />
          {error}
        </p>
      ) : null}

      {dashboards.isPending ? (
        <p className="m-0 text-small text-ink-muted">Memuat dashboard</p>
      ) : dashboards.isError ? (
        <Card className="flex flex-wrap items-center justify-between gap-3">
          <p role="alert" className="m-0 text-small text-danger">
            {errorMessage(dashboards.error)}
          </p>
          <Button variant="secondary" size="sm" onClick={() => dashboards.refetch()}>
            Coba lagi
          </Button>
        </Card>
      ) : dashboards.data.length === 0 ? (
        <EmptyState
          icon={<LayoutDashboard />}
          title="Belum ada dashboard"
          description="Upload file Excel di atas untuk membuat yang pertama."
        />
      ) : (
        <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2">
          {dashboards.data.map((d) => (
            <li key={d.id}>
              <Card className="flex h-full flex-col gap-1">
                <Link to="/d/$id" params={{ id: d.id }} className="text-title break-words">
                  {d.title}
                </Link>
                <span className="font-mono text-mono break-all text-ink-muted">{d.file_name}</span>
                <span className="text-small text-ink-muted">
                  {formatNumber(d.sheets.length)} sheet,{' '}
                  {formatNumber(d.sheets.reduce((sum, s) => sum + s.row_count, 0))} baris
                </span>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
