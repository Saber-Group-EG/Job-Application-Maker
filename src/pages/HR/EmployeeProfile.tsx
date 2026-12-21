// HR: one employee. Tabs: Overview, Job history (effective-dated changes),
// Documents (comes with HR item 7), Activity (audit trail).
import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { Banknote, Briefcase, DoorOpen, Link2, Gauge, ListChecks, Package, Send, CalendarDays, Clock, FileText, History, Pencil, Plus, ScrollText, UserRound } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { useAuth } from '../../context/AuthContext';
import { CompanyPickerState, useCompanyFromUrl } from '../../components/common/CompanyPicker';
import { useAddHistoryChange, useDecideProbation, useEmployee, useEmployeeAudit, useEmployees, useUpdateEmployee } from '../../hooks/queries/useEmployees';
import { useDepartments } from '../../hooks/queries/useDepartments';
import { useInviteEmployee } from '../../hooks/queries/useSelfService';
import { copyInviteLink } from '../../utils/copyInviteLink';
import { hrService } from '../../services/hrService';
import { usePositions } from '../../hooks/queries/useOrgStructure';
import EmployeeFormDialog from '../../components/hr/EmployeeFormDialog';
import EmployeeLeaveTab from '../../components/hr/EmployeeLeaveTab';
import EmployeeDocumentsTab from '../../components/hr/EmployeeDocumentsTab';
import EmployeeOnboardingTab from '../../components/hr/EmployeeOnboardingTab';
import EmployeePerformanceTab from '../../components/hr/EmployeePerformanceTab';
import { EmployeeAssetsTab, EmployeeOffboardingTab } from '../../components/hr/EmployeeAssetsOffboarding';
import EmployeePayTab from '../../components/hr/EmployeePayTab';
import EmployeeAttendanceTab from '../../components/hr/EmployeeAttendanceTab';
import { EmployeeStatusBadge } from '../../components/hr/EmployeeStatusBadge';
import { departmentLabel, formatDay, formatSalary, positionLabel } from '../../utils/hrFormat';
import {
  BackLink, Badge, Button, Card, Dialog, EmptyState, ErrorState, Field, PageShell, SectionTitle, SkeletonRows, TabBar,
  Table, Td, Th, inputClass, rowClass, selectClass,
} from '../promos/components/PromoUI';
import { EMPLOYMENT_TYPES, type Employee, type HistoryRow, type Position } from '../../types/hr';

type Tab = 'overview' | 'history' | 'pay' | 'leave' | 'attendance' | 'performance' | 'onboarding' | 'documents' | 'assets' | 'offboarding' | 'activity';

function Info({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="mt-0.5 break-words text-sm text-slate-900 dark:text-white">{children || '—'}</dd>
    </div>
  );
}

const todayKey = () => new Date().toISOString().slice(0, 10);

