// Employee profile > Attendance: shift and work location (effective-dated),
// the last 30 days, the punches, and corrections (append-only).
import { useMemo, useState } from 'react';
import { Ban, Check, Plus, X } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { useAuth } from '../../context/AuthContext';
import { useAssignShift, useAssignments, useAttendanceDays, useCorrections, useCreateCorrection, useDecideCorrection, useLocations, useRotations, useShifts } from '../../hooks/queries/useAttendance';
import EmployeeSchedule from './EmployeeSchedule';
import CheckinExceptions from './CheckinExceptions';
import { formatClock, formatDay, formatMinutes } from '../../utils/hrFormat';
import { DayStatusBadge } from './AttendanceBits';
import { Badge, Button, Card, Dialog, ErrorState, Field, IconButton, SkeletonRows, Table, Td, Th, inputClass, rowClass, selectClass } from '../../pages/promos/components/PromoUI';
import type { Punch } from '../../types/hr';

const iso = (d: Date) => d.toISOString().slice(0, 10);

export default function EmployeeAttendanceTab({ companyId, employeeId }: { companyId: string; employeeId: string }) {
  const { t, locale } = useLocale();
  const { hasPermission } = useAuth();
  const [to] = useState(() => iso(new Date()));
  const [from] = useState(() => iso(new Date(Date.now() - 30 * 86400000)));
  const days = useAttendanceDays(companyId, employeeId, from, to);
  const assignments = useAssignments(companyId, employeeId);
  const shifts = useShifts(companyId);
  const locations = useLocations(companyId);
  const rotations = useRotations(companyId);
  const rotationName = useMemo(() => Object.fromEntries((rotations.data || []).map((r) => [r._id, locale === 'ar' ? r.name.ar || r.name.en : r.name.en || r.name.ar])), [rotations.data, locale]);
  const [assigning, setAssigning] = useState(false);
  const [correcting, setCorrecting] = useState<{ kind: 'add' } | { kind: 'void'; punch: Punch } | null>(null);
  const shiftName = useMemo(() => Object.fromEntries((shifts.data || []).map((s) => [s._id, locale === 'ar' ? s.name.ar || s.name.en : s.name.en || s.name.ar])), [shifts.data, locale]);
  const locName = useMemo(() => Object.fromEntries((locations.data || []).map((l) => [l._id, l.name])), [locations.data]);
  const today = iso(new Date());
  const current = (assignments.data || []).find((a) => a.effectiveFrom.slice(0, 10) <= today && (!a.effectiveTo || a.effectiveTo.slice(0, 10) > today));
  const canAdmin = hasPermission('Attendance Management', 'write');
  const canCorrect = hasPermission('Attendance Management', 'create');

  if (days.isError) return <Card><ErrorState error={days.error} onRetry={() => days.refetch()} /></Card>;

  return (
    <div className="space-y-6">
      <Card className="flex flex-wrap items-center justify-between gap-3 p-5">
        <div>
          <div className="text-xs text-slate-500">{t('currentShift', 'hr')}</div>
          <div className="mt-1 text-sm font-medium">
            {current ? `${current.rotationId ? `${t('rotation', 'hr')}: ${rotationName[current.rotationId] || '…'}` : shiftName[current.shiftId || ''] || '…'}${current.workLocationId ? ` · ${locName[current.workLocationId] || ''}` : ''}` : t('noShiftAssigned', 'hr')}
          </div>
          {(assignments.data || []).some((a) => a.effectiveFrom.slice(0, 10) > today) && <div className="mt-1 text-xs text-sky-700">{t('scheduledChange', 'hr')}</div>}
        </div>
        <div className="flex gap-2">
          {canAdmin && <CheckinExceptions companyId={companyId} employeeId={employeeId} compact />}
          {canCorrect && <Button icon={<Plus className="size-4" />} onClick={() => setCorrecting({ kind: 'add' })}>{t('addMissingPunch', 'hr')}</Button>}
          {canAdmin && <Button variant="ghost" onClick={() => window.open(`/company-settings/shifts?company=${companyId}`, '_blank', 'noopener')}>{t('manageShifts', 'hr')}</Button>}
          {canAdmin && <Button variant="primary" onClick={() => setAssigning(true)}>{t('assignShift', 'hr')}</Button>}
        </div>
      </Card>

      <EmployeeSchedule companyId={companyId} employeeId={employeeId} canEdit={canAdmin} />

      <PendingCorrections companyId={companyId} employeeId={employeeId} />

      <Card>
        <h3 className="border-b border-slate-200 p-4 text-sm font-semibold dark:border-slate-800">{t('last30Days', 'hr')}</h3>
        <Table minWidth={760}>
          <thead><tr><Th>{t('date', 'hr')}</Th><Th>{t('status', 'hr')}</Th><Th>{t('checkIn', 'hr')}</Th><Th>{t('checkOut', 'hr')}</Th><Th>{t('late', 'hr')}</Th><Th>{t('overtime', 'hr')}</Th></tr></thead>
          <tbody>
            {days.isLoading ? <SkeletonRows rows={5} cols={6} /> : (days.data?.days || []).map((d) => (
              <tr key={d.date} className={rowClass}>
                <Td>{formatDay(d.date, locale)}</Td>
                <Td><DayStatusBadge status={d.status} /></Td>
                <Td>{formatClock(d.firstIn, locale)}</Td>
                <Td>{d.missingOut ? t('missingOut', 'hr') : formatClock(d.lastOut, locale)}</Td>
                <Td>{d.lateMinutes ? formatMinutes(d.lateMinutes, t) : '—'}</Td>
                <Td>{d.overtimeMinutes ? formatMinutes(d.overtimeMinutes, t) : '—'}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>

      <Card>
        <h3 className="border-b border-slate-200 p-4 text-sm font-semibold dark:border-slate-800">{t('punches', 'hr')}</h3>
        <Table minWidth={640}>
          <thead><tr><Th>{t('date', 'hr')}</Th><Th>{t('time', 'hr')}</Th><Th>{t('punchType', 'hr')}</Th><Th>{t('source', 'hr')}</Th><Th align="end"><span className="sr-only">{t('actions', 'hr')}</span></Th></tr></thead>
          <tbody>
            {/* A cancel is stored as its own row (the history is append-only); here it is shown on the punch it cancels. */}
            {(days.data?.punches || []).filter((p) => p.type !== 'void').map((p) => {
              const voidRow = (days.data?.punches || []).find((x) => x.type === 'void' && x.voidsPunchId === p._id);
              const voided = !!voidRow;
              return (
                <tr key={p._id} className={rowClass}>
                  <Td><span className={voided ? 'line-through opacity-60' : ''}>{formatDay(p.timestamp, locale)}</span></Td>
                  <Td><span className={voided ? 'line-through opacity-60' : ''}>{formatClock(p.timestamp, locale)}</span></Td>
                  <Td>
                    <span className={voided ? 'line-through opacity-60' : ''}>{t(`punch_${p.type}`, 'hr')}</span>
                    {voided && <span className="ms-2"><Badge tone="slate">{t('punchCancelled', 'hr')}</Badge></span>}
                    {(voidRow?.reason || p.reason) ? <span className="ms-2 text-xs text-slate-500">· {voidRow?.reason || p.reason}</span> : null}
                  </Td>
                  <Td>{t(`source_${p.source}`, 'hr')}</Td>
                  <Td align="end">
                    {canCorrect && p.type !== 'void' && !voided && (
                      <IconButton label={t('voidPunch', 'hr')} tone="danger" onClick={() => setCorrecting({ kind: 'void', punch: p })}><Ban className="size-4" /></IconButton>
                    )}
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      </Card>

      {assigning && <AssignDialog companyId={companyId} employeeId={employeeId} onClose={() => setAssigning(false)} />}
      {correcting && <CorrectionDialog companyId={companyId} employeeId={employeeId} c={correcting} onClose={() => setCorrecting(null)} />}
    </div>
  );
}

function AssignDialog({ companyId, employeeId, onClose }: { companyId: string; employeeId: string; onClose: () => void }) {
  const { t, locale } = useLocale();
  const shifts = useShifts(companyId);
  const locations = useLocations(companyId);
  const rotations = useRotations(companyId);
  const assign = useAssignShift(companyId);
  const [f, setF] = useState({ kind: 'shift' as 'shift' | 'rotation', shiftId: '', rotationId: '', rotationStart: '', workLocationId: '', effectiveFrom: iso(new Date()) });
  const ready = f.kind === 'shift' ? !!f.shiftId : !!f.rotationId;
  const submit = () =>
    assign.mutate(
      {
        employeeId, workLocationId: f.workLocationId || null, effectiveFrom: f.effectiveFrom,
        ...(f.kind === 'shift' ? { shiftId: f.shiftId } : { rotationId: f.rotationId, rotationStart: f.rotationStart || f.effectiveFrom }),
      },
      { onSuccess: onClose }
    );
  return (
    <Dialog open onClose={onClose} title={t('assignShift', 'hr')} description={t('assignHint', 'hr')}
      footer={<><Button onClick={onClose}>{t('cancel', 'hr')}</Button><Button variant="primary" disabled={!ready} loading={assign.isPending} onClick={submit}>{t('save', 'hr')}</Button></>}>
      <div className="space-y-4">
        {assign.error && <p role="alert" className="text-sm text-rose-600">{assign.error.message}</p>}
        <div role="radiogroup" aria-label={t('scheduleKind', 'hr')} className="flex gap-4 text-sm">
          <label className="flex items-center gap-2"><input type="radio" checked={f.kind === 'shift'} onChange={() => setF((s) => ({ ...s, kind: 'shift' }))} />{t('fixedShift', 'hr')}</label>
          <label className="flex items-center gap-2"><input type="radio" checked={f.kind === 'rotation'} disabled={!(rotations.data || []).length} onChange={() => setF((s) => ({ ...s, kind: 'rotation' }))} />{t('rotation', 'hr')}</label>
        </div>
        {f.kind === 'shift' ? (
          <Field label={t('shift', 'hr')} htmlFor="as-shift">
            <select id="as-shift" className={selectClass} value={f.shiftId} onChange={(e) => setF((s) => ({ ...s, shiftId: e.target.value }))}>
              <option value="">—</option>
              {(shifts.data || []).map((s) => <option key={s._id} value={s._id}>{(locale === 'ar' ? s.name.ar || s.name.en : s.name.en || s.name.ar)} ({s.start}–{s.end})</option>)}
            </select>
          </Field>
        ) : (
          <>
            <Field label={t('rotation', 'hr')} htmlFor="as-rot">
              <select id="as-rot" className={selectClass} value={f.rotationId} onChange={(e) => setF((s) => ({ ...s, rotationId: e.target.value }))}>
                <option value="">—</option>
                {(rotations.data || []).map((r) => <option key={r._id} value={r._id}>{locale === 'ar' ? r.name.ar || r.name.en : r.name.en || r.name.ar} ({t('rotationCycleDays', 'hr', { n: r.days.length })})</option>)}
              </select>
            </Field>
            <Field label={t('rotationStart', 'hr')} htmlFor="as-rstart" hint={t('rotationStartHint', 'hr')} optional>
              <input id="as-rstart" type="date" className={inputClass} value={f.rotationStart} onChange={(e) => setF((s) => ({ ...s, rotationStart: e.target.value }))} />
            </Field>
          </>
        )}
        <Field label={t('location', 'hr')} htmlFor="as-loc" optional>
          <select id="as-loc" className={selectClass} value={f.workLocationId} onChange={(e) => setF((s) => ({ ...s, workLocationId: e.target.value }))}>
            <option value="">—</option>
            {(locations.data || []).map((l) => <option key={l._id} value={l._id}>{l.name}</option>)}
          </select>
        </Field>
        <Field label={t('effectiveFrom', 'hr')} htmlFor="as-from"><input id="as-from" type="date" className={inputClass} value={f.effectiveFrom} onChange={(e) => setF((s) => ({ ...s, effectiveFrom: e.target.value }))} /></Field>
      </div>
    </Dialog>
  );
}

function CorrectionDialog({ companyId, employeeId, c, onClose }: { companyId: string; employeeId: string; c: { kind: 'add' } | { kind: 'void'; punch: Punch }; onClose: () => void }) {
  const { t, locale } = useLocale();
  const create = useCreateCorrection(companyId);
  const { hasPermission } = useAuth();
  const canApprove = hasPermission('Attendance Management', 'write');
  const [approveNow, setApproveNow] = useState(true);
  const [type, setType] = useState<'in' | 'out'>('in');
  const [at, setAt] = useState(() => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16));
  const [reason, setReason] = useState('');
  const submit = () =>
    create.mutate(
      c.kind === 'add'
        ? { employeeId, kind: 'add', type, timestamp: new Date(at).toISOString(), reason: reason.trim(), approveNow: canApprove && approveNow }
        : { employeeId, kind: 'void', punchId: c.punch._id, reason: reason.trim(), approveNow: canApprove && approveNow },
      { onSuccess: onClose }
    );
  return (
    <Dialog open onClose={onClose} size="sm" title={c.kind === 'add' ? t('addMissingPunch', 'hr') : t('voidPunch', 'hr')} description={canApprove && approveNow ? undefined : t('correctionNeedsApproval', 'hr')}
      footer={<><Button onClick={onClose}>{t('cancel', 'hr')}</Button><Button variant="primary" disabled={reason.trim().length < 3} loading={create.isPending} onClick={submit}>{canApprove && approveNow ? t('saveAndApprove', 'hr') : t('submitRequest', 'hr')}</Button></>}>
      <div className="space-y-4">
        {create.error && <p role="alert" className="text-sm text-rose-600">{create.error.message}</p>}
        {c.kind === 'void' ? (
          <p className="text-sm">{t(`punch_${c.punch.type}`, 'hr')} · {formatDay(c.punch.timestamp, locale)} {formatClock(c.punch.timestamp, locale)}</p>
        ) : (
          <>
            <Field label={t('punchType', 'hr')} htmlFor="cr-type">
              <select id="cr-type" className={selectClass} value={type} onChange={(e) => setType(e.target.value as 'in' | 'out')}>
                <option value="in">{t('punch_in', 'hr')}</option>
                <option value="out">{t('punch_out', 'hr')}</option>
              </select>
            </Field>
            <Field label={t('time', 'hr')} htmlFor="cr-at"><input id="cr-at" type="datetime-local" className={inputClass} value={at} onChange={(e) => setAt(e.target.value)} /></Field>
          </>
        )}
        <Field label={t('reason', 'hr')} htmlFor="cr-reason"><input id="cr-reason" className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('correctionPlaceholder', 'hr')} /></Field>
        {canApprove && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={approveNow} onChange={(e) => setApproveNow(e.target.checked)} />
            {t('approveNow', 'hr')}
          </label>
        )}
      </div>
    </Dialog>
  );
}

// Requests for this employee still waiting for a decision, so a punch added
// here doesn't seem to vanish. Attendance admins decide them in place.
function PendingCorrections({ companyId, employeeId }: { companyId: string; employeeId: string }) {
  const { t, locale } = useLocale();
  const q = useCorrections(companyId, 'pending', employeeId);
  const decide = useDecideCorrection(companyId);
  if (!q.data?.length) return null;
  return (
    <Card>
      <h3 className="border-b border-slate-200 p-4 text-sm font-semibold dark:border-slate-800">{t('pendingCorrections', 'hr')}</h3>
      {decide.error && <p role="alert" className="px-4 pt-3 text-sm text-rose-600">{decide.error.message}</p>}
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {q.data.map((c) => (
          <li key={c._id} className="flex flex-wrap items-center gap-3 p-4 text-sm">
            <div className="min-w-0 flex-1">
              {c.kind === 'add'
                ? <>{t('addMissingPunch', 'hr')}: {t(`punch_${c.type}`, 'hr')} · <span dir="ltr">{formatDay(c.timestamp, locale)} {formatClock(c.timestamp, locale)}</span></>
                : <>{t('voidPunch', 'hr')}{c.voidedPunch && <>: {t(`punch_${c.voidedPunch.type}`, 'hr')} · <span dir="ltr">{formatDay(c.voidedPunch.timestamp, locale)} {formatClock(c.voidedPunch.timestamp, locale)}</span></>}</>}
              <div className="text-xs text-slate-500">{c.reason}</div>
            </div>
            <Badge tone="amber">{t('leave_pending', 'hr')}</Badge>
            {c.canDecide && (
              <div className="flex gap-1">
                <IconButton label={t('approve', 'hr')} tone="success" disabled={decide.isPending} onClick={() => decide.mutate({ id: c._id, action: 'approve' })}><Check className="size-4" /></IconButton>
                <IconButton label={t('reject', 'hr')} tone="danger" disabled={decide.isPending} onClick={() => decide.mutate({ id: c._id, action: 'reject' })}><X className="size-4" /></IconButton>
              </div>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
