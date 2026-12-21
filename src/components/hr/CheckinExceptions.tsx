// "Check in from anywhere today": lifts the office-network and location rules
// for one day, for one employee or everyone (e.g. a field visit, Wi-Fi down).
import { useState } from 'react';
import { Globe, Trash2 } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale } from '../../context/LocaleContext';
import { useEmployees } from '../../hooks/queries/useEmployees';
import { hrService } from '../../services/hrService';
import { Button, Dialog, Field, IconButton, inputClass, selectClass } from '../../pages/promos/components/PromoUI';

const todayKey = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
const key = (c: string, date: string, e?: string) => ['hr', 'attendance', 'exceptions', c, date, e ?? null] as const;

export function useExceptions(companyId: string, date: string, employeeId?: string) {
  return useQuery({ queryKey: key(companyId, date, employeeId), queryFn: () => hrService.checkinExceptions(companyId, date, employeeId), enabled: !!companyId });
}

function useInvalidate() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ['hr', 'attendance', 'exceptions'] });
}

/** Button + list of today's exceptions. With employeeId, only that person. */
export default function CheckinExceptions({ companyId, employeeId, compact }: { companyId: string; employeeId?: string; compact?: boolean }) {
  const { t, locale } = useLocale();
  const today = todayKey();
  const list = useExceptions(companyId, today, employeeId);
  const invalidate = useInvalidate();
  const del = useMutation({ mutationFn: (id: string) => hrService.deleteCheckinException(companyId, id), onSuccess: invalidate });
  const [open, setOpen] = useState(false);
  const rows = list.data || [];
  return (
    <div className={compact ? 'flex flex-wrap items-center gap-2' : 'space-y-2'}>
      <Button size="sm" icon={<Globe className="size-4" />} onClick={() => setOpen(true)}>{t('anywhereToday', 'hr')}</Button>
      {rows.map((r) => (
        <span key={r._id} className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-xs text-sky-800 dark:bg-sky-500/10 dark:text-sky-300">
          {r.employeeId ? (locale === 'ar' ? r.employee?.fullNameAr || r.employee?.fullName : r.employee?.fullName) : t('everyone', 'hr')}
          {' · '}{r.reason}
          <IconButton label={t('delete', 'hr')} tone="danger" className="!size-5" onClick={() => del.mutate(r._id)}><Trash2 className="size-3" /></IconButton>
        </span>
      ))}
      {open && <ExceptionDialog companyId={companyId} employeeId={employeeId} onClose={() => setOpen(false)} />}
    </div>
  );
}

function ExceptionDialog({ companyId, employeeId: fixed, onClose }: { companyId: string; employeeId?: string; onClose: () => void }) {
  const { t, locale } = useLocale();
  const invalidate = useInvalidate();
  const { data: people } = useEmployees(fixed ? null : companyId, { limit: 200, status: 'active,on_leave' });
  const [employeeId, setEmployeeId] = useState(fixed || '');
  const [date, setDate] = useState(todayKey());
  const [reason, setReason] = useState('');
  const save = useMutation({
    mutationFn: () => hrService.createCheckinException(companyId, { employeeId: employeeId || null, date, reason: reason.trim() }),
    onSuccess: () => { invalidate(); onClose(); },
  });
  return (
    <Dialog open onClose={onClose} title={t('anywhereToday', 'hr')} description={t('anywhereHint', 'hr')}
      footer={<><Button onClick={onClose}>{t('cancel', 'hr')}</Button><Button variant="primary" disabled={reason.trim().length < 2} loading={save.isPending} onClick={() => save.mutate()}>{t('save', 'hr')}</Button></>}>
      <div className="space-y-4">
        {save.error && <p role="alert" className="text-sm text-rose-600">{(save.error as Error).message}</p>}
        {!fixed && (
          <Field label={t('employee', 'hr')} htmlFor="ex-emp">
            <select id="ex-emp" className={selectClass} value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
              <option value="">{t('everyone', 'hr')}</option>
              {(people?.data || []).map((p) => <option key={p._id} value={p._id}>{locale === 'ar' ? p.fullNameAr || p.fullName : p.fullName}</option>)}
            </select>
          </Field>
        )}
        <Field label={t('date', 'hr')} htmlFor="ex-date"><input id="ex-date" type="date" min={todayKey()} className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label={t('reason', 'hr')} htmlFor="ex-reason"><input id="ex-reason" className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('anywhereReasonPh', 'hr')} /></Field>
      </div>
    </Dialog>
  );
}
