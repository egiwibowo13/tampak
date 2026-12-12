import { cva, type VariantProps } from 'class-variance-authority';
import type { ElementType, HTMLAttributes } from 'react';
import { cn } from '../lib/cn';

const cardVariants = cva('rounded-lg', {
  variants: {
    tone: {
      light: 'border border-line bg-surface-000 text-ink',
      night: 'bg-night text-on-night',
    },
    padding: {
      none: '',
      md: 'px-6 py-5',
      lg: 'p-6',
    },
  },
  defaultVariants: { tone: 'light', padding: 'md' },
});

export type CardProps = HTMLAttributes<HTMLElement> &
  VariantProps<typeof cardVariants> & { as?: ElementType };

export function Card({ tone, padding, as: Tag = 'div', className, ...rest }: CardProps) {
  return <Tag className={cn(cardVariants({ tone, padding }), className)} {...rest} />;
}

export function CardTitle({
  as: Tag = 'h2',
  className,
  ...rest
}: HTMLAttributes<HTMLHeadingElement> & { as?: 'h1' | 'h2' | 'h3' }) {
  return <Tag className={cn('m-0 text-title text-ink', className)} {...rest} />;
}
