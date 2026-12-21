import { useCallback, useMemo } from 'react';
import { useCompanies } from './queries';
import { useLocale } from '../context/LocaleContext';
import type { OfferStatus } from '../services/jobOffersService';
import { offerStatusName } from '../pages/Recruiting/jobOffers/offerMeta';

type Labels = Partial<Record<string, { en?: string; ar?: string }>>;

/** (status, companyId?) -> the name to show: the company's own label or the standard one. */
export function useOfferStatusName() {
  const { t, locale } = useLocale();
  const { data: companies = [] } = useCompanies();
  const byCompany = useMemo(() => {
    const m = new Map<string, Labels>();
    for (const c of companies as Array<{ _id: string; settings?: { offerStatusLabels?: Labels } }>) {
      if (c.settings?.offerStatusLabels) m.set(c._id, c.settings.offerStatusLabels);
    }
    return m;
  }, [companies]);
  return useCallback(
    (status: OfferStatus, companyId?: string | null) =>
      offerStatusName(status, locale, t, companyId ? byCompany.get(companyId) : null),
    [byCompany, locale, t]
  );
}
