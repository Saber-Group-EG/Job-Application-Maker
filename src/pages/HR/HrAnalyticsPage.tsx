// HR analytics on its own page (it used to sit at the bottom of the
// recruiting Reports): headcount, joiners and leavers, turnover, payroll
// cost, attendance and leave liability.
import { BarChart3 } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { CompanyPickerState, useCompanyFromUrl } from '../../components/common/CompanyPicker';
import HrAnalytics from '../../components/reports/HrAnalytics';
import { PageShell } from '../promos/components/PromoUI';

export default function HrAnalyticsPage() {
  const { t } = useLocale();
  const companyId = useCompanyFromUrl();
  return (
    <PageShell title={t('hrAnalytics', 'hr')} subtitle={t('hrAnalyticsSubtitle', 'hr')}>
      {companyId ? <HrAnalytics companyId={companyId} /> : <CompanyPickerState icon={<BarChart3 className="size-6" />} />}
    </PageShell>
  );
}
