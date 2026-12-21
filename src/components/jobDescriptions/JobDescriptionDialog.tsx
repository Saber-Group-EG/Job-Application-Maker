// A position's Job Description: its versions, the current one, and the one
// draft. A published version is read-only; "Edit as new version" copies it
// into a draft. Publishing a draft makes it the version new offers use;
// offers already sent keep the version they were sent with.
import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Copy, FilePlus2, FileText, Pencil, Plus, Send, Trash2, X } from 'lucide-react';
import Swal from '../../utils/swal';
import { useLocale } from '../../context/LocaleContext';
import { formatDay } from '../../utils/hrFormat';
import {
  useJdCreateDraft, useJdDiscardDraft, useJdPublish, useJdStarters, useJdTemplates, useJdUpdateDraft, useJdVersions, useSaveJdTemplate,
} from '../../hooks/queries/useJobDescriptions';
import {
  Badge, Button, Dialog, EmptyState, ErrorState, Field, IconButton, SkeletonRows, Segmented, inputClass, selectClass, textareaClass,
} from '../../pages/promos/components/PromoUI';
import { JD_BUILT_IN_SECTIONS, type Bi, type JdContent, type JdCustomSection, type JdDraftSource, type JdDuty, type JdSection, type JobDescription } from '../../types/hr';
import JdView from './JdView';
import JdPdfButton from './JdPdfButton';
import PositionFacts from './PositionFacts';
import JdAiPanel from './JdAiPanel';

type Lang = 'en' | 'ar';
const emptyBi = (): Bi => ({ en: '', ar: '' });
const toContent = (jd: JobDescription): JdContent => ({
  layout: (jd.layout || []).map((s) => ({ key: s.key, title: { ...s.title } })),
  customSections: (jd.customSections || []).map((s) => ({ ...s, title: { ...s.title }, text: { ...s.text }, items: s.items.map((i) => ({ ...i })) })),
  summary: { ...jd.summary },
  duties: jd.duties.map((d) => ({ ...d })),
  qualifications: {
    education: jd.qualifications.education.map((i) => ({ ...i })),
    experience: jd.qualifications.experience.map((i) => ({ ...i })),
    skills: jd.qualifications.skills.map((i) => ({ ...i })),
    certifications: jd.qualifications.certifications.map((i) => ({ ...i })),
  },
  competencies: jd.competencies.map((i) => ({ ...i })),
  supervisory: { ...jd.supervisory },
  workingConditions: { ...jd.workingConditions },
  kpis: jd.kpis.map((i) => ({ ...i })),
});

