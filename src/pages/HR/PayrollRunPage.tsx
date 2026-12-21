// One payroll run: totals, the status steps (review, approve, paid, lock),
// recompute while draft, bank transfer file, and every payslip with the
// change against last month; click a row for the payslip and its PDF.
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Download, RefreshCw, Trash2 } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { useAuth } from '../../context/AuthContext';
import { CompanyPickerState, useCompanyFromUrl } from '../../components/common/CompanyPicker';
import { useDeleteRun, useRecomputeRun, useRun, useSetRunStatus } from '../../hooks/queries/usePayroll';
import { PayslipDialog, RunStatusBadge } from '../../components/hr/PayrollBits';
import { formatPiasters, monthLabel } from '../../utils/hrFormat';
import { hrService } from '../../services/hrService';
import { BackLink, Button, Card, ErrorState, PageShell, SkeletonRows, StatStrip, Table, Td, Th, rowClass } from '../promos/components/PromoUI';
import type { RunStatus } from '../../types/hr';

const NEXT: Record<RunStatus, Array<{ to: RunStatus; key: string; variant: 'primary' | 'secondary' }>> = {
  draft: [{ to: 'reviewed', key: 'markReviewed', variant: 'primary' }],
  reviewed: [{ to: 'draft', key: 'backToDraft', variant: 'secondary' }, { to: 'approved', key: 'approveRun', variant: 'primary' }],
  approved: [{ to: 'paid', key: 'markPaid', variant: 'primary' }],
  paid: [{ to: 'locked', key: 'lockRun', variant: 'primary' }],
  locked: [],
};

