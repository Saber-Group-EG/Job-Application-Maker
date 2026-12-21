// HR item 6: onboarding. Tabs: Progress (new employees and their checklist
// progress) and Templates (checklists per company, department or position).
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { ArrowDown, ArrowUp, ClipboardCheck, ListChecks, Plus, Trash2 } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { useAuth } from '../../context/AuthContext';
import { CompanyPickerState, useCompanyFromUrl } from '../../components/common/CompanyPicker';
import { useDepartments } from '../../hooks/queries/useDepartments';
import { usePositions } from '../../hooks/queries/useOrgStructure';
import { NoPositionsHint } from '../../components/hr/NoPositionsHint';
import { useDeleteOnbTemplate, useOnbBoard, useOnbTemplates, useSaveOnbTemplate } from '../../hooks/queries/useOnboarding';
import { departmentLabel, formatDay, positionLabel } from '../../utils/hrFormat';
import {
  Badge, Button, Card, Dialog, EmptyState, ErrorState, Field, IconButton, PageShell, SkeletonRows, Switch, TabBar, Table, Td, Th,
  inputClass, rowClass, selectClass,
} from '../promos/components/PromoUI';
import type { OnbTemplate, OnbTemplateTask, OwnerRole } from '../../types/hr';

type Tab = 'board' | 'templates';
const ROLES: OwnerRole[] = ['hr', 'manager', 'it', 'employee'];

export default function OnboardingPage() {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const companyId = useCompanyFromUrl();
  const [tab, setTab] = useState<Tab>('board');
  if (!companyId) {
    return <PageShell title={t('onboarding', 'hr')} subtitle={t('onboardingSubtitle', 'hr')}><CompanyPickerState icon={<ListChecks className="size-6" />} /></PageShell>;
  }
  return (
    <PageShell title={t('onboarding', 'hr')} subtitle={t('onboardingSubtitle', 'hr')}>
      <TabBar<Tab>
        ariaLabel={t('onboarding', 'hr')}
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'board', label: t('tabProgress', 'hr'), icon: <ClipboardCheck className="size-4" /> },
          ...(hasPermission('Onboarding Management', 'read') ? [{ value: 'templates' as Tab, label: t('tabTemplates', 'hr'), icon: <ListChecks className="size-4" /> }] : []),
        ]}
      />
      {tab === 'board' ? <BoardTab companyId={companyId} /> : <TemplatesTab companyId={companyId} />}
    </PageShell>
  );
}

