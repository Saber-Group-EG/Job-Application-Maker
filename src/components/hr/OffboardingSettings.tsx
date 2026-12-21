// Offboarding settings, shown in Company settings > Offboarding and from the
// Offboarding page: the leaving reasons HR picks from (like rejection
// reasons) and the checklist every new offboarding starts with.
import { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { useAuth } from '../../context/AuthContext';
import { useChecklistTemplate, useLeavingReasons, useSaveChecklistTemplate, useSaveLeavingReasons } from '../../hooks/queries/useAssetsOffboarding';
import { Button, Card, ErrorState, Field, IconButton, SkeletonRows, inputClass } from '../../pages/promos/components/PromoUI';
import type { ChecklistTemplateItem } from '../../types/hr';

export default function OffboardingSettingsPanel({ companyId }: { companyId: string }) {
  return (
    <div className="space-y-6">
      <LeavingReasonsEditor companyId={companyId} />
      <ChecklistTemplateEditor companyId={companyId} />
    </div>
  );
}

// Removing a reason keeps it on the cases that already have it.
export function LeavingReasonsEditor({ companyId }: { companyId: string }) {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('Employee Management', 'write');
  const q = useLeavingReasons(companyId);
  const save = useSaveLeavingReasons(companyId);
  const [list, setList] = useState<string[] | null>(null);
  const [draft, setDraft] = useState('');
  const items = list ?? q.data ?? [];
  const add = () => {
    const v = draft.trim();
    if (!v || items.includes(v)) return;
    setList([...items, v]);
    setDraft('');
  };
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
        <div>
          <h2 className="text-sm font-semibold">{t('leavingReasons', 'hr')}</h2>
          <p className="text-xs text-slate-500">{t('leavingReasonsHint', 'hr')}</p>
        </div>
        {canWrite && <Button variant="primary" size="sm" disabled={!list} loading={save.isPending} onClick={() => save.mutate(items, { onSuccess: () => setList(null) })}>{t('save', 'hr')}</Button>}
      </div>
      <div className="space-y-4 p-4">
        {save.error && <p role="alert" className="text-sm text-rose-600">{save.error.message}</p>}
        {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : q.isLoading ? <table className="w-full"><tbody><SkeletonRows rows={3} cols={1} /></tbody></table> : (
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
            {items.map((r) => (
              <li key={r} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                <span>{r}</span>
                {canWrite && <IconButton label={t('delete', 'hr')} tone="danger" onClick={() => setList(items.filter((x) => x !== r))}><X className="size-4" /></IconButton>}
              </li>
            ))}
            {!items.length && <li className="px-3 py-2 text-sm text-slate-500">{t('noLeavingReasons', 'hr')}</li>}
          </ul>
        )}
        {canWrite && (
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <Field label={t('addLeavingReason', 'hr')} htmlFor="lr-new">
                <input id="lr-new" className={inputClass} value={draft} maxLength={200} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
              </Field>
            </div>
            <Button icon={<Plus className="size-4" />} disabled={!draft.trim()} onClick={add}>{t('add', 'hr')}</Button>
          </div>
        )}
      </div>
    </Card>
  );
}

// "Assets returned" follows the asset register, so it can't be removed.
function ChecklistTemplateEditor({ companyId }: { companyId: string }) {
  const { t, locale } = useLocale();
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('Employee Management', 'write');
  const q = useChecklistTemplate(companyId);
  const save = useSaveChecklistTemplate(companyId);
  const [list, setList] = useState<ChecklistTemplateItem[] | null>(null);
  const [draft, setDraft] = useState({ en: '', ar: '' });
  const items = list ?? q.data ?? [];
  const change = (next: ChecklistTemplateItem[]) => setList(next);
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    change(next);
  };
  const add = () => {
    if (!draft.en.trim() && !draft.ar.trim()) return;
    change([...items, { key: '', title: { en: draft.en.trim(), ar: draft.ar.trim() } }]);
    setDraft({ en: '', ar: '' });
  };
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
        <div>
          <h2 className="text-sm font-semibold">{t('offChecklistTemplate', 'hr')}</h2>
          <p className="text-xs text-slate-500">{t('offChecklistTemplateHint', 'hr')}</p>
        </div>
        {canWrite && <Button variant="primary" size="sm" disabled={!list} loading={save.isPending} onClick={() => save.mutate(items, { onSuccess: () => setList(null) })}>{t('save', 'hr')}</Button>}
      </div>
      <div className="space-y-4 p-4">
        {save.error && <p role="alert" className="text-sm text-rose-600">{save.error.message}</p>}
        {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : q.isLoading ? <table className="w-full"><tbody><SkeletonRows rows={4} cols={1} /></tbody></table> : (
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
            {items.map((it, i) => {
              const fixed = it.key === 'assets_returned';
              return (
                <li key={it.key || `new-${i}`} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
                  {canWrite && !fixed ? (
                    <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
                      <input aria-label={t('titleEn', 'hr')} className={inputClass} value={it.title.en} placeholder="English" onChange={(e) => change(items.map((x, j) => (j === i ? { ...x, title: { ...x.title, en: e.target.value } } : x)))} />
                      <input aria-label={t('titleAr', 'hr')} dir="rtl" className={inputClass} value={it.title.ar} placeholder="عربي" onChange={(e) => change(items.map((x, j) => (j === i ? { ...x, title: { ...x.title, ar: e.target.value } } : x)))} />
                    </div>
                  ) : (
                    <span className="min-w-0 flex-1">{locale === 'ar' ? it.title.ar || it.title.en : it.title.en || it.title.ar}{fixed && <span className="ms-2 text-xs text-slate-500">{t('offAssetsItemFixed', 'hr')}</span>}</span>
                  )}
                  {canWrite && (
                    <div className="flex gap-1">
                      <IconButton label={t('moveUp', 'hr')} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="size-4" /></IconButton>
                      <IconButton label={t('moveDown', 'hr')} disabled={i === items.length - 1} onClick={() => move(i, 1)}><ArrowDown className="size-4" /></IconButton>
                      {!fixed && <IconButton label={t('delete', 'hr')} tone="danger" onClick={() => change(items.filter((_, j) => j !== i))}><X className="size-4" /></IconButton>}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {canWrite && (
          <div className="flex flex-wrap items-end gap-2">
            <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
              <Field label={t('offNewItem', 'hr')} htmlFor="ck-en"><input id="ck-en" className={inputClass} placeholder="English" value={draft.en} onChange={(e) => setDraft((d) => ({ ...d, en: e.target.value }))} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} /></Field>
              <Field label={t('offNewItemAr', 'hr')} htmlFor="ck-ar"><input id="ck-ar" dir="rtl" className={inputClass} placeholder="عربي" value={draft.ar} onChange={(e) => setDraft((d) => ({ ...d, ar: e.target.value }))} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} /></Field>
            </div>
            <Button icon={<Plus className="size-4" />} disabled={!draft.en.trim() && !draft.ar.trim()} onClick={add}>{t('add', 'hr')}</Button>
          </div>
        )}
      </div>
    </Card>
  );
}