export default function JobDescriptionDialog({
  companyId, positionId, positionTitle, canWrite, onClose,
}: { companyId: string; positionId: string; positionTitle: string; canWrite: boolean; onClose: () => void }) {
  const { t, locale } = useLocale();
  const { data, isLoading, isError, error, refetch } = useJdVersions(companyId, positionId);
  const versions = useMemo(() => data?.versions ?? [], [data]);
  const draft = versions.find((v) => v.state === 'draft') ?? null;
  const current = versions.find((v) => v.state === 'published') ?? null;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = versions.find((v) => v._id === selectedId) ?? draft ?? current ?? versions[0] ?? null;
  const [lang, setLang] = useState<Lang>(locale === 'ar' ? 'ar' : 'en');

  const createDraft = useJdCreateDraft(companyId, positionId);
  const saveTpl = useSaveJdTemplate(companyId);
  const saveAsTemplate = async (v: JobDescription) => {
    const answer = await Swal.fire({
      title: t('tplSaveAs', 'jd'),
      input: 'text',
      inputLabel: t('tplName', 'jd'),
      inputValue: positionTitle,
      showCancelButton: true,
      confirmButtonText: t('save', 'jd'),
      cancelButtonText: t('cancel', 'jd'),
      inputValidator: (value) => (value.trim() ? null : t('tplNameRequired', 'jd')),
    });
    if (!answer.isConfirmed) return;
    const name = String(answer.value).trim();
    saveTpl.mutate(
      { body: { name: /[\u0600-\u06FF]/.test(name) ? { en: '', ar: name } : { en: name, ar: '' }, fromVersionId: v._id } },
      { onSuccess: () => Swal.fire({ icon: 'success', text: t('tplSaved', 'jd'), timer: 1800, showConfirmButton: false }) }
    );
  };
  const startDraft = (body: Parameters<typeof createDraft.mutate>[0]) =>
    createDraft.mutate(body, { onSuccess: (jd) => setSelectedId(jd._id) });

  const stateBadge = (v: JobDescription) =>
    v.state === 'draft' ? <Badge tone="amber">{t('stateDraft', 'jd')}</Badge>
      : v.state === 'published' ? <Badge tone="green">{t('statePublished', 'jd')}</Badge>
        : <Badge tone="slate">{t('stateSuperseded', 'jd')}</Badge>;

  return (
    <Dialog open onClose={onClose} size="xl" title={t('jobDescriptionFor', 'jd', { title: positionTitle })} description={t('jdHelp', 'jd')}>
      {isError ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : isLoading || !data ? (
        <table className="w-full"><tbody><SkeletonRows rows={5} cols={2} /></tbody></table>
      ) : versions.length === 0 ? (
        <StartPanel companyId={companyId} canWrite={canWrite} pending={createDraft.isPending} error={createDraft.error} onStart={startDraft} />
      ) : (
        <div className="grid gap-4 md:grid-cols-[13rem_1fr]">
          <nav aria-label={t('versions', 'jd')} className="space-y-1">
            <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{t('versions', 'jd')}</div>
            {versions.map((v) => (
              <button
                key={v._id}
                type="button"
                onClick={() => setSelectedId(v._id)}
                aria-current={selected?._id === v._id ? 'true' : undefined}
                className={`w-full rounded-lg border px-3 py-2 text-start text-sm transition ${selected?._id === v._id ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/10' : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50'}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{t('versionN', 'jd', { n: v.version })}</span>
                  {stateBadge(v)}
                </div>
                <div className="mt-0.5 text-xs text-slate-500">
                  {v.publishedAt ? t('publishedOn', 'jd', { date: formatDay(v.publishedAt, locale) }) : formatDay(v.updatedAt, locale)}
                </div>
                {v.state !== 'draft' && (
                  <div className="text-xs text-slate-500">{v.usedByOffers ? t('usedByOffers', 'jd', { count: v.usedByOffers }) : t('notUsed', 'jd')}</div>
                )}
              </button>
            ))}
            {canWrite && !draft && current && (
              <Button size="sm" className="mt-2 w-full" icon={<FilePlus2 className="size-4" />} loading={createDraft.isPending}
                onClick={() => startDraft({ from: 'version', versionId: current._id })}>
                {t('editAsNewVersion', 'jd')}
              </Button>
            )}
            {createDraft.error && <p role="alert" className="text-xs text-rose-600">{createDraft.error.message}</p>}
          </nav>

          <div className="min-w-0">
            {selected && selected.state === 'draft' && canWrite ? (
              <DraftEditor key={selected._id} companyId={companyId} jd={selected} facts={data.position} onDone={() => setSelectedId(null)} />
            ) : selected ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <FileText className="size-4 text-slate-400" /> {t('versionN', 'jd', { n: selected.version })} {stateBadge(selected)}
                  </div>
                  <div className="flex items-center gap-2">
                    <Segmented<Lang> ariaLabel="lang" value={lang} onChange={setLang} options={[{ value: 'en', label: 'EN' }, { value: 'ar', label: 'ع' }]} />
                    {selected.state !== 'draft' && <JdPdfButton jd={selected} lang={lang} />}
                    {canWrite && selected.state !== 'draft' && (
                      <Button size="sm" variant="ghost" icon={<Copy className="size-4" />} loading={saveTpl.isPending}
                        onClick={() => saveAsTemplate(selected)}>
                        {t('tplSaveAs', 'jd')}
                      </Button>
                    )}
                    {canWrite && selected.state !== 'draft' && (draft ? (
                      <Button size="sm" onClick={() => setSelectedId(draft._id)}>{t('openDraft', 'jd')}</Button>
                    ) : selected.state === 'published' ? (
                      <Button size="sm" variant="primary" icon={<FilePlus2 className="size-4" />} loading={createDraft.isPending}
                        onClick={() => startDraft({ from: 'version', versionId: selected._id })}>
                        {t('editAsNewVersion', 'jd')}
                      </Button>
                    ) : null)}
                  </div>
                </div>
                {canWrite && selected.state === 'published' && (
                  <p className="text-xs text-slate-500">{t('factsOnNewVersion', 'jd')}</p>
                )}
                <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                  <JdView jd={selected.state === 'draft' ? { ...selected, positionSnapshot: data.position } : selected} lang={lang} />
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </Dialog>
  );
}

function StartPanel({ companyId, canWrite, pending, error, onStart }: {
  companyId: string; canWrite: boolean; pending: boolean; error: Error | null;
  onStart: (body: JdDraftSource) => void;
}) {
  const { t, locale } = useLocale();
  const { data: starters = [] } = useJdStarters(companyId);
  const { data: templates = [] } = useJdTemplates(companyId);
  const pick = (v: Bi) => (locale === 'ar' ? v.ar || v.en : v.en || v.ar);
  // "t:<id>" = the company's own template, "s:<key>" = built-in starter.
  const [key, setKey] = useState('');
  const first = templates[0] ? `t:${templates[0]._id}` : starters[0] ? `s:${starters[0].key}` : '';
  const value = key || first;
  const chosenTpl = value.startsWith('t:') ? templates.find((x) => x._id === value.slice(2)) : null;
  const chosenStarter = value.startsWith('s:') ? starters.find((x) => x.key === value.slice(2)) : null;
  const summary = chosenTpl ? chosenTpl.content.summary : chosenStarter?.summary;
  const start = () =>
    onStart(value.startsWith('t:') ? { from: 'template', templateId: value.slice(2) } : { from: 'starter', starterKey: value.slice(2) });
  return (
    <div className="space-y-4">
      <EmptyState icon={<FileText className="size-6" />} title={t('noJdYet', 'jd')} text={t('noJdYetText', 'jd')} />
      {canWrite && (
        <div className="mx-auto max-w-lg space-y-3">
          {error && <p role="alert" className="text-sm text-rose-600">{error.message}</p>}
          <Field label={t('chooseTemplate', 'jd')} htmlFor="jd-starter">
            <select id="jd-starter" className={selectClass} value={value} onChange={(e) => setKey(e.target.value)}>
              {templates.length > 0 && (
                <optgroup label={t('tplCompanyGroup', 'jd')}>
                  {templates.map((x) => <option key={x._id} value={`t:${x._id}`}>{pick(x.name)}</option>)}
                </optgroup>
              )}
              <optgroup label={t('tplBuiltInGroup', 'jd')}>
                {starters.map((s) => <option key={s.key} value={`s:${s.key}`}>{pick(s.title)}</option>)}
              </optgroup>
            </select>
          </Field>
          {summary && pick(summary) && <p className="text-xs text-slate-500">{pick(summary)}</p>}
          <p className="text-xs text-slate-500">
            {t('tplManageHint', 'jd')}{' '}
            <a href={`/company-settings/jd-templates?company=${companyId}`} target="_blank" rel="noopener" className="font-medium text-brand-600 hover:underline">{t('tplManageLink', 'jd')}</a>
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" icon={<FilePlus2 className="size-4" />} disabled={!value} loading={pending} onClick={start}>
              {t('startFromTemplate', 'jd')}
            </Button>
            <Button disabled={pending} onClick={() => onStart({ from: 'blank' })}>{t('startBlank', 'jd')}</Button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Draft editor ────────────────────────────────────────────────────────────

function DraftEditor({ companyId, jd, facts, onDone }: {
  companyId: string; jd: JobDescription; facts: JobDescription['positionSnapshot']; onDone: () => void;
}) {
  const { t } = useLocale();
  const [c, setC] = useState<JdContent>(() => toContent(jd));
  const [dirty, setDirty] = useState(false);
  const save = useJdUpdateDraft(companyId);
  const publish = useJdPublish(companyId);
  const discard = useJdDiscardDraft(companyId);
  const err = save.error || publish.error || discard.error;

  const patch = (fn: (prev: JdContent) => JdContent) => { setC(fn); setDirty(true); };
  const hasContent = Boolean(c.summary.en.trim() || c.summary.ar.trim() || c.duties.length);

  const doSave = () => save.mutateAsync({ id: jd._id, body: c }).then(() => setDirty(false));
  const doPublish = async () => {
    if (dirty) await doSave();
    await publish.mutateAsync(jd._id);
    onDone();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-medium">
          {t('versionN', 'jd', { n: jd.version })} <Badge tone="amber">{t('stateDraft', 'jd')}</Badge>
          <span className="text-xs font-normal text-slate-500">{dirty ? t('unsavedChanges', 'jd') : save.isSuccess ? t('saved', 'jd') : ''}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="danger" icon={<Trash2 className="size-4" />} loading={discard.isPending}
            onClick={() => discard.mutate(jd._id, { onSuccess: onDone })}>{t('discardDraft', 'jd')}</Button>
          <Button size="sm" loading={save.isPending} disabled={!dirty} onClick={() => doSave()}>{t('saveDraft', 'jd')}</Button>
          <Button size="sm" variant="primary" icon={<Send className="size-4" />} loading={publish.isPending} onClick={() => doPublish().catch(() => undefined)}>{t('publish', 'jd')}</Button>
        </div>
      </div>
      <p className="text-xs text-slate-500">{t('publishHint', 'jd')}</p>
      {err && <p role="alert" className="text-sm text-rose-600">{err.message}</p>}

      <PositionFacts companyId={companyId} positionId={jd.positionId} facts={facts} canEdit />

      <JdAiPanel companyId={companyId} jdId={jd._id} current={c} hasContent={hasContent}
        onFill={(content) => patch((p) => ({ ...content, layout: p.layout, customSections: p.customSections }))} />

      <JdContentFields c={c} patch={patch} />
    </div>
  );
}

const effectiveLayout = (c: JdContent): JdSection[] =>
  c.layout?.length ? c.layout : JD_BUILT_IN_SECTIONS.map((key) => ({ key, title: emptyBi() }));
const newKey = () => `c_${Math.random().toString(36).slice(2, 10)}`;

// The writable parts of a JD (also used by the company template editor).
// Sections can be renamed, moved, removed and added, like an offer's clauses.
export function JdContentFields({ c, patch }: { c: JdContent; patch: (fn: (prev: JdContent) => JdContent) => void }) {
  const { t, locale } = useLocale();
  const timeTotal = c.duties.reduce((n, d) => n + (Number(d.timeShare) || 0), 0);
  const layout = effectiveLayout(c);
  const shown = new Set(layout.map((s) => s.key));
  const removedBuiltIns = JD_BUILT_IN_SECTIONS.filter((k) => !shown.has(k));
  const custom = (key: string) => (c.customSections || []).find((s) => s.key === key);
  const setLayout = (fn: (l: JdSection[]) => JdSection[]) => patch((p) => ({ ...p, layout: fn(effectiveLayout(p)) }));
  const setCustom = (key: string, fn: (s: JdCustomSection) => JdCustomSection) =>
    patch((p) => ({ ...p, customSections: (p.customSections || []).map((s) => (s.key === key ? fn(s) : s)) }));
  const move = (i: number, by: number) => setLayout((l) => {
    const n = [...l];
    const j = i + by;
    if (j < 0 || j >= n.length) return l;
    [n[i], n[j]] = [n[j], n[i]];
    return n;
  });
  const remove = (key: string) =>
    patch((p) => ({
      ...p,
      layout: effectiveLayout(p).filter((s) => s.key !== key),
      customSections: (p.customSections || []).filter((s) => s.key !== key),
    }));
  const addCustom = (kind: 'text' | 'list') => {
    const key = newKey();
    patch((p) => ({
      ...p,
      customSections: [...(p.customSections || []), { key, kind, title: emptyBi(), text: emptyBi(), items: kind === 'list' ? [emptyBi()] : [] }],
      layout: [...effectiveLayout(p), { key, title: emptyBi() }],
    }));
  };
  const builtInLabel = (k: string) => t(k, 'jd');
  const pickBi = (v: Bi) => (locale === 'ar' ? v.ar || v.en : v.en || v.ar);

  const body = (s: JdSection) => {
    switch (s.key) {
      case 'summary':
        return <BiText id="jd-summary" label="" hint={t('summaryHint', 'jd')} value={c.summary} rows={3} onChange={(v) => patch((p) => ({ ...p, summary: v }))} />;
      case 'duties':
        return <DutiesEditor duties={c.duties} total={timeTotal} onChange={(duties) => patch((p) => ({ ...p, duties }))} />;
      case 'qualifications':
        return (
          <div className="space-y-3">
            {(['education', 'experience', 'skills', 'certifications'] as const).map((k) => (
              <LinesEditor key={k} label={t(k, 'jd')} items={c.qualifications[k]}
                onChange={(items) => patch((p) => ({ ...p, qualifications: { ...p.qualifications, [k]: items } }))} />
            ))}
          </div>
        );
      case 'competencies':
        return <LinesEditor label="" items={c.competencies} onChange={(competencies) => patch((p) => ({ ...p, competencies }))} />;
      case 'supervisory':
        return <BiText id="jd-supervisory" label="" value={c.supervisory} rows={2} onChange={(v) => patch((p) => ({ ...p, supervisory: v }))} />;
      case 'workingConditions':
        return <BiText id="jd-conditions" label="" value={c.workingConditions} rows={2} onChange={(v) => patch((p) => ({ ...p, workingConditions: v }))} />;
      case 'kpis':
        return <LinesEditor label="" items={c.kpis} onChange={(kpis) => patch((p) => ({ ...p, kpis }))} />;
      default: {
        const cs = custom(s.key);
        if (!cs) return null;
        return cs.kind === 'list'
          ? <LinesEditor label="" items={cs.items} onChange={(items) => setCustom(cs.key, (x) => ({ ...x, items }))} />
          : <BiText id={`jd-${cs.key}`} label="" value={cs.text} rows={3} onChange={(v) => setCustom(cs.key, (x) => ({ ...x, text: v }))} />;
      }
    }
  };

  return (
    <div className="space-y-4">
      {layout.map((s, i) => {
        const cs = custom(s.key);
        const defaultTitle = cs ? cs.title : null;
        return (
          <SectionFrame
            key={s.key}
            fallback={cs ? pickBi(cs.title) || t('newSection', 'jd') : builtInLabel(s.key)}
            title={cs ? defaultTitle! : s.title}
            isCustom={!!cs}
            first={i === 0}
            last={i === layout.length - 1}
            onRename={(title) => (cs ? setCustom(cs.key, (x) => ({ ...x, title })) : setLayout((l) => l.map((x) => (x.key === s.key ? { ...x, title } : x))))}
            onMove={(by) => move(i, by)}
            onRemove={() => remove(s.key)}
          >
            {body(s)}
          </SectionFrame>
        );
      })}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-slate-300 p-3 dark:border-slate-700">
        <span className="text-xs text-slate-500">{t('addSection', 'jd')}:</span>
        <Button size="sm" icon={<Plus className="size-4" />} onClick={() => addCustom('text')}>{t('sectionText', 'jd')}</Button>
        <Button size="sm" icon={<Plus className="size-4" />} onClick={() => addCustom('list')}>{t('sectionList', 'jd')}</Button>
        {removedBuiltIns.map((k) => (
          <Button key={k} size="sm" variant="ghost" icon={<Plus className="size-4" />} onClick={() => setLayout((l) => [...l, { key: k, title: emptyBi() }])}>{builtInLabel(k)}</Button>
        ))}
      </div>
    </div>
  );
}

// A section with its heading tools: rename (both languages), move, remove.
function SectionFrame({ fallback, title, isCustom, first, last, onRename, onMove, onRemove, children }: {
  fallback: string; title: Bi; isCustom: boolean; first: boolean; last: boolean;
  onRename: (b: Bi) => void; onMove: (by: number) => void; onRemove: () => void; children: React.ReactNode;
}) {
  const { t, locale } = useLocale();
  const [renaming, setRenaming] = useState(isCustom && !title.en && !title.ar);
  const shownTitle = (locale === 'ar' ? title.ar || title.en : title.en || title.ar) || fallback;
  return (
    <section className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {renaming ? (
          <div className="grid flex-1 gap-2 sm:grid-cols-2">
            <input aria-label={`${t('sectionTitle', 'jd')} (${t('english', 'jd')})`} dir="ltr" className={inputClass} value={title.en} placeholder={isCustom ? t('english', 'jd') : fallback} onChange={(e) => onRename({ ...title, en: e.target.value })} />
            <input aria-label={`${t('sectionTitle', 'jd')} (${t('arabic', 'jd')})`} dir="rtl" className={inputClass} value={title.ar} placeholder={isCustom ? t('arabic', 'jd') : fallback} onChange={(e) => onRename({ ...title, ar: e.target.value })} />
          </div>
        ) : (
          <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">{shownTitle}</h3>
        )}
        <div className="flex items-center gap-1">
          <IconButton label={renaming ? t('doneRenaming', 'jd') : t('renameSection', 'jd')} onClick={() => setRenaming((v) => !v)}><Pencil className="size-4" /></IconButton>
          <IconButton label={t('moveUp', 'jd')} disabled={first} onClick={() => onMove(-1)}><ArrowUp className="size-4" /></IconButton>
          <IconButton label={t('moveDown', 'jd')} disabled={last} onClick={() => onMove(1)}><ArrowDown className="size-4" /></IconButton>
          <IconButton label={t('removeSection', 'jd')} tone="danger" onClick={onRemove}><Trash2 className="size-4" /></IconButton>
        </div>
      </div>
      {children}
    </section>
  );
}

function BiText({ id, label, hint, value, rows, onChange }: { id: string; label: string; hint?: string; value: Bi; rows: number; onChange: (v: Bi) => void }) {
  const { t } = useLocale();
  return (
    <div className="space-y-1.5">
      {label && <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">{label}</div>}
      {hint && <p className="text-xs text-slate-500">{hint}</p>}
      <div className="grid gap-2 sm:grid-cols-2">
        <textarea id={`${id}-en`} aria-label={`${label} (${t('english', 'jd')})`} dir="ltr" rows={rows} className={textareaClass} value={value.en} onChange={(e) => onChange({ ...value, en: e.target.value })} placeholder={t('english', 'jd')} />
        <textarea id={`${id}-ar`} aria-label={`${label} (${t('arabic', 'jd')})`} dir="rtl" rows={rows} className={textareaClass} value={value.ar} onChange={(e) => onChange({ ...value, ar: e.target.value })} placeholder={t('arabic', 'jd')} />
      </div>
    </div>
  );
}

function LinesEditor({ label, items, onChange }: { label: string; items: Bi[]; onChange: (items: Bi[]) => void }) {
  const { t } = useLocale();
  const set = (i: number, v: Bi) => onChange(items.map((x, j) => (j === i ? v : x)));
  return (
    <div className="space-y-1.5">
      {label && <div className="text-sm font-medium text-slate-700 dark:text-slate-300">{label}</div>}
      {items.map((it, i) => (
        <div key={i} className="flex items-start gap-2">
          <input aria-label={`${label} ${i + 1} (${t('english', 'jd')})`} dir="ltr" className={inputClass} value={it.en} onChange={(e) => set(i, { ...it, en: e.target.value })} placeholder={t('english', 'jd')} />
          <input aria-label={`${label} ${i + 1} (${t('arabic', 'jd')})`} dir="rtl" className={inputClass} value={it.ar} onChange={(e) => set(i, { ...it, ar: e.target.value })} placeholder={t('arabic', 'jd')} />
          <IconButton label={t('removeLine', 'jd')} tone="danger" onClick={() => onChange(items.filter((_, j) => j !== i))}><X className="size-4" /></IconButton>
        </div>
      ))}
      <Button size="sm" icon={<Plus className="size-4" />} onClick={() => onChange([...items, emptyBi()])}>{t('addLine', 'jd')}</Button>
    </div>
  );
}

function DutiesEditor({ duties, total, onChange }: { duties: JdDuty[]; total: number; onChange: (d: JdDuty[]) => void }) {
  const { t } = useLocale();
  const set = (i: number, v: JdDuty) => onChange(duties.map((x, j) => (j === i ? v : x)));
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span />
        <span className={`text-xs ${total > 100 ? 'text-rose-600' : 'text-slate-500'}`} dir="ltr">{t('timeTotal', 'jd', { n: total })}</span>
      </div>
      <p className="text-xs text-slate-500">{t('dutiesHint', 'jd')}</p>
      {duties.map((d, i) => (
        <div key={i} className="grid items-start gap-2 rounded-lg border border-slate-200 p-2 sm:grid-cols-[1fr_1fr_5rem_7rem_auto] dark:border-slate-800">
          <textarea aria-label={`${t('duties', 'jd')} ${i + 1} (${t('english', 'jd')})`} dir="ltr" rows={2} className={textareaClass} value={d.en} onChange={(e) => set(i, { ...d, en: e.target.value })} placeholder={t('english', 'jd')} />
          <textarea aria-label={`${t('duties', 'jd')} ${i + 1} (${t('arabic', 'jd')})`} dir="rtl" rows={2} className={textareaClass} value={d.ar} onChange={(e) => set(i, { ...d, ar: e.target.value })} placeholder={t('arabic', 'jd')} />
          <input aria-label={t('timeShare', 'jd')} type="number" min={0} max={100} dir="ltr" className={inputClass} placeholder={t('timeShare', 'jd')}
            value={d.timeShare ?? ''} onChange={(e) => set(i, { ...d, timeShare: e.target.value === '' ? null : Math.max(0, Math.min(100, Number(e.target.value))) })} />
          <select aria-label={t('essential', 'jd')} className={selectClass} value={d.essential ? 'e' : 'm'} onChange={(e) => set(i, { ...d, essential: e.target.value === 'e' })}>
            <option value="e">{t('essential', 'jd')}</option>
            <option value="m">{t('marginal', 'jd')}</option>
          </select>
          <IconButton label={t('removeLine', 'jd')} tone="danger" onClick={() => onChange(duties.filter((_, j) => j !== i))}><X className="size-4" /></IconButton>
        </div>
      ))}
      <Button size="sm" icon={<Plus className="size-4" />} onClick={() => onChange([...duties, { en: '', ar: '', timeShare: null, essential: true }])}>{t('addLine', 'jd')}</Button>
    </div>
  );
}
