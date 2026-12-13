import { CircleAlert } from 'lucide-react';
import type { InputHTMLAttributes, Ref } from 'react';
import { useId } from 'react';
import { cn } from '../lib/cn';

export type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> & {
  /** Required label. Screen readers read it even when it is hidden. */
  label: string;
  hideLabel?: boolean;
  /** Hint below the field. */
  hint?: string;
  /** Error message: what happened and what to do. */
  error?: string;
  /** Monospace font, for API keys, file names, and numbers. */
  mono?: boolean;
  ref?: Ref<HTMLInputElement>;
};

export function Input({
  label,
  hideLabel,
  hint,
  error,
  mono,
  className,
  id,
  ref,
  ...rest
}: InputProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const describedBy = [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(' ');

  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <label htmlFor={inputId} className={cn('text-label text-ink', hideLabel && 'sr-only')}>
        {label}
      </label>
      <input
        ref={ref}
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className={cn(
          'min-h-12 w-full rounded-md border bg-surface-000 px-3.5 text-ink placeholder:text-ink-muted',
          'disabled:cursor-not-allowed disabled:bg-surface-200 disabled:text-ink-muted',
          mono ? 'font-mono text-[14px]' : 'font-sans text-small',
          error ? 'border-2 border-danger' : 'border-line-strong',
        )}
        {...rest}
      />
      {error ? (
        <p id={errorId} className="m-0 flex items-start gap-1.5 text-[13px] leading-5 text-danger">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 flex-none" />
          {error}
        </p>
      ) : null}
      {hint ? (
        <p id={hintId} className="m-0 text-[13px] leading-5 text-ink-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
