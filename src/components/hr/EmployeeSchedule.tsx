// Employee profile > Attendance: the next four weeks as planned (fixed shift,
// rotation or a one-day change). Clicking a day changes that day only.
import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { useDeleteOverride, useSaveOverride, useSchedule, useShifts } from '../../hooks/queries/useAttendance';
import { Button, Card, Dialog, Field, IconButton, inputClass, selectClass } from '../../pages/promos/components/PromoUI';
import type { ScheduleDay } from '../../types/hr';
import { shiftLabel } from './ShiftRotations';

const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (k: string, n: number) => iso(new Date(Date.parse(`${k}T00:00:00Z`) + n * 86400000));

export default function EmployeeSchedule({ companyId, employeeId, canEdit }: { companyId: string; employeeId: string; canEdit: boolean }) {
  const { t, locale } = useLocale();
  const [from, setFrom] = useState(() => {
    const today = iso(new Date());
    const dow = new Date(`${today}T00:00:00Z`).getUTCDay(); // start the week on Saturday
    return addDays(today, -((dow + 1) % 7));
  });
  const to = addDays(from, 27);
  const q = useSchedule(companyId, employeeId, from, to);
  const shifts = useShifts(companyId);
  const byId = useMemo(() => Object.fromEntries((shifts.data || []).map((s) => [s._id, s])), [shifts.data]);
  const [editing, setEditing] = useState<ScheduleDay | null>(null);
  const today = iso(new Date());
  const fmt = (k: string) => new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${k}T00:00:00Z`));

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
        <div>
          <h3 className="text-sm font-semibold">{t('plannedSchedule', 'hr')}</h3>
          {canEdit && <p className="text-xs text-slate-500">{t('plannedScheduleHint', 'hr')}</p>}
        </div>
        <div className="flex items-center gap-1">
          <IconButton label={t('previous', 'hr')} onClick={() => setFrom((f) => addDays(f, -28))}><ChevronLeft className="size-4 rtl:rotate-180" /></IconButton>
          <IconButton label={t('next', 'hr')} onClick={() => setFrom((f) => addDays(f, 28))}><ChevronRight className="size-4 rtl:rotate-180" /></IconButton>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 p-4 sm:grid-cols-4 lg:grid-cols-7" aria-busy={q.isLoading || undefined}>
        {(q.data || Array.from({ length: 28 }, (_, i) => ({ date: addDays(from, i) }) as ScheduleDay)).map((d) => {
          const label = !q.data ? '…' : d.off ? t('dayOff', 'hr') : `${shiftLabel(byId[d.shiftId || ''], locale) || ''} ${d.start}–${d.end}`;
          return (
            <button
              key={d.date}
              type="button"
              disabled={!canEdit || !q.data}
              onClick={() => setEditing(d)}
              className={`rounded-lg border p-2 text-start text-xs transition enabled:hover:border-brand-400 ${d.date === today ? 'ring-2 ring-brand-400' : ''} ${
                d.off ? 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-900' : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-950'
              }`}
            >
              <div className="font-medium text-slate-700 dark:text-slate-200">{fmt(d.date)}</div>
              <div className="mt-1 truncate" dir="auto">{label}</div>
              <div className="mt-1 flex flex-wrap gap-1">
                {d.holiday && <span className="rounded bg-amber-100 px-1 text-[10px] text-amber-800">{t('holiday', 'hr')}</span>}
                {d.source === 'override' && <span className="rounded bg-sky-100 px-1 text-[10px] text-sky-800">{t('changedDay', 'hr')}</span>}
                {d.source === 'rotation' && <span className="rounded bg-slate-100 px-1 text-[10px] text-slate-600 dark:bg-slate-800">{t('rotation', 'hr')}</span>}
              </div>
            </button>
          );
        })}
      </div>
      {editing && <OverrideDialog companyId={companyId} employeeId={employeeId} day={editing} label={fmt(editing.date)} onClose={() => setEditing(null)} />}
    </Card>
  );
}

function OverrideDialog({ companyId, employeeId, day, label, onClose }: { companyId: string; employeeId: string; day: ScheduleDay; label: string; onClose: () => void }) {
  const { t, locale } = useLocale();
  const shifts = useShifts(companyId);
  const save = useSaveOverride(companyId);
  const del = useDeleteOverride(companyId);
  const [shiftId, setShiftId] = useState(day.off ? '' : day.shiftId || '');
  const [reason, setReason] = useState('');
  return (
    <Dialog open onClose={onClose} title={t('changeDayTitle', 'hr', { date: label })} description={t('changeDayHint', 'hr')}
      footer={
        <>
          {day.overrideId && <Button variant="ghost" loading={del.isPending} onClick={() => del.mutate(day.overrideId!, { onSuccess: onClose })}>{t('backToPlan', 'hr')}</Button>}
          <Button onClick={onClose}>{t('cancel', 'hr')}</Button>
          <Button variant="primary" loading={save.isPending} onClick={() => save.mutate({ employeeId, date: day.date, shiftId: shiftId || null, reason: reason.trim() }, { onSuccess: onClose })}>{t('save', 'hr')}</Button>
        </>
      }>
      <div className="space-y-4">
        {(save.error || del.error) && <p role="alert" className="text-sm text-rose-600">{(save.error || del.error)?.message}</p>}
        <Field label={t('shift', 'hr')} htmlFor="ov-shift">
          <select id="ov-shift" className={selectClass} value={shiftId} onChange={(e) => setShiftId(e.target.value)}>
            <option value="">{t('dayOff', 'hr')}</option>
            {(shifts.data || []).map((s) => <option key={s._id} value={s._id}>{shiftLabel(s, locale)} ({s.start}–{s.end})</option>)}
          </select>
        </Field>
        <Field label={t('reason', 'hr')} htmlFor="ov-reason" optional>
          <input id="ov-reason" className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('changeDayReasonPh', 'hr')} />
        </Field>
      </div>
    </Dialog>
  );
}
