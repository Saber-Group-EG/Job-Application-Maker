import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router';
import { Suspense, lazy } from 'react';
import { ScrollToTop } from '../components/common/ScrollToTop';
import ProtectedRoute from './ProtectedRoute';
import PermissionProtectedRoute from './PermissionProtectedRoute';
import { useAuth } from '../context/AuthContext';
import RoleProtectedRoute from './RoleProtectedRoute';
import { paths, patterns } from './Paths';

// Landing pages
// @ts-expect-error - JS module without declarations
const LandingLayout = lazy(() => import('../pages/Landing/LandingLayout'));
// @ts-expect-error - JS module without declarations
const LandingHome = lazy(() => import('../pages/Landing/pages/Home'));
// @ts-expect-error - JS module without declarations
const LandingServices = lazy(() => import('../pages/Landing/pages/Services'));
// @ts-expect-error - JS module without declarations
const LandingAbout = lazy(() => import('../pages/Landing/pages/AboutUs'));
// @ts-expect-error - JS module without declarations
const LandingContact = lazy(() => import('../pages/Landing/pages/Contact'));
// @ts-expect-error - JS module without declarations
const LandingPolicies = lazy(() => import('../pages/Landing/pages/Policies'));
// @ts-expect-error - JS module without declarations
const LandingTerms = lazy(() => import('../pages/Landing/pages/TermsAndConditions'));
// @ts-expect-error - JS module without declarations
const LandingAddress = lazy(() => import('../pages/Landing/pages/Address'));

const SignIn = lazy(() => import('../pages/AuthPages/SignIn'));
const SignUp = lazy(() => import('../pages/AuthPages/SignUp'));
const ForgotPassword = lazy(() => import('../pages/AuthPages/ForgotPassword'));
const ResetPassword = lazy(() => import('../pages/AuthPages/ResetPassword'));
const SignContract = lazy(() => import('../pages/Sign/SignContract'));
const NotFound = lazy(() => import('../pages/OtherPage/NotFound'));

// Employee self-service accounts land on their own space, not the recruiting dashboard.
function HomeGate() {
  const { user } = useAuth();
  if ((user?.roleId as { name?: string } | undefined)?.name === 'Employee') return <Navigate to="/me" replace />;
  return <Home />;
}
const AppLayout = lazy(() => import('../layout/AppLayout'));
const Home = lazy(() => import('../pages/Dashboard/Home'));
const NotificationsPage = lazy(() => import('../pages/Notifications/NotificationsPage'));
const InterviewsPage = lazy(() => import('../pages/Interviews/InterviewsPage'));
const Reports = lazy(() => import('../pages/Reports/Reports'));

// Recruiting
const CreateCompany = lazy(
  () => import('../pages/Recruiting/companies/createCompany')
);
const Departments = lazy(
  () => import('../pages/Recruiting/departments/Departments')
);
const Companies = lazy(() => import('../pages/Recruiting/companies/Companies'));
const PreviewCompany = lazy(
  () => import('../pages/Recruiting/companies/PreviewCompany')
);
const CompanySettingsPage = lazy(
  () => import('../pages/Recruiting/companies/companysettings')
);
const IntegrationsPage = lazy(
  () => import('../pages/Recruiting/companies/IntegrationsPage')
);
const MetaCallback = lazy(() => import('../pages/Recruiting/companies/MetaCallback'));
const Subscription = lazy(
  () => import('../pages/Recruiting/Settings/subscription')
);
const Plans = lazy(() => import('../pages/Recruiting/Settings/plans'));
const Checkout = lazy(() => import('../pages/Recruiting/Settings/checkout'));
const AddCard = lazy(() => import('../pages/Recruiting/Settings/AddCard'));
const CompanySetupPage = lazy(
  () => import('../pages/Recruiting/Settings/CompanySettingsPage')
);
const AiFeaturesPage = lazy(
  () => import('../pages/Recruiting/Settings/AiFeaturesTab')
);
const SavedQuestions = lazy(
  () => import('../pages/Recruiting/Settings/interviewPerUser')
);

