// HR item 3: leave. Tabs: Requests, To approve, Team calendar, Settings
// (types and policy, weekends and holidays). Arabic-first, RTL-safe.
import { useMemo, useState } from 'react';
import { FormError } from '../../components/hr/FormError';
import { CalendarDays, Check, ClipboardList, Inbox, Paperclip, Plus, Settings2, Trash2, X } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { useAuth } from '../../context/AuthContext';
import { CompanyPickerState, useCompanyFromUrl } from '../../components/common/CompanyPicker';
import { useEmployees } from '../../hooks/queries/useEmployees';
import {
  useCreateLeaveRequest, useDecideLeave, useDeleteLeaveType, useLeaveRequests, useLeaveSetup, useSaveCalendar, useSaveLeaveType, useTeamCalendar,
} from '../../hooks/queries/useLeave';
import { formatDay, leaveTypeName } from '../../utils/hrFormat';
import { uploadToR2 } from '../../utils/uploadToR2';
import {
  Badge, Button, Card, Dialog, EmptyState, ErrorState, Field, IconButton, PageShell, SkeletonRows, Switch, TabBar, Table, Td, Th,
  filterSelectClass, inputClass, rowClass, selectClass, textareaClass, type BadgeTone,
} from '../promos/components/PromoUI';
import type { Holiday, LeaveRequest, LeaveSetup, LeaveStatus, LeaveType } from '../../types/hr';

type Tab = 'requests' | 'inbox' | 'calendar' | 'settings';
const STATUS_TONE: Record<LeaveStatus, BadgeTone> = { pending: 'amber', approved: 'green', rejected: 'red', cancelled: 'slate' };
const todayKey = () => new Date().toISOString().slice(0, 10);

const typeName = leaveTypeName;
const personName = (p: { fullName: string; fullNameAr: string } | null | undefined, locale: string) =>
  p ? (locale === 'ar' ? p.fullNameAr || p.fullName : p.fullName) : '—';

export default function LeavePage() {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const companyId = useCompanyFromUrl();
  const admin = hasPermission('Leave Management', 'write');
  const [tab, setTab] = useState<Tab>('requests');
  const [creating, setCreating] = useState(false);
  const setup = useLeaveSetup(companyId);
  const inbox = useLeaveRequests(companyId, { inbox: '1', limit: 100 });

  if (!companyId) {
    return (
      <PageShell title={t('leave', 'hr')} subtitle={t('leaveSubtitle', 'hr')}>
        <CompanyPickerState icon={<CalendarDays className="size-6" />} />
      </PageShell>
    );
  }

  const tabs: Array<{ value: Tab; label: string; icon: JSX.Element }> = [
    { value: 'requests', label: t('tabRequests', 'hr'), icon: <ClipboardList className="size-4" /> },
    { value: 'inbox', label: `${t('tabToApprove', 'hr')}${inbox.data?.total ? ` (${inbox.data.total})` : ''}`, icon: <Inbox className="size-4" /> },
    { value: 'calendar', label: t('tabTeamCalendar', 'hr'), icon: <CalendarDays className="size-4" /> },
  ];
  if (admin) tabs.push({ value: 'settings', label: t('tabLeaveSettings', 'hr'), icon: <Settings2 className="size-4" /> });

  return (
    <PageShell
      title={t('leave', 'hr')}
      subtitle={t('leaveSubtitle', 'hr')}
      actions={
        <>
          {/* Also in Company settings > Leave & holidays. */}
          {admin && <Button icon={<CalendarDays className="size-4" />} onClick={() => { setTab('settings'); setTimeout(() => document.getElementById('public-holidays')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150); }}>{t('publicHolidays', 'hr')}</Button>}
          {hasPermission('Leave Management', 'create') && <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>{t('newLeaveRequest', 'hr')}</Button>}
        </>
      }
    >
      <TabBar<Tab> ariaLabel={t('leave', 'hr')} value={tab} onChange={setTab} tabs={tabs} />
      {setup.isError ? (
        <Card><ErrorState error={setup.error} onRetry={() => setup.refetch()} /></Card>
      ) : !setup.data ? (
        <Card><table className="w-full"><tbody><SkeletonRows rows={5} cols={4} /></tbody></table></Card>
      ) : tab === 'requests' ? (
        <RequestsTab companyId={companyId} setup={setup.data} />
      ) : tab === 'inbox' ? (
        <RequestsTab companyId={companyId} setup={setup.data} inbox />
      ) : tab === 'calendar' ? (
        <CalendarTab companyId={companyId} setup={setup.data} />
      ) : (
        <SettingsTab companyId={companyId} setup={setup.data} />
      )}
      {creating && setup.data && <NewRequestDialog companyId={companyId} setup={setup.data} onClose={() => setCreating(false)} />}
    </PageShell>
  );
}

