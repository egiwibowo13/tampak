import type { ElementType, ReactNode } from 'react';
import { cn } from '../lib/cn';

export type SettingsNavItem = { id: string; label: string; href: string };

export type SettingsLayoutProps = {
  /** Judul kecil di atas menu, misalnya "Pengaturan". Ditampilkan huruf kapital. */
  judulMenu: string;
  /** Nama menu untuk pembaca layar. */
  labelMenu?: string;
  items: SettingsNavItem[];
  /** Id item yang sedang dibuka. */
  aktif: string;
  /** Komponen tautan, misalnya Link dari router. Bawaan: elemen a. */
  tautan?: ElementType;
  children: ReactNode;
};

export function SettingsLayout({
  judulMenu,
  labelMenu,
  items,
  aktif,
  tautan: Tautan = 'a',
  children,
}: SettingsLayoutProps) {
  return (
    <div className="mx-auto flex max-w-page flex-wrap items-start gap-8 px-5 pt-12 pb-24 md:px-8">
      <nav aria-label={labelMenu ?? judulMenu} className="flex flex-[1_1_200px] flex-col gap-1">
        <span className="px-3 pb-2 text-eyebrow text-amber-text uppercase">{judulMenu}</span>
        {items.map((item) => {
          const sekarang = item.id === aktif;
          return (
            <Tautan
              key={item.id}
              href={item.href}
              aria-current={sekarang ? 'page' : undefined}
              className={cn(
                'flex min-h-11 items-center rounded-md px-3.5 font-sans text-label no-underline',
                sekarang
                  ? 'border border-line bg-surface-000 font-bold text-ink'
                  : 'border border-transparent text-ink hover:bg-surface-200 hover:text-ink',
              )}
            >
              {item.label}
            </Tautan>
          );
        })}
      </nav>
      <main className="flex min-w-0 flex-[999_1_640px] flex-col gap-6">{children}</main>
    </div>
  );
}