export default function PayrollRunPage() {
  const { id = '' } = useParams();
  const { t, locale } = useLocale();
  const { hasPermission } = useAuth();
  const navigate = useNavigate();
  const companyId = useCompanyFromUrl();
  const q = useRun(companyId, id);
  const setStatus = useSetRunStatus(companyId);
  const recompute = useRecomputeRun(companyId);
  const del = useDeleteRun(companyId);
  const [slip, setSlip] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const canWrite = hasPermission('Payroll Management', 'write');
  const back = <BackLink onClick={() => navigate(`/payroll?company=${companyId ?? ''}`)}>{t('payroll', 'hr')}</BackLink>;

  if (!companyId) return <PageShell title={t('payroll', 'hr')} back={back}><CompanyPickerState /></PageShell>;
  if (q.isError) return <PageShell title={t('payroll', 'hr')} back={back}><Card><ErrorState error={q.error} onRetry={() => q.refetch()} /></Card></PageShell>;
  const run = q.data;
  if (!run) return <PageShell title="…" back={back}><Card><table className="w-full"><tbody><SkeletonRows rows={6} cols={6} /></tbody></table></Card></PageShell>;

  const bankFile = async () => {
    setDownloading(true);
    setErr(null);
    try {
      const blob = await hrService.bankFile(companyId, run._id);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `payroll-${run.month}-bank.csv`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setDownloading(false);
    }
  };

  const error = err || setStatus.error?.message || recompute.error?.message || del.error?.message;
  const diff = (now: number, before?: number) => {
    if (before == null) return <span className="text-xs text-sky-600">{t('newLine', 'hr')}</span>;
    const d = now - before;
    if (!d) return <span className="text-xs text-slate-400">=</span>;
    return <span className={`text-xs tabular-nums ${d > 0 ? 'text-emerald-700' : 'text-rose-600'}`}>{d > 0 ? '+' : '−'}{formatPiasters(Math.abs(d), locale)}</span>;
  };

  return (
    <PageShell
      back={back}
      title={<span className="flex flex-wrap items-center gap-3">{t('payrollFor', 'hr', { month: monthLabel(run.month, locale) })}<RunStatusBadge status={run.status} /></span>}
      subtitle={!run.settings.confirmed ? t('runUsesPlaceholders', 'hr') : undefined}
      actions={
        <>
          {canWrite && ['draft', 'reviewed'].includes(run.status) && (
            <Button icon={<RefreshCw className="size-4" />} loading={recompute.isPending} onClick={() => recompute.mutate(run._id)}>{t('recompute', 'hr')}</Button>
          )}
          {canWrite && run.status === 'draft' && (
            <Button variant="danger" icon={<Trash2 className="size-4" />} loading={del.isPending} onClick={() => del.mutate(run._id, { onSuccess: () => navigate(`/payroll?company=${companyId}`) })}>{t('delete', 'hr')}</Button>
          )}
          {['approved', 'paid', 'locked'].includes(run.status) && (
            <Button icon={<Download className="size-4" />} loading={downloading} onClick={() => void bankFile()}>{t('bankFile', 'hr')}</Button>
          )}
          {canWrite && NEXT[run.status].map((n) => (
            <Button key={n.to} variant={n.variant} loading={setStatus.isPending} onClick={() => setStatus.mutate({ id: run._id, status: n.to })}>{t(n.key, 'hr')}</Button>
          ))}
        </>
      }
    >
      {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
      {run.status === 'locked' && <p className="text-sm text-slate-500">{t('lockedNote', 'hr')}</p>}
      <StatStrip
        stats={[
          { label: t('employeesCount', 'hr'), value: run.totals.count },
          { label: t('gross', 'hr'), value: formatPiasters(run.totals.gross, locale) },
          { label: t('incomeTax', 'hr'), value: formatPiasters(run.totals.tax, locale) },
          { label: t('siTotal', 'hr'), value: formatPiasters(run.totals.siEmployee + run.totals.siEmployer, locale) },
          { label: t('netPay', 'hr'), value: formatPiasters(run.totals.net, locale), tone: 'success' },
        ]}
      />
      <Card>
        <Table minWidth={1000} busy={q.isFetching}>
          <thead>
            <tr>
              <Th>{t('name', 'hr')}</Th><Th>{t('daysCount', 'hr')}</Th><Th>{t('gross', 'hr')}</Th><Th>{t('siEmployee', 'hr')}</Th><Th>{t('incomeTax', 'hr')}</Th>
              <Th>{t('otherDeductions', 'hr')}</Th><Th>{t('netPay', 'hr')}</Th><Th>{t('vsLastMonth', 'hr')}</Th>
            </tr>
          </thead>
          <tbody>
            {run.payslips.map((p) => (
              <tr key={p._id} className={`${rowClass} cursor-pointer`} onClick={() => setSlip(p._id)}>
                <Td>
                  <span className="font-medium">{locale === 'ar' ? p.employee.fullNameAr || p.employee.fullName : p.employee.fullName}</span>
                  {p.employee.jobTitle && <div className="text-xs text-slate-500">{p.employee.jobTitle}</div>}
                  {p.belowMinimumWage && <div className="text-xs text-rose-600">{t('belowMinimumWage', 'hr')}</div>}
                </Td>
                <Td>
                  <span dir="ltr">{p.days.employed}/{p.days.inMonth}</span>
                  {(p.days.unpaidLeave > 0 || p.days.absent > 0) && <div className="text-xs text-amber-700">{t('daysOffPay', 'hr', { unpaid: p.days.unpaidLeave, absent: p.days.absent })}</div>}
                </Td>
                <Td className="tabular-nums">{formatPiasters(p.gross, locale)}</Td>
                <Td className="tabular-nums">{formatPiasters(p.siEmployee, locale)}</Td>
                <Td className="tabular-nums">{formatPiasters(p.incomeTax, locale)}</Td>
                <Td className="tabular-nums">{p.otherDeductions ? formatPiasters(p.otherDeductions, locale) : '—'}</Td>
                <Td className="font-semibold tabular-nums">{formatPiasters(p.net, locale)}</Td>
                <Td>{diff(p.net, p.previous?.net)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
      {slip && <PayslipDialog companyId={companyId} id={slip} onClose={() => setSlip(null)} />}
    </PageShell>
  );
}
