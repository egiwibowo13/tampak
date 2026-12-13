const DAY_MS = 86_400_000;
const SECONDS_PER_DAY = 86_400;
const MINUTES_PER_DAY = 1_440;

// All arithmetic uses Date.UTC and UTC getters, never the local time zone.
const START_1900_AFTER_60 = Date.UTC(1899, 11, 30);
const START_1900_BEFORE_60 = Date.UTC(1899, 11, 31);
const START_1904 = Date.UTC(1904, 0, 1);

const twoDigits = (n: number) => (n < 10 ? `0${n}` : String(n));

/**
 * Excel serial number to `YYYY-MM-DD`. The time part is dropped.
 *
 * The 1900 system treats 1900 as a leap year, so serial 60 (29 February 1900) does not exist in the
 * calendar and the serials above it are shifted by one day. Serial 60, negative numbers, zero in the
 * 1900 system, and anything past year 9999 give `null`, and the caller must keep the raw number.
 */
export function serialToDate(serial: number, date1904 = false): string | null {
  if (!Number.isFinite(serial)) return null;
  // Round to the nearest second first so 45000.99999999 does not drop to the previous day.
  const n = Math.floor(Math.round(serial * SECONDS_PER_DAY) / SECONDS_PER_DAY);
  let ms: number;
  if (date1904) {
    if (n < 0) return null;
    ms = START_1904 + n * DAY_MS;
  } else {
    if (n < 1 || n === 60) return null;
    ms = (n < 60 ? START_1900_BEFORE_60 : START_1900_AFTER_60) + n * DAY_MS;
  }
  const d = new Date(ms);
  const year = d.getUTCFullYear();
  if (year > 9999) return null;
  return `${String(year).padStart(4, '0')}-${twoDigits(d.getUTCMonth() + 1)}-${twoDigits(d.getUTCDate())}`;
}

/**
 * Fraction of a day (or a serial number) to `HH:MM`, rounded to the nearest minute. Normally the
 * hour is limited to 00 to 23. With `elapsed` (format `[h]:mm`, duration) the hour may exceed 23.
 */
export function serialToTime(serial: number, elapsed = false): string | null {
  if (!Number.isFinite(serial) || serial < 0) return null;
  let total = Math.round(serial * MINUTES_PER_DAY);
  if (!elapsed) total %= MINUTES_PER_DAY;
  return `${twoDigits(Math.floor(total / 60))}:${twoDigits(total % 60)}`;
}
