// HR item 8: employee self-service on the web, a reduced layout for the
// "Employee" role (and any staff member linked to an employee record).
// Everything is "me": the server resolves the employee from the sign-in.
import { useState } from 'react';
import { FormError } from '../../components/hr/FormError';
import { Banknote, CalendarDays, Clock, FileText, Gauge, Inbox, ListChecks, LogIn, LogOut, Plus, UserRound } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import EmployeeDocumentsTab from '../../components/hr/EmployeeDocumentsTab';
import EmployeeOnboardingTab from '../../components/hr/EmployeeOnboardingTab';
import { PayslipDialog } from '../../components/hr/PayrollBits';
import { GoalsList, PeerRequestsList, ReviewDialog } from '../../components/hr/PerformanceBits';
import { useMyReviews } from '../../hooks/queries/usePerformance';
import { useAcknowledgeAsset, useMyAssets } from '../../hooks/queries/useAssetsOffboarding';
import {
  useCancelMyLeave, useCreateMyRequest, useMe, useMyCompanyIds, useMyPayslips, useMySelfLeave, useMySelfRequests, useMyToday, usePunchMe, useRequestMyLeave, useUpdateMe,
} from '../../hooks/queries/useSelfService';
import { formatClock, formatDay, formatPiasters, leaveTypeName, monthLabel } from '../../utils/hrFormat';
import {
  Badge, Button, Card, Dialog, EmptyState, ErrorState, Field, PageShell, SkeletonRows, TabBar, Table, Td, Th, inputClass, rowClass, selectClass, textareaClass, filterSelectClass,
} from '../promos/components/PromoUI';

type Tab = 'today' | 'leave' | 'payslips' | 'documents' | 'requests' | 'performance' | 'onboarding' | 'profile';
const todayKey = () => new Date().toISOString().slice(0, 10);

export default function MySpacePage() {
  const { t, locale } = useLocale();
  const companies = useMyCompanyIds();
  const [picked, setPicked] = useState<string | null>(null);
  const companyId = picked || companies[0]?.id || null;
  const me = useMe(companyId);
  const [tab, setTab] = useState<Tab>('today');

  if (me.isError) return <PageShell title={t('mySpace', 'hr')}><Card><ErrorState error={me.error} onRetry={() => me.refetch()} /></Card></PageShell>;
  if (me.isLoading || !companyId) return <PageShell title={t('mySpace', 'hr')}><Card><table className="w-full"><tbody><SkeletonRows rows={4} cols={3} /></tbody></table></Card></PageShell>;
  if (!me.data) return <PageShell title={t('mySpace', 'hr')}><Card><EmptyState icon={<UserRound className="size-6" />} title={t('notLinked', 'hr')} text={t('notLinkedText', 'hr')} /></Card></PageShell>;
  const name = locale === 'ar' ? me.data.fullNameAr || me.data.fullName : me.data.fullName;

  return (
    <PageShell
      title={t('helloName', 'hr', { name })}
      subtitle={me.data.current?.jobTitle}
      actions={companies.length > 1 && (
        <select aria-label={t('company', 'hr')} className={filterSelectClass} value={companyId} onChange={(e) => setPicked(e.target.value)}>
          {companies.map((c) => <option key={c.id} value={c.id}>{(locale === 'ar' ? c.name?.ar || c.name?.en : c.name?.en || c.name?.ar) || c.id}</option>)}
        </select>
      )}
    >
      <TabBar<Tab>
        ariaLabel={t('mySpace', 'hr')}
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'today', label: t('today', 'hr'), icon: <Clock className="size-4" /> },
          { value: 'leave', label: t('leave', 'hr'), icon: <CalendarDays className="size-4" /> },
          { value: 'payslips', label: t('payslips', 'hr'), icon: <Banknote className="size-4" /> },
          { value: 'documents', label: t('tabDocuments', 'hr'), icon: <FileText className="size-4" /> },
          { value: 'requests', label: t('requestsToHr', 'hr'), icon: <Inbox className="size-4" /> },
          { value: 'performance', label: t('performance', 'hr'), icon: <Gauge className="size-4" /> },
          { value: 'onboarding', label: t('onboarding', 'hr'), icon: <ListChecks className="size-4" /> },
          { value: 'profile', label: t('myDetails', 'hr'), icon: <UserRound className="size-4" /> },
        ]}
      />
      {tab === 'today' && <TodayTab companyId={companyId} />}
      {tab === 'leave' && <MyLeaveTab companyId={companyId} />}
      {tab === 'payslips' && <MyPayslipsTab companyId={companyId} />}
      {tab === 'documents' && <EmployeeDocumentsTab companyId={companyId} employeeId={me.data._id} self />}
      {tab === 'requests' && <MyRequestsTab companyId={companyId} />}
      {tab === 'performance' && <MyPerformanceTab companyId={companyId} employeeId={me.data._id} />}
      {tab === 'onboarding' && <EmployeeOnboardingTab companyId={companyId} employeeId={me.data._id} />}
      {tab === 'profile' && <ProfileTab companyId={companyId} />}
    </PageShell>
  );
}

