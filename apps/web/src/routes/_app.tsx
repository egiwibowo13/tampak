import { cleanupLeftovers } from '@tampak/api';
import { useToast } from '@tampak/ui';
import {
  createFileRoute,
  Link,
  Outlet,
  redirect,
  useLocation,
  useRouter,
} from '@tanstack/react-router';
import { WifiOff } from 'lucide-react';
import { useEffect } from 'react';
import { AccountMenu } from '../components/settings/AccountMenu';
import { requireClient } from '../lib/client';
import { errorMessage } from '../lib/messages';
import { currentUser, signOutHere } from '../lib/offline';
import { useOnline } from '../lib/useOnline';

/** Everything below needs a signed in user. The server checks it again on every request. */
export const Route = createFileRoute('/_app')({
  beforeLoad: async () => {
    const user = await currentUser();
    if (!user) throw redirect({ to: '/masuk' });
    return { user };
  },
  component: AppLayout,
});

let cleanedFor: string | undefined;

function AppLayout() {
  const { user } = Route.useRouteContext();
  const router = useRouter();
  const toast = useToast();
  const online = useOnline();
  // The settings pages bring their own width and `main`.
  const settings = useLocation({ select: (l) => l.pathname.startsWith('/pengaturan') });

  useEffect(() => {
    if (!online || cleanedFor === user.id) return;
    cleanedFor = user.id;
    // Removes what an interrupted upload left. Failing here must not block the app.
    cleanupLeftovers(requireClient()).catch(() => {});
  }, [user.id, online]);

  const leave = async () => {
    try {
      await signOutHere();
      if (navigator.onLine) await router.navigate({ to: '/masuk' });
      // Without internet the sign in library sends no event and may still be trying to renew the
      // old session. A full load ends both, and nothing in memory survives it.
      else window.location.assign('/masuk');
    } catch (e) {
      toast({ title: errorMessage(e), tone: 'error' });
    }
  };

  return (
    <div className="min-h-dvh">
      <header className="border-b border-line bg-surface-000">
        <div className="mx-auto flex max-w-page flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3 sm:px-8">
          <Link to="/" className="font-display text-title text-ink no-underline">
            Tampak
          </Link>
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-3">
            <Link to="/" className="inline-flex min-h-11 items-center text-label">
              Dashboard saya
            </Link>
            <Link to="/template" className="inline-flex min-h-11 items-center text-label">
              Galeri template
            </Link>
            <AccountMenu email={user.email} onSignOut={leave} />
          </div>
        </div>
      </header>
      {online ? null : (
        <p
          role="status"
          className="m-0 flex items-start justify-center gap-2 border-b border-line bg-amber-soft px-4 py-3 text-small"
        >
          <WifiOff aria-hidden="true" className="mt-0.5 size-4 flex-none" />
          Kamu sedang offline. Dashboard yang sudah pernah dibuka di perangkat ini masih bisa
          dibaca. Untuk mengubah data, sambungkan internet.
        </p>
      )}
      {settings ? (
        <Outlet />
      ) : (
        <main className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-8">
          <Outlet />
        </main>
      )}
    </div>
  );
}
