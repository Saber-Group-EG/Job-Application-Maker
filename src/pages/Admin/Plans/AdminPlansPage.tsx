import { useState } from 'react';
import { Badge, Card, PageShell, Switch, filterSelectClass, ErrorState } from '../../../components/ui/kit';
import { useLocale } from '../../../context/LocaleContext';
import { useAdminPlans, useUpdatePlanFeature } from '../../../hooks/queries/usePlansAdmin';
import type { Plan, PlanBooleanFeature, PlanLimitFeature } from '../../../types/companies';

type Row =
  | { kind: 'section'; label: string }
  | { kind: 'boolean'; label: string; path: string }
  | { kind: 'limit'; label: string; path: string }
  // Email access: one dropdown over emails.sendLimit.allowed (sending on/off)
  // and emails.sendReceive (whether replies are imported).
  | { kind: 'emailMode'; label: string; path: string }
  | {
      kind: 'enum';
      label: string;
      path: string;
      options: { value: string; label: string }[];
    };

function getNode(features: NonNullable<Plan['features']>, path: string): any {
  return path.split('.').reduce((node: any, key) => node?.[key], features);
}

function formatMoney(cents: number, currency: string) {
  return new Intl.NumberFormat('en-EG', {
    style: 'currency',
    currency: currency || 'EGP',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

function LimitCell({
  node,
  label,
  disabled,
  onChangeAllowed,
  onChangeLimit,
}: {
  node: PlanLimitFeature;
  label: string;
  disabled: boolean;
  onChangeAllowed: (allowed: boolean) => void;
  onChangeLimit: (limit: number | null) => void;
}) {
  const { t } = useLocale();
  const [limitText, setLimitText] = useState(
    node.limit == null ? '' : String(node.limit)
  );

  const commitLimit = () => {
    const trimmed = limitText.trim();
    if (trimmed === '') {
      onChangeLimit(0);
      setLimitText('0');
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isNaN(parsed) && parsed >= 0) {
      onChangeLimit(Math.floor(parsed));
    } else {
      setLimitText(node.limit == null ? '' : String(node.limit));
    }
  };

  return (
    <div className="flex flex-col items-center gap-1.5">
      <Switch label={label} checked={node.allowed} disabled={disabled} onChange={onChangeAllowed} />
      {node.allowed && (
        <div className="flex items-center gap-1.5">
          <label className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <input
              type="checkbox"
              className="size-3.5 accent-brand-500"
              checked={node.limit == null}
              disabled={disabled}
              onChange={(e) => onChangeLimit(e.target.checked ? null : 0)}
            />
            {t('unlimitedCheckbox', 'adminPlans')}
          </label>
          {node.limit != null && (
            <input
              type="number"
              min={0}
              value={limitText}
              disabled={disabled}
              onChange={(e) => setLimitText(e.target.value)}
              onBlur={commitLimit}
              aria-label={label}
              className="w-16 rounded-md border border-slate-300 bg-white px-2 py-1 text-center text-xs tabular-nums text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          )}
        </div>
      )}
    </div>
  );
}

export default function AdminPlansPage() {
  const { t } = useLocale();
  const { data: plans = [], isLoading, isError, error, refetch } = useAdminPlans();
  const updateFeature = useUpdatePlanFeature();
  const mutating = updateFeature.isPending;

  const setAllowed = (planId: string, path: string, allowed: boolean) =>
    updateFeature.mutate({ planId, path, allowed });
  const setLimit = (planId: string, path: string, limit: number | null) =>
    updateFeature.mutate({ planId, path, limit });
  const setValue = (planId: string, path: string, value: string) =>
    updateFeature.mutate({ planId, path, value });

  const emailModeOptions = [
    { value: 'disabled', label: t('sendReceiveDisabled', 'adminPlans') },
    { value: 'sendOnly', label: t('sendReceiveSendOnly', 'adminPlans') },
    { value: 'sendReceive', label: t('sendReceiveSendReceive', 'adminPlans') },
  ];
  const getEmailMode = (features: NonNullable<Plan['features']>) => {
    const sendLimit = getNode(features, 'emails.sendLimit') as PlanLimitFeature | undefined;
    if (sendLimit?.allowed === false) return 'disabled';
    return (getNode(features, 'emails.sendReceive') as string | undefined) ?? 'sendOnly';
  };
  // Disabled turns sending off (the backend blocks sends when
  // emails.sendLimit isn't allowed) and stops reply imports.
  const setEmailMode = (plan: Plan, mode: string) => {
    const sendAllowed = getNode(plan.features!, 'emails.sendLimit')?.allowed !== false;
    const sendReceive = mode === 'sendReceive' ? 'sendReceive' : 'sendOnly';
    if (getNode(plan.features!, 'emails.sendReceive') !== sendReceive) {
      setValue(plan._id, 'emails.sendReceive', sendReceive);
    }
    if (sendAllowed !== (mode !== 'disabled')) {
      setAllowed(plan._id, 'emails.sendLimit', mode !== 'disabled');
    }
  };

  const rows: Row[] = [
    { kind: 'section', label: t('sectionApplicants', 'adminPlans') },
    { kind: 'limit', label: t('applicantsTotal', 'adminPlans'), path: 'applicants.total' },
    {
      kind: 'limit',
      label: t('applicantsBulkInsert', 'adminPlans'),
      path: 'applicants.bulkInsert',
    },
    {
      kind: 'limit',
      label: t('applicantsInterviews', 'adminPlans'),
      path: 'applicants.interviews',
    },
    { kind: 'section', label: t('sectionCompanySettings', 'adminPlans') },
    {
      kind: 'limit',
      label: t('csRejectionReasons', 'adminPlans'),
      path: 'companySettings.rejectionReasons',
    },
    {
      kind: 'limit',
      label: t('csInterviewQuestionGroups', 'adminPlans'),
      path: 'companySettings.interviewQuestionGroups',
    },
    {
      kind: 'limit',
      label: t('csApplicantPages', 'adminPlans'),
      path: 'companySettings.applicantPages',
    },
    {
      kind: 'boolean',
      label: t('csCustomStatusManagement', 'adminPlans'),
      path: 'companySettings.customStatusManagement',
    },
    {
      kind: 'limit',
      label: t('csEmailTemplates', 'adminPlans'),
      path: 'companySettings.emailTemplates',
    },
    {
      kind: 'limit',
      label: t('csOfferTemplates', 'adminPlans'),
      path: 'companySettings.offerTemplates',
    },
    {
      kind: 'limit',
      label: t('csContractTemplates', 'adminPlans'),
      path: 'companySettings.contractTemplates',
    },
    { kind: 'section', label: t('sectionDepartments', 'adminPlans') },
    { kind: 'limit', label: t('departmentsLabel', 'adminPlans'), path: 'departments' },
    { kind: 'section', label: t('sectionEmails', 'adminPlans') },
    { kind: 'limit', label: t('emailsSendLimit', 'adminPlans'), path: 'emails.sendLimit' },
    {
      kind: 'enum',
      label: t('emailsEmailType', 'adminPlans'),
      path: 'emails.emailType',
      options: [
        { value: 'personalGmail', label: t('emailTypePersonalGmail', 'adminPlans') },
        { value: 'customDomain', label: t('emailTypeCustomDomain', 'adminPlans') },
      ],
    },
    { kind: 'emailMode', label: t('emailsSendReceive', 'adminPlans'), path: 'emails.sendReceive' },
    { kind: 'section', label: t('sectionContracts', 'adminPlans') },
    { kind: 'boolean', label: t('contractsLabel', 'adminPlans'), path: 'contracts' },
    { kind: 'section', label: t('sectionOffers', 'adminPlans') },
    { kind: 'boolean', label: t('offersLabel', 'adminPlans'), path: 'offers' },
    { kind: 'section', label: t('sectionJobs', 'adminPlans') },
    { kind: 'limit', label: t('jobsPostLimit', 'adminPlans'), path: 'jobs.postLimit' },
    {
      kind: 'boolean',
      label: t('jobsUseSavedFields', 'adminPlans'),
      path: 'jobs.useSavedFields',
    },
    {
      kind: 'boolean',
      label: t('jobsTelegramPosting', 'adminPlans'),
      path: 'jobs.telegramPosting',
    },
    {
      kind: 'boolean',
      label: t('jobsSocialPosting', 'adminPlans'),
      path: 'jobs.socialPosting',
    },
    { kind: 'section', label: t('sectionUsers', 'adminPlans') },
    { kind: 'limit', label: t('usersTotal', 'adminPlans'), path: 'users.total' },
    {
      kind: 'boolean',
      label: t('usersDepartmentLevelAccess', 'adminPlans'),
      path: 'users.departmentLevelAccess',
    },
    { kind: 'section', label: t('sectionWhatsApp', 'adminPlans') },
    { kind: 'boolean', label: t('whatsAppAutomatic', 'adminPlans'), path: 'whatsapp.automatic' },
    ...([
      'applicationReceived',
      'interviewScheduled',
      'offerSent',
      'interviewMissed',
    ] as const).map(
      (key): Row => ({
        kind: 'boolean',
        label: t(`whatsApp${key.charAt(0).toUpperCase()}${key.slice(1)}`, 'adminPlans'),
        path: `whatsapp.${key}`,
      })
    ),
    { kind: 'section', label: t('sectionApplicantVerification', 'adminPlans') },
    { kind: 'boolean', label: t('applicantVerificationEmail', 'adminPlans'), path: 'applicantVerification.email' },
    { kind: 'boolean', label: t('applicantVerificationWhatsapp', 'adminPlans'), path: 'applicantVerification.whatsapp' },
    { kind: 'section', label: t('sectionReports', 'adminPlans') },
    { kind: 'boolean', label: t('reportsOverview', 'adminPlans'), path: 'reports.overview' },
    { kind: 'limit', label: t('reportsSavedCharts', 'adminPlans'), path: 'reports.savedCharts' },
    { kind: 'section', label: t('sectionAi', 'adminPlans') },
    ...([
      'jobFieldGenerator',
      'matchScore',
      'candidateSummary',
      'emailDrafting',
      'nlFilters',
      'interviewQuestionGen',
      'offerGenerator',
      'contractGenerator',
      'cvParse',
      'interviewReview',
      'reportBuilder',
      'jobPostWriter',
      'jdWriter',
    ] as const).map(
      (key): Row => ({
        kind: 'boolean',
        label: t(`feature${key.charAt(0).toUpperCase()}${key.slice(1)}`, 'adminPlans'),
        path: `ai.${key}`,
      })
    ),
  ];

  return (
    <PageShell title={t('listPageTitle', 'adminPlans')}>

      {isLoading ? (
        <div className="space-y-3">
          {[...Array(4)].map((_, i) => (
            <div
              key={i}
              className="h-10 animate-pulse rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-800"
            />
          ))}
        </div>
      ) : isError && plans.length === 0 ? (
        <Card>
          <ErrorState error={error} onRetry={() => refetch()} />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-start">
              <thead>
                <tr>
                  <th className="sticky start-0 z-10 w-64 bg-white p-4 text-start text-sm font-medium text-slate-500 dark:bg-slate-900 dark:text-slate-400" />
                  {plans.map((p) => (
                    <th key={p._id} className="min-w-[220px] p-4 text-center">
                      <div className="flex flex-col items-center">
                        <div className="flex items-center gap-2">
                          <span className="text-base font-semibold text-slate-900 dark:text-white">
                            {p.name}
                          </span>
                          <Badge tone={p.isActive ? 'green' : 'slate'}>
                            {p.isActive ? t('activeYes', 'adminPlans') : t('activeNo', 'adminPlans')}
                          </Badge>
                        </div>
                        <div className="mt-2 text-xl font-semibold tabular-nums text-slate-900 dark:text-white">
                          {formatMoney(p.priceCents, p.currency)}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {t('colRequestQuota', 'adminPlans')}: {p.requestQuota}
                        </div>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, idx) => {
                  if (row.kind === 'section') {
                    return (
                      <tr key={`section-${idx}`} className="border-t border-slate-200 dark:border-slate-800">
                        <td
                          colSpan={plans.length + 1}
                          className="sticky start-0 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-600 dark:bg-slate-800/60 dark:text-slate-300"
                        >
                          {row.label}
                        </td>
                      </tr>
                    );
                  }

                  return (
                    <tr
                      key={row.path}
                      className="border-t border-slate-100 dark:border-slate-800/60"
                    >
                      <td className="sticky start-0 z-10 w-64 min-h-[64px] bg-white p-4 text-sm font-medium text-slate-600 dark:bg-slate-900 dark:text-slate-400">
                        <div className="flex min-h-[36px] items-center">{row.label}</div>
                      </td>
                      {plans.map((p) => {
                        if (!p.features)
                          return <td key={p._id} className="p-4 min-h-[64px]" />;

                        if (row.kind === 'emailMode') {
                          return (
                            <td key={p._id} className="min-h-[64px] p-4">
                              <div className="flex min-h-[36px] items-center justify-center">
                                <select
                                  value={getEmailMode(p.features)}
                                  disabled={mutating}
                                  onChange={(e) => setEmailMode(p, e.target.value)}
                                  aria-label={`${row.label} — ${p.name}`}
                                  className={`${filterSelectClass} py-1.5 text-xs disabled:opacity-60`}
                                >
                                  {emailModeOptions.map((o) => (
                                    <option key={o.value} value={o.value}>
                                      {o.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </td>
                          );
                        }

                        if (row.kind === 'enum') {
                          const current = getNode(p.features, row.path) as string | undefined;
                          return (
                            <td key={p._id} className="min-h-[64px] p-4">
                              <div className="flex min-h-[36px] items-center justify-center">
                                <select
                                  value={current ?? row.options[0].value}
                                  disabled={mutating}
                                  onChange={(e) => setValue(p._id, row.path, e.target.value)}
                                  aria-label={`${row.label} — ${p.name}`}
                                  className={`${filterSelectClass} py-1.5 text-xs disabled:opacity-60`}
                                >
                                  {row.options.map((o) => (
                                    <option key={o.value} value={o.value}>
                                      {o.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </td>
                          );
                        }

                        if (row.kind === 'boolean') {
                          const node = getNode(p.features, row.path) as PlanBooleanFeature;
                          return (
                            <td key={p._id} className="min-h-[64px] p-4">
                              <div className="flex min-h-[36px] items-center justify-center">
                                <Switch
                                  label={`${row.label} — ${p.name}`}
                                  checked={node.allowed}
                                  disabled={mutating}
                                  onChange={(v) => setAllowed(p._id, row.path, v)}
                                />
                              </div>
                            </td>
                          );
                        }

                        const node = getNode(p.features, row.path) as PlanLimitFeature;
                        return (
                          <td key={p._id} className="min-h-[64px] p-4">
                            <div className="flex min-h-[36px] items-center justify-center">
                              <LimitCell
                                node={node}
                                label={`${row.label} — ${p.name}`}
                                disabled={mutating}
                                onChangeAllowed={(v) => setAllowed(p._id, row.path, v)}
                                onChangeLimit={(v) => setLimit(p._id, row.path, v)}
                              />
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </PageShell>
  );
}