// ─── Requests ────────────────────────────────────────────────────────────────

export function RequestsTab({ companyId, setup, inbox, employeeId }: { companyId: string; setup: LeaveSetup; inbox?: boolean; employeeId?: string }) {
  const { t, locale } = useLocale();
  const [status, setStatus] = useState(inbox ? '' : 'pending,approved');
  const q = useLeaveRequests(companyId, inbox ? { inbox: '1', limit: 100 } : { status: status || undefined, employeeId, limit: 100 });
  const decide = useDecideLeave(companyId);
  const [acting, setActing] = useState<{ r: LeaveRequest; action: 'approve' | 'reject' | 'cancel' } | null>(null);
  const typeById = useMemo(() => Object.fromEntries(setup.types.map((x) => [x._id, x])), [setup.types]);
  const rows = q.data?.data || [];

  return (
    <Card>
      {!inbox && (
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 p-4 dark:border-slate-800">
          <select aria-label={t('status', 'hr')} className={filterSelectClass} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="pending,approved">{t('leaveOpen', 'hr')}</option>
            <option value="pending">{t('leave_pending', 'hr')}</option>
            <option value="approved">{t('leave_approved', 'hr')}</option>
            <option value="rejected">{t('leave_rejected', 'hr')}</option>
            <option value="cancelled">{t('leave_cancelled', 'hr')}</option>
            <option value="">{t('statusAll', 'hr')}</option>
          </select>
        </div>
      )}
      {decide.error && <p role="alert" className="px-4 pt-3 text-sm text-rose-600">{decide.error.message}</p>}
      {q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !q.isLoading && rows.length === 0 ? (
        <EmptyState icon={<Inbox className="size-6" />} title={inbox ? t('nothingToApprove', 'hr') : t('noLeaveRequests', 'hr')} />
      ) : (
        <Table minWidth={880} busy={q.isFetching && !q.isLoading}>
          <thead>
            <tr>
              {!employeeId && <Th>{t('name', 'hr')}</Th>}
              <Th>{t('leaveType', 'hr')}</Th>
              <Th>{t('dates', 'hr')}</Th>
              <Th>{t('daysCount', 'hr')}</Th>
              <Th>{t('status', 'hr')}</Th>
              <Th align="end"><span className="sr-only">{t('actions', 'hr')}</span></Th>
            </tr>
          </thead>
          <tbody>
            {q.isLoading ? (
              <SkeletonRows rows={4} cols={6} />
            ) : (
              rows.map((r) => (
                <tr key={r._id} className={rowClass}>
                  {!employeeId && <Td><span className="font-medium">{personName(r.employee, locale)}</span></Td>}
                  <Td>
                    {typeName(typeById[r.leaveTypeId], locale)}
                    {r.attachment && (
                      <a href={r.attachment.url} target="_blank" rel="noreferrer" className="ms-2 inline-flex items-center text-brand-600" aria-label={t('attachment', 'hr')}>
                        <Paperclip className="size-3.5" />
                      </a>
                    )}
                    {r.reason && <div className="max-w-xs truncate text-xs text-slate-500" title={r.reason}>{r.reason}</div>}
                  </Td>
                  <Td>
                    {formatDay(r.startDate, locale)}
                    {r.endDate.slice(0, 10) !== r.startDate.slice(0, 10) && <> – {formatDay(r.endDate, locale)}</>}
                    {r.halfDay && <span className="ms-1 text-xs text-slate-500">({t(`half_${r.halfDay}`, 'hr')})</span>}
                    {r.unit === 'hours' && <span className="ms-1 text-xs text-slate-500" dir="ltr">{r.startTime}–{r.endTime}</span>}
                  </Td>
                  <Td><span dir="ltr">{r.unit === 'hours' ? t('hoursShort', 'hr', { n: r.hours ?? 0 }) : r.days}</span></Td>
                  <Td>
                    <Badge tone={STATUS_TONE[r.status]}>{t(`leave_${r.status}`, 'hr')}</Badge>
                    {r.status === 'pending' && r.step && <div className="mt-1 text-xs text-slate-500">{t(`waiting_${r.step}`, 'hr')}</div>}
                  </Td>
                  <Td align="end">
                    <div className="flex justify-end gap-1">
                      {r.canAct && (
                        <>
                          <IconButton label={t('approve', 'hr')} tone="success" onClick={() => setActing({ r, action: 'approve' })}><Check className="size-4" /></IconButton>
                          <IconButton label={t('reject', 'hr')} tone="danger" onClick={() => setActing({ r, action: 'reject' })}><X className="size-4" /></IconButton>
                        </>
                      )}
                      {r.canCancel && !r.canAct && (
                        <Button size="sm" variant="ghost" onClick={() => setActing({ r, action: 'cancel' })}>{t('cancelRequest', 'hr')}</Button>
                      )}
                    </div>
                  </Td>
                </tr>
              ))
            )}
          </tbody>
        </Table>
      )}
      {acting && (
        <DecisionDialog
          action={acting.action}
          request={acting.r}
          typeLabel={typeName(typeById[acting.r.leaveTypeId], locale)}
          busy={decide.isPending}
          onClose={() => setActing(null)}
          onConfirm={(note) => decide.mutate({ id: acting.r._id, action: acting.action, note }, { onSettled: () => setActing(null) })}
        />
      )}
    </Card>
  );
}

