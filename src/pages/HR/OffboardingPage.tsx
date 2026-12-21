// HR item 11: people leaving: last working day, checklist progress and
// assets still out. Each opens the employee's Offboarding tab.
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { DoorOpen, ListChecks } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { CompanyPickerState, useCompanyFromUrl } from '../../components/common/CompanyPicker';
import { useOffboardings } from '../../hooks/queries/useAssetsOffboarding';
import OffboardingSettingsPanel from '../../components/hr/OffboardingSettings';
import { useAuth } from '../../context/AuthContext';
import { formatDay } from '../../utils/hrFormat';
import { Badge, Button, Card, Dialog, EmptyState, ErrorState, PageShell, SkeletonRows, Table, Td, Th, filterSelectClass, rowClass } from '../promos/components/PromoUI';

export default function OffboardingPage() {
  const { t, locale } = useLocale();
  const navigate = useNavigate();
  const companyId = useCompanyFromUrl();
  const [status, setStatus] = useState('open,completed');
  const q = useOffboardings(companyId, status);
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('Employee Management', 'write');
  const [managing, setManaging] = useState(false);
  if (!companyId) return <PageShell title={t('offboarding', 'hr')}><CompanyPickerState icon={<DoorOpen className="size-6" />} /></PageShell>;
  return (
    <PageShell
      title={t('offboarding', 'hr')}
      subtitle={t('offboardingSubtitle', 'hr')}
      actions={canWrite ? <Button icon={<ListChecks className="size-4" />} onClick={() => setManaging(true)}>{t('offSettings', 'hr')}</Button> : undefined}
    >
      {/* Also in Company settings > Offboarding. */}
      {managing && (
        <Dialog open onClose={() => setManaging(false)} size="lg" title={t('offSettings', 'hr')}>
          <OffboardingSettingsPanel companyId={companyId} />
        </Dialog>
      )}
      <Card>
        <div className="border-b border-slate-200 p-4 dark:border-slate-800">
          <select aria-label={t('status', 'hr')} className={filterSelectClass} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="open,completed">{t('offCurrent', 'hr')}</option>
            <option value="cancelled">{t('off_cancelled', 'hr')}</option>
          </select>
        </div>
        {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : !q.isLoading && !q.data?.length ? (
          <EmptyState icon={<DoorOpen className="size-6" />} title={t('nobodyLeaving', 'hr')} text={t('nobodyLeavingText', 'hr')} />
        ) : (
          <Table minWidth={760}>
            <thead><tr><Th>{t('name', 'hr')}</Th><Th>{t('offboardingKind', 'hr')}</Th><Th>{t('leavingReason', 'hr')}</Th><Th>{t('lastWorkingDay', 'hr')}</Th><Th>{t('checklist', 'hr')}</Th><Th>{t('status', 'hr')}</Th></tr></thead>
            <tbody>
              {q.isLoading ? <SkeletonRows rows={3} cols={6} /> : q.data!.map((c) => (
                <tr key={c._id} className={`${rowClass} cursor-pointer`} onClick={() => navigate(`/employees/${c.employeeId}?company=${companyId}&tab=offboarding`)}>
                  <Td><span className="font-medium">{c.employee ? (locale === 'ar' ? c.employee.fullNameAr || c.employee.fullName : c.employee.fullName) : '—'}</span></Td>
                  <Td>{t(`kind_${c.kind}`, 'hr')}</Td>
                  <Td>{c.leavingReason || '—'}</Td>
                  <Td>{formatDay(c.lastWorkingDay, locale)}</Td>
                  <Td><span dir="ltr">{c.done}/{c.total}</span>{(c.openAssets || 0) > 0 && <span className="ms-2"><Badge tone="red">{t('assetsOut', 'hr', { n: c.openAssets || 0 })}</Badge></span>}</Td>
                  <Td><Badge tone={c.executedAt ? 'slate' : c.status === 'completed' ? 'green' : 'amber'}>{c.executedAt ? t('employmentEnded', 'hr') : t(`off_${c.status}`, 'hr')}</Badge></Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </PageShell>
  );
}
