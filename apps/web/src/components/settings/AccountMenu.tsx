import { Link } from '@tanstack/react-router';
import { ChevronDown } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { DeleteAccountDialog } from './DeleteAccountDialog';

const ITEM =
  'flex min-h-11 w-full cursor-pointer items-center rounded-md border-0 bg-transparent px-3 text-left font-sans text-label no-underline hover:bg-surface-200';

/** A plain disclosure with links and buttons, so Tab works the way it does everywhere else. */
export function AccountMenu({ email, onSignOut }: { email: string; onSignOut: () => void }) {
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const close = () => setOpen(false);

  return (
    <div ref={root} className="relative">
      <button
        ref={trigger}
        type="button"
        aria-label="Menu akun"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(!open)}
        className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-pill border border-line bg-surface-000 py-1 pr-2.5 pl-1 text-ink hover:bg-surface-200"
      >
        <span
          aria-hidden="true"
          className="inline-flex size-9 flex-none items-center justify-center rounded-pill bg-teal-soft font-bold uppercase"
        >
          {email.charAt(0)}
        </span>
        <ChevronDown aria-hidden="true" className="size-4" />
      </button>
      <div
        id={panelId}
        hidden={!open}
        className="absolute top-full right-0 z-30 mt-2 w-64 max-w-[calc(100vw-2rem)] rounded-lg border border-line bg-surface-000 p-2 shadow-md"
      >
        <p className="m-0 mb-1 border-b border-line px-3 py-2 text-small break-all text-ink-muted">
          {email}
        </p>
        <Link to="/pengaturan/ai" className={`${ITEM} text-ink`} onClick={close}>
          Pengaturan AI
        </Link>
        <Link to="/pengaturan/tentang" className={`${ITEM} text-ink`} onClick={close}>
          Tentang dan cadangan
        </Link>
        <button
          type="button"
          className={`${ITEM} text-ink`}
          onClick={() => {
            close();
            onSignOut();
          }}
        >
          Keluar
        </button>
        <button
          type="button"
          className={`${ITEM} text-danger`}
          onClick={() => {
            close();
            // The dialog gives focus back here when it closes.
            trigger.current?.focus();
            setDeleting(true);
          }}
        >
          Hapus akun
        </button>
      </div>
      {deleting ? <DeleteAccountDialog onClose={() => setDeleting(false)} /> : null}
    </div>
  );
}
