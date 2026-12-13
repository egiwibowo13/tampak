import type { HTMLAttributes, TdHTMLAttributes, ThHTMLAttributes } from 'react';
import { cn } from '../lib/cn';

export type TableProps = HTMLAttributes<HTMLTableElement> & {
  /** Table name for screen readers. Required because the wrapper can be scrolled with the keyboard. */
  label: string;
  /** Minimum table width. Below this the wrapper scrolls, and the page does not shift. */
  minWidth?: number;
};

export function Table({ label, minWidth = 480, className, style, ...rest }: TableProps) {
  return (
    // biome-ignore lint/a11y/noNoninteractiveTabindex: the scrolling wrapper must be focusable so it can be scrolled with the keyboard
    <section aria-label={label} tabIndex={0} className="max-w-full overflow-x-auto">
      <table
        className={cn('w-full border-collapse text-left font-sans text-small', className)}
        style={{ minWidth, ...style }}
        {...rest}
      />
    </section>
  );
}

export function TableHead({ className, ...rest }: HTMLAttributes<HTMLTableSectionElement>) {
  return <thead className={cn('bg-surface-200', className)} {...rest} />;
}

export function TableBody({ className, ...rest }: HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className={className} {...rest} />;
}

export function TableRow({
  attention,
  className,
  ...rest
}: HTMLAttributes<HTMLTableRowElement> & { attention?: boolean }) {
  return (
    <tr
      className={cn(
        'border-t border-line first:border-t-0',
        attention && 'bg-amber-soft/40',
        className,
      )}
      {...rest}
    />
  );
}

export function TableHeaderCell({
  align,
  className,
  scope = 'col',
  ...rest
}: ThHTMLAttributes<HTMLTableCellElement> & { align?: 'left' | 'right' }) {
  return (
    <th
      scope={scope}
      className={cn('px-6 py-2.5 text-label', align === 'right' && 'text-right', className)}
      {...rest}
    />
  );
}

export function TableCell({
  align,
  mono,
  className,
  ...rest
}: TdHTMLAttributes<HTMLTableCellElement> & { align?: 'left' | 'right'; mono?: boolean }) {
  return (
    <td
      className={cn(
        'px-6 py-3',
        align === 'right' && 'text-right',
        mono && 'font-mono text-mono',
        className,
      )}
      {...rest}
    />
  );
}
