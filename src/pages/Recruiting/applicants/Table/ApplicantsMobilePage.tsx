import { describeError } from '../../../../lib/userErrors';
import { useState, useMemo, useEffect, useRef } from "react";
import { useNavigate } from "react-router";
import { useLocation } from "react-router-dom";
import { useApplicantsTable } from "../../../../hooks/queries/useApplicantsTable";
import type { ApplicantTableRow } from "../../../../services/applicantsTableService";
import { useDebounce } from "../../../../hooks/useDebounce";
import { useCompanies } from "../../../../hooks/queries/useCompanies";
import { useJobPositions, useJobPosition } from "../../../../hooks/queries/useJobPositions";
import { useAuth } from "../../../../context/AuthContext";
import { useLocale } from "../../../../context/LocaleContext";
import { useCompanyFilter } from "../../../../context/CompanyFilterContext";
import LoadingSpinner from "../../../../components/common/LoadingSpinner";
import { toPlainString } from "../../../../utils/strings";
import { formatSourceLabel } from "../../../../utils/publicJobLinks";
import { paths } from "../../../../router/Paths";
import CustomFilterModal from "../../../../components/modals/CustomFilterModal";
import Swal from '../../../../utils/swal';
import BulkMessageModal from '../../../../components/modals/BulkMessageModal';
import { useDeleteApplicant, useUpdateApplicantStatus } from '../../../../hooks/queries/useApplicants';

// Icons
import { 
  Search, 
  RefreshCw, 
  ChevronDown, 
  ChevronUp,
  Mail,
  Phone,
  Calendar,
  Briefcase,
  Building2,
  Users,
  CheckCircle2,
  XCircle,
  Clock,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  X,
Trash2,
  Send,
  ArrowUpDown,
  SlidersHorizontal,
  Download,
  ExternalLink,
  UserPlus,
  Flag,
  Upload,
} from 'lucide-react';
import { statusLabel, useStatusLabels } from '../../../../utils/statusLabel';

const MOBILE_FILTERS_STORAGE_KEY = 'applicants_mobile_filters';

const toStringArray = (value: any): string[] => {
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  if (typeof value === 'string' && value) return [value];
  return [];
};

type StatusEntry = { _id?: unknown; id?: unknown; name?: unknown };

const statusIdOf = (value: unknown): string => {
  if (typeof value === 'string') return value.trim();
  if (value && typeof value === 'object') {
    const ref = value as { _id?: unknown; id?: unknown };
    return String(ref._id ?? ref.id ?? '').trim();
  }
  return '';
};

const statusEntriesOf = (value: unknown): StatusEntry[] =>
  Array.isArray(value)
    ? (value.filter((entry) => entry && typeof entry === 'object') as StatusEntry[])
    : [];

const readPersistedMobileFilters = () => {
  try {
    const rawSession = sessionStorage.getItem(MOBILE_FILTERS_STORAGE_KEY);
    const rawLocal = rawSession
      ? null
      : localStorage.getItem(MOBILE_FILTERS_STORAGE_KEY);
    const raw = rawSession || rawLocal;
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      query: typeof parsed?.query === 'string' ? parsed.query : '',
      companyFilters: toStringArray(parsed?.companyFilters),
      jobFilters: toStringArray(parsed?.jobFilters),
      statusFilters: toStringArray(parsed?.statusFilters),
      genderFilters: toStringArray(parsed?.genderFilters),
      sourceFilters: toStringArray(parsed?.sourceFilters),
      pageIndex:
        typeof parsed?.pageIndex === 'number' && parsed.pageIndex >= 0
          ? parsed.pageIndex
          : 0,
      pageSize:
        typeof parsed?.pageSize === 'number' && parsed.pageSize > 0
          ? parsed.pageSize
          : 10,
      submittedDesc:
        typeof parsed?.submittedDesc === 'boolean' ? parsed.submittedDesc : true,
    };
  } catch {
    return {
      query: '',
      companyFilters: [] as string[],
      jobFilters: [] as string[],
      statusFilters: [] as string[],
      genderFilters: [] as string[],
      sourceFilters: [] as string[],
      pageIndex: 0,
      pageSize: 10,
      submittedDesc: true,
    };
  }
};

type ApplicantsMobilePageProps = {
  // Fixed filters of a saved applicants page (e.g. "Rejected").
  onlyStatus?: string | string[];
  onlyJobPositions?: string[];
  companyIdOverride?: string | string[];
};

