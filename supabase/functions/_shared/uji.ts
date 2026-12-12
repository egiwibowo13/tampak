/** Pembanding untuk tes, supaya tidak menambah dependensi. */

export function assertEquals(didapat: unknown, diharapkan: unknown, ket = ''): void {
  const a = JSON.stringify(didapat);
  const b = JSON.stringify(diharapkan);
  if (a !== b) throw new Error(`${ket} didapat ${a}, diharapkan ${b}`);
}

export function assertThrows(fn: () => unknown, potongan: string): void {
  try {
    fn();
  } catch (e) {
    if (e instanceof Error && e.message.includes(potongan)) return;
    throw e;
  }
  throw new Error('seharusnya gagal');
}

export async function assertRejects<E extends Error>(
  fn: () => Promise<unknown>,
  // biome-ignore lint/suspicious/noExplicitAny: kelas galat punya konstruktor yang beragam
  jenis: new (...args: any[]) => E,
): Promise<E> {
  try {
    await fn();
  } catch (e) {
    if (e instanceof jenis) return e;
    throw e;
  }
  throw new Error('seharusnya gagal');
}
