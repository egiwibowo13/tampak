import { Check, CircleAlert, Info, X } from 'lucide-react';
import { Toast as RadixToast } from 'radix-ui';
import { createContext, type ReactNode, useCallback, useContext, useMemo, useState } from 'react';
import { cn } from '../lib/cn';

export type ToastTone = 'info' | 'success' | 'error';

export type ToastInput = {
  title: string;
  description?: string;
  tone?: ToastTone;
};

type ToastItem = ToastInput & { id: number };

const ICONS = { info: Info, success: Check, error: CircleAlert } as const;
const COLORS: Record<ToastTone, string> = {
  info: 'text-teal',
  success: 'text-success',
  error: 'text-danger',
};

const ToastContext = createContext<((t: ToastInput) => void) | null>(null);

/** Call `const show = useToast()` and then `show({ title: 'Saved' })`. */
export function useToast() {
  const fn = useContext(ToastContext);
  if (!fn) throw new Error('useToast must be used inside ToastProvider');
  return fn;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const show = useCallback((t: ToastInput) => {
    setItems((old) => [...old, { ...t, id: Date.now() + Math.random() }]);
  }, []);

  const value = useMemo(() => show, [show]);

  return (
    <ToastContext.Provider value={value}>
      <RadixToast.Provider swipeDirection="right" label="Pemberitahuan" duration={6000}>
        {children}
        {items.map((t) => {
          const tone = t.tone ?? 'info';
          const Icon = ICONS[tone];
          return (
            <RadixToast.Root
              key={t.id}
              // Errors are read out right away, the others wait until the screen reader finishes.
              type={tone === 'error' ? 'foreground' : 'background'}
              onOpenChange={(open) => {
                if (!open) setItems((old) => old.filter((x) => x.id !== t.id));
              }}
              className="flex items-start gap-3 rounded-lg border border-line bg-surface-000 p-4 shadow-md"
            >
              <Icon aria-hidden="true" className={cn('mt-0.5 size-5 flex-none', COLORS[tone])} />
              <div className="min-w-0 flex-1">
                <RadixToast.Title className="text-label text-ink">{t.title}</RadixToast.Title>
                {t.description ? (
                  <RadixToast.Description className="m-0 text-small text-ink-muted">
                    {t.description}
                  </RadixToast.Description>
                ) : null}
              </div>
              <RadixToast.Close
                aria-label="Tutup pemberitahuan"
                className="-m-2 inline-flex size-11 flex-none cursor-pointer items-center justify-center rounded-pill border-0 bg-transparent text-ink hover:bg-surface-200"
              >
                <X aria-hidden="true" className="size-4" />
              </RadixToast.Close>
            </RadixToast.Root>
          );
        })}
        <RadixToast.Viewport className="fixed right-0 bottom-0 z-50 m-0 flex w-full max-w-sm list-none flex-col gap-2 p-4 outline-none" />
      </RadixToast.Provider>
    </ToastContext.Provider>
  );
}
