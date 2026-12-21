// The position's own facts (title, department, reports-to, grade) inside the
// Job Description editor. They are stored once, on the HR position, so the
// org chart, every job ad and every JD version read the same values. Editing
// them here saves the position; the draft being written picks them up when it
// is published, and versions already published keep the facts they had.
import { useState } from 'react';
import { Pencil } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useLocale } from '../../context/LocaleContext';
import { useOrgChart, useSavePosition } from '../../hooks/queries/useOrgStructure';
import { jdKeys } from '../../hooks/queries/useJobDescriptions';
import { departmentLabel, positionLabel } from '../../utils/hrFormat';
import { Button, Field, inputClass, selectClass } from '../../pages/promos/components/PromoUI';
import type { Bi, JobDescription } from '../../types/hr';

export default function PositionFacts({ companyId, positionId, facts, canEdit }: {
  companyId: string;
  positionId: string;
  facts: JobDescription['positionSnapshot'];
  canEdit: boolean;
}) {
  const { t, locale } = useLocale();
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const { data: org } = useOrgChart(editing ? companyId : null);
  const save = useSavePosition(companyId);
  const position = org?.positions.find((p) => p._id === positionId) ?? null;
  const [f, setF] = useState<{ en: string; ar: string; departmentId: string; reportsToPositionId: string; grade: string } | null>(null);
  // Fill the form once the position has loaded.
  if (editing && position && !f) {
    setF({
      en: position.title.en || '',
      ar: position.title.ar || '',
      departmentId: position.departmentId || '',
      reportsToPositionId: position.reportsToPositionId || '',
      grade: position.grade || '',
    });
  }
  const set = (k: 'en' | 'ar' | 'departmentId' | 'reportsToPositionId' | 'grade') => (e: { target: { value: string } }) =>
    setF((s) => (s ? { ...s, [k]: e.target.value } : s));

  const close = () => { setEditing(false); setF(null); save.reset(); };
  const submit = () => {
    if (!position || !f || (!f.en.trim() && !f.ar.trim())) return;
    save.mutate(
      {
        id: position._id,
        body: {
          title: { en: f.en.trim(), ar: f.ar.trim() },
          departmentId: f.departmentId || null,
          reportsToPositionId: f.reportsToPositionId || null,
          grade: f.grade.trim(),
          headcountBudget: position.headcountBudget,
        },
      },
      {
        onSuccess: () => {
          qc.invalidateQueries({ queryKey: jdKeys.all });
          close();
        },
      }
    );
  };

  const factRow = (label: string, v: Bi | string) => {
    const text = typeof v === 'string' ? v : [v.en, v.ar].filter(Boolean).join(' / ');
    return <div><span className="text-slate-500">{label}:</span> <span className="font-medium">{text || '—'}</span></div>;
  };

  return (
    <section className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/40">
      <div className="mb-1 flex items-center justify-between gap-2">
        <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t('positionFacts', 'jd')}</div>
        {canEdit && !editing && (
          <Button size="sm" icon={<Pencil className="size-4" />} onClick={() => setEditing(true)}>{t('editPositionFacts', 'jd')}</Button>
        )}
      </div>
      {!editing ? (
        <>
          <div className="grid gap-1 sm:grid-cols-2">
            {factRow(t('title', 'jd'), facts.title)}
            {factRow(t('department', 'jd'), facts.department)}
            {factRow(t('reportsTo', 'jd'), facts.reportsTo)}
            {factRow(t('grade', 'jd'), facts.grade)}
          </div>
          <p className="mt-1 text-xs text-slate-500">{t('positionFactsHint', 'jd')}</p>
        </>
      ) : !org || !f ? (
        <p className="py-2 text-xs text-slate-500">…</p>
      ) : (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={`${t('title', 'jd')} (${t('english', 'jd')})`} htmlFor="pf-en">
              <input id="pf-en" dir="ltr" className={inputClass} value={f.en} onChange={set('en')} />
            </Field>
            <Field label={`${t('title', 'jd')} (${t('arabic', 'jd')})`} htmlFor="pf-ar">
              <input id="pf-ar" dir="rtl" className={inputClass} value={f.ar} onChange={set('ar')} />
            </Field>
            <Field label={t('department', 'jd')} htmlFor="pf-dep">
              <select id="pf-dep" className={selectClass} value={f.departmentId} onChange={set('departmentId')}>
                <option value="">—</option>
                {org.departments.map((d) => <option key={d._id} value={d._id}>{departmentLabel(d, locale)}</option>)}
              </select>
            </Field>
            <Field label={t('reportsTo', 'jd')} htmlFor="pf-parent">
              <select id="pf-parent" className={selectClass} value={f.reportsToPositionId} onChange={set('reportsToPositionId')}>
                <option value="">—</option>
                {org.positions.filter((p) => p._id !== positionId).map((p) => (
                  <option key={p._id} value={p._id}>{positionLabel(p, locale)}</option>
                ))}
              </select>
            </Field>
            <Field label={t('grade', 'jd')} htmlFor="pf-grade">
              <input id="pf-grade" className={inputClass} value={f.grade} onChange={set('grade')} />
            </Field>
          </div>
          <p className="text-xs text-slate-500">{t('positionFactsEditHint', 'jd')}</p>
          {save.error && <p role="alert" className="text-xs text-rose-600">{save.error.message}</p>}
          <div className="flex justify-end gap-2">
            <Button size="sm" onClick={close}>{t('cancel', 'jd')}</Button>
            <Button size="sm" variant="primary" loading={save.isPending} disabled={!f.en.trim() && !f.ar.trim()} onClick={submit}>{t('save', 'jd')}</Button>
          </div>
        </div>
      )}
    </section>
  );
}
