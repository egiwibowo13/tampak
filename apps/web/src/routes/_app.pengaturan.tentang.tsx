import { Card } from '@tampak/ui';
import { createFileRoute } from '@tanstack/react-router';
import { version } from '../../package.json';
import { BackupCard } from '../components/settings/BackupCard';
import { PageTitle } from '../components/settings/ErrorNote';

export const Route = createFileRoute('/_app/pengaturan/tentang')({ component: About });

/** The public repository. While it is not set, nothing points to it (same rule as the landing). */
const REPO_URL = (import.meta.env.VITE_REPO_URL as string | undefined)?.replace(/\/$/, '');

const LINK =
  'flex flex-col gap-1.5 rounded-lg border border-line bg-surface-000 p-5 text-ink no-underline hover:bg-surface-200 hover:text-ink';

function About() {
  return (
    <>
      <PageTitle
        title="Tentang"
        text="Versi aplikasi, tempat mencari bantuan, dan cadangan data."
      />

      <Card tone="night" padding="lg">
        <p className="m-0 font-display text-display-md">Tampak</p>
        <p className="m-0 mt-1.5 text-small">Excel jadi dashboard. Gratis dan open source.</p>
        <p className="m-0 mt-4 font-mono text-mono">Versi {version}</p>
      </Card>

      {REPO_URL ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <a href={`${REPO_URL}/issues`} target="_blank" rel="noopener noreferrer" className={LINK}>
            <strong>Minta bantuan</strong>
            <span className="text-small text-ink-muted">Ceritakan kendalamu di GitHub.</span>
          </a>
          <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className={LINK}>
            <strong>Lihat di GitHub</strong>
            <span className="text-small text-ink-muted">Kode sumber dan cara ikut membantu.</span>
          </a>
        </div>
      ) : null}

      <BackupCard />

      <p className="m-0 text-[13px] leading-5 text-ink-muted">
        Datamu hanya bisa dibuka lewat akunmu. Fitur AI mengirim sebagian data ke penyedia yang kamu
        pilih. Lisensi AGPL 3.0.
      </p>
    </>
  );
}
