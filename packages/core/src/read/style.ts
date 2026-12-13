import type { CellStyle } from '../contracts';

type NumberFormat = { style: CellStyle; elapsed: boolean };

const CURRENCY_SYMBOL = /[$€£¥]/;
const CURRENCY_NAME = /\b(rp|idr|usd|eur|sgd|myr)\b|^(rp|idr)/i;

const cache = new Map<string, NumberFormat>();

/**
 * Excel number format (for example `dd/mm/yyyy`, `0.0%`, `_("Rp"* #,##0_)`) to a cell style. Only
 * used for cells holding numbers. Unknown formats become `general`.
 */
export function readFormat(format: string | undefined | null): NumberFormat {
  if (!format || format === 'General' || format === '@') return GENERAL;
  const hit = cache.get(format);
  if (hit) return hit;
  const result = parseFormat(format);
  if (cache.size < 500) cache.set(format, result);
  return result;
}

export function styleFromFormat(format: string | undefined | null): CellStyle {
  return readFormat(format).style;
}

const GENERAL: NumberFormat = { style: 'general', elapsed: false };

function parseFormat(format: string): NumberFormat {
  const section = firstSection(format);
  const literalText: string[] = [];
  let symbolInBrackets = false;
  let elapsed = false;
  let rest = '';

  for (let i = 0; i < section.length; i++) {
    const c = section[i] as string;
    if (c === '"') {
      const close = section.indexOf('"', i + 1);
      const end = close === -1 ? section.length : close;
      literalText.push(section.slice(i + 1, end));
      i = end;
    } else if (c === '\\' || c === '_' || c === '*') {
      // The next character is literal, or a padding space.
      if (c === '\\') literalText.push(section[i + 1] ?? '');
      i++;
    } else if (c === '[') {
      const close = section.indexOf(']', i + 1);
      const end = close === -1 ? section.length : close;
      const content = section.slice(i + 1, end);
      if (content.startsWith('$')) {
        // [$Rp-421] or [$-409]. The symbol comes before the minus sign, empty if only a locale.
        const symbol = content.slice(1).split('-')[0] ?? '';
        if (symbol) {
          symbolInBrackets = true;
          literalText.push(symbol);
        }
      } else if (/^(h+|m+|s+)$/i.test(content)) {
        elapsed = true;
        rest += content[0];
      }
      i = end;
    } else {
      rest += c;
    }
  }

  const t = rest.toLowerCase();
  const hasTime = /[hs]/.test(t) || /am\/pm|a\/p/.test(t);
  const hasDate = /[dyg]/.test(t) || (t.includes('m') && !hasTime);
  if (hasDate) return { style: 'date', elapsed: false };
  if (hasTime) return { style: 'time', elapsed };
  if (t.includes('%')) return generalWith('percent');

  const hasCurrency =
    symbolInBrackets ||
    CURRENCY_SYMBOL.test(rest) ||
    literalText.some((x) => CURRENCY_NAME.test(x.trim()) || CURRENCY_SYMBOL.test(x));
  if (hasCurrency) return generalWith('currency');
  return GENERAL;
}

const generalWith = (style: CellStyle): NumberFormat => ({ style, elapsed: false });

/** The part before the first `;` that is not inside quotes or square brackets. */
function firstSection(format: string): string {
  let inQuotes = false;
  let inBrackets = false;
  for (let i = 0; i < format.length; i++) {
    const c = format[i];
    if (c === '"') inQuotes = !inQuotes;
    else if (inQuotes) continue;
    else if (c === '\\') i++;
    else if (c === '[') inBrackets = true;
    else if (c === ']') inBrackets = false;
    else if (c === ';' && !inBrackets) return format.slice(0, i);
  }
  return format;
}