function BoardTab({ companyId }: { companyId: string }) {
  const { t, locale } = useLocale();
  const navigate = useNavigate();
  const [status, setStatus] = useState('in_progress');
  const q = useOnbBoard(companyId, status);
  return (
    <Card>
      <div className="flex gap-2 border-b border-slate-200 p-4 dark:border-slate-800" role="tablist" aria-label={t('status', 'hr')}>
        {(['in_progress', 'complete'] as const).map((s) => (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={status === s}
            onClick={() => setStatus(s)}
            className={`rounded-full px-3 py-1.5 text-sm font-medium transition ${status === s ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'}`}
          >
            {t(`onb_${s}`, 'hr')}
          </button>
        ))}
      </div>
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : !q.isLoading && !q.data?.length ? (
        <EmptyState icon={<ClipboardCheck className="size-6" />} title={t('noOnboarding', 'hr')} text={t('noOnboardingText', 'hr')} />
      ) : (
        <Table minWidth={760}>
          <thead><tr><Th>{t('name', 'hr')}</Th><Th>{t('hireDate', 'hr')}</Th><Th>{t('progress', 'hr')}</Th><Th>{status === 'complete' ? t('completedOn', 'hr') : t('overdueTasks', 'hr')}</Th></tr></thead>
          <tbody>
            {q.isLoading ? <SkeletonRows rows={4} cols={4} /> : (q.data || []).map((r) => {
              const pct = r.total ? Math.round((r.done / r.total) * 100) : 0;
              return (
                <tr key={r.employeeId} className={`${rowClass} cursor-pointer`} onClick={() => navigate(`/employees/${r.employeeId}?company=${companyId}&tab=onboarding`)}>
                  <Td><span className="font-medium">{locale === 'ar' ? r.fullNameAr || r.fullName : r.fullName}</span>{r.jobTitle && <div className="text-xs text-slate-500">{r.jobTitle}</div>}</Td>
                  <Td>{formatDay(r.hireDate, locale)}</Td>
                  <Td>
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-32 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                        <div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="text-xs text-slate-500" dir="ltr">{r.done}/{r.total}</span>
                    </div>
                  </Td>
                  {status === 'complete' ? (
                    <Td>
                      {r.completedAt ? formatDay(r.completedAt, locale) : '—'}
                      {r.completedByName && <div className="text-xs text-slate-500">{t('completedBy', 'hr', { name: r.completedByName })}</div>}
                    </Td>
                  ) : (
                    <Td>{r.overdue ? <Badge tone="red">{r.overdue}</Badge> : '—'}</Td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </Table>
      )}
    </Card>
  );
}

// Also shown in Company settings > Onboarding.
export function TemplatesTab({ companyId }: { companyId: string }) {
  const { t, locale } = useLocale();
  const { hasPermission } = useAuth();
  const q = useOnbTemplates(companyId);
  const del = useDeleteOnbTemplate(companyId);
  const { data: departments = [] } = useDepartments(companyId);
  const { data: positions = [] } = usePositions(companyId);
  const [editing, setEditing] = useState<OnbTemplate | 'new' | null>(null);
  const canWrite = hasPermission('Onboarding Management', 'write');
  const scope = (tpl: OnbTemplate) => {
    if (tpl.positionId) return positionLabel(positions.find((p) => p._id === tpl.positionId), locale);
    if (tpl.departmentId) return departmentLabel((departments as Array<{ _id: string; name?: { en?: string; ar?: string } }>).find((d) => d._id === tpl.departmentId), locale);
    return t('wholeCompany', 'hr');
  };
  return (
    <Card>
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
        <p className="text-sm text-slate-500">{t('templatesHelp', 'hr')}</p>
        {canWrite && <Button size="sm" variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>{t('addTemplate', 'hr')}</Button>}
      </div>
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : !q.isLoading && !q.data?.length ? (
        <EmptyState icon={<ListChecks className="size-6" />} title={t('noTemplates', 'hr')} />
      ) : (
        <Table minWidth={640}>
          <thead><tr><Th>{t('template', 'hr')}</Th><Th>{t('appliesTo', 'hr')}</Th><Th>{t('tasksCount', 'hr')}</Th><Th align="end"><span className="sr-only">{t('actions', 'hr')}</span></Th></tr></thead>
          <tbody>
            {(q.data || []).map((tpl) => (
              <tr key={tpl._id} className={`${rowClass} ${tpl.active ? '' : 'opacity-50'}`}>
                <Td><span className="font-medium">{locale === 'ar' ? tpl.name.ar || tpl.name.en : tpl.name.en || tpl.name.ar}</span></Td>
                <Td>{scope(tpl)}</Td>
                <Td>{tpl.tasks.length}</Td>
                <Td align="end">
                  {canWrite && (
                    <div className="flex justify-end gap-1">
                      <Button size="sm" variant="ghost" onClick={() => setEditing(tpl)}>{t('edit', 'hr')}</Button>
                      <IconButton label={t('delete', 'hr')} tone="danger" onClick={() => del.mutate(tpl._id)}><Trash2 className="size-4" /></IconButton>
                    </div>
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {editing && <TemplateDialog companyId={companyId} tpl={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </Card>
  );
}

const emptyTask = (): OnbTemplateTask => ({ title: { en: '', ar: '' }, ownerRole: 'hr', dueOffsetDays: 0, requiresDocument: false, required: true, form: [] });

function TemplateDialog({ companyId, tpl, onClose }: { companyId: string; tpl: OnbTemplate | null; onClose: () => void }) {
  const { t, locale } = useLocale();
  const save = useSaveOnbTemplate(companyId);
  const { data: departments = [] } = useDepartments(companyId);
  const { data: positions = [], isLoading: positionsLoading } = usePositions(companyId);
  const [name, setName] = useState(locale === 'ar' ? tpl?.name.ar || tpl?.name.en || '' : tpl?.name.en || tpl?.name.ar || '');
  const [departmentId, setDepartmentId] = useState(tpl?.departmentId || '');
  const [positionId, setPositionId] = useState(tpl?.positionId || '');
  const [active, setActive] = useState(tpl?.active ?? true);
  const [tasks, setTasks] = useState<OnbTemplateTask[]>(tpl?.tasks.length ? tpl.tasks : [emptyTask()]);
  const setTask = (i: number, patch: Partial<OnbTemplateTask>) => setTasks((all) => all.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const move = (i: number, d: number) => setTasks((all) => {
    const next = [...all];
    const [x] = next.splice(i, 1);
    next.splice(Math.max(0, Math.min(next.length, i + d)), 0, x);
    return next;
  });
  const title = (x: OnbTemplateTask) => (locale === 'ar' ? x.title.ar : x.title.en);
  const setTitle = (i: number, v: string) => setTask(i, { title: locale === 'ar' ? { ...tasks[i].title, ar: v } : { ...tasks[i].title, en: v } });
  const valid = name.trim() && tasks.length && tasks.every((x) => (x.title.en || x.title.ar).trim());
  const submit = () =>
    save.mutate(
      {
        id: tpl?._id,
        body: {
          name: locale === 'ar' ? { ar: name.trim(), en: tpl?.name.en || '' } : { en: name.trim(), ar: tpl?.name.ar || '' },
          departmentId: departmentId || null,
          positionId: positionId || null,
          active,
          tasks: tasks.map((x) => ({ ...x, form: x.form || [] })),
        },
      },
      { onSuccess: onClose }
    );
  return (
    <Dialog open onClose={onClose} size="xl" title={tpl ? t('editTemplate', 'hr') : t('addTemplate', 'hr')} description={t('templateEditHint', 'hr')}
      footer={<><Button onClick={onClose}>{t('cancel', 'hr')}</Button><Button variant="primary" disabled={!valid} loading={save.isPending} onClick={submit}>{t('save', 'hr')}</Button></>}>
      <div className="space-y-5">
        {save.error && <p role="alert" className="text-sm text-rose-600">{save.error.message}</p>}
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t('template', 'hr')} htmlFor="tp-name"><input id="tp-name" className={inputClass} value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label={t('department', 'hr')} htmlFor="tp-dep" optional>
            <select id="tp-dep" className={selectClass} value={departmentId} onChange={(e) => { setDepartmentId(e.target.value); setPositionId(''); }}>
              <option value="">{t('wholeCompany', 'hr')}</option>
              {(departments as Array<{ _id: string; name?: { en?: string; ar?: string } }>).map((d) => <option key={d._id} value={d._id}>{departmentLabel(d, locale)}</option>)}
            </select>
          </Field>
          <Field label={t('position', 'hr')} htmlFor="tp-pos" optional>
            <select id="tp-pos" className={selectClass} value={positionId} onChange={(e) => setPositionId(e.target.value)}>
              <option value="">—</option>
              {positions.filter((p) => !departmentId || !p.departmentId || p.departmentId === departmentId).map((p) => <option key={p._id} value={p._id}>{positionLabel(p, locale)}</option>)}
            </select>
            {!positionsLoading && positions.length === 0 && <NoPositionsHint companyId={companyId} />}
          </Field>
        </div>
        <div className="flex items-center justify-between gap-3 text-sm"><span>{t('typeActive', 'hr')}</span><Switch label={t('typeActive', 'hr')} checked={active} onChange={setActive} /></div>
        <ol className="space-y-3">
          {tasks.map((x, i) => (
            <li key={i} className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
              <div className="grid gap-3 sm:grid-cols-[1fr_10rem_8rem_auto] sm:items-end">
                <Field label={t('taskN', 'hr', { n: i + 1 })} htmlFor={`tk-${i}`}><input id={`tk-${i}`} className={inputClass} value={title(x)} onChange={(e) => setTitle(i, e.target.value)} placeholder={t('taskPlaceholder', 'hr')} /></Field>
                <Field label={t('owner', 'hr')} htmlFor={`tk-o-${i}`}>
                  <select id={`tk-o-${i}`} className={selectClass} value={x.ownerRole} onChange={(e) => setTask(i, { ownerRole: e.target.value as OwnerRole })}>
                    {ROLES.map((r) => <option key={r} value={r}>{t(`owner_${r}`, 'hr')}</option>)}
                  </select>
                </Field>
                <Field label={t('dueDay', 'hr')} htmlFor={`tk-d-${i}`}><input id={`tk-d-${i}`} type="number" dir="ltr" className={inputClass} value={x.dueOffsetDays} onChange={(e) => setTask(i, { dueOffsetDays: Number(e.target.value) || 0 })} /></Field>
                <div className="flex gap-1 pb-1">
                  <IconButton label={t('moveUp', 'hr')} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="size-4" /></IconButton>
                  <IconButton label={t('moveDown', 'hr')} disabled={i === tasks.length - 1} onClick={() => move(i, 1)}><ArrowDown className="size-4" /></IconButton>
                  <IconButton label={t('delete', 'hr')} tone="danger" disabled={tasks.length === 1} onClick={() => setTasks((all) => all.filter((_, j) => j !== i))}><Trash2 className="size-4" /></IconButton>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap gap-4 text-sm">
                <label className="flex items-center gap-2"><input type="checkbox" checked={x.required} onChange={(e) => setTask(i, { required: e.target.checked })} />{t('requiredTask', 'hr')}</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={x.requiresDocument} onChange={(e) => setTask(i, { requiresDocument: e.target.checked })} />{t('needsDocument', 'hr')}</label>
              </div>
            </li>
          ))}
        </ol>
        <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setTasks((all) => [...all, emptyTask()])}>{t('addTask', 'hr')}</Button>
        <p className="text-xs text-slate-500">{t('dueDayHint', 'hr')}</p>
      </div>
    </Dialog>
  );
}
