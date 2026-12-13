import { getAiKeyStatus } from '@tampak/api';
import { Button, Card } from '@tampak/ui';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { Lock } from 'lucide-react';
import { AiKeyCard } from '../components/settings/AiKeyCard';
import { AiUsageCard } from '../components/settings/AiUsageCard';
import { ErrorNote, Loading, PageTitle } from '../components/settings/ErrorNote';
import { PROVIDERS } from '../components/settings/providers';
import { requireClient } from '../lib/client';
import { errorMessage } from '../lib/messages';

export const Route = createFileRoute('/_app/pengaturan/ai')({ component: AiSettings });

function AiSettings() {
  const { user } = Route.useRouteContext();
  const queryKey = ['ai-key', user.id] as const;
  const status = useQuery({ queryKey, queryFn: () => getAiKeyStatus(requireClient()) });

  return (
    <>
      <PageTitle
        title="Hubungkan AI"
        text="Tempel API key milikmu. AI bersifat tambahan, Tampak tetap bisa dipakai tanpanya."
      />

      {status.isPending ? (
        <Card padding="lg">
          <Loading text="Memeriksa koneksi AI" />
        </Card>
      ) : status.isError ? (
        <Card padding="lg" className="flex flex-wrap items-center justify-between gap-3">
          <ErrorNote>{errorMessage(status.error)}</ErrorNote>
          <Button variant="secondary" size="sm" onClick={() => status.refetch()}>
            Coba lagi
          </Button>
        </Card>
      ) : (
        <AiKeyCard status={status.data} queryKey={queryKey} />
      )}

      <Card as="section" aria-labelledby="ai-uses-title" padding="lg">
        <h2 id="ai-uses-title" className="m-0 text-title">
          Dipakai untuk
        </h2>
        <p className="m-0 mt-2 font-semibold">Usulkan struktur</p>
        <p className="m-0 text-small text-ink-muted">
          Di langkah Cek data, AI menebak peran, tipe, dan nama tiap kolom. Yang dikirim hanya nama
          kolom dan 20 baris contoh, saat kamu menekan tombolnya.
        </p>
      </Card>

      <AiUsageCard userId={user.id} />

      <div className="flex flex-wrap gap-4">
        <Card tone="night" padding="lg" className="min-w-0 flex-[1_1_280px]">
          <h2 className="m-0 flex items-center gap-2 text-body font-bold">
            <Lock aria-hidden="true" className="size-5 text-amber" />
            Kuncimu aman
          </h2>
          <p className="m-0 mt-2 text-small">
            API key disimpan terenkripsi dan tidak pernah ditampilkan lagi. Tampak hanya mengirimnya
            ke penyedia AI yang kamu pilih.
          </p>
        </Card>
        <Card padding="lg" className="min-w-0 flex-[1_1_280px]">
          <h2 className="m-0 text-body font-bold">Belum punya API key?</h2>
          <p className="m-0 mt-2 text-small text-ink-muted">
            Buat di situs penyedia AI, khusus untuk Tampak, dan pasang batas pemakaian di sana.
            Biaya pemakaian dibayar langsung ke mereka.
          </p>
          <ul className="m-0 mt-1 flex list-none flex-wrap gap-x-4 p-0 text-small font-semibold">
            {Object.values(PROVIDERS).map((p) => (
              <li key={p.name}>
                <a
                  href={p.keyPage}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center"
                >
                  {p.name}
                </a>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
