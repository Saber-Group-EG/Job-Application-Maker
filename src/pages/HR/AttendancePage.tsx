// HR item 4: attendance. Tabs: Daily board, Corrections, Import (fingerprint
// CSV), Settings (shifts, work locations). Arabic-first, RTL-safe.
import { useMemo, useState } from 'react';
import { RotationsCard } from '../../components/hr/ShiftRotations';
import CheckinExceptions from '../../components/hr/CheckinExceptions';
import { hrService } from '../../services/hrService';
import { Check, Clock, Download, FileUp, LayoutGrid, MapPin, Plus, RefreshCw, Settings2, Trash2, Wrench, X } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { useAuth } from '../../context/AuthContext';
import { CompanyPickerState, useCompanyFromUrl } from '../../components/common/CompanyPicker';
import { useDepartments } from '../../hooks/queries/useDepartments';
import {
  useBoard, useCorrections, useDecideCorrection, useDeleteLocation, useDeleteShift, useImportPunches, useLocations, useRecompute, useSaveLocation, useSaveShift, useShifts,
} from '../../hooks/queries/useAttendance';
import { DayStatusBadge } from '../../components/hr/AttendanceBits';
import { departmentLabel, formatClock, formatDay, formatMinutes } from '../../utils/hrFormat';
import {
  Badge, Button, Card, Dialog, EmptyState, ErrorState, Field, IconButton, PageShell, SkeletonRows, StatStrip, Switch, TabBar, Table, Td, Th,
  filterSelectClass, inputClass, rowClass,
} from '../promos/components/PromoUI';
import type { Shift, WorkLocation } from '../../types/hr';

type Tab = 'board' | 'corrections' | 'import' | 'settings';
const todayKey = () => new Date().toISOString().slice(0, 10);

export default function AttendancePage() {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const companyId = useCompanyFromUrl();
  const admin = hasPermission('Attendance Management', 'write');
  const [tab, setTab] = useState<Tab>('board');

  if (!companyId) {
    return (
      <PageShell title={t('attendance', 'hr')} subtitle={t('attendanceSubtitle', 'hr')}>
        <CompanyPickerState icon={<Clock className="size-6" />} />
      </PageShell>
    );
  }
  const tabs: Array<{ value: Tab; label: string; icon: JSX.Element }> = [
    { value: 'board', label: t('tabBoard', 'hr'), icon: <LayoutGrid className="size-4" /> },
    { value: 'corrections', label: t('tabCorrections', 'hr'), icon: <Wrench className="size-4" /> },
  ];
  if (hasPermission('Attendance Management', 'create')) tabs.push({ value: 'import', label: t('tabImport', 'hr'), icon: <FileUp className="size-4" /> });
  if (admin) tabs.push({ value: 'settings', label: t('tabLeaveSettings', 'hr'), icon: <Settings2 className="size-4" /> });

  return (
    <PageShell title={t('attendance', 'hr')} subtitle={t('attendanceSubtitle', 'hr')}>
      <TabBar<Tab> ariaLabel={t('attendance', 'hr')} value={tab} onChange={setTab} tabs={tabs} />
      {tab === 'board' && <BoardTab companyId={companyId} />}
      {tab === 'corrections' && <CorrectionsTab companyId={companyId} />}
      {tab === 'import' && <ImportTab companyId={companyId} />}
      {tab === 'settings' && <SettingsTab companyId={companyId} />}
    </PageShell>
  );
}

// ─── Daily board ─────────────────────────────────────────────────────────────

