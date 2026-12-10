import { Fragment, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import {
  Ban,
  CalendarDays,
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  MoreVertical,
  Phone,
  Pencil,
  Play,
  RotateCcw,
  Trash2,
  UserX,
  Users,
  Video,
} from 'lucide-react';
import PageMeta from '../../components/common/PageMeta';
import { useLocale } from '../../context/LocaleContext';
import { useAuth } from '../../context/AuthContext';
import { useCompanyFilter } from '../../context/CompanyFilterContext';
import {
  Card,
  CardToolbar,
  EmptyState,
  ErrorState,
  PageShell,
  Pagination,
  SearchInput,
  Segmented,
  filterSelectClass,
  inputClass,
} from '../../components/ui/kit';
import { Dropdown } from '../../components/ui/dropdown/Dropdown';
import {
  companyInterviewsKeys,
  myInterviewsKeys,
  useCompanyInterviews,
  useDeleteInterview,
  useMyInterviews,
  useUpdateInterviewStatus,
  useUsers,
} from '../../hooks/queries';
import { paths } from '../../router/Paths';
import { interviewPercent, passSuggestion } from '../../utils/interviewResult';
import Swal from '../../utils/swal';
import EditInterviewDialog, { type InterviewEdit } from './EditInterviewDialog';
import {
  INTERVIEW_STATUSES,
  type InterviewItem,
  dayEndIso,
  dayKey,
  dayStartIso,
  formatDay,
  formatTime,
  personName,
  relativeDay,
  statusLabel,
  statusStyle,
  typeLabel,
} from './interviewUtils';

type Scope = 'mine' | 'company';
type When = 'future' | 'past';
const PAGE_SIZE = 20;

// All interviews in one place: mine or the company's, upcoming or past,
// with filters and the actions to manage each one.
export default function InterviewsPage() {
  const { t, locale } = useLocale();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const { selectedCompanyId, companyOptions } = useCompanyFilter();

  const canSeeCompany = hasPermission('Interview Management', 'read');
  const canEdit = hasPermission('Interview Management', 'write');

  const [scope, setScope] = useState<Scope>('mine');
  const [when, setWhen] = useState<When>('future');
  const [status, setStatus] = useState('');
  const [interviewer, setInterviewer] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pickedCompany, setPickedCompany] = useState('');
  const [editing, setEditing] = useState<InterviewItem | null>(null);

  // The header's company filter, else this page's own pick, else the only company.
  const companyId =
    selectedCompanyId && selectedCompanyId !== 'all'
      ? selectedCompanyId
      : pickedCompany || (companyOptions.length === 1 ? companyOptions[0].id : '');

  const range = { from: dayStartIso(from), to: dayEndIso(to) };
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
  };

  const mine = useMyInterviews({ direction: when, status: status || undefined, page, limit: PAGE_SIZE, enabled: scope === 'mine', ...range });
  const company = useCompanyInterviews(companyId || null, {
    direction: when,
    status: status || undefined,
    conductedBy: interviewer || undefined,
    page,
    limit: PAGE_SIZE,
    enabled: scope === 'company' && Boolean(companyId),
    ...range,
  });
  const query = scope === 'company' ? company : mine;
  const data = query.data as
    | { interviews?: InterviewItem[]; counts?: Record<string, number>; pagination?: { page: number; totalPages: number; total: number } }
    | undefined;

  const usersData = useUsers({ companies: companyId ? [companyId] : undefined, enabled: canEdit || scope === 'company' }).data;
  const userOptions = useMemo(
    () =>
      ((usersData ?? []) as { _id: string; fullName?: string; email?: string }[])
        .filter((u) => u?._id)
        .sort((a, b) => (a.fullName ?? '').localeCompare(b.fullName ?? '')),
    [usersData]
  );

  const term = search.trim().toLowerCase();
  const items = useMemo(() => {
    const list = data?.interviews ?? [];
    if (!term) return list;
    return list.filter((iv) =>
      [iv.applicant?.fullName, iv.applicant?.email, iv.jobPosition?.name, iv.applicant?.applicantNo != null ? `#${iv.applicant.applicantNo}` : '', personName(iv.conductedBy)]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(term))
    );
  }, [data, term]);

  const counts = data?.counts ?? {};
  const pagination = data?.pagination;
  const filtersOn = Boolean(status || interviewer || from || to || search);

  // ---- actions ----
  const update = useUpdateInterviewStatus();
  const remove = useDeleteInterview();
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: myInterviewsKeys.all });
    queryClient.invalidateQueries({ queryKey: companyInterviewsKeys.all });
  };
  const applicantId = (iv: InterviewItem) => String(iv.applicant?._id ?? '');

  const save = (iv: InterviewItem, changes: InterviewEdit, done?: () => void) =>
    update.mutate(
      { applicantId: applicantId(iv), interviewId: iv.interviewId, data: changes as never },
      {
        onSuccess: () => {
          refresh();
          done?.();
          Swal.fire({ icon: 'success', title: t('updated', 'interview'), timer: 1300, showConfirmButton: false });
        },
      }
    );

  const confirmDelete = async (iv: InterviewItem) => {
    const r = await Swal.fire({
      icon: 'warning',
      title: t('deleteQuestion', 'interview', { name: iv.applicant?.fullName ?? '—' }),
      text: t('deleteConfirmText', 'interview'),
      showCancelButton: true,
      confirmButtonText: t('deleteConfirm', 'interview'),
      cancelButtonText: t('cancel', 'interview'),
      confirmButtonColor: '#ef4444',
    });
    if (!r.isConfirmed) return;
    remove.mutate(
      { applicantId: applicantId(iv), interviewId: iv.interviewId },
      {
        onSuccess: () => {
          refresh();
          Swal.fire({ icon: 'success', title: t('deleted', 'interview'), timer: 1300, showConfirmButton: false });
        },
      }
    );
  };

  const openInterview = (iv: InterviewItem) =>
    navigate(
      iv.status === 'completed'
        ? paths.applicants.completedInterview(applicantId(iv), iv.interviewId)
        : paths.applicants.interview(applicantId(iv), iv.interviewId)
    );

  // ---- render ----
  let lastDay = '';
  const resultsText =
    (pagination?.total ?? items.length) === 1 ? t('resultsOne', 'interview') : t('results', 'interview', { count: pagination?.total ?? items.length });

  return (
    <PageShell title={t('pageTitle', 'interview')} subtitle={t('pageSubtitle', 'interview')}>
      <PageMeta title={t('pageMeta', 'interview')} description={t('pageSubtitle', 'interview')} />

      <Card>
        <CardToolbar>
          <div className="flex w-full flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {canSeeCompany && (
                <Segmented<Scope>
                  ariaLabel={t('pageTitle', 'interview')}
                  value={scope}
                  onChange={(v) => {
                    setScope(v);
                    setInterviewer('');
                    setPage(1);
                  }}
                  options={[
                    { value: 'mine', label: t('myInterviews', 'interview') },
                    { value: 'company', label: t('companyInterviews', 'interview') },
                  ]}
                />
              )}
              <Segmented<When>
                ariaLabel={t('when', 'interview')}
                value={when}
                onChange={reset(setWhen)}
                options={[
                  { value: 'future', label: t('upcoming', 'interview') },
                  { value: 'past', label: t('past', 'interview') },
                ]}
              />
              {scope === 'company' && !(selectedCompanyId && selectedCompanyId !== 'all') && companyOptions.length > 1 && (
                <select
                  aria-label={t('company', 'interview')}
                  className={filterSelectClass}
                  value={pickedCompany}
                  onChange={(e) => reset(setPickedCompany)(e.target.value)}
                >
                  <option value="">{t('noCompanySelected', 'interview')}</option>
                  {companyOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {locale === 'ar' && c.titleAr ? c.titleAr : c.title}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <SearchInput className="min-w-[220px] flex-1 sm:max-w-xs" value={search} onChange={setSearch} placeholder={t('search', 'interview')} />
              <select aria-label={t('status', 'interview')} className={filterSelectClass} value={status} onChange={(e) => reset(setStatus)(e.target.value)}>
                <option value="">{t('allStatuses', 'interview')}</option>
                {INTERVIEW_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {statusLabel(s, t)}
                  </option>
                ))}
              </select>
              {scope === 'company' && (
                <select aria-label={t('interviewer', 'interview')} className={filterSelectClass} value={interviewer} onChange={(e) => reset(setInterviewer)(e.target.value)}>
                  <option value="">{t('allInterviewers', 'interview')}</option>
                  {userOptions.map((u) => (
                    <option key={u._id} value={u._id}>
                      {u.fullName || u.email}
                    </option>
                  ))}
                </select>
              )}
              <label className="flex items-center gap-1.5 text-xs text-slate-500">
                {t('from', 'interview')}
                <input type="date" className={`${inputClass} h-9 w-auto !py-1`} value={from} max={to || undefined} onChange={(e) => reset(setFrom)(e.target.value)} />
              </label>
              <label className="flex items-center gap-1.5 text-xs text-slate-500">
                {t('to', 'interview')}
                <input type="date" className={`${inputClass} h-9 w-auto !py-1`} value={to} min={from || undefined} onChange={(e) => reset(setTo)(e.target.value)} />
              </label>
              {filtersOn && (
                <button
                  type="button"
                  className="text-xs font-medium text-brand-600 hover:underline dark:text-brand-400"
                  onClick={() => {
                    setStatus('');
                    setInterviewer('');
                    setFrom('');
                    setTo('');
                    setSearch('');
                    setPage(1);
                  }}
                >
                  {t('clearFilters', 'interview')}
                </button>
              )}
            </div>
          </div>
        </CardToolbar>

        {/* Count per status */}
        {!query.isLoading && data && (
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
            <span className="me-1 text-xs text-slate-500">{resultsText}</span>
            {Object.entries(counts)
              .filter(([k]) => k !== 'total')
              .map(([s, n]) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => reset(setStatus)(status === s ? '' : s)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-offset-1 ${statusStyle(s).badge} ${status === s ? 'ring-2 ring-brand-400' : ''}`}
                >
                  <span className={`size-1.5 rounded-full ${statusStyle(s).dot}`} />
                  {statusLabel(s, t)}: {n}
                </button>
              ))}
          </div>
        )}

        {scope === 'company' && !companyId ? (
          <EmptyState icon={<CalendarDays className="size-6" />} title={t('noCompanySelected', 'interview')} />
        ) : query.isLoading ? (
          <div className="space-y-2 p-4">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="h-16 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
            ))}
          </div>
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => query.refetch()} />
        ) : items.length === 0 ? (
          filtersOn ? (
            <EmptyState icon={<CalendarDays className="size-6" />} title={t('noResults', 'interview')} />
          ) : (
            <EmptyState
              icon={<CheckCircle2 className="size-6" />}
              title={when === 'future' ? t('noUpcoming', 'interview') : t('noPast', 'interview')}
              text={when === 'future' ? t('allClear', 'interview') : t('nothingToShow', 'interview')}
            />
          )
        ) : (
          <ul className={`divide-y divide-slate-100 dark:divide-slate-800 ${query.isFetching ? 'opacity-70' : ''}`}>
            {items.map((iv) => {
              const day = dayKey(iv.scheduledAt);
              const heading = day !== lastDay;
              lastDay = day;
              return (
                <Fragment key={iv.interviewId}>
                  {heading && (
                    <li className="bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-500 dark:bg-slate-800/50 dark:text-slate-400">
                      {relativeDay(iv.scheduledAt, t) ? `${relativeDay(iv.scheduledAt, t)} · ` : ''}
                      {formatDay(iv.scheduledAt, locale)}
                    </li>
                  )}
                  <InterviewRow
                    iv={iv}
                    showPeople={scope === 'company'}
                    canEdit={canEdit}
                    onOpenApplicant={() => navigate(paths.applicants.details(applicantId(iv)))}
                    onOpenInterview={() => openInterview(iv)}
                    onEdit={() => setEditing(iv)}
                    onStatus={(s) => save(iv, { status: s })}
                    onDelete={() => void confirmDelete(iv)}
                  />
                </Fragment>
              );
            })}
          </ul>
        )}

        {pagination && pagination.totalPages > 1 && (
          <Pagination page={page} totalPages={pagination.totalPages} totalCount={pagination.total} onChange={setPage} busy={query.isFetching} />
        )}
      </Card>

      {editing && (
        <EditInterviewDialog
          interview={editing}
          users={userOptions}
          saving={update.isPending}
          onClose={() => setEditing(null)}
          onSave={(changes) => save(editing, changes, () => setEditing(null))}
        />
      )}
    </PageShell>
  );
}

function InterviewRow({
  iv,
  showPeople,
  canEdit,
  onOpenApplicant,
  onOpenInterview,
  onEdit,
  onStatus,
  onDelete,
}: {
  iv: InterviewItem;
  showPeople: boolean;
  canEdit: boolean;
  onOpenApplicant: () => void;
  onOpenInterview: () => void;
  onEdit: () => void;
  onStatus: (s: string) => void;
  onDelete: () => void;
}) {
  const { t, locale } = useLocale();
  const [menu, setMenu] = useState(false);
  const style = statusStyle(iv.status);
  const TypeIcon = iv.type === 'phone' ? Phone : iv.type === 'video' ? Video : iv.type === 'in-person' ? Users : Clock;
  const active = iv.status === 'scheduled' || iv.status === 'in_progress';
  // Completed and scored: the result and, with a pass mark, Pass or Fail.
  const percent = iv.status === 'completed' ? interviewPercent(iv) : null;
  const suggestion = passSuggestion(percent, iv.passMark);
  const item = 'flex w-full items-center gap-2 px-3 py-2 text-start text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/5';
  const run = (fn: () => void) => () => {
    setMenu(false);
    fn();
  };

  return (
    <li className="flex items-start gap-3 px-4 py-3 hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
      <div className="w-16 shrink-0 pt-0.5 text-sm font-semibold tabular-nums text-slate-800 dark:text-slate-100">{formatTime(iv.scheduledAt, locale)}</div>

      <button type="button" onClick={onOpenApplicant} className="min-w-0 flex-1 text-start">
        <span className="flex flex-wrap items-center gap-2">
          <span className="truncate text-sm font-semibold text-slate-900 hover:underline dark:text-white">{iv.applicant?.fullName ?? '—'}</span>
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ${style.badge}`}>
            <span className={`size-1.5 rounded-full ${style.dot}`} />
            {statusLabel(iv.status, t)}
          </span>
          {percent != null && (
            <span className="text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-200">
              {t('score', 'interview')} {percent}%
            </span>
          )}
          {suggestion && (
            <span
              title={t('suggestionHint', 'interview')}
              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${suggestion === 'pass' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400' : 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-400'}`}
            >
              {t(suggestion === 'pass' ? 'suggestedPass' : 'suggestedFail', 'interview')}
              <span className="font-normal opacity-80"> · {t('passMarkIs', 'interview', { mark: iv.passMark ?? '' })}</span>
            </span>
          )}
        </span>
        <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">
          {iv.applicant?.applicantNo != null && `#${iv.applicant.applicantNo}`}
          {iv.jobPosition?.name && <> · {iv.jobPosition.name}</>}
          {iv.stageName && <> · {iv.stageName}</>}
          {!!iv.questionCount && <> · {t('nQuestionsCount', 'interview', { count: iv.questionCount })}</>}
        </span>
        <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
          {iv.type && (
            <span className="inline-flex items-center gap-1">
              <TypeIcon className="size-3.5" aria-hidden="true" />
              {typeLabel(iv.type, t)}
            </span>
          )}
          {iv.location && (
            <span className="inline-flex min-w-0 max-w-[220px] items-center gap-1" title={iv.location}>
              <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate" dir="auto">{iv.location}</span>
            </span>
          )}
          {showPeople && (
            <span>
              {t('conductedBy', 'interview')}: <span className="text-slate-700 dark:text-slate-300">{personName(iv.conductedBy) || t('unassigned', 'interview')}</span>
              {personName(iv.scheduledBy) && (
                <>
                  {' · '}
                  {t('scheduledBy', 'interview')}: {personName(iv.scheduledBy)}
                </>
              )}
            </span>
          )}
        </span>
      </button>

      <div className="flex shrink-0 items-center gap-1">
        {iv.videoLink && active && (
          <a
            href={iv.videoLink}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium text-brand-600 hover:bg-brand-50 dark:text-brand-400 dark:hover:bg-brand-500/10"
          >
            <Video className="size-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">{t('joinCall', 'interview')}</span>
          </a>
        )}
        <div className="relative">
          <button
            type="button"
            onClick={() => setMenu((v) => !v)}
            aria-label={t('actions', 'interview')}
            aria-expanded={menu}
            className="dropdown-toggle inline-flex size-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <MoreVertical className="size-4" />
          </button>
          <Dropdown isOpen={menu} onClose={() => setMenu(false)} className="end-0 w-56 max-w-none py-1">
            <button type="button" className={item} onClick={run(onOpenApplicant)}>
              <ExternalLink className="size-4 text-slate-400" /> {t('openApplicant', 'interview')}
            </button>
            {iv.status !== 'cancelled' && iv.status !== 'missed' && (
              <button type="button" className={item} onClick={run(onOpenInterview)}>
                <Play className="size-4 text-slate-400" />
                {iv.status === 'completed' ? t('viewResults', 'interview') : active && iv.status === 'in_progress' ? t('openInterview', 'interview') : t('startInterview', 'interview')}
              </button>
            )}
            {canEdit && (
              <>
                <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                <button type="button" className={item} onClick={run(onEdit)}>
                  <Pencil className="size-4 text-slate-400" /> {t('edit', 'interview')}
                </button>
                {iv.status !== 'completed' && (
                  <button type="button" className={item} onClick={run(() => onStatus('completed'))}>
                    <CheckCircle2 className="size-4 text-green-500" /> {t('markCompleted', 'interview')}
                  </button>
                )}
                {iv.status !== 'missed' && (
                  <button type="button" className={item} onClick={run(() => onStatus('missed'))}>
                    <UserX className="size-4 text-orange-500" /> {t('markMissed', 'interview')}
                  </button>
                )}
                {iv.status !== 'cancelled' && (
                  <button type="button" className={item} onClick={run(() => onStatus('cancelled'))}>
                    <Ban className="size-4 text-red-400" /> {t('cancelInterview', 'interview')}
                  </button>
                )}
                {!active && (
                  <button type="button" className={item} onClick={run(() => onStatus('scheduled'))}>
                    <RotateCcw className="size-4 text-blue-500" /> {t('reopen', 'interview')}
                  </button>
                )}
                <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                <button type="button" className={`${item} text-rose-600 dark:text-rose-400`} onClick={run(onDelete)}>
                  <Trash2 className="size-4" /> {t('deleteInterview', 'interview')}
                </button>
              </>
            )}
          </Dropdown>
        </div>
      </div>
    </li>
  );
}
