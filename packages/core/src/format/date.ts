import type { TimeUnit } from '../contracts';
import { EMPTY_TEXT } from './number';

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const PATTERN = /^(\d{4})-(\d{2})(?:-(\d{2}))?/;

function split(iso: string | null | undefined) {
  const m = iso ? PATTERN.exec(iso) : null;
  if (!m) return null;
  const month = Number(m[2]);
  if (month < 1 || month > 12) return null;
  return { year: m[1] as string, month, monthName: MONTH_NAMES[month - 1] as string, day: m[3] };
}

/** `2026-11-22` becomes `22/11/2026`. Only string handling, never `Date` or time zones. */
export function formatDate(iso: string | null | undefined): string {
  if (iso === null || iso === undefined) return EMPTY_TEXT;
  const parts = split(iso);
  if (!parts?.day) return iso;
  return `${parts.day}/${String(parts.month).padStart(2, '0')}/${parts.year}`;
}

/**
 * Chart axis label. `iso` is the start of the period: day `22/11/2026`, week `Mgg 22/11/2026`,
 * month `Nov 2026`, year `2026`.
 */
export function formatPeriod(iso: string | null | undefined, unit: TimeUnit): string {
  if (iso === null || iso === undefined) return EMPTY_TEXT;
  const parts = split(iso);
  if (!parts) return iso;
  switch (unit) {
    case 'year':
      return parts.year;
    case 'month':
      return `${parts.monthName} ${parts.year}`;
    case 'week':
      return parts.day ? `Mgg ${formatDate(iso)}` : `${parts.monthName} ${parts.year}`;
    case 'day':
      return parts.day ? formatDate(iso) : `${parts.monthName} ${parts.year}`;
  }
}
