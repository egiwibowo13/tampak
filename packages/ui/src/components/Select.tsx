import { Check, ChevronDown } from 'lucide-react';
import { Select as RadixSelect } from 'radix-ui';
import { useId } from 'react';
import { cn } from '../lib/cn';

export type SelectOption = { value: string; label: string; disabled?: boolean };

export type SelectProps = {
  /** Required label. Screen readers read it even when it is hidden. */
  label: string;
  hideLabel?: boolean;
  options: SelectOption[];
  value?: string;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  hint?: string;
  /** Error message: what happened and what to do. */
  error?: string;
  /** "attention": 2 px amber border, for choices the user should check. */
  tone?: 'normal' | 'attention';
  disabled?: boolean;
  name?: string;
  id?: string;
  className?: string;
};

export function Select({
  label,
  hideLabel,
  options,
  value,
  onValueChange,
  placeholder = 'Pilih salah satu',
  hint,
  error,
  tone = 'normal',
  disabled,
  name,
  id,
  className,
}: SelectProps) {
  const autoId = useId();
  const selectId = id ?? autoId;
  const hintId = `${selectId}-hint`;
  const errorId = `${selectId}-error`;
  const describedBy = [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(' ');

  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <label htmlFor={selectId} className={cn('text-label text-ink', hideLabel && 'sr-only')}>
        {label}
      </label>
      <RadixSelect.Root value={value} onValueChange={onValueChange} disabled={disabled} name={name}>
        <RadixSelect.Trigger
          id={selectId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          className={cn(
            'inline-flex min-h-12 w-full cursor-pointer items-center justify-between gap-2 rounded-md bg-surface-000 px-3 font-sans text-small text-ink',
            'data-[placeholder]:text-ink-muted disabled:cursor-not-allowed disabled:bg-surface-200 disabled:text-ink-muted',
            error
              ? 'border-2 border-danger'
              : tone === 'attention'
                ? 'border-2 border-focus'
                : 'border border-line-strong',
          )}
        >
          <RadixSelect.Value placeholder={placeholder} />
          <RadixSelect.Icon>
            <ChevronDown aria-hidden="true" className="size-4 flex-none" />
          </RadixSelect.Icon>
        </RadixSelect.Trigger>
        <RadixSelect.Portal>
          <RadixSelect.Content
            position="popper"
            sideOffset={4}
            className="z-50 max-h-72 min-w-(--radix-select-trigger-width) overflow-hidden rounded-md border border-line bg-surface-000 shadow-md"
          >
            <RadixSelect.Viewport className="p-1">
              {options.map((o) => (
                <RadixSelect.Item
                  key={o.value}
                  value={o.value}
                  disabled={o.disabled}
                  className="relative flex min-h-11 cursor-pointer items-center rounded-sm py-2 pr-3 pl-8 font-sans text-small text-ink outline-none select-none data-[disabled]:cursor-not-allowed data-[disabled]:text-ink-muted data-[highlighted]:bg-surface-200"
                >
                  <RadixSelect.ItemIndicator className="absolute left-2 inline-flex">
                    <Check aria-hidden="true" className="size-4" />
                  </RadixSelect.ItemIndicator>
                  <RadixSelect.ItemText>{o.label}</RadixSelect.ItemText>
                </RadixSelect.Item>
              ))}
            </RadixSelect.Viewport>
          </RadixSelect.Content>
        </RadixSelect.Portal>
      </RadixSelect.Root>
      {error ? (
        <p id={errorId} className="m-0 text-[13px] leading-5 text-danger">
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