function DecisionDialog({ action, request, typeLabel, busy, onClose, onConfirm }: {
  action: 'approve' | 'reject' | 'cancel'; request: LeaveRequest; typeLabel: string; busy: boolean; onClose: () => void; onConfirm: (note: string) => void;
}) {
  const { t, locale } = useLocale();
  const [note, setNote] = useState('');
  return (
    <Dialog
      open
      onClose={onClose}
      size="sm"
      title={t(`confirm_${action}`, 'hr')}
      description={`${personName(request.employee, locale)} · ${typeLabel} · ${request.days} ${t('daysShort', 'hr')}`}
      footer={
        <>
          <Button onClick={onClose}>{t('cancel', 'hr')}</Button>
          <Button variant={action === 'approve' ? 'primary' : 'danger'} loading={busy} onClick={() => onConfirm(note.trim())}>{t(action === 'cancel' ? 'cancelRequest' : action, 'hr')}</Button>
        </>
      }
    >
      <Field label={t('note', 'hr')} htmlFor="leave-note" optional>
        <textarea id="leave-note" className={textareaClass} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
    </Dialog>
  );
}

export function NewRequestDialog({ companyId, setup, onClose, employeeId: fixedEmployee }: { companyId: string; setup: LeaveSetup; onClose: () => void; employeeId?: string }) {
  const { t, locale } = useLocale();
  const create = useCreateLeaveRequest(companyId);
  const { data: people } = useEmployees(fixedEmployee ? null : companyId, { limit: 200, status: 'active,on_leave' });
  const types = setup.types.filter((x) => x.active);
  const { hasPermission } = useAuth();
  const isLeaveAdmin = hasPermission('Leave Management', 'write');
  const [f, setF] = useState({ employeeId: fixedEmployee || '', leaveTypeId: types[0]?._id || '', startDate: todayKey(), endDate: todayKey(), halfDay: '', reason: '', startTime: '15:00', endTime: '17:00', approveNow: false });
  const [file, setFile] = useState<{ url: string; name: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const type = types.find((x) => x._id === f.leaveTypeId);
  const hourly = type?.unit === 'hours';
  const single = hourly || f.startDate === f.endDate;
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));
  const pastDates = (hourly ? f.startDate : f.endDate) < todayKey();

  const onFile = async (fl: File | undefined) => {
    if (!fl) return;
    setUploading(true);
    setErr(null);
    try {
      setFile({ url: await uploadToR2(fl, 'leave-attachments'), name: fl.name });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setUploading(false);
    }
  };

  const submit = () => {
    if (!f.employeeId || !f.leaveTypeId) return setErr(t('chooseEmployeeType', 'hr'));
    if (type?.requiresAttachment && !file) return setErr(t('attachmentRequired', 'hr'));
    create.mutate(
      {
        employeeId: f.employeeId, leaveTypeId: f.leaveTypeId, startDate: f.startDate, endDate: hourly ? f.startDate : f.endDate,
        halfDay: !hourly && single && f.halfDay ? (f.halfDay as 'am' | 'pm') : null, reason: f.reason.trim(), attachment: file,
        ...(hourly ? { startTime: f.startTime, endTime: f.endTime } : {}),
        ...(isLeaveAdmin && f.approveNow ? { approveNow: true } : {}),
      },
      { onSuccess: onClose }
    );
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={t('newLeaveRequest', 'hr')}
      footer={
        <>
          <Button onClick={onClose}>{t('cancel', 'hr')}</Button>
          <Button variant="primary" loading={create.isPending} disabled={uploading} onClick={submit}>{t('submitRequest', 'hr')}</Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <FormError message={err || create.error?.message} className="sm:col-span-2" />
        {!fixedEmployee && (
          <div className="sm:col-span-2">
            <Field label={t('employee', 'hr')} htmlFor="lr-emp">
              <select id="lr-emp" className={selectClass} value={f.employeeId} onChange={set('employeeId')}>
                <option value="">—</option>
                {(people?.data || []).map((p) => <option key={p._id} value={p._id}>{locale === 'ar' ? p.fullNameAr || p.fullName : p.fullName}</option>)}
              </select>
            </Field>
          </div>
        )}
        <div className="sm:col-span-2">
          <Field label={t('leaveType', 'hr')} htmlFor="lr-type">
            <select id="lr-type" className={selectClass} value={f.leaveTypeId} onChange={set('leaveTypeId')}>
              {types.map((x) => <option key={x._id} value={x._id}>{typeName(x, locale)}</option>)}
            </select>
          </Field>
        </div>
        <Field label={hourly ? t('date', 'hr') : t('from', 'hr')} htmlFor="lr-from">
          <input id="lr-from" type="date" className={inputClass} value={f.startDate} onChange={(e) => setF((s) => ({ ...s, startDate: e.target.value, endDate: s.endDate < e.target.value ? e.target.value : s.endDate }))} />
        </Field>
        {hourly ? (
          <div className="grid grid-cols-2 gap-2">
            <Field label={t('permitFrom', 'hr')} htmlFor="lr-tfrom">
              <input id="lr-tfrom" type="time" step={900} dir="ltr" className={inputClass} value={f.startTime} onChange={set('startTime')} />
            </Field>
            <Field label={t('permitTo', 'hr')} htmlFor="lr-tto">
              <input id="lr-tto" type="time" step={900} dir="ltr" className={inputClass} value={f.endTime} onChange={set('endTime')} />
            </Field>
          </div>
        ) : (
          <Field label={t('to', 'hr')} htmlFor="lr-to">
            <input id="lr-to" type="date" min={f.startDate} className={inputClass} value={f.endDate} onChange={set('endDate')} />
          </Field>
        )}
        {hourly && (
          <p className="text-xs text-slate-500 sm:col-span-2">
            {[
              type?.maxHoursPerRequest != null && t('permitMaxEach', 'hr', { n: type.maxHoursPerRequest }),
              type?.timesPerMonth != null && t('permitTimesMonth', 'hr', { n: type.timesPerMonth }),
              type?.hoursPerMonth != null && t('permitHoursMonth', 'hr', { n: type.hoursPerMonth }),
            ].filter(Boolean).join(' · ') || t('permitNoLimit', 'hr')}
          </p>
        )}
        {!hourly && single && type?.halfDayAllowed && (
          <Field label={t('halfDay', 'hr')} htmlFor="lr-half" optional>
            <select id="lr-half" className={selectClass} value={f.halfDay} onChange={set('halfDay')}>
              <option value="">{t('fullDay', 'hr')}</option>
              <option value="am">{t('half_am', 'hr')}</option>
              <option value="pm">{t('half_pm', 'hr')}</option>
            </select>
          </Field>
        )}
        <div className="sm:col-span-2">
          <Field label={t('reason', 'hr')} htmlFor="lr-reason" optional>
            <textarea id="lr-reason" className={textareaClass} value={f.reason} onChange={set('reason')} />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label={t('attachment', 'hr')} htmlFor="lr-file" optional={!type?.requiresAttachment} hint={type?.requiresAttachment ? t('attachmentHint', 'hr') : undefined}>
            <input id="lr-file" type="file" accept="application/pdf,image/jpeg,image/png" className="block w-full text-sm" onChange={(e) => void onFile(e.target.files?.[0])} />
            {uploading && <p className="text-xs text-slate-500">{t('uploading', 'hr')}</p>}
            {file && <p className="text-xs text-emerald-700">{file.name}</p>}
          </Field>
        </div>
        {isLeaveAdmin && (
          <label className="flex items-start gap-2 text-sm sm:col-span-2">
            <input type="checkbox" className="mt-0.5" checked={f.approveNow || pastDates} disabled={pastDates} onChange={(e) => setF((s) => ({ ...s, approveNow: e.target.checked }))} />
            <span>
              {t('leaveApproveNow', 'hr')}
              <span className="block text-xs text-slate-500">{pastDates ? t('leavePastApproved', 'hr') : t('leaveApproveNowHint', 'hr')}</span>
            </span>
          </label>
        )}
        {!hourly && <p className="text-xs text-slate-500 sm:col-span-2">{t('workingDaysNote', 'hr')}</p>}
      </div>
    </Dialog>
  );
}

