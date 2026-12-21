// HR item 10: the asset register. Add assets, hand them to employees and
// take them back (with condition notes). One holder at a time.
import { useState } from 'react';
import { Package, Plus } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { useAuth } from '../../context/AuthContext';
import { CompanyPickerState, useCompanyFromUrl } from '../../components/common/CompanyPicker';
import { AssetDialog, AssignDialog, ReturnDialog } from '../../components/hr/AssetBits';
import { useAssets } from '../../hooks/queries/useAssetsOffboarding';
import { formatDay } from '../../utils/hrFormat';
import { Badge, Button, Card, EmptyState, ErrorState, PageShell, SearchInput, SkeletonRows, Table, Td, Th, filterSelectClass, rowClass, type BadgeTone } from '../promos/components/PromoUI';
import type { Asset } from '../../types/hr';

const TONE: Record<Asset['status'], BadgeTone> = { available: 'green', assigned: 'blue', repair: 'amber', retired: 'slate' };

export default function AssetsPage() {
  const { t, locale } = useLocale();
  const { hasPermission } = useAuth();
  const companyId = useCompanyFromUrl();
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const q = useAssets(companyId, status || undefined);
  const [editing, setEditing] = useState<Asset | 'new' | null>(null);
  const [assigning, setAssigning] = useState<Asset | null>(null);
  const [returning, setReturning] = useState<Asset | null>(null);
  const canWrite = hasPermission('Employee Management', 'write');
  if (!companyId) return <PageShell title={t('assets', 'hr')}><CompanyPickerState icon={<Package className="size-6" />} /></PageShell>;
  const s = search.trim().toLowerCase();
  const rows = (q.data || []).filter((a) => !s || `${a.name} ${a.serial} ${a.holder?.fullName || ''} ${a.holder?.fullNameAr || ''}`.toLowerCase().includes(s));
  return (
    <PageShell title={t('assets', 'hr')} subtitle={t('assetsSubtitle', 'hr')} actions={canWrite && <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>{t('addAsset', 'hr')}</Button>}>
      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 p-4 dark:border-slate-800">
          <SearchInput value={search} onChange={setSearch} placeholder={t('searchAssets', 'hr')} className="w-72" />
          <select aria-label={t('status', 'hr')} className={filterSelectClass} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">{t('statusAll', 'hr')}</option>
            {(['available', 'assigned', 'repair', 'retired'] as const).map((x) => <option key={x} value={x}>{t(`asset_${x}`, 'hr')}</option>)}
          </select>
        </div>
        {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : !q.isLoading && !rows.length ? (
          <EmptyState icon={<Package className="size-6" />} title={t('noAssets', 'hr')} text={t('noAssetsText', 'hr')} />
        ) : (
          <Table minWidth={860}>
            <thead><tr><Th>{t('asset', 'hr')}</Th><Th>{t('serial', 'hr')}</Th><Th>{t('status', 'hr')}</Th><Th>{t('holder', 'hr')}</Th><Th align="end"><span className="sr-only">{t('actions', 'hr')}</span></Th></tr></thead>
            <tbody>
              {q.isLoading ? <SkeletonRows rows={4} cols={5} /> : rows.map((a) => (
                <tr key={a._id} className={rowClass}>
                  <Td><span className="font-medium">{a.name}</span><div className="text-xs text-slate-500">{t(`assetType_${a.type}`, 'hr')}</div></Td>
                  <Td><span dir="ltr" className="font-mono text-xs">{a.serial || '—'}</span></Td>
                  <Td><Badge tone={TONE[a.status]}>{t(`asset_${a.status}`, 'hr')}</Badge></Td>
                  <Td>
                    {a.holder ? (
                      <a className="hover:text-brand-600" href={`/employees/${a.holder.employeeId}?company=${companyId}&tab=assets`}>
                        {locale === 'ar' ? a.holder.fullNameAr || a.holder.fullName : a.holder.fullName}
                        <div className="text-xs text-slate-500">{t('sinceDate', 'hr', { date: formatDay(a.holder.since, locale) })}</div>
                      </a>
                    ) : '—'}
                  </Td>
                  <Td align="end">
                    {canWrite && (
                      <div className="flex justify-end gap-2">
                        {a.status === 'available' && <Button size="sm" variant="primary" onClick={() => setAssigning(a)}>{t('handOver', 'hr')}</Button>}
                        {a.status === 'assigned' && <Button size="sm" onClick={() => setReturning(a)}>{t('takeBack', 'hr')}</Button>}
                        <Button size="sm" variant="ghost" onClick={() => setEditing(a)}>{t('edit', 'hr')}</Button>
                      </div>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      {editing && <AssetDialog companyId={companyId} asset={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {assigning && <AssignDialog companyId={companyId} asset={assigning} onClose={() => setAssigning(null)} />}
      {returning && <ReturnDialog companyId={companyId} asset={returning} onClose={() => setReturning(null)} />}
    </PageShell>
  );
}
