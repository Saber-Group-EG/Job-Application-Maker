import { describeError } from '../../../../lib/userErrors';
import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useMoreToScroll } from '../../../../hooks/useMoreToScroll';

// Five-digit applicant numbers plus the cell's padding.
const APPLICANT_NO_MIN_WIDTH = 72;
import { useLocation, useParams } from 'react-router-dom';
import { useNavigate } from 'react-router';
import Swal from '../../../../utils/swal';
import { useAuth } from '../../../../context/AuthContext';
import { useLocale } from '../../../../context/LocaleContext';
import { useCompanyFilter } from '../../../../context/CompanyFilterContext';
import {
  useJobPositions,
  useCompanies,
  useUpdateApplicantStatus,
} from '../../../../hooks/queries';
import { useTableLayout } from '../../../../hooks/queries/useTableLayout';
import { toPlainString } from '../../../../utils/strings';
import { thumbnailCache } from '../../../../utils/persistentThumbnailCache';
import { paths } from '../../../../router/Paths';

// Components
import PageMeta from '../../../../components/common/PageMeta';
import BulkMessageModal from '../../../../components/modals/BulkMessageModal';
// import BulkWhatsAppModal from '../../../../components/modals/BulkWhatsAppModal';  // Bulk WhatsApp is hidden until the WhatsApp Business API is in use.
import InterviewScheduleModal from '../../../../components/modals/InterviewScheduleModal';
import StatusChangeModal from '../../../../components/modals/StatusChangeModal';
import MergeDuplicatesModal from '../../../../components/modals/MergeDuplicatesModal';
import CustomFilterModal from '../../../../components/modals/CustomFilterModal';
import { FilterHeaderCell } from './components/FilterHeaderCell';
import { StatusCell } from './components/StatusCell';
import { ChatIcon, AlertIcon } from '../../../../icons';

// Hooks
import { useTableState } from './hooks/useTableState';
import { useApplicantSelection } from './hooks/useApplicantSelection';
import { useBulkActions } from './hooks/useBulkActions';
import { useApplicantsTable } from '../../../../hooks/queries/useApplicantsTable';
import { useDebounce } from '../../../../hooks/useDebounce';
import { useAnimatedColumnDrag } from '../../../../hooks/useAnimatedColumnDrag';

// Utils
// import { exportToExcel } from './utils/exportHelpers';  // Applicant export is disabled system-wide.
import { normalizeGender } from './utils/filterHelpers';
import { isTrashed } from '../../../../pages/Recruiting/ApplicantPage/utils/statusUtils';
import {
  applicantsTableService,
  type ApplicantTableRow,
} from '../../../../services/applicantsTableService';

// Type
import {
  MaterialReactTable,
  MRT_SelectCheckbox,
  useMaterialReactTable,
  type MRT_ColumnDef,
} from 'material-react-table';
import { ThemeProvider, createTheme } from '@mui/material';
import { Skeleton } from '@mui/material';
import { Columns3, Copy, Flag, Ban, FileSignature, Pin, FileText, Mail, CalendarClock, RefreshCw, RotateCcw, Search, SlidersHorizontal, Star, Trash2, X, ArrowRightLeft, UserPlus, Upload } from 'lucide-react';
import { useShortlistBasis, type ShortlistBasis } from '../../../../hooks/useShortlistScore';
import ScoreHeader from './ScoreHeader';
import { RangeFilterHeaderCell } from './components/RangeFilterHeaderCell';
import { Button, Card, Dialog, IconButton, PageShell, filterSelectClass, focusRing, inputClass } from '../../../../components/ui/kit';

// Table surface colours, matching the kit's slate palette.
const SURFACE = {
  head: '#f8fafc',
  headDark: '#1e293b',
  border: '#f1f5f9',
  borderDark: '#1e293b',
};
import { useOpenContractEditor, useOpenOfferEditor } from '../../documentEditor/editorNavigation';
import { useApplicantMailCounts } from '../../../../hooks/queries/useMail';
import { formatSourceLabel } from '../../../../utils/publicJobLinks';
import { statusLabel, useStatusLabels } from '../../../../utils/statusLabel';


const APPLICANTS_DEFAULT_COLUMN_ORDER = [
  'mrt-row-select',
  'applicantNo',
  'profilePhoto',
  'fullName',
  'email',
  'messages',
  'phone',
  'gender',
  'companyId',
  'jobPositionId',
  'source',
  'expectedSalary',
  'sscore',
  'aiMatchScore',
  'status',
  'rejectionReasons',
  'lastComment',
  'submittedAt',
  'actions',
];

// Saved layouts predate newer columns; slot any that are missing into place.
const withNewColumns = (order: string[]): string[] => {
  if (order.includes('source')) return order;
  const afterJob = order.indexOf('jobPositionId');
  if (afterJob === -1) return [...order, 'source'];
  return [...order.slice(0, afterJob + 1), 'source', ...order.slice(afterJob + 1)];
};

// Pinned columns come first (after the select box), in the order the user
// pinned them; the rest keep their saved order.
const withPinnedFirst = (order: string[], pinned: string[]): string[] => {
  if (!pinned.length) return order;
  const pinnedHere = pinned.filter((id) => order.includes(id));
  const rest = order.filter((id) => id !== 'mrt-row-select' && !pinnedHere.includes(id));
  return [...(order.includes('mrt-row-select') ? ['mrt-row-select'] : []), ...pinnedHere, ...rest];
};

const APPLICANTS_DEFAULT_LAYOUT = {
  columnVisibility: { lastComment: false },
  columnSizing: {},
  columnOrder: APPLICANTS_DEFAULT_COLUMN_ORDER,
};

// Image loader pool to limit concurrent image loading
class ImageLoaderPool {
  private queue: Array<() => Promise<void>> = [];
  private active = 0;
  private maxConcurrent = 3; // Load only 3 images at once

  async add(task: () => Promise<void>): Promise<void> {
    return new Promise((resolve, reject) => {
      this.queue.push(async () => {
        try {
          await task();
          resolve();
        } catch (e) {
          reject(e);
        }
      });
      this.processQueue();
    });
  }

  private processQueue() {
    if (this.active >= this.maxConcurrent) return;
    if (this.queue.length === 0) return;

    this.active++;
    const task = this.queue.shift()!;
    task().finally(() => {
      this.active--;
      this.processQueue();
    });
  }
}

const imageLoader = new ImageLoaderPool();

// Optimized image compression with smaller dimensions
async function createCompressedDataUrl(
  src: string,
  maxBytes = 3072 // Reduced from 5120
): Promise<string> {
  if (!src) return src;

  // Check cache first (IndexedDB + in-memory)
  const cached = await thumbnailCache.get(src);
  if (cached) return cached;

  // Use OffscreenCanvas if available (better performance)
  if ('OffscreenCanvas' in window) {
    try {
      const response = await fetch(src);
      const blob = await response.blob();
      const bitmap = await createImageBitmap(blob);

      const MAX_DIM = 48;
      const { width, height } = bitmap;
      const ratio = Math.max(width / MAX_DIM, height / MAX_DIM, 1);
      const canvas = new OffscreenCanvas(
        Math.max(24, Math.round(width / ratio)),
        Math.max(24, Math.round(height / ratio))
      );
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('No context');

      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

      const blobResult = await canvas.convertToBlob({
        type: 'image/jpeg',
        quality: 0.5,
      });
      const dataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.readAsDataURL(blobResult);
      });

      thumbnailCache.set(src, dataUrl).catch(() => {});
      return dataUrl;
    } catch {
      // OffscreenCanvas unsupported or failed: fall back to a regular canvas below.
    }
  }

  // Regular canvas fallback with optimized settings
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'Anonymous';
    let resolved = false;

    const finish = (result: string) => {
      if (resolved) return;
      resolved = true;
      thumbnailCache.set(src, result).catch(() => {});
      resolve(result);
    };

    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) return finish(src);

        const MAX_DIM = 48;
        const { width, height } = img;
        const ratio = Math.max(width / MAX_DIM, height / MAX_DIM, 1);
        canvas.width = Math.max(24, Math.round(width / ratio));
        canvas.height = Math.max(24, Math.round(height / ratio));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        const qualities = [0.5, 0.4, 0.3, 0.2, 0.15];
        for (const q of qualities) {
          try {
            const dataUrl = canvas.toDataURL('image/jpeg', q);
            const b64 = dataUrl.split(',')[1] || '';
            const bytes = Math.ceil((b64.length * 3) / 4);
            if (bytes <= maxBytes) return finish(dataUrl);
          } catch {
            continue;
          }
        }

        finish(src);
      } catch {
        finish(src);
      }
    };

    img.onerror = () => finish(src);
    try {
      img.src = src;
    } catch {
      finish(src);
    }
    setTimeout(() => finish(src), 1000);
  });
}

// Progressive image component with lazy loading and placeholder
function ProgressiveImage({
  src,
  alt,
  onClick,
}: {
  src?: string | null;
  alt?: string;
  onClick?: () => void;
}) {
  const [thumb, setThumb] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const containerRef = useRef<HTMLDivElement>(null);
  const observerRef = useRef<IntersectionObserver | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!src || thumb) return;

    // Use Intersection Observer to lazy load only visible images
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && !thumb && mountedRef.current) {
            loadImageAsync();
            observer.disconnect();
          }
        });
      },
      { rootMargin: '100px' } // Start loading when within 100px of viewport
    );

    if (containerRef.current) {
      observer.observe(containerRef.current);
    }

    observerRef.current = observer;

    return () => {
      observer.disconnect();
    };
  }, [src]);

  const loadImageAsync = async () => {
    if (!src) return;

    if (typeof src === 'string' && src.startsWith('data:')) {
      setThumb(src);
      setIsLoading(false);
      return;
    }

    try {
      // Use requestIdleCallback to load images when browser is idle
      await new Promise((resolve) => {
        if ('requestIdleCallback' in window) {
          requestIdleCallback(resolve, { timeout: 2000 });
        } else {
          setTimeout(resolve, 50);
        }
      });

      // Use image loader pool to limit concurrency
      await imageLoader.add(async () => {
        if (!mountedRef.current) return;
        const compressed = await createCompressedDataUrl(src as string, 3072);
        if (mountedRef.current) {
          setThumb(compressed || (src as string));
          setIsLoading(false);
        }
      });
    } catch {
      if (mountedRef.current) {
        setThumb(src as string);
        setIsLoading(false);
      }
    }
  };

  const getInitials = () => {
    if (alt && alt.length > 0) {
      return alt.charAt(0).toUpperCase();
    }
    return '?';
  };

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full cursor-pointer overflow-hidden rounded-full"
      onClick={onClick}
    >
      {isLoading && !thumb && (
        <div className="absolute inset-0 flex h-full w-full items-center justify-center bg-slate-100 dark:bg-slate-800 animate-pulse rounded-full">
          <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">
            {getInitials()}
          </span>
        </div>
      )}
      {thumb && (
        <img
          loading="lazy"
          src={thumb}
          alt={alt || ''}
          className={`h-full w-full object-cover transition-opacity duration-300 ${
            isLoading ? 'opacity-0' : 'opacity-100'
          }`}
          decoding="async"
          onLoad={() => setIsLoading(false)}
        />
      )}
    </div>
  );
}

function ImageThumbnailComponent({
  src,
  alt,
  onClick,
}: {
  src?: string | null;
  alt?: string;
  onClick?: () => void;
}) {
  if (!src) {
    return (
      <div
        className="flex h-full w-full items-center justify-center text-sm font-semibold text-slate-500 dark:text-slate-400 cursor-pointer bg-slate-100 dark:bg-slate-800 rounded-full"
        onClick={onClick}
      >
        {alt && alt.charAt(0) ? alt.charAt(0).toUpperCase() : '-'}
      </div>
    );
  }

  return <ProgressiveImage src={src} alt={alt} onClick={onClick} />;
}

function getOptimizedPreviewUrl(src: string): string {
  if (!src) return src;
  if (src.startsWith('data:')) return src;
  try {
    const url = new URL(src);
    if (url.hostname.includes('cloudinary.com')) {
      const uploadIndex = src.indexOf('/upload/');
      if (uploadIndex !== -1) {
        const beforeUpload = src.substring(0, uploadIndex + 8);
        const afterUpload = src.substring(uploadIndex + 8);
        // Even smaller preview for modal
        return `${beforeUpload}w_400,h_400,c_limit,q_auto,f_auto/${afterUpload}`;
      }
    }
  } catch { /* ignore */ }
  return src;
}

function PhotoPreviewImage({
  src,
  onLoad,
}: {
  src: string;
  onLoad?: (loadedSrc: string) => void;
}) {
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(false);
  const previewUrl = getOptimizedPreviewUrl(src);

  useEffect(() => {
    if (!previewUrl) return;
    setIsLoading(true);
    setError(false);
    setLoadedSrc(null);

    const img = new Image();
    img.src = previewUrl;
    img.loading = 'eager';
    img.onload = () => {
      setLoadedSrc(previewUrl);
      setIsLoading(false);
      onLoad?.(previewUrl);
    };
    img.onerror = () => {
      setError(true);
      setIsLoading(false);
      setLoadedSrc(previewUrl);
      onLoad?.(previewUrl);
    };
  }, [previewUrl, onLoad]);

  if (isLoading) {
    return (
      <div className="flex h-[60vh] w-full items-center justify-center bg-slate-100 dark:bg-slate-800 rounded-lg">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-brand-500 border-t-transparent" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-[60vh] w-full items-center justify-center bg-slate-100 dark:bg-slate-800 rounded-lg text-slate-500">
        Failed to load image
      </div>
    );
  }

  return (
    <img
      src={loadedSrc ?? undefined}
      alt="Applicant photo preview"
      className="max-h-[85vh] max-w-full rounded-lg shadow-2xl"
      onClick={(e) => e.stopPropagation()}
      loading="eager"
    />
  );
}

type ApplicantsProps = {
  layoutKey?: string;
  defaultLayout?: typeof APPLICANTS_DEFAULT_LAYOUT;
  onlyStatus?: string | string[];
  onlyJobPositions?: string[];
  companyIdOverride?: string | string[] | undefined;
};

