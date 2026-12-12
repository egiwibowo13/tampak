import { createFileRoute, notFound } from '@tanstack/react-router';
import { lazy, Suspense } from 'react';

// The component showcase only exists during development. In production builds `import.meta.env.DEV`
// is false, so this dynamic import is removed and the page becomes a 404.
const ComponentsShowcase = import.meta.env.DEV
  ? lazy(() => import('../dev/ComponentsShowcase'))
  : () => null;

export const Route = createFileRoute('/dev/components')({
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound();
  },
  component: () => (
    <Suspense fallback={<p>Memuat contoh komponen</p>}>
      <ComponentsShowcase />
    </Suspense>
  ),
});