export default function ApplicantsMobilePage({
  onlyStatus,
  onlyJobPositions,
  companyIdOverride,
}: ApplicantsMobilePageProps = {}): JSX.Element {
  const navigate = useNavigate();
  const canImport = useAuth().hasPermission('Applicant Management', 'create');
  const location = useLocation();
  const unseenMode = useMemo(() => {
    const value = new URLSearchParams(location.search).get('unseen');
    return value === '1' || value === 'true';
  }, [location.search]);
  const [initialMobileFilters] = useState(() => readPersistedMobileFilters());

  // Lazy image loader with enhanced features
  function LazyImage({ src, alt, className, fallback }: { src?: string | null; alt?: string; className?: string; fallback?: string }) {
    const imgRef = useRef<HTMLImageElement | null>(null);
    const seenImagesRef = useRef<Set<string>>((globalThis as any).__seenApplicantImages || new Set<string>());
    const [visible, setVisible] = useState<boolean>(() => !!src && seenImagesRef.current.has(String(src)));
    const [error, setError] = useState(false);

    if (!(globalThis as any).__seenApplicantImages) (globalThis as any).__seenApplicantImages = seenImagesRef.current;

    useEffect(() => {
      if (!src || error) return;
      if (visible) return;
      
      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              setVisible(true);
              if (src) seenImagesRef.current.add(String(src));
              observer.disconnect();
            }
          });
        },
        { rootMargin: "50px", threshold: 0.1 }
      );

      if (imgRef.current) observer.observe(imgRef.current);
      return () => observer.disconnect();
    }, [src, visible, error]);

    if (!src || error) {
      return (
        <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 text-slate-400 dark:from-slate-800 dark:to-slate-700">
          <span className="text-2xl font-bold">{fallback || '?'}</span>
        </div>
      );
    }

    return (
      <img
        ref={imgRef}
        src={visible ? src : undefined}
        data-src={src}
        alt={alt || ''}
        loading="lazy"
        className={className}
        onError={() => setError(true)}
      />
    );
  }

  const { selectedCompanyId } = useCompanyFilter();
  const [query, setQuery] = useState(unseenMode ? '' : initialMobileFilters.query);
  const companyFilters = useMemo(() => selectedCompanyId ? [selectedCompanyId] : [] as string[], [selectedCompanyId]);
  const [jobFilters, setJobFilters] = useState<string[]>(
    unseenMode ? [] : initialMobileFilters.jobFilters
  );
  const [statusFilters, setStatusFilters] = useState<string[]>(
    unseenMode ? [] : initialMobileFilters.statusFilters
  );
  const [genderFilters, setGenderFilters] = useState<string[]>(
    unseenMode ? [] : initialMobileFilters.genderFilters
  );
  const [sourceFilters, setSourceFilters] = useState<string[]>(
    unseenMode ? [] : initialMobileFilters.sourceFilters
  );
  const [customFilterOpen, setCustomFilterOpen] = useState(false);
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [customFilters, setCustomFilters] = useState<Array<any>>(() => {
    if (unseenMode) return [];
    try {
      const raw = sessionStorage.getItem('applicants_table_state');
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed && Array.isArray(parsed.customFilters) ? parsed.customFilters : [];
    } catch {
      return [];
    }
  });

  const [previewPhoto, setPreviewPhoto] = useState<string | null>(null);
  const [selectedMap, setSelectedMap] = useState<Record<string, boolean>>({});
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [pageIndex, setPageIndex] = useState<number>(unseenMode ? 0 : initialMobileFilters.pageIndex);
  const [pageSize, setPageSize] = useState<number>(initialMobileFilters.pageSize);
  const [submittedDesc, setSubmittedDesc] = useState<boolean>(
    unseenMode ? true : initialMobileFilters.submittedDesc
  );
  const [refreshing, setRefreshing] = useState(false);

  // Entering or leaving the dashboard quick filter starts a new result set.
  const prevUnseenMode = useRef(unseenMode);
  useEffect(() => {
    if (prevUnseenMode.current === unseenMode) return;
    prevUnseenMode.current = unseenMode;
    setPageIndex(0);
    if (unseenMode) {
      setQuery('');
      setJobFilters([]);
      setStatusFilters([]);
      setGenderFilters([]);
      setSourceFilters([]);
      setCustomFilters([]);
      setSubmittedDesc(true);
      setSelectedMap({});
    }
  }, [unseenMode]);

  const { data: companies = [], refetch: refetchCompanies, isFetching: isCompaniesFetching } = useCompanies();
  const { user } = useAuth();
  const { t, locale } = useLocale();
  useStatusLabels(); // re-render when companies' status names load

  const isSuperAdmin = useMemo(() => {
    const roleName = user?.roleId?.name;
    return typeof roleName === 'string' && roleName.toLowerCase() === 'super admin';
  }, [user?.roleId?.name]);


  const companyId = useMemo(() => {
    if (!user) return undefined;
    const roleName = user?.roleId?.name?.toLowerCase();
    const isSuperAdmin = roleName === "super admin";
    const usercompanyId = user?.companies?.map((c: any) => (typeof c.companyId === "string" ? c.companyId : c.companyId?._id));
    if (isSuperAdmin) return undefined;
    return usercompanyId?.length ? usercompanyId : undefined;
  }, [user?._id, user?.roleId?.name, user?.companies]);

  // Same rule as the desktop table: when the list covers a single company
  // (header pick, a page fixed to one company, or a one-company user), the
  // company line on each card says nothing new.
  const showCompanyOnCards = useMemo(() => {
    const scope = companyIdOverride
      ? Array.isArray(companyIdOverride) ? companyIdOverride : [companyIdOverride]
      : selectedCompanyId
        ? [selectedCompanyId]
        : companyId;
    return !scope || scope.length > 1;
  }, [companyIdOverride, selectedCompanyId, companyId]);

  const availableCompanyIds = useMemo(() => (companies || []).map((c: any) => c._id || c.id).filter(Boolean), [companies]);

  const primarySelectedCompany =
    companyFilters.length === 1 ? companyFilters[0] : undefined;
  const needServerFetchForCompany = primarySelectedCompany
    ? !availableCompanyIds.includes(primarySelectedCompany)
    : false;
  const jobPositionsFetchParam = needServerFetchForCompany
    ? [primarySelectedCompany as string]
    : companyId;
  const applicantsFetchParam = useMemo(
    () => (needServerFetchForCompany ? [primarySelectedCompany as string] : companyId),
    [needServerFetchForCompany, primarySelectedCompany, companyId]
  );

  const { data: jobPositions = [], refetch: refetchJobPositions, isFetching: isJobPositionsFetching } = useJobPositions(jobPositionsFetchParam as any, false);
  // Filtering, sorting and paging run on the server (POST /applicants/table),
  // like the desktop table. A search ignores the other filters, as before.
  const debouncedQuery = useDebounce(query.trim(), 300);
  const hasPageStatus = Array.isArray(onlyStatus) ? onlyStatus.length > 0 : Boolean(onlyStatus);
  const searching = debouncedQuery.length > 0;
  const tableRequest = useMemo(
    () => ({
      companyIds:
        (companyIdOverride
          ? (Array.isArray(companyIdOverride) ? companyIdOverride : [companyIdOverride])
          : companyFilters.length
            ? companyFilters
            : (applicantsFetchParam as string[] | undefined)) || undefined,
      onlyStatus: hasPageStatus ? onlyStatus : undefined,
      onlyJobPositions: onlyJobPositions?.length ? onlyJobPositions : undefined,
      columnFilters: searching
        ? []
        : [
            ...(jobFilters.length ? [{ id: 'jobPositionId', value: jobFilters }] : []),
            ...(statusFilters.length ? [{ id: 'status', value: statusFilters }] : []),
            ...(genderFilters.length ? [{ id: 'gender', value: genderFilters }] : []),
            ...(sourceFilters.length ? [{ id: 'source', value: sourceFilters }] : []),
          ],
      excludeColumns: [],
      customFilters: searching ? [] : customFilters,
      globalFilter: debouncedQuery,
      companyFilterValue: searching ? null : (companyFilters[0] ?? null),
      sorting: [{ id: 'submittedAt', desc: submittedDesc }],
      pageIndex,
      pageSize,
      locale,
    }),
    [applicantsFetchParam, companyIdOverride, hasPageStatus, onlyStatus, onlyJobPositions, searching, jobFilters, statusFilters, genderFilters, sourceFilters, customFilters, debouncedQuery, companyFilters, submittedDesc, pageIndex, pageSize, locale]
  );
  const {
    data: tableData,
    isLoading,
    error,
    refetch,
    isFetching: isTableFetching,
  } = useApplicantsTable(tableRequest, { enabled: Boolean(user), fetchAll: unseenMode });
  const allRows: ApplicantTableRow[] = useMemo(() => tableData?.rows ?? [], [tableData]);

  // The API has no unseen filter, so load the full result set and narrow it
  // here. submittedAt + isSeen match the dashboard's "last 30 days" count.
  const unseenRows = useMemo(() => {
    if (!unseenMode) return allRows;
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    return allRows.filter((row) => {
      if (row.isSeen) return false;
      const submitted = row.submittedAt ?? row.createdAt;
      const at = submitted ? new Date(submitted).getTime() : NaN;
      return Number.isFinite(at) && at >= cutoff;
    });
  }, [allRows, unseenMode]);

  const paginated: ApplicantTableRow[] = useMemo(() => {
    if (!unseenMode) return allRows;
    const start = pageIndex * pageSize;
    return unseenRows.slice(start, start + pageSize);
  }, [unseenMode, allRows, unseenRows, pageIndex, pageSize]);
  const totalRows = unseenMode ? unseenRows.length : tableData?.total ?? 0;

  // While switching between the quick filter and the normal list, React Query
  // keeps the previous result on screen. Its shape no longer matches the
  // current mode, so treat it as loading instead of showing the wrong rows.
  const tableDataInMode = Boolean(tableData) && Boolean(tableData?.allRows) === unseenMode;

  // Back to the first page when the result set changes.
  const filterSignature = JSON.stringify([searching, debouncedQuery, jobFilters, statusFilters, genderFilters, sourceFilters, customFilters, companyFilters, submittedDesc, unseenMode]);
  const prevFilterSignature = useRef(filterSignature);
  useEffect(() => {
    if (prevFilterSignature.current === filterSignature) return;
    prevFilterSignature.current = filterSignature;
    setPageIndex(0);
  }, [filterSignature]);

  // Rows seen on loaded pages, so selections survive paging.
  const [knownRowsById, setKnownRowsById] = useState<Map<string, ApplicantTableRow>>(() => new Map());
  useEffect(() => {
    if (!paginated.length) return;
    setKnownRowsById((prev) => {
      const next = new Map(prev);
      paginated.forEach((r) => next.set(r._id, r));
      return next;
    });
  }, [paginated]);
  const applicants = useMemo(() => Array.from(knownRowsById.values()), [knownRowsById]);
  const [columnFilters, _setColumnFilters] = useState<any[]>(() => {
    if (unseenMode) return [];
    try {
      const raw = sessionStorage.getItem('applicants_table_state');
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed.columnFilters || [];
    } catch { return []; }
  });

  const setColumnFilters = (updater: any) => {
    const next = typeof updater === 'function' ? updater(columnFilters) : updater;
    _setColumnFilters(next);
    try {
      const job = Array.isArray(next) ? next.find((c: any) => c.id === 'jobPositionId') : undefined;
      if (job) {
        setJobFilters(toStringArray(job.value));
      } else {
        setJobFilters([]);
      }
    } catch { /* ignore */ }
    return next;
  };

  // create jobPositionMap used in applicant-company derivation and the modal
  const jobPositionMap = useMemo(() => {
    const map: Record<string, any> = {};
    const getIdValue = (v: any) => (typeof v === 'string' ? v : v?._id ?? v?.id);
    jobPositions.forEach((job: any) => {
      const ids = new Set<string>();
      const primary = getIdValue(job._id) || getIdValue(job.id);
      if (primary) ids.add(primary);
      if (job._id && typeof job._id === 'object' && job._id._id) ids.add(job._id._id);
      if (job.id && typeof job.id === 'object' && job.id._id) ids.add(job.id._id);
      ids.forEach((id) => { if (id) map[id] = job; });
    });
    return map;
  }, [jobPositions]);

  const displayedJobPositions = useMemo(() => {
    if (companyFilters.length === 0) return jobPositions || [];
    return (jobPositions || []).filter((j: any) => {
      const cid = j?.companyId || j?.company || (j?.companyObj && j.companyObj._id) || (j?.companyId?._id);
      const id = typeof cid === 'string' ? cid : cid?._id || cid?.id;
      return id ? companyFilters.includes(String(id)) : false;
    });
  }, [jobPositions, companyFilters]);

  // Some job list payloads omit allowedStatuses; the detail endpoint carries
  // them, so look the single selected job up when the list version lacks it.
  const soleSelectedJobId = jobFilters.length === 1 ? jobFilters[0] : '';
  const soleSelectedJob = useMemo(
    () =>
      displayedJobPositions.find((job) => {
        const legacyJob = job as unknown as { id?: string };
        return String(job._id || legacyJob.id || '') === soleSelectedJobId;
      }) ?? null,
    [displayedJobPositions, soleSelectedJobId]
  );
  const needsSoleJobDetail = Boolean(soleSelectedJobId) && !soleSelectedJob?.allowedStatuses;
  const { data: soleSelectedJobDetail } = useJobPosition(soleSelectedJobId, {
    enabled: needsSoleJobDetail,
    useInitialData: false,
  });

  // Company status _id → name, so a job's allowedStatuses (stored as ids) can
  // be matched against the status names that applicants carry.
  const statusNameById = useMemo(() => {
    const map = new Map<string, string>();
    const add = (entry: StatusEntry) => {
      const id = String(entry._id ?? entry.id ?? '').trim();
      const name = typeof entry.name === 'string' ? entry.name.trim() : '';
      if (id && name) map.set(id, name);
    };
    (companies || []).forEach((company) => {
      const withStatuses = company as unknown as {
        statuses?: unknown;
        settings?: { statuses?: unknown };
      };
      statusEntriesOf(withStatuses.statuses).forEach(add);
      statusEntriesOf(withStatuses.settings?.statuses).forEach(add);
    });
    (jobPositions || []).forEach((job) => {
      const company = job.companyId as unknown as { settings?: { statuses?: unknown } };
      statusEntriesOf(company?.settings?.statuses).forEach(add);
    });
    if (soleSelectedJobDetail?.companyId && typeof soleSelectedJobDetail.companyId === 'object') {
      const company = soleSelectedJobDetail.companyId as unknown as {
        settings?: { statuses?: unknown };
      };
      statusEntriesOf(company.settings?.statuses).forEach(add);
    }
    return map;
  }, [companies, jobPositions, soleSelectedJobDetail]);

  // When jobs are selected, the status filter only offers the statuses those
  // jobs allow (a job without a configured list allows every status).
  const allowedStatusNames = useMemo(() => {
    if (!jobFilters.length) return null;
    const selectedJobs = displayedJobPositions.filter((job) => {
      const legacyJob = job as unknown as { id?: string };
      return jobFilters.includes(String(job._id || legacyJob.id || ''));
    });
    if (!selectedJobs.length) return null;
    const jobsToCheck: Array<{ allowedStatuses?: unknown }> =
      selectedJobs.length === 1 && soleSelectedJobDetail
        ? [soleSelectedJobDetail as unknown as { allowedStatuses?: unknown }]
        : (selectedJobs as unknown as Array<{ allowedStatuses?: unknown }>);

    const knownNames = new Set(
      Array.from(statusNameById.values()).map((name) => name.toLowerCase())
    );
    const allowed = new Set<string>();
    for (const job of jobsToCheck) {
      const configured: unknown[] = Array.isArray(job?.allowedStatuses)
        ? job.allowedStatuses
        : [];
      if (configured.length === 0) return null;
      configured.forEach((value) => {
        const raw = statusIdOf(value);
        if (!raw) return;
        const resolved = statusNameById.get(raw);
        if (resolved) {
          allowed.add(resolved.toLowerCase());
          return;
        }
        // Older jobs stored status names instead of ids.
        if (knownNames.has(raw.toLowerCase())) allowed.add(raw.toLowerCase());
      });
    }
    return allowed.size > 0 ? allowed : null;
  }, [jobFilters, displayedJobPositions, statusNameById, soleSelectedJobDetail]);

  // Keep a selected status from silently filtering everything out after the
  // job selection narrows the list.
  useEffect(() => {
    if (!allowedStatusNames) return;
    setStatusFilters((prev) => {
      const next = prev.filter((status) => allowedStatusNames.has(String(status).toLowerCase()));
      return next.length === prev.length ? prev : next;
    });
  }, [allowedStatusNames]);

  const baseStatusOptions = useMemo(() => {
    const preferred = ['pending', 'interview', 'interviewed', 'approved', 'rejected'];
    const configured = Array.from(statusNameById.values());
    const options = preferred.map(
      (key) => configured.find((name) => name.toLowerCase() === key) || key
    );
    const reserved = new Set([...preferred, 'trashed']);
    configured.forEach((name) => {
      if (!reserved.has(name.toLowerCase())) options.push(name);
    });
    if (isSuperAdmin) {
      options.push(configured.find((name) => name.toLowerCase() === 'trashed') || 'trashed');
    }
    const seen = new Set<string>();
    return options.filter((name) => {
      const key = name.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [statusNameById, isSuperAdmin]);

  const jobStatusOptions = useMemo(
    () =>
      baseStatusOptions.filter(
        (name) => !allowedStatusNames || allowedStatusNames.has(name.toLowerCase())
      ),
    [baseStatusOptions, allowedStatusNames]
  );

  // Only explain the shorter list when the job actually hides an option.
  const statusFilterNarrowed = jobStatusOptions.length < baseStatusOptions.length;

  // Sync job filters with the column filter model used by custom modal.
  useEffect(() => {
    _setColumnFilters((prev) => {
      const base = Array.isArray(prev)
        ? prev.filter((p: any) => p.id !== 'jobPositionId')
        : [];
      if (jobFilters.length > 0) base.push({ id: 'jobPositionId', value: jobFilters });
      if (JSON.stringify(prev || []) === JSON.stringify(base)) return prev;
      return base;
    });
  }, [jobFilters]);

  // Persist filters and list preferences so they survive entering applicant details and coming back.
  useEffect(() => {
    try {
      const mobileState = {
        query,
        jobFilters,
        statusFilters,
        genderFilters,
        sourceFilters,
        pageIndex,
        pageSize,
        submittedDesc,
      };
      const mobileStr = JSON.stringify(mobileState);
      sessionStorage.setItem(MOBILE_FILTERS_STORAGE_KEY, mobileStr);
      try { localStorage.setItem(MOBILE_FILTERS_STORAGE_KEY, mobileStr); } catch { /* ignore */ }

      const raw = sessionStorage.getItem('applicants_table_state');
      const parsed = raw ? JSON.parse(raw) : {};
      parsed.customFilters = customFilters || [];
      parsed.columnFilters = columnFilters || parsed.columnFilters || [];
      const str = JSON.stringify(parsed);
      sessionStorage.setItem('applicants_table_state', str);
      try { localStorage.setItem('applicants_table_state', str); } catch { /* ignore */ }
    } catch { /* ignore */ }
  }, [
    query,
    jobFilters,
    statusFilters,
    genderFilters,
    sourceFilters,
    pageIndex,
    pageSize,
    submittedDesc,
    customFilters,
    columnFilters,
  ]);


    // Helpers to resolve and download CVs for applicants
    const buildCloudinaryDownloadUrl = (u: string, idHint?: string) => {
      try {
        if (!u) return null;
        const urlParts = u.split('/upload/');
        if (urlParts.length !== 2) return null;
        const fileName = `CV_${idHint || 'cv'}`;
        const transformations = `f_auto/fl_attachment:${fileName}`;
        const downloadUrl = `${urlParts[0]}/upload/${transformations}/${urlParts[1]}`;
        return downloadUrl;
      } catch {
        return null;
      }
    };

    const downloadViaFetch = async (u: string, filename?: string) => {
      try {
        const res = await fetch(u, { mode: 'cors' });
        if (!res.ok) throw new Error('Network response not ok');
        const blob = await res.blob();
        const a = document.createElement('a');
        const blobUrl = URL.createObjectURL(blob);
        a.href = blobUrl;
        a.download = filename || (u.split('/').pop() || 'download');
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
        return true;
      } catch {
        return false;
      }
    };

    const resolveCvPath = (a: any): string | null => {
      try {
        if (!a) return null;
        const keys = ['cvFilePath','cvUrl','resume','cv','attachments','resumeUrl','cvFilePath','cvFile','resumeFilePath','resumeFile','cv_file_path','cv_file','cv_path'];
        for (const k of keys) {
          const v = (a as any)[k];
          if (!v) continue;
          if (typeof v === 'string' && v.trim()) return v;
          if (Array.isArray(v) && v.length) {
            const first = v.find((it) => typeof it === 'string' && it.trim());
            if (first) return first;
          }
        }
        const resp = a?.customResponses || a?.customFieldResponses || {};
        for (const [k, v] of Object.entries(resp || {})) {
          const lk = String(k || '').toLowerCase();
          if (lk.includes('cv') || lk.includes('resume') || lk.includes('cvfile') || lk.includes('cv_file') || lk.includes('cvfilepath')) {
            if (typeof v === 'string' && v.trim()) return v as string;
            if (Array.isArray(v) && v.length) {
              const f = v.find((it) => typeof it === 'string' && it.trim());
              if (f) return f as string;
            }
          }
          if (typeof v === 'string' && /https?:\/\/.+\.(pdf|docx?|rtf|txt|zip)$/i.test(v)) return v as string;
        }
        return null;
      } catch {
        return null;
      }
    };

    const downloadCvForApplicant = async (a: any) => {
        if (!a) return Swal.fire(t('noCv', 'applicants'), t('noCvDesc', 'applicants'), 'info');
      const path = resolveCvPath(a);
      if (!path) return Swal.fire(t('noCv', 'applicants'), t('noCvDesc', 'applicants'), 'info');

      const url = (() => {
        if (!path) return null;
        if (typeof path === 'string' && (path.startsWith('http') || path.startsWith('data:'))) return path;
        const base = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
        return base ? `${base}/${String(path).replace(/^\//, '')}` : String(path);
      })();

      const cloudUrl = buildCloudinaryDownloadUrl(url || '', (a?.applicantNo || a?._id || '').toString());
      if (cloudUrl) {
        window.open(cloudUrl, '_blank');
        return;
      }

      const ok = await downloadViaFetch(url || String(path), undefined);
      if (ok) return;
      window.open(url || String(path), '_blank');
    };

  const companyMap = useMemo(() => {
    const m: Record<string, string> = {};
    companies.forEach((c: any) => {
      const id = c._id || c.id;
      const label = toPlainString(c?.name, locale) || toPlainString(c?.companyName, locale) || toPlainString(c?.title, locale) || "";
      if (id) m[id] = label;
    });
    return m;
  }, [companies, locale]);

  const jobMap = useMemo(() => {
    const m: Record<string, string> = {};
    const getTitle = (j: any) => {
      if (!j) return '';
      return toPlainString(j.title, locale) || toPlainString(j.name, locale);
    };
    jobPositions.forEach((j: any) => {
      const id = j._id || j.id;
      const title = getTitle(j) || '';
      if (id) m[id] = title;
    });
    return m;
  }, [jobPositions, locale]);

  // Selection helpers
  const toggleSelect = (id?: string) => {
    if (!id) return;
    setSelectedMap((p) => {
      const next = { ...p };
      if (next[id]) delete next[id];
      else next[id] = true;
      return next;
    });
  };
  

  
  const clearSelection = () => setSelectedMap({});
  
  const selectedApplicantIds = useMemo(() => Object.keys(selectedMap), [selectedMap]);
  const deleteMutation = useDeleteApplicant();
  const updateStatusMutation = useUpdateApplicantStatus();

  const selectedApplicantRecipients = useMemo(() => {
    try {
      const ids = new Set(selectedApplicantIds);
      return (Array.isArray(applicants) ? applicants : [])
        .filter((a: any) => ids.has(normalizeIdGlobal(a._id) || normalizeIdGlobal(a.id)))
        .map((a: any) => {
          let jobPositionId = a.jobPositionId || (a.jobPosition && typeof a.jobPosition === 'object' ? a.jobPosition._id : a.jobPosition);
          if (jobPositionId && typeof jobPositionId === 'object') {
            jobPositionId = jobPositionId._id || jobPositionId.id || String(jobPositionId);
          }
          const fullName = a.fullName || a.name || a.firstName || '';
          return {
            email: typeof a.email === 'string' ? a.email.trim() : '',
            applicant: normalizeIdGlobal(a._id) || normalizeIdGlobal(a.id),
            jobPositionId: typeof jobPositionId === 'string' ? jobPositionId : undefined,
            applicantName: fullName,
          }
        })
        .filter((item: any) => Boolean(item.email));
    } catch { return []; }
  }, [selectedApplicantIds, applicants]);

  const selectedApplicantCompanyId = useMemo(() => {
    try {
      const ids = new Set(selectedApplicantIds);
      const companiesFor = (Array.isArray(applicants) ? applicants : []).map((a: any) => {
        if (!ids.has(normalizeIdGlobal(a._id) || normalizeIdGlobal(a.id))) return null;
        const cid = a.companyId || a.company || a.companyObj || (a.jobPositionId && (a.jobPositionId.companyId || a.jobPositionId.company || a.jobPositionId.companyObj));
        const normalized = normalizeIdGlobal(cid);
        return normalized || null;
      }).filter(Boolean) as string[];
      const uniq = Array.from(new Set(companiesFor));
      return uniq.length === 1 ? uniq[0] : null;
    } catch { return null; }
  }, [selectedApplicantIds, applicants]);

  const selectedApplicantCompany = useMemo(() => {
    try {
      if (!selectedApplicantCompanyId) return null;
      return (companies || []).find((c: any) => (c._id || c.id) === selectedApplicantCompanyId) || null;
    } catch { return null; }
  }, [selectedApplicantCompanyId, companies]);

  const normalizeIdGlobal = (v: any) => {
    if (v === null || v === undefined) return undefined;
    if (typeof v === 'string') return v;
    if (typeof v === 'number') return String(v);
    if (typeof v === 'object') return v._id || v.id || undefined;
    return undefined;
  };

  // build gender options (from the server: every applicant in scope)
  const genderOptions = useMemo(() => {
    const items = tableData?.genderOptions ?? [];
    return [
      ...['Male', 'Female'].filter((g) => items.includes(g)),
      ...items.filter((g) => g !== 'Male' && g !== 'Female'),
    ].map((g) => ({ id: g, title: g }));
  }, [tableData?.genderOptions]);

  const sourceOptions = useMemo(
    () =>
      (tableData?.sourceOptions ?? []).map((value: string) => ({
        id: value,
        title: value === '__none' ? t('sourceUnknown', 'applicants') : formatSourceLabel(value),
      })),
    [tableData?.sourceOptions, t]
  );

  // Update Data button
  const updating = Boolean(isJobPositionsFetching || isCompaniesFetching || isLoading || isTableFetching || refreshing);

  // Pagination logic (apply to sortedFiltered)
  const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
  useEffect(() => {
    if (tableData && pageIndex >= totalPages) setPageIndex(0);
  }, [tableData, pageIndex, totalPages]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const promises: Promise<any>[] = [];
      if (refetchJobPositions) promises.push(refetchJobPositions());
      if (refetch) promises.push(refetch());
      if (refetchCompanies) promises.push(refetchCompanies());
      await Promise.all(promises);
    } catch {
      // Each query surfaces its own load error.
    } finally {
      setRefreshing(false);
    }
  };

  const clearUnseen = () => {
    const next = new URLSearchParams(location.search);
    next.delete('unseen');
    const search = next.toString();
    navigate(`${location.pathname}${search ? `?${search}` : ''}`);
  };

  const getStatusBadge = (status: string) => {
    const statusConfig: Record<string, { color: string; bg: string; icon: JSX.Element }> = {
      pending: { 
        color: 'text-yellow-700', 
        bg: 'bg-yellow-50 border-yellow-200 dark:bg-amber-500/10',
        icon: <Clock size={12} className="text-yellow-600" />
      },
      interview: { 
        color: 'text-blue-700 dark:text-sky-300', 
        bg: 'bg-blue-50 border-blue-200 dark:bg-sky-500/10 dark:border-sky-500/20',
        icon: <Users size={12} className="text-blue-600 dark:text-sky-400" />
      },
      interviewed: { 
        color: 'text-purple-700 dark:text-violet-300', 
        bg: 'bg-purple-50 border-purple-200 dark:bg-violet-500/10',
        icon: <CheckCircle2 size={12} className="text-purple-600" />
      },
      approved: { 
        color: 'text-green-700 dark:text-emerald-300', 
        bg: 'bg-green-50 border-green-200 dark:bg-emerald-500/10 dark:border-emerald-500/20',
        icon: <CheckCircle2 size={12} className="text-green-600" />
      },
      rejected: { 
        color: 'text-red-700 dark:text-rose-300', 
        bg: 'bg-red-50 border-red-200 dark:bg-rose-500/10 dark:border-rose-500/20',
        icon: <XCircle size={12} className="text-red-600 dark:text-rose-400" />
      },
      trashed: { 
        color: 'text-slate-700 dark:text-slate-200', 
        bg: 'bg-slate-50 border-slate-200 dark:bg-slate-800/50 dark:border-slate-800',
        icon: <Trash2 size={12} className="text-slate-600 dark:text-slate-300" />
      },
    };
    return statusConfig[status] || statusConfig.pending;
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white dark:from-slate-950 dark:to-slate-950">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-lg border-b border-slate-200/60 shadow-sm dark:bg-slate-900/80 dark:border-slate-800">
        <div className="px-4 py-3">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h1 className="text-xl font-semibold text-slate-900 dark:text-white">
                {t('pageTitle', 'applicants')}
              </h1>
              <p className="text-xs text-slate-500 mt-0.5 dark:text-slate-400">
                {totalRows}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {canImport && (
                <button
                  onClick={() => navigate('/applicants/blue-caller')}
                  aria-label={t('importApplicants', 'applicants')}
                  title={t('importApplicants', 'applicants')}
                  className="p-2 rounded-xl bg-white border border-slate-200 shadow-sm hover:bg-slate-50 active:scale-95 transition-all dark:bg-slate-900 dark:border-slate-800 dark:hover:bg-slate-800"
                >
                  <Upload size={18} className="text-slate-600 dark:text-slate-300" />
                </button>
              )}
              <button
                onClick={() => setFilterDrawerOpen(true)}
                className="p-2 rounded-xl bg-white border border-slate-200 shadow-sm hover:bg-slate-50 active:scale-95 transition-all dark:bg-slate-900 dark:border-slate-800 dark:hover:bg-slate-800"
              >
                <SlidersHorizontal size={18} className="text-slate-600 dark:text-slate-300" />
              </button>
              <button
                onClick={handleRefresh}
                disabled={updating}
                className="p-2 rounded-xl bg-white border border-slate-200 shadow-sm hover:bg-slate-50 active:scale-95 transition-all disabled:opacity-50 dark:bg-slate-900 dark:border-slate-800 dark:hover:bg-slate-800"
              >
                <RefreshCw size={18} className={`text-slate-600 dark:text-slate-300 ${refreshing ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* Search Bar */}
          <div className="relative">
            <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('searchPlaceholder', 'applicants')}
              className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all dark:bg-slate-900 dark:border-slate-800"
            />
            {query && (
              <button
                onClick={() => setQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <XCircle size={14} className="text-slate-400" />
              </button>
            )}
          </div>

          {unseenMode && tableDataInMode && (
            <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-200">
              <span className="flex items-start gap-1.5">
                <UserPlus size={14} className="mt-0.5 shrink-0" />
                <span>
                  {tableData?.truncated
                    ? t('unseenBannerTruncated', 'applicants', { count: unseenRows.length })
                    : t('unseenBanner', 'applicants', { count: unseenRows.length })}
                </span>
              </span>
              <button type="button" onClick={clearUnseen} className="shrink-0 font-medium underline underline-offset-2">
                {t('unseenShowAll', 'applicants')}
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="px-4 py-4 pb-24">
        {isLoading || !tableDataInMode ? (
          <div className="flex flex-col items-center justify-center py-16">
            <LoadingSpinner />
            <p className="text-sm text-slate-500 mt-4 dark:text-slate-400">{t('loadingApplicants', 'applicants')}</p>
          </div>
        ) : error ? (
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-center dark:bg-rose-500/10 dark:border-rose-500/20">
            <AlertCircle size={32} className="text-red-500 mx-auto mb-2" />
            <p className="text-red-700 text-sm dark:text-rose-300">{describeError(error).message}</p>
            <button
              onClick={handleRefresh}
              className="mt-3 px-4 py-2 bg-white border border-red-200 rounded-lg text-sm text-red-600 hover:bg-red-50 dark:bg-slate-900 dark:border-rose-500/20 dark:text-rose-400 dark:hover:bg-rose-500/10"
            >
              {t('tryAgain', 'applicants')}
            </button>
          </div>
        ) : totalRows === 0 ? (
          <div className="flex flex-col items-center justify-center py-16">
            <div className="w-20 h-20 bg-slate-100 rounded-full flex items-center justify-center mb-4 dark:bg-slate-800">
              <Users size={32} className="text-slate-400" />
            </div>
            <h3 className="text-lg font-semibold text-slate-700 mb-1 dark:text-slate-200">{t('noApplicantsFound', 'applicants')}</h3>
            <p className="text-sm text-slate-500 text-center max-w-xs dark:text-slate-400">
              {t('noApplicantsFoundDesc', 'applicants')}
            </p>
          </div>
        ) : (
          <>
            {/* Selection Bar */}
            {selectedApplicantIds.length > 0 && (
              <div className="fixed bottom-20 left-4 right-4 z-30 animate-slide-up">
                <div className="bg-white rounded-2xl shadow-lg border border-blue-100 p-3 dark:bg-slate-900 dark:border-sky-500/20">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium text-blue-600 dark:text-sky-400">
                      {t('selected', 'applicants', { count: selectedApplicantIds.length })}
                    </span>
                    <button
                      onClick={clearSelection}
                      className="text-xs text-slate-500 hover:text-slate-700 dark:text-slate-400"
                    >
                      {t('clear', 'applicants')}
                    </button>
                  </div>
                  <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
                    <button
                      onClick={() => setShowBulkModal(true)}
                      className="flex items-center gap-1.5 px-3 py-2 bg-blue-50 rounded-xl text-blue-700 text-sm whitespace-nowrap dark:bg-sky-500/10 dark:text-sky-300"
                    >
                      <Send size={16} />
                      <span>{t('sendMail', 'applicants')}</span>
                    </button>
                    <button
                      onClick={async () => {
                        const { value: status } = await Swal.fire({
                          title: t('changeStatusTitle', 'applicants'),
                          text: t('changeStatusText', 'applicants', { count: selectedApplicantIds.length }),
                          input: 'select',
                          inputOptions: {
                            pending: t('pending', 'applicants'),
                            interview: t('interview', 'applicants'),
                            interviewed: t('interviewed', 'applicants'),
                            approved: t('approved', 'applicants'),
                            rejected: t('rejected', 'applicants'),
                            trashed: t('trashed', 'applicants')
                          },
                          showCancelButton: true,
                          cancelButtonText: t('cancel', 'common'),
                          confirmButtonText: t('changeStatus', 'applicants'),
                        });
                        if (!status) return;
                        
                        try {
                          await Promise.all(selectedApplicantIds.map((id) => 
                            updateStatusMutation.mutateAsync({ id, data: { status } } as any)
                          ));
                          Swal.fire(t('success', 'applicants'), t('statusUpdateSuccess', 'applicants', { count: selectedApplicantIds.length }), 'success');
                          clearSelection();
                        } catch {
                          Swal.fire(t('error', 'applicants'), t('statusUpdateFailed', 'applicants'), 'error');
                        }
                      }}
                      className="flex items-center gap-1.5 px-3 py-2 bg-purple-50 rounded-xl text-purple-700 text-sm whitespace-nowrap dark:bg-violet-500/10 dark:text-violet-300"
                    >
                      <RefreshCw size={16} />
                      <span>{t('changeStatus', 'applicants')}</span>
                    </button>
                    <button
                      onClick={async () => {
                        const result = await Swal.fire({
                          title: t('deleteApplicantsTitle', 'applicants'),
                          text: t('deleteApplicantsText', 'applicants', { count: selectedApplicantIds.length }),
                          icon: 'warning',
                          showCancelButton: true,
                          cancelButtonText: t('cancel', 'common'),
                          confirmButtonColor: '#ef4444',
                        });
                        if (!result.isConfirmed) return;
                        
                        try {
                          await Promise.all(selectedApplicantIds.map((id) => 
                            deleteMutation.mutateAsync(id)
                          ));
                          Swal.fire(t('delete', 'applicants'), t('deletedSuccess', 'applicants', { count: selectedApplicantIds.length }), 'success');
                          clearSelection();
                        } catch {
                          Swal.fire(t('error', 'applicants'), t('deleteFailed', 'applicants'), 'error');
                        }
                      }}
                      className="flex items-center gap-1.5 px-3 py-2 bg-red-50 rounded-xl text-red-700 text-sm whitespace-nowrap dark:bg-rose-500/10 dark:text-rose-300"
                    >
                      <Trash2 size={16} />
                      <span>{t('delete', 'applicants')}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Applicant Cards */}
            <div className="space-y-3">
              {paginated.map((a, index) => {
                const id = normalizeIdGlobal(a._id) || normalizeIdGlobal((a as any).id) || '';
                const isSelected = !!selectedMap[id];
                const statusBadge = getStatusBadge(a.status || 'pending');
                const seenBy = (a as any)?.seenBy ?? [];
                const currentUserId = (user as any)?._id || (user as any)?.id;
                const isSeen = Array.isArray(seenBy) && seenBy.some((s: any) => {
                  if (!s) return false;
                  if (typeof s === 'string') return s === currentUserId;
                  return (s._id === currentUserId) || (s.id === currentUserId);
                });

                return (
                  <div
                    key={id || index}
                    className={`rounded-2xl border bg-white shadow-sm transition-all duration-200 active:scale-[0.99] dark:bg-slate-900 ${
                      isSelected
                        ? 'border-brand-500 ring-1 ring-brand-500'
                        : 'border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700'
                    }`}
                    onClick={(e) => {
                      if (a && (a._id || (a as any).id)) {
                        const navId = normalizeIdGlobal(a._id) || normalizeIdGlobal((a as any).id);
                        if (e.ctrlKey || e.metaKey) {
                          const url = `${window.location.origin}${paths.applicants.details(navId)}`;
                          window.open(url, '_blank', 'noopener,noreferrer');
                          return;
                        }
                        navigate(paths.applicants.details(navId), { state: { applicant: a } });
                      }
                    }}
                    onAuxClick={(e) => {
                      if (e.button !== 1) return;
                      e.preventDefault();
                      e.stopPropagation();
                      if (a && (a._id || (a as any).id)) {
                        const navId = normalizeIdGlobal(a._id) || normalizeIdGlobal((a as any).id);
                        if (!navId) return;
                        const url = `${window.location.origin}${paths.applicants.details(navId)}`;
                        window.open(url, '_blank', 'noopener,noreferrer');
                      }
                    }}
                  >
                    <div className="p-4">
                      {/* Header */}
                      <div className="flex items-start gap-3 mb-3">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={(e) => { e.stopPropagation(); toggleSelect(id); }}
                          onClick={(e) => e.stopPropagation()}
                          className="mt-1 size-5 rounded accent-brand-500"
                        />
                        
                        <div 
                          className="relative w-14 h-14 rounded-2xl overflow-hidden bg-gradient-to-br from-slate-100 to-slate-200 ring-2 ring-white shadow-md cursor-pointer flex-shrink-0 dark:ring-slate-800 dark:from-slate-800 dark:to-slate-700"
                          onClick={(e) => { e.stopPropagation(); if (a.profilePhoto) setPreviewPhoto(a.profilePhoto); }}
                        >
                          {a.profilePhoto ? (
                            <LazyImage 
                              src={a.profilePhoto} 
                              alt={a.fullName} 
                              className="w-full h-full object-cover"
                              fallback={(a.fullName || '').charAt(0).toUpperCase()}
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-xl font-bold text-slate-500 dark:text-slate-400">
                              {(a.fullName || '').charAt(0).toUpperCase()}
                            </div>
                          )}
                          
                          {/* Seen indicator */}
                          {isSeen && (
                            <div className="absolute bottom-0 end-0 size-3 rounded-full border-2 border-white bg-emerald-500 dark:border-slate-900" />
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className={`flex min-w-0 items-center gap-1.5 text-base font-semibold ${isSeen ? 'text-slate-500 dark:text-slate-400' : 'text-slate-900 dark:text-white'}`}>
                              <span className="truncate" dir="auto">{a.fullName}</span>
                              {(a.noShow?.total ?? 0) > 0 && (
                                <span
                                  title={t('noShowFlagTitle', 'applicants', { count: a.noShow?.total ?? 0 })}
                                  aria-label={t('noShowFlagTitle', 'applicants', { count: a.noShow?.total ?? 0 })}
                                  className="inline-flex shrink-0 items-center gap-0.5 text-red-600 dark:text-red-400"
                                >
                                  <Flag size={14} className="fill-current" aria-hidden="true" />
                                  {(a.noShow?.total ?? 0) > 1 && <span className="text-[11px]">{a.noShow?.total}</span>}
                                </span>
                              )}
                            </h3>
                            <div className={`px-2 py-1 rounded-full text-xs font-medium border flex items-center gap-1 ${statusBadge.bg}    ${statusBadge.color}`}>
                              {statusBadge.icon}
                              <span>{statusLabel(a.status, a.companyId)}</span>
                            </div>
                          </div>

                          <p className="text-sm text-slate-600 mt-1 flex items-center gap-2 dark:text-slate-300">
                            <Mail size={14} className="text-slate-400 flex-shrink-0" />
                            <span className="truncate" dir={a.email ? 'ltr' : undefined}>{a.email || t('noEmail', 'applicants')}</span>
                          </p>
                          
                          {a.phone && (
                            <p className="text-sm text-slate-600 flex items-center gap-2 mt-1 dark:text-slate-300">
                              <Phone size={14} className="text-slate-400 flex-shrink-0" />
                              <span className="truncate" dir="ltr">{a.phone}</span>
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Company & Job Info */}
                      {(() => {
                        const rawCompany = (a as any).companyId || (a as any).company || (a as any).companyObj;
                        const rawJob = (a as any).jobPositionId || (a as any).job;
                        const displayCompany = companyMap[normalizeIdGlobal(rawCompany) || ''] || '';
                        const displayJob =
                          jobMap[normalizeIdGlobal(rawJob) || ''] ||
                          (() => {
                            const snap = (a as any).jobPositionNameSnapshot;
                            if (!snap) return '';
                            return locale === 'ar'
                              ? (snap.ar || snap.en || '')
                              : (snap.en || snap.ar || '');
                          })();
                        
                        const companyLine = showCompanyOnCards ? displayCompany : '';
                        if (!companyLine && !displayJob) return null;
                        
                        return (
                          <div className="bg-slate-50 rounded-xl p-3 mb-3 border border-slate-100 dark:bg-slate-800/50 dark:border-slate-800">
                            {companyLine && (
                              <div className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
                                <Building2 size={14} className="text-slate-400 flex-shrink-0" />
                                <span className="truncate">{companyLine}</span>
                              </div>
                            )}
                            {displayJob && (
                              <div className={`flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200 ${companyLine ? 'mt-1' : ''}`}>
                                <Briefcase size={14} className="text-slate-400 flex-shrink-0" />
                                <span className="truncate">{displayJob}</span>
                              </div>
                            )}
                          </div>
                        );
                      })()}

                      {/* Action Buttons */}
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const navId = normalizeIdGlobal(a._id) || normalizeIdGlobal((a as any).id);
                            if (!navId) return;
                            const url = `${window.location.origin}${paths.applicants.details(navId)}`;
                            try {
                              window.open(url, '_blank', 'noopener,noreferrer');
                            } catch {
                              // ignore
                            }
                          }}
                          className="flex-1 flex items-center justify-center gap-2 px-3 py-2 bg-blue-50 rounded-xl text-blue-700 text-sm font-medium hover:bg-blue-100 transition-colors dark:bg-sky-500/10 dark:text-sky-300 dark:hover:bg-sky-500/20"
                        >
                          <ExternalLink size={16} />
                          <span>{t('openInNewTab', 'applicants')}</span>
                        </button>
                        {a.cvFilePath && (
                          <button
                            onClick={(e) => { e.stopPropagation(); void downloadCvForApplicant(a); }}
                            className="flex-1 flex items-center justify-center gap-2 px-3 py-2 bg-brand-50 rounded-xl text-brand-700 text-sm font-medium hover:bg-green-100 transition-colors dark:bg-brand-500/10 dark:text-brand-300 dark:hover:bg-emerald-500/15"
                          >
                            <Download size={16} />
                            <span>{t('downloadCv', 'applicants')}</span>
                          </button>
                        )}
                      </div>

                      {/* Submitted Date */}
                      {a.submittedAt && (
                        <div className="mt-2 flex items-center justify-end gap-1 text-xs text-slate-400">
                          <Calendar size={12} />
                          <span>{t('applied', 'applicants', { date: new Date(a.submittedAt).toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-US', { month: 'short', day: 'numeric', year: 'numeric' }) })}</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Pagination */}
            <div className="mt-6 bg-white rounded-2xl border border-slate-200 p-4 dark:bg-slate-900 dark:border-slate-800">
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm text-slate-600 dark:text-slate-300">
                  {t('showing', 'applicants', { start: totalRows === 0 ? 0 : (pageIndex * pageSize) + 1, end: Math.min((pageIndex + 1) * pageSize, totalRows), total: totalRows })}
                </span>
                <select
                  value={pageSize}
                  onChange={(e) => { setPageSize(Number(e.target.value)); setPageIndex(0); }}
                  className="px-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:bg-slate-800/50 dark:border-slate-800"
                >
                  <option value={10}>{t('itemsPerPage', 'applicants', { count: 10 })}</option>
                  <option value={25}>{t('itemsPerPage', 'applicants', { count: 25 })}</option>
                  <option value={50}>{t('itemsPerPage', 'applicants', { count: 50 })}</option>
                  <option value={100}>{t('itemsPerPage', 'applicants', { count: 100 })}</option>
                </select>
              </div>
              
              <div className="flex items-center justify-between gap-3">
                <button
                  disabled={pageIndex <= 0}
                  onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
                  className="flex-1 flex items-center justify-center gap-1 px-3 py-2 bg-slate-50 rounded-xl text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed hover:bg-slate-100 transition-colors dark:bg-slate-800/50 dark:hover:bg-slate-800"
                >
                  <ChevronLeft size={16} />
                  <span>{t('previous', 'applicants')}</span>
                </button>
                <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  {t('page', 'applicants', { current: pageIndex + 1, total: totalPages })}
                </span>
                <button
                  disabled={pageIndex >= totalPages - 1}
                  onClick={() => setPageIndex((p) => Math.min(totalPages - 1, p + 1))}
                  className="flex-1 flex items-center justify-center gap-1 px-3 py-2 bg-slate-50 rounded-xl text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed hover:bg-slate-100 transition-colors dark:bg-slate-800/50 dark:hover:bg-slate-800"
                >
                  <span>{t('next', 'applicants')}</span>
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>

            {/* Sort Bar */}
            <div className="fixed bottom-4 left-4 right-4 z-20">
              <button
                onClick={() => setSubmittedDesc((s) => !s)}
                className="w-full bg-white rounded-2xl shadow-lg border border-slate-200 px-4 py-3 flex items-center justify-between text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors dark:bg-slate-900 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <span className="flex items-center gap-2">
                  <ArrowUpDown size={16} className="text-brand-500" />
                  {t('sortBySubmissionDate', 'applicants')}
                </span>
                <span className="flex items-center gap-1 text-brand-600">
                  {submittedDesc ? t('newestFirst', 'applicants') : t('oldestFirst', 'applicants')}
                  {submittedDesc ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </span>
              </button>
            </div>
          </>
        )}
      </main>

      {/* Filter Drawer */}
      <div
        className={`fixed inset-0 z-50 transition-all duration-300 ${
          filterDrawerOpen ? 'visible' : 'invisible'
        }`}
      >
        {/* Backdrop */}
        <div
          className={`absolute inset-0 bg-black/50 transition-opacity duration-300 ${
            filterDrawerOpen ? 'opacity-100' : 'opacity-0'
          }`}
          onClick={() => setFilterDrawerOpen(false)}
        />
        
        {/* Drawer */}
        <div
          className={`absolute bottom-0 left-0 right-0 bg-white rounded-t-3xl shadow-2xl transition-transform duration-300 transform dark:bg-slate-900 ${
            filterDrawerOpen ? 'translate-y-0' : 'translate-y-full'
          }`}
        >
          <div className="p-4 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{t('filters', 'applicants')}</h3>
              <button
                onClick={() => setFilterDrawerOpen(false)}
                className="p-2 hover:bg-slate-100 rounded-full transition-colors dark:hover:bg-slate-800"
              >
                <X size={20} className="text-slate-500 dark:text-slate-400" />
              </button>
            </div>
          </div>

          <div className="p-4 space-y-4 max-h-[70vh] overflow-y-auto">

            {/* Job Filter */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2 dark:text-slate-200">{t('jobPosition', 'applicants')}</label>
              {companyFilters.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3 text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-400">
                  {t('selectCompaniesFirst', 'applicants')}
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-2 dark:border-slate-800 dark:bg-slate-800/50">
                  <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">
                    {jobFilters.length ? t('selected', 'applicants', { count: jobFilters.length }) : t('allJobs', 'applicants')}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {displayedJobPositions.map((j: any) => {
                      const jid = String(j._id || j.id || '');
                      const selected = jobFilters.includes(jid);
                      return (
                        <button
                          key={jid}
                          type="button"
                          onClick={() => {
                            setJobFilters((prev) => {
                              if (selected) return prev.filter((id) => id !== jid);
                              return [...prev, jid];
                            });
                          }}
                          className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                            selected
                              ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-300'
                              : 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                          }`}
                        >
                          {jobMap[j._id || j.id] || ''}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Status Filter (a saved page fixes the status) */}
            {!hasPageStatus && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2 dark:text-slate-200">{t('status', 'applicants')}</label>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-2 dark:border-slate-800 dark:bg-slate-800/50">
                <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">
                  {statusFilters.length ? t('selected', 'applicants', { count: statusFilters.length }) : t('allStatuses', 'applicants')}
                  {statusFilterNarrowed && (
                    <span className="mt-0.5 block text-[11px] text-slate-400 dark:text-slate-500">
                      {t('jobAllowedStatusesHint', 'applicants')}
                    </span>
                  )}
                </p>
                <div className="flex flex-wrap gap-2">
                  {jobStatusOptions.map((status) => {
                    const selected = statusFilters.some(
                      (value) => String(value).toLowerCase() === status.toLowerCase()
                    );
                    return (
                      <button
                        key={status}
                        type="button"
                        onClick={() => {
                          setStatusFilters((prev) => {
                            if (selected) {
                              return prev.filter(
                                (s) => String(s).toLowerCase() !== status.toLowerCase()
                              );
                            }
                            return [...prev, status];
                          });
                        }}
                        className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                          selected
                            ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-300'
                            : 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                        }`}
                      >
                        {statusLabel(status)}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
            )}

            {/* Gender Filter */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2 dark:text-slate-200">{t('gender', 'applicants')}</label>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-2 dark:border-slate-800 dark:bg-slate-800/50">
                <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">
                  {genderFilters.length ? t('selected', 'applicants', { count: genderFilters.length }) : t('allGenders', 'applicants')}
                </p>
                <div className="flex flex-wrap gap-2">
                  {genderOptions.map((g) => {
                    const selected = genderFilters.includes(g.id);
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => {
                          setGenderFilters((prev) => {
                            if (selected) return prev.filter((id) => id !== g.id);
                            return [...prev, g.id];
                          });
                        }}
                        className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                          selected
                            ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-300'
                            : 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                        }`}
                      >
                        {['Male', 'Female'].includes(g.title) ? t(g.title.toLowerCase(), 'personalInfo') : g.title}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Source Filter */}
            {sourceOptions.length > 0 && (
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2 dark:text-slate-200">{t('source', 'applicants')}</label>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-2 dark:border-slate-800 dark:bg-slate-800/50">
                  <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">
                    {sourceFilters.length ? t('selected', 'applicants', { count: sourceFilters.length }) : t('source', 'applicants')}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {sourceOptions.map((o) => {
                      const selected = sourceFilters.includes(o.id);
                      return (
                        <button
                          key={o.id}
                          type="button"
                          onClick={() => {
                            setSourceFilters((prev) =>
                              selected ? prev.filter((id) => id !== o.id) : [...prev, o.id]
                            );
                          }}
                          className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                            selected
                              ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-300'
                              : 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                          }`}
                        >
                          {o.title}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Clear Filters Button */}
            <button
              onClick={() => {
                setJobFilters([]);
                setStatusFilters([]);
                setGenderFilters([]);
                setSourceFilters([]);
                setQuery("");
                setCustomFilters([]);
                setFilterDrawerOpen(false);
              }}
              className="w-full px-4 py-3 bg-red-50 border border-red-200 rounded-xl text-red-700 font-medium hover:bg-red-100 transition-colors dark:bg-rose-500/10 dark:border-rose-500/20 dark:text-rose-300"
            >
              {t('clearAllFilters', 'applicants')}
            </button>

            {/* Custom Filter Settings Button */}
            <button
              onClick={() => {
                setFilterDrawerOpen(false);
                setCustomFilterOpen(true);
              }}
              className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-700 font-medium hover:bg-slate-100 transition-colors flex items-center justify-center gap-2 dark:bg-slate-800/50 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <SlidersHorizontal size={16} />
              <span>{t('customFilterSettings', 'applicants')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Photo Preview Modal */}
      {previewPhoto && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/90 backdrop-blur-lg"
          onClick={() => setPreviewPhoto(null)}
        >
          <button
            onClick={() => setPreviewPhoto(null)}
            className="absolute top-4 right-4 p-2 bg-white/10 backdrop-blur-sm rounded-full hover:bg-white/20 transition-colors"
          >
            <X size={24} className="text-white" />
          </button>
          <img
            src={previewPhoto}
            alt={t('applicantPhotoPreview', 'applicants')}
            className="max-h-[90vh] max-w-[90vw] object-contain rounded-2xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {/* Custom Filter Modal */}
      <CustomFilterModal
        open={customFilterOpen}
        onClose={() => setCustomFilterOpen(false)}
        jobPositions={jobPositions}
        applicants={[]}
        salaryRange={tableData?.salaryRange}
        companies={companies}
        jobPositionMap={jobPositionMap}
        customFilters={customFilters}
        setCustomFilters={setCustomFilters}
        columnFilters={columnFilters}
        setColumnFilters={setColumnFilters as any}
      />

      {/* Bulk Message Modal */}
      <BulkMessageModal
        isOpen={showBulkModal}
        onClose={() => setShowBulkModal(false)}
        recipients={selectedApplicantRecipients}
        companyId={selectedApplicantCompanyId || undefined}
        company={selectedApplicantCompany}
        onSuccess={() => {
          setShowBulkModal(false);
          clearSelection();
          Swal.fire({
            icon: 'success',
            title: t('success', 'applicants'),
            text: t('bulkMessageSuccess', 'applicants'),
            timer: 2000,
            showConfirmButton: false
          });
        }}
      />
    </div>
  );
}