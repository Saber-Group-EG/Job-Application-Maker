// Employee profile > Assets (current and past) and > Offboarding (start,
// checklist, blockers, settlement preview, complete / cancel / reopen).
import { useEffect, useState } from 'react';
import { CheckCircle2, Circle, DoorOpen, Package, Pencil, Plus, X } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { useAuth } from '../../context/AuthContext';
import { AssetDialog, AssignDialog, ReturnDialog } from './AssetBits';
import { useEditCaseChecklist, useEmployeeAssets, useEmployeeOffboarding, useLeavingReasons, useOffboardingAction, useStartOffboarding, useUpdateOffboarding } from '../../hooks/queries/useAssetsOffboarding';
import { formatDay, formatPiasters } from '../../utils/hrFormat';
import { Badge, Button, Card, Dialog, EmptyState, ErrorState, Field, IconButton, SkeletonRows, Table, Td, Th, inputClass, rowClass, selectClass, textareaClass } from '../../pages/promos/components/PromoUI';
import type { AssetAssignment, OffboardingCase } from '../../types/hr';

const todayKey = () => new Date().toISOString().slice(0, 10);

// Rehire flag <-> select value.
const rehireValue = (v?: boolean | null) => (v === true ? 'yes' : v === false ? 'no' : '');
const rehireFrom = (v: string) => (v === 'yes' ? true : v === 'no' ? false : null);

