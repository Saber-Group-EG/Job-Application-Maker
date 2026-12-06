// Job application windows are whole days in the hiring time zone (the
// backend stores a picked day as 00:00 / 23:59:59.999 Cairo time). Read and
// show them in that zone, so every page and every viewer sees the same day.
export const HIRING_TIME_ZONE = 'Africa/Cairo';

/** Instant → "YYYY-MM-DD" in the hiring zone, for <input type="date">. */
export function toHiringDay(date?: string | Date | null): string {
  if (!date) return '';
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  // en-CA formats as YYYY-MM-DD.
  return d.toLocaleDateString('en-CA', { timeZone: HIRING_TIME_ZONE });
}

/** Instant → a readable day in the hiring zone. */
export function formatHiringDate(
  date: string | Date | null | undefined,
  locale: string,
  options: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'short', day: 'numeric' }
): string {
  if (!date) return '';
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(locale === 'ar' ? 'ar-EG' : locale === 'en' ? 'en-US' : locale, {
    ...options,
    timeZone: HIRING_TIME_ZONE,
  });
}