export default function EmployeeProfile() {
  const { id = '' } = useParams();
  const { t, locale } = useLocale();
  const { hasPermission } = useAuth();
  const navigate = useNavigate();
  const companyId = useCompanyFromUrl();
  const [params] = useSearchParams();
  const [tab, setTab] = useState<Tab>(() => (params.get('tab') as Tab) || 'overview');
  const [editing, setEditing] = useState(false);
  const [changing, setChanging] = useState(false);
  const { data: emp, isLoading, isError, error, refetch } = useEmployee(companyId, id);
  const { data: departments = [] } = useDepartments(companyId || undefined, { enabled: !!companyId });
  const { data: people } = useEmployees(companyId, { limit: 200, status: '' });
  const update = useUpdateEmployee(companyId, id);
  const invite = useInviteEmployee(companyId);
  const { data: allPositions = [] } = usePositions(companyId);
  const canWrite = hasPermission('Employee Management', 'write');
  const canLeave = hasPermission('Leave Management', 'read');
  const canPay = hasPermission('Payroll Management', 'read') && hasPermission('Employee Sensitive Data', 'read');
  const canAttendance = hasPermission('Attendance Management', 'read');

  const depById = useMemo(() => Object.fromEntries((departments as Array<{ _id: string; name?: { en?: string; ar?: string } }>).map((d) => [d._id, d])), [departments]);
  const nameById = useMemo(
    () => Object.fromEntries((people?.data || []).map((p) => [p._id, locale === 'ar' ? p.fullNameAr || p.fullName : p.fullName])),
    [people, locale]
  );

  const back = <BackLink onClick={() => navigate(`/employees?company=${companyId ?? ''}`)}>{t('employees', 'hr')}</BackLink>;

  if (!companyId) return <PageShell title={t('employees', 'hr')} back={back}><CompanyPickerState /></PageShell>;
  if (isError) return <PageShell title={t('employees', 'hr')} back={back}><Card><ErrorState error={error} onRetry={() => refetch()} /></Card></PageShell>;
  if (isLoading || !emp) return <PageShell title="…" back={back}><Card><table className="w-full"><tbody><SkeletonRows rows={5} cols={3} /></tbody></table></Card></PageShell>;

  const cur = emp.current;
  const displayName = locale === 'ar' ? emp.fullNameAr || emp.fullName : emp.fullName;

  return (
    <PageShell
      back={back}
      title={
        <span className="flex flex-wrap items-center gap-3">
          {displayName}
          <EmployeeStatusBadge status={emp.status} />
        </span>
      }
      subtitle={[cur?.jobTitle, cur?.departmentId ? departmentLabel(depById[cur.departmentId], locale) : null, emp.employeeNo != null ? `#${emp.employeeNo}` : null].filter(Boolean).join(' · ')}
      actions={
        canWrite && (
          <>
            {emp.status === 'terminated' ? (
              <Badge tone="slate">{t('status_terminated', 'hr')}</Badge>
            ) : emp.userId && emp.invitePending ? (
              <>
                <Badge tone="amber">{t('invitePendingBadge', 'hr')}</Badge>
                <Button icon={<Send className="size-4" />} loading={invite.isPending} onClick={() => invite.mutate(emp._id)}>{t('inviteResendShort', 'hr')}</Button>
                <Button icon={<Link2 className="size-4" />} onClick={() => copyInviteLink(() => hrService.employeeInviteLink(companyId!, emp._id), t)}>{t('inviteCopyLink', 'users')}</Button>
              </>
            ) : emp.userId ? (
              <Badge tone="green">{t('hasAppLogin', 'hr')}</Badge>
            ) : (
              <Button icon={<Send className="size-4" />} loading={invite.isPending} disabled={!emp.email} title={!emp.email ? t('addEmailFirst', 'hr') : undefined} onClick={() => invite.mutate(emp._id)}>
                {t('inviteSelfService', 'hr')}
              </Button>
            )}
            <Button icon={<Pencil className="size-4" />} onClick={() => setEditing(true)}>{t('editPersonal', 'hr')}</Button>
          </>
        )
      }
    >
      {invite.error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{invite.error.message}</p>}
      {invite.data && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{invite.data.linkedExisting ? t('inviteLinked', 'hr') : invite.data.emailed ? t('inviteSent', 'hr') : t('inviteNotEmailed', 'hr')}</p>}
      <TabBar<Tab>
        ariaLabel={t('employeeTabs', 'hr')}
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'overview', label: t('tabOverview', 'hr'), icon: <UserRound className="size-4" /> },
          { value: 'history', label: t('tabHistory', 'hr'), icon: <History className="size-4" /> },
          ...(canPay ? [{ value: 'pay' as Tab, label: t('tabPay', 'hr'), icon: <Banknote className="size-4" /> }] : []),
          ...(canLeave ? [{ value: 'leave' as Tab, label: t('leave', 'hr'), icon: <CalendarDays className="size-4" /> }] : []),
          ...(canAttendance ? [{ value: 'attendance' as Tab, label: t('attendance', 'hr'), icon: <Clock className="size-4" /> }] : []),
          { value: 'performance', label: t('performance', 'hr'), icon: <Gauge className="size-4" /> },
          { value: 'onboarding', label: t('onboarding', 'hr'), icon: <ListChecks className="size-4" /> },
          { value: 'documents', label: t('tabDocuments', 'hr'), icon: <FileText className="size-4" /> },
          { value: 'assets', label: t('assets', 'hr'), icon: <Package className="size-4" /> },
          { value: 'offboarding', label: t('offboarding', 'hr'), icon: <DoorOpen className="size-4" /> },
          { value: 'activity', label: t('tabActivity', 'hr'), icon: <ScrollText className="size-4" /> },
        ]}
      />

      {tab === 'overview' && (
        <Overview
          companyId={companyId}
          canWrite={canWrite}
          emp={emp}
          depName={(d) => departmentLabel(depById[d], locale)}
          posName={(p) => positionLabel(allPositions.find((x) => x._id === p), locale)}
          managerName={(m) => nameById[m]}
        />
      )}

      {tab === 'history' && (
        <Card>
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
            <SectionTitle icon={<Briefcase className="size-4" />}>{t('tabHistory', 'hr')}</SectionTitle>
            {canWrite && <Button size="sm" variant="primary" icon={<Plus className="size-4" />} onClick={() => setChanging(true)}>{t('recordChange', 'hr')}</Button>}
          </div>
          <HistoryTable rows={emp.history || []} depName={(d) => departmentLabel(depById[d], locale)} managerName={(m) => nameById[m]} />
        </Card>
      )}

      {tab === 'pay' && <EmployeePayTab companyId={companyId} employeeId={id} basic={cur?.salary ?? null} />}
      {tab === 'performance' && <EmployeePerformanceTab companyId={companyId} employeeId={id} />}
      {tab === 'onboarding' && <EmployeeOnboardingTab companyId={companyId} employeeId={id} />}
      {tab === 'leave' && <EmployeeLeaveTab companyId={companyId} employeeId={id} />}
      {tab === 'attendance' && <EmployeeAttendanceTab companyId={companyId} employeeId={id} />}

      {tab === 'documents' && <EmployeeDocumentsTab companyId={companyId} employeeId={id} />}

      {tab === 'assets' && <EmployeeAssetsTab companyId={companyId} employeeId={id} />}
      {tab === 'offboarding' && <EmployeeOffboardingTab companyId={companyId} employeeId={id} />}
      {tab === 'activity' && <Activity companyId={companyId} id={id} />}

      {editing && (
        <EmployeeFormDialog
          open
          mode="edit"
          companyId={companyId}
          initial={{ ...emp, status: undefined, job: undefined }}
          onClose={() => { setEditing(false); update.reset(); }}
          submitting={update.isPending}
          error={update.error?.message}
          onSubmit={(body) => update.mutate(body, { onSuccess: () => setEditing(false) })}
        />
      )}
      {changing && (
        <ChangeDialog
          companyId={companyId}
          emp={emp}
          departments={departments as Array<{ _id: string; name?: { en?: string; ar?: string } }>}
          people={(people?.data || []).filter((p) => p._id !== emp._id)}
          onClose={() => setChanging(false)}
        />
      )}
    </PageShell>
  );
}

