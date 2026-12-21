// The "Job description" tab of the job page. A job ad recruits for an HR
// position; the position owns the versioned Job Description. This tab links the
// job to its position and shows that position's current JD. Nothing is copied
// onto the job, so every ad for the position shows the same, latest version.
import { useState } from 'react';
import { BookOpenText, Briefcase, Loader2, PenLine, Plus } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../../../context/AuthContext';
import { useLocale } from '../../../../context/LocaleContext';
import { Button, Card, CardToolbar, EmptyState, Field, SectionTitle, inputClass, selectClass } from '../../../../components/ui/kit';
import { useSavePosition } from '../../../../hooks/queries/useOrgStructure';
import JdView from '../../../../components/jobDescriptions/JdView';
import JdPdfButton from '../../../../components/jobDescriptions/JdPdfButton';
import JobDescriptionDialog from '../../../../components/jobDescriptions/JobDescriptionDialog';
import { jdKeys, useOfferJobDescription, useOfferPositions } from '../../../../hooks/queries/useJobDescriptions';
import type { OfferPosition } from '../../../../services/jobOffersService';
import type { Bi } from '../../../../types/hr';

const biText = (v: Bi | undefined, lang: 'en' | 'ar') => (lang === 'ar' && v?.ar) || v?.en || v?.ar || '';

export default function JobDescriptionTab({
  companyId,
  departmentId,
  positionId,
  onPositionChange,
  jobTitle,
  openPositions,
}: {
  companyId: string;
  departmentId: string;
  positionId: string;
  onPositionChange: (position: OfferPosition | null) => void;
  /** The job ad's title, used to prefill a new position. */
  jobTitle: Bi;
  openPositions: number;
}) {
  const { t, locale } = useLocale();
  const lang: 'en' | 'ar' = locale === 'ar' ? 'ar' : 'en';
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('Employee Management', 'write');
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const canCreatePosition = hasPermission('Employee Management', 'create');
  const [creating, setCreating] = useState(false);

  const { data: positions = [], isLoading } = useOfferPositions(companyId || null);
  // Positions of the job's department first; others stay pickable (a job can
  // sit in a different department from the HR position).
  const inDept = positions.filter((p) => departmentId && p.departmentId === departmentId);
  const others = positions.filter((p) => !inDept.includes(p));
  const position = positions.find((p) => p._id === positionId) || null;
  const jdId = position?.currentJd?._id || null;
  const { data: jd, isLoading: jdLoading } = useOfferJobDescription(jdId);

  if (!companyId) {
    return (
      <Card>
        <EmptyState icon={<Briefcase className="size-5" />} title={t('jobJdPickCompany', 'jd')} />
      </Card>
    );
  }

  const option = (p: OfferPosition) => (
    <option key={p._id} value={p._id}>
      {biText(p.title, lang)}
      {p.currentJd ? '' : ` (${t('jobJdNoneShort', 'jd')})`}
    </option>
  );

  return (
    <div className="space-y-6">
      <Card>
        <CardToolbar>
          <div>
            <SectionTitle icon={<Briefcase className="size-4" />}>{t('offerPosition', 'jd')}</SectionTitle>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{t('jobPositionHint', 'jd')}</p>
          </div>
        </CardToolbar>
        <div className="p-4">
          <Field label={t('offerPosition', 'jd')} htmlFor="job-position">
            <select
              id="job-position"
              className={`${selectClass} max-w-xl`}
              value={positionId || ''}
              disabled={isLoading}
              onChange={(e) => onPositionChange(positions.find((p) => p._id === e.target.value) || null)}
            >
              <option value="">{t('noPositionPicked', 'jd')}</option>
              {inDept.length > 0 && others.length > 0 ? (
                <>
                  <optgroup label={t('jobPositionsThisDept', 'jd')}>{inDept.map(option)}</optgroup>
                  <optgroup label={t('jobPositionsOther', 'jd')}>{others.map(option)}</optgroup>
                </>
              ) : (
                positions.map(option)
              )}
            </select>
          </Field>
          {!isLoading && positions.length === 0 && !creating && (
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              {canCreatePosition ? t('jobNoPositionsCreate', 'jd') : t('jobNoPositions', 'jd')}
            </p>
          )}
          {canCreatePosition && !creating && (
            <Button size="sm" className="mt-3" icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>
              {t('jobNewPosition', 'jd')}
            </Button>
          )}
          {creating && (
            <NewPositionForm
              companyId={companyId}
              departmentId={departmentId}
              jobTitle={jobTitle}
              headcount={openPositions}
              positions={positions}
              lang={lang}
              onCancel={() => setCreating(false)}
              onCreated={(p) => {
                setCreating(false);
                onPositionChange(p);
                setEditing(true); // straight on to writing its job description
              }}
            />
          )}
        </div>
      </Card>

      {position && (
        <Card>
          <CardToolbar>
            <div>
              <SectionTitle icon={<BookOpenText className="size-4" />}>{t('jobDescription', 'jd')}</SectionTitle>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {position.currentJd
                  ? t('jobJdCurrentHint', 'jd', { n: position.currentJd.version })
                  : t('offerJdNone', 'jd')}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {jd && <JdPdfButton jd={jd} lang={lang} />}
              {canWrite && (
                <Button size="sm" icon={<PenLine className="size-4" />} onClick={() => setEditing(true)}>
                  {position.currentJd ? t('jobJdEdit', 'jd') : t('jobJdWrite', 'jd')}
                </Button>
              )}
            </div>
          </CardToolbar>
          <div className="p-4">
            {!jdId ? (
              <EmptyState
                icon={<BookOpenText className="size-5" />}
                title={t('noJdYet', 'jd')}
                text={canWrite ? t('noJdYetText', 'jd') : t('jobJdAskHr', 'jd')}
              />
            ) : jdLoading || !jd ? (
              <div className="flex justify-center py-8 text-slate-400">
                <Loader2 className="size-5 animate-spin" />
              </div>
            ) : (
              <JdView jd={jd} lang={lang} />
            )}
          </div>
        </Card>
      )}

      {editing && position && (
        <JobDescriptionDialog
          companyId={companyId}
          positionId={position._id}
          positionTitle={biText(position.title, lang)}
          canWrite={canWrite}
          onClose={() => {
            setEditing(false);
            qc.invalidateQueries({ queryKey: jdKeys.all });
          }}
        />
      )}
    </div>
  );
}

