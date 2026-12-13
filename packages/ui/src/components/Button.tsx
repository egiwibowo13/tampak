import { cva, type VariantProps } from 'class-variance-authority';
import { LoaderCircle } from 'lucide-react';
import { Slot } from 'radix-ui';
import type { ButtonHTMLAttributes, MouseEvent, Ref } from 'react';
import { cn } from '../lib/cn';

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-pill font-sans font-semibold no-underline transition-colors select-none aria-disabled:cursor-not-allowed disabled:cursor-not-allowed',
  {
    variants: {
      variant: {
        primary:
          'bg-primary text-on-primary hover:bg-primary-hover hover:text-on-primary disabled:bg-surface-200 disabled:text-ink-muted',
        secondary:
          'border border-line-strong bg-transparent text-ink hover:bg-surface-200 hover:text-ink disabled:border-line disabled:text-ink-muted',
        amber:
          'bg-amber text-on-amber hover:bg-amber/85 hover:text-on-amber disabled:bg-surface-200 disabled:text-ink-muted',
        danger:
          'border border-danger bg-surface-000 text-danger hover:bg-surface-200 hover:text-danger disabled:border-line disabled:text-ink-muted',
      },
      size: {
        // 48 px: main button on a screen. 44 px: small button. Both meet the touch target size.
        md: 'min-h-12 px-6 text-body',
        sm: 'min-h-11 px-4.5 text-label',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

type ButtonBase = VariantProps<typeof buttonVariants> & {
  ref?: Ref<HTMLButtonElement>;
};

export type ButtonProps = ButtonBase &
  (
    | (ButtonHTMLAttributes<HTMLButtonElement> & {
        asChild?: false;
        /** When true: the button is busy and clicks are ignored, but it can still be focused. */
        loading?: boolean;
        /** Text read by screen readers while loading. */
        loadingText?: string;
      })
    | (Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'disabled'> & {
        /** Use the child element (for example Link) as the button. Does not support `disabled` and `loading`. */
        asChild: true;
        loading?: never;
        disabled?: never;
        loadingText?: never;
      })
  );

export function Button({
  variant,
  size,
  loading = false,
  loadingText = 'Sedang memuat',
  asChild = false,
  className,
  children,
  onClick,
  disabled,
  type = 'button',
  ref,
  ...rest
}: ButtonProps) {
  const classes = cn(buttonVariants({ variant, size }), className);

  if (asChild) {
    return (
      <Slot.Root ref={ref} className={classes} onClick={onClick} {...rest}>
        {children}
      </Slot.Root>
    );
  }

  const guard = (e: MouseEvent<HTMLButtonElement>) => {
    if (loading) {
      e.preventDefault();
      return;
    }
    onClick?.(e);
  };

  return (
    <button
      ref={ref}
      type={type}
      className={classes}
      disabled={disabled}
      aria-busy={loading || undefined}
      aria-disabled={loading || undefined}
      onClick={guard}
      {...rest}
    >
      {loading ? (
        <>
          <LoaderCircle
            aria-hidden="true"
            className="size-5 animate-spin motion-reduce:animate-none"
          />
          <span className="sr-only">{loadingText}</span>
        </>
      ) : null}
      {children}
    </button>
  );
}
