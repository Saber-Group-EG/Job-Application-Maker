import { SidebarProvider, useSidebar } from '../context/SidebarContext';
import { Outlet, useLocation } from 'react-router';
import AppHeader from './AppHeader';
import Backdrop from './Backdrop';
import AppSidebar from './AppSidebar';
import { useLocale } from '../context/LocaleContext';
import { CompanyFilterProvider } from '../context/CompanyFilterContext';
import { QuotaProvider, useQuota } from '../context/QuotaContext';
import QuotaBanner from './QuotaBanner';
import QuotaBlockedScreen from './QuotaBlockedScreen';
import { ErrorBoundary } from '../components/common/ErrorBoundary';
import LoadErrorBanner from './LoadErrorBanner';
import { InlineErrorProvider } from '../context/InlineErrorContext';
import { useNotificationSignals } from '../hooks/useNotificationSignals';

const RENEW_PATH = '/recruiting/subscription';

const LayoutContent: React.FC = () => {
  const { isExpanded, isHovered, isMobileOpen } = useSidebar();
  const { dir } = useLocale();
  const { quotaExceeded } = useQuota();
  const { pathname } = useLocation();
  useNotificationSignals();

  // The renew route stays reachable even while blocked, or the admin
  // could never actually fix the problem.
  if (quotaExceeded && pathname !== RENEW_PATH) {
    return <QuotaBlockedScreen />;
  }

  return (
    <div className="min-h-screen xl:flex">
      <div>
        <AppSidebar />
        <Backdrop />
      </div>
      <div
        className={`w-full transition-all duration-300 ease-in-out flex flex-col min-h-screen min-w-0 ${
          isExpanded || isHovered
            ? dir === 'ltr'
              ? 'lg:pl-[290px]'
              : 'lg:pr-[290px]'
            : dir === 'ltr'
              ? 'lg:pl-[90px]'
              : 'lg:pr-[90px]'
        } ${isMobileOpen ? (dir === 'ltr' ? 'pl-0' : 'pr-0') : ''}`}
      >
        <AppHeader />
        <QuotaBanner />
        <LoadErrorBanner />
        <div className="mx-auto flex-1 min-w-0 w-full max-w-full p-3 sm:p-4 md:p-5 xl:max-w-[1760px]">
          {/* A crash in one page keeps the sidebar; navigating away clears it. */}
          <ErrorBoundary resetKey={pathname}>
            <Outlet />
          </ErrorBoundary>
        </div>
      </div>
    </div>
  );
};

const LayoutContainer: React.FC = () => {
  return (
    <CompanyFilterProvider>
      <QuotaProvider>
        <InlineErrorProvider>
          <LayoutContent />
        </InlineErrorProvider>
      </QuotaProvider>
    </CompanyFilterProvider>
  );
};

const AppLayout: React.FC = () => {
  return (
    <SidebarProvider>
      <LayoutContainer />
    </SidebarProvider>
  );
};

export default AppLayout;
