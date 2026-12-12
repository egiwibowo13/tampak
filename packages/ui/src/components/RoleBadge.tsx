import type { Peran } from '@tampak/core';
import { Calendar, EyeOff, Hash, KeyRound, type LucideIcon, Tag } from 'lucide-react';
import { cn } from '../lib/cn';

type Info = {
  nama: string;
  /** Penjelasan singkat untuk pengguna. */
  petunjuk: string;
  ikon: LucideIcon;
  kelas: string;
};

export const INFO_PERAN: Record<Peran, Info> = {
  waktu: {
    nama: 'Waktu',
    petunjuk: 'Dipakai untuk grafik tren',
    ikon: Calendar,
    kelas: 'bg-teal-soft text-teal',
  },
  kategori: {
    nama: 'Kategori',
    petunjuk: 'Untuk mengelompokkan data',
    ikon: Tag,
    kelas: 'bg-amber-soft text-amber-text',
  },
  nilai: {
    nama: 'Nilai',
    petunjuk: 'Dihitung di grafik dan KPI',
    ikon: Hash,
    kelas: 'bg-night text-on-night',
  },
  kunci: {
    nama: 'Kunci',
    petunjuk: 'Menghubungkan ke sheet lain',
    ikon: KeyRound,
    kelas: 'bg-surface-200 text-ink',
  },
  abaikan: {
    nama: 'Abaikan',
    petunjuk: 'Tidak masuk dashboard',
    ikon: EyeOff,
    kelas: 'border border-dashed border-line-strong bg-transparent text-ink-muted',
  },
};

export type RoleBadgeProps = {
  peran: Peran;
  /** Tampilkan nama peran di samping ikon. Tanpa ini, nama tetap dibaca pembaca layar. */
  tampilkanNama?: boolean;
  className?: string;
};

export function RoleBadge({ peran, tampilkanNama = false, className }: RoleBadgeProps) {
  const info = INFO_PERAN[peran];
  const Ikon = info.ikon;
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <span
        title={info.petunjuk}
        className={cn(
          'inline-flex size-9 flex-none items-center justify-center rounded-md',
          info.kelas,
        )}
      >
        <Ikon aria-hidden="true" className="size-4.5" strokeWidth={1.75} />
        {tampilkanNama ? null : <span className="sr-only">Peran {info.nama}</span>}
      </span>
      {tampilkanNama ? <span className="text-label text-ink">{info.nama}</span> : null}
    </span>
  );
}