// Jobs
const Jobs = lazy(() => import('../pages/Recruiting/jobs/Jobs'));
const CreateJob = lazy(() => import('../pages/Recruiting/jobs/CreateJob'));
const PreviewJob = lazy(() => import('../pages/Recruiting/jobs/PreviewJob'));

// Applicants
// Desktop table or phone cards, chosen by screen width.
const Applicants = lazy(
  () => import('../pages/Recruiting/applicants/Table/ApplicantsView')
);

const ApplicantDynamicPage = lazy(
  () => import('../pages/Recruiting/applicants/Table/ApplicantDynamicPage')
);
const BlueCallerApplicants = lazy(
  () => import('../pages/Recruiting/blueCaller/BlueCallerApplicants')
);
const ApplicantDetails = lazy(
  () => import('../pages/Recruiting/ApplicantPage/ApplicantDetails')
);
const CompletedInterviewDetails = lazy(
  () => import('../pages/Recruiting/ApplicantPage/CompletedInterviewDetails')
);
const InterviewSession = lazy(
  () => import('../pages/Recruiting/ApplicantPage/InterviewSession')
);
const MailPreview = lazy(
  () => import('../pages/Recruiting/applicants/MailPreview')
);
const EmployeesPage = lazy(() => import('../pages/HR/EmployeesPage'));
const EmployeeProfile = lazy(() => import('../pages/HR/EmployeeProfile'));
const OrgChartPage = lazy(() => import('../pages/HR/OrgChartPage'));
const LeavePage = lazy(() => import('../pages/HR/LeavePage'));
const AttendancePage = lazy(() => import('../pages/HR/AttendancePage'));
const PayrollPage = lazy(() => import('../pages/HR/PayrollPage'));
const HrAnalyticsPage = lazy(() => import('../pages/HR/HrAnalyticsPage'));
const OnboardingPage = lazy(() => import('../pages/HR/OnboardingPage'));
const MySpacePage = lazy(() => import('../pages/HR/MySpacePage'));
const PerformancePage = lazy(() => import('../pages/HR/PerformancePage'));
const AssetsPage = lazy(() => import('../pages/HR/AssetsPage'));
const DocumentsPage = lazy(() => import('../pages/HR/DocumentsPage'));
const OffboardingPage = lazy(() => import('../pages/HR/OffboardingPage'));
const HrRequestsPage = lazy(() => import('../pages/HR/HrRequestsPage'));
const PayrollRunPage = lazy(() => import('../pages/HR/PayrollRunPage'));
const JobOffersPage = lazy(
  () => import('../pages/Recruiting/jobOffers/JobOffersPage')
);
const ContractPage = lazy(
  () => import('../pages/Recruiting/jobContracts/ContractsPage')
);
const JobOfferEditorPage = lazy(
  () => import('../pages/Recruiting/documentEditor/JobOfferEditorPage')
);
const ContractEditorPage = lazy(
  () => import('../pages/Recruiting/documentEditor/ContractEditorPage')
);

// Saved Fields
const SavedFields = lazy(
  () => import('../pages/Recruiting/savedFields/SavedFields')
);
const SavedFieldsPreview = lazy(
  () => import('../pages/Recruiting/savedFields/SavedFieldsPreview')
);
const CreateSavedField = lazy(
  () => import('../pages/Recruiting/savedFields/CreateSavedField')
);

const SubscriptionComplete = lazy(
  () => import('../pages/OtherPage/subscriptionComplete')
);

