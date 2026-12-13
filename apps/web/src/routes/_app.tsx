import { cleanupLeftovers, getSignedInUser, signOut } from '@tampak/api';
import { Button, useToast } from '@tampak/ui';
import { createFileRoute, Link, Outlet, redirect, useRouter } from '@tanstack/react-router';
import { useEffect } from 'react';
import { client, requireClient } from '../lib/client';
import { errorMessage } from '../lib/messages';

/** Everything below needs a signed in user. The server checks it again on every request. */
export const Route = createFileRoute('/_app')({
  beforeLoad: async () => {
    const user = client ? await getSignedInUser(client).catch(() => null) : null;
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

  useEffect(() => {
    if (cleanedFor === user.id) return;
    cleanedFor = user.id;
    // Removes what an interrupted upload left. Failing here must not block the app.
    cleanupLeftovers(requireClient()).catch(() => {});
  }, [user.id]);

  const leave = async () => {
    try {
      await signOut(requireClient());
      await router.navigate({ to: '/masuk' });
    } catch (e) {
      toast({ title: errorMessage(e), tone: 'error' });
    }
  };

  return (
    <div className="min-h-dvh">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface-000 px-4 py-3 sm:px-8">
        <Link to="/" className="font-display text-title text-ink no-underline">
          Tampak
        </Link>
        <div className="flex min-w-0 items-center gap-3">
          <span className="truncate text-small text-ink-muted">{user.email}</span>
          <Button variant="secondary" size="sm" onClick={leave}>
            Keluar
          </Button>
        </div>
      </header>
      <main className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}
