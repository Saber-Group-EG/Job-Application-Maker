// utils/money.ts
// All money values coming from the promo/commission API are in cents.
// Display through formatMoney() and parse user input with parseMoneyToCents() —
// never show or submit a raw cents value directly.

export function formatMoney(cents: number, currency = 'EGP') {
  return new Intl.NumberFormat('en-EG', {
    style: 'currency',
    currency: currency || 'EGP',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

export function parseMoneyToCents(input: string | number): number {
  if (input === '' || input === null || input === undefined) return 0;
  if (typeof input === 'number') return Math.round(input * 100);

  const cleaned = String(input).replace(/[^\d.-]/g, '');
  const value = parseFloat(cleaned);
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100);
}

/**
 * A whole-unit amount (salaries on offers and contracts are stored in units,
 * not cents) in the record's own currency: "EGP 10,000", "١٠٬٠٠٠ ج.م.".
 * An unknown currency code falls back to "10,000 XYZ" instead of throwing.
 */
export function formatAmount(amount: number, currency = 'EGP', locale: string = 'en') {
  const tag = locale === 'ar' ? 'ar-EG' : 'en-EG';
  const code = (currency || 'EGP').toUpperCase();
  try {
    return new Intl.NumberFormat(tag, {
      style: 'currency',
      currency: code,
      currencyDisplay: 'code',
      maximumFractionDigits: 2,
      minimumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${amount.toLocaleString(tag)} ${code}`;
  }
}

/** Currencies offered in pickers (jobs, offers, contracts, company default). */
export const CURRENCIES = ['EGP', 'USD', 'EUR', 'SAR', 'AED'] as const;
export const DEFAULT_CURRENCY = 'EGP';

const isCode = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z]{3}$/.test(v.trim());

/** The company's default currency (Company settings), or EGP. */
export function companyCurrency(company?: { settings?: { defaultCurrency?: string } | null } | null) {
  const code = company?.settings?.defaultCurrency;
  return isCode(code) ? code.trim().toUpperCase() : DEFAULT_CURRENCY;
}

/** A job's salary currency; jobs saved before it existed are EGP. */
export function jobCurrency(job?: { salaryCurrency?: string | null } | null) {
  return isCode(job?.salaryCurrency) ? job!.salaryCurrency!.trim().toUpperCase() : DEFAULT_CURRENCY;
}

/** The pass mark (0–100) a company's new jobs start with, or null for none. */
export function companyPassMark(company: unknown): number | null {
  const v = (company as { settings?: { defaultInterviewPassMark?: number | null } } | null | undefined)?.settings
    ?.defaultInterviewPassMark;
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}
