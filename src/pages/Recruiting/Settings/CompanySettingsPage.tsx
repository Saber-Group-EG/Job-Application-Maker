// Company settings: one place for what a company sets up once. Tabs: General
// (what new jobs start with), Statuses, Rejection reasons, Interview
// questions, Payroll (rates and salary components, also in Payroll >
// Settings; only for those who can see payroll). Works on the company picked in the header (?company= keeps it on
// refresh). The "Manage" links in the change-status window open these tabs.
import { Ban, Banknote, ClipboardList, ListChecks, SlidersHorizontal } from 'lucide-react';
import { Navigate, useNavigate, useParams } from 'react-router';
import PageMeta from '../../../components/common/PageMeta';
import { CompanyPickerState, useCompanyFromUrl } from '../../../components/common/CompanyPicker';
import { PageShell, Segmented } from '../../../components/ui/kit';
import { useAuth } from '../../../context/AuthContext';
import { useLocale } from '../../../context/LocaleContext';
import { paths } from '../../../router/Paths';
import CompanyDefaultsCard from '../companies/components/CompanyDefaultsCard';
import StatusSettings from './StatusSettings';
import RejectionTab from './Rejectiontab';
import InterviewCompanySettingsPage from './interviewCompany';
import PayrollSettingsPanel from '../../../components/hr/PayrollSettingsPanel';

export const COMPANY_SETTINGS_TABS = ['general', 'statuses', 'rejection-reasons', 'interview-questions', 'payroll'] as const;
export type CompanySettingsTab = (typeof COMPANY_SETTINGS_TABS)[number];

export default function CompanySettingsPage() {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const { tab } = useParams();
  const navigate = useNavigate();
  const companyId = useCompanyFromUrl();
  const canEdit =
    hasPermission('Company Management', 'write') ||
    hasPermission('Settings Management', 'write') ||
    hasPermission('Settings Management', 'create');
  // Same rule as the Payroll page and its sidebar entry.
  const canPayroll = hasPermission('Payroll Management', 'read') && hasPermission('Employee Sensitive Data', 'read');

  if (!tab || !(COMPANY_SETTINGS_TABS as readonly string[]).includes(tab) || (tab === 'payroll' && !canPayroll)) {
    return <Navigate to={`${paths.companySettings.tab('general')}${window.location.search}`} replace />;
  }
  const active = tab as CompanySettingsTab;

  return (
    <PageShell title={t('companySettings.title', 'settings')} subtitle={t('companySettings.description', 'settings')}>
      <PageMeta title={t('companySettings.title', 'settings')} description={t('companySettings.description', 'settings')} />
      <Segmented
        role="tablist"
        ariaLabel={t('companySettings.title', 'settings')}
        value={active}
        onChange={(next) => navigate(`${paths.companySettings.tab(next)}${window.location.search}`)}
        options={[
          { value: 'general', icon: <SlidersHorizontal className="size-4" />, label: t('companySettings.tabGeneral', 'settings') },
          { value: 'statuses', icon: <ListChecks className="size-4" />, label: t('interviewCompany.tabStatuses', 'settings') },
          { value: 'rejection-reasons', icon: <Ban className="size-4" />, label: t('interviewCompany.tabRejectionReasons', 'settings') },
          { value: 'interview-questions', icon: <ClipboardList className="size-4" />, label: t('interviewCompany.title', 'settings') },
          ...(canPayroll ? [{ value: 'payroll' as const, icon: <Banknote className="size-4" />, label: t('payroll', 'hr') }] : []),
        ]}
      />
      {!companyId ? (
        <CompanyPickerState />
      ) : active === 'general' ? (
        <CompanyDefaultsCard key={companyId} companyId={companyId} canEdit={canEdit} />
      ) : active === 'statuses' ? (
        <StatusSettings key={companyId} embedded />
      ) : active === 'rejection-reasons' ? (
        <RejectionTab key={companyId} embedded />
      ) : active === 'interview-questions' ? (
        <InterviewCompanySettingsPage key={companyId} embedded />
      ) : (
        <PayrollSettingsPanel key={companyId} companyId={companyId} />
      )}
    </PageShell>
  );
}