export default function Applicants({
  layoutKey,
  defaultLayout,
  onlyStatus,
  onlyJobPositions,
  companyIdOverride,
}: ApplicantsProps = {}) {
  const navigate = useNavigate();
  const { user, hasPermission } = useAuth();
  const { t, dir, locale } = useLocale();
  const statusNames = useStatusLabels();
  const location = useLocation();
  const params = useParams();

  // Dashboard quick filter: ?unseen=1 shows only applicants this user has
  // not opened, submitted in the last 30 days.
  const unseenMode = useMemo(() => {
    const value = new URLSearchParams(location.search).get('unseen');
    return value === '1' || value === 'true';
  }, [location.search]);

  const {
    layout,
    saveLayout,
    isLoaded: isLayoutLoaded,
  } = useTableLayout(
    layoutKey || 'applicants_table',
    defaultLayout || APPLICANTS_DEFAULT_LAYOUT
  );

  const mergedVisibility = useMemo(
    () => ({
      lastComment: false,
      ...layout.columnVisibility,
    }),
    [layout.columnVisibility]
  );

  const handleSaveLayout = useCallback(
    (updates: Parameters<typeof saveLayout>[0]) => {
      if (!isLayoutLoaded) return;
      saveLayout(updates);
    },
    [isLayoutLoaded, saveLayout]
  );

  // Columns the user pinned with the pin button in their header. Nothing is
  // pinned until they choose.
  const pinnedColumns = useMemo(
    () => (Array.isArray(layout.columnPinning) ? layout.columnPinning : []).filter((id) => id !== 'mrt-row-select'),
    [layout.columnPinning]
  );
  const togglePinnedColumn = useCallback(
    (columnId: string) => {
      const next = pinnedColumns.includes(columnId)
        ? pinnedColumns.filter((id) => id !== columnId)
        : [...pinnedColumns, columnId];
      handleSaveLayout({ columnPinning: next });
    },
    [pinnedColumns, handleSaveLayout]
  );
  const effectiveColumnOrder = useMemo(
    () =>
      withPinnedFirst(
        Array.isArray(layout.columnOrder) && layout.columnOrder.length
          ? withNewColumns(layout.columnOrder)
          : APPLICANTS_DEFAULT_COLUMN_ORDER,
        pinnedColumns
      ),
    [layout.columnOrder, pinnedColumns]
  );

  const {
    containerRef: tableContainerRef,
    handleColumnOrderChange,
    onHeaderMouseDown,
  } = useAnimatedColumnDrag({
    columnOrder: effectiveColumnOrder,
    onReorder: (nextOrder) => handleSaveLayout({ columnOrder: nextOrder }),
  });

  const updateStatus = useUpdateApplicantStatus();

  const effectiveOnlyStatus = useMemo((): string | string[] | undefined => {
    if (onlyStatus && !(Array.isArray(onlyStatus) && onlyStatus.length === 0))
      return onlyStatus;
    if (params.status) return params.status;
    const searchParams = new URLSearchParams(location.search);
    const qStatus = searchParams.get('status');
    if (qStatus) return qStatus;
    return undefined;
  }, [onlyStatus, params.status, location.search]);

  const effectiveSearch = useMemo((): string | undefined => {
    const searchParams = new URLSearchParams(location.search);
    const q = searchParams.get('search');
    return q || undefined;
  }, [location.search]);

  const effectiveOnlyJobPositions = useMemo((): string[] | undefined => {
    if (onlyJobPositions && onlyJobPositions.length > 0)
      return onlyJobPositions;
    const searchParams = new URLSearchParams(location.search);
    const qJobPositions = searchParams.get('jobPositions');
    if (qJobPositions)
      return qJobPositions.split(',').map(decodeURIComponent).filter(Boolean);
    return undefined;
  }, [onlyJobPositions, location.search]);

  const isSuperAdmin = useMemo(() => {
    const roleName = user?.roleId?.name;
    return (
      typeof roleName === 'string' && roleName.toLowerCase() === 'super admin'
    );
  }, [user?.roleId?.name]);

  // Same permission as the merge button on the applicant page.
  const canMergeDuplicates = isSuperAdmin || hasPermission('Applicant Management', 'write');
  // Applicant whose duplicates are being merged (opened from the yellow icon).
  const [mergeApplicantId, setMergeApplicantId] = useState<string | null>(null);

  const canRestore = useMemo(() => {
    if (isSuperAdmin) return true;
    return (
      hasPermission('Restore Applicant', 'write') ||
      hasPermission('Restore Applicant', 'create')
    );
  }, [isSuperAdmin, hasPermission]);

  const persistedTableState = useMemo(() => {
    try {
      const rawLocal = localStorage.getItem('applicants_table_state');
      if (rawLocal) return JSON.parse(rawLocal);
      const raw = sessionStorage.getItem('applicants_table_state');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }, []);

  const urlParams = useMemo(() => {
    const searchParams = new URLSearchParams(location.search);
    return {
      status: searchParams.get('status'),
      company: searchParams.get('company'),
      startDate: searchParams.get('startDate'),
      endDate: searchParams.get('endDate'),
    };
  }, [location.search]);

  const currentUserId = useMemo(
    () => String((user as any)?._id || (user as any)?.id || ''),
    [user]
  );

  const {
    selectedCompanyId: globalSelectedCompanyId,
    companyOptions: filterCompanyOptions,
  } = useCompanyFilter();
  const apiCompanyId = useMemo(() => {
    if (companyIdOverride !== undefined) return companyIdOverride as any;
    if (!user) return undefined;
    const roleName = user?.roleId?.name?.toLowerCase();
    const isSuperAdminRole = roleName === 'super admin';
    const userCompanyId = user?.companies?.map((c) =>
      typeof c.companyId === 'string' ? c.companyId : c.companyId._id
    );
    if (isSuperAdminRole) return undefined;
    return userCompanyId?.length ? userCompanyId : undefined;
  }, [companyIdOverride, user]);

  // The header company picker narrows the list to one company for multi-company
  // accounts and super admins. A page with a fixed company keeps its own scope.
  const headerCompanyId =
    companyIdOverride === undefined ? globalSelectedCompanyId : null;
  const companyScopeIds = useMemo((): string[] | undefined => {
    if (companyIdOverride !== undefined) {
      return (Array.isArray(companyIdOverride)
        ? companyIdOverride
        : [companyIdOverride]
      ).filter(Boolean) as string[];
    }
    if (headerCompanyId) return [headerCompanyId];
    return (apiCompanyId as string[] | undefined) ?? undefined;
  }, [companyIdOverride, headerCompanyId, apiCompanyId]);

  const [excludeModes] = useState<Record<string, boolean>>({});

  const openOfferEditor = useOpenOfferEditor();


  const openContractEditor = useOpenContractEditor();

  // A single scoped company makes the company column redundant.
  const { isMultiCompany } = useCompanyFilter();
  const showCompanyColumn = useMemo(() => {
    // One company: no Company column or filter anywhere.
    if (!isMultiCompany) return false;
    if (!companyScopeIds) return true;
    return companyScopeIds.length > 1;
  }, [companyScopeIds, isMultiCompany]);

  const [globalFilter, setGlobalFilter] = useState('');
  const [shortlistBasis, setShortlistBasis] = useShortlistBasis();

  const {
    data: jobPositions = [],
    isFetching: isJobPositionsFetching,
    isFetched: isJobPositionsFetched,
    refetch: refetchJobPositions,
  } = useJobPositions(companyScopeIds as any, false, undefined, {
    enabled: true,
  });

  const searchCompanyId = useMemo(() => {
    if (!effectiveSearch) return undefined;
    if (headerCompanyId) return [headerCompanyId];
    return filterCompanyOptions.map((c) => c.id);
  }, [effectiveSearch, headerCompanyId, filterCompanyOptions]);

  const finalCompanyId = searchCompanyId ?? companyScopeIds;

  const {
    data: allCompaniesRaw = [],
    refetch: refetchCompanies,
    isFetching: isCompaniesFetching,
    isFetched: isCompaniesFetched,
  } = useCompanies(apiCompanyId as any);

  // Emails per applicant, counted on the server (scoped to the user's
  // companies and departments).
  const { data: mailCounts } = useApplicantMailCounts();
  const mailCountByApplicantId = useMemo(
    () => new Map(Object.entries(mailCounts || {})),
    [mailCounts]
  );

  const {
    rowSelection,
    setRowSelection,
    columnFilters,
    setColumnFilters,
    sorting,
    setSorting,
    pagination,
    setPagination,
    customFilters,
    setCustomFilters,
    initialColumnFilters: effectiveColumnFilters,
  } = useTableState({
    onlyStatus: effectiveOnlyStatus,
    onlyJobPositions: effectiveOnlyJobPositions,
    showCompanyColumn,
    jobPositionMap: {},
    persistedState: persistedTableState,
  });

  // Switching the header company starts a new result set: first page, no
  // selections carried over from the previous company.
  useEffect(() => {
    setPagination((prev: any) =>
      prev.pageIndex === 0 ? prev : { ...prev, pageIndex: 0 }
    );
    setRowSelection({});
  }, [headerCompanyId, setPagination, setRowSelection]);

  useEffect(() => {
    if (urlParams.status) {
      setColumnFilters((prev: any) => {
        const withoutStatus = prev.filter((f: any) => f.id !== 'status');
        const existing = prev.find((f: any) => f.id === 'status');
        const newValue = [urlParams.status];
        if (existing) {
          const existingValue = Array.isArray(existing.value)
            ? existing.value
            : [existing.value];
          if (JSON.stringify(existingValue) === JSON.stringify(newValue))
            return prev;
        }
        return [...withoutStatus, { id: 'status', value: newValue }];
      });
    }
    if (urlParams.company) {
      setColumnFilters((prev: any) => {
        const withoutCompany = prev.filter((f: any) => f.id !== 'companyId');
        const existing = prev.find((f: any) => f.id === 'companyId');
        const newValue = [urlParams.company];
        if (existing) {
          const existingValue = Array.isArray(existing.value)
            ? existing.value
            : [existing.value];
          if (JSON.stringify(existingValue) === JSON.stringify(newValue))
            return prev;
        }
        return [...withoutCompany, { id: 'companyId', value: newValue }];
      });
    }
  }, [urlParams.status, urlParams.company, setColumnFilters]);

  const selectedCompanyFilterValue = useMemo(():
    | string[]
    | string
    | null
    | undefined => {
    // The header picker wins: the table is already scoped to that company.
    if (headerCompanyId) {
      return headerCompanyId;
    }
    const companyFilter = effectiveColumnFilters.find(
      (f: any) => f.id === 'companyId'
    );
    if (companyFilter?.value) {
      const value = companyFilter.value;
      if (Array.isArray(value)) {
        return value as string[];
      }
      if (typeof value === 'string') {
        return value;
      }
      if (value === null) {
        return null;
      }
      return undefined;
    }
    return undefined;
  }, [effectiveColumnFilters, headerCompanyId]);

  // Debounced so typing in the search box doesn't send a request per key.
  const debouncedGlobalFilter = useDebounce(globalFilter, 300);
  const tableRequest = useMemo(
    () => ({
      companyIds: (finalCompanyId as string[] | undefined) || undefined,
      columnFilters: (effectiveColumnFilters as any[]).map((f) => ({
        id: f.id,
        value: f.value,
      })),
      excludeColumns: layout.excludeColumns ?? [],
      customFilters,
      globalFilter: debouncedGlobalFilter,
      companyFilterValue: selectedCompanyFilterValue ?? null,
      onlyStatus: effectiveOnlyStatus,
      onlyJobPositions: effectiveOnlyJobPositions,
      search: effectiveSearch,
      sorting,
      pageIndex: pagination.pageIndex,
      pageSize: pagination.pageSize,
      locale,
    }),
    [
      finalCompanyId,
      effectiveColumnFilters,
      layout.excludeColumns,
      customFilters,
      debouncedGlobalFilter,
      selectedCompanyFilterValue,
      effectiveOnlyStatus,
      effectiveOnlyJobPositions,
      effectiveSearch,
      sorting,
      pagination.pageIndex,
      pagination.pageSize,
      locale,
    ]
  );
  const {
    data: searchedData,
    error,
    refetch: refetchApplicants,
    isFetching: isApplicantsFetching,
    isFetched: isApplicantsFetched,
    isPlaceholderData: isTablePlaceholder,
  } = useApplicantsTable(tableRequest, { enabled: Boolean(user), fetchAll: unseenMode });

  // A header search (?search=) that matches nothing must not empty the table:
  // keep the unfiltered list on screen behind a "no matches" notice. The
  // search result never replaces the base list; clearing the search drops it.
  const searchFoundNothing =
    Boolean(effectiveSearch) &&
    !isTablePlaceholder &&
    searchedData !== undefined &&
    (searchedData.total ?? 0) === 0;
  const baseRequest = useMemo(() => ({ ...tableRequest, search: undefined }), [tableRequest]);
  const { data: baseData } = useApplicantsTable(baseRequest, {
    enabled: Boolean(user) && searchFoundNothing,
    fetchAll: unseenMode,
  });
  const tableData = searchFoundNothing ? baseData ?? searchedData : searchedData;
  const clearHeaderSearch = useCallback(() => {
    const next = new URLSearchParams(location.search);
    next.delete('search');
    const qs = next.toString();
    navigate(`${location.pathname}${qs ? `?${qs}` : ''}`, { replace: true });
  }, [location.pathname, location.search, navigate]);
  const pageRows: ApplicantTableRow[] = useMemo(() => tableData?.rows ?? [], [tableData]);
  const totalRows = tableData?.total ?? 0;

  // While switching between the quick filter and the normal list, React Query
  // keeps the previous result on screen. Its shape no longer matches the
  // current mode, so treat it as loading instead of showing the wrong rows.
  const tableDataInMode = Boolean(tableData) && Boolean(tableData?.allRows) === unseenMode;

  // The API has no unseen filter, so load the full result set and narrow it
  // here. submittedAt + isSeen match the dashboard's "last 30 days" count.
  const unseenRows = useMemo(() => {
    if (!unseenMode) return pageRows;
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    return pageRows.filter((row) => {
      if (row.isSeen) return false;
      const submitted = row.submittedAt ?? row.createdAt;
      const at = submitted ? new Date(submitted).getTime() : NaN;
      return Number.isFinite(at) && at >= cutoff;
    });
  }, [pageRows, unseenMode]);

  // Paging is still manual (the table state drives it), but the slice now
  // comes from the filtered rows instead of the server page.
  const visibleRows = useMemo(() => {
    if (!unseenMode) return pageRows;
    const start = pagination.pageIndex * pagination.pageSize;
    return unseenRows.slice(start, start + pagination.pageSize);
  }, [unseenMode, pageRows, unseenRows, pagination.pageIndex, pagination.pageSize]);
  const visibleTotal = unseenMode ? unseenRows.length : totalRows;

  // Entering or leaving the quick filter starts a new result set.
  const prevUnseenMode = useRef(unseenMode);
  useEffect(() => {
    if (prevUnseenMode.current === unseenMode) return;
    prevUnseenMode.current = unseenMode;
    setPagination((p: { pageIndex: number; pageSize: number }) => ({ ...p, pageIndex: 0 }));
    if (unseenMode) {
      setColumnFilters([]);
      setCustomFilters([]);
      setSorting([{ id: 'submittedAt', desc: true }]);
      setRowSelection({});
    }
  }, [unseenMode, setPagination, setColumnFilters, setCustomFilters, setSorting, setRowSelection]);

  // The filtered set can be shorter than the page the user was on.
  useEffect(() => {
    if (!unseenMode) return;
    const maxPageIndex = Math.max(0, Math.ceil(unseenRows.length / pagination.pageSize) - 1);
    if (pagination.pageIndex > maxPageIndex) {
      setPagination((p: { pageIndex: number; pageSize: number }) => ({ ...p, pageIndex: maxPageIndex }));
    }
  }, [unseenMode, unseenRows.length, pagination.pageIndex, pagination.pageSize, setPagination]);

  const clearUnseen = useCallback(() => {
    const next = new URLSearchParams(location.search);
    next.delete('unseen');
    const search = next.toString();
    navigate(`${location.pathname}${search ? `?${search}` : ''}`);
  }, [location.pathname, location.search, navigate]);

  // Back to the first page whenever the result set or its order changes.
  const filterSignature = JSON.stringify([
    sorting,
    columnFilters,
    layout.excludeColumns,
    customFilters,
    debouncedGlobalFilter,
    selectedCompanyFilterValue,
    effectiveOnlyStatus,
    effectiveOnlyJobPositions,
    effectiveSearch,
    unseenMode,
  ]);
  const prevFilterSignature = useRef(filterSignature);
  useEffect(() => {
    if (prevFilterSignature.current === filterSignature) return;
    prevFilterSignature.current = filterSignature;
    setPagination((p: any) => (p.pageIndex === 0 ? p : { ...p, pageIndex: 0 }));
  }, [filterSignature, setPagination]);

  const jobPositionMap = useMemo(() => {
    const map: Record<string, any> = {};
    const getIdValue = (v: any) =>
      typeof v === 'string' ? v : (v?._id ?? v?.id);
    jobPositions.forEach((job: any) => {
      const ids = new Set<string>();
      const primary = getIdValue(job._id) || getIdValue(job.id);
      if (primary) ids.add(primary);
      if (job._id && typeof job._id === 'object' && job._id._id)
        ids.add(job._id._id);
      if (job.id && typeof job.id === 'object' && job.id._id)
        ids.add(job.id._id);
      ids.forEach((id) => {
        if (id) map[id] = job;
      });
    });
    return map;
  }, [jobPositions]);

  const companyMap = useMemo(() => {
    const map: Record<string, any> = {};
    allCompaniesRaw.forEach((company: any) => {
      const stringId =
        typeof company._id === 'string' ? company._id : company._id?._id;
      if (stringId) map[stringId] = company;
      if (company._id) map[company._id] = company;
    });
    return map;
  }, [allCompaniesRaw]);

  const genderOptions = useMemo(() => {
    const items = tableData?.genderOptions ?? [];
    const ordered = [
      ...['Male', 'Female'].filter((g) => items.includes(g)),
      ...items.filter((g) => g !== 'Male' && g !== 'Female'),
    ];
    return ordered.map((g) => ({ id: g, title: g }));
  }, [tableData?.genderOptions]);

  const sourceOptions = useMemo(
    () =>
      (tableData?.sourceOptions ?? []).map((value: string) => ({
        label: value === '__none' ? t('sourceUnknown', 'applicants') : formatSourceLabel(value),
        value,
      })),
    [tableData?.sourceOptions, t]
  );

  const departmentOptions = useMemo(
    () =>
      (tableData?.departmentOptions ?? []).map((d) => ({
        label: (locale === 'ar' ? d.name?.ar || d.name?.en : d.name?.en || d.name?.ar) || d.id,
        value: d.id,
      })),
    [tableData?.departmentOptions, locale]
  );

  const jobOptions = useMemo(() => {
    const getIdValue = (v: any) =>
      typeof v === 'string' ? v : (v?._id ?? v?.id);

    // Helper function to extract string title from object or string (locale-aware)
    const getTitleString = (title: any): string => {
      if (!title) return '';
      if (typeof title === 'string') return title;
      if (typeof title === 'object') {
        if (locale === 'ar') {
          return (
            title.ar || title.en || title.name || Object.values(title)[0] || ''
          );
        }
        return (
          title.en || title.ar || title.name || Object.values(title)[0] || ''
        );
      }
      return String(title);
    };

    return jobPositions
      .map((j: any) => {
        const id = getIdValue(j._id) || getIdValue(j.id) || '';
        const title = getTitleString(j.title);

        const companyId = j.companyId?._id || j.companyId;
        const company = allCompaniesRaw.find((c: any) => {
          const cId = typeof c._id === 'string' ? c._id : c._id?._id;
          return cId === companyId;
        });
        const companyName = getTitleString(company?.name || '');

        // Non-trashed applicants per job, counted on the server.
        const applicantCount = tableData?.jobCounts?.[id] ?? 0;

        return { id, title, companyName, companyId, applicantCount };
      })
      .filter((x) => x.id && x.title);
  }, [jobPositions, allCompaniesRaw, tableData?.jobCounts, locale]);

  const companyOptions = useMemo(() => {
    return allCompaniesRaw
      .map((c: any) => {
        const id = typeof c._id === 'string' ? c._id : c._id?._id || '';
        const title = toPlainString(c?.name, locale) || '';
        return { id, title };
      })
      .filter((x) => x.id && x.title);
  }, [allCompaniesRaw, locale]);

  // Cascading filter: the header company picker or the company column filter
  // narrows the job options to the jobs of those companies.
  const selectedCompanyIdsForJobs = useMemo(() => {
    if (headerCompanyId) return [headerCompanyId];
    const companyFilter = columnFilters.find((f: any) => f.id === 'companyId');
    if (!companyFilter?.value) return [] as string[];
    const value = companyFilter.value;
    return Array.isArray(value) ? value : [value];
  }, [columnFilters, headerCompanyId]);

  // Map jobId -> companyId for quick lookup
  const jobToCompanyMap = useMemo(() => {
    const map = new Map<string, string>();
    jobPositions.forEach((job: any) => {
      const jobId = typeof job._id === 'string' ? job._id : job._id?._id;
      const companyId = job.companyId?._id || job.companyId;
      if (jobId && companyId) {
        map.set(jobId, companyId);
      }
    });
    return map;
  }, [jobPositions]);

  // Filter job options based on selected companies
  const filteredJobOptions = useMemo(() => {
    if (selectedCompanyIdsForJobs.length === 0) {
      return jobOptions;
    }
    return jobOptions.filter((job) => {
      const jobCompanyId = jobToCompanyMap.get(job.id);
      return jobCompanyId && selectedCompanyIdsForJobs.includes(jobCompanyId);
    });
  }, [selectedCompanyIdsForJobs, jobOptions, jobToCompanyMap]);

  // Clear invalid job filters when company selection changes
  useEffect(() => {
    const selectedJobIds = columnFilters.find(
      (f: any) => f.id === 'jobPositionId'
    )?.value;
    if (
      selectedJobIds &&
      Array.isArray(selectedJobIds) &&
      selectedJobIds.length > 0
    ) {
      const validJobIds = filteredJobOptions.map((j) => j.id);
      const invalidJobs = selectedJobIds.filter(
        (jobId: string) => !validJobIds.includes(jobId)
      );
      if (invalidJobs.length > 0) {
        const remainingJobs = selectedJobIds.filter((jobId: string) =>
          validJobIds.includes(jobId)
        );
        setColumnFilters((prev: any[]) => {
          const without = prev.filter((f) => f.id !== 'jobPositionId');
          if (remainingJobs.length === 0) {
            return without;
          }
          return [...without, { id: 'jobPositionId', value: remainingJobs }];
        });
      }
    }
  }, [
    selectedCompanyIdsForJobs,
    filteredJobOptions,
    columnFilters,
    setColumnFilters,
  ]);

  const jobPositionFilterOptions = useMemo(() => {
    return filteredJobOptions.map((j) => {
      const coId =
        typeof j.companyId === 'string'
          ? j.companyId
          : (j.companyId?._id ?? j.companyId?.id ?? '');
      const company = companyMap[coId];
      const companyName = company
        ? toPlainString(company?.name, locale) || company?.title || ''
        : '';
      return {
        label: j.title,
        subtitle: companyName || undefined,
        value: j.id,
        companyId: coId,
      };
    });
  }, [filteredJobOptions, companyMap, locale]);



  const duplicatesOnlyEnabled = useMemo(
    () =>
      Array.isArray(customFilters) &&
      customFilters.some(
        (f: any) => f?.fieldId === '__duplicates_only' && f?.value === true
      ),
    [customFilters]
  );

  const selectedCompanyFilter = useMemo(() => {
    if (Array.isArray(selectedCompanyFilterValue)) return selectedCompanyFilterValue;
    if (typeof selectedCompanyFilterValue === 'string') return [selectedCompanyFilterValue];
    return null;
  }, [selectedCompanyFilterValue]);

  const statusFilterOptions = useMemo(() => {
    const statuses = new Map<string, string>();
    allCompaniesRaw.forEach((company: any) => {
      (company?.settings?.statuses || []).forEach((st: any) => {
        const name = st?.name?.trim();
        if (name) statuses.set(name.toLowerCase(), name);
      });
    });
    if (statuses.size === 0) {
      (tableData?.statusValues ?? []).forEach((st) => statuses.set(st.toLowerCase(), st));
    }
    const unique = Array.from(statuses.values());
    const defaultOrder = ['pending', 'approved', 'interview', 'interviewed', 'rejected', 'trashed'];
    const sorted = [
      ...defaultOrder
        .map((key) => unique.find((st) => st.toLowerCase() === key))
        .filter(Boolean) as string[],
      ...unique
        .filter((st) => !defaultOrder.includes(st.toLowerCase()))
        .sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase())),
    ];
    void statusNames; // re-run when companies' status names load or change
    return sorted.map((status) => ({
      id: status,
      title: statusLabel(status),
    }));
  }, [allCompaniesRaw, tableData?.statusValues, statusNames]);

  // Rows seen on any loaded page (or fetched for a selection), so selection
  // and bulk actions work for applicants that aren't on the current page.
  const [knownRowsById, setKnownRowsById] = useState<Map<string, ApplicantTableRow>>(
    () => new Map()
  );
  useEffect(() => {
    if (!pageRows.length) return;
    setKnownRowsById((prev) => {
      const next = new Map(prev);
      pageRows.forEach((r) => next.set(r._id, r));
      return next;
    });
  }, [pageRows]);
  useEffect(() => {
    const missing = Object.keys(rowSelection).filter((id) => !knownRowsById.has(id));
    if (!missing.length) return;
    let cancelled = false;
    applicantsTableService
      .rowsByIds(missing, finalCompanyId as string[] | undefined, effectiveSearch)
      .then((rows) => {
        if (cancelled || !rows.length) return;
        setKnownRowsById((prev) => {
          const next = new Map(prev);
          rows.forEach((r) => next.set(r._id, r));
          return next;
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [rowSelection, knownRowsById, finalCompanyId, effectiveSearch]);
  const knownRows = useMemo(() => Array.from(knownRowsById.values()), [knownRowsById]);

  const {
    selectedApplicantIds,
    selectedApplicantRecipients,
    selectedApplicantsForInterview,
    selectedApplicantCompanyId,
    selectedApplicantCompany,
    selectedApplicantCount,
    selectedApplicants,
  } = useApplicantSelection({
    rowSelection,
    applicants: knownRows as any[],
    allCompaniesRaw,
  });
  // One applicant picked: open the editor exactly as from their page (prefilled

  // from them and their job), not as a bulk offer for one person.

  const singleDocTarget = selectedApplicants.length === 1

    ? {

        applicantId: String(selectedApplicants[0]._id),

        companyId: selectedApplicantCompanyId!,

        jobPositionId: (() => {

          const j = (selectedApplicants[0] as { jobPositionId?: unknown }).jobPositionId;

          return typeof j === 'string' ? j : (j as { _id?: string } | null | undefined)?._id || null;

        })(),

      }

    : null;

  const selectedTrashedApplicants = useMemo(() => {
    if (!selectedApplicantIds.length) return [];
    const ids = new Set(selectedApplicantIds);
    return knownRows.filter((a) => ids.has(a._id) && isTrashed(a as any));
  }, [selectedApplicantIds, knownRows]);

  const handleBulkRestore = useCallback(async () => {
    if (selectedTrashedApplicants.length === 0) return;

    const result = await Swal.fire({
      title: t('bulkRestoreTitle', 'applicants'),
      text: t('bulkRestoreText', 'applicants'),
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#22c55e',
      cancelButtonColor: '#6b7280',
      confirmButtonText: t('restore', 'applicants'),
      cancelButtonText: t('cancel', 'common'),
    });

    if (!result.isConfirmed) return;

    try {
      for (const applicant of selectedTrashedApplicants) {
        const orig = applicant as any;
        const previousStatus = orig.previousStatus || 'pending';
        await updateStatus.mutateAsync({
          id: orig._id,
          data: { status: previousStatus },
        });
        setRowSelection((prev: any) => {
          const next = { ...prev };
          delete next[orig._id];
          return next;
        });
      }
    } catch {
      // toast handled by mutation
    }
  }, [selectedTrashedApplicants, t, updateStatus, setRowSelection]);

  const selectedApplicantJobIds = useMemo(() => {
    const jobIds = new Set<string>();
    const ids = new Set(selectedApplicantIds);

    knownRows.forEach((applicant: any) => {
      const applicantId =
        typeof applicant._id === 'string'
          ? applicant._id
          : applicant._id?._id || applicant.id;
      if (!ids.has(applicantId)) return;

      const jobId =
        (typeof applicant.jobPositionId === 'string'
          ? applicant.jobPositionId
          : applicant.jobPositionId?._id) ||
        applicant.job?._id ||
        applicant.jobId;

      if (jobId) {
        jobIds.add(typeof jobId === 'string' ? jobId : jobId._id || jobId.id);
      }
    });

    return Array.from(jobIds);
  }, [selectedApplicantIds, knownRows]);

  const {
    isDeleting,
    isProcessing,
    isSubmittingBulkInterview,
    isSubmittingBulkStatus,
    showBulkModal,
    showBulkInterviewModal,
    showBulkInterviewPreviewModal,
    showBulkStatusModal,
    showBulkPreviewFallbackModal,
    bulkFormResetKey,
    bulkInterviewError,
    bulkStatusError,
    bulkInterviewIntervalMinutes,
    bulkInterviewForm,
    bulkNotificationChannels,
    bulkEmailOption,
    bulkCustomEmail,
    bulkPhoneOption,
    bulkCustomPhone,
    bulkMessageTemplate,
    bulkInterviewEmailSubject,
    bulkPreviewHtml,
    bulkInterviewPreviewItems,
    bulkStatusForm,
    setShowBulkModal,
    setShowBulkInterviewModal,
    setShowBulkInterviewPreviewModal,
    setShowBulkStatusModal,
    setShowBulkPreviewFallbackModal,
    setBulkInterviewError,
    setBulkStatusError,
    setBulkInterviewIntervalMinutes,
    setBulkInterviewForm,
    setBulkNotificationChannels,
    setBulkEmailOption,
    setBulkCustomEmail,
    setBulkPhoneOption,
    setBulkCustomPhone,
    setBulkMessageTemplate,
    setBulkInterviewEmailSubject,
    setBulkPreviewHtml,
    setBulkStatusForm,
    handleBulkDelete,
    handleBulkStatusChange,
    handleBulkInterviewSubmit,
    handlePreviewBulkInterviews,
    openBulkInterviewModal,
    resetBulkInterviewModal,
    fillBulkCompanyAddress,
  } = useBulkActions({
    selectedApplicantIds,
    selectedApplicantsForInterview,
    selectedApplicantCompanyId,
    selectedApplicantCompany,
    jobTitleOf: (jobPositionId?: string) => {
      const title = jobPositionId ? jobPositionMap[jobPositionId]?.title : undefined;
      return typeof title === 'string' ? title : title?.[locale] || title?.en || title?.ar || '';
    },
    onClearSelection: () => setRowSelection({}),
  });

  // Selected applicants who didn't show up before (named in the status window,
  // each with a button to take them out of the selection).
  const selectedNoShowFlagged = useMemo(
    () =>
      selectedApplicants
        .filter((a) => (a.noShow?.total ?? 0) > 0)
        .map((a) => ({ id: a._id, name: a.fullName, count: a.noShow?.total ?? 0, lastAt: a.noShow?.lastAt ?? null })),
    [selectedApplicants]
  );
  const deselectApplicants = useCallback((ids: string[]) => {
    setRowSelection((prev: Record<string, boolean>) => {
      const next = { ...prev };
      ids.forEach((id) => delete next[id]);
      return next;
    });
  }, []);

  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1920
  );

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const isLaptopViewport = viewportWidth <= 1440;
  const selectColumnWidth = isLaptopViewport ? 36 : 48;

  // Cell text keeps its own direction (an English name or an email in the
  // Arabic table) but sits on the page's start side, and is cut with "…".
  const cellTextStyle = useMemo(
    () => ({ textAlign: dir === 'rtl' ? 'right' : 'left' }) as const,
    [dir]
  );

  // Columns the user pinned (and the select box before them) stay in place
  // while the table scrolls sideways, on the page's start side (right in
  // Arabic). CSS sticky with inset-inline-start, so it follows the page direction.
  const stickySx = (table: any, columnId: string, isHead: boolean): Record<string, string | number> => {
    if (!pinnedColumns.length) return {};
    const isSticky = (id: string) => id === 'mrt-row-select' || pinnedColumns.includes(id);
    if (!isSticky(columnId)) return {};
    const cols = table.getVisibleLeafColumns() as Array<{ id: string; getSize: () => number }>;
    const at = cols.findIndex((c) => c.id === columnId);
    if (at < 0) return {};
    const width = (c: { id: string; getSize: () => number }) => (c.id === 'mrt-row-select' ? selectColumnWidth : c.getSize());
    const offset = cols.slice(0, at).filter((c) => isSticky(c.id)).reduce((sum, c) => sum + width(c), 0);
    return {
      position: 'sticky',
      insetInlineStart: `${offset}px`,
      zIndex: isHead ? 4 : 2,
      backgroundColor: isHead ? (isDarkMode ? SURFACE.headDark : SURFACE.head) : isDarkMode ? '#0f172a' : '#ffffff',
    };
  };

  const columnSizeConfig = useMemo(
    () => ({
      // Room for five-digit numbers and the whole header.
      applicantNo: isLaptopViewport ? 76 : 88,
      // Room for the header and its pin button.
      profilePhoto: isLaptopViewport ? 76 : 88,
      fullName: isLaptopViewport ? 160 : 220,
      email: isLaptopViewport ? 200 : 280,
      phone: isLaptopViewport ? 144 : 156,
      address: isLaptopViewport ? 160 : 220,
      gender: isLaptopViewport ? 96 : 116,
      source: isLaptopViewport ? 96 : 120,
      companyId: isLaptopViewport ? 150 : 200,
      jobPositionId: isLaptopViewport ? 180 : 240,
      departmentId: isLaptopViewport ? 130 : 170,
      expectedSalary: isLaptopViewport ? 150 : 180,
      // The header ("Requirements score", star, pin, filter) on one line.
      sscore: isLaptopViewport ? 190 : 200,
      aiMatchScore: isLaptopViewport ? 170 : 180,
      rejectionReasons: isLaptopViewport ? 170 : 200,
      status: isLaptopViewport ? 190 : 240,
      submittedAt: isLaptopViewport ? 88 : 110,
      lastComment: isLaptopViewport ? 200 : 280,
      actions: 70,
    }),
    [isLaptopViewport]
  );

  const mergedColumnSizing = useMemo(() => {
    const defaults: Record<string, number> = {
      'mrt-row-select': selectColumnWidth,
      applicantNo: columnSizeConfig.applicantNo,
      profilePhoto: columnSizeConfig.profilePhoto,
      fullName: columnSizeConfig.fullName,
      email: columnSizeConfig.email,
      phone: columnSizeConfig.phone,
      address: columnSizeConfig.address,
      gender: columnSizeConfig.gender,
      companyId: columnSizeConfig.companyId,
      jobPositionId: columnSizeConfig.jobPositionId,
      departmentId: columnSizeConfig.departmentId,
      expectedSalary: columnSizeConfig.expectedSalary,
      sscore: columnSizeConfig.sscore,
      aiMatchScore: columnSizeConfig.aiMatchScore,
      rejectionReasons: columnSizeConfig.rejectionReasons,
      status: columnSizeConfig.status,
      submittedAt: columnSizeConfig.submittedAt,
      lastComment: columnSizeConfig.lastComment,
      actions: columnSizeConfig.actions,
    };
    const merged: Record<string, number> = { ...defaults, ...layout.columnSizing };
    // A width saved before the ID column was widened (or dragged too narrow)
    // would cut five-digit numbers to "10…": never below what they need.
    merged.applicantNo = Math.max(merged.applicantNo || 0, APPLICANT_NO_MIN_WIDTH);
    // Same for a whole mobile number and the score headers.
    for (const k of ['phone', 'sscore', 'aiMatchScore'] as const) merged[k] = Math.max(merged[k] || 0, columnSizeConfig[k]);
    return merged;
  }, [columnSizeConfig, layout.columnSizing, selectColumnWidth]);

  const getApplicantHref = useCallback((row: any) => {
    const orig: any = row?.original ?? row;
    const navId = String(orig?._id || orig?.id || row?.id || '');
    return paths.applicants.details(navId);
  }, []);

  const currentFiltersRef = useRef<{
    columnFilters: any[];
    customFilters: any[];
    total: number;
  }>({
    columnFilters: [],
    customFilters: [],
    total: 0,
  });

  currentFiltersRef.current = {
    columnFilters,
    customFilters,
    total: totalRows,
  };

  const handleApplicantLinkClick = useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>, row: any) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) {
        e.stopPropagation();
        return;
      }
      e.preventDefault();
      e.stopPropagation();

      const currentFilters = currentFiltersRef.current;

      navigate(getApplicantHref(row), {
        state: {
          applicant: row.original,
          columnFilters: currentFilters.columnFilters,
          sorting: sorting,
          pagination: pagination,
          customFilters: currentFilters.customFilters,
          statusFilter: currentFilters.columnFilters.find(
            (f: any) => f.id === 'status'
          )?.value,
          companyFilter: currentFilters.columnFilters.find(
            (f: any) => f.id === 'companyId'
          )?.value,
          totalFilteredCount: currentFilters.total,
          returnToApplicants: true,
          timestamp: Date.now(),
        },
      });
    },
    [getApplicantHref, navigate, sorting, pagination]
  );

  const handleApplicantLinkAuxClick = useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>) => {
      e.stopPropagation();
    },
    []
  );

  const [previewPhotoUrl, setPreviewPhotoUrl] = useState<string | null>(null);
  const [customFilterOpen, setCustomFilterOpen] = useState(false);
  // const [showBulkWhatsApp, setShowBulkWhatsApp] = useState(false);  // Bulk WhatsApp is hidden until the WhatsApp Business API is in use.
  // const [isExporting, setIsExporting] = useState(false);  // Applicant export is disabled system-wide.
  const mountedRef = useRef(true);

  const hasInitialStatusFilter = useMemo(() => {
    try {
      const qStatus = new URLSearchParams(location.search).get('status');
      return Boolean(params.status || qStatus || onlyStatus);
    } catch {
      return false;
    }
  }, []);

  const [isFilterTransitioning, setIsFilterTransitioning] = useState(
    () => hasInitialStatusFilter
  );

  const prevEffectiveStatusRef = useRef<string | string[] | undefined>(
    effectiveOnlyStatus
  );

  useEffect(() => {
    const statusChanged =
      prevEffectiveStatusRef.current !== effectiveOnlyStatus;

    if (statusChanged) {
      prevEffectiveStatusRef.current = effectiveOnlyStatus;
      setIsFilterTransitioning(true);
      refetchApplicants().catch(() => {});
    }
  }, [effectiveOnlyStatus, refetchApplicants]);

  useEffect(() => {
    if (!isFilterTransitioning) return;
    if (isApplicantsFetching) return;
    if (!isApplicantsFetched) return;

    const id = setTimeout(() => {
      setIsFilterTransitioning(false);
    }, 80);

    return () => clearTimeout(id);
  }, [isFilterTransitioning, isApplicantsFetching, isApplicantsFetched]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const [lastRefetch, setLastRefetch] = useState<Date | null>(null);
  const [elapsed, setElapsed] = useState<string | null>(null);

  useEffect(() => {
    if (
      !lastRefetch &&
      (isJobPositionsFetched || isApplicantsFetched || isCompaniesFetched)
    ) {
      if (mountedRef.current) setLastRefetch(new Date());
    }
  }, [
    isJobPositionsFetched,
    isApplicantsFetched,
    isCompaniesFetched,
    lastRefetch,
  ]);

  useEffect(() => {
    if (!lastRefetch) {
      setElapsed(null);
      return;
    }
    const formatRelative = (d: Date) => {
      const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
      if (diffSec < 60) return t('now', 'applicants');
      const mins = Math.floor(diffSec / 60);
      if (mins < 60) return t('minAgo', 'applicants', { mins });
      const hours = Math.floor(mins / 60);
      if (hours < 24)
        return hours === 1
          ? t('hourAgo', 'applicants', { hours })
          : t('hoursAgo', 'applicants', { hours });
      const days = Math.floor(hours / 24);
      if (days === 1) return t('yesterday', 'applicants');
      if (days < 7) return t('daysAgo', 'applicants', { days });
      return d.toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-US');
    };
    const update = () => {
      if (mountedRef.current) setElapsed(formatRelative(lastRefetch));
    };
    update();
    const id = setInterval(update, 30 * 1000);
    return () => clearInterval(id);
  }, [lastRefetch, t]);

  // Only the disabled applicant export used this (the table gets values from the server).
  // const getExpectedSalaryDisplay = useCallback((applicant: any): string => {
  //   const toText = (value: any): string => {
  //     if (value === null || value === undefined) return '';
  //     if (typeof value === 'string' || typeof value === 'number')
  //       return String(value).trim();
  //     if (Array.isArray(value))
  //       return value.map(toText).filter(Boolean).join(', ');
  //     if (typeof value === 'object') {
  //       const answerValue = (value as any)?.Answer ?? (value as any)?.answer;
  //       if (answerValue !== undefined) {
  //         const nested = toText(answerValue);
  //         if (nested) return nested;
  //       }
  //       const candidateKeys = [
  //         'expectedSalary',
  //         'salary',
  //         'amount',
  //         'value',
  //         'val',
  //         'answer',
  //         'Answer',
  //         'label',
  //         'name',
  //         'title',
  //         'en',
  //         'ar',
  //         'text',
  //       ];
  //       for (const key of candidateKeys) {
  //         if (Object.prototype.hasOwnProperty.call(value, key)) {
  //           const nested = toText((value as any)[key]);
  //           if (nested) return nested;
  //         }
  //       }
  //     }
  //     return '';
  //   };
  //   const directCandidates = [
  //     applicant?.expectedSalary,
  //     applicant?.expected_salary,
  //     applicant?.salaryExpectation,
  //     applicant?.desiredSalary,
  //   ];
  //   for (const candidate of directCandidates) {
  //     const text = toText(candidate);
  //     if (text) return text;
  //   }
  //   const responses =
  //     applicant?.customResponses || applicant?.customFieldResponses || {};
  //   const normalizeKey = (key: any) =>
  //     String(key || '')
  //       .replace(/[\s_-]+/g, '')
  //       .toLowerCase();
  //   const expectedKeyMatchers = [
  //     'expectedsalary',
  //     'salary',
  //     'salaryexpectation',
  //     'desiredsalary',
  //     'الراتب',
  //     'راتب',
  //     'الراتبالمتوقع',
  //   ];
  //   for (const [key, value] of Object.entries(responses || {})) {
  //     const normalized = normalizeKey(key);
  //     const isSalaryKey = expectedKeyMatchers.some((matcher) =>
  //       normalized.includes(normalizeKey(matcher))
  //     );
  //     if (!isSalaryKey) continue;
  //     const text = toText(value);
  //     if (text) return text;
  //   }
  //   return '-';
  // }, []);

  // Only the disabled applicant export used this (the table gets values from the server).
  // const resolveAnyId = useCallback((value: any): string => {
  //   if (!value) return '';
  //   if (typeof value === 'string' || typeof value === 'number')
  //     return String(value);
  //   if (typeof value === 'object') {
  //     const nested = value._id ?? value.id ?? value.jobSpecId ?? value.specId;
  //     if (nested === undefined || nested === null) return '';
  //     if (typeof nested === 'string' || typeof nested === 'number')
  //       return String(nested);
  //     return String((nested as any)?._id ?? (nested as any)?.id ?? '');
  //   }
  //   return '';
  // }, []);

  const parseComparableNumber = useCallback((value: any): number | null => {
    if (value === null || value === undefined || value === '') return null;
    if (typeof value === 'number') return Number.isFinite(value) ? value : null;
    const normalizeDigits = (input: string) => {
      const map: Record<string, string> = {
        '\u0660': '0',
        '\u0661': '1',
        '\u0662': '2',
        '\u0663': '3',
        '\u0664': '4',
        '\u0665': '5',
        '\u0666': '6',
        '\u0667': '7',
        '\u0668': '8',
        '\u0669': '9',
        '\u06F0': '0',
        '\u06F1': '1',
        '\u06F2': '2',
        '\u06F3': '3',
        '\u06F4': '4',
        '\u06F5': '5',
        '\u06F6': '6',
        '\u06F7': '7',
        '\u06F8': '8',
        '\u06F9': '9',
      };
      return input.replace(
        /[\u0660-\u0669\u06F0-\u06F9]/g,
        (ch) => map[ch] || ch
      );
    };
    if (Array.isArray(value)) {
      const nums = value
        .map((item) => parseComparableNumber(item))
        .filter(
          (n): n is number => typeof n === 'number' && Number.isFinite(n)
        );
      if (!nums.length) return null;
      return Math.max(...nums);
    }
    if (typeof value === 'object') {
      const candidates = [
        (value as any).expectedSalary,
        (value as any).salary,
        (value as any).amount,
        (value as any).value,
        (value as any).val,
        (value as any).max,
        (value as any).min,
      ];
      const nums = candidates
        .map((item) => parseComparableNumber(item))
        .filter(
          (n): n is number => typeof n === 'number' && Number.isFinite(n)
        );
      if (nums.length) return Math.max(...nums);
      const nestedNums = Object.values(value)
        .map((item) => parseComparableNumber(item))
        .filter(
          (n): n is number => typeof n === 'number' && Number.isFinite(n)
        );
      if (nestedNums.length) return Math.max(...nestedNums);
      return null;
    }
    const text = normalizeDigits(String(value));
    const matches = text.match(/-?\d+(?:[.,]\d+)?/g);
    if (!matches?.length) return null;
    const nums = matches
      .map((m) => Number(m.replace(/,/g, '')))
      .filter((n) => Number.isFinite(n));
    if (!nums.length) return null;
    return Math.max(...nums);
  }, []);

  // Only the disabled applicant export used this (the table gets values from the server).
  // const getApplicantSScore = useCallback(
  //   (applicant: any): number | null => {
  //     const parseAnswer = (value: any): boolean => {
  //       if (typeof value === 'boolean') return value;
  //       if (typeof value === 'number') return value > 0;
  //       if (typeof value === 'string') {
  //         const normalized = value.trim().toLowerCase();
  //         if (
  //           [
  //             'true',
  //             '1',
  //             'yes',
  //             'y',
  //             'accepted',
  //             'met',
  //             'pass',
  //             'passed',
  //           ].includes(normalized)
  //         )
  //           return true;
  //         if (
  //           ['false', '0', 'no', 'n', 'rejected', 'failed', 'not met'].includes(
  //             normalized
  //           )
  //         )
  //           return false;
  //       }
  //       return Boolean(value);
  //     };
  //     const getApplicantSpecResponses = (): any[] => {
  //       if (
  //         Array.isArray(applicant?.jobSpecsWithDetails) &&
  //         applicant.jobSpecsWithDetails.length
  //       )
  //         return applicant.jobSpecsWithDetails;
  //       if (
  //         Array.isArray(applicant?.jobSpecsResponses) &&
  //         applicant.jobSpecsResponses.length
  //       )
  //         return applicant.jobSpecsResponses;
  //       if (Array.isArray(applicant?.jobSpecs) && applicant.jobSpecs.length)
  //         return applicant.jobSpecs;
  //       if (
  //         typeof applicant?.jobPositionId === 'object' &&
  //         applicant.jobPositionId
  //       ) {
  //         if (
  //           Array.isArray(applicant.jobPositionId.jobSpecsWithDetails) &&
  //           applicant.jobPositionId.jobSpecsWithDetails.length
  //         )
  //           return applicant.jobPositionId.jobSpecsWithDetails;
  //         if (
  //           Array.isArray(applicant.jobPositionId.jobSpecsResponses) &&
  //           applicant.jobPositionId.jobSpecsResponses.length
  //         )
  //           return applicant.jobPositionId.jobSpecsResponses;
  //         if (
  //           Array.isArray(applicant.jobPositionId.jobSpecs) &&
  //           applicant.jobPositionId.jobSpecs.length
  //         )
  //           return applicant.jobPositionId.jobSpecs;
  //       }
  //       return [];
  //     };
  //     const getJobSpecs = (): any[] => {
  //       const rawJob = applicant?.jobPositionId;
  //       const jobId = resolveAnyId(rawJob);
  //       const mapped = jobId ? jobPositionMap[jobId] : undefined;
  //       const source =
  //         mapped ||
  //         (typeof rawJob === 'object' ? rawJob : undefined) ||
  //         applicant?.jobPosition;
  //       if (
  //         source &&
  //         Array.isArray(source.jobSpecsWithDetails) &&
  //         source.jobSpecsWithDetails.length
  //       )
  //         return source.jobSpecsWithDetails;
  //       if (source && Array.isArray(source.jobSpecs) && source.jobSpecs.length)
  //         return source.jobSpecs;
  //       const fallbackSpecs = getApplicantSpecResponses();
  //       return Array.isArray(fallbackSpecs) ? fallbackSpecs : [];
  //     };
  //     const specs = getJobSpecs();
  //     if (!specs.length) return null;
  //     const applicantResponses = getApplicantSpecResponses();
  //     const answerById: Record<string, boolean> = {};
  //     applicantResponses.forEach((entry: any) => {
  //       if (!entry || typeof entry !== 'object') return;
  //       const answerRaw =
  //         entry.answer ??
  //         entry.accepted ??
  //         entry.isAccepted ??
  //         entry.met ??
  //         entry.match ??
  //         entry.selected;
  //       const answer = parseAnswer(answerRaw);
  //       [entry.jobSpecId, entry.specId, entry._id, entry.id]
  //         .map((id) => resolveAnyId(id))
  //         .filter(Boolean)
  //         .forEach((id) => {
  //           answerById[id] = answer;
  //         });
  //     });
  //     let totalWeight = 0,
  //       acceptedWeight = 0,
  //       totalCount = 0,
  //       acceptedCount = 0;
  //     specs.forEach((spec: any) => {
  //       totalCount += 1;
  //       const rawWeight = Number(spec?.weight ?? 0);
  //       const weight =
  //         Number.isFinite(rawWeight) && rawWeight > 0 ? rawWeight : 0;
  //       totalWeight += weight;
  //       const specIds = [spec?.jobSpecId, spec?.specId, spec?._id, spec?.id]
  //         .map((id) => resolveAnyId(id))
  //         .filter(Boolean);
  //       let accepted: boolean | undefined;
  //       for (const specId of specIds) {
  //         if (answerById[specId] !== undefined) {
  //           accepted = answerById[specId];
  //           break;
  //         }
  //       }
  //       if (accepted === undefined) {
  //         const fallback = applicantResponses.find(
  //           (_: any, idx: number) => idx === specs.indexOf(spec)
  //         );
  //         if (fallback !== undefined) {
  //           const fallbackRaw =
  //             fallback?.answer ??
  //             fallback?.accepted ??
  //             fallback?.isAccepted ??
  //             fallback?.met ??
  //             fallback?.match ??
  //             fallback?.selected;
  //           accepted = parseAnswer(fallbackRaw);
  //         } else {
  //           accepted = false;
  //         }
  //       }
  //       if (accepted) {
  //         acceptedCount += 1;
  //         acceptedWeight += weight;
  //       }
  //     });
  //     if (totalWeight > 0)
  //       return Math.round((acceptedWeight / totalWeight) * 100);
  //     if (totalCount > 0) return Math.round((acceptedCount / totalCount) * 100);
  //     return null;
  //   },
  //   [jobPositionMap, resolveAnyId]
  // );

  const formatDate = useCallback(
    (dateString: string) => {
      if (!dateString) return '-';
      if (/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
        const [year, month, day] = dateString.split('-').map(Number);
        return new Date(year, month - 1, day).toLocaleDateString(
          locale === 'ar' ? 'ar-EG' : 'en-US',
          {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
          }
        );
      }
      const date = new Date(dateString);
      return date.toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    },
    [locale]
  );

  const downloadCvForApplicant = useCallback(async (a: any) => {
    if (!a)
      return Swal.fire(
        t('noCv', 'applicants'),
        t('noCvDesc', 'applicants'),
        'info'
      );
    const resolveCvPath = (applicant: any): string | null => {
      const keys = [
        'cvFilePath',
        'resumePath',
        'cvUrl',
        'resumeUrl',
        'curriculumVitaePath',
      ] as const;
      for (const key of keys) {
        const value = applicant?.[key];
        if (typeof value === 'string' && value.trim().length > 0) return value;
      }
      return null;
    };
    const path = resolveCvPath(a);
    if (!path)
      return Swal.fire(
        t('noCv', 'applicants'),
        t('noCvDesc', 'applicants'),
        'info'
      );
    const url = (() => {
      if (!path) return null;
      if (
        typeof path === 'string' &&
        (path.startsWith('http') || path.startsWith('data:'))
      )
        return path;
      const base = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
      return base ? `${base}/${String(path).replace(/^\//, '')}` : String(path);
    })();
    const buildCloudinaryDownloadUrl = (u: string, idHint?: string) => {
      try {
        if (!u) return null;
        const urlParts = u.split('/upload/');
        if (urlParts.length !== 2) return null;
        const fileName = `CV_${idHint || 'cv'}`;
        const transformations = `f_auto/fl_attachment:${fileName}`;
        return `${urlParts[0]}/upload/${transformations}/${urlParts[1]}`;
      } catch {
        return null;
      }
    };
    const cloudUrl = buildCloudinaryDownloadUrl(
      url || '',
      (a?.applicantNo || a?._id || '').toString()
    );
    if (cloudUrl) {
      window.open(cloudUrl, '_blank');
      return;
    }
    window.open(url || String(path), '_blank');
  }, []);

  // Applicant export is disabled system-wide. Handler kept below for reference.
  //   const handleExportToExcel = useCallback(async () => {
  //     if (selectedApplicantIds.length === 0) {
  //       await Swal.fire({
  //         title: t('noSelection', 'applicants'),
  //         text: t('noSelectionDesc', 'applicants'),
  //         icon: 'warning',
  //         timer: 2000,
  //         showConfirmButton: false,
  //       });
  //       return;
  //     }
  //     setIsExporting(true);
  //     try {
  //       const fullRecords = await applicantsTableService.fullByIds(
  //         selectedApplicantIds,
  //         finalCompanyId as string[] | undefined,
  //         effectiveSearch
  //       );
  //       const result = await exportToExcel(fullRecords, selectedApplicantIds, {
  //         jobPositionMap,
  //         companyMap,
  //         getExpectedSalaryDisplay,
  //         getApplicantSScore,
  //         normalizeGender,
  //         options: { includeCustomFields: true, includeJobSpecs: true },
  //       });
  //       if (result.success) {
  //         await Swal.fire({
  //           title: t('exportSuccessful', 'applicants'),
  //           text: t('successfullyExported', 'applicants', {
  //             count: selectedApplicantIds.length,
  //           }),
  //           icon: 'success',
  //           timer: 2000,
  //           showConfirmButton: false,
  //         });
  //       } else {
  //         await Swal.fire({
  //           title: t('exportFailed', 'applicants'),
  //           text: t('failedToExport', 'applicants'),
  //           icon: 'error',
  //         });
  //       }
  //     } finally {
  //       if (mountedRef.current) setIsExporting(false);
  //     }
  //   }, [
  //     selectedApplicantIds,
  //     finalCompanyId,
  //     effectiveSearch,
  //     jobPositionMap,
  //     companyMap,
  //     getExpectedSalaryDisplay,
  //     getApplicantSScore,
  //   ]);

  // Skeleton only until the first page arrives; after that the previous page
  // stays on screen (with a progress bar) while the next one loads.
  const isTableLoading = Boolean(
    !tableData || !isJobPositionsFetched || !isCompaniesFetched || !tableDataInMode
  );
  const isTableRefreshing = Boolean(
    isApplicantsFetching || isTablePlaceholder || isFilterTransitioning
  );

  const renderCellSkeleton = (
    variant: 'text' | 'circular' | 'rectangular' = 'text',
    width?: number | string,
    height?: number
  ) => {
    if (variant === 'circular') {
      return (
        <div className="flex h-10 w-10 items-center justify-center">
          <Skeleton
            variant="circular"
            width={width || 40}
            height={height || 40}
          />
        </div>
      );
    }
    return (
      <Skeleton
        variant={variant as any}
        width={width || '60%'}
        height={height}
      />
    );
  };

  const rejectionReasonsOptions = useMemo(
    () =>
      (tableData?.rejectionReasonOptions ?? []).map((reason) => ({
        id: reason,
        title: reason,
      })),
    [tableData?.rejectionReasonOptions]
  );

  // Per-option counts for the column filter menus (each column's counts
  // ignore that column's own filter), computed on the server.
  const unfilteredCounts = useMemo(() => {
    const maps: Record<string, Map<string, number>> = {};
    Object.entries(tableData?.facets ?? {}).forEach(([colId, counts]) => {
      maps[colId] = new Map(Object.entries(counts));
    });
    return maps;
  }, [tableData?.facets]);

  const [isDarkMode, setIsDarkMode] = useState(
    () =>
      typeof document !== 'undefined' &&
      document.documentElement.classList.contains('dark')
  );

  useEffect(() => {
    const checkDarkMode = () => {
      const darkMode = document.documentElement.classList.contains('dark');
      setIsDarkMode(darkMode);
    };
    checkDarkMode();
    const observer = new MutationObserver(checkDarkMode);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
    return () => observer.disconnect();
  }, []);

  const makeExcludableColumnProps = (
    colId: string,
    options: {
      label: string;
      value: string;
      companyId?: string;
      subtitle?: string;
    }[],
    isArrayColumn = false,
    label?: string,
    dependentColumnId?: string
  ): Partial<MRT_ColumnDef<any>> => ({
    enableColumnFilter: false,
    filterSelectOptions: options,
    filterFn: ((row: any, columnId: string, filterValue: string[]) => {
      if (!filterValue?.length) return true;
      const isExclude = (layout.excludeColumns ?? []).includes(colId);

      if (isArrayColumn) {
        const items: Array<{ name: string }> = row.getValue(columnId) || [];
        const hasMatch = filterValue.some((fv) =>
          items.some((item) => item.name === fv)
        );
        return isExclude ? !hasMatch : hasMatch;
      }

      const val: string = row.getValue(columnId);
      return isExclude ? !filterValue.includes(val) : filterValue.includes(val);
    }) as MRT_ColumnDef<any>['filterFn'],
    Header: ({ header, table }: { header: any; column: any; table: any }) => (
      <FilterHeaderCell
        header={header}
        table={table}
        label={label ?? colId}
        colId={colId}
        options={options}
        isArrayColumn={isArrayColumn}
        countsMap={unfilteredCounts[colId]}
        dependentColumnId={dependentColumnId}
        selectedCompanyFilterValue={selectedCompanyFilterValue}
        filterValue={header.column.getFilterValue()}
        excludeColumns={layout.excludeColumns ?? []}
        saveLayout={handleSaveLayout}
        isDarkMode={isDarkMode}
      />
    ),
  });

  // Build columns
  const baseColumns = useMemo<MRT_ColumnDef<any>[]>(
    () => [
      {
        accessorKey: 'applicantNo',
        header: isLaptopViewport
          ? t('id', 'applicants')
          : t('applicantNo', 'applicants'),
        size: columnSizeConfig.applicantNo,
        minSize: APPLICANT_NO_MIN_WIDTH,
        enableColumnFilter: false,
        enableSorting: !duplicatesOnlyEnabled,
        sortingFn: (rowA, rowB, columnId) => {
          if (duplicatesOnlyEnabled) return 0;
          const a = rowA.getValue(columnId);
          const b = rowB.getValue(columnId);
          const numA = Number(a);
          const numB = Number(b);
          if (isNaN(numA) || isNaN(numB)) {
            return String(a).localeCompare(String(b));
          }
          return numA - numB;
        },
        Cell: ({ row, table }) => {
          if (isTableLoading) return renderCellSkeleton('text', '40%');
          const orig: any = row.original as any;
          const possible =
            orig?.applicantNo ||
            orig?.applicantNumber ||
            orig?.applicationNo ||
            orig?.applicationId;
          if (possible) {
            return (
              <a
                href={getApplicantHref(row)}
                className="block min-w-0 truncate text-inherit no-underline hover:no-underline"
                dir="auto"
                style={cellTextStyle}
                onClick={(e) => handleApplicantLinkClick(e, row)}
                onAuxClick={handleApplicantLinkAuxClick}
              >
                {String(possible)}
              </a>
            );
          }
          const idx =
            row.index ??
            table.getRowModel().rows.findIndex((r) => r.id === row.id);
          if (typeof idx === 'number' && idx >= 0) {
            return (
              <a
                href={getApplicantHref(row)}
                className="block min-w-0 truncate text-inherit no-underline hover:no-underline"
                dir="auto"
                style={cellTextStyle}
                onClick={(e) => handleApplicantLinkClick(e, row)}
                onAuxClick={handleApplicantLinkAuxClick}
              >
                {String(idx + 1)}
              </a>
            );
          }
          const id = orig?._id || orig?.id || '';
          if (!id) return '-';
          return (
            <a
              href={getApplicantHref(row)}
              className="block min-w-0 truncate text-inherit no-underline hover:no-underline"
              dir="auto"
              style={cellTextStyle}
              onClick={(e) => handleApplicantLinkClick(e, row)}
              onAuxClick={handleApplicantLinkAuxClick}
            >
              {String(id).slice(0, 8)}
            </a>
          );
        },
      },
      {
        accessorKey: 'profilePhoto',
        header: t('photo', 'applicants'),
        size: columnSizeConfig.profilePhoto,
        enableSorting: false,
        enableColumnFilter: false,
        Cell: ({ row }: { row: { original: any } }) => {
          if (isTableLoading) return renderCellSkeleton('circular', 40, 40);
          return (
            <div
              className="cursor-pointer"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (row.original.profilePhoto) {
                  setPreviewPhotoUrl(row.original.profilePhoto);
                } else {
                  handleApplicantLinkClick(e as any, row);
                }
              }}
            >
              <div className="h-10 w-10 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700 transition hover:ring-2 hover:ring-brand-500">
                <ImageThumbnailComponent
                  src={row.original.profilePhoto}
                  alt={row.original.fullName}
                  onClick={() => {
                    if (row.original.profilePhoto) {
                      setPreviewPhotoUrl(row.original.profilePhoto);
                    }
                  }}
                />
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: 'fullName',
        header: t('name', 'applicants'),
        size: columnSizeConfig.fullName,
        enableColumnFilter: false,
        enableSorting: true,
        Cell: ({ row }: { row: { original: any } }) => {
          if (isTableLoading) return renderCellSkeleton('text');
          const orig: any = row.original;
          const isSeen = Boolean(orig?.isSeen);
          const isDuplicated = orig?.isDuplicated ?? false;
          return (
            <div className="flex min-w-0 items-center gap-2 [&>:not(a)]:shrink-0">
              <a
                href={getApplicantHref(row)}
                className="block min-w-0 truncate text-inherit no-underline hover:no-underline"
                dir="auto"
                style={{ ...cellTextStyle, color: isSeen ? '#9CA3AF' : 'inherit' }}
                onClick={(e) => handleApplicantLinkClick(e, row)}
                onAuxClick={handleApplicantLinkAuxClick}
              >
                {orig?.fullName || '-'}
              </a>
              {orig?.blacklisted && (() => {
                const label = orig.blacklisted.reason
                  ? t('blacklistedFlagReason', 'applicants', { reason: orig.blacklisted.reason })
                  : t('blacklistedFlag', 'applicants');
                return (
                  <span title={label} aria-label={label} className="inline-flex items-center gap-0.5 rounded bg-slate-900 px-1 py-0.5 text-[10px] font-semibold uppercase text-white dark:bg-slate-100 dark:text-slate-900">
                    <Ban className="h-3 w-3" aria-hidden="true" />
                    {t('blacklistedShort', 'applicants')}
                  </span>
                );
              })()}
              {orig?.noShow?.total > 0 && (() => {
                // Red flag: didn't show up before (this or another of their applications).
                const label = orig.noShow.lastAt
                  ? t('noShowFlagTitleLast', 'applicants', {
                      count: orig.noShow.total,
                      date: new Date(orig.noShow.lastAt).toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
                    })
                  : t('noShowFlagTitle', 'applicants', { count: orig.noShow.total });
                return (
                  <span title={label} aria-label={label} className="inline-flex items-center gap-0.5 text-red-600 dark:text-red-400">
                    <Flag className="h-4 w-4 fill-current" aria-hidden="true" />
                    {orig.noShow.total > 1 && <span className="text-[11px] font-semibold">{orig.noShow.total}</span>}
                  </span>
                );
              })()}
              {isDuplicated &&
                (orig?.duplicateScope === 'elsewhere' ? (
                  // Only applied again in departments this user can't open:
                  // say so, but there's nothing here to merge.
                  <span
                    title={t('appliedInOtherDepartment', 'applicants')}
                    aria-label={t('appliedInOtherDepartment', 'applicants')}
                    className="inline-flex"
                  >
                    <Copy className="h-4 w-4 text-slate-400 dark:text-slate-500" aria-hidden="true" />
                  </span>
                ) : canMergeDuplicates ? (
                  <button
                    type="button"
                    title={t('mergeDuplicatesHint', 'applicants')}
                    aria-label={t('mergeDuplicatesHint', 'applicants')}
                    onClick={(e) => {
                      e.stopPropagation();
                      setMergeApplicantId(orig._id);
                    }}
                    className="rounded p-0.5 transition hover:bg-yellow-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-500 dark:hover:bg-yellow-500/15"
                  >
                    <AlertIcon className="h-4 w-4 text-yellow-600 dark:text-yellow-500" />
                  </button>
                ) : (
                  <div title={t('hasDuplicateEntries', 'applicants')}>
                    <AlertIcon className="h-4 w-4 text-yellow-600 dark:text-yellow-500" />
                  </div>
                ))}
            </div>
          );
        },
      },
      {
        accessorKey: 'email',
        header: t('email', 'applicants'),
        size: columnSizeConfig.email,
        enableColumnFilter: false,
        enableSorting: true,
        Cell: ({ row }: { row: { original: any } }) => {
          if (isTableLoading) return renderCellSkeleton('text');
          return (
            <a
              href={getApplicantHref(row)}
              className="block min-w-0 truncate text-inherit no-underline hover:no-underline"
              dir="auto"
              style={cellTextStyle}
              onClick={(e) => handleApplicantLinkClick(e, row)}
              onAuxClick={handleApplicantLinkAuxClick}
            >
              {row.original.email || '-'}
            </a>
          );
        },
      },
      {
        id: 'messages',
        header: t('messages', 'applicants'),
        size: 90,
        enableSorting: true,
        accessorFn: (row: any) =>
          mailCountByApplicantId.get(String(row?._id || row?.id || '')) ?? 0,
        sortingFn: (rowA: any, rowB: any, columnId: string) => {
          const a = Number(rowA.getValue(columnId) ?? 0);
          const b = Number(rowB.getValue(columnId) ?? 0);
          return a === b ? 0 : a > b ? 1 : -1;
        },
        enableColumnFilter: false,
        Cell: ({ row }: { row: { original: any } }) => {
          if (isTableLoading) return renderCellSkeleton('text');
          const id = String(
            (row.original as any)?._id || (row.original as any)?.id || ''
          );
          const count = mailCountByApplicantId.get(id) ?? 0;
          if (count === 0) return <div />;
          return (
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <ChatIcon className="w-4 h-4 text-slate-500" />
              <span className="whitespace-nowrap">{count}</span>
            </div>
          );
        },
      },
      {
        accessorKey: 'phone',
        header: t('phone', 'applicants'),
        size: columnSizeConfig.phone,
        enableColumnFilter: false,
        enableSorting: true,
        Cell: ({ row }: { row: { original: any } }) => {
          if (isTableLoading) return renderCellSkeleton('text');
          return (
            <a
              href={getApplicantHref(row)}
              className="block min-w-0 truncate text-inherit no-underline hover:no-underline"
              dir="auto"
              style={cellTextStyle}
              onClick={(e) => handleApplicantLinkClick(e, row)}
              onAuxClick={handleApplicantLinkAuxClick}
            >
              {row.original.phone ? <span dir="ltr">{row.original.phone}</span> : '-'}
            </a>
          );
        },
      },
      {
        accessorKey: 'address',
        header: t('address', 'applicants'),
        size: columnSizeConfig.address,
        enableColumnFilter: false,
        enableSorting: true,
        Cell: ({ row }: { row: { original: any } }) => {
          if (isTableLoading) return renderCellSkeleton('text');
          const address = row.original.address;
          return (
            <a
              href={getApplicantHref(row)}
              className="block min-w-0 truncate text-inherit no-underline hover:no-underline"
              dir="auto"
              style={cellTextStyle}
              title={address || undefined}
              onClick={(e) => handleApplicantLinkClick(e, row)}
              onAuxClick={handleApplicantLinkAuxClick}
            >
              {address || '-'}
            </a>
          );
        },
      },
      {
        id: 'gender',
        accessorFn: (row: any) =>
          normalizeGender(
            row.gender ||
              row.customResponses?.gender ||
              row.customResponses?.genderAr ||
              row.customResponses?.['النوع'] ||
              (row as any)['النوع'] ||
              (row as any)?.genderAr ||
              ''
          ),
        header: t('gender', 'applicants'),
        size: columnSizeConfig.gender,
        enableSorting: true,
        ...makeExcludableColumnProps(
          'gender',
          genderOptions.map((o) => ({
            label: ['Male', 'Female'].includes(o.title)
              ? t(o.title.toLowerCase(), 'personalInfo')
              : o.title,
            value: o.id,
          })),
          false,
          t('gender', 'applicants')
        ),
        filterFn: (row: any, columnId: string, filterValue: any) => {
          if (!filterValue) return true;
          const vals = Array.isArray(filterValue) ? filterValue : [filterValue];
          if (!vals.length) return true;
          const cell = String(row.getValue(columnId) ?? '')
            .toLowerCase()
            .trim();
          const matches = vals.some(
            (v) =>
              String(v ?? '')
                .toLowerCase()
                .trim() === cell
          );
          const isExclude = (layout.excludeColumns ?? []).includes('gender');
          return isExclude ? !matches : matches;
        },
        Cell: ({ row }: { row: { original: any } }) => {
          if (isTableLoading) return renderCellSkeleton('text');
          const raw =
            row.original.gender ||
            row.original.customResponses?.gender ||
            row.original.customResponses?.genderAr ||
            row.original.customResponses?.['النوع'] ||
            (row.original as any)['النوع'] ||
            (row.original as any)?.genderAr ||
            '';
          const g = normalizeGender(raw);
          return (
            <a
              href={getApplicantHref(row)}
              className="block min-w-0 truncate text-inherit no-underline hover:no-underline"
              dir="auto"
              style={cellTextStyle}
              onClick={(e) => handleApplicantLinkClick(e, row)}
              onAuxClick={handleApplicantLinkAuxClick}
            >
              {g ? t(g.toLowerCase(), 'personalInfo') : '-'}
            </a>
          );
        },
      },
      {
        id: 'source',
        header: t('source', 'applicants'),
        size: columnSizeConfig.source,
        enableSorting: true,
        accessorFn: (row: any) => row.source || '__none',
        ...makeExcludableColumnProps('source', sourceOptions, false, t('source', 'applicants')),
        filterFn: (row: any, columnId: string, filterValue: any) => {
          if (!filterValue) return true;
          const vals = Array.isArray(filterValue) ? filterValue : [filterValue];
          if (!vals.length) return true;
          const matches = vals.includes(String(row.getValue(columnId) ?? ''));
          const isExclude = (layout.excludeColumns ?? []).includes('source');
          return isExclude ? !matches : matches;
        },
        Cell: ({ row }: { row: { original: any } }) => {
          if (isTableLoading) return renderCellSkeleton('text');
          return (
            <a
              href={getApplicantHref(row)}
              className="block min-w-0 truncate text-inherit no-underline hover:no-underline"
              dir="auto"
              style={cellTextStyle}
              onClick={(e) => handleApplicantLinkClick(e, row)}
              onAuxClick={handleApplicantLinkAuxClick}
            >
              {formatSourceLabel(row.original.source) || '-'}
            </a>
          );
        },
      },
      ...(showCompanyColumn
        ? [
            {
              id: 'companyId',
              header: t('company', 'applicants'),
              size: columnSizeConfig.companyId,
              enableSorting: true,
              accessorFn: (row: any) => row.companyId,
              ...makeExcludableColumnProps(
                'companyId',
                companyOptions.map((o) => ({ label: o.title, value: o.id })),
                false,
                t('company', 'applicants')
              ),
              filterFn: (row: any, columnId: string, filterValue: any) => {
                if (!filterValue) return true;
                const vals = Array.isArray(filterValue)
                  ? filterValue
                  : [filterValue];
                if (!vals.length) return true;
                const cell = String(row.getValue(columnId) ?? '');
                const matches = vals.includes(cell);
                const isExclude = (layout.excludeColumns ?? []).includes(
                  'companyId'
                );
                return isExclude ? !matches : matches;
              },
              Cell: ({ row }: { row: { original: any } }) => {
                if (isTableLoading) return renderCellSkeleton('text');
                const company = companyMap[row.original.companyId || ''];
                return (
                  <a
                    href={getApplicantHref(row)}
                    className="block min-w-0 truncate text-inherit no-underline hover:no-underline"
                    dir="auto"
                    style={cellTextStyle}
                    onClick={(e) => handleApplicantLinkClick(e, row)}
                    onAuxClick={handleApplicantLinkAuxClick}
                  >
                    {toPlainString(company?.name, locale) ||
                      company?.title ||
                      t('nA', 'applicants')}
                  </a>
                );
              },
            },
          ]
        : []),
      {
        id: 'jobPositionId',
        header: isLaptopViewport
          ? t('job', 'applicants')
          : t('jobPosition', 'applicants'),
        enableSorting: true,
        accessorFn: (row: any) => {
          const raw = row?.jobPositionId;
          const getId = (v: any) =>
            typeof v === 'string' ? v : (v?._id ?? v?.id ?? '');
          return getId(raw);
        },
        ...makeExcludableColumnProps(
          'jobPositionId',
          jobPositionFilterOptions,
          false,
          isLaptopViewport
            ? t('job', 'applicants')
            : t('jobPosition', 'applicants'),
          'companyId'
        ),
        filterFn: (row: any, columnId: string, filterValue: any) => {
          if (!filterValue) return true;
          const vals = Array.isArray(filterValue) ? filterValue : [filterValue];
          if (!vals.length) return true;
          const cell = String(row.getValue(columnId) ?? '');
          const matches = vals.includes(cell);
          const isExclude = (layout.excludeColumns ?? []).includes(
            'jobPositionId'
          );
          return isExclude ? !matches : matches;
        },
        size: columnSizeConfig.jobPositionId,
        Cell: ({ row }: { row: { original: any } }) => {
          if (isTableLoading) return renderCellSkeleton('text');
          const raw = row.original.jobPositionId;
          const getId = (v: any) => {
            if (!v) return '';
            if (typeof v === 'string') return v;
            return v._id ?? v.id ?? '';
          };
          const jobId = getId(raw);
          const snapshot = row.original.jobPositionNameSnapshot;
          const job = jobPositionMap[jobId];
          const title = snapshot
            ? locale === 'ar'
              ? snapshot.ar || snapshot.en || t('nA', 'applicants')
              : snapshot.en || snapshot.ar || t('nA', 'applicants')
            : typeof job?.title === 'string'
              ? job.title
              : locale === 'ar'
                ? job?.title?.ar ||
                  job?.title?.en ||
                  jobOptions.find((o) => o.id === jobId)?.title ||
                  t('nA', 'applicants')
                : job?.title?.en ||
                  job?.title?.ar ||
                  jobOptions.find((o) => o.id === jobId)?.title ||
                  t('nA', 'applicants');
          return (
            <a
              href={getApplicantHref(row)}
              className="text-inherit no-underline hover:no-underline text-sm font-medium"
              onClick={(e) => handleApplicantLinkClick(e, row)}
              onAuxClick={handleApplicantLinkAuxClick}
            >
              {title}
            </a>
          );
        },
      },
      {
        id: 'departmentId',
        header: t('department', 'applicants'),
        size: columnSizeConfig.departmentId,
        enableSorting: true,
        accessorFn: (row: any) => row.departmentId,
        ...makeExcludableColumnProps('departmentId', departmentOptions, false, t('department', 'applicants')),
        Cell: ({ row }: { row: { original: any } }) => {
          if (isTableLoading) return renderCellSkeleton('text');
          const name = row.original.departmentName;
          const label =
            locale === 'ar' ? name?.ar || name?.en : name?.en || name?.ar;
          return (
            <a
              href={getApplicantHref(row)}
              className="block min-w-0 truncate text-inherit no-underline hover:no-underline"
              dir="auto"
              style={cellTextStyle}
              onClick={(e) => handleApplicantLinkClick(e, row)}
              onAuxClick={handleApplicantLinkAuxClick}
            >
              {label || '-'}
            </a>
          );
        },
      },
      {
        id: 'expectedSalary',
        header: t('expectedSalary', 'applicants'),
        Header: ({ header }: { header: any }) => (
          <RangeFilterHeaderCell
            header={header}
            label={t('expectedSalary', 'applicants')}
            title={t('expectedSalary', 'applicants')}
            unit=""
            isDarkMode={isDarkMode}
            filterValue={header.column.getFilterValue()}
          />
        ),
        size: columnSizeConfig.expectedSalary,
        enableColumnFilter: false,
        enableSorting: true,
        accessorFn: (row: any) => row.expectedSalaryDisplay,
        Cell: ({ row }: { row: { original: any } }) => {
          if (isTableLoading) return renderCellSkeleton('text');
          const expectedSalary = row.original.expectedSalaryDisplay;
          return (
            <a
              href={getApplicantHref(row)}
              className="block min-w-0 truncate text-inherit no-underline hover:no-underline"
              dir="auto"
              style={cellTextStyle}
              onClick={(e) => handleApplicantLinkClick(e, row)}
              onAuxClick={handleApplicantLinkAuxClick}
            >
              {expectedSalary || '-'}
            </a>
          );
        },
      },
      {
        id: 'sscore',
        header: t('requirementsScore', 'applicants'),
        Header: ({ header }: { header: any }) => (
          <RangeFilterHeaderCell
            header={header}
            label={
              <ScoreHeader
                label={t('requirementsScore', 'applicants')}
                hint={t('requirementsScoreHint', 'applicants')}
                primary={shortlistBasis === 'requirements'}
                primaryLabel={t('shortlistScore', 'applicants')}
              />
            }
            title={t('requirementsScore', 'applicants')}
            unit="%"
            isDarkMode={isDarkMode}
            filterValue={header.column.getFilterValue()}
          />
        ),
        size: columnSizeConfig.sscore,
        enableColumnFilter: false,
        enableSorting: true,
        accessorFn: (row: any) => row.sscore,
        Cell: ({ row }: { row: { original: any } }) => {
          if (isTableLoading) return renderCellSkeleton('text');
          const score = row.original.sscore;
          return (
            <a
              href={getApplicantHref(row)}
              className="block min-w-0 truncate text-inherit no-underline hover:no-underline"
              dir="auto"
              style={cellTextStyle}
              onClick={(e) => handleApplicantLinkClick(e, row)}
              onAuxClick={handleApplicantLinkAuxClick}
            >
              {score == null ? '-' : `${score}%`}
            </a>
          );
        },
      },
      {
        id: 'aiMatchScore',
        header: t('aiMatchScore', 'applicants'),
        Header: ({ header }: { header: any }) => (
          <RangeFilterHeaderCell
            header={header}
            label={
              <ScoreHeader
                label={t('aiMatchScore', 'applicants')}
                hint={t('aiMatchScoreHint', 'applicants')}
                primary={shortlistBasis === 'ai'}
                primaryLabel={t('shortlistScore', 'applicants')}
              />
            }
            title={t('aiMatchScore', 'applicants')}
            unit="%"
            isDarkMode={isDarkMode}
            filterValue={header.column.getFilterValue()}
          />
        ),
        size: columnSizeConfig.aiMatchScore,
        enableColumnFilter: false,
        enableSorting: true,
        accessorFn: (row: any) => row?.matchScore?.score ?? null,
        sortingFn: (rowA: any, rowB: any, columnId: string) => {
          const a = Number(rowA.getValue(columnId));
          const b = Number(rowB.getValue(columnId));
          const scoreA = Number.isFinite(a) ? a : -1;
          const scoreB = Number.isFinite(b) ? b : -1;
          if (scoreA === scoreB) return 0;
          return scoreA > scoreB ? 1 : -1;
        },
        Cell: ({ row }: { row: { original: any } }) => {
          if (isTableLoading) return renderCellSkeleton('text');
          const score = row.original?.matchScore?.score;
          return (
            <a
              href={getApplicantHref(row)}
              className="block min-w-0 truncate text-inherit no-underline hover:no-underline"
              dir="auto"
              style={cellTextStyle}
              onClick={(e) => handleApplicantLinkClick(e, row)}
              onAuxClick={handleApplicantLinkAuxClick}
              title={
                typeof score === 'number'
                  ? row.original?.matchScore?.reasoning || ''
                  : shortlistBasis === 'ai'
                    ? t('shortlistFallback', 'applicants')
                    : ''
              }
            >
              {typeof score === 'number' ? `${score}%` : '-'}
            </a>
          );
        },
      },
      {
        accessorKey: 'status',
        header: t('status', 'applicants'),
        enableSorting: true,
        ...makeExcludableColumnProps(
          'status',
          statusFilterOptions.map((o) => ({ label: o.title, value: o.id })),
          false,
          t('status', 'applicants')
        ),
        Header: ({
          header,
          table,
        }: {
          header: any;
          column: any;
          table: any;
        }) => {
          if (
            effectiveOnlyStatus !== undefined &&
            effectiveOnlyStatus !== null
          ) {
            return (
              <span className="text-sm font-medium">
                {t('status', 'applicants')}
              </span>
            );
          }
          return (
            <FilterHeaderCell
              header={header}
              table={table}
              label={t('status', 'applicants')}
              colId="status"
              options={statusFilterOptions.map((o) => ({
                label: o.title,
                value: o.id,
              }))}
              countsMap={unfilteredCounts['status']}
              filterValue={header.column.getFilterValue()}
              excludeColumns={layout.excludeColumns ?? []}
              saveLayout={handleSaveLayout}
              isDarkMode={isDarkMode}
            />
          );
        },
        minSize: 180,
        size: columnSizeConfig.status,
        Cell: ({ row }: { row: { original: any } }) => {
          if (isTableLoading) return renderCellSkeleton('text', '80px');

          const applicantCompanyId = row.original.companyId;

          return (
            <a
              href={getApplicantHref(row)}
              className="block min-w-0 truncate text-inherit no-underline hover:no-underline"
              dir="auto"
              style={cellTextStyle}
              title={row.original.status ?? ''}
              onClick={(e) => handleApplicantLinkClick(e, row)}
              onAuxClick={handleApplicantLinkAuxClick}
            >
              <StatusCell
                status={row.original.status}
                showTooltip
                selectedCompanyFilter={selectedCompanyFilter}
                companyId={applicantCompanyId}
                allCompanies={allCompaniesRaw}
                applicant={row.original}
              />
            </a>
          );
        },
      },
      {
        id: 'rejectionReasons',
        header: t('reasons', 'applicants'),
        enableSorting: true,
        enableColumnFilter: true,
        size: columnSizeConfig.rejectionReasons,
        accessorFn: (row: any) => row.rejectionReasons ?? [],
        sortingFn: (rowA: any, rowB: any, columnId: string) => {
          const reasonsA = rowA.getValue(columnId) as string[];
          const reasonsB = rowB.getValue(columnId) as string[];
          const a = reasonsA.length;
          const b = reasonsB.length;
          if (a === b) return 0;
          return a > b ? 1 : -1;
        },
        ...makeExcludableColumnProps(
          'rejectionReasons',
          rejectionReasonsOptions.map((o) => ({ label: o.title, value: o.id })),
          true,
          t('reasons', 'applicants')
        ),
        filterFn: (row: any, columnId: string, filterValue: any) => {
          if (!filterValue) return true;
          const selectedReasons = Array.isArray(filterValue)
            ? filterValue
            : [filterValue];
          if (selectedReasons.length === 0) return true;

          const applicantReasons = row.getValue(columnId) as string[];
          const matches = selectedReasons.some((selectedReason) =>
            applicantReasons.some(
              (applicantReason) =>
                applicantReason
                  .toLowerCase()
                  .includes(selectedReason.toLowerCase()) ||
                selectedReason
                  .toLowerCase()
                  .includes(applicantReason.toLowerCase())
            )
          );
          const isExclude = (layout.excludeColumns ?? []).includes(
            'rejectionReasons'
          );
          return isExclude ? !matches : matches;
        },
        Cell: ({ row }: { row: { original: any } }) => {
          if (isTableLoading) return renderCellSkeleton('text');
          const a = row.original || {};
          const reasons: string[] = a.rejectionReasons ?? [];

          if (!reasons || reasons.length === 0) {
            return <span className="text-sm text-slate-500">-</span>;
          }

          return (
            <div className="flex flex-wrap gap-1">
              {reasons.map((r: string, i: number) => (
                <span
                  key={i}
                  className="inline-block rounded-full bg-brand-50 px-2 py-0.5 text-xs text-brand-700"
                >
                  {r}
                </span>
              ))}
            </div>
          );
        },
      },
      {
        id: 'lastComment',
        header: t('lastComment', 'applicants'),
        size: columnSizeConfig.lastComment,
        enableColumnFilter: false,
        enableSorting: false,
        accessorFn: (row: any) => row?.lastComment?.comment ?? '',
        Cell: ({ row }: any) => {
          if (isTableLoading) return renderCellSkeleton('text');
          const commentText = row.original?.lastComment?.comment ?? '';
          const commentedByName = row.original?.lastComment?.commentedByName ?? '';
          if (!commentText) return <span className="text-slate-400">-</span>;
          return (
            <div className="flex flex-col gap-0.5 min-w-0 max-w-[280px]">
              <span className="truncate text-sm text-slate-700 dark:text-slate-300">
                {commentText}
              </span>
              {commentedByName && (
                <span className="truncate text-xs text-slate-400 dark:text-slate-500">
                  {commentedByName}
                </span>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: 'submittedAt',
        header: t('submitted', 'applicants'),
        Header: ({ column, table }: { column: any; table: any }) => {
          const sortingState = table.getState().sorting;
          const submittedSort = sortingState.find(
            (s: any) => s.id === column.id
          );
          const desc = submittedSort ? submittedSort.desc : true;
          const toggle = (e: any) => {
            e.preventDefault();
            e.stopPropagation();
            table.setSorting([{ id: column.id, desc: !desc }]);
          };
          return (
            <button
              onClick={toggle}
              className="flex flex-1 items-center justify-between gap-1 text-sm font-medium min-w-0"
              type="button"
              title={
                desc ? t('newest', 'applicants') : t('oldest', 'applicants')
              }
            >
              <span>{t('submitted', 'applicants')}</span>
              <span className="text-xs">{desc ? '▼' : '▲'}</span>
            </button>
          );
        },
        size: columnSizeConfig.submittedAt,
        enableColumnFilter: false,
        enableSorting: true,
        sortingFn: (rowA: any, rowB: any, columnId: string) => {
          const getVal = (r: any) => {
            const v = r.getValue(columnId) ?? r.original?.submittedAt;
            const t = v ? new Date(v).getTime() : 0;
            return Number.isNaN(t) ? 0 : t;
          };
          const a = getVal(rowA);
          const b = getVal(rowB);
          if (a === b) return 0;
          return a > b ? 1 : -1;
        },
        Cell: ({ row }: any) => {
          if (isTableLoading) return renderCellSkeleton('text');
          return (
            <a
              href={getApplicantHref(row)}
              className="block min-w-0 truncate text-inherit no-underline hover:no-underline"
              dir="auto"
              style={cellTextStyle}
              onClick={(e) => handleApplicantLinkClick(e, row)}
              onAuxClick={handleApplicantLinkAuxClick}
            >
              {formatDate(row.original.submittedAt)}
            </a>
          );
        },
      },
      {
        id: 'actions',
        header: t('actions', 'applicants'),
        size: columnSizeConfig.actions,
        enableColumnFilter: false,
        enableSorting: false,
        Cell: ({ row }: any) => {
          if (isTableLoading) return renderCellSkeleton('text');
          const orig = row.original as any;
          const resolveCvPath = (applicant: any): string | null => {
            const keys = [
              'cvFilePath',
              'resumePath',
              'cvUrl',
              'resumeUrl',
              'curriculumVitaePath',
            ] as const;
            for (const key of keys) {
              const value = applicant?.[key];
              if (typeof value === 'string' && value.trim().length > 0)
                return value;
            }
            return null;
          };
          const hasCv = Boolean(resolveCvPath(orig));
          const isTrashedApplicant = isTrashed(orig);
          const previousStatus = orig.previousStatus || 'pending';
          const handleRestore = async (
            e: React.MouseEvent<HTMLButtonElement>
          ) => {
            e.stopPropagation();
            const result = await Swal.fire({
              title: t('restoreTitle', 'applicants'),
              text: t('restoreText', 'applicants', {
                status: previousStatus || '',
              }),
              icon: 'question',
              showCancelButton: true,
              confirmButtonColor: '#22c55e',
              cancelButtonColor: '#6b7280',
              confirmButtonText: t('restore', 'applicants'),
              cancelButtonText: t('cancel', 'applicants'),
            });
            if (!result.isConfirmed) return;
            try {
              await updateStatus.mutateAsync({
                id: orig._id,
                data: { status: previousStatus },
              });
              setRowSelection((prev: any) => {
                const next = { ...prev };
                delete next[orig._id];
                return next;
              });
            } catch {
              // toast handled by mutation
            }
          };
          return (
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex items-center gap-2 w-full justify-center"
            >
              {hasCv && (
                <button
                  type="button"
                  aria-label={t('downloadCv', 'applicants')}
                  title={t('downloadCv', 'applicants')}
                  onClick={async (e) => {
                    e.stopPropagation();
                    await downloadCvForApplicant(orig);
                  }}
                  className="inline-flex items-center justify-center rounded bg-brand-500 p-1 text-white hover:bg-brand-600"
                >
                  <span className="sr-only">
                    {t('downloadCv', 'applicants')}
                  </span>
                  <svg
                    className="w-4 h-4"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M12 3v12m0 0l-4-4m4 4l4-4M21 21H3"
                    />
                  </svg>
                </button>
              )}
              {isTrashedApplicant && canRestore && (
                <button
                  type="button"
                  aria-label={t('restoreApplicant', 'applicants')}
                  title={t('restoreTo', 'applicants', {
                    status: previousStatus || '',
                  })}
                  onClick={handleRestore}
                  disabled={updateStatus.isPending}
                  className="inline-flex items-center justify-center rounded bg-green-500 p-1 text-white hover:bg-green-600 disabled:opacity-50"
                >
                  <span className="sr-only">{t('restore', 'applicants')}</span>
                  <svg
                    className="w-4 h-4"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                    />
                  </svg>
                </button>
              )}
            </div>
          );
        },
      },
    ],
    [
      columnSizeConfig,
      isLaptopViewport,
      duplicatesOnlyEnabled,
      isTableLoading,
      genderOptions,
      showCompanyColumn,
      canMergeDuplicates,
      companyOptions,
      jobOptions,
      jobPositionFilterOptions,
      statusFilterOptions,
      filteredJobOptions,
      rejectionReasonsOptions,
      effectiveOnlyStatus,
      excludeModes,
      columnFilters,
      formatDate,
      mailCountByApplicantId,
      jobPositionMap,
      companyMap,
      currentUserId,
      selectedCompanyFilterValue,
      layout.excludeColumns,
      handleSaveLayout,
      canRestore,
      dir,
      unfilteredCounts,
      isDarkMode,
      shortlistBasis,
      departmentOptions,
      sourceOptions,
      locale,
    ]
  );

  // Every column but the select box and the actions gets a pin button in its
  // header (shown on hover, and always while the column is pinned). It sits
  // where the filter button sits, just before it when the column has one, and
  // looks like it: same size, colour, and green while on.
  const columns = useMemo<MRT_ColumnDef<any>[]>(
    () =>
      baseColumns.map((col) => {
        const id = col.id ?? (col as { accessorKey?: string }).accessorKey ?? '';
        if (!id || id === 'mrt-row-select' || id === 'actions') return col;
        const pinned = pinnedColumns.includes(id);
        const label = pinned ? t('unpinColumn', 'applicants') : t('pinColumn', 'applicants');
        // A filter button (or the sort arrow on Submitted) at the header's end.
        const hasEndControl =
          Boolean(col.filterSelectOptions) || ['expectedSalary', 'sscore', 'aiMatchScore', 'submittedAt'].includes(id);
        const original = col.Header;
        return {
          ...col,
          Header: (props: any) => (
            <div style={{ display: 'flex', alignItems: 'center', width: '100%', minWidth: 0, paddingInlineEnd: hasEndControl ? 22 : 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', flex: '1 1 auto', minWidth: 0 }}>
                {typeof original === 'function' ? original(props) : original ?? col.header}
              </div>
              <button
                type="button"
                className="applicant-pin-btn"
                data-pinned={pinned ? 'true' : 'false'}
                aria-pressed={pinned}
                aria-label={label}
                title={label}
                onPointerDown={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  togglePinnedColumn(id);
                }}
                style={{
                  position: 'absolute',
                  insetInlineEnd: hasEndControl ? 15 : -3,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: pinned ? 'rgba(16,185,129,0.08)' : 'none',
                  border: 'none',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  padding: 1,
                  borderRadius: 1,
                  color: pinned ? '#10b981' : '#667085',
                }}
              >
                <Pin size={14} strokeWidth={2} fill="currentColor" aria-hidden="true" />
              </button>
            </div>
          ),
        };
      }),
    [baseColumns, pinnedColumns, togglePinnedColumn, t]
  );

  const muiTheme = useMemo(
    () =>
      createTheme({
        direction: dir,
        palette: {
          mode: isDarkMode ? 'dark' : 'light',
        },
        typography: {
          fontFamily: 'inherit',
        },
        components: {
          MuiCheckbox: {
            defaultProps: { size: 'medium' },
            styleOverrides: {
              root: {
                color: isDarkMode ? '#475569' : '#cbd5e1',
                padding: '2px',
                '& .MuiSvgIcon-root': { fontSize: '1.35rem' },
                '&.Mui-checked, &.MuiCheckbox-indeterminate': { color: '#e42e2b' },
              },
            },
          },
        },
      }),
    [isDarkMode, dir]
  );

  const skeletonData = useMemo(
    () =>
      Array.from({ length: pagination.pageSize || 10 }).map((_, i) => ({
        _id: `skeleton-${i}`,
        _skeleton: true,
      })),
    [pagination.pageSize]
  );

  const mrtLocalization = {
    noRecordsToDisplay: t('noRecordsToDisplay', 'applicants'),
    rowsPerPage: t('rowsPerPage', 'applicants'),
    of: t('of', 'applicants'),
    search: t('search', 'applicants'),
    clearSearch: t('clearSearch', 'applicants'),
    showHideColumns: t('showHideColumns', 'applicants'),
    showHideSearch: t('showHideSearch', 'applicants'),
    showHideFilters: t('showHideFilters', 'applicants'),
    hideColumn: t('hideColumn', 'applicants'),
    showAllColumns: t('showAllColumns', 'applicants'),
    jumpToPage: t('jumpToPage', 'applicants'),
    toggleSelectAll: t('toggleSelectAll', 'applicants'),
    toggleSelectRow: t('toggleSelectRow', 'applicants'),
    selectedCountOfRowCountRowsSelected: t(
      'selectedCountOfRowCountRowsSelected',
      'applicants'
    ),
    filterByColumn: t('filterByColumn', 'applicants'),
    globalSearch: t('globalSearch', 'applicants'),
    columnSearch: t('columnSearch', 'applicants'),
    hideAll: t('hideAll', 'applicants'),
    showAll: t('showAll', 'applicants'),
    columns: t('columns', 'applicants'),
    pin: t('pin', 'applicants'),
    pinToLeft: t('pinToLeft', 'applicants'),
    pinToRight: t('pinToRight', 'applicants'),
    unpin: t('unpin', 'applicants'),
    columnActions: t('columnActions', 'applicants'),
    and: t('and', 'applicants'),
    noResultsFound: t('noResultsFound', 'applicants'),
    goToFirstPage: t('goToFirstPage', 'applicants'),
    goToLastPage: t('goToLastPage', 'applicants'),
    goToNextPage: t('goToNextPage', 'applicants'),
    goToPreviousPage: t('goToPreviousPage', 'applicants'),
  };

  const [tableScrollBox, endMask] = useMoreToScroll();
  const table = useMaterialReactTable({
    localization: mrtLocalization,
    // The library's own columns icon is a solid block at this size.
    icons: { ViewColumnIcon: () => <Columns3 className="size-5" aria-hidden="true" /> },
    mrtTheme: {
      baseBackgroundColor: isDarkMode ? '#0f172a' : '#ffffff',
      menuBackgroundColor: isDarkMode ? '#0f172a' : '#ffffff',
      pinnedRowBackgroundColor: isDarkMode ? '#1e293b' : '#f8fafc',
      selectedRowBackgroundColor: isDarkMode ? '#3b1d22' : '#fdf1f1',
      matchHighlightColor: isDarkMode ? '#78350f' : '#fef3c7',
    },
    muiToolbarAlertBannerProps: {
      sx: {
        backgroundColor: 'transparent',
        color: isDarkMode ? '#cbd5e1' : '#475569',
        fontSize: '0.875rem',
        borderBottom: `1px solid ${isDarkMode ? SURFACE.borderDark : SURFACE.border}`,
        '& button': { color: '#e42e2b', textTransform: 'none', fontWeight: 500 },
      },
    },
    columns,
    enableSorting: true,
    data: isTableLoading ? skeletonData : visibleRows,
    enableRowVirtualization: true, // Enable virtual scrolling for better performance
    displayColumnDefOptions: {
      'mrt-row-select': {
        size: selectColumnWidth,
        muiTableHeadCellProps: {
          align: 'center',
          sx: {
            // Pinned with the ID, photo and name columns.
            position: 'sticky',
            insetInlineStart: 0,
            zIndex: 4,
            padding: 0,
            width: `${selectColumnWidth}px`,
            minWidth: `${selectColumnWidth}px`,
            maxWidth: `${selectColumnWidth}px`,
            backgroundColor: isDarkMode ? SURFACE.headDark : SURFACE.head,
            color: isDarkMode ? '#94a3b8' : '#64748b',
          },
        },
        muiTableBodyCellProps: () => ({
          align: 'center',
          sx: {
            position: 'sticky',
            insetInlineStart: 0,
            zIndex: 2,
            backgroundColor: isDarkMode ? '#0f172a' : '#ffffff',
            padding: 0,
            width: `${selectColumnWidth}px`,
            minWidth: `${selectColumnWidth}px`,
            maxWidth: `${selectColumnWidth}px`,
          },
        }),
        Cell: ({ row, table }: any) => {
          if (isTableLoading) return null;
          return (
            <div
              className="flex items-center justify-center p-2"
              onClick={(e) => e.stopPropagation()}
              onAuxClick={(e) => e.stopPropagation()}
            >
              <MRT_SelectCheckbox row={row} table={table} />
            </div>
          );
        },
      },
    },
    enableRowSelection: !isTableLoading,
    enablePagination: true,
    enableBatchRowSelection: false,
    selectAllMode: 'all',
    enableBottomToolbar: true,
    enableTopToolbar: true,
    enableColumnFilters: true,
    columnFilterDisplayMode: 'popover',
    enableFilters: true,
    enableGlobalFilter: false,
    enableHiding: true,
    enableDensityToggle: false,
    enableFullScreenToggle: false,
    enableColumnActions: false,
    enableColumnResizing: true,
    enableColumnOrdering: true,
    layoutMode: 'grid',
    // Filtering, sorting and paging all happen on the server.
    manualPagination: true,
    manualFiltering: true,
    manualSorting: true,
    rowCount: isTableLoading ? skeletonData.length : visibleTotal,
    // "Select all" selects every matching applicant, not just this page.
    muiSelectAllCheckboxProps: () => {
      const ids = unseenMode ? unseenRows.map((row) => row._id) : tableData?.ids ?? [];
      const selectedCount = ids.reduce((n, id) => (rowSelection[id] ? n + 1 : n), 0);
      const all = ids.length > 0 && selectedCount === ids.length;
      return {
        checked: all,
        indeterminate: selectedCount > 0 && !all,
        onChange: () => {
          setRowSelection((prev: Record<string, boolean>) => {
            const next = { ...prev };
            ids.forEach((id) => {
              if (all) delete next[id];
              else next[id] = true;
            });
            return next;
          });
        },
      };
    },
    initialState: {
      pagination,
      columnFilters: isTableLoading ? [] : columnFilters,
      columnVisibility: mergedVisibility,
      columnSizing: mergedColumnSizing,
      density: 'compact',
    },
    state: {
      showProgressBars: !isTableLoading && isTableRefreshing,
      sorting,
      pagination: isTableLoading ? { ...pagination, pageIndex: 0 } : pagination,
      columnFilters: isTableLoading ? [] : columnFilters,
      rowSelection,
      columnVisibility: mergedVisibility,
      columnSizing: mergedColumnSizing,
      columnOrder: effectiveColumnOrder,
    },
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
    onColumnFiltersChange: (updater) => {
      const next =
        typeof updater === 'function' ? updater(columnFilters) : updater;
      setColumnFilters(next);
    },
    onRowSelectionChange: setRowSelection,
    onColumnVisibilityChange: (updater) => {
      const next =
        typeof updater === 'function'
          ? updater(layout.columnVisibility)
          : updater;
      handleSaveLayout({ columnVisibility: next });
    },
    onColumnSizingChange: (updater) => {
      const next =
        typeof updater === 'function' ? updater(mergedColumnSizing) : updater;
      handleSaveLayout({ columnSizing: next });
    },
    onColumnOrderChange: (updater) =>
      handleColumnOrderChange(updater, handleSaveLayout),
    renderTopToolbarCustomActions: () => (
      <div className="flex w-full flex-wrap items-center gap-2 p-2">
        <div className="relative">
          <Search className="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            value={globalFilter}
            onChange={(e) => setGlobalFilter(e.target.value)}
            placeholder={t('search', 'applicants')}
            aria-label={t('search', 'applicants')}
            className={`${inputClass} w-44 py-1.5 pe-8 ps-8 lg:w-60`}
          />
          {globalFilter && (
            <button
              type="button"
              aria-label={t('clearSearch', 'applicants')}
              onClick={() => setGlobalFilter('')}
              className={`absolute end-1.5 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 ${focusRing}`}
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
        <label className="inline-flex h-9 items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
          <Star className="size-4 text-amber-500" aria-hidden="true" />
          <span className="hidden lg:inline">{t('shortlistBy', 'applicants')}</span>
          <select
            value={shortlistBasis}
            onChange={(e) => setShortlistBasis(e.target.value as ShortlistBasis)}
            aria-label={t('shortlistBy', 'applicants')}
            className={`${filterSelectClass} h-9 !py-0`}
          >
            <option value="requirements">{t('shortlistByRequirements', 'applicants')}</option>
            <option value="ai">{t('shortlistByAi', 'applicants')}</option>
          </select>
        </label>
        <button
          type="button"
          aria-pressed={duplicatesOnlyEnabled}
          onClick={() => {
            const currentFilter = customFilters.find(
              (f: any) => f?.fieldId === '__duplicates_only'
            );
            if (currentFilter) {
              setCustomFilters((prev: any) =>
                prev.filter((f: any) => f?.fieldId !== '__duplicates_only')
              );
            } else {
              setCustomFilters((prev: any) => [
                ...prev,
                {
                  fieldId: '__duplicates_only',
                  value: true,
                  type: 'boolean',
                  label: t('showDuplicatesOnly', 'applicants'),
                },
              ]);
            }
          }}
          className={`inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-sm font-medium transition ${focusRing} ${
            duplicatesOnlyEnabled
              ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300'
              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
          }`}
        >
          <Copy className="size-4" />
          {duplicatesOnlyEnabled ? t('duplicatesOnly', 'applicants') : t('showDuplicates', 'applicants')}
        </button>
        {duplicatesOnlyEnabled && (
          <span className="text-xs text-amber-700 dark:text-amber-400">
            {t('duplicateCount', 'applicants', { count: tableData?.duplicateCount ?? 0 })}
          </span>
        )}
        <label className="inline-flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-300">
          <Ban className="size-4" aria-hidden="true" />
          <span className="hidden lg:inline">{t('blacklistFilter', 'applicants')}</span>
          <select
            value={(customFilters.find((f: any) => f?.fieldId === '__blacklist') as any)?.value ?? 'show'}
            onChange={(e) => {
              const v = e.target.value;
              setCustomFilters((prev: any) => {
                const rest = prev.filter((f: any) => f?.fieldId !== '__blacklist');
                return v === 'show'
                  ? rest
                  : [...rest, { fieldId: '__blacklist', value: v, type: 'select', label: t(v === 'hide' ? 'blacklistHide' : 'blacklistOnly', 'applicants') }];
              });
            }}
            aria-label={t('blacklistFilter', 'applicants')}
            className={`${filterSelectClass} h-9 !py-0`}
          >
            <option value="show">{t('blacklistShow', 'applicants')}</option>
            <option value="hide">{t('blacklistHide', 'applicants')}</option>
            <option value="only">{t('blacklistOnly', 'applicants')}</option>
          </select>
        </label>
        <a
          href={paths.companySettings.tab('blacklist')}
          className="text-xs text-slate-500 underline-offset-2 hover:underline dark:text-slate-400"
        >
          {t('blManage', 'applicants')}
        </a>
        <div className="flex-1" />
        <Button
          variant={customFilters.length > 0 ? 'secondary' : 'primary'}
          size="sm"
          icon={<SlidersHorizontal className="size-4" />}
          onClick={() => setCustomFilterOpen(true)}
          className="h-9"
        >
          {t('filterSettings', 'applicants')}
          {customFilters.length > 0 && (
            <span className="rounded-full bg-brand-500 px-1.5 text-[11px] font-semibold tabular-nums text-white">{customFilters.length}</span>
          )}
        </Button>
        {/* One legend for the two score columns (the header tooltips say the same). */}
        <p className="basis-full text-xs text-slate-500 dark:text-slate-400">
          <span className="font-medium text-slate-600 dark:text-slate-300">{t('requirementsScore', 'applicants')}:</span>{' '}
          {t('requirementsScoreHint', 'applicants')}{' '}
          <span className="font-medium text-slate-600 dark:text-slate-300">{t('aiMatchScore', 'applicants')}:</span>{' '}
          {t('aiMatchScoreHint', 'applicants')}{' '}
          <Star className="inline size-3 fill-amber-400 text-amber-500 align-[-1px]" aria-hidden="true" /> {t('shortlistScoreLegend', 'applicants')}
        </p>
      </div>
    ),
    muiTopToolbarProps: {
      sx: {
        backgroundColor: 'transparent',
        color: isDarkMode ? '#e2e8f0' : undefined,
        '& .MuiSvgIcon-root': { color: isDarkMode ? '#94a3b8' : '#64748b' },
      },
    },
    muiBottomToolbarProps: {
      sx: {
        backgroundColor: 'transparent',
        color: isDarkMode ? '#e2e8f0' : '#334155',
        borderTop: `1px solid ${isDarkMode ? SURFACE.borderDark : SURFACE.border}`,
        '& .MuiSvgIcon-root': { color: isDarkMode ? '#94a3b8' : '#64748b' },
        '& .MuiTablePagination-toolbar': { color: isDarkMode ? '#e2e8f0' : '#334155' },
      },
    },
    muiTablePaperProps: {
      elevation: 0,
      sx: {
        backgroundColor: 'transparent',
        backgroundImage: 'none',
        boxShadow: 'none',
      },
    },
    muiTableProps: {
      sx: {
        backgroundColor: 'transparent',
      },
    },
    muiTableContainerProps: {
      sx: {
        // More columns past the end edge: fade it, so a cut-off column reads
        // as "scroll for more".
        ...(endMask ? { maskImage: endMask, WebkitMaskImage: endMask } : {}),
        '&::-webkit-scrollbar': {
          width: '6px',
          height: '6px',
        },
        '&::-webkit-scrollbar-track': {
          backgroundColor: 'transparent',
        },
        '&::-webkit-scrollbar-thumb': {
          backgroundColor: isDarkMode ? '#334155' : '#cbd5e1',
          borderRadius: '3px',
        },
      },
    },
    muiTableBodyCellProps: ({ row, cell, table }) => ({
      'data-column-id': cell.column.id,
      'data-flip-key': `${row.id}:${cell.column.id}`,
      sx: {
        ...stickySx(table, cell.column.id, false),
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        fontSize: '0.875rem',
        color: isDarkMode ? '#e2e8f0' : '#334155',
        borderBottom: `1px solid ${isDarkMode ? SURFACE.borderDark : SURFACE.border}`,
      },
    }),
    muiTableHeadCellProps: ({ column, table }) => ({
      'data-column-id': column.id,
      'data-flip-key': `head:${column.id}`,
      // The full name on hover, for headers longer than their column.
      title: typeof column.columnDef.header === 'string' ? column.columnDef.header : undefined,
      sx: {
        ...stickySx(table, column.id, true),
        minHeight: '44px',
        height: 'auto',
        // Long headers wrap onto more lines (whole words) instead of being cut.
        '& .Mui-TableHeadCell-Content-Wrapper': {
          whiteSpace: 'normal',
          overflow: 'visible',
          textOverflow: 'clip',
          lineHeight: 1.25,
          wordBreak: 'normal',
          overflowWrap: 'normal',
        },
        '& .Mui-TableHeadCell-Content-Wrapper > span': { display: 'inline' },
        fontSize: '0.75rem',
        fontWeight: 500,
        position: (stickySx(table, column.id, true) as { position?: string }).position ?? 'relative',
        color: isDarkMode ? '#94a3b8' : '#64748b',
        backgroundColor: isDarkMode ? SURFACE.headDark : SURFACE.head,
        borderBottom: `1px solid ${isDarkMode ? SURFACE.borderDark : SURFACE.border}`,
        userSelect: 'none',
        transition: 'background-color 0.2s ease',
        '& .MuiTableSortLabel-icon': { display: 'none' },
        '& .MuiBadge-root': { display: 'none' },
        '& .Mui-TableHeadCell-Content': {
          height: '100%',
          minHeight: '28px',
          display: 'flex',
          alignItems: 'center',
        },
        '& .Mui-TableHeadCell-Content-Actions': {
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          opacity: 0,
          pointerEvents: 'none',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 0,
        },
        '& .Mui-TableHeadCell-Content-Actions button[aria-label="Move"]': {
          pointerEvents: 'all',
          width: '100%',
          height: '100%',
          cursor: 'grab',
          zIndex: 1,
        },
        '& .Mui-TableHeadCell-Content-Labels': {
          width: '100%',
          display: 'flex',
          justifyContent: 'space-between',
          position: 'relative',
          zIndex: 2,
          pointerEvents: column.id === 'mrt-row-select' ? 'all' : 'none',
        },
        '& .Mui-TableHeadCell-Content-Labels button': {
          pointerEvents: 'all',
        },
        '& .applicant-pin-btn': { opacity: 0, transition: 'opacity 0.15s ease' },
        '&:hover .applicant-pin-btn, & .applicant-pin-btn:focus-visible, & .applicant-pin-btn[data-pinned="true"]': { opacity: 1 },
        '& .Mui-TableHeadCell-Content-Labels .MuiTableSortLabel-root': {
          pointerEvents: 'all',
        },
      },
      onMouseDown:
        column.id === 'mrt-row-select'
          ? undefined
          : (e) => onHeaderMouseDown(e, () => column.toggleSorting()),
    }),
    muiTableBodyRowProps: () => ({
      sx: {
        '&:hover td:after': {
          backgroundColor: isDarkMode ? 'rgba(148, 163, 184, 0.06)' : 'rgba(15, 23, 42, 0.03)',
        },
        '& .MuiTableRow-root': {
          overflow: 'hidden',
          width: '100%',
        },
        '& .MuiCollapse-root': {
          width: '80%',
          marginX: 'auto',
        },
      },
    }),
    getRowId: (row) => row._id,
  });
  // MRT keeps its own ref to the scrolling box; hand it to the fade.
  useEffect(() => {
    tableScrollBox(table.refs.tableContainerRef.current);
  });

  const isRefreshing = isJobPositionsFetching || isApplicantsFetching || isCompaniesFetching;
  const refreshAll = async () => {
    const promises: Promise<any>[] = [];
    if (isJobPositionsFetched) promises.push(refetchJobPositions());
    if (isApplicantsFetched) promises.push(refetchApplicants());
    if (isCompaniesFetched) promises.push(refetchCompanies());
    if (promises.length === 0) return;
    await Promise.all(promises);
    if (mountedRef.current) setLastRefetch(new Date());
  };

  return (
    <ThemeProvider theme={muiTheme} key={isDarkMode ? 'dark' : 'light'}>
      <PageShell
        title={t('pageTitle', 'applicants')}
        subtitle={elapsed ? t('lastUpdate', 'applicants', { time: elapsed }) : t('notUpdatedYet', 'applicants')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {hasPermission('Applicant Management', 'create') && (
              <Button variant="secondary" icon={<Upload className="size-4" />} onClick={() => navigate('/applicants/blue-caller')}>
                {t('importApplicants', 'applicants')}
              </Button>
            )}
            <Button icon={<RefreshCw className={`size-4 ${isRefreshing ? 'animate-spin' : ''}`} />} onClick={refreshAll} disabled={isRefreshing}>
              {isRefreshing ? t('updatingData', 'applicants') : t('updateData', 'applicants')}
            </Button>
          </div>
        }
      >
        <PageMeta
          title={t('pageTitle', 'applicants')}
          description={t('pageDescription', 'applicants')}
        />
        <Card className="min-w-0 overflow-hidden">
              <>
                {error && (
                  <div className="m-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300" role="alert">
                    {describeError(error).message}
                  </div>
                )}

                {effectiveSearch && !isTablePlaceholder && searchedData !== undefined && (
                  <div
                    role="status"
                    className={`flex flex-col gap-2 border-b px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${
                      searchFoundNothing
                        ? 'border-amber-100 bg-amber-50/60 dark:border-amber-500/20 dark:bg-amber-500/10'
                        : 'border-slate-100 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/40'
                    }`}
                  >
                    <p className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-200">
                      <Search className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                      <span>
                        {searchFoundNothing
                          ? t('searchNoMatches', 'applicants', { query: effectiveSearch })
                          : t('searchResultsFor', 'applicants', { query: effectiveSearch, count: searchedData.total ?? 0 })}
                      </span>
                    </p>
                    <Button size="sm" variant="secondary" onClick={clearHeaderSearch}>
                      {t('clearSearch', 'applicants')}
                    </Button>
                  </div>
                )}

                {unseenMode && !isTableLoading && (
                  <div className="flex flex-col gap-2 border-b border-amber-100 bg-amber-50/60 px-4 py-3 dark:border-amber-500/20 dark:bg-amber-500/10 sm:flex-row sm:items-center sm:justify-between">
                    <p className="flex items-start gap-2 text-sm text-amber-800 dark:text-amber-200">
                      <UserPlus className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                      <span>
                        {tableData?.truncated
                          ? t('unseenBannerTruncated', 'applicants', { count: unseenRows.length })
                          : t('unseenBanner', 'applicants', { count: unseenRows.length })}
                      </span>
                    </p>
                    <Button size="sm" variant="secondary" onClick={clearUnseen}>
                      {t('unseenShowAll', 'applicants')}
                    </Button>
                  </div>
                )}

                {selectedApplicantCount > 0 && (
                  <div className="flex flex-col gap-3 border-b border-brand-100 bg-brand-50/60 px-4 py-3 dark:border-brand-500/20 dark:bg-brand-500/10 lg:flex-row lg:items-center lg:justify-between">
                    <span className="text-sm font-medium text-brand-700 dark:text-brand-300">
                      {t('selectedCount', 'applicants', {
                        count: selectedApplicantCount,
                      })}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button size="sm" icon={<FileText className="size-4" />} onClick={() => openOfferEditor(singleDocTarget ? { mode: 'offer', ...singleDocTarget } : { mode: 'offer', applicantObjects: selectedApplicants, companyId: selectedApplicantCompanyId! })} disabled={selectedApplicantCount === 0}>
                        {`${t('sendOffer', 'applicants')} (${selectedApplicantCount})`}
                      </Button>
                      <Button size="sm" icon={<FileSignature className="size-4" />} onClick={() => openContractEditor(singleDocTarget ? { mode: 'contract', ...singleDocTarget } : { mode: 'contract', applicantObjects: selectedApplicants, companyId: selectedApplicantCompanyId! })} disabled={selectedApplicantCount === 0}>
                        {`${t('sendContract', 'applicants')} (${selectedApplicantCount})`}
                      </Button>
                      <Button
                        size="sm"
                        icon={<ArrowRightLeft className="size-4" />}
                        onClick={() => {
                          setBulkStatusForm({
                            status: '',
                            reasons: [],
                            notes: '',
                          });
                          setBulkStatusError('');
                          setShowBulkStatusModal(true);
                        }}
                        disabled={isProcessing || selectedApplicantCount === 0}
                      >
                        {isProcessing ? t('changing', 'applicants') : t('changeStatus', 'applicants')}
                      </Button>
                      {/* Applicant export is disabled system-wide.
                      <Button size="sm" icon={<Download className="size-4" />} onClick={handleExportToExcel} loading={isExporting} disabled={selectedApplicantCount === 0}>
                        {isExporting ? t('exporting', 'applicants') : `${t('export', 'applicants')} (${selectedApplicantCount})`}
                      </Button>
                      */}
                      <Button size="sm" icon={<Mail className="size-4" />} onClick={() => setShowBulkModal(true)} disabled={isProcessing || selectedApplicantRecipients.length === 0}>
                        {`${t('sendMail', 'applicants')} (${selectedApplicantRecipients.length})`}
                      </Button>
                      {/* Bulk WhatsApp is hidden until the WhatsApp Business API is in use.
                      <Button size="sm" onClick={() => setShowBulkWhatsApp(true)} disabled={selectedApplicantCount === 0}>
                        {`${t('whatsapp', 'modals')} (${selectedApplicantCount})`}
                      </Button>
                      */}
                      <Button
                        size="sm"
                        icon={<CalendarClock className="size-4" />}
                        onClick={openBulkInterviewModal}
                        loading={isSubmittingBulkInterview}
                        disabled={selectedApplicantsForInterview.length === 0}
                      >
                        {isSubmittingBulkInterview
                          ? t('scheduling', 'applicants')
                          : `${t('scheduleInterviews', 'applicants')} (${selectedApplicantsForInterview.length})`}
                      </Button>
                      {selectedTrashedApplicants.length > 0 && (
                        <Button size="sm" variant="success" icon={<RotateCcw className="size-4" />} onClick={handleBulkRestore}>
                          {t('restore', 'applicants')} ({selectedTrashedApplicants.length})
                        </Button>
                      )}
                      <Button size="sm" variant="danger" icon={<Trash2 className="size-4" />} onClick={handleBulkDelete} loading={isDeleting}>
                        {isDeleting ? t('deleting', 'applicants') : t('delete', 'applicants')}
                      </Button>
                    </div>
                  </div>
                )}

                {!isLayoutLoaded ? (
                  <div className="flex items-center justify-center py-20" role="status">
                    <div className="size-10 animate-spin rounded-full border-4 border-brand-500 border-t-transparent" />
                  </div>
                ) : (
                  <div
                    ref={tableContainerRef}
                    className="custom-scrollbar w-full overflow-x-auto"
                  >
                    <MaterialReactTable table={table} />
                  </div>
                )}

                {/* Bulk WhatsApp is hidden until the WhatsApp Business API is in use.
                <BulkWhatsAppModal
                  isOpen={showBulkWhatsApp}
                  onClose={() => setShowBulkWhatsApp(false)}
                  applicants={selectedApplicants}
                  companyId={selectedApplicantCompanyId ?? undefined}
                />
                */}

                <BulkMessageModal
                  isOpen={showBulkModal}
                  onClose={() => setShowBulkModal(false)}
                  recipients={selectedApplicantRecipients}
                  companyId={selectedApplicantCompanyId}
                  company={selectedApplicantCompany}
                  onSuccess={() => {
                    setRowSelection({});
                    setShowBulkModal(false);
                  }}
                />

                <MergeDuplicatesModal
                  isOpen={Boolean(mergeApplicantId)}
                  onClose={() => setMergeApplicantId(null)}
                  applicantId={mergeApplicantId || ''}
                />

                <StatusChangeModal
                  isOpen={showBulkStatusModal}
                  onClose={() => {
                    setShowBulkStatusModal(false);
                    setBulkStatusError('');
                  }}
                  statusForm={bulkStatusForm}
                  setStatusForm={setBulkStatusForm}
                  statusError={bulkStatusError}
                  setStatusError={setBulkStatusError}
                  handleStatusChange={handleBulkStatusChange}
                  isSubmittingStatus={isSubmittingBulkStatus}
                  companyId={selectedApplicantCompanyId ?? undefined}
                  companySettings={selectedApplicantCompany}
                  jobIds={selectedApplicantJobIds}
                  jobs={jobPositions}
                  noShowFlagged={selectedNoShowFlagged}
                  onDeselectApplicants={deselectApplicants}
                  applicantCount={selectedApplicantIds.length}
                />

                <InterviewScheduleModal
                  isOpen={showBulkInterviewModal}
                  onClose={() => {
                    setShowBulkInterviewModal(false);
                    setBulkInterviewError('');
                    resetBulkInterviewModal();
                  }}
                  formResetKey={bulkFormResetKey}
                  interviewForm={bulkInterviewForm}
                  setInterviewForm={setBulkInterviewForm}
                  interviewError={bulkInterviewError}
                  setInterviewError={setBulkInterviewError}
                  handleInterviewSubmit={handleBulkInterviewSubmit}
                  fillCompanyAddress={fillBulkCompanyAddress}
                  notificationChannels={bulkNotificationChannels}
                  setNotificationChannels={setBulkNotificationChannels}
                  emailOption={bulkEmailOption}
                  setEmailOption={setBulkEmailOption}
                  customEmail={bulkCustomEmail}
                  setCustomEmail={setBulkCustomEmail}
                  phoneOption={bulkPhoneOption}
                  setPhoneOption={setBulkPhoneOption}
                  customPhone={bulkCustomPhone}
                  setCustomPhone={setBulkCustomPhone}
                  messageTemplate={bulkMessageTemplate}
                  setMessageTemplate={setBulkMessageTemplate}
                  interviewEmailSubject={bulkInterviewEmailSubject}
                  setInterviewEmailSubject={setBulkInterviewEmailSubject}
                  isSubmittingInterview={isSubmittingBulkInterview}
                  setShowPreviewModal={setShowBulkPreviewFallbackModal}
                  setPreviewHtml={setBulkPreviewHtml}
                  buildInterviewEmailHtml={({ rawMessage }: any) =>
                    `<html><body>${rawMessage}</body></html>`
                  }
                  getJobTitle={() => ({ en: '' })}
                  companyData={selectedApplicantCompany || null}
                  applicant={{
                    fullName: '{{candidateName}}',
                    company:
                      selectedApplicantCompany ||
                      (selectedApplicantCompanyId
                        ? { _id: selectedApplicantCompanyId }
                        : null),
                    companyObj:
                      selectedApplicantCompany ||
                      (selectedApplicantCompanyId
                        ? { _id: selectedApplicantCompanyId }
                        : null),
                  }}
                  bulkMode
                  bulkCount={selectedApplicantsForInterview.length}
                  intervalMinutes={bulkInterviewIntervalMinutes}
                  setIntervalMinutes={setBulkInterviewIntervalMinutes}
                  onPreview={handlePreviewBulkInterviews}
                  recipients={selectedApplicantsForInterview}
                  jobTitleById={jobPositionMap}
                />

                <Dialog
                  open={showBulkInterviewPreviewModal}
                  onClose={() => setShowBulkInterviewPreviewModal(false)}
                  size="xl"
                  title={t('interviewEmailPreview', 'applicants', { count: bulkInterviewPreviewItems.length })}
                  footer={<Button onClick={() => setShowBulkInterviewPreviewModal(false)}>{t('close', 'applicants')}</Button>}
                >
                  <div className="space-y-4">
                    {bulkInterviewPreviewItems.map((item, index) => (
                      <div key={`${item.applicantId}-${index}`} className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {t('applicantItem', 'applicants', { no: item.applicantNo, name: item.applicantName })}
                        </p>
                        <p className="mb-3 mt-0.5 flex flex-wrap gap-x-4 text-xs text-slate-500 dark:text-slate-400">
                          <span>
                            {t('to', 'applicants')} {item.to || t('noEmail', 'applicants')}
                          </span>
                          <span>
                            {t('scheduled', 'applicants')} {item.scheduledLabel}
                          </span>
                        </p>
                        <iframe srcDoc={item.html} title={`Interview Preview ${item.applicantId}`} className="min-h-[360px] w-full rounded-lg border-none bg-white" />
                      </div>
                    ))}
                  </div>
                </Dialog>

                <Dialog
                  open={showBulkPreviewFallbackModal}
                  onClose={() => setShowBulkPreviewFallbackModal(false)}
                  size="lg"
                  title={t('preview', 'applicants')}
                >
                  <iframe srcDoc={bulkPreviewHtml} title="Bulk Interview Preview" className="min-h-[480px] w-full rounded-lg border border-slate-200 bg-white dark:border-slate-700" />
                </Dialog>
              </>
        </Card>

        {previewPhotoUrl && (
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-sm"
            onClick={() => setPreviewPhotoUrl(null)}
          >
            <div className="relative max-h-[90vh] max-w-[90vw] p-4">
              <IconButton
                label={t('close', 'applicants')}
                onClick={() => setPreviewPhotoUrl(null)}
                className="absolute -end-2 -top-2 rounded-full bg-white shadow-lg dark:bg-slate-800"
              >
                <X className="size-4" />
              </IconButton>
              <PhotoPreviewImage src={previewPhotoUrl} />
            </div>
          </div>
        )}

        <CustomFilterModal
          open={customFilterOpen}
          onClose={() => setCustomFilterOpen(false)}
          jobPositions={jobPositions}
          applicants={[]}
          salaryRange={tableData?.salaryRange}
          jobPositionMap={jobPositionMap}
          companies={allCompaniesRaw}
          customFilters={customFilters}
          setCustomFilters={setCustomFilters}
          columnFilters={columnFilters}
          setColumnFilters={setColumnFilters}
          genderOptions={genderOptions}
        />
      </PageShell>
    </ThemeProvider>
  );
}
