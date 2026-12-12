import type { ElementType, ReactNode } from 'react';
import { cn } from '../lib/cn';

export type SettingsNavItem = { id: string; label: string; href: string };

export type SettingsLayoutProps = {
  /** Small title above the menu, for example "Pengaturan". Shown in uppercase. */
  menuTitle: string;
  /** Menu name for screen readers. */
  menuLabel?: string;
  items: SettingsNavItem[];
  /** Id of the item that is open. */
  current: string;
  /** Link component, for example Link from the router. Default: a element. */
  linkComponent?: ElementType;
  children: ReactNode;
};

export function SettingsLayout({
  menuTitle,
  menuLabel,
  items,
  current,
  linkComponent: LinkComponent = 'a',
  children,
}: SettingsLayoutProps) {
  return (
    <div className="mx-auto flex max-w-page flex-wrap items-start gap-8 px-5 pt-12 pb-24 md:px-8">
      <nav aria-label={menuLabel ?? menuTitle} className="flex flex-[1_1_200px] flex-col gap-1">
        <span className="px-3 pb-2 text-eyebrow text-amber-text uppercase">{menuTitle}</span>
        {items.map((item) => {
          const isCurrent = item.id === current;
          return (
            <LinkComponent
              key={item.id}
              href={item.href}
              aria-current={isCurrent ? 'page' : undefined}
              className={cn(
                'flex min-h-11 items-center rounded-md px-3.5 font-sans text-label no-underline',
                isCurrent
                  ? 'border border-line bg-surface-000 font-bold text-ink'
                  : 'border border-transparent text-ink hover:bg-surface-200 hover:text-ink',
              )}
            >
              {item.label}
            </LinkComponent>
          );
        })}
      </nav>
      <main className="flex min-w-0 flex-[999_1_640px] flex-col gap-6">{children}</main>
    </div>
  );
}