// A new HR position made from the job page, prefilled from the job ad. Saved
// to Org structure like any position, then linked to this job.
function NewPositionForm({ companyId, departmentId, jobTitle, headcount, positions, lang, onCancel, onCreated }: {
  companyId: string;
  departmentId: string;
  jobTitle: Bi;
  headcount: number;
  positions: OfferPosition[];
  lang: 'en' | 'ar';
  onCancel: () => void;
  onCreated: (position: OfferPosition) => void;
}) {
  const { t } = useLocale();
  const qc = useQueryClient();
  const save = useSavePosition(companyId);
  const [en, setEn] = useState(jobTitle.en || '');
  const [ar, setAr] = useState(jobTitle.ar || '');
  const [reportsTo, setReportsTo] = useState('');
  const [grade, setGrade] = useState('');
  const missingTitle = !en.trim() && !ar.trim();

  const submit = () => {
    if (missingTitle) return;
    save.mutate(
      {
        body: {
          title: { en: en.trim(), ar: ar.trim() },
          departmentId: departmentId || null,
          reportsToPositionId: reportsTo || null,
          grade: grade.trim(),
          headcountBudget: Math.max(1, headcount || 1),
        },
      },
      {
        onSuccess: async (p) => {
          await qc.invalidateQueries({ queryKey: jdKeys.all });
          const boss = positions.find((x) => x._id === reportsTo);
          onCreated({
            _id: p._id,
            departmentId: p.departmentId,
            title: { en: p.title.en || '', ar: p.title.ar || '' },
            department: { en: '', ar: '' },
            reportsTo: { en: boss?.title.en || '', ar: boss?.title.ar || '' },
            grade: p.grade || '',
            currentJd: null,
          });
        },
      }
    );
  };

  return (
    <div className="mt-4 space-y-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
      <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">{t('jobNewPosition', 'jd')}</div>
      <p className="text-xs text-slate-500 dark:text-slate-400">{t('jobNewPositionHint', 'jd')}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={`${t('title', 'jd')} (${t('english', 'jd')})`} htmlFor="np-en">
          <input id="np-en" dir="ltr" className={inputClass} value={en} onChange={(e) => setEn(e.target.value)} />
        </Field>
        <Field label={`${t('title', 'jd')} (${t('arabic', 'jd')})`} htmlFor="np-ar">
          <input id="np-ar" dir="rtl" className={inputClass} value={ar} onChange={(e) => setAr(e.target.value)} />
        </Field>
        <Field label={t('reportsTo', 'jd')} htmlFor="np-parent" optional>
          <select id="np-parent" className={selectClass} value={reportsTo} onChange={(e) => setReportsTo(e.target.value)}>
            <option value="">—</option>
            {positions.map((p) => <option key={p._id} value={p._id}>{biText(p.title, lang)}</option>)}
          </select>
        </Field>
        <Field label={t('grade', 'jd')} htmlFor="np-grade" optional>
          <input id="np-grade" className={inputClass} value={grade} onChange={(e) => setGrade(e.target.value)} />
        </Field>
      </div>
      {!departmentId && <p className="text-xs text-amber-600">{t('jobNewPositionNoDept', 'jd')}</p>}
      {save.error && <p role="alert" className="text-xs text-rose-600">{save.error.message}</p>}
      <div className="flex justify-end gap-2">
        <Button size="sm" onClick={onCancel}>{t('cancel', 'jd')}</Button>
        <Button size="sm" variant="primary" loading={save.isPending} disabled={missingTitle} onClick={submit}>
          {t('jobCreatePosition', 'jd')}
        </Button>
      </div>
    </div>
  );
}
