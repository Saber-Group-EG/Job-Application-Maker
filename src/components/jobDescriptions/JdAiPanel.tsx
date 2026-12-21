// "Fill with AI" for a Job Description draft (AI feature jdWriter). The AI's
// version goes into the editor as unsaved changes; HR reviews, then saves.
import { useState } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import Swal from '../../utils/swal';
import { useLocale } from '../../context/LocaleContext';
import { useJdAiDraft, useJdTemplateAiDraft } from '../../hooks/queries/useJobDescriptions';
import { Button, Field, textareaClass } from '../../pages/promos/components/PromoUI';
import type { Bi, JdContent } from '../../types/hr';

export default function JdAiPanel({ companyId, jdId, template, current, hasContent, onFill }: {
  companyId: string;
  /** A position's draft, or (no jdId) a company template described by its name. */
  jdId?: string;
  template?: { title: Bi; department?: string };
  current: JdContent;
  hasContent: boolean;
  onFill: (content: JdContent) => void;
}) {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState('');
  const [done, setDone] = useState(false);
  const draftAi = useJdAiDraft(companyId);
  const tplAi = useJdTemplateAiDraft(companyId);
  const ai = jdId ? draftAi : tplAi;

  const run = async () => {
    if (hasContent) {
      const answer = await Swal.fire({
        text: t('aiReplaceConfirm', 'jd'),
        icon: 'question',
        showCancelButton: true,
        confirmButtonText: t('aiGenerate', 'jd'),
        cancelButtonText: t('cancel', 'jd'),
      });
      if (!answer.isConfirmed) return;
    }
    setDone(false);
    const onSuccess = (content: JdContent) => { onFill(content); setDone(true); setOpen(false); };
    if (jdId) draftAi.mutate({ id: jdId, notes, current: hasContent ? current : null }, { onSuccess });
    else tplAi.mutate({ title: template?.title || { en: '', ar: '' }, department: template?.department, notes, current: hasContent ? current : null }, { onSuccess });
  };

  if (!open) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" icon={<Sparkles className="size-4" />} onClick={() => setOpen(true)}>{t('aiFill', 'jd')}</Button>
        {done && <span role="status" className="text-xs text-emerald-600 dark:text-emerald-400">{t('aiDone', 'jd')}</span>}
      </div>
    );
  }

  return (
    <section className="space-y-3 rounded-xl border border-brand-200 bg-brand-50/50 p-3 dark:border-brand-500/30 dark:bg-brand-500/5">
      <div className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-200">
        <Sparkles className="size-4 text-brand-500" /> {t('aiFillTitle', 'jd')}
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400">{jdId ? t('aiFillHint', 'jd') : t('aiTplHint', 'jd')}</p>
      <Field label={t('aiNotes', 'jd')} htmlFor="jd-ai-notes">
        <textarea id="jd-ai-notes" rows={2} maxLength={1500} className={textareaClass} value={notes}
          placeholder={t('aiNotesPlaceholder', 'jd')} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      {ai.error && <p role="alert" className="text-xs text-rose-600">{ai.error.message}</p>}
      <div className="flex justify-end gap-2">
        <Button size="sm" onClick={() => setOpen(false)} disabled={ai.isPending}>{t('cancel', 'jd')}</Button>
        <Button size="sm" variant="primary" onClick={() => run()} disabled={ai.isPending}
          icon={ai.isPending ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}>
          {t('aiGenerate', 'jd')}
        </Button>
      </div>
    </section>
  );
}
