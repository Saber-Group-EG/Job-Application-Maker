import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';

import {
  BarChart3,
  Briefcase,
  Building2,
  CreditCard,
  Home,
  Inbox,
  Plug,
  ShieldCheck,
  Sparkles,
  UsersRound,
  IdCard,
  CalendarClock,
  Route,
} from 'lucide-react';
import { ChevronDownIcon, HorizontaLDots } from '../icons';
import { useSidebar } from '../context/SidebarContext';
import { useAuth } from '../context/AuthContext';
import { useCompanyFilter } from '../context/CompanyFilterContext';
import { useCompanies } from '../hooks/queries/useCompanies';
import { useMyApplicantPages } from '../hooks/queries/useUsers';
import { useLocale } from '../context/LocaleContext';

type SubItem = {
  name: string;
  tKey?: string;
  path: string;
  pro?: boolean;
  new?: boolean;
  show?: boolean;
  /** Sidebar key of a small heading; a heading is drawn where the group changes. */
  group?: string;
  /** Draws only the group heading, with a small link button to `path` labelled by `tKey`. */
  heading?: boolean;
};

type NavItem = {
  name: string;
  tKey?: string;
  icon: React.ReactNode;
  path?: string;
  subItems?: SubItem[];
  show?: boolean;
  /** Related top-level items share a block; a divider is drawn where the block changes. */
  block?: string;
};

type NavSection = {
  key: string;
  tKey?: string;
  items: NavItem[];
};

const EMPTY_COMPANIES: never[] = [];

