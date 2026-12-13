import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/_app/cek')({ component: CheckPage });

// Replaced by the check screen (task 2.7).
function CheckPage() {
  return null;
}
