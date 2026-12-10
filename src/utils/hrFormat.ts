// Display helpers shared by the HR pages.
import { formatAmount } from './money';

// A calendar day (stored as 00:00 UTC) shown without timezone shifts.
export function formatDay(v: string | null | undefined, locale: string) {
  if (!v) return '—';
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(d);
}

export function departmentLabel(d: { name?: { en?: string; ar?: string } } | undefined, locale: string) {
  if (!d) return '';
  return (locale === 'ar' ? d.name?.ar || d.name?.en : d.name?.en || d.name?.ar) || '';
}

export function formatSalary(amount: number | null | undefined, currency: string, locale: string) {
  return amount == null ? '—' : formatAmount(amount, currency, locale);
}

export function positionLabel(p: { title?: { en?: string; ar?: string } } | undefined, locale: string) {
  if (!p) return '';
  return (locale === 'ar' ? p.title?.ar || p.title?.en : p.title?.en || p.title?.ar) || '';
}

export function leaveTypeName(t: { name: { en: string; ar: string } } | undefined, locale: string) {
  return t ? (locale === 'ar' ? t.name.ar || t.name.en : t.name.en || t.name.ar) : '—';
}

// A time of day in Cairo (punches are stored in UTC).
export function formatClock(v: string | null | undefined, locale: string) {
  if (!v) return '—';
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Cairo' }).format(new Date(v));
}

// 95 -> "1h 35m" / "١ س ٣٥ د"
export function formatMinutes(m: number, t: (k: string, ns?: string, p?: Record<string, string | number>) => string) {
  const h = Math.floor(m / 60);
  const r = m % 60;
  return h ? t('hoursMinutes', 'hr', { h, m: r }) : t('minutesN', 'hr', { n: r });
}

// Piasters -> "EGP 12,500.50" / "١٢٬٥٠٠٫٥٠ ج.م."
export function formatPiasters(p: number | null | undefined, locale: string) {
  if (p == null) return '—';
  return new Intl.NumberFormat(locale === 'ar' ? 'ar-EG' : 'en-EG', { style: 'currency', currency: 'EGP', currencyDisplay: locale === 'ar' ? 'symbol' : 'code', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(p / 100);
}

// '2026-03' -> "March 2026" / "مارس ٢٠٢٦"
export function monthLabel(m: string, locale: string) {
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${m}-01T00:00:00Z`));
}
