// HR item 9: performance. Tabs: To review (reviews I write as a manager),
// Cycles (HR: setup, launch, completion, share, close), Templates (HR).
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { ClipboardList, Gauge, ListChecks, Plus, Rocket, Trash2 } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { useAuth } from '../../context/AuthContext';
import { CompanyPickerState, useCompanyFromUrl } from '../../components/common/CompanyPicker';
import { PeerRequestsList, ReviewDialog } from '../../components/hr/PerformanceBits';
import { useEmployees } from '../../hooks/queries/useEmployees';
import { useDepartments } from '../../hooks/queries/useDepartments';
import { useCreateCycle, useCycles, useLaunchCycle, useReviewTemplates, useReviews, useSaveReviewTemplate, useSetCycleStatus } from '../../hooks/queries/usePerformance';
import { departmentLabel, formatDay } from '../../utils/hrFormat';
import {
  Badge, Button, Card, Dialog, EmptyState, ErrorState, Field, IconButton, PageShell, SkeletonRows, TabBar, Table, Td, Th, inputClass, rowClass, selectClass, type BadgeTone,
} from '../promos/components/PromoUI';
import type { ReviewCycle, ReviewSection, ReviewTemplate } from '../../types/hr';

type Tab = 'toReview' | 'cycles' | 'templates';
const CYCLE_TONE: Record<ReviewCycle['status'], BadgeTone> = { draft: 'slate', active: 'blue', shared: 'amber', closed: 'green' };
const NEXT: Record<ReviewCycle['status'], ReviewCycle['status'] | null> = { draft: null, active: 'shared', shared: 'closed', closed: null };
const pick = (b: { en?: string; ar?: string } | undefined, locale: string) => (b ? (locale === 'ar' ? b.ar || b.en : b.en || b.ar) || '' : '');

export default function PerformancePage() {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const companyId = useCompanyFromUrl();
  const hr = hasPermission('Performance Management', 'read');
  const [params] = useSearchParams();
  const wanted = params.get('tab') as Tab | null;
  const [tab, setTab] = useState<Tab>(hr && wanted && ['toReview', 'cycles', 'templates'].includes(wanted) ? wanted : hr ? 'cycles' : 'toReview');
  if (!companyId) return <PageShell title={t('performance', 'hr')}><CompanyPickerState icon={<Gauge className="size-6" />} /></PageShell>;
  const tabs: Array<{ value: Tab; label: string; icon: JSX.Element }> = [{ value: 'toReview', label: t('toReview', 'hr'), icon: <ClipboardList className="size-4" /> }];
  if (hr) tabs.push({ value: 'cycles', label: t('cycles', 'hr'), icon: <Gauge className="size-4" /> }, { value: 'templates', label: t('tabTemplates', 'hr'), icon: <ListChecks className="size-4" /> });
  return (
    <PageShell title={t('performance', 'hr')} subtitle={t('performanceSubtitle', 'hr')}>
      <TabBar<Tab> ariaLabel={t('performance', 'hr')} value={tab} onChange={setTab} tabs={tabs} />
      {tab === 'toReview' && <PeerRequestsList companyId={companyId} />}
      {tab === 'toReview' && <ToReviewTab companyId={companyId} />}
      {tab === 'cycles' && <CyclesTab companyId={companyId} />}
      {tab === 'templates' && <TemplatesTab companyId={companyId} />}
    </PageShell>
  );
}

