import type { ReactNode } from 'react';
import { cn } from '../lib/cn';

export type EmptyStateProps = {
  /** Ikon lucide, ukuran dan warna diatur di sini. */
  ikon: ReactNode;
  judul: string;
  /** Jelaskan apa yang akan muncul di sini. */
  deskripsi: string;
  /** Satu tombol saja. */
  aksi?: ReactNode;
  className?: string;
};

export function EmptyState({ ikon, judul, deskripsi, aksi, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center gap-3 rounded-lg border border-line bg-surface-000 px-6 py-12 text-center',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="flex size-14 items-center justify-center rounded-md bg-amber-soft text-ink [&>svg]:size-7"
      >
        {ikon}
      </span>
      <h2 className="m-0 text-title text-ink">{judul}</h2>
      <p className="m-0 max-w-content text-small text-ink-muted">{deskripsi}</p>
      {aksi ? <div className="mt-2">{aksi}</div> : null}
    </div>
  );
}
