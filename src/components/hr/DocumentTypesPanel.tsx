// Company settings > Documents (also from the Documents page): the kinds of
// employee documents a company keeps. A type can be switched off: old
// documents keep it, new ones can't pick it. Contracts and Other always stay.
import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { useAuth } from '../../context/AuthContext';
import { useDocumentTypes, useSaveDocumentTypes } from '../../hooks/queries/useDocuments';
import { Button, Card, ErrorState, Field, SkeletonRows, inputClass } from '../../pages/promos/components/PromoUI';
import type { DocumentTypeDef } from '../../types/hr';

const FIXED = ['contract', 'other'];

export default function DocumentTypesPanel({ companyId }: { companyId: string }) {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('Employee Management', 'write');
  const q = useDocumentTypes(companyId);
  const save = useSaveDocumentTypes(companyId);
  const [list, setList] = useState<DocumentTypeDef[] | null>(null);
  const [draft, setDraft] = useState({ en: '', ar: '' });
  const items = list ?? q.data ?? [];
  const set = (i: number, patch: Partial<DocumentTypeDef>) => setList(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const add = () => {
    if (!draft.en.trim() && !draft.ar.trim()) return;
    setList([...items, { key: '', label: { en: draft.en.trim(), ar: draft.ar.trim() }, active: true }]);
    setDraft({ en: '', ar: '' });
  };
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
        <div>
          <h2 className="text-sm font-semibold">{t('docTypes', 'hr')}</h2>
          <p className="text-xs text-slate-500">{t('docTypesHint', 'hr')}</p>
        </div>
        {canWrite && <Button variant="primary" size="sm" disabled={!list} loading={save.isPending} onClick={() => save.mutate(items, { onSuccess: () => setList(null) })}>{t('save', 'hr')}</Button>}
      </div>
      <div className="space-y-4 p-4">
        {save.error && <p role="alert" className="text-sm text-rose-600">{save.error.message}</p>}
        {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : q.isLoading ? <table className="w-full"><tbody><SkeletonRows rows={5} cols={2} /></tbody></table> : (
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
            {items.map((it, i) => {
              const fixed = FIXED.includes(it.key);
              return (
                <li key={it.key || `new-${i}`} className={`flex flex-wrap items-center gap-3 px-3 py-2 text-sm ${it.active === false ? 'opacity-60' : ''}`}>
                  <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
                    <input aria-label={t('titleEn', 'hr')} className={inputClass} disabled={!canWrite} value={it.label.en} placeholder="English" onChange={(e) => set(i, { label: { ...it.label, en: e.target.value } })} />
                    <input aria-label={t('titleAr', 'hr')} dir="rtl" className={inputClass} disabled={!canWrite} value={it.label.ar} placeholder="عربي" onChange={(e) => set(i, { label: { ...it.label, ar: e.target.value } })} />
                  </div>
                  <label className={`flex items-center gap-2 text-xs ${fixed ? 'opacity-50' : ''}`}>
                    <input type="checkbox" disabled={!canWrite || fixed} checked={it.active !== false} onChange={(e) => set(i, { active: e.target.checked })} />
                    {t('docTypeInUse', 'hr')}
                  </label>
                </li>
              );
            })}
          </ul>
        )}
        {canWrite && (
          <div className="flex flex-wrap items-end gap-2">
            <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
              <Field label={t('docTypeNew', 'hr')} htmlFor="dt-en"><input id="dt-en" className={inputClass} placeholder="English" value={draft.en} onChange={(e) => setDraft((d) => ({ ...d, en: e.target.value }))} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} /></Field>
              <Field label={t('docTypeNewAr', 'hr')} htmlFor="dt-ar"><input id="dt-ar" dir="rtl" className={inputClass} placeholder="عربي" value={draft.ar} onChange={(e) => setDraft((d) => ({ ...d, ar: e.target.value }))} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} /></Field>
            </div>
            <Button icon={<Plus className="size-4" />} disabled={!draft.en.trim() && !draft.ar.trim()} onClick={add}>{t('add', 'hr')}</Button>
          </div>
        )}
      </div>
    </Card>
  );
}
