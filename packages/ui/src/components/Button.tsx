import { cva, type VariantProps } from 'class-variance-authority';
import { LoaderCircle } from 'lucide-react';
import { Slot } from 'radix-ui';
import type { ButtonHTMLAttributes, MouseEvent, Ref } from 'react';
import { cn } from '../lib/cn';

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-pill font-sans font-semibold no-underline transition-colors select-none aria-disabled:cursor-not-allowed disabled:cursor-not-allowed',
  {
    variants: {
      varian: {
        utama:
          'bg-primary text-on-primary hover:bg-primary-hover hover:text-on-primary disabled:bg-surface-200 disabled:text-ink-muted',
        sekunder:
          'border border-line-strong bg-transparent text-ink hover:bg-surface-200 hover:text-ink disabled:border-line disabled:text-ink-muted',
        amber:
          'bg-amber text-on-amber hover:bg-amber/85 hover:text-on-amber disabled:bg-surface-200 disabled:text-ink-muted',
        bahaya:
          'border border-danger bg-surface-000 text-danger hover:bg-surface-200 hover:text-danger disabled:border-line disabled:text-ink-muted',
      },
      ukuran: {
        // 48 px: tombol utama di layar. 44 px: tombol kecil. Keduanya memenuhi target sentuh.
        md: 'min-h-12 px-6 text-body',
        sm: 'min-h-11 px-4.5 text-label',
      },
    },
    defaultVariants: { varian: 'utama', ukuran: 'md' },
  },
);

type ButtonDasar = VariantProps<typeof buttonVariants> & {
  ref?: Ref<HTMLButtonElement>;
};

export type ButtonProps = ButtonDasar &
  (
    | (ButtonHTMLAttributes<HTMLButtonElement> & {
        asChild?: false;
        /** Saat true: tombol sibuk dan klik diabaikan, tapi tetap bisa difokus. */
        memuat?: boolean;
        /** Teks yang dibaca pembaca layar saat memuat. */
        teksMemuat?: string;
      })
    | (Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'disabled'> & {
        /** Pakai elemen anak (misalnya Link) sebagai tombol. Tidak mendukung `disabled` dan `memuat`. */
        asChild: true;
        memuat?: never;
        disabled?: never;
        teksMemuat?: never;
      })
  );

export function Button({
  varian,
  ukuran,
  memuat = false,
  teksMemuat = 'Sedang memuat',
  asChild = false,
  className,
  children,
  onClick,
  disabled,
  type = 'button',
  ref,
  ...rest
}: ButtonProps) {
  const kelas = cn(buttonVariants({ varian, ukuran }), className);

  if (asChild) {
    return (
      <Slot.Root ref={ref} className={kelas} onClick={onClick} {...rest}>
        {children}
      </Slot.Root>
    );
  }

  const tahan = (e: MouseEvent<HTMLButtonElement>) => {
    if (memuat) {
      e.preventDefault();
      return;
    }
    onClick?.(e);
  };

  return (
    <button
      ref={ref}
      type={type}
      className={kelas}
      disabled={disabled}
      aria-busy={memuat || undefined}
      aria-disabled={memuat || undefined}
      onClick={tahan}
      {...rest}
    >
      {memuat ? (
        <>
          <LoaderCircle
            aria-hidden="true"
            className="size-5 animate-spin motion-reduce:animate-none"
          />
          <span className="sr-only">{teksMemuat}</span>
        </>
      ) : null}
      {children}
    </button>
  );
}
