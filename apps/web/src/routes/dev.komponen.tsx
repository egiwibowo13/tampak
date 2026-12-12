import { createFileRoute, notFound } from '@tanstack/react-router';
import { lazy, Suspense } from 'react';

// Halaman contoh komponen hanya ada saat pengembangan. Di build produksi `import.meta.env.DEV`
// bernilai false, sehingga import dinamis ini dibuang dan halamannya menjadi 404.
const KomponenContoh = import.meta.env.DEV
  ? lazy(() => import('../dev/KomponenContoh'))
  : () => null;

export const Route = createFileRoute('/dev/komponen')({
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound();
  },
  component: () => (
    <Suspense fallback={<p>Memuat contoh komponen</p>}>
      <KomponenContoh />
    </Suspense>
  ),
});
