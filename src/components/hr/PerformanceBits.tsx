// Performance pieces shared by HR, reviewers and employees: the review
// dialog (answer your side; see the other side once shared; HR calibrates)
// and the goals list.
import { useEffect, useState } from 'react';
import { Loader2, MessageSquare, Plus, Target, Trash2, Users } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { useCalibrate, useCreateGoal, useGoals, usePeerRequests, useReview, useSaveAnswers, useSavePeerFeedback, useSetPeers, useUpdateGoal } from '../../hooks/queries/usePerformance';
import { useEmployees } from '../../hooks/queries/useEmployees';
import { formatDay } from '../../utils/hrFormat';
import { Badge, Button, Card, Dialog, EmptyState, ErrorState, Field, IconButton, SkeletonRows, inputClass, textareaClass } from '../../pages/promos/components/PromoUI';
import type { Goal, PeerRequest, Review, ReviewAnswer } from '../../types/hr';

const pick = (b: { en?: string; ar?: string } | undefined, locale: string) => (b ? (locale === 'ar' ? b.ar || b.en : b.en || b.ar) || '' : '');

export function ReviewDialog({ companyId, id, onClose }: { companyId: string; id: string; onClose: () => void }) {
  const { t, locale } = useLocale();
  const q = useReview(companyId, id);
  const r = q.data;
  return (
    <Dialog open onClose={onClose} size="xl" title={r ? `${pick(r.employee ? { en: r.employee.fullName, ar: r.employee.fullNameAr } : undefined, locale)} · ${r.cycleName || ''}` : t('review', 'hr')}>
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : !r ? <table className="w-full"><tbody><SkeletonRows rows={5} cols={2} /></tbody></table> : <ReviewForm companyId={companyId} review={r} onDone={onClose} />}
    </Dialog>
  );
}

