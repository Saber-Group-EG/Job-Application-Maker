// HR item 5: payroll. Tabs: Runs (one per month), Adjustments (one-off lines
// and corrections of locked months), Settings (statutory rates by date,
// salary components; also in Company settings > Payroll). ?tab= opens a tab.
// Money from the API is in piasters.
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Banknote, Plus, Settings2, SlidersHorizontal, Trash2 } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { useAuth } from '../../context/AuthContext';
import { CompanyPickerState, useCompanyFromUrl } from '../../components/common/CompanyPicker';
import { useEmployees } from '../../hooks/queries/useEmployees';
import {
  useAdjustments, useCreateAdjustment, useCreateRun, useDeleteAdjustment, useRuns,
} from '../../hooks/queries/usePayroll';
import { RunStatusBadge } from '../../components/hr/PayrollBits';
import PayrollSettingsPanel from '../../components/hr/PayrollSettingsPanel';
import { formatPiasters, monthLabel } from '../../utils/hrFormat';
import {
  Badge, Button, Card, Dialog, EmptyState, ErrorState, Field, IconButton, PageShell, SkeletonRows, Switch, TabBar, Table, Td, Th,
  inputClass, rowClass, selectClass,
} from '../promos/components/PromoUI';

type Tab = 'runs' | 'adjustments' | 'settings';
const thisMonth = () => new Date().toISOString().slice(0, 7);

export default function PayrollPage() {
  const { t } = useLocale();
  const companyId = useCompanyFromUrl();
  const [params] = useSearchParams();
  const initial = params.get('tab');
  const [tab, setTab] = useState<Tab>(initial === 'adjustments' || initial === 'settings' ? initial : 'runs');
  if (!companyId) {
    return (
      <PageShell title={t('payroll', 'hr')} subtitle={t('payrollSubtitle', 'hr')}>
        <CompanyPickerState icon={<Banknote className="size-6" />} />
      </PageShell>
    );
  }
  return (
    <PageShell title={t('payroll', 'hr')} subtitle={t('payrollSubtitle', 'hr')}>
      <TabBar<Tab>
        ariaLabel={t('payroll', 'hr')}
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'runs', label: t('tabRuns', 'hr'), icon: <Banknote className="size-4" /> },
          { value: 'adjustments', label: t('tabAdjustments', 'hr'), icon: <SlidersHorizontal className="size-4" /> },
          { value: 'settings', label: t('tabLeaveSettings', 'hr'), icon: <Settings2 className="size-4" /> },
        ]}
      />
      {tab === 'runs' && <RunsTab companyId={companyId} />}
      {tab === 'adjustments' && <AdjustmentsTab companyId={companyId} />}
      {tab === 'settings' && <PayrollSettingsPanel companyId={companyId} />}
    </PageShell>
  );
}

// ─── Runs ────────────────────────────────────────────────────────────────────

