// One name per applicant status, on every screen (table, filters, dashboard
// counters, phone cards, the change-status window, reports, PDFs).
//
// Statuses are never translated. Each company names its statuses in whatever
// language it likes, and that name is shown exactly as written:
//  - a status the company made or renamed: its name;
//  - interview, rejected, trashed (their stored name can't change because the
//    code looks them up by it): the `label` the company gave them;
//  - a built-in status the company never named: its stored name with a
//    capital first letter ("pending" → "Pending").
//
// The screens only know an applicant's status name, so the names companies
// gave their statuses are collected here as company data loads
// (registerCompanyStatuses, fed from the query cache and the signed-in user).
import { useSyncExternalStore } from 'react';

export const BUILT_IN_STATUSES = ['pending', 'approved', 'interview', 'interviewed', 'rejected', 'trashed'] as const;

/** The status name compared without case or surrounding spaces. */
export const statusKey = (name?: string | null) => String(name ?? '').trim().toLowerCase();

export const isBuiltInStatus = (name?: string | null) =>
  (BUILT_IN_STATUSES as readonly string[]).includes(statusKey(name));

type StatusLike = { name?: string | null; label?: string | null } | null | undefined;
type CompanyLike = {
  _id?: string;
  company?: string;
  companyId?: unknown;
  statuses?: unknown;
  settings?: { statuses?: unknown } | null;
};

/** A company's id from an id or a company object. */
const idOf = (company: unknown): string | undefined =>
  typeof company === 'string' ? company : ((company as CompanyLike | null)?._id ?? undefined);

/** The stored name as shown when the company gave no other name. */
function fallbackName(raw: string): string {
  return isBuiltInStatus(raw) && raw === raw.toLowerCase() ? raw.charAt(0).toUpperCase() + raw.slice(1) : raw;
}

/** The name to show for one status record from a company's settings. */
export function shownStatusName(status: StatusLike): string {
  const label = String(status?.label ?? '').trim();
  if (label) return label;
  return fallbackName(String(status?.name ?? '').trim());
}

// companyId → (status key → the company's label, or null for none)
const byCompany = new Map<string, Map<string, string | null>>();
// status key → label, only where every company that has the status agrees
let byName = new Map<string, string>();
let version = 0;
const listeners = new Set<() => void>();

function rebuildByName() {
  const seen = new Map<string, Set<string | null>>();
  for (const statuses of byCompany.values()) {
    for (const [key, label] of statuses) {
      if (!seen.has(key)) seen.set(key, new Set());
      seen.get(key)!.add(label);
    }
  }
  byName = new Map();
  for (const [key, labels] of seen) {
    const [only] = [...labels];
    if (labels.size === 1 && only) byName.set(key, only);
  }
}

/** Remember the names one company gave its statuses. */
export function registerCompanyStatuses(companyId: unknown, statuses: unknown) {
  const id = idOf(companyId);
  if (!id || !Array.isArray(statuses)) return;
  const next = new Map<string, string | null>();
  for (const s of statuses as StatusLike[]) {
    const key = statusKey(s?.name);
    if (!key) continue;
    next.set(key, String(s?.label ?? '').trim() || null);
  }
  const prev = byCompany.get(id);
  if (prev && prev.size === next.size && [...next].every(([k, v]) => prev.get(k) === v)) return;
  byCompany.set(id, next);
  rebuildByName();
  version += 1;
  listeners.forEach((l) => l());
}

/** Remember the statuses of every company found in a piece of API data. */
export function registerCompaniesFrom(data: unknown) {
  const list = Array.isArray(data) ? data : [data];
  for (const c of list as (CompanyLike | null)[]) {
    if (!c || typeof c !== 'object') continue;
    // A company (settings inside), a user's company entry, or a settings record.
    const company = (c.companyId && typeof c.companyId === 'object' ? c.companyId : c) as CompanyLike;
    if (Array.isArray(company?.settings?.statuses)) registerCompanyStatuses(company._id, company.settings.statuses);
    else if (Array.isArray(company?.statuses) && company.company) registerCompanyStatuses(company.company, company.statuses);
  }
}

/**
 * The name to show for a status, exactly as the company wrote it. Give the
 * company when it is known: two companies can name the same status apart.
 */
export function statusLabel(name: string | null | undefined, companyId?: unknown): string {
  const raw = String(name ?? '').trim();
  if (!raw) return '';
  const key = statusKey(raw);
  const id = idOf(companyId);
  const own = id && byCompany.has(id) ? byCompany.get(id)!.get(key) : byName.get(key);
  return own || fallbackName(raw);
}

/** Re-render when companies' status names load or change. */
export function useStatusLabels(): number {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => version
  );
}
