// Employee profile > Performance: the employee's reviews and goals.
import { useState } from 'react';
import { ExternalLink, Gauge } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { useAuth } from '../../context/AuthContext';
import { useReviews } from '../../hooks/queries/usePerformance';
import { GoalsList, ReviewDialog } from './PerformanceBits';
import { Badge, Card, EmptyState } from '../../pages/promos/components/PromoUI';

export default function EmployeePerformanceTab({ companyId, employeeId }: { companyId: string; employeeId: string }) {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const hr = hasPermission('Performance Management', 'read');
  const q = useReviews(companyId, { employeeId }, hr);
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="space-y-6">
      {hr && (
        <Card>
          <h3 className="border-b border-slate-200 p-4 text-sm font-semibold dark:border-slate-800">{t('reviews', 'hr')}</h3>
          {!q.data?.reviews.length ? (
            <EmptyState
              icon={<Gauge className="size-6" />}
              title={t('noReviewsYet', 'hr')}
              text={t('noReviewsHowTo', 'hr')}
              action={
                <a href={`/performance?company=${encodeURIComponent(companyId)}&tab=cycles`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm font-medium text-brand-600 hover:underline">
                  {t('openReviewCycles', 'hr')}
                  <ExternalLink className="size-3.5" />
                </a>
              }
            />
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {q.data.reviews.map((r) => (
                <li key={r._id}>
                  <button type="button" onClick={() => setOpen(r._id)} className="flex w-full items-center justify-between gap-3 p-4 text-start text-sm hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <span className="font-medium">{r.cycleName}</span>
                    <span className="flex items-center gap-2">
                      <span className="text-xs text-slate-500" dir="ltr">{r.calibratedScore ?? r.score ?? '—'}</span>
                      <Badge tone={r.cycleStatus === 'closed' ? 'green' : 'blue'}>{t(`cycle_${r.cycleStatus}`, 'hr')}</Badge>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
      <GoalsList companyId={companyId} employeeId={employeeId} canManage />
      {open && <ReviewDialog companyId={companyId} id={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
