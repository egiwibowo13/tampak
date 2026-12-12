import { Check, CircleAlert, Info, X } from 'lucide-react';
import { Toast as RadixToast } from 'radix-ui';
import { createContext, type ReactNode, useCallback, useContext, useMemo, useState } from 'react';
import { cn } from '../lib/cn';

export type ToastNada = 'info' | 'sukses' | 'galat';

export type ToastInput = {
  judul: string;
  deskripsi?: string;
  nada?: ToastNada;
};

type ToastItem = ToastInput & { id: number };

const IKON = { info: Info, sukses: Check, galat: CircleAlert } as const;
const WARNA: Record<ToastNada, string> = {
  info: 'text-teal',
  sukses: 'text-success',
  galat: 'text-danger',
};

const ToastContext = createContext<((t: ToastInput) => void) | null>(null);

/** Panggil `const tampilkan = useToast()` lalu `tampilkan({ judul: 'Tersimpan' })`. */
export function useToast() {
  const fn = useContext(ToastContext);
  if (!fn) throw new Error('useToast harus dipakai di dalam ToastProvider');
  return fn;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [daftar, setDaftar] = useState<ToastItem[]>([]);

  const tampilkan = useCallback((t: ToastInput) => {
    setDaftar((lama) => [...lama, { ...t, id: Date.now() + Math.random() }]);
  }, []);

  const nilai = useMemo(() => tampilkan, [tampilkan]);

  return (
    <ToastContext.Provider value={nilai}>
      <RadixToast.Provider swipeDirection="right" label="Pemberitahuan" duration={6000}>
        {children}
        {daftar.map((t) => {
          const nada = t.nada ?? 'info';
          const Ikon = IKON[nada];
          return (
            <RadixToast.Root
              key={t.id}
              // Galat tetap dibacakan segera, yang lain menunggu pembaca layar selesai.
              type={nada === 'galat' ? 'foreground' : 'background'}
              onOpenChange={(buka) => {
                if (!buka) setDaftar((lama) => lama.filter((x) => x.id !== t.id));
              }}
              className="flex items-start gap-3 rounded-lg border border-line bg-surface-000 p-4 shadow-md"
            >
              <Ikon aria-hidden="true" className={cn('mt-0.5 size-5 flex-none', WARNA[nada])} />
              <div className="min-w-0 flex-1">
                <RadixToast.Title className="text-label text-ink">{t.judul}</RadixToast.Title>
                {t.deskripsi ? (
                  <RadixToast.Description className="m-0 text-small text-ink-muted">
                    {t.deskripsi}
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
