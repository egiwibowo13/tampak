import { cva, type VariantProps } from 'class-variance-authority';
import { Check, Circle, CircleAlert, CircleX } from 'lucide-react';
import type { HTMLAttributes } from 'react';
import { cn } from '../lib/cn';

const pillVariants = cva(
  'inline-flex items-center gap-2 rounded-pill px-3 py-1 font-sans text-[13px] leading-5 font-semibold',
  {
    variants: {
      status: {
        sukses: 'bg-teal-soft text-success',
        perhatian: 'bg-amber-soft text-amber-text',
        galat: 'bg-amber-soft text-danger',
        netral: 'bg-surface-200 text-ink-muted',
      },
    },
    defaultVariants: { status: 'netral' },
  },
);

const IKON = { sukses: Check, perhatian: CircleAlert, galat: CircleX, netral: Circle } as const;

export type StatusPillProps = HTMLAttributes<HTMLSpanElement> &
  VariantProps<typeof pillVariants> & { status: keyof typeof IKON };

/** Status selalu berisi ikon dan teks, jadi tidak bergantung pada warna saja. */
export function StatusPill({ status, className, children, ...rest }: StatusPillProps) {
  const Ikon = IKON[status];
  return (
    <span className={cn(pillVariants({ status }), className)} {...rest}>
      <Ikon aria-hidden="true" className="size-3.5" strokeWidth={2.5} />
      {children}
    </span>
  );
}
