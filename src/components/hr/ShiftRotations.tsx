// Rotating shift patterns: a cycle of days, each a shift or a day off
// (e.g. 2 mornings, 2 nights, 2 off). Each employee on a rotation starts the
// cycle on their own date, so one pattern can cover a whole team in turns.
import { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Repeat, Trash2 } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { useDeleteRotation, useRotations, useSaveRotation, useShifts } from '../../hooks/queries/useAttendance';
import { Button, Card, Dialog, EmptyState, Field, IconButton, Table, Td, Th, inputClass, rowClass, selectClass } from '../../pages/promos/components/PromoUI';
import type { Shift, ShiftRotation } from '../../types/hr';

export const shiftLabel = (s: Shift | undefined, locale: string) => (s ? (locale === 'ar' ? s.name.ar || s.name.en : s.name.en || s.name.ar) : '');

export function RotationsCard({ companyId }: { companyId: string }) {
  const { t, locale } = useLocale();
  const rotations = useRotations(companyId);
  const shifts = useShifts(companyId);
  const del = useDeleteRotation(companyId);
  const [editing, setEditing] = useState<ShiftRotation | 'new' | null>(null);
  const byId = Object.fromEntries((shifts.data || []).map((s) => [s._id, s]));
  return (
    <Card>
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
        <div>
          <h2 className="text-sm font-semibold">{t('rotations', 'hr')}</h2>
          <p className="text-xs text-slate-500">{t('rotationsHint', 'hr')}</p>
        </div>
        <Button size="sm" variant="primary" icon={<Plus className="size-4" />} disabled={!(shifts.data || []).length} onClick={() => setEditing('new')}>{t('addRotation', 'hr')}</Button>
      </div>
      {(rotations.data || []).length === 0 ? (
        <EmptyState icon={<Repeat className="size-6" />} title={t('noRotations', 'hr')} text={t('noRotationsText', 'hr')} />
      ) : (
        <Table minWidth={640}>
          <thead><tr><Th>{t('rotation', 'hr')}</Th><Th>{t('rotationCycle', 'hr')}</Th><Th align="end"><span className="sr-only">{t('actions', 'hr')}</span></Th></tr></thead>
          <tbody>
            {(rotations.data || []).map((r) => (
              <tr key={r._id} className={rowClass}>
                <Td><span className="font-medium">{locale === 'ar' ? r.name.ar || r.name.en : r.name.en || r.name.ar}</span></Td>
                <Td>
                  <div className="flex flex-wrap gap-1">
                    {r.days.map((d, i) => (
                      <span key={i} className={`rounded px-1.5 py-0.5 text-xs ${d ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/10' : 'bg-slate-100 text-slate-500 dark:bg-slate-800'}`}>
                        {d ? shiftLabel(byId[d], locale) || '?' : t('dayOff', 'hr')}
                      </span>
                    ))}
                  </div>
                </Td>
                <Td align="end">
                  <div className="flex justify-end gap-1">
                    <Button size="sm" variant="ghost" onClick={() => setEditing(r)}>{t('edit', 'hr')}</Button>
                    <IconButton label={t('delete', 'hr')} tone="danger" onClick={() => del.mutate(r._id)}><Trash2 className="size-4" /></IconButton>
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {editing && <RotationDialog companyId={companyId} rotation={editing === 'new' ? null : editing} shifts={shifts.data || []} onClose={() => setEditing(null)} />}
    </Card>
  );
}

function RotationDialog({ companyId, rotation, shifts, onClose }: { companyId: string; rotation: ShiftRotation | null; shifts: Shift[]; onClose: () => void }) {
  const { t, locale } = useLocale();
  const save = useSaveRotation(companyId);
  const [ar, setAr] = useState(rotation?.name.ar || '');
  const [en, setEn] = useState(rotation?.name.en || '');
  const [days, setDays] = useState<Array<string | null>>(rotation?.days || [shifts[0]?._id ?? null, shifts[0]?._id ?? null, null, null]);
  const setDay = (i: number, v: string) => setDays((d) => d.map((x, j) => (j === i ? v || null : x)));
  const move = (i: number, by: number) => setDays((d) => {
    const n = [...d];
    const j = i + by;
    if (j < 0 || j >= n.length) return d;
    [n[i], n[j]] = [n[j], n[i]];
    return n;
  });
  return (
    <Dialog open size="lg" onClose={onClose} title={rotation ? t('editRotation', 'hr') : t('addRotation', 'hr')} description={t('rotationDialogHint', 'hr')}
      footer={<><Button onClick={onClose}>{t('cancel', 'hr')}</Button><Button variant="primary" loading={save.isPending} disabled={!days.some(Boolean) || !(ar.trim() || en.trim())} onClick={() => save.mutate({ id: rotation?._id, body: { name: { ar: ar.trim(), en: en.trim() }, days } }, { onSuccess: onClose })}>{t('save', 'hr')}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        {save.error && <p role="alert" className="text-sm text-rose-600 sm:col-span-2">{save.error.message}</p>}
        <Field label={t('titleAr', 'hr')} htmlFor="ro-ar"><input id="ro-ar" dir="rtl" className={inputClass} value={ar} onChange={(e) => setAr(e.target.value)} /></Field>
        <Field label={t('titleEn', 'hr')} htmlFor="ro-en"><input id="ro-en" dir="ltr" className={inputClass} value={en} onChange={(e) => setEn(e.target.value)} /></Field>
        <div className="sm:col-span-2">
          <div className="mb-2 text-sm text-slate-600 dark:text-slate-300">{t('rotationCycleDays', 'hr', { n: days.length })}</div>
          <ol className="space-y-2">
            {days.map((d, i) => (
              <li key={i} className="flex items-center gap-2">
                <span className="w-16 shrink-0 text-xs text-slate-500">{t('cycleDayN', 'hr', { n: i + 1 })}</span>
                <select aria-label={t('cycleDayN', 'hr', { n: i + 1 })} className={selectClass} value={d ?? ''} onChange={(e) => setDay(i, e.target.value)}>
                  <option value="">{t('dayOff', 'hr')}</option>
                  {shifts.map((s) => <option key={s._id} value={s._id}>{shiftLabel(s, locale)} ({s.start}–{s.end})</option>)}
                </select>
                <IconButton label={t('moveUp', 'hr')} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="size-4" /></IconButton>
                <IconButton label={t('moveDown', 'hr')} disabled={i === days.length - 1} onClick={() => move(i, 1)}><ArrowDown className="size-4" /></IconButton>
                <IconButton label={t('delete', 'hr')} tone="danger" disabled={days.length === 1} onClick={() => setDays((x) => x.filter((_, j) => j !== i))}><Trash2 className="size-4" /></IconButton>
              </li>
            ))}
          </ol>
          <Button size="sm" className="mt-3" icon={<Plus className="size-4" />} disabled={days.length >= 56} onClick={() => setDays((x) => [...x, x[x.length - 1] ?? null])}>{t('addCycleDay', 'hr')}</Button>
        </div>
      </div>
    </Dialog>
  );
}
