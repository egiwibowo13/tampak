import { cva, type VariantProps } from 'class-variance-authority';
import { Check, Circle, CircleAlert, CircleX } from 'lucide-react';
import type { HTMLAttributes } from 'react';
import { cn } from '../lib/cn';

const pillVariants = cva(
  'inline-flex items-center gap-2 rounded-pill px-3 py-1 font-sans text-[13px] leading-5 font-semibold',
  {
    variants: {
      status: {
        success: 'bg-teal-soft text-success',
        attention: 'bg-amber-soft text-amber-text',
        error: 'bg-amber-soft text-danger',
        neutral: 'bg-surface-200 text-ink-muted',
      },
    },
    defaultVariants: { status: 'neutral' },
  },
);

const ICONS = {
  success: Check,
  attention: CircleAlert,
  error: CircleX,
  neutral: Circle,
} as const;

export type StatusPillProps = HTMLAttributes<HTMLSpanElement> &
  VariantProps<typeof pillVariants> & { status: keyof typeof ICONS };

/** The status always has an icon and text, so it does not depend on color alone. */
export function StatusPill({ status, className, children, ...rest }: StatusPillProps) {
  const Icon = ICONS[status];
  return (
    <span className={cn(pillVariants({ status }), className)} {...rest}>
      <Icon aria-hidden="true" className="size-3.5" strokeWidth={2.5} />
      {children}
    </span>
  );
}
