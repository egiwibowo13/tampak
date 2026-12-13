import { Button, buttonVariants, Card, Select, useToast } from '@tampak/ui';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { Download, LoaderCircle } from 'lucide-react';
import { useState } from 'react';
import { DashboardPages } from '../components/DashboardPages';
import { DEMOS, loadDemo } from '../lib/demo';
import { exportExcel } from '../lib/edits';
import { errorMessage } from '../lib/messages';

/** Outside `_app`: no account needed. */
export const Route = createFileRoute('/demo')({ component: DemoPage });

function DemoPage() {
  const [templateId, setTemplateId] = useState(DEMOS[0]?.id ?? '');
  const [exporting, setExporting] = useState(false);
  const toast = useToast();
  const demo = useQuery({
    queryKey: ['demo', templateId],
    queryFn: () => loadDemo(templateId),
    staleTime: Number.POSITIVE_INFINITY,
  });

  const download = async () => {
    if (!demo.data) return;
    setExporting(true);
    try {
      await exportExcel(demo.data.title, demo.data.sheets);
    } catch (e) {
      toast({ title: errorMessage(e), tone: 'error' });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="min-h-dvh">
      <header className="border-b border-line bg-surface-000">
        <div className="mx-auto flex max-w-page flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-8">
          <Link to="/" className="font-display text-title text-ink no-underline">
            Tampak
          </Link>
          <Link to="/masuk" className={buttonVariants({ size: 'sm' })}>
            Daftar atau masuk
          </Link>
        </div>
      </header>
      <main className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-8">
        <div className="flex flex-col gap-3">
          <p className="m-0 text-eyebrow">DEMO DENGAN DATA CONTOH</p>
          <h1 className="m-0 font-display text-display-md break-words sm:text-display-lg">
            {DEMOS.find((d) => d.id === templateId)?.name}
          </h1>
          <p className="m-0 max-w-2xl text-body text-ink-muted">
            Coba lihat hasilnya tanpa daftar. Data contoh ini dihitung di browser kamu, tidak
            disimpan, dan tidak dikirim ke server.
          </p>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <Select
              label="Pilih contoh"
              className="w-full sm:w-72"
              value={templateId}
              onValueChange={setTemplateId}
              options={DEMOS.map((d) => ({ value: d.id, label: d.name }))}
            />
            {demo.data ? (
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
            ) : null}
          </div>
        </div>

        {demo.isPending ? (
          <p role="status" className="m-0 flex items-center gap-2 text-small text-ink-muted">
            <LoaderCircle
              aria-hidden="true"
              className="size-5 animate-spin motion-reduce:animate-none"
            />
            Menyiapkan data contoh
          </p>
        ) : demo.isError ? (
          <Card className="flex flex-wrap items-center justify-between gap-3">
            <p role="alert" className="m-0 text-small text-danger">
              Contoh ini belum bisa dibuka. Periksa koneksi internet, lalu coba lagi.
            </p>
            <Button variant="secondary" size="sm" onClick={() => demo.refetch()}>
              Coba lagi
            </Button>
          </Card>
        ) : demo.data.pages.length === 0 ? (
          <Card className="text-small">Contoh ini belum berisi data. Pilih contoh lain.</Card>
        ) : (
          <DashboardPages
            key={templateId}
            sheets={demo.data.sheets}
            pages={demo.data.pages}
            readOnly="Di demo, data hanya bisa dibaca."
          />
        )}

        <Card className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="m-0 text-body-lg font-bold">Coba dengan file Excel kamu</h2>
            <p className="m-0 text-small text-ink-muted">
              Daftar dengan email, lalu upload file pertamamu.
            </p>
          </div>
          <Link to="/masuk" className={buttonVariants()}>
            Daftar dengan email
          </Link>
        </Card>
      </main>
    </div>
  );
}
