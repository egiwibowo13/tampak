/** Calendar arithmetic on `YYYY-MM-DD`, always in UTC so no time zone can move a date. */
export type Period = { from: string; to: string };
export type TimeStep = 'day' | 'week' | 'month' | 'year';

const DAY_MS = 86_400_000;

const toMs = (date: string) => Date.parse(`${date}T00:00:00Z`);
const toDate = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const addDays = (date: string, days: number) => toDate(toMs(date) + days * DAY_MS);

/** The day of month is clamped: one month before 31 March is the last day of February. */
function addMonths(date: string, months: number): string {
  const d = new Date(toMs(date));
  const first = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1);
  const last = new Date(first);
  const days = new Date(Date.UTC(last.getUTCFullYear(), last.getUTCMonth() + 1, 0)).getUTCDate();
  return toDate(first + (Math.min(d.getUTCDate(), days) - 1) * DAY_MS);
}

const isFirstOfMonth = (date: string) => date.endsWith('-01');
const isEndOfMonth = (date: string) => isFirstOfMonth(addDays(date, 1));
const endOfMonth = (date: string) => addDays(addMonths(`${date.slice(0, 7)}-01`, 1), -1);

/** The month of the newest date, up to that date (K27). */
export const lastMonth = (newest: string): Period => ({
  from: `${newest.slice(0, 7)}-01`,
  to: newest,
});

/**
 * The period compared against, with the same length. A range that starts on the first of a month
 * moves by months, so a full month is compared with a full month and `1 to 13` with `1 to 13`.
 */
export function comparedPeriod(
  { from, to }: Period,
  compare: 'previous_period' | 'previous_year',
): Period {
  const byMonths = (months: number): Period => {
    const start = addMonths(from, -months);
    const end = addMonths(to, -months);
    return { from: start, to: isEndOfMonth(to) ? endOfMonth(end) : end };
  };
  if (compare === 'previous_year') return byMonths(12);
  const sameMonths =
    (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 +
    Number(to.slice(5, 7)) -
    Number(from.slice(5, 7)) +
    1;
  if (isFirstOfMonth(from)) return byMonths(sameMonths);
  const days = Math.round((toMs(to) - toMs(from)) / DAY_MS) + 1;
  return { from: addDays(from, -days), to: addDays(from, -1) };
}

function next(date: string, step: TimeStep): string {
  if (step === 'day') return addDays(date, 1);
  if (step === 'week') return addDays(date, 7);
  return addMonths(date, step === 'month' ? 1 : 12);
}

/**
 * Every period start from `first` to `last`, so a chart does not connect across a gap. `null` when
 * there would be more than `limit`, such as with one mistyped year.
 */
export function fillPeriods(
  first: string,
  last: string,
  step: TimeStep,
  limit: number,
): string[] | null {
  const out: string[] = [];
  for (let date = first; date <= last; date = next(date, step)) {
    if (out.length >= limit) return null;
    out.push(date);
  }
  return out;
}