// Admin
const Users = lazy(() => import('../pages/Recruiting/users/Users'));
const CreateUser = lazy(() => import('../pages/Recruiting/users/CreateUser'));
const EditUser = lazy(() => import('../pages/Recruiting/users/EditUser'));
const PreviewUser = lazy(() => import('../pages/Recruiting/users/PreviewUser'));
const Permissions = lazy(() => import('../pages/Recruiting/roles/Permissions'));
const PreviewRole = lazy(() => import('../pages/Recruiting/roles/PreviewRole'));
const RecommendedFields = lazy(
  () => import('../pages/Recruiting/systemSettings/RecommendedFields')
);
const AdminPlansPage = lazy(() => import('../pages/Admin/Plans/AdminPlansPage'));
const AdminSettings = lazy(
  () => import('../pages/Recruiting/systemSettings/adminSettings')
)
// Inquiries
const InquiriesList = lazy(() => import('../pages/Inquiries/InquiriesList'));
const InquiryPreview = lazy(() => import('../pages/Inquiries/InquiryPreview'));

// Promos (Phase 1)
const AdminPromoCodes = lazy(() => import('../pages/promos/AdminPromoCodes'));
const AdminPromoCodeDetail = lazy(
  () => import('../pages/promos/AdminPromoCodeDetail')
);
// Promos (Phase 2-3)
const AdminCommissionsReport = lazy(
  () => import('../pages/promos/AdminCommissions')
);
const AdminPromoRedemptions = lazy(
  () => import('../pages/promos/AdminPromoRedemptions')
);
// Promos (Phase 4-6 / HR self-service)
const MyPromoCodes = lazy(() => import('../pages/promos/MyPromoCodes'));
const MyCommissions = lazy(() => import('../pages/promos/MyCommissions'));
const MyPromoRedemptions = lazy(
  () => import('../pages/promos/MyPromoRedemptions')
);

// Misc
const UserProfiles = lazy(() => import('../pages/UserProfiles'));
const AccountSettings = lazy(() => import('../pages/AccountSettings'));
const Support = lazy(() => import('../pages/Support'));
const Calendar = lazy(() => import('../pages/Calendar'));
const Blank = lazy(() => import('../pages/Blank'));
const FormElements = lazy(() => import('../pages/Forms/FormElements'));
const BasicTables = lazy(() => import('../pages/Tables/BasicTables'));
const Alerts = lazy(() => import('../pages/UiElements/Alerts'));
const Avatars = lazy(() => import('../pages/UiElements/Avatars'));
const Badges = lazy(() => import('../pages/UiElements/Badges'));
const Buttons = lazy(() => import('../pages/UiElements/Buttons'));
const Images = lazy(() => import('../pages/UiElements/Images'));
const Videos = lazy(() => import('../pages/UiElements/Videos'));
const LineChart = lazy(() => import('../pages/Charts/LineChart'));
const BarChart = lazy(() => import('../pages/Charts/BarChart'));


/** Redirect that keeps the query string (e.g. ?company=). */
function KeepSearchRedirect({ to }: { to: string }) {
  const { search } = useLocation();
  return <Navigate to={`${to}${search}`} replace />;
}

