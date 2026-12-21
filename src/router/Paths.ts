export const paths = {
  auth: {
    signIn: '/signin',
    signUp: '/signup',
    forgotPassword: '/forgot-password',
    resetPassword: '/reset-password',
  },

  dashboard: {
    home: '/home',
  },

  reports: '/reports',

  hr: {
    employees: '/employees',
    employee: (id: string) => `/employees/${id}`,
    orgChart: '/org-chart',
    leave: '/leave',
    attendance: '/attendance',
    payroll: '/payroll',
    onboarding: '/onboarding',
    me: '/me',
    performance: '/performance',
    assets: '/assets',
    documents: '/documents',
    offboarding: '/offboarding',
    requests: '/hr-requests',
    analytics: '/hr-analytics',
  },

  landing: {
    home: '/',
    about: '/about',
    services: '/services',
    contact: '/contact',
    policies: '/policies',
    terms: '/terms',
    address: '/address',
  },

  recruiting: {
    root: '/recruiting',
    companySettings: '/recruiting/company-settings',
    // WhatsApp, applicant verification, Telegram, Facebook & Instagram.
    integrations: '/integrations',
    metaCallback: '/integrations/meta/callback',
    // Old "General Settings" page; redirects to jobs.interviewQuestions.
    interviewSettings: '/recruiting/interview-settings',
    aiFeatures: '/ai-features',
    subscription: '/recruiting/subscription',
    plans: '/recruiting/subscription/plans',
    checkout: '/recruiting/subscription/checkout',
    addCard: '/recruiting/subscription/add-card',
    savedFields: '/recruiting/saved-fields',
    savedFieldsCreate: '/recruiting/saved-fields/create',
    savedFieldsPreview: (fieldId: string) =>
      `/recruiting/saved-fields/preview/${fieldId}`,
    savedQuestions: '/recruiting/saved-questions',
    subscriptionComplete: '/recruiting/subscription/cards/complete',
  },

  companies: {
    root: '/companies',
    create: '/company/add',
    departments: '/departments',
    preview: (companyId: string) => `/company/${companyId}`,
    createJob: (companyId: string) => `/company/${companyId}/create-job`,
  },

  jobs: {
    root: '/jobs',
    create: '/create-job',
    preview: (jobId: string) => `/job/${jobId}`,
    offers: '/job-offers',
    contracts: '/job-contracts',
    offerEditor: '/job-offers/editor',
    contractEditor: '/job-contracts/editor',
    // A tab of Company settings (old address: /jobs/interview-questions).
    interviewQuestions: '/company-settings/interview-questions',
  },

  companySettings: {
    root: '/company-settings',
    tab: (tab: string) => `/company-settings/${tab}`,
  },

  applicants: {
    root: '/applicants',
    mobile: '/applicants/mobile',
    blueCaller: '/applicants/blue-caller',
    // Tabs of Company settings (old addresses: /applicants/statuses, /applicants/rejection-reasons).
    statuses: '/company-settings/statuses',
    rejectionReasons: '/company-settings/rejection-reasons',
    myPages: '/applicants/my-pages',
    mailPreview: '/applicants/mail-preview',
    page: (pageName: string) => `/applicants/page/${pageName}`,
    details: (id: string) => `/applicant-details/${id}`,
    completedInterview: (id: string, interviewId: string) =>
      `/applicant-details/${id}/completed-interview/${interviewId}`,
    interview: (id: string, interviewId: string) =>
      `/applicant-details/${id}/interview/${interviewId}`,
  },

  admin: {
    users: '/users',
    userAdd: '/user/add',
    userPreview: (id: string) => `/user/${id}`,
    userEdit: (id: string) => `/user/${id}/edit`,
    permissions: '/permissions',
    rolePreview: (id: string) => `/role/${id}`,
    recommendedFields: '/recommended-fields',
    adminSettings: '/admin-settings',
    plans: '/admin-plans',
  },

  notifications: '/notifications',

  interviews: '/interviews',

  inquiries: {
    root: '/inquiries',
    preview: (id: string) => `/inquiries/${id}`,
  },

  promos: {
    root: '/promos',
    detail: (id: string) => `/promos/${id}`,
    commissions: '/promos/commissions',
    redemptions: '/promos/redemptions',
  },

  myPromos: {
    root: '/my/promos',
    commissions: '/my/commissions',
    redemptions: '/my/redemptions',
  },

  misc: {
    profile: '/profile',
    profileEdit: '/profile/edit',
    accountSettings: '/account-settings',
    accountSettingsTab: (tab: string) => `/account-settings/${tab}`,
    support: '/support',
    calendar: '/calendar',
    blank: '/blank',
    formElements: '/form-elements',
    basicTables: '/basic-tables',
    alerts: '/alerts',
    avatars: '/avatars',
    badge: '/badge',
    buttons: '/buttons',
    images: '/images',
    videos: '/videos',
    lineChart: '/line-chart',
    barChart: '/bar-chart',
  },
} as const;

export const patterns = {
  recruiting: {
    savedFieldsPreview: 'recruiting/saved-fields/preview/:fieldId',
  },

  companies: {
    preview: 'company/:companyId',
    createJob: 'company/:companyId/create-job',
  },

  jobs: {
    preview: 'job/:jobId',
  },

  applicants: {
    page: 'applicants/page/:pageName',
    details: 'applicant-details/:id',
    completedInterview: 'applicant-details/:id/completed-interview/:interviewId',
    interview: 'applicant-details/:id/interview/:interviewId',
  },

  inquiries: {
    preview: 'inquiries/:id',
  },

  promos: {
    detail: 'promos/:id',
  },

  admin: {
    userPreview: 'user/:id',
    userEdit: 'user/:id/edit',
    rolePreview: 'role/:id',
  },
} as const;