function BoardTab({ companyId }: { companyId: string }) {
  const { t, locale } = useLocale();
  const { hasPermission } = useAuth();
  const [date, setDate] = useState(todayKey());
  const [dep, setDep] = useState('');
  const q = useBoard(companyId, date);
  const { data: departments = [] } = useDepartments(companyId);
  const [recomputing, setRecomputing] = useState(false);
  const depById = useMemo(() => Object.fromEntries((departments as Array<{ _id: string; name?: { en?: string; ar?: string } }>).map((d) => [d._id, d])), [departments]);
  const rows = (q.data?.rows || []).filter((r) => !dep || r.departmentId === dep);
  const totals = q.data?.totals || {};

  return (
    <div className="space-y-4">
      <StatStrip
        stats={[
          { label: t('day_present', 'hr'), value: totals.present ?? 0, tone: 'success' },
          { label: t('day_absent', 'hr'), value: totals.absent ?? 0, tone: 'danger' },
          { label: t('lateCount', 'hr'), value: totals.late ?? 0, tone: 'warning' },
          { label: t('day_leave', 'hr'), value: totals.leave ?? 0, tone: 'info' },
        ]}
      />
      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 p-4 dark:border-slate-800">
          <input aria-label={t('date', 'hr')} type="date" className={`${inputClass} !w-44`} value={date} max={todayKey()} onChange={(e) => setDate(e.target.value || todayKey())} />
          <select aria-label={t('department', 'hr')} className={filterSelectClass} value={dep} onChange={(e) => setDep(e.target.value)}>
            <option value="">{t('allDepartments', 'hr')}</option>
            {Object.values(depById).map((d) => <option key={d._id} value={d._id}>{departmentLabel(d, locale)}</option>)}
          </select>
          {hasPermission('Attendance Management', 'write') && (
            <Button size="sm" icon={<RefreshCw className="size-4" />} onClick={() => setRecomputing(true)}>{t('recompute', 'hr')}</Button>
          )}
          {hasPermission('Attendance Management', 'write') && <CheckinExceptions companyId={companyId} compact />}
        </div>
        {q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : !q.isLoading && rows.length === 0 ? (
          <EmptyState icon={<Clock className="size-6" />} title={t('noEmployees', 'hr')} />
        ) : (
          <Table minWidth={900} busy={q.isFetching && !q.isLoading}>
            <thead>
              <tr>
                <Th>{t('name', 'hr')}</Th>
                <Th>{t('status', 'hr')}</Th>
                <Th>{t('checkIn', 'hr')}</Th>
                <Th>{t('checkOut', 'hr')}</Th>
                <Th>{t('late', 'hr')}</Th>
                <Th>{t('earlyLeave', 'hr')}</Th>
                <Th>{t('overtime', 'hr')}</Th>
              </tr>
            </thead>
            <tbody>
              {q.isLoading ? (
                <SkeletonRows rows={6} cols={7} />
              ) : (
                rows.map((r) => (
                  <tr key={r.employeeId} className={rowClass}>
                    <Td>
                      <a href={`/employees/${r.employeeId}?company=${companyId}`} className="font-medium hover:text-brand-600">{locale === 'ar' ? r.fullNameAr || r.fullName : r.fullName}</a>
                      <div className="text-xs text-slate-500">{[r.jobTitle, r.departmentId ? departmentLabel(depById[r.departmentId], locale) : null].filter(Boolean).join(' · ')}</div>
                    </Td>
                    <Td>{r.day ? <DayStatusBadge status={r.day.status} /> : '—'}</Td>
                    <Td>{formatClock(r.day?.firstIn, locale)}</Td>
                    <Td>{r.day?.missingOut ? <Badge tone="amber">{t('missingOut', 'hr')}</Badge> : formatClock(r.day?.lastOut, locale)}</Td>
                    <Td>{r.day?.lateMinutes ? <span className="text-amber-700">{formatMinutes(r.day.lateMinutes, t)}</span> : '—'}</Td>
                    <Td>{r.day?.earlyLeaveMinutes ? formatMinutes(r.day.earlyLeaveMinutes, t) : '—'}</Td>
                    <Td>{r.day?.overtimeMinutes ? <span className="text-emerald-700">{formatMinutes(r.day.overtimeMinutes, t)}</span> : '—'}</Td>
                  </tr>
                ))
              )}
            </tbody>
          </Table>
        )}
      </Card>
      {recomputing && <RecomputeDialog companyId={companyId} initial={date} onClose={() => setRecomputing(false)} />}
    </div>
  );
}

