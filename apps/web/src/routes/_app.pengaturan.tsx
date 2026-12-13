import { SettingsLayout } from '@tampak/ui';
import { createFileRoute, Link, Outlet, useLocation } from '@tanstack/react-router';
import type { AnchorHTMLAttributes } from 'react';

export const Route = createFileRoute('/_app/pengaturan')({ component: SettingsPage });

const ITEMS = [
  { id: 'ai', label: 'AI', href: '/pengaturan/ai' },
  { id: 'tentang', label: 'Tentang', href: '/pengaturan/tentang' },
];

/** The layout takes `href`, the router takes `to`. */
function NavLink({ href, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <Link to={href as string} {...rest} />;
}

function SettingsPage() {
  const current = useLocation({
    select: (l) => (l.pathname.endsWith('/tentang') ? 'tentang' : 'ai'),
  });
  return (
    <SettingsLayout menuTitle="Pengaturan" items={ITEMS} current={current} linkComponent={NavLink}>
      <Outlet />
    </SettingsLayout>
  );
}
