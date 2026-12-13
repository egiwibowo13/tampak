import type { ColumnRole } from '@tampak/core';
import { Calendar, EyeOff, Hash, KeyRound, type LucideIcon, Tag } from 'lucide-react';
import { cn } from '../lib/cn';

type Info = {
  name: string;
  /** Short explanation for the user. */
  hint: string;
  icon: LucideIcon;
  classes: string;
};

export const ROLE_INFO: Record<ColumnRole, Info> = {
  time: {
    name: 'Waktu',
    hint: 'Dipakai untuk grafik tren',
    icon: Calendar,
    classes: 'bg-teal-soft text-teal',
  },
  category: {
    name: 'Kategori',
    hint: 'Untuk mengelompokkan data',
    icon: Tag,
    classes: 'bg-amber-soft text-amber-text',
  },
  value: {
    name: 'Nilai',
    hint: 'Dihitung di grafik dan KPI',
    icon: Hash,
    classes: 'bg-night text-on-night',
  },
  key: {
    name: 'Kunci',
    hint: 'Menghubungkan ke sheet lain',
    icon: KeyRound,
    classes: 'bg-surface-200 text-ink',
  },
  ignore: {
    name: 'Abaikan',
    hint: 'Tidak masuk dashboard',
    icon: EyeOff,
    classes: 'border border-dashed border-line-strong bg-transparent text-ink-muted',
  },
};

export type RoleBadgeProps = {
  /** Named columnRole, not role: Biome reads a `role` attribute as an ARIA role. */
  columnRole: ColumnRole;
  /** Show the role name next to the icon. Without this, the name is still read by screen readers. */
  showName?: boolean;
  className?: string;
};

export function RoleBadge({ columnRole, showName = false, className }: RoleBadgeProps) {
  const info = ROLE_INFO[columnRole];
  const Icon = info.icon;
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <span
        title={info.hint}
        className={cn(
          'inline-flex size-9 flex-none items-center justify-center rounded-md',
          info.classes,
        )}
      >
        <Icon aria-hidden="true" className="size-4.5" strokeWidth={1.75} />
        {showName ? null : <span className="sr-only">Peran {info.name}</span>}
      </span>
      {showName ? <span className="text-label text-ink">{info.name}</span> : null}
    </span>
  );
}