function ReviewForm({ companyId, review: r, onDone }: { companyId: string; review: Review; onDone: () => void }) {
  const { t, locale } = useLocale();
  const save = useSaveAnswers(companyId);
  const calibrate = useCalibrate(companyId);
  const mine = r.role === 'employee' ? r.selfAnswers : r.role === 'manager' ? r.managerAnswers : [];
  const submitted = r.role === 'employee' ? !!r.selfSubmittedAt : r.role === 'manager' ? !!r.managerSubmittedAt : true;
  const editable = r.role !== 'hr' && !submitted && r.cycleStatus === 'active';
  const [answers, setAnswers] = useState<Record<string, ReviewAnswer>>(() => Object.fromEntries(mine.map((a) => [a.questionId, a])));
  const [cal, setCal] = useState(r.calibratedScore != null ? String(r.calibratedScore) : '');
  const [calNote, setCalNote] = useState(r.calibrationNote || '');
  const other = r.role === 'employee' ? r.managerAnswers : r.role === 'manager' ? r.selfAnswers : null;
  const otherBy = (qid: string) => (other || []).find((a) => a.questionId === qid);
  const hrSelf = (qid: string) => r.selfAnswers.find((a) => a.questionId === qid);
  const hrMgr = (qid: string) => r.managerAnswers.find((a) => a.questionId === qid);
  const set = (qid: string, patch: Partial<ReviewAnswer>) => setAnswers((a) => ({ ...a, [qid]: { questionId: qid, rating: a[qid]?.rating ?? null, text: a[qid]?.text ?? '', ...patch } }));
  const list = Object.values(answers);
  const max = r.template.scaleMax || 5;
  const hidden = r.cycleStatus === 'active' && r.role !== 'hr';
  const peer = r.peerFeedback?.summary;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2 text-xs">
        <Badge tone={r.selfSubmittedAt ? 'green' : 'slate'}>{r.selfSubmittedAt ? t('selfDone', 'hr') : t('selfPending', 'hr')}</Badge>
        <Badge tone={r.managerSubmittedAt ? 'green' : 'slate'}>{r.managerSubmittedAt ? t('managerDone', 'hr') : t('managerPending', 'hr')}</Badge>
        {hidden && <span className="text-slate-500">{t('hiddenUntilShared', 'hr')}</span>}
        {peer && peer.asked > 0 && (
          <Badge tone={peer.shown ? 'blue' : 'slate'}>{t('peerProgress', 'hr', { done: peer.submitted, total: peer.asked })}</Badge>
        )}
        {peer && peer.asked > 0 && !peer.shown && <span className="text-slate-500">{t('peerHiddenUntilTwo', 'hr')}</span>}
      </div>
      {r.role === 'hr' && <PeersEditor companyId={companyId} review={r} />}
      {(save.error || calibrate.error) && <p role="alert" className="text-sm text-rose-600">{save.error?.message || calibrate.error?.message}</p>}
      {r.template.sections.map((sec, si) => (
        <section key={sec._id || si} className="space-y-3">
          <h3 className="text-sm font-semibold">{pick(sec.title, locale)}</h3>
          {sec.questions.map((qq) => {
            const qid = qq._id!;
            const a = answers[qid];
            const o = otherBy(qid);
            return (
              <div key={qid} className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                <div className="text-sm">{pick(qq.text, locale)}{qq.type === 'rating' && qq.weight !== 1 && <span className="ms-2 text-xs text-slate-400">×{qq.weight}</span>}</div>
                {r.role !== 'hr' && (
                  <div className="mt-2 space-y-2">
                    {qq.type === 'rating' && (
                      <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={pick(qq.text, locale)}>
                        {Array.from({ length: max }, (_, i) => i + 1).map((n) => (
                          <button key={n} type="button" role="radio" aria-checked={a?.rating === n} disabled={!editable}
                            onClick={() => set(qid, { rating: n })}
                            className={`size-9 rounded-lg border text-sm ${a?.rating === n ? 'border-brand-500 bg-brand-500 text-white' : 'border-slate-300 dark:border-slate-700'} disabled:opacity-60`}>
                            {n}
                          </button>
                        ))}
                      </div>
                    )}
                    <textarea aria-label={t('comment', 'hr')} className={textareaClass} disabled={!editable} placeholder={t('comment', 'hr')} value={a?.text || ''} onChange={(e) => set(qid, { text: e.target.value })} />
                  </div>
                )}
                {r.role !== 'hr' && o && (o.rating != null || o.text) && (
                  <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {r.role === 'employee' ? t('managerSaid', 'hr') : t('employeeSaid', 'hr')}: {o.rating != null ? `${o.rating}/${max}` : ''} {o.text}
                  </p>
                )}
                {peer?.shown && peer.questions[qid] && (peer.questions[qid].average != null || peer.questions[qid].comments.length > 0) && (
                  <div className="mt-2 rounded-lg bg-violet-50 px-3 py-2 text-xs text-violet-900 dark:bg-violet-500/10 dark:text-violet-200">
                    <span className="font-medium">{t('peersSaid', 'hr', { n: peer.submitted })}</span>
                    {peer.questions[qid].average != null && <>: <span dir="ltr">{peer.questions[qid].average}/{max}</span></>}
                    {peer.questions[qid].comments.length > 0 && (
                      <ul className="mt-1 list-disc space-y-0.5 ps-4">{peer.questions[qid].comments.map((c, i) => <li key={i}>{c}</li>)}</ul>
                    )}
                  </div>
                )}
                {r.role === 'hr' && (
                  <div className="mt-2 grid gap-2 text-xs sm:grid-cols-2">
                    <p className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800">{t('selfReview', 'hr')}: {hrSelf(qid)?.rating != null ? `${hrSelf(qid)!.rating}/${max}` : '—'} {hrSelf(qid)?.text}</p>
                    <p className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800">{t('managerReview', 'hr')}: {hrMgr(qid)?.rating != null ? `${hrMgr(qid)!.rating}/${max}` : '—'} {hrMgr(qid)?.text}</p>
                  </div>
                )}
              </div>
            );
          })}
        </section>
      ))}
      <div className="flex flex-wrap gap-4 rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800">
        <span>{t('selfScore', 'hr')}: <b dir="ltr">{r.selfScore ?? '—'}</b></span>
        <span>{t('managerScore', 'hr')}: <b dir="ltr">{r.score ?? '—'}</b></span>
        {peer?.shown && peer.score != null && <span>{t('peerScore', 'hr')}: <b dir="ltr">{peer.score}</b></span>}
        {r.calibratedScore != null && <span>{t('finalScore', 'hr')}: <b dir="ltr">{r.calibratedScore}</b></span>}
      </div>
      {editable && (
        <div className="flex justify-end gap-2">
          <Button loading={save.isPending} onClick={() => save.mutate({ id: r._id, answers: list, submit: false })}>{t('saveDraft', 'hr')}</Button>
          <Button variant="primary" loading={save.isPending} onClick={() => save.mutate({ id: r._id, answers: list, submit: true }, { onSuccess: onDone })}>{t('submitReview', 'hr')}</Button>
        </div>
      )}
      {r.role === 'hr' && r.cycleStatus !== 'closed' && (
        <div className="grid gap-3 sm:grid-cols-[10rem_1fr_auto] sm:items-end">
          <Field label={t('finalScore', 'hr')} htmlFor="cal-score" hint={t('calibrationHint', 'hr')}><input id="cal-score" type="number" step="0.1" min={1} max={max} dir="ltr" className={inputClass} value={cal} onChange={(e) => setCal(e.target.value)} /></Field>
          <Field label={t('note', 'hr')} htmlFor="cal-note" optional><input id="cal-note" className={inputClass} value={calNote} onChange={(e) => setCalNote(e.target.value)} /></Field>
          <Button variant="primary" loading={calibrate.isPending} onClick={() => calibrate.mutate({ id: r._id, score: cal === '' ? null : Number(cal), note: calNote })}>{t('save', 'hr')}</Button>
        </div>
      )}
    </div>
  );
}

