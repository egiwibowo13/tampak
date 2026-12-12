import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/')({ component: Beranda });

function Beranda() {
  return <h1>Tampak</h1>;
}
