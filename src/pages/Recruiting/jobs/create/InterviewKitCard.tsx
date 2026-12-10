// Job builder: the interview kit. Stages (e.g. HR screen, technical), each
// with weighted questions (typed here or copied from the question library)
// and an optional pass mark. Starting an interview at a stage loads them.
import { useState } from 'react';
import { ChevronDown, ChevronUp, Layers, Plus, Trash2 } from 'lucide-react';
import { useLocale } from '../../../../context/LocaleContext';
import { Button, Card, CardToolbar, Field, SectionTitle, IconButton, inputClass, selectClass } from '../../../../components/ui/kit';
import { DefaultsLink } from './DetailsCards';
import { useQuestionPool } from '../../ApplicantPage/components/InterviewData/hooks/useQuestionPool';
import type { JobForm, KitStageForm, SetJobForm } from './types';

const emptyStage = (): KitStageForm => ({ name: '', passMark: '', questions: [] });

export function InterviewKitCard({ form, setForm }: { form: JobForm; setForm: SetJobForm }) {
  const { t } = useLocale();
  const { pool } = useQuestionPool(form.companyId);
  const library = pool.filter((g) => g.source !== 'job');
  const [draft, setDraft] = useState<Record<number, { text: string; score: string }>>({});

  const stages = form.interviewKits;
  const setStages = (next: KitStageForm[]) => setForm((prev) => ({ ...prev, interviewKits: next }));
  const patch = (i: number, p: Partial<KitStageForm>) => setStages(stages.map((s, j) => (j === i ? { ...s, ...p } : s)));
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= stages.length) return;
    const next = [...stages];
    [next[i], next[j]] = [next[j], next[i]];
    setStages(next);
  };

  return (
    <Card>
      <CardToolbar>
        <SectionTitle icon={<Layers className="size-4" />}>{t('kitTitle', 'jobs')}</SectionTitle>
        <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setStages([...stages, emptyStage()])}>
          {t('kitAddStage', 'jobs')}
        </Button>
      </CardToolbar>
      <div className="space-y-4 p-4">
        <p className="text-sm text-slate-500 dark:text-slate-400">{t('kitHint', 'jobs')}</p>
        {/* The job's pass mark: what the applicant page compares the interview score with. */}
        <div className="max-w-md">
          <Field
            label={t('createPassMark', 'jobs')}
            htmlFor="cj-pass-mark"
            hint={
              <>
                {t('createPassMarkHint', 'jobs')} <DefaultsLink companyId={form.companyId} />
              </>
            }
            optional
          >
            <div className="relative" dir="ltr">
              <input
                id="cj-pass-mark"
                type="number"
                min="0"
                max="100"
                value={form.interviewPassMark}
                onChange={(e) => setForm((prev) => ({ ...prev, interviewPassMark: e.target.value }))}
                placeholder="70"
                className={`${inputClass} pe-8 tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`}
              />
              <span className="pointer-events-none absolute inset-y-0 end-3 flex items-center text-sm text-slate-400">%</span>
            </div>
          </Field>
          {form.interviewPassMark === '' && (
            <p className="mt-1.5 text-xs text-amber-700 dark:text-amber-400">{t('createPassMarkEmpty', 'jobs')}</p>
          )}
        </div>
        {stages.map((st, i) => {
          const total = st.questions.reduce((sum, q) => sum + (Number(q.score) || 0), 0);
          const d = draft[i] ?? { text: '', score: '10' };
          return (
            <div key={i} className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-slate-400">{i + 1}</span>
                <input
                  value={st.name}
                  onChange={(e) => patch(i, { name: e.target.value })}
                  placeholder={t('kitStageName', 'jobs')}
                  aria-label={t('kitStageName', 'jobs')}
                  className={`${inputClass} min-w-0 flex-1`}
                />
                <div className="relative w-28" dir="ltr">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={st.passMark}
                    onChange={(e) => patch(i, { passMark: e.target.value })}
                    placeholder={t('kitPassMark', 'jobs')}
                    aria-label={t('kitPassMark', 'jobs')}
                    title={t('kitPassMarkHint', 'jobs')}
                    className={`${inputClass} pe-7 tabular-nums`}
                  />
                  <span className="pointer-events-none absolute inset-y-0 end-2.5 flex items-center text-sm text-slate-400">%</span>
                </div>
                <IconButton label={t('kitMoveUp', 'jobs')} onClick={() => move(i, -1)}>
                  <ChevronUp className="size-4" />
                </IconButton>
                <IconButton label={t('kitMoveDown', 'jobs')} onClick={() => move(i, 1)}>
                  <ChevronDown className="size-4" />
                </IconButton>
                <IconButton tone="danger" label={t('kitRemoveStage', 'jobs')} onClick={() => setStages(stages.filter((_, j) => j !== i))}>
                  <Trash2 className="size-4" />
                </IconButton>
              </div>

              {st.questions.length > 0 && (
                <ul className="divide-y divide-slate-100 rounded-lg border border-slate-100 dark:divide-slate-800 dark:border-slate-800">
                  {st.questions.map((q, qi) => (
                    <li key={qi} className="flex items-center gap-2 px-3 py-2 text-sm">
                      <span className="min-w-0 flex-1 text-slate-800 dark:text-slate-200" dir="auto">
                        {q.question}
                      </span>
                      <input
                        type="number"
                        min="0"
                        value={q.score}
                        onChange={(e) =>
                          patch(i, { questions: st.questions.map((x, k) => (k === qi ? { ...x, score: Number(e.target.value) || 0 } : x)) })
                        }
                        aria-label={t('kitWeight', 'jobs')}
                        title={t('kitWeight', 'jobs')}
                        className={`${inputClass} !w-20 shrink-0 tabular-nums`}
                        dir="ltr"
                      />
                      <IconButton tone="danger" label={t('kitRemoveQuestion', 'jobs')} onClick={() => patch(i, { questions: st.questions.filter((_, k) => k !== qi) })}>
                        <Trash2 className="size-4" />
                      </IconButton>
                    </li>
                  ))}
                  <li className="px-3 py-1.5 text-end text-xs text-slate-500">{t('kitTotal', 'jobs', { total })}</li>
                </ul>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <input
                  value={d.text}
                  onChange={(e) => setDraft({ ...draft, [i]: { ...d, text: e.target.value } })}
                  placeholder={t('kitNewQuestion', 'jobs')}
                  aria-label={t('kitNewQuestion', 'jobs')}
                  className={`${inputClass} min-w-0 flex-1`}
                />
                <input
                  type="number"
                  min="0"
                  value={d.score}
                  onChange={(e) => setDraft({ ...draft, [i]: { ...d, score: e.target.value } })}
                  aria-label={t('kitWeight', 'jobs')}
                  className={`${inputClass} !w-20 shrink-0 tabular-nums`}
                  dir="ltr"
                />
                <Button
                  size="sm"
                  disabled={!d.text.trim()}
                  onClick={() => {
                    patch(i, { questions: [...st.questions, { question: d.text.trim(), score: Number(d.score) || 0, answerType: 'text' }] });
                    setDraft({ ...draft, [i]: { text: '', score: d.score } });
                  }}
                >
                  {t('kitAddQuestion', 'jobs')}
                </Button>
                {library.length > 0 && (
                  <select
                    value=""
                    onChange={(e) => {
                      const g = library.find((x) => x.key === e.target.value);
                      if (!g) return;
                      patch(i, {
                        name: st.name || g.name,
                        questions: [
                          ...st.questions,
                          ...g.questions.map((q) => ({
                            question: q.question,
                            score: q.score,
                            answerType: q.answerType,
                            tags: q.tags,
                            choices: q.choices.map((c) => ({ text: c.label, score: c.score })),
                          })),
                        ],
                      });
                    }}
                    aria-label={t('kitFromLibrary', 'jobs')}
                    className={`${selectClass} !w-auto`}
                  >
                    <option value="">{t('kitFromLibrary', 'jobs')}</option>
                    {library.map((g) => (
                      <option key={g.key} value={g.key}>
                        {g.name} ({g.questions.length})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