// Rebuilds the daily summaries (status, late, overtime...) from the punches,
// leave, holidays and shifts, for a range of days. Use it after changing a
// shift, the holidays or importing old punches.
function RecomputeDialog({ companyId, initial, onClose }: { companyId: string; initial: string; onClose: () => void }) {
  const { t } = useLocale();
  const recompute = useRecompute(companyId);
  const [from, setFrom] = useState(initial);
  const [to, setTo] = useState(initial);
  const valid = !!from && !!to && to >= from && to <= todayKey();
  return (
    <Dialog open onClose={onClose} size="sm" title={t('recomputeTitle', 'hr')} description={t('recomputeHelp', 'hr')}
      footer={recompute.isSuccess
        ? <Button variant="primary" onClick={onClose}>{t('done', 'hr')}</Button>
        : <><Button onClick={onClose}>{t('cancel', 'hr')}</Button><Button variant="primary" disabled={!valid} loading={recompute.isPending} onClick={() => recompute.mutate({ from, to })}>{t('recompute', 'hr')}</Button></>}>
      <div className="space-y-4">
        {recompute.error && <p role="alert" className="text-sm text-rose-600">{recompute.error.message}</p>}
        {recompute.isSuccess ? (
          <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">{t('recomputeDone', 'hr', { n: recompute.data?.days ?? 0 })}</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('from', 'hr')} htmlFor="rc-from"><input id="rc-from" type="date" className={inputClass} value={from} max={todayKey()} onChange={(e) => setFrom(e.target.value)} /></Field>
            <Field label={t('to', 'hr')} htmlFor="rc-to"><input id="rc-to" type="date" className={inputClass} value={to} min={from} max={todayKey()} onChange={(e) => setTo(e.target.value)} /></Field>
          </div>
        )}
      </div>
    </Dialog>
  );
}

// ─── Corrections ─────────────────────────────────────────────────────────────