function TodayTab({ companyId }: { companyId: string }) {
  const { t, locale } = useLocale();
  const q = useMyToday(companyId);
  const punch = usePunchMe(companyId);
  const leave = useMySelfLeave(companyId);
  const d = q.data;
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card className="space-y-4 p-5">
        <h2 className="text-sm font-semibold">{t('today', 'hr')}</h2>
        {!d ? <p className="text-sm text-slate-500">{q.isLoading ? '…' : t('noShiftAssigned', 'hr')}</p> : (
          <>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {d.shift ? <>{locale === 'ar' ? d.shift.name.ar || d.shift.name.en : d.shift.name.en || d.shift.name.ar} · <span dir="ltr">{d.shift.start}–{d.shift.end}</span></> : t('noShiftAssigned', 'hr')}
              {d.location ? ` · ${d.location.name}` : ''}
            </p>
            {d.location?.requireLocation ? (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">{t('punchOnPhone', 'hr')}</p>
            ) : (
              <Button variant="primary" icon={d.next === 'in' ? <LogIn className="size-4" /> : <LogOut className="size-4" />} loading={punch.isPending} onClick={() => punch.mutate(d.next)}>
                {d.next === 'in' ? t('checkInNow', 'hr') : t('checkOutNow', 'hr')}
              </Button>
            )}
            {punch.error && <p role="alert" className="text-sm text-rose-600">{punch.error.message}</p>}
            <ul className="space-y-1 text-sm">
              {d.punches.map((p) => <li key={p._id} className="flex justify-between"><span>{t(`punch_${p.type}`, 'hr')}</span><span>{formatClock(p.timestamp, locale)}</span></li>)}
            </ul>
            {d.summary?.lateMinutes ? <p className="text-xs text-amber-700">{t('lateByN', 'hr', { n: d.summary.lateMinutes })}</p> : null}
          </>
        )}
      </Card>
      <MyAssetsCard companyId={companyId} />
      <Card className="space-y-3 p-5">
        <h2 className="text-sm font-semibold">{t('leaveBalances', 'hr')}</h2>
        {(leave.data?.types || []).filter((x) => x.tracked).map((x) => {
          const b = leave.data!.balances.find((y) => y.leaveTypeId === x._id);
          return (
            <div key={x._id} className="flex items-center justify-between text-sm">
              <span>{leaveTypeName(x, locale)}</span>
              <span className="font-semibold" dir="ltr">{b?.available ?? 0}</span>
            </div>
          );
        })}
      </Card>
    </div>
  );
}

