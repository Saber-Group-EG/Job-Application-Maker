// Employee profile > Leave: balances per type (ledger sums), the ledger
// itself, this employee's requests, and a manual correction for HR.
import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { useAuth } from '../../context/AuthContext';
import { useAdjustLeave, useLeaveBalances, useLeaveSetup } from '../../hooks/queries/useLeave';
import { NewRequestDialog, RequestsTab } from '../../pages/HR/LeavePage';
import { formatDay, leaveTypeName as typeName } from '../../utils/hrFormat';
import { Button, Card, Dialog, ErrorState, Field, SkeletonRows, Table, Td, Th, inputClass, rowClass, selectClass } from '../../pages/promos/components/PromoUI';

export default function EmployeeLeaveTab({ companyId, employeeId }: { companyId: string; employeeId: string }) {
  const { t, locale } = useLocale();
  const { hasPermission } = useAuth();
  const setup = useLeaveSetup(companyId);
  const bal = useLeaveBalances(companyId, employeeId);
  const [creating, setCreating] = useState(false);
  const [adjusting, setAdjusting] = useState(false);
  const typeById = useMemo(() => Object.fromEntries((setup.data?.types || []).map((x) => [x._id, x])), [setup.data]);

  if (setup.isError || bal.isError) return <Card><ErrorState error={setup.error || bal.error} onRetry={() => { void setup.refetch(); void bal.refetch(); }} /></Card>;
  if (!setup.data || !bal.data) return <Card><table className="w-full"><tbody><SkeletonRows rows={4} cols={4} /></tbody></table></Card>;

  const shown = bal.data.balances.filter((b) => typeById[b.leaveTypeId]?.active !== false && (b.tracked || b.unit === 'hours' || b.balance !== 0 || b.pending > 0));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-end gap-2">
        {hasPermission('Leave Management', 'write') && <Button onClick={() => setAdjusting(true)}>{t('adjustBalance', 'hr')}</Button>}
        {hasPermission('Leave Management', 'create') && <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>{t('newLeaveRequest', 'hr')}</Button>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {shown.map((b) => (
          <Card key={b.leaveTypeId} className="p-4">
            <div className="text-xs text-slate-500">{typeName(typeById[b.leaveTypeId], locale)}</div>
            {b.unit === 'hours' ? (
              <>
                <div className="mt-1 text-2xl font-semibold" dir="ltr">{b.hoursPerMonth != null ? `${b.hoursUsed ?? 0} / ${b.hoursPerMonth}` : b.hoursUsed ?? 0}</div>
                <div className="mt-1 text-xs text-slate-500">
                  {t('permitUsedThisMonth', 'hr', { times: b.timesUsed ?? 0 })}{b.timesPerMonth != null ? ` / ${b.timesPerMonth}` : ''}
                </div>
              </>
            ) : (
              <>
                <div className="mt-1 text-2xl font-semibold" dir="ltr">{b.tracked ? b.available : b.balance === 0 ? '—' : -b.balance}</div>
                <div className="mt-1 text-xs text-slate-500">
                  {b.tracked ? t('availableOf', 'hr', { balance: b.balance, pending: b.pending }) : t('takenSoFar', 'hr')}
                </div>
              </>
            )}
          </Card>
        ))}
      </div>
      <div>
        <h3 className="mb-2 text-sm font-semibold">{t('tabRequests', 'hr')}</h3>
        <RequestsTab companyId={companyId} setup={setup.data} employeeId={employeeId} />
      </div>
      <Card>
        <h3 className="border-b border-slate-200 p-4 text-sm font-semibold dark:border-slate-800">{t('ledger', 'hr')}</h3>
        <Table minWidth={640}>
          <thead><tr><Th>{t('date', 'hr')}</Th><Th>{t('leaveType', 'hr')}</Th><Th>{t('movement', 'hr')}</Th><Th>{t('daysCount', 'hr')}</Th></tr></thead>
          <tbody>
            {bal.data.ledger.map((l) => (
              <tr key={l._id} className={rowClass}>
                <Td>{formatDay(l.effectiveDate, locale)}</Td>
                <Td>{typeName(typeById[l.leaveTypeId], locale)}</Td>
                <Td>{t(`ledger_${l.reason}`, 'hr')}{l.note && l.reason === 'adjustment' ? ` · ${l.note}` : ''}</Td>
                <Td><span dir="ltr" className={l.delta < 0 ? 'text-rose-600' : 'text-emerald-700'}>{l.delta > 0 ? `+${l.delta}` : l.delta}</span></Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
      {creating && <NewRequestDialog companyId={companyId} setup={setup.data} employeeId={employeeId} onClose={() => setCreating(false)} />}
      {adjusting && <AdjustDialog companyId={companyId} employeeId={employeeId} types={setup.data.types.filter((x) => x.active)} onClose={() => setAdjusting(false)} />}
    </div>
  );
}

function AdjustDialog({ companyId, employeeId, types, onClose }: { companyId: string; employeeId: string; types: Array<{ _id: string; name: { en: string; ar: string } }>; onClose: () => void }) {
  const { t, locale } = useLocale();
  const adjust = useAdjustLeave(companyId, employeeId);
  const [f, setF] = useState({ leaveTypeId: types[0]?._id || '', delta: '', note: '', effectiveDate: new Date().toISOString().slice(0, 10) });
  const delta = Number(f.delta);
  return (
    <Dialog
      open
      onClose={onClose}
      size="sm"
      title={t('adjustBalance', 'hr')}
      description={t('adjustHint', 'hr')}
      footer={
        <>
          <Button onClick={onClose}>{t('cancel', 'hr')}</Button>
          <Button variant="primary" loading={adjust.isPending} disabled={!delta || !f.note.trim()} onClick={() => adjust.mutate({ leaveTypeId: f.leaveTypeId, delta, note: f.note.trim(), effectiveDate: f.effectiveDate }, { onSuccess: onClose })}>
            {t('save', 'hr')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {adjust.error && <p role="alert" className="text-sm text-rose-600">{adjust.error.message}</p>}
        <Field label={t('leaveType', 'hr')} htmlFor="adj-type">
          <select id="adj-type" className={selectClass} value={f.leaveTypeId} onChange={(e) => setF((s) => ({ ...s, leaveTypeId: e.target.value }))}>
            {types.map((x) => <option key={x._id} value={x._id}>{locale === 'ar' ? x.name.ar || x.name.en : x.name.en || x.name.ar}</option>)}
          </select>
        </Field>
        <Field label={t('daysToAdd', 'hr')} htmlFor="adj-delta" hint={t('daysToAddHint', 'hr')}>
          <input id="adj-delta" type="number" step="0.5" dir="ltr" className={inputClass} value={f.delta} onChange={(e) => setF((s) => ({ ...s, delta: e.target.value }))} />
        </Field>
        <Field label={t('date', 'hr')} htmlFor="adj-date">
          <input id="adj-date" type="date" className={inputClass} value={f.effectiveDate} onChange={(e) => setF((s) => ({ ...s, effectiveDate: e.target.value }))} />
        </Field>
        <Field label={t('reason', 'hr')} htmlFor="adj-note">
          <input id="adj-note" className={inputClass} value={f.note} onChange={(e) => setF((s) => ({ ...s, note: e.target.value }))} placeholder={t('adjustPlaceholder', 'hr')} />
        </Field>
      </div>
    </Dialog>
  );
}
