import { cva, type VariantProps } from 'class-variance-authority';
import type { HTMLAttributes } from 'react';
import { cn } from '../lib/cn';

export const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-pill px-2.5 py-0.5 font-sans text-[13px] leading-5 font-semibold whitespace-nowrap',
  {
    variants: {
      variant: {
        neutral: 'bg-surface-200 text-ink',
        info: 'bg-teal-soft text-ink',
        highlight: 'bg-amber-soft text-amber-text',
        amber: 'bg-amber text-on-amber',
        success: 'bg-teal-soft text-success',
        danger: 'bg-amber-soft text-danger',
      },
    },
    defaultVariants: { variant: 'neutral' },
  },
);

export type BadgeProps = HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>;

export function Badge({ variant, className, ...rest }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...rest} />;
}