function MyLeaveTab({ companyId }: { companyId: string }) {
  const { t, locale } = useLocale();
  const q = useMySelfLeave(companyId);
  const cancel = useCancelMyLeave(companyId);
  const [adding, setAdding] = useState(false);
  const typeById = Object.fromEntries((q.data?.types || []).map((x) => [x._id, x]));
  return (
    <Card>
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
        <div className="flex flex-wrap gap-4 text-sm">
          {(q.data?.types || []).filter((x) => x.tracked).map((x) => {
            const b = q.data!.balances.find((y) => y.leaveTypeId === x._id);
            return <span key={x._id}>{leaveTypeName(x, locale)}: <b dir="ltr">{b?.available ?? 0}</b></span>;
          })}
        </div>
        <Button size="sm" variant="primary" icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>{t('newLeaveRequest', 'hr')}</Button>
      </div>
      {cancel.error && <p role="alert" className="px-4 pt-3 text-sm text-rose-600">{cancel.error.message}</p>}
      {!q.data?.requests.length ? <EmptyState icon={<CalendarDays className="size-6" />} title={t('noLeaveRequests', 'hr')} /> : (
        <Table minWidth={640}>
          <thead><tr><Th>{t('leaveType', 'hr')}</Th><Th>{t('dates', 'hr')}</Th><Th>{t('daysCount', 'hr')}</Th><Th>{t('status', 'hr')}</Th><Th align="end"><span className="sr-only">{t('actions', 'hr')}</span></Th></tr></thead>
          <tbody>
            {q.data.requests.map((r) => (
              <tr key={r._id} className={rowClass}>
                <Td>{leaveTypeName(typeById[r.leaveTypeId], locale)}</Td>
                <Td>{formatDay(r.startDate, locale)}{r.endDate.slice(0, 10) !== r.startDate.slice(0, 10) && <> – {formatDay(r.endDate, locale)}</>}{r.unit === 'hours' && <span className="ms-1 text-xs text-slate-500" dir="ltr">{r.startTime}–{r.endTime}</span>}</Td>
                <Td><span dir="ltr">{r.unit === 'hours' ? t('hoursShort', 'hr', { n: r.hours ?? 0 }) : r.days}</span></Td>
                <Td><Badge tone={r.status === 'approved' ? 'green' : r.status === 'pending' ? 'amber' : r.status === 'rejected' ? 'red' : 'slate'}>{t(`leave_${r.status}`, 'hr')}</Badge>{r.status === 'pending' && r.step && <div className="mt-1 text-xs text-slate-500">{t(`waiting_${r.step}`, 'hr')}</div>}</Td>
                <Td align="end">{r.canCancel && <Button size="sm" variant="ghost" loading={cancel.isPending} onClick={() => cancel.mutate(r._id)}>{t('cancelRequest', 'hr')}</Button>}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {adding && q.data && <MyLeaveDialog companyId={companyId} types={q.data.types} onClose={() => setAdding(false)} />}
    </Card>
  );
}

function MyLeaveDialog({ companyId, types, onClose }: { companyId: string; types: Array<{ _id: string; name: { en: string; ar: string }; requiresAttachment: boolean; halfDayAllowed: boolean; unit?: 'days' | 'hours' }>; onClose: () => void }) {
  const { t, locale } = useLocale();
  const create = useRequestMyLeave(companyId);
  const [f, setF] = useState({ leaveTypeId: types[0]?._id || '', startDate: todayKey(), endDate: todayKey(), halfDay: '', reason: '', startTime: '15:00', endTime: '17:00' });
  const type = types.find((x) => x._id === f.leaveTypeId);
  const hourly = type?.unit === 'hours';
  const single = hourly || f.startDate === f.endDate;
  return (
    <Dialog open onClose={onClose} title={t('newLeaveRequest', 'hr')}
      footer={<><Button onClick={onClose}>{t('cancel', 'hr')}</Button><Button variant="primary" loading={create.isPending} disabled={!!type?.requiresAttachment} onClick={() => create.mutate({ leaveTypeId: f.leaveTypeId, startDate: f.startDate, endDate: hourly ? f.startDate : f.endDate, halfDay: !hourly && single && f.halfDay ? (f.halfDay as 'am' | 'pm') : null, reason: f.reason.trim(), ...(hourly ? { startTime: f.startTime, endTime: f.endTime } : {}) }, { onSuccess: onClose })}>{t('submitRequest', 'hr')}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormError message={create.error?.message} className="sm:col-span-2" />
        <div className="sm:col-span-2"><Field label={t('leaveType', 'hr')} htmlFor="ml-type"><select id="ml-type" className={selectClass} value={f.leaveTypeId} onChange={(e) => setF((s) => ({ ...s, leaveTypeId: e.target.value }))}>{types.map((x) => <option key={x._id} value={x._id}>{leaveTypeName(x, locale)}</option>)}</select></Field></div>
        {type?.requiresAttachment && <p className="text-xs text-amber-700 sm:col-span-2">{t('attachmentViaHr', 'hr')}</p>}
        <Field label={t('from', 'hr')} htmlFor="ml-from"><input id="ml-from" type="date" className={inputClass} value={f.startDate} onChange={(e) => setF((s) => ({ ...s, startDate: e.target.value, endDate: s.endDate < e.target.value ? e.target.value : s.endDate }))} /></Field>
        {hourly ? (
          <div className="grid grid-cols-2 gap-2">
            <Field label={t('permitFrom', 'hr')} htmlFor="ml-tfrom"><input id="ml-tfrom" type="time" step={900} dir="ltr" className={inputClass} value={f.startTime} onChange={(e) => setF((s) => ({ ...s, startTime: e.target.value }))} /></Field>
            <Field label={t('permitTo', 'hr')} htmlFor="ml-tto"><input id="ml-tto" type="time" step={900} dir="ltr" className={inputClass} value={f.endTime} onChange={(e) => setF((s) => ({ ...s, endTime: e.target.value }))} /></Field>
          </div>
        ) : (
          <Field label={t('to', 'hr')} htmlFor="ml-to"><input id="ml-to" type="date" min={f.startDate} className={inputClass} value={f.endDate} onChange={(e) => setF((s) => ({ ...s, endDate: e.target.value }))} /></Field>
        )}
        {!hourly && single && type?.halfDayAllowed && (
          <Field label={t('halfDay', 'hr')} htmlFor="ml-half" optional><select id="ml-half" className={selectClass} value={f.halfDay} onChange={(e) => setF((s) => ({ ...s, halfDay: e.target.value }))}><option value="">{t('fullDay', 'hr')}</option><option value="am">{t('half_am', 'hr')}</option><option value="pm">{t('half_pm', 'hr')}</option></select></Field>
        )}
        <div className="sm:col-span-2"><Field label={t('reason', 'hr')} htmlFor="ml-reason" optional><textarea id="ml-reason" className={textareaClass} value={f.reason} onChange={(e) => setF((s) => ({ ...s, reason: e.target.value }))} /></Field></div>
        <p className="text-xs text-slate-500 sm:col-span-2">{t('workingDaysNote', 'hr')}</p>
      </div>
    </Dialog>
  );
}

function MyPayslipsTab({ companyId }: { companyId: string }) {
  const { t, locale } = useLocale();
  const q = useMyPayslips(companyId);
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Card>
      {!q.data?.length ? <EmptyState icon={<Banknote className="size-6" />} title={t('noPayslips', 'hr')} text={t('noPayslipsText', 'hr')} /> : (
        <Table minWidth={480}>
          <thead><tr><Th>{t('month', 'hr')}</Th><Th>{t('gross', 'hr')}</Th><Th>{t('netPay', 'hr')}</Th></tr></thead>
          <tbody>
            {q.data.map((p) => (
              <tr key={p._id} className={`${rowClass} cursor-pointer`} onClick={() => setOpen(p._id)}>
                <Td><span className="font-medium">{monthLabel(p.month, locale)}</span></Td>
                <Td>{formatPiasters(p.gross, locale)}</Td>
                <Td><b>{formatPiasters(p.net, locale)}</b></Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {open && <PayslipDialog companyId={companyId} id={open} self onClose={() => setOpen(null)} />}
    </Card>
  );
}

const LETTERS = ['salary_certificate', 'experience', 'to_whom_it_may_concern', 'other'];
const FIELDS = ['fullName', 'fullNameAr', 'nationalId', 'bankName', 'accountName', 'account'];

function MyRequestsTab({ companyId }: { companyId: string }) {
  const { t, locale } = useLocale();
  const q = useMySelfRequests(companyId);
  const [adding, setAdding] = useState(false);
  return (
    <Card>
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
        <p className="text-sm text-slate-500">{t('requestsHelp', 'hr')}</p>
        <Button size="sm" variant="primary" icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>{t('newRequest', 'hr')}</Button>
      </div>
      {!q.data?.length ? <EmptyState icon={<Inbox className="size-6" />} title={t('noRequests', 'hr')} /> : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {q.data.map((r) => (
            <li key={r._id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
              <div>
                <div className="font-medium">{r.kind === 'letter' ? t(`letter_${r.letterType}`, 'hr') : t('dataChange', 'hr')}</div>
                <div className="text-xs text-slate-500">
                  {r.kind === 'data_change' ? Object.keys(r.changes).map((k) => t(`change_${k}`, 'hr')).join('، ') : r.purpose}
                  {' · '}{formatDay(r.createdAt, locale)}{r.note ? ` · ${r.note}` : ''}
                </div>
              </div>
              <Badge tone={r.status === 'approved' || r.status === 'done' ? 'green' : r.status === 'rejected' ? 'red' : 'amber'}>{t(`req_${r.status}`, 'hr')}</Badge>
            </li>
          ))}
        </ul>
      )}
      {adding && <RequestDialog companyId={companyId} onClose={() => setAdding(false)} />}
    </Card>
  );
}

function RequestDialog({ companyId, onClose }: { companyId: string; onClose: () => void }) {
  const { t } = useLocale();
  const create = useCreateMyRequest(companyId);
  const [kind, setKind] = useState<'letter' | 'data_change'>('letter');
  const [letterType, setLetterType] = useState('salary_certificate');
  const [purpose, setPurpose] = useState('');
  const [changes, setChanges] = useState<Record<string, string>>({});
  const filled = Object.fromEntries(Object.entries(changes).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v));
  const ok = kind === 'letter' || Object.keys(filled).length > 0;
  return (
    <Dialog open onClose={onClose} title={t('newRequest', 'hr')}
      footer={<><Button onClick={onClose}>{t('cancel', 'hr')}</Button><Button variant="primary" disabled={!ok} loading={create.isPending} onClick={() => create.mutate(kind === 'letter' ? { kind, letterType, purpose: purpose.trim() } : { kind, changes: filled, purpose: purpose.trim() }, { onSuccess: onClose })}>{t('submitRequest', 'hr')}</Button></>}>
      <div className="space-y-4">
        {create.error && <p role="alert" className="text-sm text-rose-600">{create.error.message}</p>}
        <Field label={t('requestKind', 'hr')} htmlFor="rq-kind">
          <select id="rq-kind" className={selectClass} value={kind} onChange={(e) => setKind(e.target.value as 'letter' | 'data_change')}>
            <option value="letter">{t('kindLetter', 'hr')}</option>
            <option value="data_change">{t('dataChange', 'hr')}</option>
          </select>
        </Field>
        {kind === 'letter' ? (
          <>
            <Field label={t('letterType', 'hr')} htmlFor="rq-letter"><select id="rq-letter" className={selectClass} value={letterType} onChange={(e) => setLetterType(e.target.value)}>{LETTERS.map((x) => <option key={x} value={x}>{t(`letter_${x}`, 'hr')}</option>)}</select></Field>
            <Field label={t('letterPurpose', 'hr')} htmlFor="rq-purpose" optional><input id="rq-purpose" className={inputClass} value={purpose} onChange={(e) => setPurpose(e.target.value)} /></Field>
          </>
        ) : (
          <>
            <p className="text-xs text-slate-500">{t('dataChangeHint', 'hr')}</p>
            {FIELDS.map((k) => (
              <Field key={k} label={t(`change_${k}`, 'hr')} htmlFor={`rq-${k}`} optional>
                <input id={`rq-${k}`} className={inputClass} dir={k === 'fullNameAr' ? 'rtl' : k === 'fullName' || k === 'nationalId' || k === 'account' ? 'ltr' : undefined} value={changes[k] || ''} onChange={(e) => setChanges((c) => ({ ...c, [k]: e.target.value }))} autoComplete="off" />
              </Field>
            ))}
            <Field label={t('reason', 'hr')} htmlFor="rq-reason" optional><input id="rq-reason" className={inputClass} value={purpose} onChange={(e) => setPurpose(e.target.value)} /></Field>
          </>
        )}
      </div>
    </Dialog>
  );
}

function ProfileTab({ companyId }: { companyId: string }) {
  const { t, locale } = useLocale();
  const me = useMe(companyId);
  const save = useUpdateMe(companyId);
  const [editing, setEditing] = useState(false);
  const d = me.data;
  const [f, setF] = useState({ phone: '', address: '', name: '', relation: '', ephone: '' });
  if (!d) return null;
  const row = (label: string, value?: string | null, ltr = false) => (
    <div className="min-w-0"><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-0.5 text-sm" dir={ltr ? 'ltr' : undefined}>{value || '—'}</dd></div>
  );
  return (
    <Card className="space-y-5 p-5">
      {!editing ? (
        <>
          <dl className="grid gap-4 sm:grid-cols-3">
            {row(t('fullName', 'hr'), locale === 'ar' ? d.fullNameAr || d.fullName : d.fullName)}
            {row(t('jobTitle', 'hr'), d.current?.jobTitle)}
            {row(t('hireDate', 'hr'), formatDay(d.hireDate, locale))}
            {row(t('email', 'hr'), d.email, true)}
            {row(t('phone', 'hr'), d.phone, true)}
            {row(t('address', 'hr'), d.address)}
            {row(t('nationalId', 'hr'), d.nationalId, true)}
            {row(t('bankName', 'hr'), d.bank?.bankName)}
            {row(t('accountNumber', 'hr'), d.bank?.account, true)}
            {row(t('emergencyContact', 'hr'), [d.emergencyContact?.name, d.emergencyContact?.relation, d.emergencyContact?.phone].filter(Boolean).join(' · '))}
          </dl>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => { setF({ phone: d.phone, address: d.address, name: d.emergencyContact?.name || '', relation: d.emergencyContact?.relation || '', ephone: d.emergencyContact?.phone || '' }); setEditing(true); }}>{t('editContact', 'hr')}</Button>
          </div>
          <p className="text-xs text-slate-500">{t('identityViaRequest', 'hr')}</p>
        </>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {save.error && <p role="alert" className="text-sm text-rose-600 sm:col-span-2">{save.error.message}</p>}
          <Field label={t('phone', 'hr')} htmlFor="me-phone"><input id="me-phone" dir="ltr" className={inputClass} value={f.phone} onChange={(e) => setF((s) => ({ ...s, phone: e.target.value }))} /></Field>
          <Field label={t('address', 'hr')} htmlFor="me-address"><input id="me-address" className={inputClass} value={f.address} onChange={(e) => setF((s) => ({ ...s, address: e.target.value }))} /></Field>
          <Field label={t('contactName', 'hr')} htmlFor="me-ecn"><input id="me-ecn" className={inputClass} value={f.name} onChange={(e) => setF((s) => ({ ...s, name: e.target.value }))} /></Field>
          <Field label={t('relation', 'hr')} htmlFor="me-ecr"><input id="me-ecr" className={inputClass} value={f.relation} onChange={(e) => setF((s) => ({ ...s, relation: e.target.value }))} /></Field>
          <Field label={t('phone', 'hr')} htmlFor="me-ecp"><input id="me-ecp" dir="ltr" className={inputClass} value={f.ephone} onChange={(e) => setF((s) => ({ ...s, ephone: e.target.value }))} /></Field>
          <div className="flex gap-2 sm:col-span-2">
            <Button onClick={() => setEditing(false)}>{t('cancel', 'hr')}</Button>
            <Button variant="primary" loading={save.isPending} onClick={() => save.mutate({ phone: f.phone.trim(), address: f.address.trim(), emergencyContact: { name: f.name.trim(), relation: f.relation.trim(), phone: f.ephone.trim() } }, { onSuccess: () => setEditing(false) })}>{t('save', 'hr')}</Button>
          </div>
        </div>
      )}
    </Card>
  );
}

function MyPerformanceTab({ companyId, employeeId }: { companyId: string; employeeId: string }) {
  const { t } = useLocale();
  const q = useMyReviews(companyId);
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="space-y-6">
      <PeerRequestsList companyId={companyId} />
      <Card>
        <h3 className="border-b border-slate-200 p-4 text-sm font-semibold dark:border-slate-800">{t('myReviews', 'hr')}</h3>
        {!q.data?.length ? <EmptyState icon={<Gauge className="size-6" />} title={t('noReviewsYet', 'hr')} /> : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {q.data.map((r) => (
              <li key={r._id}>
                <button type="button" onClick={() => setOpen(r._id)} className="flex w-full items-center justify-between gap-3 p-4 text-start text-sm hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <span className="font-medium">{r.cycleName}</span>
                  <Badge tone={r.selfSubmittedAt ? 'green' : 'amber'}>{r.selfSubmittedAt ? t('selfDone', 'hr') : t('selfPending', 'hr')}</Badge>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <GoalsList companyId={companyId} employeeId={employeeId} canManage={false} />
      {open && <ReviewDialog companyId={companyId} id={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function MyAssetsCard({ companyId }: { companyId: string }) {
  const { t } = useLocale();
  const q = useMyAssets(companyId);
  const ack = useAcknowledgeAsset(companyId);
  const held = (q.data || []).filter((a) => !a.returnedAt);
  if (!held.length) return null;
  return (
    <Card className="space-y-3 p-5 lg:col-span-2">
      <h2 className="text-sm font-semibold">{t('myAssets', 'hr')}</h2>
      <ul className="space-y-2 text-sm">
        {held.map((a) => (
          <li key={a._id} className="flex flex-wrap items-center justify-between gap-2">
            <span>{a.asset?.name}{a.asset?.serial ? <span className="ms-2 font-mono text-xs text-slate-500" dir="ltr">{a.asset.serial}</span> : null}</span>
            {a.acknowledgedAt ? <Badge tone="green">{t('acknowledged', 'hr')}</Badge> : <Button size="sm" loading={ack.isPending} onClick={() => ack.mutate(a._id)}>{t('confirmReceipt', 'hr')}</Button>}
          </li>
        ))}
      </ul>
    </Card>
  );
}