export default function App() {
  return (
    <Router>
      <ScrollToTop />
      <Suspense fallback={<div className="min-h-screen" />}>
        <Routes>
          {/* Public Landing Routes */}
          <Route element={<LandingLayout />}>
            <Route index element={<LandingHome />} />
            <Route
              path={paths.landing.services}
              element={<LandingServices />}
            />
            <Route path={paths.landing.about} element={<LandingAbout />} />
            <Route path={paths.landing.contact} element={<LandingContact />} />
            <Route
              path={paths.landing.policies}
              element={<LandingPolicies />}
            />
            <Route path={paths.landing.terms} element={<LandingTerms />} />
            <Route path={paths.landing.address} element={<LandingAddress />} />
          </Route>

          {/* Auth Routes */}
          <Route path={paths.auth.signIn} element={<SignIn />} />
          {/* Common guesses for the sign-in address. */}
          <Route path="/login" element={<Navigate to={paths.auth.signIn} replace />} />
          <Route path="/admin/login" element={<Navigate to={paths.auth.signIn} replace />} />
          <Route path={paths.auth.signUp} element={<SignUp />} />
          <Route
            path={paths.auth.forgotPassword}
            element={<ForgotPassword />}
          />
          <Route path={paths.auth.resetPassword} element={<ResetPassword />} />
          {/* Contract signing link (public; the link is the key) */}
          <Route path="/sign/:token" element={<SignContract />} />

          {/* Protected Routes */}
          <Route element={<ProtectedRoute />}>
            <Route element={<AppLayout />}>
              <Route path={paths.dashboard.home} element={<HomeGate />} />
              {/* Employee self-service (no HR permission needed: everything is "me"). */}
              <Route path={paths.hr.me} element={<MySpacePage />} />
              {/* Reviewers (managers) need no HR permission; HR tabs check their own. */}
              <Route path={paths.hr.performance} element={<PerformancePage />} />
              <Route path={paths.reports} element={<Reports />} />

              {/* HR core */}
              <Route element={<PermissionProtectedRoute requiredPermissions={['Employee Management']} />}>
                <Route path={paths.hr.employees} element={<EmployeesPage />} />
                <Route path="/employees/:id" element={<EmployeeProfile />} />
                <Route path={paths.hr.orgChart} element={<OrgChartPage />} />
                <Route path={paths.hr.onboarding} element={<OnboardingPage />} />
                <Route path={paths.hr.requests} element={<HrRequestsPage />} />
                <Route path={paths.hr.assets} element={<AssetsPage />} />
                <Route path={paths.hr.documents} element={<DocumentsPage />} />
                <Route path={paths.hr.offboarding} element={<OffboardingPage />} />
                <Route path={paths.hr.analytics} element={<HrAnalyticsPage />} />
              </Route>
              <Route element={<PermissionProtectedRoute requiredPermissions={['Leave Management']} />}>
                <Route path={paths.hr.leave} element={<LeavePage />} />
              </Route>
              <Route element={<PermissionProtectedRoute requiredPermissions={['Attendance Management']} />}>
                <Route path={paths.hr.attendance} element={<AttendancePage />} />
              </Route>
              <Route element={<PermissionProtectedRoute requiredPermissions={['Payroll Management', 'Employee Sensitive Data']} requireAll />}>
                <Route path={paths.hr.payroll} element={<PayrollPage />} />
                <Route path="/payroll/runs/:id" element={<PayrollRunPage />} />
              </Route>
              <Route path={paths.notifications} element={<NotificationsPage />} />
              <Route path={paths.interviews} element={<InterviewsPage />} />

              {/* Recruiting */}
              <Route path={paths.recruiting.root} element={<CreateCompany />} />
              <Route
                path={paths.recruiting.companySettings}
                element={<CompanySettingsPage />}
              />
              <Route path={paths.recruiting.metaCallback} element={<MetaCallback />} />
              <Route
                element={
                  <PermissionProtectedRoute
                    requiredPermissions={['Mail Management', 'Company Management']}
                    requireAll={false}
                  />
                }
              >
                <Route path={paths.recruiting.integrations} element={<IntegrationsPage />} />
              </Route>
              <Route
                path={paths.recruiting.savedFields}
                element={<SavedFields />}
              />
              <Route
                path={paths.recruiting.savedFieldsCreate}
                element={<CreateSavedField />}
              />
              <Route
                path={patterns.recruiting.savedFieldsPreview}
                element={<SavedFieldsPreview />}
              />
              <Route
                path={paths.recruiting.savedQuestions}
                element={<SavedQuestions />}
              />
              <Route
                element={
                  <PermissionProtectedRoute
                    requiredPermissions={[
                      'Interview Settings Management',
                      'Company Management',
                      'Settings Management',
                    ]}
                    accessLevel="read"
                  />
                }
              >
                {/* Company settings: General, Statuses, Rejection reasons,
                    Interview questions as tabs of one page. */}
                <Route
                  path={`${paths.companySettings.root}/:tab?`}
                  element={<CompanySetupPage />}
                />
              </Route>
              {/* Old addresses of those settings open their tab. */}
              <Route path="/applicants/statuses" element={<KeepSearchRedirect to={paths.applicants.statuses} />} />
              <Route path="/applicants/rejection-reasons" element={<KeepSearchRedirect to={paths.applicants.rejectionReasons} />} />
              <Route path="/jobs/interview-questions" element={<KeepSearchRedirect to={paths.jobs.interviewQuestions} />} />
              <Route
                path={paths.recruiting.interviewSettings}
                element={<Navigate to={paths.jobs.interviewQuestions} replace />}
              />
              {/* AI features: only for people who can change them (the API
                  needs Company Management write). */}
              <Route
                element={
                  <PermissionProtectedRoute
                    requiredPermissions={['Company Management']}
                    accessLevel="write"
                  />
                }
              >
                <Route
                  path={paths.recruiting.aiFeatures}
                  element={<AiFeaturesPage />}
                />
              </Route>
              <Route
                element={
                  <PermissionProtectedRoute
                    requiredPermissions={['Billing Management']}
                    accessLevel="write"
                  />
                }
              >
                <Route
                  path={paths.recruiting.subscription}
                  element={<Subscription />}
                />
                <Route path={paths.recruiting.plans} element={<Plans />} />
                <Route path={paths.recruiting.checkout} element={<Checkout />} />
                <Route path={paths.recruiting.addCard} element={<AddCard />} />
              </Route>
              {/* Companies */}
              <Route path={paths.companies.root} element={<Companies />} />
              <Route path={paths.companies.create} element={<CreateCompany />} />
              <Route path={paths.companies.departments} element={<Departments />} />
              <Route
                path={patterns.companies.preview}
                element={<PreviewCompany />}
              />
              <Route
                path={patterns.companies.createJob}
                element={<CreateJob />}
              />

              {/* Jobs */}
              <Route path={paths.jobs.root} element={<Jobs />} />
              <Route
                path={paths.jobs.offerEditor}
                element={<JobOfferEditorPage />}
              />
              <Route
                path={paths.jobs.contractEditor}
                element={<ContractEditorPage />}
              />
              <Route path={paths.jobs.create} element={<CreateJob />} />
              <Route path={patterns.jobs.preview} element={<PreviewJob />} />

              {/* Applicants */}
              <Route path={paths.applicants.root} element={<Applicants />} />
              <Route
                path={paths.applicants.blueCaller}
                element={<BlueCallerApplicants />}
              />
              {/* Moved to Account settings; old links still land there. */}
              <Route path={paths.applicants.myPages} element={<Navigate to={paths.misc.accountSettingsTab('my-pages')} replace />} />
              <Route
                path={patterns.applicants.page}
                element={<ApplicantDynamicPage />}
              />
              <Route
                path={patterns.applicants.details}
                element={<ApplicantDetails />}
              />
              <Route
                path={patterns.applicants.completedInterview}
                element={<CompletedInterviewDetails />}
              />
              <Route
                path={patterns.applicants.interview}
                element={<InterviewSession />} />
              <Route
                element={
                  <PermissionProtectedRoute
                    requiredPermissions={['Mail Management']}
                    accessLevel="read"
                  />
                }
              >
                <Route
                  path={paths.applicants.mailPreview}
                  element={<MailPreview />}
                />
                <Route path={paths.jobs.offers} element={<JobOffersPage />} />
                <Route path={paths.jobs.contracts} element={<ContractPage />} />
              </Route>

              {/* Admin */}
              <Route
                element={
                  <PermissionProtectedRoute
                    requiredPermissions={[
                      'User Management',
                      'Role Management',
                      'Settings Management',
                    ]}
                    requireAll={false}
                  />
                }
              >
                <Route path={paths.admin.users} element={<Users />} />
                <Route path={paths.admin.userAdd} element={<CreateUser />} />
                <Route
                  path={patterns.admin.userPreview}
                  element={<PreviewUser />}
                />
                <Route path={patterns.admin.userEdit} element={<EditUser />} />
                <Route
                  path={paths.admin.permissions}
                  element={<Permissions />}
                />
                <Route
                  path={patterns.admin.rolePreview}
                  element={<PreviewRole />}
                />
                <Route
                  path={paths.admin.recommendedFields}
                  element={<RecommendedFields />}
                />
                <Route path={paths.admin.adminSettings} element={<AdminSettings />} />
              </Route>

              {/* Admin — Subscription plan feature configuration */}
              <Route
                element={
                  <PermissionProtectedRoute
                    requiredPermissions={['Subscription Plan Management']}
                    accessLevel="read"
                  />
                }
              >
                <Route path={paths.admin.plans} element={<AdminPlansPage />} />
              </Route>

              {/* Support inbox: Super Admins only */}
              <Route element={<RoleProtectedRoute roles={['super admin']} />}>
                <Route
                  path={paths.inquiries.root}
                  element={<InquiriesList />}
                />
                <Route
                  path={patterns.inquiries.preview}
                  element={<InquiryPreview />}
                />
              </Route>

              {/* Promos (admin) */}
              <Route element={<RoleProtectedRoute roles={['admin', 'super admin']} />}>
                <Route path={paths.promos.root} element={<AdminPromoCodes />} />
                <Route
                  path={patterns.promos.detail}
                  element={<AdminPromoCodeDetail />}
                />
                <Route
                  path={paths.promos.commissions}
                  element={<AdminCommissionsReport />}
                />
                <Route
                  path={paths.promos.redemptions}
                  element={<AdminPromoRedemptions />}
                />
              </Route>

              {/* Promos (HR self-service) */}
              <Route element={<RoleProtectedRoute roles={['hr manager', 'hr & payroll manager']} />}>
                <Route path={paths.myPromos.root} element={<MyPromoCodes />} />
                <Route
                  path={paths.myPromos.commissions}
                  element={<MyCommissions />}
                />
                <Route
                  path={paths.myPromos.redemptions}
                  element={<MyPromoRedemptions />}
                />
              </Route>
              <Route
                element={
                  <PermissionProtectedRoute
                    requiredPermissions={['Billing Management']}
                    accessLevel="read"
                  />
                }
              >
                <Route
                  path={paths.recruiting.subscriptionComplete}
                  element={<SubscriptionComplete />}
                />
              </Route>
              {/* Misc */}
              <Route path={paths.misc.profile} element={<UserProfiles />} />
              <Route path={paths.misc.profileEdit} element={<Navigate to={paths.misc.accountSettingsTab('profile')} replace />} />
              <Route
                path={paths.misc.accountSettings}
                element={<AccountSettings />}
              />
              <Route path={`${paths.misc.accountSettings}/:tab`} element={<AccountSettings />} />
              <Route path={paths.misc.support} element={<Support />} />
              <Route path={paths.misc.calendar} element={<Calendar />} />
              <Route path={paths.misc.blank} element={<Blank />} />
              <Route
                path={paths.misc.formElements}
                element={<FormElements />}
              />
              <Route path={paths.misc.basicTables} element={<BasicTables />} />
              <Route path={paths.misc.alerts} element={<Alerts />} />
              <Route path={paths.misc.avatars} element={<Avatars />} />
              <Route path={paths.misc.badge} element={<Badges />} />
              <Route path={paths.misc.buttons} element={<Buttons />} />
              <Route path={paths.misc.images} element={<Images />} />
              <Route path={paths.misc.videos} element={<Videos />} />
              <Route path={paths.misc.lineChart} element={<LineChart />} />
              <Route path={paths.misc.barChart} element={<BarChart />} />
            </Route>
          </Route>

          {/* Fallback */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </Router>
  );
}
