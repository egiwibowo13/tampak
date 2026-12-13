import { ToastProvider } from '@tampak/ui';
import { createRootRoute, Link, Outlet, useLocation } from '@tanstack/react-router';
import { client } from '../lib/client';

function Root() {
  // The demo needs no server.
  const demo = useLocation({ select: (l) => l.pathname === '/demo' });
  return (
    <ToastProvider>
      {client || demo || import.meta.env.DEV ? (
        <Outlet />
      ) : (
        <main className="mx-auto max-w-content px-4 py-16 text-center">
          <h1 className="m-0 font-display text-display-lg">Tampak</h1>
          <p className="m-0 mt-4 text-body">
            Alamat server belum diatur, jadi aplikasi belum bisa dipakai.
          </p>
        </main>
      )}
    </ToastProvider>
  );
}

export const Route = createRootRoute({
  component: Root,
  notFoundComponent: () => (
    <main className="mx-auto max-w-content px-4 py-16 text-center">
      <h1 className="m-0 text-title">Halaman tidak ditemukan</h1>
      <p className="m-0 mt-4">
        <Link to="/">Kembali ke Dashboard saya</Link>
      </p>
    </main>
  ),
});