const AppSidebar: React.FC = () => {
  const { isExpanded, isMobileOpen, isHovered, setIsHovered } = useSidebar();
  const { hasPermission, user } = useAuth();
  const { t, dir } = useLocale();
  const location = useLocation();
  const { data: companiesData } = useCompanies();
  // A `= []` default would be a fresh array every render while data is
  // undefined, re-running the submenu effect below on every render.
  const companies = companiesData ?? EMPTY_COMPANIES;

  // The support inbox is the platform team's: Super Admins only (not company admins).
  const isSuperAdmin = String(user?.roleId?.name ?? '').toLowerCase() === 'super admin';

  const hasAdminUsageAccess = useMemo(() => {
    const roleName = user?.roleId?.name?.toLowerCase?.();
    return String(roleName) === 'super admin' || String(roleName) === 'admin';
  }, [user]);

  // HR self-service promo sections are shown to HR Managers only (UX-only —
  // the backend enforces the real promo role list).
  const isHrManager = useMemo(() => {
    const roleName = user?.roleId?.name?.toLowerCase?.();
    return String(roleName) === 'hr manager' || String(roleName) === 'hr & payroll manager';
  }, [user]);

  // The signed-in user's own applicant pages across their companies.
  const companyIds = useMemo(
    () => companies.map((c: any) => String(c?._id || '')).filter(Boolean),
    [companies]
  );
  const { data: myPages = [] } = useMyApplicantPages(companyIds, {
    enabled: hasPermission('Applicant Management', 'read'),
  });
  const applicantPageSubItems = useMemo(() => {
    const seen = new Set<string>();
    return myPages
      .filter((p) => {
        if (!p.name || seen.has(p.name)) return false;
        seen.add(p.name);
        return true;
      })
      .map((p) => ({
        name: p.name,
        tKey: undefined as string | undefined,
        path: `/applicants/page/${encodeURIComponent(p.name)}?statuses=${(p.statuses || []).map(encodeURIComponent).join(',')}${p.jobPositions?.length ? `&jobPositions=${p.jobPositions.map(encodeURIComponent).join(',')}` : ''}`,
        pro: false,
        group: 'groupMyPages',
      }));
  }, [myPages]);

  const { isMultiCompany } = useCompanyFilter();
  const hasSingleAssignedCompany = useMemo(() => {
    const roleName = user?.roleId?.name?.toLowerCase?.();
    const isAdminRole = roleName === 'admin' || roleName === 'super admin';
    if (isAdminRole) return false;

    const fromCompanies = Array.isArray(user?.companies)
      ? user.companies
          .map((c: any) =>
            typeof c?.companyId === 'string' ? c.companyId : c?.companyId?._id
          )
          .filter(Boolean)
      : [];

    const fromAssigned = Array.isArray((user as any)?.assignedcompanyId)
      ? (user as any).assignedcompanyId.filter(Boolean)
      : [];

    const mergedIds = Array.from(
      new Set([...fromCompanies, ...fromAssigned].map(String))
    );

    return mergedIds.length === 1;
  }, [user]);

  type OpenSubmenu = { section: string; index: number } | null;
  const [openSubmenu, setOpenSubmenu] = useState<OpenSubmenu>(null);
  const [subMenuHeight, setSubMenuHeight] = useState<Record<string, number>>(
    {}
  );
  const subMenuRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const isActive = useCallback(
    (path: string) => location.pathname === path,
    [location.pathname]
  );

  const can = hasPermission;
  // The AI features API needs Company Management write, so only people who
  // can switch them see the page.
  const canManageAiFeatures = can('Company Management', 'write');

  // One collapsible group per area of the product. A group left with a single
  // visible child is shown as a plain link instead of a one-item submenu.
  const rawItems: NavItem[] = [
    { icon: <Home />, name: 'Home', tKey: 'home', path: '/home', block: 'overview' },
    {
      icon: <UsersRound />,
      name: 'Applicants',
      block: 'hiring',
      tKey: 'applicants',
      subItems: [
        {
          name: 'All Applicants',
          tKey: 'allApplicants',
          path: '/applicants',
          show: can('Applicant Management', 'read'),
        },
        {
          name: 'Interviews',
          tKey: 'interviews',
          path: '/interviews',
        },
        {
          name: 'Manage my pages',
          tKey: 'manageShort',
          path: '/account-settings/my-pages',
          show: can('Applicant Management', 'read'),
          group: 'groupMyPages',
          heading: true,
        },
        ...applicantPageSubItems,
      ],
    },
    {
      icon: <Briefcase />,
      name: 'Jobs & Hiring',
      block: 'hiring',
      tKey: 'jobsHiring',
      subItems: [
        {
          name: 'Jobs',
          tKey: 'jobs',
          path: '/jobs',
          show: can('Job Position Management', 'read'),
        },
        {
          name: 'Job Offers',
          tKey: 'jobOffers',
          path: '/job-offers',
          show: can('Offer Management', 'read'),
        },
        {
          name: 'Job Contracts',
          tKey: 'jobContracts',
          path: '/job-contracts',
          show: can('Contract Management', 'read'),
        },
      ],
    },
    {
      icon: <Inbox />,
      name: 'Communication',
      block: 'hiring',
      tKey: 'sectionCommunication',
      subItems: [
        {
          name: 'Mail Inbox',
          tKey: 'mailPreview',
          path: '/applicants/mail-preview',
          show: can('Mail Management', 'read'),
        },
        {
          name: 'Support Inbox',
          tKey: 'inquiryPreview',
          path: '/inquiries',
          show: isSuperAdmin,
        },
        {
          name: 'Mail Settings',
          tKey: 'mailSettings',
          path: '/recruiting/company-settings',
          show: can('Mail Management', 'read'),
        },
      ],
    },
    // HR lives in its own block, split by what the person is doing:
    // the people themselves, their time and pay, and joining/leaving.
    {
      icon: <IdCard />,
      name: 'People',
      block: 'hr',
      tKey: 'sectionPeople',
      subItems: [
        { name: 'Employees', tKey: 'employees', path: '/employees', show: can('Employee Management', 'read') },
        { name: 'Org chart', tKey: 'orgChart', path: '/org-chart', show: can('Employee Management', 'read') },
        { name: 'Employee requests', tKey: 'employeeRequests', path: '/hr-requests', show: can('Employee Management', 'read') },
        { name: 'Documents', tKey: 'employeeDocuments', path: '/documents', show: can('Employee Management', 'read') },
        { name: 'Assets', tKey: 'assets', path: '/assets', show: can('Employee Management', 'read') },
        { name: 'HR analytics', tKey: 'hrAnalytics', path: '/hr-analytics', show: can('Employee Management', 'read') },
      ],
    },
    {
      icon: <CalendarClock />,
      name: 'Time & pay',
      block: 'hr',
      tKey: 'sectionTimePay',
      subItems: [
        { name: 'Attendance', tKey: 'attendance', path: '/attendance', show: can('Attendance Management', 'read') },
        { name: 'Leave', tKey: 'leave', path: '/leave', show: can('Leave Management', 'read') },
        {
          name: 'Payroll',
          tKey: 'payroll',
          path: '/payroll',
          show: can('Payroll Management', 'read') && can('Employee Sensitive Data', 'read'),
        },
      ],
    },
    {
      icon: <Route />,
      name: 'Employee journey',
      block: 'hr',
      tKey: 'sectionJourney',
      subItems: [
        { name: 'Onboarding', tKey: 'onboarding', path: '/onboarding', show: can('Onboarding Management', 'read') },
        {
          name: 'Performance',
          tKey: 'performance',
          path: '/performance',
          show: can('Performance Management', 'read') || can('Employee Management', 'read'),
        },
        { name: 'Offboarding', tKey: 'offboarding', path: '/offboarding', show: can('Employee Management', 'read') },
      ],
    },
    { icon: <BarChart3 />, name: 'Reports', tKey: 'reports', path: '/reports', show: can('Applicant Management', 'read'), block: 'company' },
    {
      icon: <Building2 />,
      name: 'Organization',
      block: 'company',
      tKey: 'sectionOrganization',
      subItems: [
        {
          name: 'Companies',
          tKey: hasSingleAssignedCompany ? 'companyData' : 'companies',
          path: '/companies',
          // One company: no Companies list (its profile opens from Company settings).
          show: can('Company Management', 'read') && isMultiCompany,
        },
        {
          // General defaults, statuses, rejection reasons, interview questions.
          name: 'Company Settings',
          tKey: 'companySettings',
          path: '/company-settings',
          show:
            can('Company Management', 'read') ||
            can('Settings Management', 'read') ||
            can('Interview Settings Management', 'read'),
        },
        {
          name: 'Departments',
          tKey: 'departments',
          path: '/departments',
          show: can('Company Management', 'read'),
        },
        {
          name: 'Users',
          tKey: 'users',
          path: '/users',
          show: can('User Management', 'read'),
        },
        {
          name: 'Permissions & Roles',
          tKey: 'permissionsRoles',
          path: '/permissions',
          show: can('Role Management', 'read'),
        },
      ],
    },
    {
      icon: <Plug />,
      name: 'Integrations',
      block: 'tools',
      tKey: 'integrations',
      path: '/integrations',
      show: can('Mail Management', 'read') || can('Company Management', 'read'),
    },
    {
      icon: <Sparkles />,
      name: 'AI Features',
      block: 'tools',
      tKey: 'aiFeatures',
      path: '/ai-features',
      show: canManageAiFeatures,
    },
    {
      icon: <CreditCard />,
      name: 'Billing & Growth',
      block: 'tools',
      tKey: 'sectionBilling',
      subItems: [
        {
          name: 'Subscription',
          tKey: 'subscription',
          path: '/recruiting/subscription',
          show: can('Billing Management', 'write'),
        },
        {
          name: 'My Promo Codes',
          tKey: 'myPromos',
          path: '/my/promos',
          show: isHrManager,
        },
        {
          name: 'My Commissions',
          tKey: 'myCommissions',
          path: '/my/commissions',
          show: isHrManager,
        },
        {
          name: 'My Redemptions',
          tKey: 'myRedemptions',
          path: '/my/redemptions',
          show: isHrManager,
        },
      ],
    },
    {
      icon: <ShieldCheck />,
      name: 'Platform Admin',
      block: 'admin',
      tKey: 'sectionPlatform',
      subItems: [
        {
          name: 'Company Usage',
          tKey: 'companyUsage',
          path: '/admin-settings',
          show: hasAdminUsageAccess,
        },
        {
          name: 'Plans',
          tKey: 'adminPlans',
          path: '/admin-plans',
          show: can('Subscription Plan Management', 'read'),
        },
        {
          name: 'Promo Codes',
          tKey: 'promoCodes',
          path: '/promos',
          show: hasAdminUsageAccess,
        },
        {
          name: 'Commissions',
          tKey: 'Commissions',
          path: '/promos/commissions',
          show: hasAdminUsageAccess,
        },
        {
          name: 'Redemptions',
          tKey: 'redemptions',
          path: '/promos/redemptions',
          show: hasAdminUsageAccess,
        },
      ],
    },
  ];

  // Employee self-service accounts (HR item 8) see only their own space.
  const isEmployeeAccount = (user?.roleId as { name?: string } | undefined)?.name === 'Employee';
  const sourceItems: NavItem[] = isEmployeeAccount
    ? [{ icon: <IdCard />, name: 'My space', tKey: 'mySpace', path: '/me', block: 'overview' }]
    : rawItems;

  const navItems: NavItem[] = sourceItems.flatMap((item) => {
    if (!item.subItems) return item.show === false ? [] : [item];
    const visible = item.subItems.filter((s) => s.show !== false);
    if (visible.length === 0) return [];
    if (visible.length === 1) {
      const [only] = visible;
      return [
        { icon: item.icon, name: only.name, tKey: only.tKey, path: only.path, block: item.block },
      ];
    }
    return [{ ...item, subItems: visible }];
  });
  // Each block of related items is its own section; a rule is drawn between sections.
  const sections: NavSection[] = [];
  navItems.forEach((item) => {
    const key = item.block ?? 'main';
    const last = sections[sections.length - 1];
    if (last && last.key === key) last.items.push(item);
    else sections.push({ key, items: [item] });
  });

  // Open the group that holds the current page, once per navigation. It runs
  // again only when the page changes (or when "My pages" arrive after a
  // refresh), so a group the user closed stays closed while they stay on
  // the page. The "Manage my pages" heading links to account settings
  // and must not open the Applicants group.
  const autoOpenedFor = useRef<string | null>(null);
  useEffect(() => {
    if (autoOpenedFor.current === location.pathname) return;
    let matched: OpenSubmenu = null;
    sections.forEach((section) => {
      section.items.forEach((nav, index) => {
        nav.subItems?.forEach((subItem) => {
          if (subItem.heading) return;
          if (isActive(subItem.path.split('?')[0])) {
            matched = { section: section.key, index };
          }
        });
      });
    });
    if (!matched) {
      // A page outside every group closes the open one. Not remembered, so a
      // "My pages" link still opens its group once the pages load.
      autoOpenedFor.current = null;
      setOpenSubmenu(null);
      return;
    }
    autoOpenedFor.current = location.pathname;
    const next = matched as { section: string; index: number };
    setOpenSubmenu((prev) =>
      prev && prev.section === next.section && prev.index === next.index ? prev : next
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname, applicantPageSubItems.length]);

  // Measure the open submenu, and measure again whenever its contents change
  // size: after a refresh the menu opens before "My pages" have loaded, and a
  // height taken only once would cut off the pages that arrive later.
  useEffect(() => {
    if (openSubmenu === null) return;
    const key = `${openSubmenu.section}-${openSubmenu.index}`;
    const el = subMenuRefs.current[key];
    if (!el) return;
    const measure = () =>
      setSubMenuHeight((prevHeights) =>
        prevHeights[key] === el.scrollHeight ? prevHeights : { ...prevHeights, [key]: el.scrollHeight }
      );
    measure();
    const inner = el.firstElementChild;
    if (!inner || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(inner);
    return () => observer.disconnect();
  }, [openSubmenu, isExpanded, isHovered, isMobileOpen]);

  const handleSubmenuToggle = (index: number, menuType: string) => {
    setOpenSubmenu((prevOpenSubmenu) => {
      if (
        prevOpenSubmenu &&
        prevOpenSubmenu.section === menuType &&
        prevOpenSubmenu.index === index
      ) {
        return null;
      }
      return { section: menuType, index };
    });
  };

  const renderMenuItems = (items: NavItem[], menuType: string) => {
    return (
      <ul className="flex flex-col gap-4">
        {items.map((nav, index) => {
          const visibleSubItems = nav.subItems;

          return (
            <li key={nav.name}>
              {visibleSubItems ? (
                <>
                  <button
                    onClick={() => handleSubmenuToggle(index, menuType)}
                    className={`menu-item group ${
                      openSubmenu?.section === menuType &&
                      openSubmenu?.index === index
                        ? 'menu-item-active'
                        : 'menu-item-inactive'
                    } cursor-pointer ${
                      !isExpanded && !isHovered
                        ? 'lg:justify-center'
                        : 'lg:justify-start'
                    }`}
                  >
                    <span
                      className={`menu-item-icon-size  ${
                        openSubmenu?.section === menuType &&
                        openSubmenu?.index === index
                          ? 'menu-item-icon-active'
                          : 'menu-item-icon-inactive'
                      }`}
                    >
                      {nav.icon}
                    </span>
                    {(isExpanded || isHovered || isMobileOpen) && (
                      <span className="menu-item-text">
                        {t(nav.tKey ?? nav.name)}
                      </span>
                    )}
                    {(isExpanded || isHovered || isMobileOpen) && (
                      <ChevronDownIcon
                        className={`${dir === 'ltr' ? 'ml-auto' : 'mr-auto'} w-5 h-5 transition-transform duration-200 ${
                          openSubmenu?.section === menuType &&
                          openSubmenu?.index === index
                            ? 'rotate-180 text-brand-500'
                            : ''
                        }`}
                      />
                    )}
                  </button>
                  {(isExpanded || isHovered || isMobileOpen) && (
                    <div
                      ref={(el) => {
                        subMenuRefs.current[`${menuType}-${index}`] = el;
                      }}
                      className="overflow-hidden transition-all duration-300"
                      style={{
                        height:
                          openSubmenu?.section === menuType &&
                          openSubmenu?.index === index
                            ? `${subMenuHeight[`${menuType}-${index}`]}px`
                            : '0px',
                      }}
                    >
                      <ul
                        className={`mt-2 space-y-1 ${dir === 'ltr' ? 'ml-9' : 'mr-9'}`}
                      >
                        {visibleSubItems.map((subItem, subIndex) => (
                          <li key={subItem.path}>
                            {subItem.group && subItem.group !== visibleSubItems[subIndex - 1]?.group && (
                              <div className="flex items-center justify-between gap-2 px-3 pb-1 pt-3">
                                <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500">
                                  {t(subItem.group)}
                                </p>
                                {subItem.heading && (
                                  <Link
                                    to={subItem.path}
                                    title={t('manageMyPages')}
                                    className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                                      isActive(subItem.path)
                                        ? 'bg-brand-500 text-white'
                                        : 'bg-gray-100 text-gray-600 hover:bg-brand-50 hover:text-brand-500 dark:bg-white/5 dark:text-gray-300 dark:hover:bg-brand-500/15 dark:hover:text-brand-400'
                                    }`}
                                  >
                                    {t(subItem.tKey ?? subItem.name)}
                                  </Link>
                                )}
                              </div>
                            )}
                            {!subItem.heading && (
                              <Link
                                to={subItem.path}
                                className={`menu-dropdown-item ${
                                  isActive(subItem.path)
                                    ? 'menu-dropdown-item-active'
                                    : 'menu-dropdown-item-inactive'
                                }`}
                              >
                                {t(subItem.tKey ?? subItem.name)}
                                <span
                                  className={`flex items-center gap-1 ${dir === 'ltr' ? 'ml-auto' : 'mr-auto'}`}
                                >
                                  {subItem.new && (
                                    <span
                                      className={`${dir === 'ltr' ? 'ml-auto' : 'mr-auto'} ${
                                        isActive(subItem.path)
                                          ? 'menu-dropdown-badge-active'
                                          : 'menu-dropdown-badge-inactive'
                                      } menu-dropdown-badge`}
                                    >
                                      {t('new')}
                                    </span>
                                  )}
                                  {subItem.pro && (
                                    <span
                                      className={`${dir === 'ltr' ? 'ml-auto' : 'mr-auto'} ${
                                        isActive(subItem.path)
                                          ? 'menu-dropdown-badge-active'
                                          : 'menu-dropdown-badge-inactive'
                                      } menu-dropdown-badge`}
                                    >
                                      {t('pro')}
                                    </span>
                                  )}
                                </span>
                              </Link>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              ) : (
                nav.path && (
                  <Link
                    to={nav.path}
                    className={`menu-item group ${
                      isActive(nav.path)
                        ? 'menu-item-active'
                        : 'menu-item-inactive'
                    }`}
                  >
                    <span
                      className={`menu-item-icon-size ${
                        isActive(nav.path)
                          ? 'menu-item-icon-active'
                          : 'menu-item-icon-inactive'
                      }`}
                    >
                      {nav.icon}
                    </span>
                    {(isExpanded || isHovered || isMobileOpen) && (
                      <span className="menu-item-text">
                        {t(nav.tKey ?? nav.name)}
                      </span>
                    )}
                  </Link>
                )
              )}
            </li>
          );
        })}
      </ul>
    );
  };

  return (
    <aside
      className={`fixed mt-16 flex flex-col lg:mt-0 top-0 pwa:max-lg:pt-[env(safe-area-inset-top)] px-5 ${dir === 'ltr' ? 'left-0' : 'right-0'} bg-white dark:bg-gray-900 dark:border-gray-800 text-gray-900 h-screen transition-all duration-300 ease-in-out z-50 ${dir === 'ltr' ? 'border-r' : 'border-l'} border-gray-200
        ${
          isExpanded || isMobileOpen
            ? 'w-[290px]'
            : isHovered
              ? 'w-[290px]'
              : 'w-[90px]'
        }
        ${isMobileOpen ? 'translate-x-0' : dir === 'ltr' ? '-translate-x-full' : 'translate-x-full'}
        lg:translate-x-0`}
      onMouseEnter={() => !isExpanded && setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div
        className={`py-8 ${dir === 'ltr' ? 'ml-5' : 'mr-5'} flex ${
          !isExpanded && !isHovered ? 'lg:justify-center' : 'justify-start'
        }`}
      >
        <Link to="/">
          {isExpanded || isHovered || isMobileOpen ? (
            <>
              <img
                className="dark:hidden"
                src="/images/logo/auth-logo.png"
                alt="Logo"
                width={200}
                height={30}
              />
              <img
                className="hidden dark:block"
                src="/images/logo/auth-logo.png"
                alt="Logo"
                width={200}
                height={30}
              />
            </>
          ) : (
            <img
              src="/images/logo/auth-logo.png"
              alt="Logo"
              width={200}
              height={30}
            />
          )}
        </Link>
      </div>
      <div className="flex flex-col overflow-y-auto duration-300 ease-linear no-scrollbar">
        <nav className="mb-6">
          <div className="flex flex-col">
            {sections.map((section, sectionIndex) => (
              <div key={section.key}>
                {sectionIndex > 0 && (
                  <div
                    role="separator"
                    className="-mx-5 my-5 border-t border-gray-300 dark:border-gray-700"
                  />
                )}
                {section.tKey && (
                  <h2
                    className={`mb-3 text-xs uppercase flex leading-[20px] text-gray-400 ${
                      !isExpanded && !isHovered && !isMobileOpen
                        ? 'lg:justify-center'
                        : 'justify-start'
                    }`}
                  >
                    {isExpanded || isHovered || isMobileOpen ? (
                      t(section.tKey)
                    ) : (
                      <HorizontaLDots className="size-6" />
                    )}
                  </h2>
                )}
                {renderMenuItems(section.items, section.key)}
              </div>
            ))}
          </div>
        </nav>
      </div>
    </aside>
  );
};

export default AppSidebar;
