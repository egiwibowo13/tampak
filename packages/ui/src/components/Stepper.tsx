import { Check } from 'lucide-react';
import { cn } from '../lib/cn';

export type StepperProps = {
  steps: string[];
  /** Index of the current step, starting from 0. */
  current: number;
  className?: string;
};

export function Stepper({ steps, current, className }: StepperProps) {
  return (
    <ol
      aria-label="Langkah"
      className={cn(
        'm-0 flex list-none flex-wrap items-center gap-2 p-0 font-sans text-label',
        className,
      )}
    >
      {steps.map((name, i) => {
        const done = i < current;
        const now = i === current;
        return (
          <li key={name} className="contents">
            {i > 0 ? (
              <span aria-hidden="true" className="hidden h-px w-8 bg-line-strong sm:block" />
            ) : null}
            <span
              aria-current={now ? 'step' : undefined}
              className={cn('flex items-center gap-2', !done && !now && 'text-ink-muted')}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'inline-flex size-7 items-center justify-center rounded-full text-[13px]',
                  done && 'bg-teal text-surface-000',
                  now && 'bg-amber text-on-amber',
                  !done && !now && 'bg-surface-200',
                )}
              >
                {done ? <Check className="size-4" strokeWidth={2.5} /> : i + 1}
              </span>
              {name}
              <span className="sr-only">
                {done ? ', selesai' : now ? ', langkah sekarang' : ', belum'}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
