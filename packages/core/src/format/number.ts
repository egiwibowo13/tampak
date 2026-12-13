/** Text shown for an empty value (null, NaN, infinite). */
export const EMPTY_TEXT = 'Belum ada data';

const isEmpty = (n: number | null | undefined): n is null | undefined =>
  n === null || n === undefined || !Number.isFinite(n);

/**
 * Plain number in Indonesian style: dot for thousands, comma for decimals. Does not use Intl or the
 * machine locale. By default it shows at most 2 decimals without trailing zeros (`12,5`, `0,3`).
 * A non-zero value that rounds to 0 by default is shown up to its first significant digit (0,004).
 * If `maxDecimals` is set, the number is rounded to exactly that many. Ties round away from zero,
 * and a result that rounds to zero gets no minus sign.
 */
export function formatNumber(
  n: number | null | undefined,
  options: { maxDecimals?: number; minDecimals?: number } = {},
): string {
  if (isEmpty(n)) return EMPTY_TEXT;
  let max = options.maxDecimals ?? 2;
  if (options.maxDecimals === undefined && n !== 0 && Math.abs(n) < 0.005) {
    max = Math.min(10, -Math.floor(Math.log10(Math.abs(n))));
  }
  const { text, negative } = compose(n, max, options.minDecimals ?? 0);
  return negative ? `-${text}` : text;
}

/** Fraction to percent: 0.945 becomes `94,5%`. */
export function formatPercent(fraction: number | null | undefined, maxDecimals = 1): string {
  if (isEmpty(fraction)) return EMPTY_TEXT;
  const { text, negative } = compose(fraction * 100, maxDecimals, 0);
  return `${negative ? '-' : ''}${text}%`;
}

/** `Rp 1.500.000`, negative `-Rp 1.500.000`. Rupiah is rounded to whole units. */
export function formatRupiah(n: number | null | undefined): string {
  if (isEmpty(n)) return EMPTY_TEXT;
  const { text, negative } = compose(n, 0, 0);
  return `${negative ? '-' : ''}Rp ${text}`;
}

const UNITS = [
  { divisor: 1, suffix: '' },
  { divisor: 1e3, suffix: ' rb' },
  { divisor: 1e6, suffix: ' jt' },
  { divisor: 1e9, suffix: ' M' },
  { divisor: 1e12, suffix: ' T' },
] as const;

/**
 * Short rupiah with three significant digits: `Rp 84,2 jt`, `Rp 2,48 M`, `Rp 950`. If rounding
 * reaches 1.000 of a unit, it moves to the next unit (999.950 rb becomes `Rp 1 jt`).
 */
export function formatRupiahShort(n: number | null | undefined): string {
  if (isEmpty(n)) return EMPTY_TEXT;
  const abs = Math.abs(n);
  let i = 0;
  while (i < UNITS.length - 1 && abs >= (UNITS[i + 1]?.divisor ?? Number.POSITIVE_INFINITY)) i++;

  for (;;) {
    const unit = UNITS[i] as (typeof UNITS)[number];
    const scaled = abs / unit.divisor;
    const decimals = i === 0 || scaled >= 100 ? 0 : scaled >= 10 ? 1 : 2;
    const { text, negative, zero } = compose(n < 0 ? -scaled : scaled, decimals, 0);
    const rounded = Number(text.replaceAll('.', '').replace(',', '.'));
    if (rounded >= 1000 && i < UNITS.length - 1) {
      i++;
      continue;
    }
    return `${negative && !zero ? '-' : ''}Rp ${text}${unit.suffix}`;
  }
}

/** File size: `10 MB`, `1,5 MB`, `512 KB`. Units of 1024, the same as `LIMITS.fileSize`. */
export function formatFileSize(bytes: number | null | undefined): string {
  if (isEmpty(bytes)) return EMPTY_TEXT;
  const abs = Math.abs(bytes);
  if (abs < 1024) return `${formatNumber(abs, { maxDecimals: 0 })} B`;
  if (abs < 1024 * 1024) return `${formatNumber(abs / 1024, { maxDecimals: 1 })} KB`;
  if (abs < 1024 ** 3) return `${formatNumber(abs / 1024 ** 2, { maxDecimals: 1 })} MB`;
  return `${formatNumber(abs / 1024 ** 3, { maxDecimals: 1 })} GB`;
}

function compose(n: number, max: number, min: number) {
  const abs = Math.abs(n);
  const p = 10 ** max;
  // The small margin keeps 1.005 and similar values from dropping because of binary representation.
  const rounded = Math.round(abs * p * (1 + Number.EPSILON)) / p;
  const [front = '0', back = ''] = rounded.toFixed(max).split('.');
  let fraction = back;
  while (fraction.length > min && fraction.endsWith('0')) fraction = fraction.slice(0, -1);
  const thousands = front.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const zero = rounded === 0;
  return {
    text: fraction ? `${thousands},${fraction}` : thousands,
    negative: n < 0 && !zero,
    zero,
  };
}
