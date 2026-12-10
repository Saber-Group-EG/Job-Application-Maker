// HR item 5: payroll. Tabs: Runs (one per month), Adjustments (one-off lines
// and corrections of locked months), Settings (statutory rates by date,
// salary components). Money from the API is in piasters.
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Banknote, Plus, Settings2, SlidersHorizontal, Trash2 } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { useAuth } from '../../context/AuthContext';
import { CompanyPickerState, useCompanyFromUrl } from '../../components/common/CompanyPicker';
import { useEmployees } from '../../hooks/queries/useEmployees';
import {
  useAdjustments, useCreateAdjustment, useCreateRun, useDeleteAdjustment, usePayrollSetup, useRuns, useSaveComponent, useSavePayrollSettings,
} from '../../hooks/queries/usePayroll';
import { RunStatusBadge } from '../../components/hr/PayrollBits';
import { formatDay, formatPiasters, monthLabel } from '../../utils/hrFormat';
import {
  Badge, Button, Card, Dialog, EmptyState, ErrorState, Field, IconButton, PageShell, SkeletonRows, Switch, TabBar, Table, Td, Th,
  inputClass, rowClass, selectClass,
} from '../promos/components/PromoUI';
import type { PayrollSettingsRow, SalaryComponent } from '../../types/hr';

type Tab = 'runs' | 'adjustments' | 'settings';
const thisMonth = () => new Date().toISOString().slice(0, 7);