// HR: who gives 360 feedback on this review (3 to 5 colleagues works best).
function PeersEditor({ companyId, review: r }: { companyId: string; review: Review }) {
  const { t, locale } = useLocale();
  const peers = r.peerFeedback?.peers || [];
  const [editing, setEditing] = useState(false);
  const [chosen, setChosen] = useState<string[]>(peers.map((p) => p.peerEmployeeId));
  const [adding, setAdding] = useState('');
  const { data: people } = useEmployees(editing ? companyId : null, { limit: 200, status: 'active,on_leave' });
  const setPeers = useSetPeers(companyId);
  const open = r.cycleStatus === 'draft' || r.cycleStatus === 'active';
  const name = (p: { fullName: string; fullNameAr: string } | null | undefined) => (p ? (locale === 'ar' ? p.fullNameAr || p.fullName : p.fullName) : '—');
  const nameById = Object.fromEntries((people?.data || []).map((p) => [p._id, name(p)]));
  peers.forEach((p) => { nameById[p.peerEmployeeId] ||= name(p.peer); });
  const submittedIds = new Set(peers.filter((p) => p.submitted).map((p) => p.peerEmployeeId));
  return (
    <section className="space-y-2 rounded-xl border border-violet-200 p-3 dark:border-violet-500/30">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold"><Users className="size-4 text-violet-500" />{t('peerFeedback', 'hr')}</h3>
        {open && !editing && <Button size="sm" onClick={() => { setChosen(peers.map((p) => p.peerEmployeeId)); setEditing(true); }}>{t('choosePeers', 'hr')}</Button>}
      </div>
      <p className="text-xs text-slate-500">{t('peerFeedbackHint', 'hr')}</p>
      {!editing ? (
        peers.length ? (
          <ul className="flex flex-wrap gap-2 text-xs">
            {peers.map((p) => (
              <li key={p._id} className="rounded-full bg-slate-100 px-2 py-0.5 dark:bg-slate-800">
                {name(p.peer)} · {p.submitted ? t('peerAnswered', 'hr') : p.noLogin ? t('peerNoLogin', 'hr') : t('peerWaiting', 'hr')}
              </li>
            ))}
          </ul>
        ) : <p className="text-xs text-slate-500">{t('noPeersYet', 'hr')}</p>
      ) : (
        <div className="space-y-2">
          <ul className="flex flex-wrap gap-2 text-xs">
            {chosen.map((id) => (
              <li key={id} className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 text-violet-800 dark:bg-violet-500/10 dark:text-violet-200">
                {nameById[id] || '…'}
                {!submittedIds.has(id) && <button type="button" aria-label={t('delete', 'hr')} className="text-violet-500 hover:text-rose-600" onClick={() => setChosen((c) => c.filter((x) => x !== id))}>×</button>}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-2">
            <select aria-label={t('addPeer', 'hr')} className={`${inputClass} !w-64`} value={adding} onChange={(e) => setAdding(e.target.value)}>
              <option value="">{t('addPeer', 'hr')}</option>
              {(people?.data || []).filter((p) => p._id !== r.employeeId && !chosen.includes(p._id)).map((p) => <option key={p._id} value={p._id}>{name(p)}</option>)}
            </select>
            <Button size="sm" disabled={!adding || chosen.length >= 8} onClick={() => { setChosen((c) => [...c, adding]); setAdding(''); }}>{t('add', 'hr')}</Button>
            <span className={`text-xs ${chosen.length >= 3 && chosen.length <= 5 ? 'text-slate-500' : 'text-amber-700'}`}>{t('peerCountHint', 'hr', { n: chosen.length })}</span>
          </div>
          {setPeers.error && <p role="alert" className="text-xs text-rose-600">{setPeers.error.message}</p>}
          <div className="flex justify-end gap-2">
            <Button size="sm" onClick={() => setEditing(false)}>{t('cancel', 'hr')}</Button>
            <Button size="sm" variant="primary" loading={setPeers.isPending} onClick={() => setPeers.mutate({ id: r._id, peerEmployeeIds: chosen }, { onSuccess: () => setEditing(false) })}>{t('save', 'hr')}</Button>
          </div>
        </div>
      )}
    </section>
  );
}

// Feedback the signed-in user was asked to give on colleagues (360).
export function PeerRequestsList({ companyId }: { companyId: string }) {
  const { t, locale } = useLocale();
  const q = usePeerRequests(companyId);
  const [open, setOpen] = useState<PeerRequest | null>(null);
  const rows = q.data || [];
  if (!rows.length) return null;
  return (
    <Card className="space-y-2 p-4">
      <h3 className="flex items-center gap-2 text-sm font-semibold"><MessageSquare className="size-4 text-violet-500" />{t('peerRequests', 'hr')}</h3>
      <p className="text-xs text-slate-500">{t('peerRequestsHint', 'hr')}</p>
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {rows.map((f) => (
          <li key={f._id} className="flex items-center justify-between gap-3 py-2 text-sm">
            <span>{f.employee ? (locale === 'ar' ? f.employee.fullNameAr || f.employee.fullName : f.employee.fullName) : '—'} <span className="text-xs text-slate-500">· {f.cycleName}</span></span>
            {f.submittedAt ? <Badge tone="green">{t('peerAnswered', 'hr')}</Badge> : f.cycleStatus === 'active' ? <Button size="sm" variant="primary" onClick={() => setOpen(f)}>{t('giveFeedback', 'hr')}</Button> : <Badge tone="slate">{t('peerClosed', 'hr')}</Badge>}
          </li>
        ))}
      </ul>
      {open && <PeerFeedbackDialog companyId={companyId} request={open} onClose={() => setOpen(null)} />}
    </Card>
  );
}

function PeerFeedbackDialog({ companyId, request: f, onClose }: { companyId: string; request: PeerRequest; onClose: () => void }) {
  const { t, locale } = useLocale();
  const save = useSavePeerFeedback(companyId);
  const [answers, setAnswers] = useState<Record<string, ReviewAnswer>>(() => Object.fromEntries(f.answers.map((a) => [a.questionId, a])));
  const set = (qid: string, patch: Partial<ReviewAnswer>) => setAnswers((a) => ({ ...a, [qid]: { questionId: qid, rating: a[qid]?.rating ?? null, text: a[qid]?.text ?? '', ...patch } }));
  const max = f.template?.scaleMax || 5;
  const list = Object.values(answers);
  return (
    <Dialog open size="lg" onClose={onClose} title={`${t('giveFeedback', 'hr')} · ${f.employee ? (locale === 'ar' ? f.employee.fullNameAr || f.employee.fullName : f.employee.fullName) : ''}`} description={t('peerAnonymousNote', 'hr')}
      footer={<>
        <Button onClick={onClose}>{t('cancel', 'hr')}</Button>
        <Button loading={save.isPending} onClick={() => save.mutate({ id: f._id, answers: list, submit: false })}>{t('saveDraft', 'hr')}</Button>
        <Button variant="primary" loading={save.isPending} onClick={() => save.mutate({ id: f._id, answers: list, submit: true }, { onSuccess: onClose })}>{t('submitReview', 'hr')}</Button>
      </>}>
      <div className="space-y-4">
        {save.error && <p role="alert" className="text-sm text-rose-600">{save.error.message}</p>}
        {(f.template?.sections || []).map((sec, si) => (
          <section key={sec._id || si} className="space-y-3">
            <h3 className="text-sm font-semibold">{pick(sec.title, locale)}</h3>
            {sec.questions.map((qq) => {
              const qid = qq._id!;
              const a = answers[qid];
              return (
                <div key={qid} className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                  <div className="text-sm">{pick(qq.text, locale)}</div>
                  {qq.type === 'rating' && (
                    <div className="mt-2 flex flex-wrap gap-1" role="radiogroup" aria-label={pick(qq.text, locale)}>
                      {Array.from({ length: max }, (_, i) => i + 1).map((n) => (
                        <button key={n} type="button" role="radio" aria-checked={a?.rating === n} onClick={() => set(qid, { rating: n })}
                          className={`size-9 rounded-lg border text-sm ${a?.rating === n ? 'border-brand-500 bg-brand-500 text-white' : 'border-slate-300 dark:border-slate-700'}`}>{n}</button>
                      ))}
                    </div>
                  )}
                  <textarea aria-label={t('comment', 'hr')} className={`${textareaClass} mt-2`} placeholder={t('comment', 'hr')} value={a?.text || ''} onChange={(e) => set(qid, { text: e.target.value })} />
                </div>
              );
            })}
          </section>
        ))}
      </div>
    </Dialog>
  );
}

export function GoalsList({ companyId, employeeId, canManage }: { companyId: string; employeeId: string; canManage: boolean }) {
  const { t } = useLocale();
  const q = useGoals(companyId, employeeId);
  const create = useCreateGoal(companyId);
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ title: '', weight: '', dueDate: '' });
  // Weights are percentages: the goals that count share 100%.
  const used = (q.data || []).filter((g) => g.status !== 'dropped').reduce((sum, g) => sum + (Number(g.weight) || 0), 0);
  const left = Math.max(0, 100 - used);
  const newWeight = f.weight === '' ? Math.min(1, left) : Number(f.weight);
  const weightTooBig = newWeight > left;
  return (
    <Card>
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
        <div>
          <h3 className="text-sm font-semibold">{t('goals', 'hr')}</h3>
          {!!q.data?.length && <p className={`text-xs ${used > 100 ? 'text-rose-600' : 'text-slate-500'}`}>{t('goalWeightsUsed', 'hr', { n: used })}</p>}
        </div>
        <Button size="sm" variant="primary" icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>{t('addGoal', 'hr')}</Button>
      </div>
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : q.isLoading ? <table className="w-full"><tbody><SkeletonRows rows={3} cols={3} /></tbody></table> : !q.data?.length ? <EmptyState icon={<Target className="size-6" />} title={t('noGoals', 'hr')} /> : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {q.data.map((g) => <GoalRow key={g._id} goal={g} canManage={canManage} companyId={companyId} employeeId={employeeId} />)}
        </ul>
      )}
      {adding && (
        <Dialog open onClose={() => { setAdding(false); create.reset(); }} size="sm" title={t('addGoal', 'hr')}
          footer={<><Button onClick={() => { setAdding(false); create.reset(); }}>{t('cancel', 'hr')}</Button><Button variant="primary" disabled={f.title.trim().length < 2 || weightTooBig || newWeight < 0} loading={create.isPending} onClick={() => create.mutate({ employeeId, title: f.title.trim(), weight: newWeight, dueDate: f.dueDate || null }, { onSuccess: () => { setAdding(false); setF({ title: '', weight: '', dueDate: '' }); } })}>{t('save', 'hr')}</Button></>}>
          <div className="space-y-4">
            {create.error && <p role="alert" className="text-sm text-rose-600">{create.error.message}</p>}
            <Field label={t('goalTitle', 'hr')} htmlFor="g-title"><input id="g-title" className={inputClass} value={f.title} onChange={(e) => setF((s) => ({ ...s, title: e.target.value }))} /></Field>
            <Field label={t('weightPercent', 'hr')} htmlFor="g-weight" optional hint={weightTooBig ? undefined : t('goalWeightLeft', 'hr', { n: left })}>
              <input id="g-weight" type="number" min={0} max={left} dir="ltr" placeholder={String(Math.min(1, left))} className={inputClass} value={f.weight} onChange={(e) => setF((s) => ({ ...s, weight: e.target.value }))} aria-invalid={weightTooBig} />
              {weightTooBig && <p role="alert" className="mt-1 text-xs text-rose-600">{t('goalWeightTooBig', 'hr', { n: left })}</p>}
            </Field>
            <Field label={t('dueDate', 'hr')} htmlFor="g-due" optional><input id="g-due" type="date" className={inputClass} value={f.dueDate} onChange={(e) => setF((s) => ({ ...s, dueDate: e.target.value }))} /></Field>
          </div>
        </Dialog>
      )}
    </Card>
  );
}