// The leaving reason and the "would rehire" flag, as two selects. A reason
// no longer on the company's list stays selectable on the case that has it.
function LeavingFields({ companyId, reason, rehire, onReason, onRehire, disabled, idPrefix }: {
  companyId: string; reason: string; rehire: string; onReason: (v: string) => void; onRehire: (v: string) => void; disabled?: boolean; idPrefix: string;
}) {
  const { t } = useLocale();
  const { data: reasons = [] } = useLeavingReasons(companyId);
  const options = reason && !reasons.includes(reason) ? [reason, ...reasons] : reasons;
  return (
    <>
      <Field label={t('leavingReason', 'hr')} htmlFor={`${idPrefix}-lr`} hint={t('leavingReasonHint', 'hr')} optional>
        <select id={`${idPrefix}-lr`} className={selectClass} disabled={disabled} value={reason} onChange={(e) => onReason(e.target.value)}>
          <option value="">—</option>
          {options.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
      </Field>
      <Field label={t('rehireEligible', 'hr')} htmlFor={`${idPrefix}-rh`} optional>
        <select id={`${idPrefix}-rh`} className={selectClass} disabled={disabled} value={rehire} onChange={(e) => onRehire(e.target.value)}>
          <option value="">{t('notDecided', 'hr')}</option>
          <option value="yes">{t('yes', 'hr')}</option>
          <option value="no">{t('no', 'hr')}</option>
        </select>
      </Field>
    </>
  );
}

export function EmployeeAssetsTab({ companyId, employeeId }: { companyId: string; employeeId: string }) {
  const { t, locale } = useLocale();
  const { hasPermission } = useAuth();
  const q = useEmployeeAssets(companyId, employeeId);
  const [adding, setAdding] = useState(false);
  const [creating, setCreating] = useState(false);
  const [returning, setReturning] = useState<AssetAssignment | null>(null);
  const canWrite = hasPermission('Employee Management', 'write');
  if (q.isError) return <Card><ErrorState error={q.error} onRetry={() => q.refetch()} /></Card>;
  return (
    <Card>
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
        <h3 className="text-sm font-semibold">{t('assets', 'hr')}</h3>
        {canWrite && (
          <div className="flex gap-2">
            <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>{t('addAsset', 'hr')}</Button>
            <Button size="sm" variant="primary" onClick={() => setAdding(true)}>{t('handOverExisting', 'hr')}</Button>
          </div>
        )}
      </div>
      {q.isLoading ? <table className="w-full"><tbody><SkeletonRows rows={3} cols={4} /></tbody></table> : !q.data?.length ? (
        <EmptyState icon={<Package className="size-6" />} title={t('noAssetsHeld', 'hr')} />
      ) : (
        <Table minWidth={760}>
          <thead><tr><Th>{t('asset', 'hr')}</Th><Th>{t('handedOver', 'hr')}</Th><Th>{t('returned', 'hr')}</Th><Th>{t('condition', 'hr')}</Th><Th align="end"><span className="sr-only">{t('actions', 'hr')}</span></Th></tr></thead>
          <tbody>
            {q.data.map((a) => (
              <tr key={a._id} className={`${rowClass} ${a.returnedAt ? 'text-slate-500' : ''}`}>
                <Td><span className="font-medium">{a.asset?.name || '—'}</span>{a.asset?.serial && <div className="font-mono text-xs" dir="ltr">{a.asset.serial}</div>}</Td>
                <Td>{formatDay(a.assignedAt, locale)}{a.acknowledgedAt && <div className="text-xs text-emerald-700">{t('acknowledged', 'hr')}</div>}</Td>
                <Td>{a.returnedAt ? formatDay(a.returnedAt, locale) : <Badge tone="blue">{t('withEmployee', 'hr')}</Badge>}</Td>
                <Td className="text-xs">{[a.conditionOut, a.conditionIn].filter(Boolean).join(' → ') || '—'}</Td>
                <Td align="end">{canWrite && !a.returnedAt && <Button size="sm" onClick={() => setReturning(a)}>{t('takeBack', 'hr')}</Button>}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {adding && <AssignDialog companyId={companyId} employeeId={employeeId} onClose={() => setAdding(false)} />}
      {creating && <AssetDialog companyId={companyId} asset={null} assignTo={employeeId} onClose={() => setCreating(false)} />}
      {returning && <ReturnDialog companyId={companyId} assignmentId={returning._id} name={returning.asset?.name} onClose={() => setReturning(null)} />}
    </Card>
  );
}

export function EmployeeOffboardingTab({ companyId, employeeId }: { companyId: string; employeeId: string }) {
  const { t, locale } = useLocale();
  const { hasPermission } = useAuth();
  const q = useEmployeeOffboarding(companyId, employeeId);
  const [starting, setStarting] = useState(false);
  const canWrite = hasPermission('Employee Management', 'write');
  if (q.isError) return <Card><ErrorState error={q.error} onRetry={() => q.refetch()} /></Card>;
  if (q.isLoading) return <Card><table className="w-full"><tbody><SkeletonRows rows={3} cols={3} /></tbody></table></Card>;
  const c = q.data;
  if (!c || c.status === 'cancelled') {
    return (
      <Card>
        <EmptyState icon={<DoorOpen className="size-6" />} title={t('noOffboarding', 'hr')} text={c?.reopenedAt ? t('reopenedNote', 'hr', { date: formatDay(c.reopenedAt, locale), reason: c.reopenReason }) : t('noOffboardingText', 'hr')}
          action={canWrite && <Button onClick={() => setStarting(true)}>{t('startOffboarding', 'hr')}</Button>} />
        {starting && <StartDialog companyId={companyId} employeeId={employeeId} onClose={() => setStarting(false)} />}
      </Card>
    );
  }
  return <CaseView companyId={companyId} c={c} canWrite={canWrite} canReopen={hasPermission('Employee Sensitive Data', 'write')} />;
}

function StartDialog({ companyId, employeeId, onClose }: { companyId: string; employeeId: string; onClose: () => void }) {
  const { t } = useLocale();
  const start = useStartOffboarding(companyId);
  const [f, setF] = useState({ kind: 'resignation' as 'resignation' | 'termination', reason: '', leavingReason: '', rehire: '', noticeDate: todayKey(), noticeDays: '30', lastWorkingDay: '' });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));
  const suggested = f.noticeDate && f.noticeDays ? new Date(new Date(f.noticeDate).getTime() + Number(f.noticeDays) * 86400000).toISOString().slice(0, 10) : '';
  const lwd = f.lastWorkingDay || suggested;
  return (
    <Dialog open onClose={onClose} title={t('startOffboarding', 'hr')} description={t('startOffboardingHint', 'hr')}
      footer={<><Button onClick={onClose}>{t('cancel', 'hr')}</Button><Button variant="primary" disabled={!lwd} loading={start.isPending} onClick={() => start.mutate({ employeeId, kind: f.kind, reason: f.reason.trim(), leavingReason: f.leavingReason, rehireEligible: rehireFrom(f.rehire), noticeDate: f.noticeDate, noticeDays: Number(f.noticeDays) || 0, lastWorkingDay: lwd }, { onSuccess: onClose })}>{t('save', 'hr')}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        {start.error && <p role="alert" className="text-sm text-rose-600 sm:col-span-2">{start.error.message}</p>}
        <Field label={t('offboardingKind', 'hr')} htmlFor="of-kind"><select id="of-kind" className={selectClass} value={f.kind} onChange={set('kind')}><option value="resignation">{t('kind_resignation', 'hr')}</option><option value="termination">{t('kind_termination', 'hr')}</option></select></Field>
        <Field label={t('noticeDate', 'hr')} htmlFor="of-nd"><input id="of-nd" type="date" className={inputClass} value={f.noticeDate} onChange={set('noticeDate')} /></Field>
        <Field label={t('noticeDays', 'hr')} htmlFor="of-days"><input id="of-days" type="number" min={0} dir="ltr" className={inputClass} value={f.noticeDays} onChange={set('noticeDays')} /></Field>
        <Field label={t('lastWorkingDay', 'hr')} htmlFor="of-lwd" hint={t('lastDayHint', 'hr')}><input id="of-lwd" type="date" className={inputClass} value={lwd} onChange={set('lastWorkingDay')} /></Field>
        <LeavingFields companyId={companyId} idPrefix="of" reason={f.leavingReason} rehire={f.rehire} onReason={(v) => setF((s) => ({ ...s, leavingReason: v }))} onRehire={(v) => setF((s) => ({ ...s, rehire: v }))} />
        <div className="sm:col-span-2"><Field label={t('leavingNotes', 'hr')} htmlFor="of-reason" optional><textarea id="of-reason" className={textareaClass} value={f.reason} onChange={set('reason')} /></Field></div>
      </div>
    </Dialog>
  );
}

function CaseView({ companyId, c, canWrite, canReopen }: { companyId: string; c: OffboardingCase; canWrite: boolean; canReopen: boolean }) {
  const { t, locale } = useLocale();
  const update = useUpdateOffboarding(companyId);
  const action = useOffboardingAction(companyId);
  const [override, setOverride] = useState('');
  const [notes, setNotes] = useState(c.exitInterview?.notes || '');
  const [reopening, setReopening] = useState(false);
  const [reopenReason, setReopenReason] = useState('');
  const error = update.error?.message || action.error?.message;
  // A tick shows at once and is sent as shown (not "the opposite of the last
  // loaded list", which is stale while quick clicks are still saving). It is
  // kept until the reloaded case agrees, and dropped if the save fails.
  const [ticks, setTicks] = useState<Record<string, boolean>>({});
  useEffect(() => {
    setTicks((p) => {
      const left = Object.fromEntries(Object.entries(p).filter(([k, v]) => c.checklist.find((x) => x.key === k)?.done !== v));
      return Object.keys(left).length === Object.keys(p).length ? p : left;
    });
  }, [c.checklist]);
  const tick = (key: string, next: boolean) => {
    setTicks((p) => ({ ...p, [key]: next }));
    update.mutateAsync({ id: c._id, body: { items: [{ key, done: next }] } }).catch(() =>
      setTicks((p) => {
        if (p[key] !== next) return p;
        const rest = { ...p };
        delete rest[key];
        return rest;
      })
    );
  };
  const assetBlock = c.blockers?.find((b) => b.key === 'assets_returned');
  const s = c.settlement;
  const editable = canWrite && c.status === 'open';
  const [editingList, setEditingList] = useState(false);
  // Today in Cairo (the HR calendar), to know whether the last working day has come.
  const todayKey = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
  const lastDayCame = String(c.lastWorkingDay).slice(0, 10) <= todayKey;
  const waitingToEnd = c.status === 'completed' && !c.executedAt;
  return (
    <div className="space-y-6">
      <Card className="flex flex-wrap items-center justify-between gap-3 p-5">
        <div>
          <div className="flex items-center gap-2 text-sm font-semibold">
            {t(`kind_${c.kind}`, 'hr')}
            <Badge tone={c.executedAt ? 'slate' : c.status === 'completed' ? 'green' : 'amber'}>{c.executedAt ? t('employmentEnded', 'hr') : t(`off_${c.status}`, 'hr')}</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500">{t('lastDayOn', 'hr', { date: formatDay(c.lastWorkingDay, locale) })}{c.leavingReason ? ` · ${c.leavingReason}` : ''}{c.reason ? ` · ${c.reason}` : ''}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {editable && <Button variant="primary" disabled={!!c.blockers?.length} loading={action.isPending} onClick={() => action.mutate({ id: c._id, action: 'complete' })}>{t('completeOffboarding', 'hr')}</Button>}
          {canWrite && waitingToEnd && lastDayCame && <Button variant="danger" loading={action.isPending} onClick={() => action.mutate({ id: c._id, action: 'end-now' })}>{t('endEmploymentNow', 'hr')}</Button>}
          {canWrite && !c.executedAt && <Button variant="ghost" loading={action.isPending} onClick={() => action.mutate({ id: c._id, action: 'cancel' })}>{t('cancelOffboarding', 'hr')}</Button>}
          {canReopen && c.executedAt && <Button variant="danger" onClick={() => setReopening(true)}>{t('reopenTermination', 'hr')}</Button>}
        </div>
      </Card>
      {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
      {c.executedAt ? (
        <Card className="space-y-1 p-4 text-sm">
          <p className="font-semibold">{t('employmentEnded', 'hr')}</p>
          <p>✓ {t('endedStatusLeft', 'hr')}</p>
          <p>✓ {t('endedHistoryClosed', 'hr', { date: formatDay(c.lastWorkingDay, locale) })}</p>
          <p>✓ {t('endedLoginClosed', 'hr')}</p>
        </Card>
      ) : (
        <p className={waitingToEnd ? 'rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300' : 'text-xs text-slate-500'}>
          {t(waitingToEnd ? (lastDayCame ? 'completedEndNowHint' : 'completedEndsOn') : 'endsAutomatically', 'hr', { date: formatDay(c.lastWorkingDay, locale) })}
        </p>
      )}

      <Card>
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
          <h3 className="text-sm font-semibold">{t('checklist', 'hr')}</h3>
          {editable && <Button size="sm" variant="ghost" icon={<Pencil className="size-4" />} onClick={() => setEditingList((v) => !v)}>{editingList ? t('done', 'hr') : t('offEditChecklist', 'hr')}</Button>}
        </div>
        {editingList && <CaseChecklistEditor companyId={companyId} caseId={c._id} items={c.checklist} />}
        <ul className={`divide-y divide-slate-100 dark:divide-slate-800 ${editingList ? 'hidden' : ''}`}>
          {c.checklist.map((it) => {
            const isAssets = it.key === 'assets_returned';
            const done = isAssets ? !assetBlock : ticks[it.key] ?? it.done;
            return (
              <li key={it.key} className="flex flex-wrap items-center gap-3 p-4 text-sm">
                {/* The whole row ticks; the assets row follows the asset register (return or override below). */}
                <button type="button" disabled={!editable || isAssets} aria-pressed={done} title={isAssets && editable ? t('assetsRowHint', 'hr') : undefined} onClick={() => tick(it.key, !done)} className="flex flex-1 items-center gap-3 text-start disabled:cursor-default">
                  {done ? <CheckCircle2 className="size-5 shrink-0 text-emerald-600" /> : <Circle className="size-5 shrink-0 text-slate-400" />}
                  <span className="flex-1">{locale === 'ar' ? it.title.ar || it.title.en : it.title.en || it.title.ar}</span>
                </button>
                {isAssets && (c.openAssets || 0) > 0 && <Badge tone={c.assetOverride ? 'amber' : 'red'}>{t('assetsOut', 'hr', { n: c.openAssets || 0 })}</Badge>}
                {it.doneBy && !isAssets && <span className="text-xs text-slate-500">{it.doneBy}</span>}
              </li>
            );
          })}
        </ul>
        {editable && (c.openAssets || 0) > 0 && !c.assetOverride && (
          <div className="flex flex-wrap items-end gap-2 border-t border-slate-200 p-4 dark:border-slate-800">
            <div className="min-w-64 flex-1"><Field label={t('assetOverride', 'hr')} htmlFor="of-ovr" hint={t('assetOverrideHint', 'hr')}><input id="of-ovr" className={inputClass} value={override} onChange={(e) => setOverride(e.target.value)} /></Field></div>
            <Button disabled={override.trim().length < 3} loading={update.isPending} onClick={() => update.mutate({ id: c._id, body: { assetOverrideReason: override.trim() } })}>{t('save', 'hr')}</Button>
          </div>
        )}
        {c.assetOverride && <p className="border-t border-slate-200 p-4 text-xs text-amber-700 dark:border-slate-800">{t('overrideNote', 'hr', { reason: c.assetOverride.reason })}</p>}
      </Card>

      <Card className="grid gap-4 p-5 sm:grid-cols-2">
        <h3 className="text-sm font-semibold sm:col-span-2">{t('whyLeaving', 'hr')}</h3>
        <LeavingFields
          companyId={companyId}
          idPrefix="of-case"
          disabled={!canWrite || c.status === 'cancelled' || update.isPending}
          reason={c.leavingReason || ''}
          rehire={rehireValue(c.rehireEligible)}
          onReason={(v) => update.mutate({ id: c._id, body: { leavingReason: v } })}
          onRehire={(v) => update.mutate({ id: c._id, body: { rehireEligible: rehireFrom(v) } })}
        />
      </Card>

      <Card className="space-y-3 p-5">
        <h3 className="text-sm font-semibold">{t('exitInterview', 'hr')}</h3>
        <textarea aria-label={t('exitInterview', 'hr')} className={textareaClass} disabled={!editable} value={notes} onChange={(e) => setNotes(e.target.value)} />
        {editable && <Button size="sm" loading={update.isPending} onClick={() => update.mutate({ id: c._id, body: { exitInterview: { done: !!notes.trim(), notes } } })}>{t('save', 'hr')}</Button>}
      </Card>

      <Card className="space-y-2 p-5 text-sm">
        <h3 className="font-semibold">{t('settlementPreview', 'hr')}</h3>
        <p className="text-xs text-slate-500">{t('settlementHint', 'hr')}</p>
        {s?.hidden ? (
          <p>{t('unusedLeaveDays', 'hr')}: <b dir="ltr">{s.leaveDays}</b></p>
        ) : s ? (
          <dl className="grid gap-2 sm:grid-cols-2">
            <div className="flex justify-between gap-3"><dt>{t('lastMonthPay', 'hr', { worked: s.worked ?? 0, days: s.inMonth ?? 0 })}</dt><dd className="tabular-nums">{formatPiasters(s.proratedPay ?? 0, locale)}</dd></div>
            <div className="flex justify-between gap-3"><dt>{t('unusedLeave', 'hr', { days: s.leaveDays })}</dt><dd className="tabular-nums">{formatPiasters(s.leaveAmount ?? 0, locale)}</dd></div>
            <div className="flex justify-between gap-3 font-semibold sm:col-span-2"><dt>{t('total', 'hr')}</dt><dd className="tabular-nums">{formatPiasters(s.total ?? 0, locale)}</dd></div>
          </dl>
        ) : null}
      </Card>

      {reopening && (
        <Dialog open onClose={() => setReopening(false)} size="sm" title={t('reopenTermination', 'hr')} description={t('reopenHint', 'hr')}
          footer={<><Button onClick={() => setReopening(false)}>{t('cancel', 'hr')}</Button><Button variant="danger" disabled={reopenReason.trim().length < 3} loading={action.isPending} onClick={() => action.mutate({ id: c._id, action: 'reopen', reason: reopenReason.trim() }, { onSuccess: () => setReopening(false) })}>{t('reopenTermination', 'hr')}</Button></>}>
          <Field label={t('reason', 'hr')} htmlFor="ro-reason"><input id="ro-reason" className={inputClass} value={reopenReason} onChange={(e) => setReopenReason(e.target.value)} /></Field>
        </Dialog>
      )}
    </div>
  );
}

// Edit one case's checklist: rename, remove or add items. "Assets returned"
// follows the asset register and stays.
function CaseChecklistEditor({ companyId, caseId, items }: { companyId: string; caseId: string; items: OffboardingCase['checklist'] }) {
  const { t } = useLocale();
  const edit = useEditCaseChecklist(companyId);
  const [names, setNames] = useState<Record<string, { en: string; ar: string }>>({});
  const [draft, setDraft] = useState({ en: '', ar: '' });
  const renamed = Object.entries(names).filter(([k, v]) => {
    const it = items.find((x) => x.key === k);
    return it && (v.en !== it.title.en || v.ar !== it.title.ar);
  });
  return (
    <div className="space-y-3 p-4">
      {edit.error && <p role="alert" className="text-sm text-rose-600">{edit.error.message}</p>}
      <ul className="space-y-2">
        {items.map((it) => {
          const v = names[it.key] ?? { en: it.title.en, ar: it.title.ar };
          const fixed = it.key === 'assets_returned';
          return (
            <li key={it.key} className="flex items-center gap-2">
              <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
                <input aria-label={t('titleEn', 'hr')} className={inputClass} disabled={fixed} value={v.en} onChange={(e) => setNames((n) => ({ ...n, [it.key]: { ...v, en: e.target.value } }))} />
                <input aria-label={t('titleAr', 'hr')} dir="rtl" className={inputClass} disabled={fixed} value={v.ar} onChange={(e) => setNames((n) => ({ ...n, [it.key]: { ...v, ar: e.target.value } }))} />
              </div>
              <IconButton label={t('delete', 'hr')} tone="danger" disabled={fixed || edit.isPending} onClick={() => edit.mutate({ id: caseId, body: { remove: [it.key] } })}><X className="size-4" /></IconButton>
            </li>
          );
        })}
      </ul>
      {renamed.length > 0 && (
        <Button size="sm" loading={edit.isPending} onClick={() => edit.mutate({ id: caseId, body: { rename: renamed.map(([key, title]) => ({ key, title })) } }, { onSuccess: () => setNames({}) })}>{t('save', 'hr')}</Button>
      )}
      <div className="flex flex-wrap items-end gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
        <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
          <Field label={t('offNewItem', 'hr')} htmlFor="cc-en"><input id="cc-en" className={inputClass} value={draft.en} onChange={(e) => setDraft((d) => ({ ...d, en: e.target.value }))} /></Field>
          <Field label={t('offNewItemAr', 'hr')} htmlFor="cc-ar"><input id="cc-ar" dir="rtl" className={inputClass} value={draft.ar} onChange={(e) => setDraft((d) => ({ ...d, ar: e.target.value }))} /></Field>
        </div>
        <Button icon={<Plus className="size-4" />} disabled={(!draft.en.trim() && !draft.ar.trim()) || edit.isPending} onClick={() => edit.mutate({ id: caseId, body: { add: [draft] } }, { onSuccess: () => setDraft({ en: '', ar: '' }) })}>{t('add', 'hr')}</Button>
      </div>
    </div>
  );
}
