import { onAuthChange } from '@tampak/api';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createRouter, RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { client } from './lib/client';
import { clearDraft } from './lib/draft';
import { resetDataWorker } from './lib/workers';
import { routeTree } from './routeTree.gen';
import './index.css';

const router = createRouter({ routeTree });
const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}

// Also fires for sign out in another tab. Nothing of the previous user may stay on screen.
let userId: string | null | undefined;
if (client) {
  onAuthChange(client, (user) => {
    const next = user?.id ?? null;
    if (userId !== undefined && next !== userId) {
      queryClient.clear();
      resetDataWorker();
      clearDraft();
      void router.invalidate();
    }
    userId = next;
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