// One goal. The slider moves under the finger and saves once it is let go;
// "Done" and delete change the row at once and roll back if the save fails.
function GoalRow({ goal: g, canManage, companyId, employeeId }: { goal: Goal; canManage: boolean; companyId: string; employeeId: string }) {
  const { t, locale } = useLocale();
  const update = useUpdateGoal(companyId, employeeId);
  const [progress, setProgress] = useState(g.progress);
  const [dragging, setDragging] = useState(false);
  useEffect(() => { if (!dragging) setProgress(g.progress); }, [g.progress, dragging]);
  const saveProgress = () => {
    setDragging(false);
    if (progress !== g.progress) update.mutate({ id: g._id, body: { progress } });
  };
  const busy = update.isPending;
  return (
    <li className={`flex flex-wrap items-center gap-3 p-4 text-sm transition-opacity ${busy ? 'opacity-70' : ''}`} aria-busy={busy}>
      <div className="min-w-0 flex-1">
        <div className={`font-medium ${g.status !== 'open' ? 'text-slate-500 line-through' : ''}`}>{g.title}</div>
        <div className="text-xs text-slate-500">{[t('weightPctN', 'hr', { n: g.weight }), g.dueDate ? t('dueOn', 'hr', { date: formatDay(g.dueDate, locale) }) : null].filter(Boolean).join(' · ')}</div>
        {update.error && <p role="alert" className="mt-1 text-xs text-rose-600">{update.error.message}</p>}
      </div>
      <label className="flex items-center gap-2 text-xs">
        <span className="sr-only">{t('progress', 'hr')}</span>
        <input
          type="range" min={0} max={100} step={5} value={progress} className="w-32"
          onChange={(e) => { setDragging(true); setProgress(Number(e.target.value)); }}
          onPointerUp={saveProgress} onKeyUp={saveProgress} onBlur={() => dragging && saveProgress()}
        />
        <span dir="ltr" className="w-9 text-end">{progress}%</span>
        {busy && <Loader2 className="size-3.5 animate-spin text-slate-400" aria-label={t('saving', 'hr')} />}
      </label>
      {g.status === 'open' && <Button size="sm" variant="ghost" loading={busy && update.variables?.body.status === 'done'} disabled={busy} onClick={() => update.mutate({ id: g._id, body: { status: 'done', progress: 100 } })}>{t('markDone', 'hr')}</Button>}
      {canManage && <IconButton label={t('delete', 'hr')} tone="danger" disabled={busy} onClick={() => update.mutate({ id: g._id, body: { deleted: true } })}><Trash2 className="size-4" /></IconButton>}
    </li>
  );
}