function Overview({ companyId, canWrite, emp, depName, posName, managerName }: { companyId: string; canWrite: boolean; emp: Employee; depName: (id: string) => string; posName: (id: string) => string; managerName: (id: string) => string | undefined }) {
  const { t, locale } = useLocale();
  const cur = emp.current;
  const showProbation = emp.status !== 'terminated' && ((emp.probation && emp.probation.status !== 'none') || canWrite);
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {showProbation && <ProbationCard companyId={companyId} emp={emp} canWrite={canWrite} />}
      <Card className="p-5">
        <SectionTitle icon={<Briefcase className="size-4" />}>{t('currentJob', 'hr')}</SectionTitle>
        <dl className="mt-4 grid grid-cols-2 gap-4">
          <Info label={t('jobTitle', 'hr')}>{cur?.jobTitle}</Info>
          <Info label={t('department', 'hr')}>{cur?.departmentId ? depName(cur.departmentId) : null}</Info>
          <Info label={t('position', 'hr')}>{cur?.positionId ? posName(cur.positionId) : null}</Info>
          <Info label={t('manager', 'hr')}>{cur?.managerId ? managerName(cur.managerId) || '…' : null}</Info>
          <Info label={t('employmentType', 'hr')}>{cur?.employmentType ? t(`type_${cur.employmentType}`, 'hr') : null}</Info>
          <Info label={t('salaryMonthly', 'hr')}>
            {cur?.salaryHidden ? <span className="text-slate-400">{t('hiddenNoPermission', 'hr')}</span> : formatSalary(cur?.salary, cur?.currency || 'EGP', locale)}
          </Info>
          <Info label={t('workLocation', 'hr')}>{cur?.workLocation}</Info>
          <Info label={t('hireDate', 'hr')}>{formatDay(emp.hireDate, locale)}</Info>
          <Info label={t('since', 'hr')}>{formatDay(cur?.effectiveFrom, locale)}</Info>
        </dl>
      </Card>
      <Card className="p-5">
        <SectionTitle icon={<UserRound className="size-4" />}>{t('personal', 'hr')}</SectionTitle>
        <dl className="mt-4 grid grid-cols-2 gap-4">
          <Info label={t('fullName', 'hr')}>{emp.fullName}</Info>
          <Info label={t('fullNameAr', 'hr')}>{emp.fullNameAr}</Info>
          <Info label={t('email', 'hr')}><span dir="ltr">{emp.email}</span></Info>
          <Info label={t('phone', 'hr')}><span dir="ltr">{emp.phone}</span></Info>
          <Info label={t('gender', 'hr')}>{emp.gender ? t(emp.gender, 'hr') : null}</Info>
          <Info label={t('birthDate', 'hr')}>{emp.birthDate ? formatDay(emp.birthDate, locale) : null}</Info>
          <Info label={t('nationality', 'hr')}>{emp.nationality}</Info>
          <Info label={t('nationalId', 'hr')}><span dir="ltr">{emp.nationalId}</span></Info>
          <div className="col-span-2"><Info label={t('address', 'hr')}>{emp.address}</Info></div>
        </dl>
      </Card>
      <Card className="p-5">
        <SectionTitle>{t('emergencyContact', 'hr')}</SectionTitle>
        <dl className="mt-4 grid grid-cols-3 gap-4">
          <Info label={t('contactName', 'hr')}>{emp.emergencyContact?.name}</Info>
          <Info label={t('relation', 'hr')}>{emp.emergencyContact?.relation}</Info>
          <Info label={t('phone', 'hr')}><span dir="ltr">{emp.emergencyContact?.phone}</span></Info>
        </dl>
      </Card>
      <Card className="p-5">
        <SectionTitle>{t('bank', 'hr')}</SectionTitle>
        <dl className="mt-4 grid grid-cols-3 gap-4">
          <Info label={t('bankName', 'hr')}>{emp.bank?.bankName}</Info>
          <Info label={t('accountName', 'hr')}>{emp.bank?.accountName}</Info>
          <Info label={t('accountNumber', 'hr')}><span dir="ltr">{emp.bank?.account}</span></Info>
        </dl>
        {emp.nationalIdMasked && <p className="mt-4 text-xs text-slate-500">{t('maskedNote', 'hr')}</p>}
      </Card>
    </div>
  );
}

