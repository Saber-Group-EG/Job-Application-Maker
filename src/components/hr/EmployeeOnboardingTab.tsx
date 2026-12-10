// Employee profile > Onboarding: the checklist tasks this user may see, with
// completion (document upload and form answers when the task asks for them).
import { useState } from 'react';
import { CheckCircle2, Circle, ListChecks, MinusCircle, Paperclip } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { useAuth } from '../../context/AuthContext';
import { useOnbTasks, useStartOnboarding, useUpdateOnbTask } from '../../hooks/queries/useOnboarding';
import { formatDay } from '../../utils/hrFormat';
import { hrService } from '../../services/hrService';
import { Badge, Button, Card, Dialog, EmptyState, ErrorState, Field, SkeletonRows, inputClass } from '../../pages/promos/components/PromoUI';
import type { OnbTask } from '../../types/hr';

const todayKey = () => new Date().toISOString().slice(0, 10);

export default function EmployeeOnboardingTab({ companyId, employeeId }: { companyId: string; employeeId: string }) {
  const { t, locale } = useLocale();
  const { hasPermission } = useAuth();
  const q = useOnbTasks(companyId, employeeId);
  const start = useStartOnboarding(companyId);
  const update = useUpdateOnbTask(companyId);
  const [doing, setDoing] = useState<OnbTask | null>(null);
  if (q.isError) return <Card><ErrorState error={q.error} onRetry={() => q.refetch()} /></Card>;
  if (!q.data) return <Card><table className="w-full"><tbody><SkeletonRows rows={4} cols={3} /></tbody></table></Card>;
  const { tasks, progress, status } = q.data;
  const title = (x: OnbTask) => (locale === 'ar' ? x.title.ar || x.title.en : x.title.en || x.title.ar);

  if (status === 'none') {
    return (
      <Card>
        <EmptyState
          icon={<ListChecks className="size-6" />}
          title={t('noChecklist', 'hr')}
          text={t('noChecklistText', 'hr')}
          action={hasPermission('Onboarding Management', 'write') && <Button variant="primary" loading={start.isPending} onClick={() => start.mutate(employeeId)}>{t('startOnboarding', 'hr')}</Button>}
        />
        {start.error && <p role="alert" className="px-4 pb-4 text-center text-sm text-rose-600">{start.error.message}</p>}
      </Card>
    );
  }

  return (
    <Card>
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
        <h3 className="text-sm font-semibold">{t('onboarding', 'hr')}</h3>
        <span className="flex items-center gap-2 text-sm text-slate-500">
          <span dir="ltr">{progress.done}/{progress.total}</span>
          <Badge tone={status === 'complete' ? 'green' : 'amber'}>{t(`onb_${status}`, 'hr')}</Badge>
        </span>
      </div>
      {update.error && <p role="alert" className="px-4 pt-3 text-sm text-rose-600">{update.error.message}</p>}
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {tasks.map((x) => {
          const overdue = x.status === 'pending' && x.dueDate.slice(0, 10) < todayKey();
          const Icon = x.status === 'done' ? CheckCircle2 : x.status === 'skipped' ? MinusCircle : Circle;
          return (
            <li key={x._id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-start gap-3">
                <Icon className={`mt-0.5 size-5 shrink-0 ${x.status === 'done' ? 'text-emerald-600' : 'text-slate-400'}`} aria-hidden="true" />
                <div className="min-w-0">
                  <div className={`text-sm font-medium ${x.status !== 'pending' ? 'text-slate-500 line-through' : ''}`}>{title(x)}{!x.required && <span className="ms-2 text-xs text-slate-400">{t('optionalTask', 'hr')}</span>}</div>
                  <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-slate-500">
                    <span>{t(`owner_${x.ownerRole}`, 'hr')}</span>
                    <span className={overdue ? 'font-medium text-rose-600' : ''}>{t('dueOn', 'hr', { date: formatDay(x.dueDate, locale) })}</span>
                    {x.completedByName && <span>{t('doneBy', 'hr', { name: x.completedByName })}</span>}
                    {x.document && (x.document.url ? <a href={x.document.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand-600"><Paperclip className="size-3" />{x.document.name || t('attachment', 'hr')}</a> : <span className="inline-flex items-center gap-1"><Paperclip className="size-3" />{x.document.name || t('attachment', 'hr')}</span>)}
                  </div>
                </div>
              </div>
              {x.canComplete && (
                <div className="flex shrink-0 gap-2">
                  {x.status === 'pending' ? (
                    <>
                      <Button size="sm" variant="primary" onClick={() => (x.requiresDocument || x.form.length ? setDoing(x) : update.mutate({ id: x._id, body: { status: 'done' } }))}>{t('markDone', 'hr')}</Button>
                      {hasPermission('Onboarding Management', 'write') && !x.required && <Button size="sm" variant="ghost" onClick={() => update.mutate({ id: x._id, body: { status: 'skipped' } })}>{t('skip', 'hr')}</Button>}
                    </>
                  ) : (
                    <Button size="sm" variant="ghost" onClick={() => update.mutate({ id: x._id, body: { status: 'pending' } })}>{t('reopen', 'hr')}</Button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {doing && <CompleteDialog companyId={companyId} task={doing} onClose={() => setDoing(null)} />}
    </Card>
  );
}

function CompleteDialog({ companyId, task, onClose }: { companyId: string; task: OnbTask; onClose: () => void }) {
  const { t, locale } = useLocale();
  const update = useUpdateOnbTask(companyId);
  const [doc, setDoc] = useState(task.document);
  const [uploading, setUploading] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(task.answers || {}).map(([k, v]) => [k, String(v)])));
  const [err, setErr] = useState<string | null>(null);
  const onFile = async (f?: File) => {
    if (!f) return;
    setUploading(true);
    setErr(null);
    try {
      const d = await hrService.uploadDocument(companyId, task.employeeId, f, { type: 'other', title: locale === 'ar' ? task.title.ar || task.title.en : task.title.en || task.title.ar, visibility: 'hr', source: 'onboarding' });
      setDoc({ url: '', name: f.name, documentId: d._id });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setUploading(false);
    }
  };
  return (
    <Dialog open onClose={onClose} title={locale === 'ar' ? task.title.ar || task.title.en : task.title.en || task.title.ar}
      footer={<><Button onClick={onClose}>{t('cancel', 'hr')}</Button><Button variant="primary" disabled={uploading} loading={update.isPending} onClick={() => update.mutate({ id: task._id, body: { status: 'done', answers, ...(doc ? { document: doc.documentId ? { documentId: doc.documentId, name: doc.name } : { url: doc.url, name: doc.name } } : {}) } }, { onSuccess: onClose })}>{t('markDone', 'hr')}</Button></>}>
      <div className="space-y-4">
        {(err || update.error) && <p role="alert" className="text-sm text-rose-600">{err || update.error?.message}</p>}
        {task.form.map((f) => (
          <Field key={f.key} label={(locale === 'ar' ? f.label.ar || f.label.en : f.label.en || f.label.ar) || f.key} htmlFor={`f-${f.key}`} optional={!f.required}>
            <input id={`f-${f.key}`} type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text'} className={inputClass} value={answers[f.key] || ''} onChange={(e) => setAnswers((a) => ({ ...a, [f.key]: e.target.value }))} />
          </Field>
        ))}
        {task.requiresDocument && (
          <Field label={t('document', 'hr')} htmlFor="onb-file">
            <input id="onb-file" type="file" accept="application/pdf,image/jpeg,image/png" className="block w-full text-sm" onChange={(e) => void onFile(e.target.files?.[0])} />
            {uploading && <p className="text-xs text-slate-500">{t('uploading', 'hr')}</p>}
            {doc && <p className="text-xs text-emerald-700">{doc.name}</p>}
          </Field>
        )}
      </div>
    </Dialog>
  );
}
