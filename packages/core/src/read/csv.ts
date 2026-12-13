export type Delimiter = ';' | ',' | '\t';

const CANDIDATES: readonly Delimiter[] = [';', ',', '\t'];

export type CsvResult = { delimiter: Delimiter; rows: string[][] };

/**
 * CSV text to rows and cells, all as raw text. No number or date is parsed, so "0812..." and
 * "05/11/2026" stay exactly as written.
 */
export function parseCsv(text: string): CsvResult {
  let body = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  let delimiter: Delimiter | null = null;

  // Excel sometimes writes "sep=;" on the first line.
  const sep = /^sep=([;,\t])\r?\n/i.exec(body);
  if (sep) {
    delimiter = sep[1] as Delimiter;
    body = body.slice(sep[0].length);
  }
  delimiter ??= guessDelimiter(body);
  return { delimiter, rows: parseRecords(body, delimiter, Number.POSITIVE_INFINITY) };
}

/**
 * The most consistent delimiter: many rows with the same number of columns (more than one). A
 * decimal comma in a `;` file does not win, because its count changes from row to row.
 */
export function guessDelimiter(text: string): Delimiter {
  const sample = sampleOf(text);
  let best: Delimiter = ',';
  let bestScore = 0;
  let bestColumns = 0;
  for (const candidate of CANDIDATES) {
    const records = parseRecords(sample, candidate, 200);
    const counts = new Map<number, number>();
    for (const r of records)
      if (r.length > 1) counts.set(r.length, (counts.get(r.length) ?? 0) + 1);
    let mode = 0;
    let score = 0;
    for (const [columns, count] of counts) {
      if (count > score || (count === score && columns > mode)) {
        score = count;
        mode = columns;
      }
    }
    if (score > bestScore || (score === bestScore && score > 0 && mode > bestColumns)) {
      best = candidate;
      bestScore = score;
      bestColumns = mode;
    }
  }
  return best;
}

/** Start of the text for guessing, cut at a line break so that quotes are not split. */
function sampleOf(text: string): string {
  if (text.length <= 200_000) return text;
  const cut = text.lastIndexOf('\n', 200_000);
  return text.slice(0, cut > 0 ? cut : 200_000);
}

function parseRecords(text: string, delimiter: string, max: number): string[][] {
  const result: string[][] = [];
  const n = text.length;
  let i = 0;
  let row: string[] = [];

  while (i < n && result.length < max) {
    // Start of a cell.
    let value: string;
    if (text[i] === '"') {
      let j = i + 1;
      let buf = '';
      for (;;) {
        const k = text.indexOf('"', j);
        if (k === -1) {
          buf += text.slice(j);
          j = n;
          break;
        }
        buf += text.slice(j, k);
        if (text[k + 1] === '"') {
          buf += '"';
          j = k + 2;
        } else {
          j = k + 1;
          break;
        }
      }
      // Any characters after the closing quote, up to the delimiter or end of line, belong to this cell.
      let k = j;
      while (k < n && text[k] !== delimiter && text[k] !== '\n' && text[k] !== '\r') k++;
      value = buf + text.slice(j, k);
      i = k;
    } else {
      let k = i;
      while (k < n && text[k] !== delimiter && text[k] !== '\n' && text[k] !== '\r') k++;
      value = text.slice(i, k);
      i = k;
    }
    row.push(value);

    const c = text[i];
    if (c === delimiter) {
      i++;
      if (i >= n) row.push('');
    } else {
      if (c === '\r' && text[i + 1] === '\n') i += 2;
      else i++;
      result.push(row);
      row = [];
    }
  }
  if (row.length > 0 && result.length < max) result.push(row);
  return result;
}
