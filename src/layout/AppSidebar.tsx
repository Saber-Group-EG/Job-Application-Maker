import { useCallback, useMemo } from 'react';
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
} from 'lucide-react';
import { HorizontaLDots } from '../icons';
import { useSidebar } from '../context/SidebarContext';
import { useAuth } from '../context/AuthContext';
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

  const hasAdminUsageAccess = useMemo(() => {
    const roleName = user?.roleId?.name?.toLowerCase?.();
    return String(roleName) === 'super admin' || String(roleName) === 'admin';
  }, [user]);

  // HR self-service promo sections are shown to HR Managers only (UX-only —
  // the backend enforces the real promo role list).
  const isHrManager = useMemo(() => {
    const roleName = user?.roleId?.name?.toLowerCase?.();
    return String(roleName) === 'hr manager';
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

  const isActive = useCallback(
    (path: string) => location.pathname === path,
    [location.pathname]
  );

  const can = hasPermission;
  // The AI features API needs Company Management write, so only people who
  // can switch them see the page.
  const canManageAiFeatures = can('Company Management', 'write');

  // One group per area of the product. A group left with a single visible
  // child is shown as a plain link.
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
          name: 'Manage my pages',
          tKey: 'manageShort',
          path: '/applicants/my-pages',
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
          show: can('Inquiry Management', 'read'),
        },
        {
          name: 'Mail Settings',
          tKey: 'mailSettings',
          path: '/recruiting/company-settings',
          show: can('Mail Management', 'read'),
        },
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
          show: can('Company Management', 'read'),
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

  const navItems: NavItem[] = rawItems.flatMap((item) => {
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

  // Every area is a heading with its links always visible, like the mobile
  // app's More screen. Collapsed to icons, an area is one icon that opens its
  // first link.
  const renderMenuItems = (items: NavItem[]) => {
    const open = isExpanded || isHovered || isMobileOpen;
    return (
      <ul className="flex flex-col gap-5">
        {items.map((nav) => {
          const links = nav.subItems?.filter((l) => !l.heading);
          const target = nav.path ?? links?.[0]?.path;
          const active = nav.path ? isActive(nav.path) : Boolean(links?.some((l) => isActive(l.path)));
          const iconClass = `menu-item-icon-size ${active ? 'menu-item-icon-active' : 'menu-item-icon-inactive'}`;

          if (!nav.subItems || !open) {
            return (
              <li key={nav.name}>
                {target && (
                  <Link
                    to={target}
                    title={open ? undefined : t(nav.tKey ?? nav.name)}
                    className={`menu-item group ${active ? 'menu-item-active' : 'menu-item-inactive'} ${open ? '' : 'lg:justify-center'}`}
                  >
                    <span className={iconClass}>{nav.icon}</span>
                    {open && <span className="menu-item-text">{t(nav.tKey ?? nav.name)}</span>}
                  </Link>
                )}
              </li>
            );
          }

          const subItems = nav.subItems;
          return (
            <li key={nav.name}>
              <h3 className="mb-2 px-3 text-xs font-semibold uppercase leading-[20px] tracking-wide text-gray-400">
                {t(nav.tKey ?? nav.name)}
              </h3>
              <ul className="space-y-1">
                {subItems.map((subItem, subIndex) => (
                  <li key={subItem.path}>
                    {subItem.group && subItem.group !== subItems[subIndex - 1]?.group && (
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
                          isActive(subItem.path) ? 'menu-dropdown-item-active' : 'menu-dropdown-item-inactive'
                        }`}
                      >
                        {t(subItem.tKey ?? subItem.name)}
                        <span className={`flex items-center gap-1 ${dir === 'ltr' ? 'ml-auto' : 'mr-auto'}`}>
                          {subItem.new && (
                            <span
                              className={`${isActive(subItem.path) ? 'menu-dropdown-badge-active' : 'menu-dropdown-badge-inactive'} menu-dropdown-badge`}
                            >
                              {t('new')}
                            </span>
                          )}
                          {subItem.pro && (
                            <span
                              className={`${isActive(subItem.path) ? 'menu-dropdown-badge-active' : 'menu-dropdown-badge-inactive'} menu-dropdown-badge`}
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
                {renderMenuItems(section.items)}
              </div>
            ))}
          </div>
        </nav>
      </div>
    </aside>
  );
};

export default AppSidebar;
