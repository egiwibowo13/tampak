import { CircleAlert } from 'lucide-react';
import type { InputHTMLAttributes, Ref } from 'react';
import { useId } from 'react';
import { cn } from '../lib/cn';

export type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> & {
  /** Label wajib. Dibaca pembaca layar walaupun disembunyikan. */
  label: string;
  sembunyikanLabel?: boolean;
  /** Petunjuk di bawah kolom. */
  petunjuk?: string;
  /** Pesan galat: apa yang terjadi dan apa yang harus dilakukan. */
  galat?: string;
  /** Huruf mono, untuk API key, nama file, dan angka. */
  mono?: boolean;
  ref?: Ref<HTMLInputElement>;
};

export function Input({
  label,
  sembunyikanLabel,
  petunjuk,
  galat,
  mono,
  className,
  id,
  ref,
  ...rest
}: InputProps) {
  const otomatis = useId();
  const inputId = id ?? otomatis;
  const petunjukId = `${inputId}-petunjuk`;
  const galatId = `${inputId}-galat`;
  const deskripsi = [galat ? galatId : null, petunjuk ? petunjukId : null]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <label htmlFor={inputId} className={cn('text-label text-ink', sembunyikanLabel && 'sr-only')}>
        {label}
      </label>
      <input
        ref={ref}
        id={inputId}
        aria-invalid={galat ? true : undefined}
        aria-describedby={deskripsi || undefined}
        className={cn(
          'min-h-12 w-full rounded-md border bg-surface-000 px-3.5 text-ink placeholder:text-ink-muted',
          'disabled:cursor-not-allowed disabled:bg-surface-200 disabled:text-ink-muted',
          mono ? 'font-mono text-[14px]' : 'font-sans text-small',
          galat ? 'border-2 border-danger' : 'border-line-strong',
        )}
        {...rest}
      />
      {galat ? (
        <p id={galatId} className="m-0 flex items-start gap-1.5 text-[13px] leading-5 text-danger">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 flex-none" />
          {galat}
        </p>
      ) : null}
      {petunjuk ? (
        <p id={petunjukId} className="m-0 text-[13px] leading-5 text-ink-muted">
          {petunjuk}
        </p>
      ) : null}
    </div>
  );
}