// ─── Team calendar ───────────────────────────────────────────────────────────

const monthStart = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
const iso = (d: Date) => d.toISOString().slice(0, 10);

function CalendarTab({ companyId, setup }: { companyId: string; setup: LeaveSetup }) {
  const { t, locale } = useLocale();
  const [month, setMonth] = useState(() => monthStart(new Date()));
  const end = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0));
  const q = useTeamCalendar(companyId, iso(month), iso(end));
  const typeById = useMemo(() => Object.fromEntries(setup.types.map((x) => [x._id, x])), [setup.types]);
  const days = Array.from({ length: end.getUTCDate() }, (_, i) => new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth(), i + 1)));
  const people = useMemo(() => {
    const m = new Map<string, { name: string; days: Map<string, string> }>();
    for (const l of q.data?.leave || []) {
      const p = m.get(l.employeeId) || { name: personName(l.employee, locale), days: new Map() };
      for (const d of l.dayList) p.days.set(d.slice(0, 10), l.leaveTypeId);
      m.set(l.employeeId, p);
    }
    return [...m.entries()].sort((a, b) => a[1].name.localeCompare(b[1].name));
  }, [q.data, locale]);
  const holidaySet = new Set((q.data?.holidays || []).map((h) => h.date.slice(0, 10)));
  const weekend = new Set(q.data?.weekendDays || setup.calendar.weekendDays);
  const monthLabel = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(month);
  const shift = (n: number) => setMonth(new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + n, 1)));

  return (
    <Card>
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
        <Button size="sm" onClick={() => shift(-1)}>{t('prevMonth', 'hr')}</Button>
        <h2 className="text-sm font-semibold">{monthLabel}</h2>
        <Button size="sm" onClick={() => shift(1)}>{t('nextMonth', 'hr')}</Button>
      </div>
      {q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : people.length === 0 && !q.isLoading ? (
        <EmptyState icon={<CalendarDays className="size-6" />} title={t('noLeaveThisMonth', 'hr')} />
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full border-separate border-spacing-0 text-xs">
            <thead>
              <tr>
                <th className="sticky start-0 z-10 bg-white px-3 py-2 text-start font-medium dark:bg-slate-900">{t('name', 'hr')}</th>
                {days.map((d) => {
                  const k = iso(d);
                  const off = weekend.has(d.getUTCDay()) || holidaySet.has(k);
                  return (
                    <th key={k} className={`w-8 min-w-8 px-0.5 py-2 text-center font-normal ${off ? 'bg-slate-100 text-slate-400 dark:bg-slate-800' : 'text-slate-500'}`} title={holidaySet.has(k) ? q.data?.holidays.find((h) => h.date.slice(0, 10) === k)?.name[locale === 'ar' ? 'ar' : 'en'] : undefined}>
                      {d.getUTCDate()}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {people.map(([id, p]) => (
                <tr key={id}>
                  <td className="sticky start-0 z-10 whitespace-nowrap border-t border-slate-100 bg-white px-3 py-2 font-medium dark:border-slate-800 dark:bg-slate-900">{p.name}</td>
                  {days.map((d) => {
                    const k = iso(d);
                    const typeId = p.days.get(k);
                    const off = weekend.has(d.getUTCDay()) || holidaySet.has(k);
                    return (
                      <td key={k} className={`border-t border-slate-100 p-0.5 dark:border-slate-800 ${off ? 'bg-slate-50 dark:bg-slate-800/50' : ''}`}>
                        {typeId && <div className="h-5 rounded bg-brand-500/80" title={typeName(typeById[typeId], locale)} />}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

// ─── Settings ────────────────────────────────────────────────────────────────

const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];

// Company settings > Leave & holidays: the same settings, loading their own data.
export function LeaveSettingsPanel({ companyId }: { companyId: string }) {
  const setup = useLeaveSetup(companyId);
  if (setup.isError) return <Card><ErrorState error={setup.error} onRetry={() => setup.refetch()} /></Card>;
  if (!setup.data) return <Card><table className="w-full"><tbody><SkeletonRows rows={5} cols={4} /></tbody></table></Card>;
  return <SettingsTab companyId={companyId} setup={setup.data} />;
}

function SettingsTab({ companyId, setup }: { companyId: string; setup: LeaveSetup }) {
  const { t, locale } = useLocale();
  const [editing, setEditing] = useState<LeaveType | 'new' | null>(null);
  const del = useDeleteLeaveType(companyId);
  const saveCal = useSaveCalendar(companyId);
  const [weekend, setWeekend] = useState<number[]>(setup.calendar.weekendDays);
  const [holidays, setHolidays] = useState<Holiday[]>(setup.calendar.holidays);
  const [policyStart, setPolicyStart] = useState(setup.calendar.policyStart?.slice(0, 10) || '');
  const [hDate, setHDate] = useState('');
  const [hName, setHName] = useState('');
  const dayName = (d: number) => new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', { weekday: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2023, 0, 1 + d)));
  const unconfirmed = setup.types.some((x) => !x.confirmed) || !setup.calendar.holidaysConfirmed;

  return (
    <div className="space-y-6">
      {unconfirmed && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">{t('leaveDefaultsNote', 'hr')}</p>
      )}
      <Card>
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
          <h2 className="text-sm font-semibold">{t('leaveTypes', 'hr')}</h2>
          <Button size="sm" variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>{t('addLeaveType', 'hr')}</Button>
        </div>
        {del.error && <p role="alert" className="px-4 pt-3 text-sm text-rose-600">{del.error.message}</p>}
        <Table minWidth={760}>
          <thead>
            <tr>
              <Th>{t('leaveType', 'hr')}</Th>
              <Th>{t('entitlement', 'hr')}</Th>
              <Th>{t('carryOver', 'hr')}</Th>
              <Th>{t('rules', 'hr')}</Th>
              <Th align="end"><span className="sr-only">{t('actions', 'hr')}</span></Th>
            </tr>
          </thead>
          <tbody>
            {setup.types.map((x) => (
              <tr key={x._id} className={`${rowClass} ${x.active ? '' : 'opacity-50'}`}>
                <Td>
                  <span className="font-medium">{typeName(x, locale)}</span>
                  {!x.confirmed && <span className="ms-2"><Badge tone="amber">{t('toConfirm', 'hr')}</Badge></span>}
                </Td>
                <Td>
                  {x.unit === 'hours'
                    ? [
                        t('permitUnit', 'hr'),
                        x.timesPerMonth != null && t('permitTimesMonth', 'hr', { n: x.timesPerMonth }),
                        x.hoursPerMonth != null && t('permitHoursMonth', 'hr', { n: x.hoursPerMonth }),
                      ].filter(Boolean).join(' · ')
                    : x.accrual.method === 'none' ? t('noBalance', 'hr') : t(`accrual_${x.accrual.method}`, 'hr', { days: x.accrual.daysPerYear })}
                </Td>
                <Td>{x.carryOverCap == null ? t('keepAll', 'hr') : t('upToDays', 'hr', { days: x.carryOverCap })}</Td>
                <Td className="text-xs text-slate-500">
                  {[x.paid ? t('paid', 'hr') : t('unpaid', 'hr'), x.requiresAttachment && t('needsAttachment', 'hr'), x.allowNegative && t('canGoNegative', 'hr')].filter(Boolean).join(' · ')}
                </Td>
                <Td align="end">
                  <div className="flex justify-end gap-1">
                    <Button size="sm" variant="ghost" onClick={() => setEditing(x)}>{t('edit', 'hr')}</Button>
                    <IconButton label={t('delete', 'hr')} tone="danger" onClick={() => del.mutate(x._id)}><Trash2 className="size-4" /></IconButton>
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>

      <Card className="space-y-5 p-5">
        <h2 className="text-sm font-semibold">{t('workCalendar', 'hr')}</h2>
        {saveCal.error && <p role="alert" className="text-sm text-rose-600">{saveCal.error.message}</p>}
        <fieldset>
          <legend className="mb-2 text-sm text-slate-600 dark:text-slate-300">{t('weekendDays', 'hr')}</legend>
          <div className="flex flex-wrap gap-2">
            {WEEKDAYS.map((d) => (
              <label key={d} className={`cursor-pointer rounded-full border px-3 py-1.5 text-sm ${weekend.includes(d) ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/10' : 'border-slate-300 dark:border-slate-700'}`}>
                <input type="checkbox" className="sr-only" checked={weekend.includes(d)} onChange={() => setWeekend((w) => (w.includes(d) ? w.filter((x) => x !== d) : [...w, d]))} />
                {dayName(d)}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label={t('policyStart', 'hr')} htmlFor="cal-start" hint={t('policyStartHint', 'hr')}>
          <input id="cal-start" type="date" className={`${inputClass} max-w-xs`} value={policyStart} onChange={(e) => setPolicyStart(e.target.value)} />
        </Field>
        <div>
          <h3 id="public-holidays" className="mb-2 scroll-mt-24 text-sm text-slate-600 dark:text-slate-300">{t('officialHolidays', 'hr')}</h3>
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
            {[...holidays].sort((a, b) => a.date.localeCompare(b.date)).map((h, i) => (
              <li key={`${h.date}-${i}`} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <span><span className="text-slate-500">{formatDay(h.date, locale)}</span> · {locale === 'ar' ? h.name.ar || h.name.en : h.name.en || h.name.ar}</span>
                <IconButton label={t('delete', 'hr')} tone="danger" onClick={() => setHolidays((all) => all.filter((x) => x !== h))}><Trash2 className="size-4" /></IconButton>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <input aria-label={t('holidayDate', 'hr')} type="date" className={`${inputClass} !w-44`} value={hDate} onChange={(e) => setHDate(e.target.value)} />
            <input aria-label={t('holidayName', 'hr')} placeholder={t('holidayName', 'hr')} className={`${inputClass} !w-64`} value={hName} onChange={(e) => setHName(e.target.value)} />
            <Button
              size="sm"
              disabled={!hDate || !hName.trim()}
              onClick={() => {
                setHolidays((all) => [...all, { date: hDate, name: locale === 'ar' ? { ar: hName.trim(), en: '' } : { en: hName.trim(), ar: '' } }]);
                setHDate('');
                setHName('');
              }}
            >
              {t('addHoliday', 'hr')}
            </Button>
          </div>
        </div>
        <div className="flex justify-end">
          <Button
            variant="primary"
            loading={saveCal.isPending}
            onClick={() => saveCal.mutate({ weekendDays: weekend, holidays: holidays.map((h) => ({ date: h.date.slice(0, 10), name: { en: h.name.en || '', ar: h.name.ar || '' } })), policyStart: policyStart || null })}
          >
            {t('saveCalendar', 'hr')}
          </Button>
        </div>
      </Card>
      {editing && <LeaveTypeDialog companyId={companyId} type={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function LeaveTypeDialog({ companyId, type, onClose }: { companyId: string; type: LeaveType | null; onClose: () => void }) {
  const { t } = useLocale();
  const save = useSaveLeaveType(companyId);
  const [f, setF] = useState({
    ar: type?.name.ar || '', en: type?.name.en || '', paid: type?.paid ?? true, requiresAttachment: type?.requiresAttachment ?? false,
    allowNegative: type?.allowNegative ?? false, halfDayAllowed: type?.halfDayAllowed ?? true, method: type?.accrual.method || 'annual_grant',
    daysPerYear: String(type?.accrual.daysPerYear ?? 0), carryCap: type?.carryOverCap == null ? '' : String(type.carryOverCap), active: type?.active ?? true,
    unit: type?.unit || 'days',
    hoursPerMonth: type?.hoursPerMonth == null ? '' : String(type.hoursPerMonth),
    timesPerMonth: type?.timesPerMonth == null ? '' : String(type.timesPerMonth),
    maxHoursPerRequest: type?.maxHoursPerRequest == null ? '' : String(type.maxHoursPerRequest),
  });
  const hourly = f.unit === 'hours';
  const numOrNull = (v: string) => (v.trim() === '' ? null : Math.max(0, Number(v) || 0));
  const toggle = (k: 'paid' | 'requiresAttachment' | 'allowNegative' | 'halfDayAllowed' | 'active') => (v: boolean) => setF((s) => ({ ...s, [k]: v }));
  const submit = () =>
    save.mutate(
      {
        id: type?._id,
        body: {
          name: { ar: f.ar.trim(), en: f.en.trim() }, paid: f.paid, requiresAttachment: f.requiresAttachment, allowNegative: f.allowNegative,
          halfDayAllowed: hourly ? false : f.halfDayAllowed, active: f.active,
          unit: f.unit as 'days' | 'hours',
          hoursPerMonth: hourly ? numOrNull(f.hoursPerMonth) : null,
          timesPerMonth: hourly ? numOrNull(f.timesPerMonth) : null,
          maxHoursPerRequest: hourly ? numOrNull(f.maxHoursPerRequest) : null,
          accrual: hourly ? { method: 'none', daysPerYear: 0 } : { method: f.method as LeaveType['accrual']['method'], daysPerYear: Number(f.daysPerYear) || 0 },
          carryOverCap: hourly || f.carryCap === '' ? null : Math.max(0, Number(f.carryCap) || 0),
        },
      },
      { onSuccess: onClose }
    );
  return (
    <Dialog
      open
      onClose={onClose}
      title={type ? t('editLeaveType', 'hr') : t('addLeaveType', 'hr')}
      description={type && !type.confirmed ? t('confirmOnSave', 'hr') : undefined}
      footer={<><Button onClick={onClose}>{t('cancel', 'hr')}</Button><Button variant="primary" loading={save.isPending} onClick={submit}>{t('save', 'hr')}</Button></>}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {save.error && <p role="alert" className="text-sm text-rose-600 sm:col-span-2">{save.error.message}</p>}
        <Field label={t('titleAr', 'hr')} htmlFor="lt-ar"><input id="lt-ar" dir="rtl" className={inputClass} value={f.ar} onChange={(e) => setF((s) => ({ ...s, ar: e.target.value }))} /></Field>
        <Field label={t('titleEn', 'hr')} htmlFor="lt-en"><input id="lt-en" dir="ltr" className={inputClass} value={f.en} onChange={(e) => setF((s) => ({ ...s, en: e.target.value }))} /></Field>
        <div className="sm:col-span-2">
          <Field label={t('leaveUnit', 'hr')} htmlFor="lt-unit" hint={hourly ? t('leaveUnitHoursHint', 'hr') : undefined}>
            <select id="lt-unit" className={selectClass} value={f.unit} onChange={(e) => setF((s) => ({ ...s, unit: e.target.value as 'days' | 'hours' }))}>
              <option value="days">{t('unitDays', 'hr')}</option>
              <option value="hours">{t('unitHours', 'hr')}</option>
            </select>
          </Field>
        </div>
        {hourly && (
          <>
            <Field label={t('permitTimesField', 'hr')} htmlFor="lt-times" optional hint={t('blankNoLimit', 'hr')}>
              <input id="lt-times" type="number" min={0} dir="ltr" className={inputClass} value={f.timesPerMonth} onChange={(e) => setF((s) => ({ ...s, timesPerMonth: e.target.value }))} />
            </Field>
            <Field label={t('permitHoursField', 'hr')} htmlFor="lt-hours" optional hint={t('blankNoLimit', 'hr')}>
              <input id="lt-hours" type="number" min={0} step="0.25" dir="ltr" className={inputClass} value={f.hoursPerMonth} onChange={(e) => setF((s) => ({ ...s, hoursPerMonth: e.target.value }))} />
            </Field>
            <Field label={t('permitMaxField', 'hr')} htmlFor="lt-max" optional hint={t('blankNoLimit', 'hr')}>
              <input id="lt-max" type="number" min={0} step="0.25" dir="ltr" className={inputClass} value={f.maxHoursPerRequest} onChange={(e) => setF((s) => ({ ...s, maxHoursPerRequest: e.target.value }))} />
            </Field>
          </>
        )}
        {!hourly && <Field label={t('accrualMethod', 'hr')} htmlFor="lt-method">
          <select id="lt-method" className={selectClass} value={f.method} onChange={(e) => setF((s) => ({ ...s, method: e.target.value as typeof s.method }))}>
            <option value="annual_grant">{t('method_annual_grant', 'hr')}</option>
            <option value="monthly">{t('method_monthly', 'hr')}</option>
            <option value="none">{t('method_none', 'hr')}</option>
          </select>
        </Field>}
        {!hourly && f.method !== 'none' && (
          <Field label={t('daysPerYear', 'hr')} htmlFor="lt-days"><input id="lt-days" type="number" min={0} step="0.5" dir="ltr" className={inputClass} value={f.daysPerYear} onChange={(e) => setF((s) => ({ ...s, daysPerYear: e.target.value }))} /></Field>
        )}
        {!hourly && f.method !== 'none' && (
          <Field label={t('carryOverCap', 'hr')} htmlFor="lt-carry" optional hint={t('carryOverHint', 'hr')}>
            <input id="lt-carry" type="number" min={0} dir="ltr" className={inputClass} value={f.carryCap} onChange={(e) => setF((s) => ({ ...s, carryCap: e.target.value }))} />
          </Field>
        )}
        <div className="space-y-3 sm:col-span-2">
          <div className="flex items-center justify-between gap-3 text-sm"><span>{t('paid', 'hr')}</span><Switch label={t('paid', 'hr')} checked={f.paid} onChange={toggle('paid')} /></div>
          <div className="flex items-center justify-between gap-3 text-sm"><span>{t('needsAttachment', 'hr')}</span><Switch label={t('needsAttachment', 'hr')} checked={f.requiresAttachment} onChange={toggle('requiresAttachment')} /></div>
          <div className="flex items-center justify-between gap-3 text-sm"><span>{t('canGoNegative', 'hr')}</span><Switch label={t('canGoNegative', 'hr')} checked={f.allowNegative} onChange={toggle('allowNegative')} /></div>
          {!hourly && <div className="flex items-center justify-between gap-3 text-sm"><span>{t('halfDayAllowed', 'hr')}</span><Switch label={t('halfDayAllowed', 'hr')} checked={f.halfDayAllowed} onChange={toggle('halfDayAllowed')} /></div>}
          <div className="flex items-center justify-between gap-3 text-sm"><span>{t('typeActive', 'hr')}</span><Switch label={t('typeActive', 'hr')} checked={f.active} onChange={toggle('active')} /></div>
        </div>
      </div>
    </Dialog>
  );
}
