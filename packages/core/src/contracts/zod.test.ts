import { expect, it, vi } from 'vitest';

it('memuat kontrak dan memvalidasi tanpa new Function, supaya lolos CSP', async () => {
  const asli = globalThis.Function;
  const mata = vi.fn();
  globalThis.Function = new Proxy(asli, {
    construct(target, args) {
      mata();
      return Reflect.construct(target, args);
    },
  });
  try {
    vi.resetModules();
    const { skemaGalat } = await import('./index');
    expect(skemaGalat.safeParse({ kode: 'jaringan', pesan: 'x' }).success).toBe(true);
    expect(mata).not.toHaveBeenCalled();
  } finally {
    globalThis.Function = asli;
  }
});
