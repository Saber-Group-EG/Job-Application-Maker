// Shown under a Position select when the company has no positions yet:
// says so and links to where positions are made (new tab; the list
// refreshes when the person comes back).
import { ExternalLink } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';

export function NoPositionsHint({ companyId }: { companyId: string | null }) {
  const { t } = useLocale();
  if (!companyId) return null;
  return (
    <p className="mt-1 text-xs text-slate-500">
      {t('noPositionsYet', 'hr')}{' '}
      <a
        href={`/org-chart?company=${encodeURIComponent(companyId)}&tab=positions`}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1 font-medium text-brand-600 hover:underline"
      >
        {t('addPositions', 'hr')}
        <ExternalLink className="size-3" />
      </a>
    </p>
  );
}
