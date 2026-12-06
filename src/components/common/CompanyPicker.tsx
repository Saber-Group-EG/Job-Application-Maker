// Pages that hold one company's settings (Subscription, Integrations, Mail
// Settings) used to dead-end on "No company selected" when the header was on
// All Companies. useCompanyFromUrl keeps the page's company in `?company=`, so
// a refresh or a shared link holds it; CompanyPickerState lets the admin pick
// one right on the page.
import { useEffect, useRef, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { Building2 } from 'lucide-react';
import { useCompanyFilter } from '../../context/CompanyFilterContext';
import { useLocale } from '../../context/LocaleContext';
import { Card, EmptyState, selectClass } from '../ui/kit';

const PARAM = 'company';

/**
 * The company this page works on: the header selection, seeded once from
 * `?company=` and mirrored back into the URL whenever it changes.
 */
export function useCompanyFromUrl(): string | null {
  const { selectedCompanyId, setSelectedCompanyId, companyOptions, isLoading } = useCompanyFilter();
  const [params, setParams] = useSearchParams();
  const urlId = params.get(PARAM);
  const seeded = useRef(false);

  useEffect(() => {
    if (isLoading) return;
    if (!seeded.current) {
      seeded.current = true;
      if (urlId && urlId !== selectedCompanyId && companyOptions.some((o) => o.id === urlId)) {
        setSelectedCompanyId(urlId);
        return; // the next run mirrors it
      }
    }
    if ((selectedCompanyId ?? null) !== (urlId ?? null)) {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (selectedCompanyId) next.set(PARAM, selectedCompanyId);
          else next.delete(PARAM);
          return next;
        },
        { replace: true }
      );
    }
  }, [isLoading, urlId, selectedCompanyId, companyOptions, setSelectedCompanyId, setParams]);

  return selectedCompanyId;
}

/** Empty state with a company picker, for when no single company is selected. */
export function CompanyPickerState({ icon }: { icon?: ReactNode }) {
  const { companyOptions, setSelectedCompanyId, isLoading } = useCompanyFilter();
  const { t, locale } = useLocale();

  return (
    <Card>
      <EmptyState
        icon={icon ?? <Building2 className="size-6" />}
        title={t('pickCompanyTitle', 'common')}
        text={t('pickCompanyText', 'common')}
        action={
          <label className="flex flex-col items-stretch gap-1 text-start text-sm">
            <span className="sr-only">{t('pickCompanyLabel', 'common')}</span>
            <select
              className={`${selectClass} min-w-64`}
              defaultValue=""
              disabled={isLoading || companyOptions.length === 0}
              onChange={(e) => e.target.value && setSelectedCompanyId(e.target.value)}
            >
              <option value="" disabled>
                {t('pickCompanyLabel', 'common')}
              </option>
              {companyOptions.map((o) => (
                <option key={o.id} value={o.id}>
                  {locale === 'ar' ? o.titleAr || o.title : o.title}
                </option>
              ))}
            </select>
          </label>
        }
      />
    </Card>
  );
}
