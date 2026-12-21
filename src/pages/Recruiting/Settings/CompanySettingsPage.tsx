// Company settings: one place for what a company sets up once. Tabs: General
// (what new jobs start with), Statuses, Rejection reasons, Interview
// questions, Payroll (rates and salary components, also in Payroll >
// Settings; only for those who can see payroll). Works on the company picked in the header (?company= keeps it on
// refresh). The "Manage" links in the change-status window open these tabs.
import { Ban, Banknote, Building2, CalendarDays, ClipboardList, Clock, DoorOpen, FileStack, FileText, ListChecks, SlidersHorizontal, UserPlus, UserX } from 'lucide-react';
import { Navigate, useNavigate, useParams } from 'react-router';
import PageMeta from '../../../components/common/PageMeta';
import { CompanyPickerState, useCompanyFromUrl } from '../../../components/common/CompanyPicker';
import { PageShell, Segmented } from '../../../components/ui/kit';
import { useAuth } from '../../../context/AuthContext';
import { useCompanyFilter } from '../../../context/CompanyFilterContext';
import { Button } from '../../promos/components/PromoUI';
import { useLocale } from '../../../context/LocaleContext';
import { paths } from '../../../router/Paths';
import CompanyDefaultsCard from '../companies/components/CompanyDefaultsCard';
import StatusSettings from './StatusSettings';
import RejectionTab from './Rejectiontab';
import InterviewCompanySettingsPage from './interviewCompany';
import PayrollSettingsPanel from '../../../components/hr/PayrollSettingsPanel';
import OffboardingSettingsPanel from '../../../components/hr/OffboardingSettings';
import DocumentTypesPanel from '../../../components/hr/DocumentTypesPanel';
import BlacklistPanel from '../../../components/blacklist/BlacklistPanel';
import JdTemplatesTab from '../../../components/jobDescriptions/JdTemplatesTab';
import { LeaveSettingsPanel } from '../../HR/LeavePage';
import { SettingsTab as AttendanceSettingsPanel } from '../../HR/AttendancePage';
import { TemplatesTab as OnboardingTemplatesPanel } from '../../HR/OnboardingPage';

// Every setting is also reachable from the screen that uses it (abdalla's
// rule): HR tabs here are the same panels as on the Leave, Attendance,
// Onboarding, Offboarding and Employees pages and in the JD editor.
export const COMPANY_SETTINGS_TABS = ['general', 'statuses', 'rejection-reasons', 'interview-questions', 'blacklist', 'payroll', 'leave', 'shifts', 'jd-templates', 'onboarding', 'offboarding', 'documents'] as const;
export type CompanySettingsTab = (typeof COMPANY_SETTINGS_TABS)[number];

export default function CompanySettingsPage() {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const { tab } = useParams();
  const navigate = useNavigate();
  const companyId = useCompanyFromUrl();
  const { isMultiCompany } = useCompanyFilter();
  const canEdit =
    hasPermission('Company Management', 'write') ||
    hasPermission('Settings Management', 'write') ||
    hasPermission('Settings Management', 'create');
  // Same rule as the Payroll page and its sidebar entry.
  const canPayroll = hasPermission('Payroll Management', 'read') && hasPermission('Employee Sensitive Data', 'read');

  const allowed: Record<CompanySettingsTab, boolean> = {
    general: true, statuses: true, 'rejection-reasons': true, 'interview-questions': true,
    blacklist: hasPermission('Applicant Management', 'read'),
    payroll: canPayroll,
    leave: hasPermission('Leave Management', 'write'),
    shifts: hasPermission('Attendance Management', 'write'),
    'jd-templates': hasPermission('Employee Management', 'read'),
    onboarding: hasPermission('Onboarding Management', 'read'),
    offboarding: hasPermission('Employee Management', 'read'),
    documents: hasPermission('Employee Management', 'read'),
  };
  if (!tab || !(COMPANY_SETTINGS_TABS as readonly string[]).includes(tab) || !allowed[tab as CompanySettingsTab]) {
    return <Navigate to={`${paths.companySettings.tab('general')}${window.location.search}`} replace />;
  }
  const active = tab as CompanySettingsTab;

  return (
    <PageShell
      title={t('companySettings.title', 'settings')}
      subtitle={t('companySettings.description', 'settings')}
      actions={!isMultiCompany && companyId && hasPermission('Company Management', 'read') ? (
        // With one company there is no Companies list: its profile (name, logo, details) opens here.
        <Button icon={<Building2 className="size-4" />} onClick={() => navigate(paths.companies.preview(companyId))}>{t('companyProfile', 'hr')}</Button>
      ) : undefined}
    >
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
          ...(allowed.blacklist ? [{ value: 'blacklist' as const, icon: <UserX className="size-4" />, label: t('blTab', 'applicants') }] : []),
          ...(canPayroll ? [{ value: 'payroll' as const, icon: <Banknote className="size-4" />, label: t('payroll', 'hr') }] : []),
          ...(allowed.leave ? [{ value: 'leave' as const, icon: <CalendarDays className="size-4" />, label: t('csLeaveHolidays', 'hr') }] : []),
          ...(allowed.shifts ? [{ value: 'shifts' as const, icon: <Clock className="size-4" />, label: t('csShifts', 'hr') }] : []),
          ...(allowed['jd-templates'] ? [{ value: 'jd-templates' as const, icon: <FileStack className="size-4" />, label: t('tabJdTemplates', 'jd') }] : []),
          ...(allowed.onboarding ? [{ value: 'onboarding' as const, icon: <UserPlus className="size-4" />, label: t('onboarding', 'hr') }] : []),
          ...(allowed.offboarding ? [{ value: 'offboarding' as const, icon: <DoorOpen className="size-4" />, label: t('offboarding', 'hr') }] : []),
          ...(allowed.documents ? [{ value: 'documents' as const, icon: <FileText className="size-4" />, label: t('docTypes', 'hr') }] : []),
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
      ) : active === 'blacklist' ? (
        <BlacklistPanel key={companyId} companyId={companyId} />
      ) : active === 'payroll' ? (
        <PayrollSettingsPanel key={companyId} companyId={companyId} />
      ) : active === 'leave' ? (
        <LeaveSettingsPanel key={companyId} companyId={companyId} />
      ) : active === 'shifts' ? (
        <AttendanceSettingsPanel key={companyId} companyId={companyId} />
      ) : active === 'jd-templates' ? (
        <JdTemplatesTab key={companyId} companyId={companyId} />
      ) : active === 'onboarding' ? (
        <OnboardingTemplatesPanel key={companyId} companyId={companyId} />
      ) : active === 'offboarding' ? (
        <OffboardingSettingsPanel key={companyId} companyId={companyId} />
      ) : (
        <DocumentTypesPanel key={companyId} companyId={companyId} />
      )}
    </PageShell>
  );
}
