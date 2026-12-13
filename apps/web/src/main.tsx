import { onAuthChange } from '@tampak/api';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createRouter, RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { client } from './lib/client';
import { clearDraft } from './lib/draft';
import { currentUser, purgeCopies, rememberedUser, rememberUser } from './lib/offline';
import { resetDataWorker } from './lib/workers';
import { routeTree } from './routeTree.gen';
import './index.css';

const router = createRouter({ routeTree });
// `always`: without internet the offline copy is read, so nothing is paused.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false, refetchOnWindowFocus: false, networkMode: 'always' },
    mutations: { networkMode: 'always' },
  },
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}

// Also fires for sign out in another tab. Nothing of the previous user may stay on screen or on
// this device.
let userId: string | null | undefined = rememberedUser()?.id;
function userChanged(next: string | null) {
  void purgeCopies(next ?? undefined);
  if (userId !== undefined && next !== userId) {
    queryClient.clear();
    resetDataWorker();
    clearDraft();
    void router.invalidate();
  }
  userId = next;
}
if (client) {
  onAuthChange(client, (user) => {
    if (user) {
      rememberUser(user);
      userChanged(user.id);
    } else {
      // "Nobody" can also mean the session could not be renewed without internet. Asked outside
      // this callback, because the library locks while it runs.
      setTimeout(async () => userChanged((await currentUser())?.id ?? null));
    }
  });
}

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    // Without it the app still works, only not offline.
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Element #root is missing from index.html');

createRoot(rootElement).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
