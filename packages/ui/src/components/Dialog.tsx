import { X } from 'lucide-react';
import { Dialog as RadixDialog } from 'radix-ui';
import { type ReactNode, useLayoutEffect, useRef } from 'react';
import { cn } from '../lib/cn';

export type DialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  judul: string;
  deskripsi?: string;
  children?: ReactNode;
  /** Tombol aksi di bawah, biasanya satu utama dan satu sekunder. */
  aksi?: ReactNode;
  className?: string;
};

/**
 * Dialog modal. Fokus dikurung di dalam dialog dan dikembalikan ke elemen yang membukanya saat
 * ditutup. Esc dan tombol Tutup menutup dialog.
 */
export function Dialog({
  open,
  onOpenChange,
  judul,
  deskripsi,
  children,
  aksi,
  className,
}: DialogProps) {
  // Dialog dikendalikan dari luar tanpa Trigger Radix, jadi kita sendiri yang mengingat
  // elemen yang membukanya dan memfokuskannya lagi saat dialog menutup.
  const pembuka = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (open && document.activeElement instanceof HTMLElement) {
      pembuka.current = document.activeElement;
    }
  }, [open]);

  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-40 bg-night/60" />
        <RadixDialog.Content
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            pembuka.current?.focus();
          }}
          {...(deskripsi ? {} : { 'aria-describedby': undefined })}
          className={cn(
            'fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-lg border border-line bg-surface-000 p-6 text-ink shadow-md',
            className,
          )}
        >
          <div className="flex items-start justify-between gap-4">
            <RadixDialog.Title className="m-0 text-title text-ink">{judul}</RadixDialog.Title>
            <RadixDialog.Close
              aria-label="Tutup"
              className="-m-2 inline-flex size-11 flex-none cursor-pointer items-center justify-center rounded-pill border-0 bg-transparent text-ink hover:bg-surface-200"
            >
              <X aria-hidden="true" className="size-5" />
            </RadixDialog.Close>
          </div>
          {deskripsi ? (
            <RadixDialog.Description className="m-0 text-small text-ink-muted">
              {deskripsi}
            </RadixDialog.Description>
          ) : null}
          {children}
          {aksi ? <div className="flex flex-wrap justify-end gap-2">{aksi}</div> : null}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
