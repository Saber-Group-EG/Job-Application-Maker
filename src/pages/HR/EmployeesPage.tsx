// HR: employee list for the selected company. Sensitive fields are always
// masked here (the backend masks them in every list).
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Plus, UsersRound } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { useAuth } from '../../context/AuthContext';
import { CompanyPickerState, useCompanyFromUrl } from '../../components/common/CompanyPicker';
import { useCreateEmployee, useEmployees } from '../../hooks/queries/useEmployees';
import { useDepartments } from '../../hooks/queries/useDepartments';
import { useDebounce } from '../../hooks/useDebounce';
import EmployeeFormDialog from '../../components/hr/EmployeeFormDialog';
import { EmployeeStatusBadge } from '../../components/hr/EmployeeStatusBadge';
import { formatDay, departmentLabel } from '../../utils/hrFormat';
import {
  Button, Card, CardToolbar, EmptyState, ErrorState, PageShell, Pagination, SearchInput, SkeletonRows,
  Table, Td, Th, filterSelectClass, rowClass,
} from '../promos/components/PromoUI';

const LIMIT = 25;

export default function EmployeesPage() {
  const { t, locale } = useLocale();
  const { hasPermission } = useAuth();
  const navigate = useNavigate();
  const companyId = useCompanyFromUrl();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('active,on_leave');
  const [departmentId, setDepartmentId] = useState('');
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const debounced = useDebounce(search, 300);

  const params = { search: debounced || undefined, status: status || undefined, departmentId: departmentId || undefined, page, limit: LIMIT };
  const { data, isLoading, isError, error, refetch, isFetching } = useEmployees(companyId, params);
  const { data: departments = [] } = useDepartments(companyId || undefined, { enabled: !!companyId });
  const create = useCreateEmployee(companyId);
  const depById = Object.fromEntries((departments as Array<{ _id: string; name?: { en?: string; ar?: string } }>).map((d) => [d._id, d]));
  const canCreate = hasPermission('Employee Management', 'create');

  if (!companyId) {
    return (
      <PageShell title={t('employees', 'hr')} subtitle={t('employeesSubtitle', 'hr')}>
        <CompanyPickerState icon={<UsersRound className="size-6" />} />
      </PageShell>
    );
  }

  const totalPages = Math.max(1, Math.ceil((data?.total || 0) / LIMIT));
  const rows = data?.data || [];

  return (
    <PageShell
      title={t('employees', 'hr')}
      subtitle={t('employeesSubtitle', 'hr')}
      actions={canCreate && <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>{t('addEmployee', 'hr')}</Button>}
    >
      <Card>
        <CardToolbar>
          <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder={t('searchEmployees', 'hr')} className="lg:w-80" />
          <div className="flex flex-wrap gap-2">
            <select aria-label={t('status', 'hr')} className={filterSelectClass} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
              <option value="active,on_leave">{t('statusCurrent', 'hr')}</option>
              <option value="active">{t('status_active', 'hr')}</option>
              <option value="on_leave">{t('status_on_leave', 'hr')}</option>
              <option value="terminated">{t('status_terminated', 'hr')}</option>
              <option value="">{t('statusAll', 'hr')}</option>
            </select>
            <select aria-label={t('department', 'hr')} className={filterSelectClass} value={departmentId} onChange={(e) => { setDepartmentId(e.target.value); setPage(1); }}>
              <option value="">{t('allDepartments', 'hr')}</option>
              {(departments as Array<{ _id: string; name?: { en?: string; ar?: string } }>).map((d) => (
                <option key={d._id} value={d._id}>{departmentLabel(d, locale)}</option>
              ))}
            </select>
          </div>
        </CardToolbar>

        {isError ? (
          <ErrorState error={error} onRetry={() => refetch()} />
        ) : !isLoading && rows.length === 0 ? (
          <EmptyState
            icon={<UsersRound className="size-6" />}
            title={debounced || departmentId ? t('noMatches', 'hr') : t('noEmployees', 'hr')}
            text={debounced || departmentId ? undefined : t('noEmployeesText', 'hr')}
          />
        ) : (
          <Table minWidth={820} busy={isFetching && !isLoading}>
            <thead>
              <tr>
                <Th>{t('name', 'hr')}</Th>
                <Th>{t('jobTitle', 'hr')}</Th>
                <Th>{t('department', 'hr')}</Th>
                <Th>{t('status', 'hr')}</Th>
                <Th>{t('hireDate', 'hr')}</Th>
                <Th>{t('phone', 'hr')}</Th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <SkeletonRows rows={6} cols={6} />
              ) : (
                rows.map((e) => (
                  <tr key={e._id} className={`${rowClass} cursor-pointer`} onClick={() => navigate(`/employees/${e._id}?company=${companyId}`)}>
                    <Td>
                      <a
                        href={`/employees/${e._id}?company=${companyId}`}
                        onClick={(ev) => { ev.preventDefault(); navigate(`/employees/${e._id}?company=${companyId}`); }}
                        className="font-medium text-slate-900 hover:text-brand-600 dark:text-white"
                      >
                        {locale === 'ar' ? e.fullNameAr || e.fullName : e.fullName}
                      </a>
                      {e.employeeNo != null && <div className="text-xs text-slate-400" dir="ltr">#{e.employeeNo}</div>}
                    </Td>
                    <Td>{e.current?.jobTitle || '—'}</Td>
                    <Td>{e.current?.departmentId ? departmentLabel(depById[e.current.departmentId], locale) || '—' : '—'}</Td>
                    <Td><EmployeeStatusBadge status={e.status} /></Td>
                    <Td>{formatDay(e.hireDate, locale)}</Td>
                    <Td><span dir="ltr">{e.phone || '—'}</span></Td>
                  </tr>
                ))
              )}
            </tbody>
          </Table>
        )}
        {(data?.total || 0) > LIMIT && <Pagination page={page} totalPages={totalPages} totalCount={data?.total} onChange={setPage} busy={isFetching} />}
      </Card>

      {adding && (
        <EmployeeFormDialog
          open
          mode="create"
          companyId={companyId}
          onClose={() => { setAdding(false); create.reset(); }}
          submitting={create.isPending}
          error={create.error?.message}
          onSubmit={(body) =>
            create.mutate(body, {
              onSuccess: (emp) => { setAdding(false); navigate(`/employees/${emp._id}?company=${companyId}`); },
            })
          }
        />
      )}
    </PageShell>
  );
}