function ToReviewTab({ companyId }: { companyId: string }) {
  const { t, locale } = useLocale();
  const q = useReviews(companyId, { mine: 'reviewer' });
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Card>
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : !q.isLoading && !q.data?.reviews.length ? (
        <EmptyState icon={<ClipboardList className="size-6" />} title={t('nothingToReview', 'hr')} text={t('nothingToReviewText', 'hr')} />
      ) : (
        <Table minWidth={640}>
          <thead><tr><Th>{t('name', 'hr')}</Th><Th>{t('cycle', 'hr')}</Th><Th>{t('status', 'hr')}</Th></tr></thead>
          <tbody>
            {q.isLoading ? <SkeletonRows rows={3} cols={3} /> : q.data!.reviews.map((r) => (
              <tr key={r._id} className={`${rowClass} cursor-pointer`} onClick={() => setOpen(r._id)}>
                <Td><span className="font-medium">{r.employee ? (locale === 'ar' ? r.employee.fullNameAr || r.employee.fullName : r.employee.fullName) : '—'}</span></Td>
                <Td>{r.cycleName}</Td>
                <Td><Badge tone={r.managerSubmittedAt ? 'green' : 'amber'}>{r.managerSubmittedAt ? t('managerDone', 'hr') : t('managerPending', 'hr')}</Badge></Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {open && <ReviewDialog companyId={companyId} id={open} onClose={() => setOpen(null)} />}
    </Card>
  );
}

function CyclesTab({ companyId }: { companyId: string }) {
  const { t, locale } = useLocale();
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('Performance Management', 'write');
  const q = useCycles(companyId);
  const setStatus = useSetCycleStatus(companyId);
  const [creating, setCreating] = useState(false);
  const [launching, setLaunching] = useState<ReviewCycle | null>(null);
  const [viewing, setViewing] = useState<ReviewCycle | null>(null);
  return (
    <Card>
      {canWrite && (
        <div className="flex justify-end border-b border-slate-200 p-4 dark:border-slate-800">
          <Button size="sm" variant="primary" icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>{t('newCycle', 'hr')}</Button>
        </div>
      )}
      {setStatus.error && <p role="alert" className="px-4 pt-3 text-sm text-rose-600">{setStatus.error.message}</p>}
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : !q.isLoading && !q.data?.length ? (
        <EmptyState icon={<Gauge className="size-6" />} title={t('noCycles', 'hr')} text={t('noCyclesText', 'hr')} />
      ) : (
        <Table minWidth={860}>
          <thead><tr><Th>{t('cycle', 'hr')}</Th><Th>{t('period', 'hr')}</Th><Th>{t('status', 'hr')}</Th><Th>{t('completion', 'hr')}</Th><Th align="end"><span className="sr-only">{t('actions', 'hr')}</span></Th></tr></thead>
          <tbody>
            {q.isLoading ? <SkeletonRows rows={3} cols={5} /> : q.data!.map((c) => {
              const s = c.stats;
              const next = NEXT[c.status];
              return (
                <tr key={c._id} className={rowClass}>
                  <Td><button type="button" className="font-medium hover:text-brand-600" onClick={() => setViewing(c)}>{c.name}</button></Td>
                  <Td>{formatDay(c.periodStart, locale)} – {formatDay(c.periodEnd, locale)}</Td>
                  <Td><Badge tone={CYCLE_TONE[c.status]}>{t(`cycle_${c.status}`, 'hr')}</Badge></Td>
                  <Td className="text-xs">{s && s.total ? t('completionLine', 'hr', { self: s.selfDone, manager: s.managerDone, total: s.total }) : '—'}{s?.noReviewer ? <div className="text-amber-700">{t('noReviewerN', 'hr', { n: s.noReviewer })}</div> : null}</Td>
                  <Td align="end">
                    {canWrite && (
                      <div className="flex justify-end gap-2">
                        {(c.status === 'draft' || c.status === 'active') && <Button size="sm" icon={<Rocket className="size-4" />} onClick={() => setLaunching(c)}>{c.status === 'draft' ? t('launch', 'hr') : t('addPeople', 'hr')}</Button>}
                        {next && <Button size="sm" variant="primary" loading={setStatus.isPending} onClick={() => setStatus.mutate({ id: c._id, status: next })}>{t(`toStatus_${next}`, 'hr')}</Button>}
                      </div>
                    )}
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      )}
      {creating && <CycleDialog companyId={companyId} onClose={() => setCreating(false)} />}
      {launching && <LaunchDialog companyId={companyId} cycle={launching} onClose={() => setLaunching(null)} />}
      {viewing && <CycleReviewsDialog companyId={companyId} cycle={viewing} onClose={() => setViewing(null)} />}
    </Card>
  );
}

function CycleDialog({ companyId, onClose }: { companyId: string; onClose: () => void }) {
  const { t, locale } = useLocale();
  const create = useCreateCycle(companyId);
  const templates = useReviewTemplates(companyId);
  const y = new Date().getFullYear();
  const [f, setF] = useState({ name: '', periodStart: `${y}-01-01`, periodEnd: `${y}-12-31`, templateId: '' });
  return (
    <Dialog open onClose={onClose} title={t('newCycle', 'hr')}
      footer={<><Button onClick={onClose}>{t('cancel', 'hr')}</Button><Button variant="primary" disabled={f.name.trim().length < 2 || !f.templateId} loading={create.isPending} onClick={() => create.mutate({ ...f, name: f.name.trim() }, { onSuccess: onClose })}>{t('save', 'hr')}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        {create.error && <p role="alert" className="text-sm text-rose-600 sm:col-span-2">{create.error.message}</p>}
        <div className="sm:col-span-2"><Field label={t('cycleName', 'hr')} htmlFor="cy-name"><input id="cy-name" className={inputClass} value={f.name} onChange={(e) => setF((s) => ({ ...s, name: e.target.value }))} placeholder={t('cyclePlaceholder', 'hr')} /></Field></div>
        <Field label={t('from', 'hr')} htmlFor="cy-from"><input id="cy-from" type="date" className={inputClass} value={f.periodStart} onChange={(e) => setF((s) => ({ ...s, periodStart: e.target.value }))} /></Field>
        <Field label={t('to', 'hr')} htmlFor="cy-to"><input id="cy-to" type="date" className={inputClass} value={f.periodEnd} onChange={(e) => setF((s) => ({ ...s, periodEnd: e.target.value }))} /></Field>
        <div className="sm:col-span-2"><Field label={t('template', 'hr')} htmlFor="cy-tpl" hint={!templates.data?.length ? t('addTemplateFirst', 'hr') : undefined}>
          <select id="cy-tpl" className={selectClass} value={f.templateId} onChange={(e) => setF((s) => ({ ...s, templateId: e.target.value }))}>
            <option value="">—</option>
            {(templates.data || []).map((x) => <option key={x._id} value={x._id}>{pick(x.name, locale)}</option>)}
          </select>
        </Field></div>
      </div>
    </Dialog>
  );
}

function LaunchDialog({ companyId, cycle, onClose }: { companyId: string; cycle: ReviewCycle; onClose: () => void }) {
  const { t, locale } = useLocale();
  const launch = useLaunchCycle(companyId);
  const { data: people } = useEmployees(companyId, { limit: 200, status: 'active,on_leave' });
  const { data: departments = [] } = useDepartments(companyId);
  const [dep, setDep] = useState('');
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const list = (people?.data || []).filter((p) => !dep || p.current?.departmentId === dep);
  const allOn = list.length > 0 && list.every((p) => chosen.has(p._id));
  return (
    <Dialog open onClose={onClose} size="lg" title={t('launchCycle', 'hr', { name: cycle.name })} description={t('launchHint', 'hr')}
      footer={<><Button onClick={onClose}>{t('cancel', 'hr')}</Button><Button variant="primary" disabled={!chosen.size} loading={launch.isPending} onClick={() => launch.mutate({ id: cycle._id, employeeIds: [...chosen] }, { onSuccess: onClose })}>{t('launchN', 'hr', { n: chosen.size })}</Button></>}>
      <div className="space-y-3">
        {launch.error && <p role="alert" className="text-sm text-rose-600">{launch.error.message}</p>}
        <div className="flex flex-wrap items-center gap-3">
          <select aria-label={t('department', 'hr')} className={`${selectClass} !w-56`} value={dep} onChange={(e) => setDep(e.target.value)}>
            <option value="">{t('allDepartments', 'hr')}</option>
            {(departments as Array<{ _id: string; name?: { en?: string; ar?: string } }>).map((d) => <option key={d._id} value={d._id}>{departmentLabel(d, locale)}</option>)}
          </select>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={allOn} onChange={() => setChosen((s) => { const n = new Set(s); list.forEach((p) => { if (allOn) n.delete(p._id); else n.add(p._id); }); return n; })} />{t('selectAll', 'hr')}</label>
        </div>
        <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
          {list.map((p) => (
            <li key={p._id}><label className="flex items-center gap-3 px-3 py-2 text-sm"><input type="checkbox" checked={chosen.has(p._id)} onChange={() => setChosen((s) => { const n = new Set(s); if (n.has(p._id)) n.delete(p._id); else n.add(p._id); return n; })} />{locale === 'ar' ? p.fullNameAr || p.fullName : p.fullName}<span className="text-xs text-slate-500">{p.current?.jobTitle}</span></label></li>
          ))}
        </ul>
      </div>
    </Dialog>
  );
}

function CycleReviewsDialog({ companyId, cycle, onClose }: { companyId: string; cycle: ReviewCycle; onClose: () => void }) {
  const { t, locale } = useLocale();
  const q = useReviews(companyId, { cycleId: cycle._id });
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Dialog open onClose={onClose} size="xl" title={cycle.name} description={q.data ? t('completionLine', 'hr', { self: q.data.completion.selfDone, manager: q.data.completion.managerDone, total: q.data.completion.total }) : undefined}>
      {!q.data ? <table className="w-full"><tbody><SkeletonRows rows={4} cols={4} /></tbody></table> : (
        <Table minWidth={700}>
          <thead><tr><Th>{t('name', 'hr')}</Th><Th>{t('reviewer', 'hr')}</Th><Th>{t('selfReview', 'hr')}</Th><Th>{t('managerReview', 'hr')}</Th><Th>{t('peerFeedback', 'hr')}</Th><Th>{t('finalScore', 'hr')}</Th></tr></thead>
          <tbody>
            {q.data.reviews.map((r) => (
              <tr key={r._id} className={`${rowClass} cursor-pointer`} onClick={() => setOpen(r._id)}>
                <Td>{r.employee ? (locale === 'ar' ? r.employee.fullNameAr || r.employee.fullName : r.employee.fullName) : '—'}</Td>
                <Td>{r.reviewer ? (locale === 'ar' ? r.reviewer.fullNameAr || r.reviewer.fullName : r.reviewer.fullName) : <span className="text-amber-700">{t(r.reviewerMissing === 'no_login' ? 'noReviewerNoLogin' : 'noReviewerNoManager', 'hr')}</span>}{r.reviewer && r.reviewerMissing === 'no_login' && <span className="ms-1 text-xs text-amber-700">({t('reviewerNoLoginShort', 'hr')})</span>}</Td>
                <Td>{r.selfSubmittedAt ? <span dir="ltr">{r.selfScore ?? '✓'}</span> : '—'}</Td>
                <Td>{r.managerSubmittedAt ? <span dir="ltr">{r.score ?? '✓'}</span> : '—'}</Td>
                <Td>{r.peers?.asked ? <span dir="ltr">{r.peers.submitted}/{r.peers.asked}</span> : <span className="text-xs text-slate-400">{t('choosePeers', 'hr')}</span>}</Td>
                <Td><span dir="ltr">{r.calibratedScore ?? r.score ?? '—'}</span></Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {open && <ReviewDialog companyId={companyId} id={open} onClose={() => setOpen(null)} />}
    </Dialog>
  );
}

const emptySection = (): ReviewSection => ({ title: { en: '', ar: '' }, questions: [{ text: { en: '', ar: '' }, type: 'rating', weight: 1 }] });

function TemplatesTab({ companyId }: { companyId: string }) {
  const { t, locale } = useLocale();
  const q = useReviewTemplates(companyId);
  const [editing, setEditing] = useState<ReviewTemplate | 'new' | null>(null);
  return (
    <Card>
      <div className="flex justify-end border-b border-slate-200 p-4 dark:border-slate-800">
        <Button size="sm" variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>{t('addTemplate', 'hr')}</Button>
      </div>
      {!q.data?.length ? <EmptyState icon={<ListChecks className="size-6" />} title={t('noTemplates', 'hr')} /> : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {q.data.map((x) => (
            <li key={x._id} className="flex items-center justify-between p-4 text-sm">
              <span className="font-medium">{pick(x.name, locale)} <span className="text-xs text-slate-500">· {t('questionsN', 'hr', { n: x.sections.reduce((n, s) => n + s.questions.length, 0) })}</span></span>
              <Button size="sm" variant="ghost" onClick={() => setEditing(x)}>{t('edit', 'hr')}</Button>
            </li>
          ))}
        </ul>
      )}
      {editing && <TemplateDialog companyId={companyId} tpl={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </Card>
  );
}

function TemplateDialog({ companyId, tpl, onClose }: { companyId: string; tpl: ReviewTemplate | null; onClose: () => void }) {
  const { t, locale } = useLocale();
  const save = useSaveReviewTemplate(companyId);
  const L = locale === 'ar' ? 'ar' : 'en';
  const [name, setName] = useState(pick(tpl?.name, locale));
  const [scaleMax, setScaleMax] = useState(String(tpl?.scaleMax ?? 5));
  const [sections, setSections] = useState<ReviewSection[]>(tpl?.sections?.length ? tpl.sections : [emptySection()]);
  const upd = (si: number, fn: (s: ReviewSection) => ReviewSection) => setSections((all) => all.map((s, i) => (i === si ? fn(s) : s)));
  const valid = name.trim() && sections.every((s) => pick(s.title, locale).trim() && s.questions.length && s.questions.every((qq) => pick(qq.text, locale).trim()));
  return (
    <Dialog open onClose={onClose} size="xl" title={tpl ? t('editTemplate', 'hr') : t('addTemplate', 'hr')} description={t('reviewTemplateHint', 'hr')}
      footer={<><Button onClick={onClose}>{t('cancel', 'hr')}</Button><Button variant="primary" disabled={!valid} loading={save.isPending} onClick={() => save.mutate({ id: tpl?._id, body: { name: { ...(tpl?.name || { en: '', ar: '' }), [L]: name.trim() }, scaleMax: Number(scaleMax) || 5, sections } }, { onSuccess: onClose })}>{t('save', 'hr')}</Button></>}>
      <div className="space-y-4">
        {save.error && <p role="alert" className="text-sm text-rose-600">{save.error.message}</p>}
        <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
          <Field label={t('template', 'hr')} htmlFor="rt-name"><input id="rt-name" className={inputClass} value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label={t('scaleMax', 'hr')} htmlFor="rt-scale"><input id="rt-scale" type="number" min={3} max={10} dir="ltr" className={inputClass} value={scaleMax} onChange={(e) => setScaleMax(e.target.value)} /></Field>
        </div>
        {sections.map((s, si) => (
          <section key={si} className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
            <div className="flex items-end gap-2">
              <div className="flex-1"><Field label={t('sectionN', 'hr', { n: si + 1 })} htmlFor={`rs-${si}`}><input id={`rs-${si}`} className={inputClass} value={pick(s.title, locale)} onChange={(e) => upd(si, (x) => ({ ...x, title: { ...x.title, [L]: e.target.value } }))} /></Field></div>
              <IconButton label={t('delete', 'hr')} tone="danger" disabled={sections.length === 1} onClick={() => setSections((all) => all.filter((_, i) => i !== si))}><Trash2 className="size-4" /></IconButton>
            </div>
            {s.questions.map((qq, qi) => (
              <div key={qi} className="grid gap-2 sm:grid-cols-[1fr_8rem_6rem_auto] sm:items-end">
                <input aria-label={t('question', 'hr')} className={inputClass} placeholder={t('question', 'hr')} value={pick(qq.text, locale)} onChange={(e) => upd(si, (x) => ({ ...x, questions: x.questions.map((y, j) => (j === qi ? { ...y, text: { ...y.text, [L]: e.target.value } } : y)) }))} />
                <select aria-label={t('answerType', 'hr')} className={selectClass} value={qq.type} onChange={(e) => upd(si, (x) => ({ ...x, questions: x.questions.map((y, j) => (j === qi ? { ...y, type: e.target.value as 'rating' | 'text' } : y)) }))}>
                  <option value="rating">{t('qRating', 'hr')}</option>
                  <option value="text">{t('qText', 'hr')}</option>
                </select>
                <input aria-label={t('weight', 'hr')} type="number" min={0} max={100} dir="ltr" disabled={qq.type !== 'rating'} className={inputClass} value={qq.weight} onChange={(e) => upd(si, (x) => ({ ...x, questions: x.questions.map((y, j) => (j === qi ? { ...y, weight: Number(e.target.value) || 0 } : y)) }))} />
                <IconButton label={t('delete', 'hr')} tone="danger" disabled={s.questions.length === 1} onClick={() => upd(si, (x) => ({ ...x, questions: x.questions.filter((_, j) => j !== qi) }))}><Trash2 className="size-4" /></IconButton>
              </div>
            ))}
            <Button size="sm" icon={<Plus className="size-4" />} onClick={() => upd(si, (x) => ({ ...x, questions: [...x.questions, { text: { en: '', ar: '' }, type: 'rating', weight: 1 }] }))}>{t('addQuestion', 'hr')}</Button>
          </section>
        ))}
        <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setSections((all) => [...all, emptySection()])}>{t('addSection', 'hr')}</Button>
      </div>
    </Dialog>
  );
}