export default function PayrollPage() {
  const { t } = useLocale();
  const companyId = useCompanyFromUrl();
  const [tab, setTab] = useState<Tab>('runs');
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
      {tab === 'settings' && <SettingsTab companyId={companyId} />}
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

// ─── Settings ────────────────────────────────────────────────────────────────

const egp = (p: number | null) => (p == null ? '' : String(p / 100));
const pct = (bp: number) => String(bp / 100);

function SettingsTab({ companyId }: { companyId: string }) {
  const { t, locale } = useLocale();
  const setup = usePayrollSetup(companyId);
  const [editing, setEditing] = useState<PayrollSettingsRow | null>(null);
  const [comp, setComp] = useState<SalaryComponent | 'new' | null>(null);
  if (setup.isError) return <Card><ErrorState error={setup.error} onRetry={() => setup.refetch()} /></Card>;
  if (!setup.data) return <Card><table className="w-full"><tbody><SkeletonRows rows={4} cols={3} /></tbody></table></Card>;
  const current = setup.data.settings[0];
  return (
    <div className="space-y-6">
      {setup.data.settings.some((s) => !s.confirmed) && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">{t('payrollPlaceholderNote', 'hr')}</p>
      )}
      <Card>
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
          <h2 className="text-sm font-semibold">{t('statutorySettings', 'hr')}</h2>
          <Button size="sm" variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditing({ ...current, _id: '', effectiveFrom: `${new Date().getFullYear() + 1}-01-01` })}>{t('newRates', 'hr')}</Button>
        </div>
        <Table minWidth={820}>
          <thead><tr><Th>{t('effectiveFrom', 'hr')}</Th><Th>{t('insuranceRates', 'hr')}</Th><Th>{t('insurableWage', 'hr')}</Th><Th>{t('personalExemption', 'hr')}</Th><Th>{t('taxBrackets', 'hr')}</Th><Th align="end"><span className="sr-only">{t('actions', 'hr')}</span></Th></tr></thead>
          <tbody>
            {setup.data.settings.map((s) => (
              <tr key={s._id} className={rowClass}>
                <Td>{formatDay(s.effectiveFrom, locale)}{!s.confirmed && <span className="ms-2"><Badge tone="amber">{t('toConfirm', 'hr')}</Badge></span>}</Td>
                <Td><span dir="ltr">{pct(s.insurance.employeeRateBp)}% / {pct(s.insurance.employerRateBp)}%</span></Td>
                <Td>{formatPiasters(s.insurance.minInsurable, locale)} – {formatPiasters(s.insurance.maxInsurable, locale)}</Td>
                <Td>{formatPiasters(s.tax.personalExemption, locale)}</Td>
                <Td className="text-xs">{s.tax.brackets.map((b) => `${b.upTo == null ? '∞' : formatPiasters(b.upTo, locale)}: ${pct(b.rateBp)}%`).join(' · ')}</Td>
                <Td align="end"><Button size="sm" variant="ghost" onClick={() => setEditing(s)}>{t('edit', 'hr')}</Button></Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
      <Card>
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
          <h2 className="text-sm font-semibold">{t('salaryComponents', 'hr')}</h2>
          <Button size="sm" variant="primary" icon={<Plus className="size-4" />} onClick={() => setComp('new')}>{t('addComponent', 'hr')}</Button>
        </div>
        <Table minWidth={640}>
          <thead><tr><Th>{t('item', 'hr')}</Th><Th>{t('kind', 'hr')}</Th><Th>{t('rules', 'hr')}</Th><Th align="end"><span className="sr-only">{t('actions', 'hr')}</span></Th></tr></thead>
          <tbody>
            {setup.data.components.map((c) => (
              <tr key={c._id} className={`${rowClass} ${c.active ? '' : 'opacity-50'}`}>
                <Td><span className="font-medium">{locale === 'ar' ? c.name.ar || c.name.en : c.name.en || c.name.ar}</span> <span className="text-xs text-slate-400" dir="ltr">{c.code}</span></Td>
                <Td>{t(`kind_${c.kind}`, 'hr')}</Td>
                <Td className="text-xs text-slate-500">{[c.taxable && t('taxable', 'hr'), c.insurable && t('insurable', 'hr')].filter(Boolean).join(' · ') || '—'}</Td>
                <Td align="end"><Button size="sm" variant="ghost" onClick={() => setComp(c)}>{t('edit', 'hr')}</Button></Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
      {editing && <SettingsDialog companyId={companyId} row={editing} onClose={() => setEditing(null)} />}
      {comp && <ComponentDialog companyId={companyId} comp={comp === 'new' ? null : comp} onClose={() => setComp(null)} />}
    </div>
  );
}

function SettingsDialog({ companyId, row, onClose }: { companyId: string; row: PayrollSettingsRow; onClose: () => void }) {
  const { t } = useLocale();
  const save = useSavePayrollSettings(companyId);
  const [f, setF] = useState({
    effectiveFrom: row.effectiveFrom.slice(0, 10), emp: pct(row.insurance.employeeRateBp), er: pct(row.insurance.employerRateBp),
    min: egp(row.insurance.minInsurable), max: egp(row.insurance.maxInsurable), exemption: egp(row.tax.personalExemption), divisor: String(row.dailyRateDivisor || 30),
  });
  const [brackets, setBrackets] = useState(row.tax.brackets.map((b) => ({ upTo: egp(b.upTo), rate: pct(b.rateBp) })));
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));
  const submit = () =>
    save.mutate(
      {
        effectiveFrom: f.effectiveFrom,
        insurance: { employeeRate: Number(f.emp), employerRate: Number(f.er), minInsurable: Number(f.min), maxInsurable: Number(f.max) },
        tax: { personalExemption: Number(f.exemption), brackets: brackets.map((b) => ({ upTo: b.upTo.trim() === '' ? null : Number(b.upTo), rate: Number(b.rate) })) },
        dailyRateDivisor: Number(f.divisor) || 30,
      },
      { onSuccess: onClose }
    );
  return (
    <Dialog open onClose={onClose} size="lg" title={t('statutorySettings', 'hr')} description={t('settingsDatedHint', 'hr')}
      footer={<><Button onClick={onClose}>{t('cancel', 'hr')}</Button><Button variant="primary" loading={save.isPending} onClick={submit}>{t('saveConfirm', 'hr')}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-3">
        {save.error && <p role="alert" className="text-sm text-rose-600 sm:col-span-3">{save.error.message}</p>}
        <Field label={t('effectiveFrom', 'hr')} htmlFor="ps-from"><input id="ps-from" type="date" className={inputClass} value={f.effectiveFrom} onChange={set('effectiveFrom')} /></Field>
        <Field label={t('employeeRate', 'hr')} htmlFor="ps-emp"><input id="ps-emp" type="number" step="0.01" dir="ltr" className={inputClass} value={f.emp} onChange={set('emp')} /></Field>
        <Field label={t('employerRate', 'hr')} htmlFor="ps-er"><input id="ps-er" type="number" step="0.01" dir="ltr" className={inputClass} value={f.er} onChange={set('er')} /></Field>
        <Field label={t('minInsurable', 'hr')} htmlFor="ps-min"><input id="ps-min" type="number" dir="ltr" className={inputClass} value={f.min} onChange={set('min')} /></Field>
        <Field label={t('maxInsurable', 'hr')} htmlFor="ps-max"><input id="ps-max" type="number" dir="ltr" className={inputClass} value={f.max} onChange={set('max')} /></Field>
        <Field label={t('personalExemption', 'hr')} htmlFor="ps-ex"><input id="ps-ex" type="number" dir="ltr" className={inputClass} value={f.exemption} onChange={set('exemption')} /></Field>
        <Field label={t('dailyDivisor', 'hr')} htmlFor="ps-div" hint={t('dailyDivisorHint', 'hr')}><input id="ps-div" type="number" min={1} max={31} dir="ltr" className={inputClass} value={f.divisor} onChange={set('divisor')} /></Field>
        <fieldset className="sm:col-span-3">
          <legend className="mb-2 text-sm text-slate-600 dark:text-slate-300">{t('taxBracketsAnnual', 'hr')}</legend>
          <div className="space-y-2">
            {brackets.map((b, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="w-16 text-slate-500">{t('upTo', 'hr')}</span>
                <input aria-label={t('upTo', 'hr')} type="number" dir="ltr" className={`${inputClass} !w-40`} placeholder="∞" value={b.upTo} onChange={(e) => setBrackets((all) => all.map((x, j) => (j === i ? { ...x, upTo: e.target.value } : x)))} />
                <input aria-label={t('rate', 'hr')} type="number" step="0.5" dir="ltr" className={`${inputClass} !w-24`} value={b.rate} onChange={(e) => setBrackets((all) => all.map((x, j) => (j === i ? { ...x, rate: e.target.value } : x)))} />
                <span>%</span>
                <IconButton label={t('delete', 'hr')} tone="danger" onClick={() => setBrackets((all) => all.filter((_, j) => j !== i))}><Trash2 className="size-4" /></IconButton>
              </div>
            ))}
            <Button size="sm" onClick={() => setBrackets((all) => [...all, { upTo: '', rate: '0' }])}>{t('addBracket', 'hr')}</Button>
          </div>
        </fieldset>
      </div>
    </Dialog>
  );
}

function ComponentDialog({ companyId, comp, onClose }: { companyId: string; comp: SalaryComponent | null; onClose: () => void }) {
  const { t } = useLocale();
  const save = useSaveComponent(companyId);
  const [f, setF] = useState({ code: comp?.code || '', ar: comp?.name.ar || '', en: comp?.name.en || '', kind: comp?.kind || 'earning', taxable: comp?.taxable ?? true, insurable: comp?.insurable ?? true, active: comp?.active ?? true });
  const codeOk = /^[a-z0-9_]{2,30}$/.test(f.code);
  return (
    <Dialog open onClose={onClose} title={comp ? t('editComponent', 'hr') : t('addComponent', 'hr')}
      footer={<><Button onClick={onClose}>{t('cancel', 'hr')}</Button><Button variant="primary" disabled={!codeOk || (!f.ar.trim() && !f.en.trim())} loading={save.isPending} onClick={() => save.mutate({ id: comp?._id, body: { ...(comp ? {} : { code: f.code }), name: { ar: f.ar.trim(), en: f.en.trim() }, kind: f.kind as 'earning' | 'deduction', taxable: f.taxable, insurable: f.insurable, active: f.active } }, { onSuccess: onClose })}>{t('save', 'hr')}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        {save.error && <p role="alert" className="text-sm text-rose-600 sm:col-span-2">{save.error.message}</p>}
        <Field label={t('titleAr', 'hr')} htmlFor="cp-ar"><input id="cp-ar" dir="rtl" className={inputClass} value={f.ar} onChange={(e) => setF((s) => ({ ...s, ar: e.target.value }))} /></Field>
        <Field label={t('titleEn', 'hr')} htmlFor="cp-en"><input id="cp-en" dir="ltr" className={inputClass} value={f.en} onChange={(e) => setF((s) => ({ ...s, en: e.target.value }))} /></Field>
        <Field label={t('code', 'hr')} htmlFor="cp-code" hint={t('codeHint', 'hr')}><input id="cp-code" dir="ltr" disabled={!!comp} className={inputClass} value={f.code} onChange={(e) => setF((s) => ({ ...s, code: e.target.value.toLowerCase() }))} /></Field>
        <Field label={t('kind', 'hr')} htmlFor="cp-kind">
          <select id="cp-kind" className={selectClass} value={f.kind} disabled={!!comp} onChange={(e) => setF((s) => ({ ...s, kind: e.target.value as 'earning' | 'deduction' }))}>
            <option value="earning">{t('kind_earning', 'hr')}</option>
            <option value="deduction">{t('kind_deduction', 'hr')}</option>
          </select>
        </Field>
        <div className="space-y-3 sm:col-span-2">
          {f.kind === 'earning' && <div className="flex items-center justify-between gap-3 text-sm"><span>{t('taxable', 'hr')}</span><Switch label={t('taxable', 'hr')} checked={f.taxable} onChange={(v) => setF((s) => ({ ...s, taxable: v }))} /></div>}
          {f.kind === 'earning' && <div className="flex items-center justify-between gap-3 text-sm"><span>{t('insurable', 'hr')}</span><Switch label={t('insurable', 'hr')} checked={f.insurable} onChange={(v) => setF((s) => ({ ...s, insurable: v }))} /></div>}
          <div className="flex items-center justify-between gap-3 text-sm"><span>{t('typeActive', 'hr')}</span><Switch label={t('typeActive', 'hr')} checked={f.active} onChange={(v) => setF((s) => ({ ...s, active: v }))} /></div>
        </div>
      </div>
    </Dialog>
  );
}
