import { createFileRoute, redirect } from '@tanstack/react-router';

export const Route = createFileRoute('/_app/pengaturan/')({
  beforeLoad: () => {
    throw redirect({ to: '/pengaturan/ai' });
  },
});
