import { Check, ChevronDown } from 'lucide-react';
import { Select as RadixSelect } from 'radix-ui';
import { useId } from 'react';
import { cn } from '../lib/cn';

export type SelectOption = { value: string; label: string; disabled?: boolean };

export type SelectProps = {
  /** Label wajib. Dibaca pembaca layar walaupun disembunyikan. */
  label: string;
  sembunyikanLabel?: boolean;
  options: SelectOption[];
  value?: string;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  petunjuk?: string;
  /** Pesan galat: apa yang terjadi dan apa yang harus dilakukan. */
  galat?: string;
  /** "perhatian": tepi amber 2 px, untuk pilihan yang perlu dicek pengguna. */
  nada?: 'normal' | 'perhatian';
  disabled?: boolean;
  name?: string;
  id?: string;
  className?: string;
};

export function Select({
  label,
  sembunyikanLabel,
  options,
  value,
  onValueChange,
  placeholder = 'Pilih salah satu',
  petunjuk,
  galat,
  nada = 'normal',
  disabled,
  name,
  id,
  className,
}: SelectProps) {
  const otomatis = useId();
  const selectId = id ?? otomatis;
  const petunjukId = `${selectId}-petunjuk`;
  const galatId = `${selectId}-galat`;
  const deskripsi = [galat ? galatId : null, petunjuk ? petunjukId : null]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <label
        htmlFor={selectId}
        className={cn('text-label text-ink', sembunyikanLabel && 'sr-only')}
      >
        {label}
      </label>
      <RadixSelect.Root value={value} onValueChange={onValueChange} disabled={disabled} name={name}>
        <RadixSelect.Trigger
          id={selectId}
          aria-invalid={galat ? true : undefined}
          aria-describedby={deskripsi || undefined}
          className={cn(
            'inline-flex min-h-12 w-full cursor-pointer items-center justify-between gap-2 rounded-md bg-surface-000 px-3 font-sans text-small text-ink',
            'data-[placeholder]:text-ink-muted disabled:cursor-not-allowed disabled:bg-surface-200 disabled:text-ink-muted',
            galat
              ? 'border-2 border-danger'
              : nada === 'perhatian'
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
      {galat ? (
        <p id={galatId} className="m-0 text-[13px] leading-5 text-danger">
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
