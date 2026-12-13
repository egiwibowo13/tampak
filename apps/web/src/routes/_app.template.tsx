import type { Template } from '@tampak/core';
import { TEMPLATES } from '@tampak/templates';
import { Button, Card, cn, Dialog, Dropzone, Input } from '@tampak/ui';
import { createFileRoute, Link, useRouter } from '@tanstack/react-router';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { clearDraft, setDraft } from '../lib/draft';

export const Route = createFileRoute('/_app/template')({ component: GalleryPage });

const SAMPLES = import.meta.glob<string>('../../../../packages/templates/samples/*.xlsx', {
  eager: true,
  query: '?url',
  import: 'default',
});

const sampleUrl = (file: string | undefined) =>
  file ? SAMPLES[`../../../../packages/templates/samples/${file}`] : undefined;

const ALL = 'Semua';
const INDUSTRIES = [ALL, ...new Set(TEMPLATES.map((t) => t.industry))];

const columnsText = (t: Template) =>
  `${t.columns.length} kolom: ${t.columns.map((c) => c.name).join(', ')}`;

const matches = (t: Template, search: string) =>
  `${t.name} ${t.description} ${t.industry} ${columnsText(t)}`.toLowerCase().includes(search);

/** Decoration only, the same for every card. */
function Preview() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-2.5 bg-surface-200 p-4">
      <div className="grid grid-cols-3 gap-1.5">
        <span className="h-6.5 rounded-sm bg-surface-000" />
        <span className="h-6.5 rounded-sm bg-surface-000" />
        <span className="h-6.5 rounded-sm bg-surface-000" />
      </div>
      <div className="flex h-16 items-end gap-1.5 rounded-sm bg-surface-000 p-2">
        <span className="h-2/5 flex-1 rounded-sm bg-teal" />
        <span className="h-2/3 flex-1 rounded-sm bg-teal" />
        <span className="h-1/2 flex-1 rounded-sm bg-teal" />
        <span className="h-9/10 flex-1 rounded-sm bg-amber" />
        <span className="h-7/10 flex-1 rounded-sm bg-teal" />
      </div>
    </div>
  );
}

function GalleryPage() {
  const router = useRouter();
  const [industry, setIndustry] = useState(ALL);
  const [search, setSearch] = useState('');
  const [using, setUsing] = useState<Template | null>(null);
  const found = TEMPLATES.filter(
    (t) => (industry === ALL || t.industry === industry) && matches(t, search.trim().toLowerCase()),
  );

  const start = (file: File, templateId: string) => {
    setDraft({ file, templateId });
    void router.navigate({ to: '/cek' });
  };

  return (
    <div className="flex flex-col gap-8">
      <div>
        <p className="m-0 mb-3 text-eyebrow text-amber-text">GALERI TEMPLATE</p>
        <h1 className="m-0 font-display text-display-md sm:text-display-lg">
          Mulai dari template yang sudah siap
        </h1>
        <p className="m-0 mt-3 max-w-content text-body-lg text-ink-muted">
          Setiap template punya contoh file Excel dan dashboard yang sudah tersusun. Sesuaikan kolom
          Excelmu, lalu upload.
        </p>
      </div>

      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center gap-3">
          <Input
            label="Cari template"
            hideLabel
            type="search"
            placeholder="Cari template, misal absensi"
            className="min-w-0 flex-[1_1_320px]"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <p role="status" className="m-0 text-small text-ink-muted">
            {found.length} template
          </p>
        </div>
        <fieldset className="m-0 flex min-w-0 flex-wrap gap-2 border-0 p-0">
          <legend className="sr-only">Bidang</legend>
          {INDUSTRIES.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={name === industry}
              onClick={() => setIndustry(name)}
              className={cn(
                'min-h-11 cursor-pointer rounded-pill border px-4 font-sans text-label',
                name === industry
                  ? 'border-primary bg-primary text-on-primary'
                  : 'border-line bg-surface-000 text-ink',
              )}
            >
              {name}
            </button>
          ))}
        </fieldset>
      </div>

      {found.length === 0 ? (
        <Card className="flex flex-wrap items-center justify-between gap-3">
          <p className="m-0 text-small">Belum ada template yang cocok dengan pencarianmu.</p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setSearch('');
              setIndustry(ALL);
            }}
          >
            Tampilkan semua template
          </Button>
        </Card>
      ) : (
        <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-5 p-0">
          {found.map((t) => {
            const sample = sampleUrl(t.sample_file);
            return (
              <li key={t.id} className="min-w-0">
                <Card as="article" padding="none" className="flex h-full flex-col overflow-hidden">
                  <Preview />
                  <div className="flex flex-1 flex-col gap-1.5 px-5 pt-4 pb-5">
                    <span className="text-eyebrow text-amber-text uppercase">{t.industry}</span>
                    <h2 className="m-0 text-body-lg font-bold">{t.name}</h2>
                    <p className="m-0 flex-1 text-small text-ink-muted">{t.description}</p>
                    <span className="font-mono text-mono text-ink-muted">{columnsText(t)}</span>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        aria-label={`Pakai template ${t.name}`}
                        onClick={() => setUsing(t)}
                      >
                        Pakai template
                      </Button>
                      {sample ? (
                        <Button asChild variant="secondary" size="sm">
                          <a
                            href={sample}
                            download={`Contoh ${t.name}.xlsx`}
                            aria-label={`Unduh contoh Excel ${t.name}`}
                          >
                            <Download aria-hidden="true" className="size-4" />
                            Unduh contoh Excel
                          </a>
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      <Card padding="lg" className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0 flex-[1_1_360px]">
          <h2 className="m-0 text-title">Tidak ada yang cocok?</h2>
          <p className="m-0 mt-1 text-small text-ink-muted">
            Upload filemu, atur kolom sendiri, lalu simpan sebagai template pribadi.
          </p>
        </div>
        <Button asChild variant="secondary">
          <Link to="/upload" onClick={clearDraft}>
            Atur sendiri
          </Link>
        </Button>
      </Card>

      {using ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setUsing(null);
          }}
          title={`Pakai template ${using.name}`}
          description="Upload file Excelmu. Di langkah berikutnya template ini sudah terpilih."
        >
          <Dropzone onFile={(file) => start(file, using.id)} />
        </Dialog>
      ) : null}
    </div>
  );
}
