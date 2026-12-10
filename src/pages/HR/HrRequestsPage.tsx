// HR item 8, HR side: requests from employees' self-service. Letters are
// marked done when ready; data changes are applied only when approved.
import { useState } from 'react';
import { Check, CheckCheck, Inbox, X } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { useAuth } from '../../context/AuthContext';
import { CompanyPickerState, useCompanyFromUrl } from '../../components/common/CompanyPicker';
import { useDecideRequest, useHrRequests } from '../../hooks/queries/useSelfService';
import { formatDay } from '../../utils/hrFormat';
import { Badge, Card, EmptyState, ErrorState, IconButton, PageShell, SkeletonRows, Table, Td, Th, filterSelectClass, rowClass } from '../promos/components/PromoUI';

export default function HrRequestsPage() {
  const { t, locale } = useLocale();
  const { hasPermission } = useAuth();
  const companyId = useCompanyFromUrl();
  const [status, setStatus] = useState('pending');
  const q = useHrRequests(companyId, status || undefined);
  const decide = useDecideRequest(companyId);
  const canWrite = hasPermission('Employee Management', 'write');
  if (!companyId) return <PageShell title={t('employeeRequests', 'hr')}><CompanyPickerState icon={<Inbox className="size-6" />} /></PageShell>;
  return (
    <PageShell title={t('employeeRequests', 'hr')} subtitle={t('employeeRequestsSubtitle', 'hr')}>
      <Card>
        <div className="border-b border-slate-200 p-4 dark:border-slate-800">
          <select aria-label={t('status', 'hr')} className={filterSelectClass} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="pending">{t('req_pending', 'hr')}</option>
            <option value="approved,done">{t('req_handled', 'hr')}</option>
            <option value="rejected">{t('req_rejected', 'hr')}</option>
            <option value="">{t('statusAll', 'hr')}</option>
          </select>
        </div>
        {decide.error && <p role="alert" className="px-4 pt-3 text-sm text-rose-600">{decide.error.message}</p>}
        {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : !q.isLoading && !q.data?.length ? (
          <EmptyState icon={<Inbox className="size-6" />} title={t('noRequests', 'hr')} />
        ) : (
          <Table minWidth={860}>
            <thead><tr><Th>{t('name', 'hr')}</Th><Th>{t('request', 'hr')}</Th><Th>{t('details', 'hr')}</Th><Th>{t('date', 'hr')}</Th><Th>{t('status', 'hr')}</Th><Th align="end"><span className="sr-only">{t('actions', 'hr')}</span></Th></tr></thead>
            <tbody>
              {q.isLoading ? <SkeletonRows rows={3} cols={6} /> : (q.data || []).map((r) => (
                <tr key={r._id} className={rowClass}>
                  <Td><a className="font-medium hover:text-brand-600" href={`/employees/${r.employeeId}?company=${companyId}`}>{r.employee ? (locale === 'ar' ? r.employee.fullNameAr || r.employee.fullName : r.employee.fullName) : '—'}</a></Td>
                  <Td>{r.kind === 'letter' ? t(`letter_${r.letterType}`, 'hr') : t('dataChange', 'hr')}</Td>
                  <Td className="max-w-sm text-xs">
                    {r.kind === 'data_change'
                      ? Object.entries(r.changes).map(([k, v]) => <div key={k}><span className="text-slate-500">{t(`change_${k}`, 'hr')}:</span> <span dir="auto">{v || '—'}</span></div>)
                      : r.purpose || '—'}
                  </Td>
                  <Td>{formatDay(r.createdAt, locale)}</Td>
                  <Td><Badge tone={r.status === 'pending' ? 'amber' : r.status === 'rejected' ? 'red' : 'green'}>{t(`req_${r.status}`, 'hr')}</Badge></Td>
                  <Td align="end">
                    {canWrite && r.status === 'pending' && (
                      <div className="flex justify-end gap-1">
                        {r.kind === 'data_change'
                          ? <IconButton label={t('approveApply', 'hr')} tone="success" onClick={() => decide.mutate({ id: r._id, action: 'approve' })}><Check className="size-4" /></IconButton>
                          : <IconButton label={t('markReady', 'hr')} tone="success" onClick={() => decide.mutate({ id: r._id, action: 'done' })}><CheckCheck className="size-4" /></IconButton>}
                        <IconButton label={t('reject', 'hr')} tone="danger" onClick={() => decide.mutate({ id: r._id, action: 'reject' })}><X className="size-4" /></IconButton>
                      </div>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </PageShell>
  );
}
