/** Assertions for tests, so that no dependency is needed. */

export function assertEquals(actual: unknown, expected: unknown, note = ''): void {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) throw new Error(`${note} got ${a}, expected ${b}`);
}

export function assertThrows(fn: () => unknown, snippet: string): void {
  try {
    fn();
  } catch (e) {
    if (e instanceof Error && e.message.includes(snippet)) return;
    throw e;
  }
  throw new Error('should have failed');
}

export async function assertRejects<E extends Error>(
  fn: () => Promise<unknown>,
  // biome-ignore lint/suspicious/noExplicitAny: error classes have varied constructors
  kind: new (...args: any[]) => E,
): Promise<E> {
  try {
    await fn();
  } catch (e) {
    if (e instanceof kind) return e;
    throw e;
  }
  throw new Error('should have failed');
}