function CorrectionsTab({ companyId }: { companyId: string }) {
  const { t, locale } = useLocale();
  const [status, setStatus] = useState('pending');
  const q = useCorrections(companyId, status || undefined);
  const decide = useDecideCorrection(companyId);
  return (
    <Card>
      <div className="flex items-center gap-2 border-b border-slate-200 p-4 dark:border-slate-800">
        <select aria-label={t('status', 'hr')} className={filterSelectClass} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="pending">{t('leave_pending', 'hr')}</option>
          <option value="approved">{t('leave_approved', 'hr')}</option>
          <option value="rejected">{t('leave_rejected', 'hr')}</option>
          <option value="">{t('statusAll', 'hr')}</option>
        </select>
        <p className="text-sm text-slate-500">{t('correctionsHelp', 'hr')}</p>
      </div>
      {decide.error && <p role="alert" className="px-4 pt-3 text-sm text-rose-600">{decide.error.message}</p>}
      {q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !q.isLoading && !q.data?.length ? (
        <EmptyState icon={<Wrench className="size-6" />} title={t('noCorrections', 'hr')} />
      ) : (
        <Table minWidth={800}>
          <thead><tr><Th>{t('name', 'hr')}</Th><Th>{t('change', 'hr')}</Th><Th>{t('reason', 'hr')}</Th><Th>{t('status', 'hr')}</Th><Th align="end"><span className="sr-only">{t('actions', 'hr')}</span></Th></tr></thead>
          <tbody>
            {q.isLoading ? <SkeletonRows rows={3} cols={5} /> : (q.data || []).map((c) => (
              <tr key={c._id} className={rowClass}>
                <Td><span className="font-medium">{c.employee ? (locale === 'ar' ? c.employee.fullNameAr || c.employee.fullName : c.employee.fullName) : '—'}</span></Td>
                <Td>
                  {c.kind === 'add'
                    ? <>{t('addMissingPunch', 'hr')}: {t(`punch_${c.type}`, 'hr')} · <span dir="ltr">{formatDay(c.timestamp, locale)} {formatClock(c.timestamp, locale)}</span></>
                    : <>{t('voidPunch', 'hr')}{c.voidedPunch && <>: {t(`punch_${c.voidedPunch.type}`, 'hr')} · <span dir="ltr">{formatDay(c.voidedPunch.timestamp, locale)} {formatClock(c.voidedPunch.timestamp, locale)}</span></>}</>}
                </Td>
                <Td className="max-w-xs"><span className="line-clamp-2">{c.reason}</span></Td>
                <Td><Badge tone={c.status === 'approved' ? 'green' : c.status === 'rejected' ? 'red' : 'amber'}>{t(`leave_${c.status}`, 'hr')}</Badge></Td>
                <Td align="end">
                  {c.canDecide ? (
                    <div className="flex justify-end gap-1">
                      <IconButton label={t('approve', 'hr')} tone="success" disabled={decide.isPending} onClick={() => decide.mutate({ id: c._id, action: 'approve' })}><Check className="size-4" /></IconButton>
                      <IconButton label={t('reject', 'hr')} tone="danger" disabled={decide.isPending} onClick={() => decide.mutate({ id: c._id, action: 'reject' })}><X className="size-4" /></IconButton>
                    </div>
                  ) : c.status !== 'pending' && (c.decidedByName || c.decidedAt) ? (
                    // Decided requests can't be decided again: say who did it and when.
                    <span className="text-xs text-slate-500">{t('decidedByOn', 'hr', { name: c.decidedByName || '—', date: c.decidedAt ? `${formatDay(c.decidedAt, locale)} ${formatClock(c.decidedAt, locale)}` : '' })}</span>
                  ) : null}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </Card>
  );
}

// ─── Import ──────────────────────────────────────────────────────────────────

function ImportTab({ companyId }: { companyId: string }) {
  const { t } = useLocale();
  const imp = useImportPunches(companyId);
  const [name, setName] = useState('');
  const onFile = async (f?: File) => {
    if (!f) return;
    setName(f.name);
    imp.mutate(await f.text());
  };
  const r = imp.data;
  // A ready file with the right headers and today's date, to fill in or to
  // compare with the device's export.
  const downloadTemplate = () => {
    const d = todayKey();
    const csv = `AC-No.,Check Time,State\n1,${d} 09:00,in\n1,${d} 17:00,out\n`;
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'attendance-import-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <Card className="space-y-4 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <h3 className="text-sm font-semibold">{t('importTitle', 'hr')}</h3>
          <p className="text-sm text-slate-600 dark:text-slate-300">{t('importHelp', 'hr')}</p>
        </div>
        <Button size="sm" icon={<Download className="size-4" />} onClick={downloadTemplate}>{t('importTemplate', 'hr')}</Button>
      </div>
      {/* What a device export looks like: the columns we read, not data. */}
      <div>
        <div className="mb-1 text-xs font-medium text-slate-500">{t('importExpectedColumns', 'hr')}</div>
        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700" dir="ltr">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              <tr><th className="px-3 py-2 text-start font-medium">AC-No.</th><th className="px-3 py-2 text-start font-medium">Check Time</th><th className="px-3 py-2 text-start font-medium">State</th></tr>
            </thead>
            <tbody className="text-slate-500">
              <tr><td className="px-3 py-1.5">{t('importColEmpNo', 'hr')}</td><td className="px-3 py-1.5">{t('importColTime', 'hr')}</td><td className="px-3 py-1.5">{t('importColState', 'hr')}</td></tr>
            </tbody>
          </table>
        </div>
      </div>
      <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 p-8 text-sm text-slate-500 hover:border-brand-400 dark:border-slate-700">
        <FileUp className="size-6" />
        <span>{imp.isPending ? t('importing', 'hr') : name || t('chooseCsv', 'hr')}</span>
        <input type="file" accept=".csv,.txt,text/csv" className="sr-only" onChange={(e) => void onFile(e.target.files?.[0])} disabled={imp.isPending} />
      </label>
      {imp.error && <p role="alert" className="text-sm text-rose-600">{imp.error.message}</p>}
      {r && (
        <div className="space-y-3">
          <StatStrip stats={[{ label: t('importRead', 'hr'), value: r.read }, { label: t('importAdded', 'hr'), value: r.added, tone: 'success' }, { label: t('importDuplicates', 'hr'), value: r.duplicates }, { label: t('importErrors', 'hr'), value: r.errors.length, tone: r.errors.length ? 'danger' : 'default' }]} />
          {r.added === 0 && r.duplicates === 0 && r.errors.length > 0 && (
            <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm font-medium text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">{t('importNothingAdded', 'hr')}</p>
          )}
          {r.errors.length > 0 && (
            <ul className="max-h-64 overflow-y-auto rounded-lg border border-rose-200 p-3 text-xs text-rose-700 dark:border-rose-500/30">
              {r.errors.map((e, i) => <li key={i}>{t('rowN', 'hr', { row: e.row })}: {e.message}</li>)}
            </ul>
          )}
        </div>
      )}
    </Card>
  );
}

// ─── Settings: shifts and locations ──────────────────────────────────────────

const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];

// Also shown in Company settings > Shifts.
export function SettingsTab({ companyId }: { companyId: string }) {
  const { t, locale } = useLocale();
  const shifts = useShifts(companyId);
  const locations = useLocations(companyId);
  const delShift = useDeleteShift(companyId);
  const delLoc = useDeleteLocation(companyId);
  const [shift, setShift] = useState<Shift | 'new' | null>(null);
  const [loc, setLoc] = useState<WorkLocation | 'new' | null>(null);
  const dayName = (d: number) => new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2023, 0, 1 + d)));
  return (
    <div className="space-y-6">
      <Card>
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
          <h2 className="text-sm font-semibold">{t('shifts', 'hr')}</h2>
          <Button size="sm" variant="primary" icon={<Plus className="size-4" />} onClick={() => setShift('new')}>{t('addShift', 'hr')}</Button>
        </div>
        {(shifts.data || []).length === 0 ? (
          <EmptyState icon={<Clock className="size-6" />} title={t('noShifts', 'hr')} text={t('noShiftsText', 'hr')} />
        ) : (
          <Table minWidth={640}>
            <thead><tr><Th>{t('shift', 'hr')}</Th><Th>{t('hours', 'hr')}</Th><Th>{t('grace', 'hr')}</Th><Th>{t('daysOff', 'hr')}</Th><Th align="end"><span className="sr-only">{t('actions', 'hr')}</span></Th></tr></thead>
            <tbody>
              {(shifts.data || []).map((s) => (
                <tr key={s._id} className={rowClass}>
                  <Td><span className="font-medium">{locale === 'ar' ? s.name.ar || s.name.en : s.name.en || s.name.ar}</span></Td>
                  <Td><span dir="ltr">{s.start} – {s.end}</span></Td>
                  <Td>{t('minutesN', 'hr', { n: s.graceMinutes })}</Td>
                  <Td>{s.weeklyOffDays.map(dayName).join('، ')}</Td>
                  <Td align="end">
                    <div className="flex justify-end gap-1">
                      <Button size="sm" variant="ghost" onClick={() => setShift(s)}>{t('edit', 'hr')}</Button>
                      <IconButton label={t('delete', 'hr')} tone="danger" onClick={() => delShift.mutate(s._id)}><Trash2 className="size-4" /></IconButton>
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      <Card>
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
          <h2 className="text-sm font-semibold">{t('workLocations', 'hr')}</h2>
          <Button size="sm" variant="primary" icon={<Plus className="size-4" />} onClick={() => setLoc('new')}>{t('addLocation', 'hr')}</Button>
        </div>
        {(locations.data || []).length === 0 ? (
          <EmptyState icon={<MapPin className="size-6" />} title={t('noLocations', 'hr')} />
        ) : (
          <Table minWidth={640}>
            <thead><tr><Th>{t('location', 'hr')}</Th><Th>{t('geofence', 'hr')}</Th><Th align="end"><span className="sr-only">{t('actions', 'hr')}</span></Th></tr></thead>
            <tbody>
              {(locations.data || []).map((l) => (
                <tr key={l._id} className={rowClass}>
                  <Td><span className="font-medium">{l.name}</span></Td>
                  <Td>
                    {l.requireLocation ? t('withinMeters', 'hr', { n: l.radiusMeters }) : t('locationOff', 'hr')}
                    {l.requireNetwork && <div className="text-xs text-slate-500">{t('officeNetworkOnly', 'hr', { n: (l.allowedNetworks || []).length })}</div>}
                  </Td>
                  <Td align="end">
                    <div className="flex justify-end gap-1">
                      <Button size="sm" variant="ghost" onClick={() => setLoc(l)}>{t('edit', 'hr')}</Button>
                      <IconButton label={t('delete', 'hr')} tone="danger" onClick={() => delLoc.mutate(l._id)}><Trash2 className="size-4" /></IconButton>
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      <RotationsCard companyId={companyId} />
      {shift && <ShiftDialog companyId={companyId} shift={shift === 'new' ? null : shift} dayName={dayName} onClose={() => setShift(null)} />}
      {loc && <LocationDialog companyId={companyId} loc={loc === 'new' ? null : loc} onClose={() => setLoc(null)} />}
    </div>
  );
}

function ShiftDialog({ companyId, shift, dayName, onClose }: { companyId: string; shift: Shift | null; dayName: (d: number) => string; onClose: () => void }) {
  const { t } = useLocale();
  const save = useSaveShift(companyId);
  const [f, setF] = useState({ ar: shift?.name.ar || '', en: shift?.name.en || '', start: shift?.start || '09:00', end: shift?.end || '17:00', grace: String(shift?.graceMinutes ?? 15), off: shift?.weeklyOffDays || [5, 6] });
  return (
    <Dialog open onClose={onClose} title={shift ? t('editShift', 'hr') : t('addShift', 'hr')}
      footer={<><Button onClick={onClose}>{t('cancel', 'hr')}</Button><Button variant="primary" loading={save.isPending} onClick={() => save.mutate({ id: shift?._id, body: { name: { ar: f.ar.trim(), en: f.en.trim() }, start: f.start, end: f.end, graceMinutes: Number(f.grace) || 0, weeklyOffDays: f.off } }, { onSuccess: onClose })}>{t('save', 'hr')}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        {save.error && <p role="alert" className="text-sm text-rose-600 sm:col-span-2">{save.error.message}</p>}
        <Field label={t('titleAr', 'hr')} htmlFor="sh-ar"><input id="sh-ar" dir="rtl" className={inputClass} value={f.ar} onChange={(e) => setF((s) => ({ ...s, ar: e.target.value }))} /></Field>
        <Field label={t('titleEn', 'hr')} htmlFor="sh-en"><input id="sh-en" dir="ltr" className={inputClass} value={f.en} onChange={(e) => setF((s) => ({ ...s, en: e.target.value }))} /></Field>
        <Field label={t('shiftStart', 'hr')} htmlFor="sh-start"><input id="sh-start" type="time" className={inputClass} value={f.start} onChange={(e) => setF((s) => ({ ...s, start: e.target.value }))} /></Field>
        <Field label={t('shiftEnd', 'hr')} htmlFor="sh-end" hint={f.end <= f.start ? t('endsNextDay', 'hr') : undefined}><input id="sh-end" type="time" className={inputClass} value={f.end} onChange={(e) => setF((s) => ({ ...s, end: e.target.value }))} /></Field>
        <Field label={t('graceMinutes', 'hr')} htmlFor="sh-grace" hint={t('graceHint', 'hr')}><input id="sh-grace" type="number" min={0} max={240} dir="ltr" className={inputClass} value={f.grace} onChange={(e) => setF((s) => ({ ...s, grace: e.target.value }))} /></Field>
        <fieldset className="sm:col-span-2">
          <legend className="mb-2 text-sm text-slate-600 dark:text-slate-300">{t('daysOff', 'hr')}</legend>
          <div className="flex flex-wrap gap-2">
            {WEEKDAYS.map((d) => (
              <label key={d} className={`cursor-pointer rounded-full border px-3 py-1.5 text-sm ${f.off.includes(d) ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/10' : 'border-slate-300 dark:border-slate-700'}`}>
                <input type="checkbox" className="sr-only" checked={f.off.includes(d)} onChange={() => setF((s) => ({ ...s, off: s.off.includes(d) ? s.off.filter((x) => x !== d) : [...s.off, d] }))} />
                {dayName(d)}
              </label>
            ))}
          </div>
        </fieldset>
      </div>
    </Dialog>
  );
}

function LocationDialog({ companyId, loc, onClose }: { companyId: string; loc: WorkLocation | null; onClose: () => void }) {
  const { t } = useLocale();
  const save = useSaveLocation(companyId);
  const [f, setF] = useState({ name: loc?.name || '', lat: loc?.lat != null ? String(loc.lat) : '', lng: loc?.lng != null ? String(loc.lng) : '', radius: String(loc?.radiusMeters ?? 150), require: loc?.requireLocation ?? false, requireNet: loc?.requireNetwork ?? false, networks: (loc?.allowedNetworks || []).join('\n') });
  const [netErr, setNetErr] = useState<string | null>(null);
  const networkList = f.networks.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean);
  const useThisNetwork = async () => {
    setNetErr(null);
    try {
      const { ip } = await hrService.myNetwork(companyId);
      setF((s) => ({ ...s, networks: [...new Set([...s.networks.split(/[\s,]+/).filter(Boolean), ip])].join('\n') }));
    } catch (e) {
      setNetErr((e as Error).message);
    }
  };
  const num = (v: string) => (v.trim() === '' ? null : Number(v));
  return (
    <Dialog open onClose={onClose} title={loc ? t('editLocation', 'hr') : t('addLocation', 'hr')}
      footer={<><Button onClick={onClose}>{t('cancel', 'hr')}</Button><Button variant="primary" loading={save.isPending} disabled={!f.name.trim() || (f.require && (num(f.lat) == null || num(f.lng) == null)) || (f.requireNet && !networkList.length)} onClick={() => save.mutate({ id: loc?._id, body: { name: f.name.trim(), lat: num(f.lat), lng: num(f.lng), radiusMeters: Math.max(20, Number(f.radius) || 150), requireLocation: f.require, requireNetwork: f.requireNet, allowedNetworks: networkList } }, { onSuccess: onClose })}>{t('save', 'hr')}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        {save.error && <p role="alert" className="text-sm text-rose-600 sm:col-span-2">{save.error.message}</p>}
        <div className="sm:col-span-2"><Field label={t('location', 'hr')} htmlFor="loc-name"><input id="loc-name" className={inputClass} value={f.name} onChange={(e) => setF((s) => ({ ...s, name: e.target.value }))} /></Field></div>
        <div className="flex items-center justify-between gap-3 text-sm sm:col-span-2"><span>{t('requireLocation', 'hr')}</span><Switch label={t('requireLocation', 'hr')} checked={f.require} onChange={(v) => setF((s) => ({ ...s, require: v }))} /></div>
        <p className="text-xs text-slate-500 sm:col-span-2">{f.require ? t('requireLocationOn', 'hr') : t('requireLocationOff', 'hr')}</p>
        {f.require && (
          <>
            <Field label={t('latitude', 'hr')} htmlFor="loc-lat"><input id="loc-lat" dir="ltr" inputMode="decimal" className={inputClass} value={f.lat} onChange={(e) => setF((s) => ({ ...s, lat: e.target.value }))} placeholder="30.0444" /></Field>
            <Field label={t('longitude', 'hr')} htmlFor="loc-lng"><input id="loc-lng" dir="ltr" inputMode="decimal" className={inputClass} value={f.lng} onChange={(e) => setF((s) => ({ ...s, lng: e.target.value }))} placeholder="31.2357" /></Field>
            <Field label={t('radiusMeters', 'hr')} htmlFor="loc-r"><input id="loc-r" type="number" min={20} dir="ltr" className={inputClass} value={f.radius} onChange={(e) => setF((s) => ({ ...s, radius: e.target.value }))} /></Field>
            <p className="self-end text-xs text-slate-500">{t('coordsHint', 'hr')}</p>
          </>
        )}
        <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-4 text-sm sm:col-span-2 dark:border-slate-800"><span>{t('requireNetwork', 'hr')}</span><Switch label={t('requireNetwork', 'hr')} checked={f.requireNet} onChange={(v) => setF((s) => ({ ...s, requireNet: v }))} /></div>
        <p className="text-xs text-slate-500 sm:col-span-2">{f.requireNet ? t('requireNetworkOn', 'hr') : t('requireNetworkOff', 'hr')}</p>
        {f.requireNet && (
          <div className="sm:col-span-2">
            <Field label={t('officeNetworks', 'hr')} htmlFor="loc-nets" hint={t('officeNetworksHint', 'hr')}>
              <textarea id="loc-nets" dir="ltr" rows={3} className={inputClass} value={f.networks} onChange={(e) => setF((s) => ({ ...s, networks: e.target.value }))} placeholder="41.33.10.5" />
            </Field>
            <Button size="sm" className="mt-2" onClick={() => void useThisNetwork()}>{t('useThisNetwork', 'hr')}</Button>
            {netErr && <p className="mt-1 text-xs text-rose-600">{netErr}</p>}
          </div>
        )}
      </div>
    </Dialog>
  );
}
