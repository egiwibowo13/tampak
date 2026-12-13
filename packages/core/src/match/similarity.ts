/** Lower case, without punctuation or extra spaces, so `Tgl. Transaksi` equals `tgl transaksi`. */
export const normalizeName = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^\p{L}\p{N}%]+/gu, ' ')
    .trim();

function jaro(a: string, b: string): number {
  if (a === b) return 1;
  if (a.length === 0 || b.length === 0) return 0;
  const reach = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1);
  const usedA = new Array<boolean>(a.length).fill(false);
  const usedB = new Array<boolean>(b.length).fill(false);
  let matches = 0;
  for (let i = 0; i < a.length; i++) {
    for (let j = Math.max(0, i - reach); j < Math.min(b.length, i + reach + 1); j++) {
      if (usedB[j] || a[i] !== b[j]) continue;
      usedA[i] = true;
      usedB[j] = true;
      matches++;
      break;
    }
  }
  if (matches === 0) return 0;
  const inB = [...b].filter((_, j) => usedB[j]);
  const moved = [...a].filter((_, i) => usedA[i]).filter((c, k) => c !== inB[k]).length;
  return (matches / a.length + matches / b.length + (matches - moved / 2) / matches) / 3;
}

/** Jaro Winkler: like Jaro, with a bonus for a shared start. */
export function jaroWinkler(a: string, b: string): number {
  const base = jaro(a, b);
  let prefix = 0;
  while (prefix < 4 && a[prefix] !== undefined && a[prefix] === b[prefix]) prefix++;
  return base + prefix * 0.1 * (1 - base);
}
