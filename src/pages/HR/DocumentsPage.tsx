// Every employee's documents in one list (sidebar > People > Documents):
// search by name or number, filter by type, department and expiry, open a
// file or the employee. Document types are managed here and in Company
// settings > Documents.
import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, FileText, Settings2 } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { useAuth } from '../../context/AuthContext';
import { CompanyPickerState, useCompanyFromUrl } from '../../components/common/CompanyPicker';
import { useDepartments } from '../../hooks/queries/useDepartments';
import { docTypeLabel, useAllDocuments, useDocumentTypes } from '../../hooks/queries/useDocuments';
import { hrService } from '../../services/hrService';
import { departmentLabel, formatDay } from '../../utils/hrFormat';
import DocumentTypesPanel from '../../components/hr/DocumentTypesPanel';
import { Badge, Button, Card, Dialog, EmptyState, ErrorState, IconButton, PageShell, Pagination, SearchInput, SkeletonRows, Table, Td, Th, filterSelectClass, rowClass } from '../promos/components/PromoUI';

const todayKey = () => new Date().toISOString().slice(0, 10);
const in30 = () => new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

export default function DocumentsPage() {
  const { t, locale } = useLocale();
  const { hasPermission } = useAuth();
  const companyId = useCompanyFromUrl();
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [type, setType] = useState('');
  const [dep, setDep] = useState('');
  const [expiry, setExpiry] = useState('');
  const [current, setCurrent] = useState(true);
  const [page, setPage] = useState(1);
  const [managing, setManaging] = useState(false);
  const [opening, setOpening] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(id);
  }, [search]);
  useEffect(() => setPage(1), [debounced, type, dep, expiry, current]);
  const params = useMemo(() => {
    const p: Record<string, string> = { page: String(page) };
    if (debounced) p.q = debounced;
    if (type) p.type = type;
    if (dep) p.departmentId = dep;
    if (expiry) p.expiry = expiry;
    if (current) p.status = 'current';
    return p;
  }, [page, debounced, type, dep, expiry, current]);
  const q = useAllDocuments(companyId, params);
  const types = useDocumentTypes(companyId);
  const { data: departments = [] } = useDepartments(companyId ?? undefined, { enabled: !!companyId });
  const depById = useMemo(() => Object.fromEntries((departments as Array<{ _id: string; name?: { en?: string; ar?: string } }>).map((d) => [d._id, d])), [departments]);

  if (!companyId) return <PageShell title={t('documentsPage', 'hr')}><CompanyPickerState icon={<FileText className="size-6" />} /></PageShell>;

  const open = async (id: string) => {
    setOpening(id);
    setErr(null);
    try {
      window.open(await hrService.documentUrl(companyId, id), '_blank', 'noopener');
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setOpening(null);
    }
  };
  const expiryBadge = (d?: string | null) => {
    if (!d) return <span className="text-slate-400">—</span>;
    const k = d.slice(0, 10);
    if (k < todayKey()) return <Badge tone="red">{t('expiredOn', 'hr', { date: formatDay(d, locale) })}</Badge>;
    if (k <= in30()) return <Badge tone="amber">{formatDay(d, locale)}</Badge>;
    return <span>{formatDay(d, locale)}</span>;
  };
  const totalPages = q.data ? Math.max(1, Math.ceil(q.data.total / q.data.pageSize)) : 1;

  return (
    <PageShell
      title={t('documentsPage', 'hr')}
      subtitle={t('documentsPageSubtitle', 'hr')}
      actions={hasPermission('Employee Management', 'write') && <Button icon={<Settings2 className="size-4" />} onClick={() => setManaging(true)}>{t('docTypes', 'hr')}</Button>}
    >
      {managing && (
        <Dialog open onClose={() => setManaging(false)} size="lg" title={t('docTypes', 'hr')}>
          <DocumentTypesPanel companyId={companyId} />
        </Dialog>
      )}
      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 p-4 dark:border-slate-800">
          <SearchInput value={search} onChange={setSearch} placeholder={t('searchEmployees', 'hr')} className="w-72" />
          <select aria-label={t('documentType', 'hr')} className={filterSelectClass} value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">{t('allTypes', 'hr')}</option>
            {(types.data || []).filter((x) => x.key !== 'contract').map((x) => <option key={x.key} value={x.key}>{docTypeLabel(types.data, x.key, locale, t)}</option>)}
          </select>
          <select aria-label={t('department', 'hr')} className={filterSelectClass} value={dep} onChange={(e) => setDep(e.target.value)}>
            <option value="">{t('allDepartments', 'hr')}</option>
            {Object.values(depById).map((d) => <option key={d._id} value={d._id}>{departmentLabel(d, locale)}</option>)}
          </select>
          <select aria-label={t('expiryDate', 'hr')} className={filterSelectClass} value={expiry} onChange={(e) => setExpiry(e.target.value)}>
            <option value="">{t('anyExpiry', 'hr')}</option>
            <option value="expired">{t('expired', 'hr')}</option>
            <option value="soon">{t('expiringIn30', 'hr')}</option>
            <option value="none">{t('noExpiry', 'hr')}</option>
          </select>
          <label className="ms-auto flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
            <input type="checkbox" checked={current} onChange={(e) => setCurrent(e.target.checked)} />
            {t('currentEmployeesOnly', 'hr')}
          </label>
        </div>
        {err && <p role="alert" className="px-4 pt-3 text-sm text-rose-600">{err}</p>}
        {q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : !q.isLoading && !q.data?.rows.length ? (
          <EmptyState icon={<FileText className="size-6" />} title={t('noDocumentsFound', 'hr')} />
        ) : (
          <>
            <Table minWidth={900} busy={q.isFetching && !q.isLoading}>
              <thead>
                <tr><Th>{t('name', 'hr')}</Th><Th>{t('documentType', 'hr')}</Th><Th>{t('documentTitle', 'hr')}</Th><Th>{t('expiryDate', 'hr')}</Th><Th>{t('whoCanSee', 'hr')}</Th><Th>{t('uploaded', 'hr')}</Th><Th align="end"><span className="sr-only">{t('actions', 'hr')}</span></Th></tr>
              </thead>
              <tbody>
                {q.isLoading ? <SkeletonRows rows={6} cols={7} /> : q.data!.rows.map((d) => (
                  <tr key={d._id} className={rowClass}>
                    <Td>
                      <a href={`/employees/${d.employeeId}?company=${companyId}&tab=documents`} className="font-medium hover:text-brand-600">{d.employee ? (locale === 'ar' ? d.employee.fullNameAr || d.employee.fullName : d.employee.fullName) : '—'}</a>
                      <div className="text-xs text-slate-500">{[d.employee?.employeeNo != null ? `#${d.employee.employeeNo}` : null, d.departmentId ? departmentLabel(depById[d.departmentId], locale) : null, d.employee?.status === 'terminated' ? t('leftCompany', 'hr') : null].filter(Boolean).join(' · ')}</div>
                    </Td>
                    <Td>{docTypeLabel(types.data, d.type, locale, t)}</Td>
                    <Td className="max-w-xs"><span className="line-clamp-1">{d.title || d.fileName || '—'}</span></Td>
                    <Td>{expiryBadge(d.expiryDate)}</Td>
                    <Td>{t(`visibility_${d.visibility}`, 'hr')}</Td>
                    <Td>{formatDay(d.createdAt, locale)}</Td>
                    <Td align="end">
                      <IconButton label={t('openFile', 'hr')} disabled={opening === d._id} onClick={() => void open(d._id)}><ExternalLink className="size-4" /></IconButton>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            {q.data && q.data.total > q.data.pageSize && <Pagination page={page} totalPages={totalPages} totalCount={q.data.total} onChange={setPage} busy={q.isFetching} />}
          </>
        )}
      </Card>
    </PageShell>
  );
}
