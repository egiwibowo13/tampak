import { getAiKeyStatus } from '@tampak/api';
import { formatNumber, LIMITS } from '@tampak/core';
import { Button, Card } from '@tampak/ui';
import { useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import type { SheetState } from '../../lib/checkModel';
import { requireClient } from '../../lib/client';
import { errorMessage } from '../../lib/messages';
import { ErrorNote, Loading } from '../settings/ErrorNote';
import { PROVIDER_NOTES, PROVIDERS } from '../settings/providers';
import type { useSuggestions } from './useSuggestions';

type Props = { sheet: SheetState; suggestions: ReturnType<typeof useSuggestions> };

export function SuggestCard({ sheet, suggestions }: Props) {
  const { user } = useRouteContext({ from: '/_app' });
  const key = useQuery({
    queryKey: ['ai-key', user.id],
    queryFn: () => getAiKeyStatus(requireClient()),
    // The key is connected in another tab, so that the choices here are not lost.
    refetchOnWindowFocus: 'always',
  });
  const state = suggestions.of(sheet);
  const sample = Math.min(sheet.table.rows.length, LIMITS.aiSampleRows);

  return (
    <Card as="section" aria-labelledby="suggest-title" className="flex flex-col gap-3">
      <h2 id="suggest-title" className="m-0 text-body font-bold">
        Bantuan AI
      </h2>

      {key.isPending ? <Loading text="Memeriksa koneksi AI" /> : null}
      {key.isError ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <ErrorNote>{errorMessage(key.error)}</ErrorNote>
          <Button variant="secondary" size="sm" onClick={() => key.refetch()}>
            Coba lagi
          </Button>
        </div>
      ) : null}

      {key.data && !key.data.connected ? (
        <p className="m-0 text-small text-ink-muted">
          Kalau punya API key, AI bisa mengusulkan peran dan nama kolom. Tanpa AI pun semuanya bisa
          diatur di tabel.{' '}
          <a
            href="/pengaturan/ai"
            target="_blank"
            rel="noopener"
            className="inline-flex min-h-11 items-center font-semibold"
          >
            Hubungkan AI (tab baru)
          </a>
        </p>
      ) : null}

      {key.data?.connected ? (
        <>
          <p className="m-0 text-small text-ink-muted">
            Saat tombol ditekan, yang dikirim ke {PROVIDERS[key.data.provider].name} hanya nama
            kolom dan {formatNumber(sample)} baris contoh dari sheet ini. Isi baris itu dikirim apa
            adanya, termasuk nama orang jika ada.
          </p>
          {PROVIDER_NOTES[key.data.provider] ? (
            <p className="m-0 text-small text-ink-muted">{PROVIDER_NOTES[key.data.provider]}</p>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              loading={state?.status === 'pending'}
              loadingText="Menunggu usulan AI"
              onClick={() => suggestions.run(sheet)}
            >
              Usulkan struktur
            </Button>
            {state?.status === 'done' ? (
              <Button variant="secondary" size="sm" onClick={() => suggestions.undo(sheet)}>
                Batalkan usulan
              </Button>
            ) : null}
          </div>
          {state?.status === 'pending' ? <Loading text="Menunggu usulan AI" /> : null}
          {state?.status === 'error' ? <ErrorNote>{state.message}</ErrorNote> : null}
          {state?.status === 'done' ? (
            <p role="status" className="m-0 text-small">
              Usulan AI sudah dipasang. Periksa tabel di bawah, lalu ubah yang kurang pas.
            </p>
          ) : null}
        </>
      ) : null}
    </Card>
  );
}
