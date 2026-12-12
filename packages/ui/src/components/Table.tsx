import type { HTMLAttributes, TdHTMLAttributes, ThHTMLAttributes } from 'react';
import { cn } from '../lib/cn';

export type TableProps = HTMLAttributes<HTMLTableElement> & {
  /** Nama tabel untuk pembaca layar. Wajib karena wadahnya bisa digulir dengan keyboard. */
  label: string;
  /** Lebar minimal tabel. Di bawah ini wadah menggulir, halaman tidak ikut bergeser. */
  lebarMin?: number;
};

export function Table({ label, lebarMin = 480, className, style, ...rest }: TableProps) {
  return (
    // biome-ignore lint/a11y/noNoninteractiveTabindex: wadah yang menggulir harus bisa difokus agar bisa digulir dengan keyboard
    <section aria-label={label} tabIndex={0} className="max-w-full overflow-x-auto">
      <table
        className={cn('w-full border-collapse text-left font-sans text-small', className)}
        style={{ minWidth: lebarMin, ...style }}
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
  perhatian,
  className,
  ...rest
}: HTMLAttributes<HTMLTableRowElement> & { perhatian?: boolean }) {
  return (
    <tr
      className={cn(
        'border-t border-line first:border-t-0',
        perhatian && 'bg-amber-soft/40',
        className,
      )}
      {...rest}
    />
  );
}

export function TableHeaderCell({
  rata,
  className,
  scope = 'col',
  ...rest
}: ThHTMLAttributes<HTMLTableCellElement> & { rata?: 'kiri' | 'kanan' }) {
  return (
    <th
      scope={scope}
      className={cn('px-6 py-2.5 text-label', rata === 'kanan' && 'text-right', className)}
      {...rest}
    />
  );
}

export function TableCell({
  rata,
  mono,
  className,
  ...rest
}: TdHTMLAttributes<HTMLTableCellElement> & { rata?: 'kiri' | 'kanan'; mono?: boolean }) {
  return (
    <td
      className={cn(
        'px-6 py-3',
        rata === 'kanan' && 'text-right',
        mono && 'font-mono text-mono',
        className,
      )}
      {...rest}
    />
  );
}
