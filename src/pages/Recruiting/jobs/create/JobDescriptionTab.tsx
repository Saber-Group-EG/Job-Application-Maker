// The "Job description" tab of the job page. A job ad recruits for an HR
// position; the position owns the versioned Job Description. This tab links the
// job to its position and shows that position's current JD. Nothing is copied
// onto the job, so every ad for the position shows the same, latest version.
import { useState } from 'react';
import { BookOpenText, Briefcase, Loader2, PenLine } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../../../context/AuthContext';
import { useLocale } from '../../../../context/LocaleContext';
import { Button, Card, CardToolbar, EmptyState, Field, SectionTitle, selectClass } from '../../../../components/ui/kit';
import JdView from '../../../../components/jobDescriptions/JdView';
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
}: {
  companyId: string;
  departmentId: string;
  positionId: string;
  onPositionChange: (position: OfferPosition | null) => void;
}) {
  const { t, locale } = useLocale();
  const lang: 'en' | 'ar' = locale === 'ar' ? 'ar' : 'en';
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('Employee Management', 'write');
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);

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
          {!isLoading && positions.length === 0 && (
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{t('jobNoPositions', 'jd')}</p>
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
            {canWrite && (
              <Button size="sm" icon={<PenLine className="size-4" />} onClick={() => setEditing(true)}>
                {position.currentJd ? t('jobJdEdit', 'jd') : t('jobJdWrite', 'jd')}
              </Button>
            )}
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
