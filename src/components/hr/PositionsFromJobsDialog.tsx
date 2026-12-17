// Org structure → Positions → "From job ads": turns the company's existing job
// ads into HR positions. Ads with the same title in the same department become
// one position; a matching position that already exists is reused.
import { useMemo, useState } from 'react';
import { Briefcase } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { useCreatePositionsFromJobs, usePositionsFromJobs } from '../../hooks/queries/useOrgStructure';
import { departmentLabel } from '../../utils/hrFormat';
import { Badge, Button, Dialog, EmptyState, ErrorState, SkeletonRows } from '../../pages/promos/components/PromoUI';
import type { OrgChart } from '../../types/hr';

export default function PositionsFromJobsDialog({ companyId, data, onClose }: { companyId: string; data: OrgChart; onClose: () => void }) {
  const { t, locale } = useLocale();
  const preview = usePositionsFromJobs(companyId);
  const create = useCreatePositionsFromJobs(companyId);
  const groups = useMemo(() => preview.data ?? [], [preview.data]);
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const chosen = groups.filter((g) => !skipped.has(g.key));
  const toggle = (key: string) => setSkipped((s) => { const n = new Set(s); if (n.has(key)) n.delete(key); else n.add(key); return n; });
  const title = (g: (typeof groups)[number]) => (locale === 'ar' && g.title.ar) || g.title.en || g.title.ar;
  const depName = (id: string | null) => (id ? departmentLabel(data.departments.find((d) => d._id === id), locale) : '—');
  const done = create.data;

  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title={t('fromJobsTitle', 'hr')}
      description={t('fromJobsHelp', 'hr')}
      footer={done ? (
        <Button variant="primary" onClick={onClose}>{t('close', 'jd')}</Button>
      ) : (
        <>
          <Button onClick={onClose}>{t('cancel', 'hr')}</Button>
          <Button variant="primary" loading={create.isPending} disabled={!chosen.length}
            onClick={() => create.mutate(chosen.flatMap((g) => g.jobIds))}>
            {t('fromJobsCreate', 'hr', { n: chosen.length })}
          </Button>
        </>
      )}
    >
      {done ? (
        <p role="status" className="text-sm text-slate-700 dark:text-slate-300">
          {t('fromJobsDone', 'hr', { created: done.created, reused: done.reused, linked: done.linked })}
        </p>
      ) : preview.isError ? (
        <ErrorState error={preview.error} onRetry={() => preview.refetch()} />
      ) : preview.isLoading ? (
        <table className="w-full"><tbody><SkeletonRows rows={4} cols={3} /></tbody></table>
      ) : !groups.length ? (
        <EmptyState icon={<Briefcase className="size-6" />} title={t('fromJobsNone', 'hr')} />
      ) : (
        <div className="space-y-2">
          {create.error && <p role="alert" className="text-sm text-rose-600">{create.error.message}</p>}
          {groups.map((g) => (
            <label key={g.key} className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 p-3 text-sm hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40">
              <input type="checkbox" className="mt-0.5" checked={!skipped.has(g.key)} onChange={() => toggle(g.key)} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-slate-900 dark:text-white">{title(g)}</span>
                  {g.existingPositionId
                    ? <Badge tone="blue">{t('fromJobsLinkExisting', 'hr')}</Badge>
                    : <Badge tone="green">{t('fromJobsNew', 'hr')}</Badge>}
                </div>
                <div className="mt-0.5 text-xs text-slate-500">
                  {depName(g.departmentId)} · {t('fromJobsHeadcount', 'hr', { n: g.headcount })} · {g.jobs.map((j) => j.jobCode).filter(Boolean).join(', ')}
                </div>
              </div>
            </label>
          ))}
        </div>
      )}
    </Dialog>
  );
}
