import { Check } from 'lucide-react';
import { Checkbox as RadixCheckbox } from 'radix-ui';
import type { ReactNode } from 'react';
import { useId } from 'react';
import { cn } from '../lib/cn';

export type CheckboxProps = {
  label: ReactNode;
  checked?: boolean | 'indeterminate';
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  disabled?: boolean;
  name?: string;
  id?: string;
  className?: string;
};

export function Checkbox({ label, id, className, onCheckedChange, ...rest }: CheckboxProps) {
  const autoId = useId();
  const checkboxId = id ?? autoId;
  return (
    <div className={cn('flex min-h-11 items-center gap-3', className)}>
      <RadixCheckbox.Root
        id={checkboxId}
        onCheckedChange={(c) => onCheckedChange?.(c === true)}
        className="inline-flex size-5 flex-none cursor-pointer items-center justify-center rounded-sm border border-line-strong bg-surface-000 text-on-primary data-[state=checked]:border-primary data-[state=checked]:bg-primary disabled:cursor-not-allowed disabled:opacity-60"
        {...rest}
      >
        <RadixCheckbox.Indicator>
          <Check aria-hidden="true" className="size-3.5" strokeWidth={3} />
        </RadixCheckbox.Indicator>
      </RadixCheckbox.Root>
      <label htmlFor={checkboxId} className="cursor-pointer font-sans text-label text-ink">
        {label}
      </label>
    </div>
  );
}
