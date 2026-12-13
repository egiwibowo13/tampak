import { ToastProvider } from '@tampak/ui';
import { createRootRoute, Link, Outlet } from '@tanstack/react-router';
import { client } from '../lib/client';

export const Route = createRootRoute({
  component: () => (
    <ToastProvider>
      {client || import.meta.env.DEV ? (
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
  ),
  notFoundComponent: () => (
    <main className="mx-auto max-w-content px-4 py-16 text-center">
      <h1 className="m-0 text-title">Halaman tidak ditemukan</h1>
      <p className="m-0 mt-4">
        <Link to="/">Kembali ke Dashboard saya</Link>
      </p>
    </main>
  ),
});