function RunsTab({ companyId }: { companyId: string }) {
  const { t, locale } = useLocale();
  const { hasPermission } = useAuth();
  const navigate = useNavigate();
  const runs = useRuns(companyId);
  const create = useCreateRun(companyId);
  const [month, setMonth] = useState(thisMonth());
  const canWrite = hasPermission('Payroll Management', 'write');
  return (
    <Card>
      {canWrite && (
        <div className="flex flex-wrap items-end gap-2 border-b border-slate-200 p-4 dark:border-slate-800">
          <Field label={t('month', 'hr')} htmlFor="run-month">
            <input id="run-month" type="month" className={`${inputClass} !w-48`} value={month} onChange={(e) => setMonth(e.target.value)} />
          </Field>
          <Button variant="primary" icon={<Plus className="size-4" />} loading={create.isPending} disabled={!month} onClick={() => create.mutate(month, { onSuccess: (r) => navigate(`/payroll/runs/${r._id}?company=${companyId}`) })}>
            {t('newRun', 'hr')}
          </Button>
          {create.error && <p role="alert" className="text-sm text-rose-600">{create.error.message}</p>}
        </div>
      )}
      {runs.isError ? (
        <ErrorState error={runs.error} onRetry={() => runs.refetch()} />
      ) : !runs.isLoading && !runs.data?.length ? (
        <EmptyState icon={<Banknote className="size-6" />} title={t('noRuns', 'hr')} text={t('noRunsText', 'hr')} />
      ) : (
        <Table minWidth={760}>
          <thead><tr><Th>{t('month', 'hr')}</Th><Th>{t('status', 'hr')}</Th><Th>{t('employeesCount', 'hr')}</Th><Th>{t('gross', 'hr')}</Th><Th>{t('netPay', 'hr')}</Th><Th>{t('employerCost', 'hr')}</Th></tr></thead>
          <tbody>
            {runs.isLoading ? <SkeletonRows rows={3} cols={6} /> : (runs.data || []).map((r) => (
              <tr key={r._id} className={`${rowClass} cursor-pointer`} onClick={() => navigate(`/payroll/runs/${r._id}?company=${companyId}`)}>
                <Td><span className="font-medium">{monthLabel(r.month, locale)}</span></Td>
                <Td><RunStatusBadge status={r.status} /></Td>
                <Td>{r.totals.count}</Td>
                <Td>{formatPiasters(r.totals.gross, locale)}</Td>
                <Td><b>{formatPiasters(r.totals.net, locale)}</b></Td>
                <Td>{formatPiasters(r.totals.gross + r.totals.siEmployer, locale)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </Card>
  );
}

// ─── Adjustments ─────────────────────────────────────────────────────────────

function AdjustmentsTab({ companyId }: { companyId: string }) {
  const { t, locale } = useLocale();
  const [month, setMonth] = useState(thisMonth());
  const q = useAdjustments(companyId, month || undefined);
  const del = useDeleteAdjustment(companyId);
  const [adding, setAdding] = useState(false);
  return (
    <Card>
      <div className="flex flex-wrap items-end justify-between gap-2 border-b border-slate-200 p-4 dark:border-slate-800">
        <Field label={t('month', 'hr')} htmlFor="adj-month">
          <input id="adj-month" type="month" className={`${inputClass} !w-48`} value={month} onChange={(e) => setMonth(e.target.value)} />
        </Field>
        <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>{t('addAdjustment', 'hr')}</Button>
      </div>
      <p className="px-4 pt-3 text-xs text-slate-500">{t('adjustmentsHelp', 'hr')}</p>
      {del.error && <p role="alert" className="px-4 pt-2 text-sm text-rose-600">{del.error.message}</p>}
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : !q.isLoading && !q.data?.length ? (
        <EmptyState icon={<SlidersHorizontal className="size-6" />} title={t('noAdjustments', 'hr')} />
      ) : (
        <Table minWidth={760}>
          <thead><tr><Th>{t('name', 'hr')}</Th><Th>{t('item', 'hr')}</Th><Th>{t('amount', 'hr')}</Th><Th>{t('reason', 'hr')}</Th><Th align="end"><span className="sr-only">{t('actions', 'hr')}</span></Th></tr></thead>
          <tbody>
            {(q.data || []).map((a) => (
              <tr key={a._id} className={rowClass}>
                <Td><span className="font-medium">{a.employee ? (locale === 'ar' ? a.employee.fullNameAr || a.employee.fullName : a.employee.fullName) : '—'}</span></Td>
                <Td>{locale === 'ar' ? a.name.ar || a.name.en : a.name.en || a.name.ar}{a.applied && <span className="ms-2"><Badge tone="green">{t('applied', 'hr')}</Badge></span>}</Td>
                <Td><span className={a.kind === 'deduction' ? 'text-rose-600' : 'text-emerald-700'}>{a.kind === 'deduction' ? '−' : '+'}{formatPiasters(a.amount, locale)}</span></Td>
                <Td className="max-w-xs"><span className="line-clamp-2">{a.reason}</span></Td>
                <Td align="end">{!a.applied && <IconButton label={t('delete', 'hr')} tone="danger" onClick={() => del.mutate(a._id)}><Trash2 className="size-4" /></IconButton>}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {adding && <AdjustmentDialog companyId={companyId} month={month} onClose={() => setAdding(false)} />}
    </Card>
  );
}

function AdjustmentDialog({ companyId, month, onClose }: { companyId: string; month: string; onClose: () => void }) {
  const { t, locale } = useLocale();
  const create = useCreateAdjustment(companyId);
  const { data: people } = useEmployees(companyId, { limit: 200, status: '' });
  const [f, setF] = useState({ employeeId: '', month, label: '', kind: 'earning' as 'earning' | 'deduction', amount: '', taxable: true, insurable: false, reason: '' });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));
  const ok = f.employeeId && f.label.trim() && Number(f.amount) > 0 && f.reason.trim().length >= 3;
  return (
    <Dialog open onClose={onClose} title={t('addAdjustment', 'hr')}
      footer={<><Button onClick={onClose}>{t('cancel', 'hr')}</Button><Button variant="primary" disabled={!ok} loading={create.isPending} onClick={() => create.mutate({
        employeeId: f.employeeId, month: f.month, kind: f.kind, amount: Number(f.amount), taxable: f.kind === 'earning' && f.taxable, insurable: f.kind === 'earning' && f.insurable,
        reason: f.reason.trim(), name: locale === 'ar' ? { ar: f.label.trim(), en: '' } : { en: f.label.trim(), ar: '' },
      }, { onSuccess: onClose })}>{t('save', 'hr')}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        {create.error && <p role="alert" className="text-sm text-rose-600 sm:col-span-2">{create.error.message}</p>}
        <div className="sm:col-span-2"><Field label={t('employee', 'hr')} htmlFor="ad-emp">
          <select id="ad-emp" className={selectClass} value={f.employeeId} onChange={set('employeeId')}>
            <option value="">—</option>
            {(people?.data || []).map((p) => <option key={p._id} value={p._id}>{locale === 'ar' ? p.fullNameAr || p.fullName : p.fullName}</option>)}
          </select>
        </Field></div>
        <Field label={t('month', 'hr')} htmlFor="ad-month"><input id="ad-month" type="month" className={inputClass} value={f.month} onChange={set('month')} /></Field>
        <Field label={t('kind', 'hr')} htmlFor="ad-kind">
          <select id="ad-kind" className={selectClass} value={f.kind} onChange={set('kind')}>
            <option value="earning">{t('kind_earning', 'hr')}</option>
            <option value="deduction">{t('kind_deduction', 'hr')}</option>
          </select>
        </Field>
        <Field label={t('item', 'hr')} htmlFor="ad-label"><input id="ad-label" className={inputClass} value={f.label} onChange={set('label')} placeholder={t('adjustmentLabelPlaceholder', 'hr')} /></Field>
        <Field label={t('amountEgp', 'hr')} htmlFor="ad-amount"><input id="ad-amount" type="number" min={0} step="0.01" dir="ltr" className={inputClass} value={f.amount} onChange={set('amount')} /></Field>
        {f.kind === 'earning' && (
          <div className="space-y-3 sm:col-span-2">
            <div className="flex items-center justify-between gap-3 text-sm"><span>{t('taxable', 'hr')}</span><Switch label={t('taxable', 'hr')} checked={f.taxable} onChange={(v) => setF((s) => ({ ...s, taxable: v }))} /></div>
            <div className="flex items-center justify-between gap-3 text-sm"><span>{t('insurable', 'hr')}</span><Switch label={t('insurable', 'hr')} checked={f.insurable} onChange={(v) => setF((s) => ({ ...s, insurable: v }))} /></div>
          </div>
        )}
        <div className="sm:col-span-2"><Field label={t('reason', 'hr')} htmlFor="ad-reason"><input id="ad-reason" className={inputClass} value={f.reason} onChange={set('reason')} /></Field></div>
      </div>
    </Dialog>
  );
}
