// Payroll settings of one company: statutory rates by date (insurance, tax
// brackets) and salary components. Each company enters its own rates, each
// from a date; none are built in. Rows seeded before that stay marked
// "To confirm". Shown in Payroll > Settings and in
// Company settings > Payroll. Saving reloads the other open tabs.
import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { usePayrollSetup, useSaveComponent, useSavePayrollSettings } from '../../hooks/queries/usePayroll';
import { formatDay, formatPiasters } from '../../utils/hrFormat';
import {
  Badge, Button, Card, Dialog, ErrorState, Field, IconButton, SkeletonRows, Switch, Table, Td, Th, inputClass, rowClass, selectClass,
} from '../../pages/promos/components/PromoUI';
import type { PayrollSettingsRow, SalaryComponent } from '../../types/hr';

// ─── Settings ────────────────────────────────────────────────────────────────

const egp = (p: number | null) => (p == null ? '' : String(p / 100));
const pct = (bp: number) => String(bp / 100);

export default function PayrollSettingsPanel({ companyId }: { companyId: string }) {
  const { t, locale } = useLocale();
  const setup = usePayrollSetup(companyId);
  const [editing, setEditing] = useState<PayrollSettingsRow | null>(null);
  const [comp, setComp] = useState<SalaryComponent | 'new' | null>(null);
  if (setup.isError) return <Card><ErrorState error={setup.error} onRetry={() => setup.refetch()} /></Card>;
  if (!setup.data) return <Card><table className="w-full"><tbody><SkeletonRows rows={4} cols={3} /></tbody></table></Card>;
  // Nothing is built in: with no rows yet, the first one starts empty.
  const blank: PayrollSettingsRow = {
    _id: '', effectiveFrom: `${new Date().getFullYear()}-01-01`, insurance: { employeeRateBp: 0, employerRateBp: 0, minInsurable: 0, maxInsurable: 0 },
    tax: { personalExemption: 0, brackets: [{ upTo: null, rateBp: 0 }], highIncomeTiers: [] }, minimumWage: null, dailyRateDivisor: 30, hoursPerDay: 8, confirmed: false, note: '',
  };
  const current = setup.data.settings[0];
  return (
    <div className="space-y-6">
      {setup.data.settings.some((s) => !s.confirmed) && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">{t('payrollPlaceholderNote', 'hr')}</p>
      )}
      <Card>
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
          <h2 className="text-sm font-semibold">{t('statutorySettings', 'hr')}</h2>
          <Button size="sm" variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditing(current ? { ...current, _id: '', effectiveFrom: `${new Date().getFullYear() + 1}-01-01` } : blank)}>{t('newRates', 'hr')}</Button>
        </div>
        <Table minWidth={820}>
          <thead><tr><Th>{t('effectiveFrom', 'hr')}</Th><Th>{t('insuranceRates', 'hr')}</Th><Th>{t('insurableWage', 'hr')}</Th><Th>{t('personalExemption', 'hr')}</Th><Th>{t('taxBrackets', 'hr')}</Th><Th>{t('minimumWage', 'hr')}</Th><Th align="end"><span className="sr-only">{t('actions', 'hr')}</span></Th></tr></thead>
          <tbody>
            {!setup.data.settings.length && (
              <tr><td colSpan={7} className="px-4 py-3 text-sm text-slate-500">{t('noPayrollSettings', 'hr')}</td></tr>
            )}
            {setup.data.settings.map((s) => (
              <tr key={s._id} className={rowClass}>
                <Td>{formatDay(s.effectiveFrom, locale)}{!s.confirmed && <span className="ms-2"><Badge tone="amber">{t('toConfirm', 'hr')}</Badge></span>}</Td>
                <Td><span dir="ltr">{pct(s.insurance.employeeRateBp)}% / {pct(s.insurance.employerRateBp)}%</span></Td>
                <Td>{formatPiasters(s.insurance.minInsurable, locale)} – {formatPiasters(s.insurance.maxInsurable, locale)}</Td>
                <Td>{formatPiasters(s.tax.personalExemption, locale)}</Td>
                <Td className="text-xs">
                  {s.tax.brackets.map((b) => `${b.upTo == null ? '∞' : formatPiasters(b.upTo, locale)}: ${pct(b.rateBp)}%`).join(' · ')}
                  {!!s.tax.highIncomeTiers?.length && <div className="mt-1 text-slate-500">{t('bracketsMoveAbove', 'hr', { amount: formatPiasters(Math.min(...s.tax.highIncomeTiers.map((x) => x.above)), locale) })}</div>}
                </Td>
                <Td>{s.minimumWage ? formatPiasters(s.minimumWage, locale) : '—'}</Td>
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
    hours: String(row.hoursPerDay || 8),
    minWage: egp(row.minimumWage ?? null),
  });
  const [tiers, setTiers] = useState((row.tax.highIncomeTiers || []).map((x) => ({ above: egp(x.above), startAt: String(x.startAt) })));
  const [brackets, setBrackets] = useState(row.tax.brackets.map((b) => ({ upTo: egp(b.upTo), rate: pct(b.rateBp) })));
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));
  const submit = () =>
    save.mutate(
      {
        effectiveFrom: f.effectiveFrom,
        insurance: { employeeRate: Number(f.emp), employerRate: Number(f.er), minInsurable: Number(f.min), maxInsurable: Number(f.max) },
        tax: {
          personalExemption: Number(f.exemption),
          brackets: brackets.map((b) => ({ upTo: b.upTo.trim() === '' ? null : Number(b.upTo), rate: Number(b.rate) })),
          highIncomeTiers: tiers.filter((x) => x.above.trim() !== '').map((x) => ({ above: Number(x.above), startAt: Number(x.startAt) })),
        },
        minimumWage: f.minWage.trim() === '' ? null : Number(f.minWage),
        dailyRateDivisor: Number(f.divisor) || 30,
        hoursPerDay: Number(f.hours) || 8,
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
        <Field label={t('hoursPerDay', 'hr')} htmlFor="ps-hours" hint={t('hoursPerDayHint', 'hr')}><input id="ps-hours" type="number" min={1} max={24} step="0.5" dir="ltr" className={inputClass} value={f.hours} onChange={set('hours')} /></Field>
        <Field label={t('minimumWage', 'hr')} htmlFor="ps-mw" hint={t('minimumWageHint', 'hr')}><input id="ps-mw" type="number" dir="ltr" className={inputClass} value={f.minWage} onChange={set('minWage')} /></Field>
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
        <fieldset className="sm:col-span-3">
          <legend className="mb-1 text-sm text-slate-600 dark:text-slate-300">{t('highIncomeTiers', 'hr')}</legend>
          <p className="mb-2 text-xs text-slate-500">{t('highIncomeTiersHint', 'hr')}</p>
          <div className="space-y-2">
            {tiers.map((x, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="text-slate-500">{t('tierAbove', 'hr')}</span>
                <input aria-label={t('tierAbove', 'hr')} type="number" dir="ltr" className={`${inputClass} !w-40`} value={x.above} onChange={(e) => setTiers((all) => all.map((y, j) => (j === i ? { ...y, above: e.target.value } : y)))} />
                <span className="text-slate-500">{t('tierStartsAt', 'hr')}</span>
                <select aria-label={t('tierStartsAt', 'hr')} className={`${selectClass} !w-auto`} value={x.startAt} onChange={(e) => setTiers((all) => all.map((y, j) => (j === i ? { ...y, startAt: e.target.value } : y)))}>
                  {brackets.map((b, k) => k > 0 && <option key={k} value={String(k)}>{`${b.rate}%`}</option>)}
                </select>
                <IconButton label={t('delete', 'hr')} tone="danger" onClick={() => setTiers((all) => all.filter((_, j) => j !== i))}><Trash2 className="size-4" /></IconButton>
              </div>
            ))}
            <Button size="sm" onClick={() => setTiers((all) => [...all, { above: '', startAt: '1' }])}>{t('addTier', 'hr')}</Button>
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
  // The code is optional: left empty, one is made up (custom items need no code).
  const codeOk = !f.code || /^[a-z0-9_]{2,30}$/.test(f.code);
  return (
    <Dialog open onClose={onClose} title={comp ? t('editComponent', 'hr') : t('addComponent', 'hr')}
      footer={<><Button onClick={onClose}>{t('cancel', 'hr')}</Button><Button variant="primary" disabled={!codeOk || (!f.ar.trim() && !f.en.trim())} loading={save.isPending} onClick={() => save.mutate({ id: comp?._id, body: { ...(comp ? {} : { code: f.code || `c_${Date.now().toString(36)}` }), name: { ar: f.ar.trim(), en: f.en.trim() }, kind: f.kind as 'earning' | 'deduction', taxable: f.taxable, insurable: f.insurable, active: f.active } }, { onSuccess: onClose })}>{t('save', 'hr')}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        {save.error && <p role="alert" className="text-sm text-rose-600 sm:col-span-2">{save.error.message}</p>}
        <Field label={t('titleAr', 'hr')} htmlFor="cp-ar"><input id="cp-ar" dir="rtl" className={inputClass} value={f.ar} onChange={(e) => setF((s) => ({ ...s, ar: e.target.value }))} /></Field>
        <Field label={t('titleEn', 'hr')} htmlFor="cp-en"><input id="cp-en" dir="ltr" className={inputClass} value={f.en} onChange={(e) => setF((s) => ({ ...s, en: e.target.value }))} /></Field>
        <Field label={t('code', 'hr')} htmlFor="cp-code" hint={t('codeHint', 'hr')} optional={!comp}><input id="cp-code" dir="ltr" disabled={!!comp} className={inputClass} value={f.code} onChange={(e) => setF((s) => ({ ...s, code: e.target.value.toLowerCase() }))} /></Field>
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
