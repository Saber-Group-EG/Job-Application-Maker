// Shared bits for the Interviews page and the homepage widget.
// Interviews are stored as real instants (the scheduler's local time sent as
// ISO, see ApplicantDetails), so they are shown in the viewer's local time.

export type InterviewStatus = 'scheduled' | 'in_progress' | 'completed' | 'cancelled' | 'missed';
export const INTERVIEW_STATUSES: InterviewStatus[] = ['scheduled', 'in_progress', 'completed', 'cancelled', 'missed'];
export const INTERVIEW_TYPES = ['phone', 'video', 'in-person'] as const;

type Person = string | { _id?: string; id?: string; fullName?: string; name?: string } | undefined;

export interface InterviewItem {
  interviewId: string;
  scheduledAt?: string;
  status?: string;
  type?: string;
  location?: string;
  videoLink?: string;
  scheduledBy?: Person;
  conductedBy?: Person;
  applicant?: { _id?: string; fullName?: string; email?: string; applicantNo?: string | number };
  jobPosition?: { _id?: string; name?: string };
  // The result, as on the applicant page: score, and the pass mark it is held
  // against (the stage's, else the job's; null when none is set).
  totalScore?: number;
  achievedScore?: number;
  questionCount?: number;
  stageName?: string;
  passMark?: number | null;
}

export const personId = (p: Person) => (typeof p === 'string' ? p : p?._id ?? p?.id ?? '');
export const personName = (p: Person) => (typeof p === 'string' ? '' : p?.fullName ?? p?.name ?? '');

const loc = (locale: string) => (locale === 'ar' ? 'ar-EG' : 'en-GB');

export const formatTime = (iso: string | undefined, locale: string) =>
  iso ? new Date(iso).toLocaleTimeString(loc(locale), { hour: '2-digit', minute: '2-digit' }) : '—';

export const formatDay = (iso: string | undefined, locale: string) =>
  iso ? new Date(iso).toLocaleDateString(loc(locale), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '—';

// Local calendar day key, for grouping rows under a date heading.
export const dayKey = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

export function relativeDay(iso: string | undefined, t: (k: string, ns?: string) => string) {
  if (!iso) return null;
  const d = new Date(iso);
  const today = new Date();
  const tomorrow = new Date();
  tomorrow.setDate(today.getDate() + 1);
  if (d.toDateString() === today.toDateString()) return t('today', 'interview');
  if (d.toDateString() === tomorrow.toDateString()) return t('tomorrow', 'interview');
  return null;
}

// <input type="datetime-local"> works in local time without a zone.
export function toLocalInput(iso?: string) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
export const fromLocalInput = (value: string) => (value ? new Date(value).toISOString() : undefined);

// A <input type="date"> day as the start/end of that local day, for range filters.
export const dayStartIso = (day: string) => (day ? new Date(`${day}T00:00:00`).toISOString() : undefined);
export const dayEndIso = (day: string) => (day ? new Date(`${day}T23:59:59.999`).toISOString() : undefined);

export const STATUS_STYLE: Record<string, { dot: string; badge: string }> = {
  scheduled: { dot: 'bg-blue-500', badge: 'bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300' },
  in_progress: { dot: 'bg-amber-500', badge: 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300' },
  completed: { dot: 'bg-green-500', badge: 'bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-300' },
  cancelled: { dot: 'bg-red-400', badge: 'bg-red-50 text-red-600 dark:bg-red-900/30 dark:text-red-300' },
  missed: { dot: 'bg-orange-500', badge: 'bg-orange-50 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300' },
};
const FALLBACK_STYLE = { dot: 'bg-slate-400', badge: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300' };
export const statusStyle = (s?: string) => (s && STATUS_STYLE[s]) || FALLBACK_STYLE;

const STATUS_KEY: Record<string, string> = {
  scheduled: 'scheduled',
  in_progress: 'inProgress',
  completed: 'completed',
  cancelled: 'cancelled',
  missed: 'missed',
};
export const statusLabel = (s: string | undefined, t: (k: string, ns?: string) => string) =>
  s ? (STATUS_KEY[s] ? t(STATUS_KEY[s], 'interview') : s) : '—';

export const typeLabel = (type: string | undefined, t: (k: string, ns?: string) => string) =>
  type ? t(type === 'in-person' ? 'inPerson' : type, 'modals') : '';
