// Payroll display pieces: run status badge and the payslip dialog (lines,
// comparison with last month, Arabic PDF).
import { useState } from 'react';
import { Download } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { useCompanyFilter } from '../../context/CompanyFilterContext';
import { useQuery } from '@tanstack/react-query';
import { usePayslip } from '../../hooks/queries/usePayroll';
import { hrService } from '../../services/hrService';
import { formatPiasters, monthLabel } from '../../utils/hrFormat';
import { downloadPayslipPdf } from '../../utils/payslipPdf';
import { Badge, Button, Dialog, ErrorState, SkeletonRows, type BadgeTone } from '../../pages/promos/components/PromoUI';
import type { Payslip, RunStatus } from '../../types/hr';

const TONE: Record<RunStatus, BadgeTone> = { draft: 'slate', reviewed: 'blue', approved: 'amber', paid: 'green', locked: 'green' };

export function RunStatusBadge({ status }: { status: RunStatus }) {
  const { t } = useLocale();
  return <Badge tone={TONE[status]}>{t(`run_${status}`, 'hr')}</Badge>;
}

function Lines({ slip, prev }: { slip: Payslip; prev?: Payslip | null }) {
  const { t, locale } = useLocale();
  const prevAmount = (code: string, kind: string) => prev?.lines.find((l) => l.code === code && l.kind === kind)?.amount;
  const groups: Array<[string, string[]]> = [
    ['earnings', ['earning', 'absence']],
    ['deductionsTitle', ['statutory', 'deduction']],
    ['employerCost', ['employer']],
  ];
  return (
    <div className="space-y-4 text-sm">
      {groups.map(([title, kinds]) => {
        const lines = slip.lines.filter((l) => kinds.includes(l.kind));
        if (!lines.length) return null;
        return (
          <section key={title}>
            <h4 className="mb-1 font-semibold text-slate-700 dark:text-slate-200">{t(title, 'hr')}</h4>
            <table className="w-full">
              <tbody>
                {lines.map((l, i) => {
                  const p = prev ? prevAmount(l.code, l.kind) : undefined;
                  const paren = l.kind === 'absence';
                  return (
                    <tr key={`${l.code}-${i}`} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="py-1.5">{(locale === 'ar' ? l.name.ar || l.name.en : l.name.en || l.name.ar) || l.code}{l.note && <span className="ms-1 text-xs text-slate-400">({l.note})</span>}</td>
                      <td className="py-1.5 text-end tabular-nums">{paren ? `(${formatPiasters(l.amount, locale)})` : formatPiasters(l.amount, locale)}</td>
                      {prev !== undefined && (
                        <td className={`w-28 py-1.5 text-end text-xs tabular-nums ${p == null ? 'text-sky-600' : p !== l.amount ? 'text-amber-600' : 'text-slate-400'}`}>
                          {p == null ? t('newLine', 'hr') : p === l.amount ? '=' : `${l.amount > p ? '+' : '−'}${formatPiasters(Math.abs(l.amount - p), locale)}`}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        );
      })}
      <div className="grid grid-cols-3 gap-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
        <div><div className="text-xs text-slate-500">{t('gross', 'hr')}</div><div className="font-semibold tabular-nums">{formatPiasters(slip.gross, locale)}</div></div>
        <div><div className="text-xs text-slate-500">{t('totalDeductions', 'hr')}</div><div className="font-semibold tabular-nums">{formatPiasters(slip.totalDeductions, locale)}</div></div>
        <div><div className="text-xs text-slate-500">{t('netPay', 'hr')}</div><div className="font-semibold tabular-nums text-emerald-700">{formatPiasters(slip.net, locale)}</div></div>
      </div>
    </div>
  );
}

export function PayslipDialog({ companyId, id, onClose, self = false }: { companyId: string; id: string; onClose: () => void; self?: boolean }) {
  const { t, locale } = useLocale();
  const { companyOptions } = useCompanyFilter();
  // self: the signed-in employee's own payslip (no payroll permission needed).
  const hrQ = usePayslip(self ? null : companyId, id);
  const selfQ = useQuery({ queryKey: ['hr', 'self', 'payslip', companyId, id], queryFn: () => hrService.myPayslip(companyId, id), enabled: self });
  const q = self ? selfQ : hrQ;
  const [busy, setBusy] = useState(false);
  const slip = q.data;
  const option = companyOptions.find((o) => o.id === companyId);
  const companyName = option ? option.titleAr || option.title : '';
  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title={slip ? `${locale === 'ar' ? slip.employee.fullNameAr || slip.employee.fullName : slip.employee.fullName} · ${monthLabel(slip.month, locale)}` : t('payslip', 'hr')}
      description={slip ? t('daysWorked', 'hr', { employed: slip.days.employed, inMonth: slip.days.inMonth }) : undefined}
      footer={
        <>
          <Button onClick={onClose}>{t('close', 'hr')}</Button>
          {slip && (
            <Button variant="primary" icon={<Download className="size-4" />} loading={busy} onClick={async () => { setBusy(true); try { await downloadPayslipPdf(slip, companyName); } finally { setBusy(false); } }}>
              {t('downloadPdf', 'hr')}
            </Button>
          )}
        </>
      }
    >
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : !slip ? <table className="w-full"><tbody><SkeletonRows rows={5} cols={2} /></tbody></table> : (
        <>
          {slip.previous !== undefined && <p className="mb-3 text-xs text-slate-500">{slip.previous ? t('comparedWith', 'hr', { month: monthLabel(slip.previous.month, locale) }) : t('noPreviousMonth', 'hr')}</p>}
          <Lines slip={slip} prev={slip.previous ?? undefined} />
        </>
      )}
    </Dialog>
  );
}
