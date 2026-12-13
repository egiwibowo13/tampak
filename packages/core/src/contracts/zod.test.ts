import { expect, it, vi } from 'vitest';

it('loads and validates without new Function, so it passes CSP', async () => {
  const original = globalThis.Function;
  const spy = vi.fn();
  globalThis.Function = new Proxy(original, {
    construct(target, args) {
      spy();
      return Reflect.construct(target, args);
    },
  });
  try {
    vi.resetModules();
    const { errorBodySchema } = await import('./index.ts');
    expect(errorBodySchema.safeParse({ code: 'network', message: 'x' }).success).toBe(true);
    expect(spy).not.toHaveBeenCalled();
  } finally {
    globalThis.Function = original;
  }
});