function HistoryTable({ rows, depName, managerName }: { rows: HistoryRow[]; depName: (id: string) => string; managerName: (id: string) => string | undefined }) {
  const { t, locale } = useLocale();
  const today = todayKey();
  const sorted = [...rows].sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
  const state = (r: HistoryRow) => {
    const from = r.effectiveFrom.slice(0, 10);
    const to = r.effectiveTo?.slice(0, 10);
    if (from > today) return <Badge tone="blue">{t('scheduled', 'hr')}</Badge>;
    if (!to || to > today) return <Badge tone="green">{t('currentRow', 'hr')}</Badge>;
    return null;
  };
  return (
    <Table minWidth={900}>
      <thead>
        <tr>
          <Th>{t('from', 'hr')}</Th>
          <Th>{t('to', 'hr')}</Th>
          <Th>{t('jobTitle', 'hr')}</Th>
          <Th>{t('department', 'hr')}</Th>
          <Th>{t('manager', 'hr')}</Th>
          <Th>{t('salaryMonthly', 'hr')}</Th>
          <Th>{t('reason', 'hr')}</Th>
        </tr>
      </thead>
      <tbody>
        {sorted.map((r) => (
          <tr key={r._id} className={rowClass}>
            <Td>
              <div className="flex flex-col gap-1">
                {formatDay(r.effectiveFrom, locale)}
                {state(r)}
              </div>
            </Td>
            {/* effectiveTo is exclusive: show the last day of the row. */}
            <Td>{r.effectiveTo ? formatDay(new Date(new Date(r.effectiveTo).getTime() - 86400000).toISOString(), locale) : '—'}</Td>
            <Td>{r.jobTitle || '—'}</Td>
            <Td>{r.departmentId ? depName(r.departmentId) || '—' : '—'}</Td>
            <Td>{r.managerId ? managerName(r.managerId) || '…' : '—'}</Td>
            <Td>{r.salaryHidden ? <span className="text-slate-400">•••</span> : formatSalary(r.salary, r.currency, locale)}</Td>
            <Td>{r.reason === 'hire' ? t('reasonHire', 'hr') : r.reason || '—'}</Td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

// Probation: when it ends, and HR's decision (confirm, or move the end day).
function ProbationCard({ companyId, emp, canWrite }: { companyId: string; emp: Employee; canWrite: boolean }) {
  const { t, locale } = useLocale();
  const decide = useDecideProbation(companyId, emp._id);
  const p = emp.probation || { endDate: null, status: 'none' as const, decidedAt: null, note: '' };
  const [extending, setExtending] = useState(false);
  const [endDate, setEndDate] = useState(p.endDate ? p.endDate.slice(0, 10) : '');
  const today = todayKey();
  const ended = p.status === 'pending' && p.endDate && p.endDate.slice(0, 10) <= today;
  const daysLeft = p.endDate ? Math.round((Date.parse(p.endDate.slice(0, 10)) - Date.parse(today)) / 86400000) : null;
  return (
    <Card className="p-5 lg:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionTitle icon={<CalendarDays className="size-4" />}>{t('probation', 'hr')}</SectionTitle>
        {p.status === 'pending' && (ended ? <Badge tone="red">{t('probationDecisionDue', 'hr')}</Badge> : <Badge tone="amber">{t('probationDaysLeft', 'hr', { count: daysLeft ?? 0 })}</Badge>)}
        {p.status === 'confirmed' && <Badge tone="green">{t('probationConfirmed', 'hr')}</Badge>}
      </div>
      {decide.error && <p role="alert" className="mt-3 text-sm text-rose-600">{decide.error.message}</p>}
      <div className="mt-4 flex flex-wrap items-end gap-4">
        <dl className="grid grow grid-cols-2 gap-4 sm:grid-cols-3">
          <Info label={t('probationEnds', 'hr')}>{p.endDate ? formatDay(p.endDate, locale) : null}</Info>
          {p.decidedAt && <Info label={t('probationDecided', 'hr')}>{formatDay(p.decidedAt, locale)}</Info>}
          {p.note && <Info label={t('note', 'hr')}>{p.note}</Info>}
        </dl>
        {canWrite && !extending && (
          <div className="flex flex-wrap gap-2">
            {p.status === 'pending' && (
              <Button size="sm" variant="primary" loading={decide.isPending} onClick={() => decide.mutate({ action: 'confirm' })}>{t('probationConfirm', 'hr')}</Button>
            )}
            <Button size="sm" onClick={() => setExtending(true)}>{p.status === 'pending' ? t('probationExtend', 'hr') : t('probationSet', 'hr')}</Button>
          </div>
        )}
        {canWrite && extending && (
          <div className="flex flex-wrap items-end gap-2">
            <Field label={t('probationEnds', 'hr')} htmlFor="prob-end">
              <input id="prob-end" type="date" className={inputClass} value={endDate} min={emp.hireDate.slice(0, 10)} onChange={(e) => setEndDate(e.target.value)} />
            </Field>
            <Button size="sm" onClick={() => setExtending(false)}>{t('cancel', 'hr')}</Button>
            <Button size="sm" variant="primary" disabled={!endDate} loading={decide.isPending} onClick={() => decide.mutate({ action: 'extend', endDate }, { onSuccess: () => setExtending(false) })}>{t('save', 'hr')}</Button>
          </div>
        )}
      </div>
      {p.status === 'none' && !extending && <p className="mt-3 text-sm text-slate-500">{t('probationNone', 'hr')}</p>}
    </Card>
  );
}

// Monthly salary outside the position's pay range (same currency): a warning, not a block.
const outsidePayRange = (salary: number | null, currency: string, position?: Position | null) => {
  const r = position?.payRange;
  if (salary == null || !r || (r.min == null && r.max == null) || (r.currency || 'EGP') !== (currency || 'EGP').toUpperCase()) return null;
  return (r.min != null && salary < r.min) || (r.max != null && salary > r.max) ? r : null;
};

function ChangeDialog({
  companyId,
  emp,
  departments,
  people,
  onClose,
}: {
  companyId: string;
  emp: Employee;
  departments: Array<{ _id: string; name?: { en?: string; ar?: string } }>;
  people: Employee[];
  onClose: () => void;
}) {
  const { t, locale } = useLocale();
  const { hasPermission } = useAuth();
  const canSalary = hasPermission('Employee Sensitive Data', 'write');
  const add = useAddHistoryChange(companyId, emp._id);
  const { data: positions = [] } = usePositions(companyId);
  const cur = emp.current;
  const [f, setF] = useState({
    effectiveFrom: todayKey(),
    jobTitle: cur?.jobTitle || '',
    departmentId: cur?.departmentId || '',
    positionId: cur?.positionId || '',
    managerId: cur?.managerId || '',
    employmentType: cur?.employmentType || 'full_time',
    workLocation: cur?.workLocation || '',
    salary: cur?.salary != null ? String(cur.salary) : '',
    currency: cur?.currency || 'EGP',
    reason: '',
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));

  const submit = () => {
    // Send only what changed; the rest carries forward from the row in force.
    const body: Record<string, unknown> = { effectiveFrom: f.effectiveFrom, reason: f.reason.trim() };
    if (f.jobTitle !== (cur?.jobTitle || '')) body.jobTitle = f.jobTitle.trim();
    if (f.departmentId !== (cur?.departmentId || '')) body.departmentId = f.departmentId || null;
    if (f.positionId !== (cur?.positionId || '')) body.positionId = f.positionId || null;
    if (f.managerId !== (cur?.managerId || '')) body.managerId = f.managerId || null;
    if (f.employmentType !== (cur?.employmentType || 'full_time')) body.employmentType = f.employmentType;
    if (f.workLocation !== (cur?.workLocation || '')) body.workLocation = f.workLocation.trim();
    if (canSalary && f.salary !== (cur?.salary != null ? String(cur.salary) : '')) body.salary = f.salary === '' ? null : Number(f.salary);
    if (canSalary && f.currency.toUpperCase() !== (cur?.currency || 'EGP')) body.currency = f.currency.toUpperCase();
    add.mutate(body as never, { onSuccess: onClose });
  };

  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title={t('recordChange', 'hr')}
      description={t('recordChangeText', 'hr')}
      footer={
        <>
          <Button onClick={onClose}>{t('cancel', 'hr')}</Button>
          <Button variant="primary" loading={add.isPending} onClick={submit}>{t('save', 'hr')}</Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {add.error && <p role="alert" className="text-sm text-rose-600 sm:col-span-2">{add.error.message}</p>}
        <Field label={t('effectiveFrom', 'hr')} htmlFor="chg-from" hint={t('effectiveFromHint', 'hr')}>
          <input id="chg-from" type="date" className={inputClass} value={f.effectiveFrom} onChange={set('effectiveFrom')} />
        </Field>
        <Field label={t('jobTitle', 'hr')} htmlFor="chg-title">
          <input id="chg-title" className={inputClass} value={f.jobTitle} onChange={set('jobTitle')} />
        </Field>
        <Field label={t('department', 'hr')} htmlFor="chg-dep">
          <select id="chg-dep" className={selectClass} value={f.departmentId} onChange={set('departmentId')}>
            <option value="">—</option>
            {departments.map((d) => <option key={d._id} value={d._id}>{departmentLabel(d, locale)}</option>)}
          </select>
        </Field>
        <Field label={t('position', 'hr')} htmlFor="chg-pos">
          <select
            id="chg-pos"
            className={selectClass}
            value={f.positionId}
            onChange={(e) => {
              const pos = positions.find((p) => p._id === e.target.value);
              setF((s) => ({ ...s, positionId: e.target.value, departmentId: pos?.departmentId || s.departmentId, jobTitle: pos ? positionLabel(pos, locale) : s.jobTitle }));
            }}
          >
            <option value="">—</option>
            {positions
              .filter((p) => !f.departmentId || !p.departmentId || p.departmentId === f.departmentId)
              .map((p) => <option key={p._id} value={p._id}>{positionLabel(p, locale)}</option>)}
          </select>
        </Field>
        <Field label={t('manager', 'hr')} htmlFor="chg-mgr">
          <select id="chg-mgr" className={selectClass} value={f.managerId} onChange={set('managerId')}>
            <option value="">—</option>
            {people.map((p) => <option key={p._id} value={p._id}>{locale === 'ar' ? p.fullNameAr || p.fullName : p.fullName}</option>)}
          </select>
        </Field>
        <Field label={t('employmentType', 'hr')} htmlFor="chg-type">
          <select id="chg-type" className={selectClass} value={f.employmentType} onChange={set('employmentType')}>
            {EMPLOYMENT_TYPES.map((v) => <option key={v} value={v}>{t(`type_${v}`, 'hr')}</option>)}
          </select>
        </Field>
        <Field label={t('workLocation', 'hr')} htmlFor="chg-loc">
          <input id="chg-loc" className={inputClass} value={f.workLocation} onChange={set('workLocation')} />
        </Field>
        {canSalary && (() => {
          const range = outsidePayRange(f.salary === '' ? null : Number(f.salary), f.currency, positions.find((p) => p._id === f.positionId));
          return range ? (
            <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800 sm:col-span-2 dark:bg-amber-500/10 dark:text-amber-300">
              {t('salaryOutsideRange', 'hr', { min: range.min ?? '—', max: range.max ?? '—', currency: range.currency })}
            </p>
          ) : null;
        })()}
        {canSalary && (
          <Field label={t('salaryMonthly', 'hr')} htmlFor="chg-salary">
            <div className="flex gap-2">
              <input id="chg-salary" type="number" min={0} step="0.01" dir="ltr" className={inputClass} value={f.salary} onChange={set('salary')} />
              <input aria-label={t('currency', 'hr')} dir="ltr" maxLength={3} className={`${inputClass} !w-24 uppercase`} value={f.currency} onChange={set('currency')} />
            </div>
          </Field>
        )}
        <div className="sm:col-span-2">
          <Field label={t('reason', 'hr')} htmlFor="chg-reason" optional>
            <input id="chg-reason" className={inputClass} value={f.reason} onChange={set('reason')} placeholder={t('reasonPlaceholder', 'hr')} />
          </Field>
        </div>
      </div>
    </Dialog>
  );
}

// Plain words for a raw code: "job_history_updated" -> "job history updated",
// "probation:confirm" -> "probation confirm", "managerId" -> "manager".
const humanize = (code: string) =>
  String(code || '')
    .replace(/Id$/, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_:.-]+/g, ' ')
    .trim()
    .toLowerCase();

type TFn = (key: string, ns?: string, params?: Record<string, string | number>) => string;
const auditLabel = (t: TFn, entity: string, action: string) => {
  const key = `audit_${entity}_${String(action).replace(/:/g, '_')}`;
  const v = t(key, 'hr');
  if (v !== key) return v;
  // No sentence for this pair: "<action> <thing>", each translated if we can.
  const a = t(`auditAction_${action.split(':').pop()}`, 'hr');
  const e = t(`auditEntity_${entity}`, 'hr');
  return `${a.startsWith('auditAction_') ? humanize(action) : a} ${e.startsWith('auditEntity_') ? humanize(entity) : e}`;
};
const fieldLabel = (t: TFn, k: string) => {
  const v = t(`field_${k}`, 'hr');
  return v === `field_${k}` ? humanize(k) : v;
};

function Activity({ companyId, id }: { companyId: string; id: string }) {
  const { t, locale } = useLocale();
  const { data = [], isLoading, isError, error, refetch } = useEmployeeAudit(companyId, id);
  if (isError) return <Card><ErrorState error={error} onRetry={() => refetch()} /></Card>;
  const fmt = (v: string) => new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(v));
  const changed = (b: Record<string, unknown> | null, a: Record<string, unknown> | null) => {
    if (!b || !a) return [];
    const skip = new Set(['updatedAt', 'createdAt', '_id', 'companyId', 'employeeId', 'createdBy']);
    return Object.keys(a).filter((k) => !skip.has(k) && JSON.stringify(a[k]) !== JSON.stringify(b[k]));
  };
  return (
    <Card>
      {isLoading ? (
        <table className="w-full"><tbody><SkeletonRows rows={4} cols={3} /></tbody></table>
      ) : data.length === 0 ? (
        <EmptyState icon={<ScrollText className="size-6" />} title={t('noActivity', 'hr')} />
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {data.map((l) => {
            const fields = changed(l.before, l.after);
            return (
              <li key={l._id} className="flex flex-col gap-1 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="text-sm text-slate-900 dark:text-white">
                  <span className="font-medium">{l.actorName || t('system', 'hr')}</span>{' '}
                  {auditLabel(t, l.entity, l.action)}
                  {fields.length > 0 && <span className="text-slate-500"> · {fields.map((k) => fieldLabel(t, k)).join(locale === 'ar' ? '، ' : ', ')}</span>}
                </div>
                <time className="text-xs text-slate-500" dateTime={l.at}>{fmt(l.at)}</time>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
