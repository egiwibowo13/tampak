import { cva, type VariantProps } from 'class-variance-authority';
import type { ElementType, HTMLAttributes } from 'react';
import { cn } from '../lib/cn';

const cardVariants = cva('rounded-lg', {
  variants: {
    nada: {
      terang: 'border border-line bg-surface-000 text-ink',
      malam: 'bg-night text-on-night',
    },
    isi: {
      tanpa: '',
      md: 'px-6 py-5',
      lg: 'p-6',
    },
  },
  defaultVariants: { nada: 'terang', isi: 'md' },
});

export type CardProps = HTMLAttributes<HTMLElement> &
  VariantProps<typeof cardVariants> & { as?: ElementType };

export function Card({ nada, isi, as: Tag = 'div', className, ...rest }: CardProps) {
  return <Tag className={cn(cardVariants({ nada, isi }), className)} {...rest} />;
}

export function CardTitle({
  as: Tag = 'h2',
  className,
  ...rest
}: HTMLAttributes<HTMLHeadingElement> & { as?: 'h1' | 'h2' | 'h3' }) {
  return <Tag className={cn('m-0 text-title text-ink', className)} {...rest} />;
}
