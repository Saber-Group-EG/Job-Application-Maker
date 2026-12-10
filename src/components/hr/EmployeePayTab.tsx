// Employee profile > Pay: recurring allowances and deductions besides the
// basic salary (which lives in Job history), effective-dated.
import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { useAuth } from '../../context/AuthContext';
import { useCompensation, usePayrollSetup, useSetCompensation } from '../../hooks/queries/usePayroll';
import { formatDay, formatPiasters } from '../../utils/hrFormat';
import { Badge, Button, Card, Dialog, EmptyState, ErrorState, Field, SkeletonRows, inputClass } from '../../pages/promos/components/PromoUI';
import type { CompensationRow } from '../../types/hr';

const today = () => new Date().toISOString().slice(0, 10);

export default function EmployeePayTab({ companyId, employeeId, basic }: { companyId: string; employeeId: string; basic: number | null }) {
  const { t, locale } = useLocale();
  const { hasPermission } = useAuth();
  const setup = usePayrollSetup(companyId);
  const comp = useCompensation(companyId, employeeId);
  const [editing, setEditing] = useState(false);
  const byId = useMemo(() => Object.fromEntries((setup.data?.components || []).map((c) => [c._id, c])), [setup.data]);
  if (setup.isError || comp.isError) return <Card><ErrorState error={setup.error || comp.error} onRetry={() => { void setup.refetch(); void comp.refetch(); }} /></Card>;
  if (!setup.data || !comp.data) return <Card><table className="w-full"><tbody><SkeletonRows rows={3} cols={3} /></tbody></table></Card>;
  const k = today();
  const current = comp.data.find((r) => r.effectiveFrom.slice(0, 10) <= k && (!r.effectiveTo || r.effectiveTo.slice(0, 10) > k));
  const name = (id: string) => {
    const c = byId[id];
    return c ? (locale === 'ar' ? c.name.ar || c.name.en : c.name.en || c.name.ar) : '…';
  };
  return (
    <div className="space-y-6">
      <Card className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xs text-slate-500">{t('basicFromHistory', 'hr')}</div>
            <div className="mt-1 text-lg font-semibold">{basic == null ? '—' : formatPiasters(Math.round(basic * 100), locale)}</div>
          </div>
          {hasPermission('Payroll Management', 'write') && <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditing(true)}>{t('changeAllowances', 'hr')}</Button>}
        </div>
      </Card>
      {comp.data.length === 0 ? (
        <Card><EmptyState icon={<Plus className="size-6" />} title={t('noAllowances', 'hr')} text={t('noAllowancesText', 'hr')} /></Card>
      ) : (
        comp.data.map((r) => (
          <Card key={r._id} className="p-5">
            <div className="mb-3 flex items-center gap-2 text-sm">
              <span className="font-medium">{formatDay(r.effectiveFrom, locale)}{r.effectiveTo ? ` – ${formatDay(new Date(new Date(r.effectiveTo).getTime() - 86400000).toISOString(), locale)}` : ''}</span>
              {r === current && <Badge tone="green">{t('currentRow', 'hr')}</Badge>}
              {r.effectiveFrom.slice(0, 10) > k && <Badge tone="blue">{t('scheduled', 'hr')}</Badge>}
            </div>
            {r.lines.length === 0 ? <p className="text-sm text-slate-500">{t('noAllowances', 'hr')}</p> : (
              <ul className="space-y-1 text-sm">
                {r.lines.map((l) => (
                  <li key={l.componentId} className="flex justify-between gap-3">
                    <span>{name(l.componentId)} <span className="text-xs text-slate-400">{byId[l.componentId] ? t(`kind_${byId[l.componentId].kind}`, 'hr') : ''}</span></span>
                    <span className="tabular-nums">{formatPiasters(l.amount, locale)}</span>
                  </li>
                ))}
              </ul>
            )}
            {r.note && <p className="mt-2 text-xs text-slate-500">{r.note}</p>}
          </Card>
        ))
      )}
      {editing && <CompensationDialog companyId={companyId} employeeId={employeeId} current={current} onClose={() => setEditing(false)} />}
    </div>
  );
}

function CompensationDialog({ companyId, employeeId, current, onClose }: { companyId: string; employeeId: string; current?: CompensationRow; onClose: () => void }) {
  const { t, locale } = useLocale();
  const setup = usePayrollSetup(companyId);
  const save = useSetCompensation(companyId);
  const components = (setup.data?.components || []).filter((c) => c.active);
  const [from, setFrom] = useState(today());
  const [note, setNote] = useState('');
  const [amounts, setAmounts] = useState<Record<string, string>>(() =>
    Object.fromEntries((current?.lines || []).map((l) => [l.componentId, String(l.amount / 100)]))
  );
  return (
    <Dialog open onClose={onClose} title={t('changeAllowances', 'hr')} description={t('allowancesHint', 'hr')}
      footer={<><Button onClick={onClose}>{t('cancel', 'hr')}</Button><Button variant="primary" loading={save.isPending} onClick={() => save.mutate({
        employeeId, effectiveFrom: from, note: note.trim(),
        lines: components.filter((c) => Number(amounts[c._id]) > 0).map((c) => ({ componentId: c._id, amount: Number(amounts[c._id]) })),
      }, { onSuccess: onClose })}>{t('save', 'hr')}</Button></>}>
      <div className="space-y-4">
        {save.error && <p role="alert" className="text-sm text-rose-600">{save.error.message}</p>}
        <Field label={t('effectiveFrom', 'hr')} htmlFor="cmp-from"><input id="cmp-from" type="date" className={inputClass} value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
        {components.map((c) => (
          <Field key={c._id} label={`${locale === 'ar' ? c.name.ar || c.name.en : c.name.en || c.name.ar} · ${t(`kind_${c.kind}`, 'hr')}`} htmlFor={`cmp-${c._id}`} optional>
            <input id={`cmp-${c._id}`} type="number" min={0} step="0.01" dir="ltr" className={inputClass} value={amounts[c._id] || ''} onChange={(e) => setAmounts((a) => ({ ...a, [c._id]: e.target.value }))} />
          </Field>
        ))}
        <Field label={t('reason', 'hr')} htmlFor="cmp-note" optional><input id="cmp-note" className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      </div>
    </Dialog>
  );
}
