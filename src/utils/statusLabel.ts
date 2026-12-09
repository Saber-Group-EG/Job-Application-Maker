// One label per applicant status, on every screen (table, filters,
// dashboard counters, phone cards, the change-status window).
//
// Companies name their own statuses. The six built-in ones are shown in the
// page's language whatever their spelling ("interviewed", "Interviewed");
// a company's own status is shown exactly as the company typed it.
type T = (key: string, namespace?: string) => string;

export const BUILT_IN_STATUSES = ['pending', 'approved', 'interview', 'interviewed', 'rejected', 'trashed'] as const;

/** The status name compared without case or surrounding spaces. */
export const statusKey = (name?: string | null) => String(name ?? '').trim().toLowerCase();

export const isBuiltInStatus = (name?: string | null) =>
  (BUILT_IN_STATUSES as readonly string[]).includes(statusKey(name));

export function statusLabel(name: string | null | undefined, t: T): string {
  const raw = String(name ?? '').trim();
  if (!raw) return '';
  return isBuiltInStatus(raw) ? t(statusKey(raw), 'applicants') : raw;
}

/** The built-in description in the page's language, or the company's own. */
export function statusDescription(name: string | null | undefined, own: string | undefined, t: T): string {
  return isBuiltInStatus(name) ? t(`${statusKey(name)}Desc`, 'applicants') : own || '';
}
