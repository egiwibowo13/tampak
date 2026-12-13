import { Check } from 'lucide-react';
import { Switch } from 'radix-ui';
import type { ReactNode } from 'react';
import { useId } from 'react';
import { cn } from '../lib/cn';

export type ToggleProps = {
  label: ReactNode;
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  disabled?: boolean;
  name?: string;
  id?: string;
  className?: string;
};

export function Toggle({ label, id, className, ...rest }: ToggleProps) {
  const autoId = useId();
  const toggleId = id ?? autoId;
  return (
    <div className={cn('flex min-h-11 items-center gap-3', className)}>
      <Switch.Root
        id={toggleId}
        className="relative inline-flex h-6 w-11 flex-none cursor-pointer items-center rounded-pill border border-line-strong bg-surface-200 transition-colors data-[state=checked]:border-primary data-[state=checked]:bg-primary disabled:cursor-not-allowed disabled:opacity-60"
        {...rest}
      >
        <Switch.Thumb className="inline-flex size-4.5 translate-x-0.5 items-center justify-center rounded-full bg-surface-000 text-primary shadow-sm transition-transform data-[state=checked]:translate-x-5.5 motion-reduce:transition-none">
          <Check
            aria-hidden="true"
            className="size-3 opacity-0 [[data-state=checked]>&]:opacity-100"
            strokeWidth={3}
          />
        </Switch.Thumb>
      </Switch.Root>
      <label htmlFor={toggleId} className="cursor-pointer font-sans text-label text-ink">
        {label}
      </label>
    </div>
  );
}
