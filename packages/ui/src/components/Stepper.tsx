import { Check } from 'lucide-react';
import { cn } from '../lib/cn';

export type StepperProps = {
  langkah: string[];
  /** Indeks langkah aktif, mulai dari 0. */
  aktif: number;
  className?: string;
};

export function Stepper({ langkah, aktif, className }: StepperProps) {
  return (
    <ol
      aria-label="Langkah"
      className={cn(
        'm-0 flex list-none flex-wrap items-center gap-2 p-0 font-sans text-label',
        className,
      )}
    >
      {langkah.map((nama, i) => {
        const selesai = i < aktif;
        const sekarang = i === aktif;
        return (
          <li key={nama} className="contents">
            {i > 0 ? (
              <span aria-hidden="true" className="hidden h-px w-8 bg-line-strong sm:block" />
            ) : null}
            <span
              aria-current={sekarang ? 'step' : undefined}
              className={cn('flex items-center gap-2', !selesai && !sekarang && 'text-ink-muted')}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'inline-flex size-7 items-center justify-center rounded-full text-[13px]',
                  selesai && 'bg-teal text-surface-000',
                  sekarang && 'bg-amber text-on-amber',
                  !selesai && !sekarang && 'bg-surface-200',
                )}
              >
                {selesai ? <Check className="size-4" strokeWidth={2.5} /> : i + 1}
              </span>
              {nama}
              <span className="sr-only">
                {selesai ? ', selesai' : sekarang ? ', langkah sekarang' : ', belum'}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
