// Employee profile > Pay: recurring allowances and deductions besides the
// basic salary (which lives in Job history), effective-dated.
import { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { useAuth } from '../../context/AuthContext';
import { useCompensation, usePayrollSetup, useSaveComponent, useSetCompensation } from '../../hooks/queries/usePayroll';
import { formatDay, formatPiasters } from '../../utils/hrFormat';
import { Badge, Button, Card, Dialog, EmptyState, ErrorState, Field, IconButton, SkeletonRows, inputClass, selectClass } from '../../pages/promos/components/PromoUI';
import type { CompensationRow, SalaryComponent } from '../../types/hr';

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

type CustomLine = { key: number; title: string; kind: 'earning' | 'deduction'; amount: string };
const isArabic = (s: string) => /[\u0600-\u06FF]/.test(s);
// Codes are internal: a custom item gets one made up for it.
const newCode = (i: number) => `c_${Date.now().toString(36)}${i}`.slice(0, 30);

// Titles are editable in place (renaming the company's item, so every
// employee sees the new title; finalized payroll runs keep their snapshot),
// and HR can add a custom allowance or deduction without leaving the dialog.
function CompensationDialog({ companyId, employeeId, current, onClose }: { companyId: string; employeeId: string; current?: CompensationRow; onClose: () => void }) {
  const { t, locale } = useLocale();
  const setup = usePayrollSetup(companyId);
  const save = useSetCompensation(companyId);
  const saveComponent = useSaveComponent(companyId);
  const components = (setup.data?.components || []).filter((c) => c.active);
  const lang = locale === 'ar' ? 'ar' : 'en';
  const shown = (c: SalaryComponent) => (lang === 'ar' ? c.name.ar || c.name.en : c.name.en || c.name.ar);
  const [from, setFrom] = useState(today());
  const [note, setNote] = useState('');
  const [amounts, setAmounts] = useState<Record<string, string>>(() =>
    Object.fromEntries((current?.lines || []).map((l) => [l.componentId, String(l.amount / 100)]))
  );
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [customs, setCustoms] = useState<CustomLine[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const setCustom = (key: number, patch: Partial<CustomLine>) => setCustoms((all) => all.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  const emptyTitle = components.some((c) => titles[c._id] !== undefined && !titles[c._id].trim()) || customs.some((x) => !x.title.trim() && Number(x.amount) > 0);

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      for (const c of components) {
        const v = titles[c._id]?.trim();
        if (v && v !== shown(c)) await saveComponent.mutateAsync({ id: c._id, body: { name: { ...c.name, [lang]: v } } });
      }
      const added: Array<{ componentId: string; amount: number }> = [];
      let i = 0;
      for (const x of customs) {
        const title = x.title.trim();
        if (!title) continue;
        const res = (await saveComponent.mutateAsync({
          body: { code: newCode(i++), name: isArabic(title) ? { ar: title, en: '' } : { ar: '', en: title }, kind: x.kind, ...(x.kind === 'deduction' ? { taxable: false, insurable: false } : {}) },
        })) as { data?: { _id?: string } };
        if (res?.data?._id && Number(x.amount) > 0) added.push({ componentId: res.data._id, amount: Number(x.amount) });
      }
      await save.mutateAsync({
        employeeId, effectiveFrom: from, note: note.trim(),
        lines: [...components.filter((c) => Number(amounts[c._id]) > 0).map((c) => ({ componentId: c._id, amount: Number(amounts[c._id]) })), ...added],
      });
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onClose={onClose} title={t('changeAllowances', 'hr')} description={t('allowancesHint', 'hr')}
      footer={<><Button onClick={onClose}>{t('cancel', 'hr')}</Button><Button variant="primary" disabled={emptyTitle} loading={busy} onClick={() => void submit()}>{t('save', 'hr')}</Button></>}>
      <div className="space-y-4">
        {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
        <Field label={t('effectiveFrom', 'hr')} htmlFor="cmp-from"><input id="cmp-from" type="date" className={inputClass} value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
        <div className="space-y-2">
          <div className="flex gap-2 text-xs text-slate-500">
            <span className="flex-1">{t('allowanceTitle', 'hr')}</span>
            <span className="w-28 shrink-0">{t('kind', 'hr')}</span>
            <span className="w-32 shrink-0">{t('amount', 'hr')}</span>
            <span className="w-9 shrink-0" />
          </div>
          {components.map((c) => (
            <div key={c._id} className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <input aria-label={t('allowanceTitle', 'hr')} dir="auto" className={inputClass} value={titles[c._id] ?? shown(c)} onChange={(e) => setTitles((s) => ({ ...s, [c._id]: e.target.value }))} />
              </div>
              <span className="w-28 shrink-0 px-1 text-sm text-slate-500">{t(`kind_${c.kind}`, 'hr')}</span>
              <input aria-label={`${shown(c)} · ${t('amount', 'hr')}`} type="number" min={0} step="0.01" dir="ltr" className={`${inputClass} !w-32 shrink-0`} value={amounts[c._id] || ''} onChange={(e) => setAmounts((a) => ({ ...a, [c._id]: e.target.value }))} />
              <span className="w-9 shrink-0" />
            </div>
          ))}
          {customs.map((x) => (
            <div key={x.key} className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <input aria-label={t('allowanceTitle', 'hr')} dir="auto" autoFocus placeholder={t('customAllowancePlaceholder', 'hr')} className={inputClass} value={x.title} onChange={(e) => setCustom(x.key, { title: e.target.value })} />
              </div>
              <select aria-label={t('kind', 'hr')} className={`${selectClass} !w-28 shrink-0`} value={x.kind} onChange={(e) => setCustom(x.key, { kind: e.target.value as CustomLine['kind'] })}>
                <option value="earning">{t('kind_earning', 'hr')}</option>
                <option value="deduction">{t('kind_deduction', 'hr')}</option>
              </select>
              <input aria-label={t('amount', 'hr')} type="number" min={0} step="0.01" dir="ltr" className={`${inputClass} !w-32 shrink-0`} value={x.amount} onChange={(e) => setCustom(x.key, { amount: e.target.value })} />
              <IconButton label={t('delete', 'hr')} tone="danger" onClick={() => setCustoms((all) => all.filter((y) => y.key !== x.key))}><Trash2 className="size-4" /></IconButton>
            </div>
          ))}
          <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setCustoms((all) => [...all, { key: Date.now(), title: '', kind: 'earning', amount: '' }])}>{t('addCustomAllowance', 'hr')}</Button>
          <p className="text-xs text-slate-500">{t('allowanceTitlesHint', 'hr')}</p>
        </div>
        <Field label={t('reason', 'hr')} htmlFor="cmp-note" optional><input id="cmp-note" className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      </div>
    </Dialog>
  );
}
