// Asset dialogs shared by the register and the employee profile.
import { useState } from 'react';
import { useLocale } from '../../context/LocaleContext';
import { useEmployees } from '../../hooks/queries/useEmployees';
import { useAssets, useAssignAsset, useReturnAsset, useSaveAsset } from '../../hooks/queries/useAssetsOffboarding';
import { Button, Dialog, Field, inputClass, selectClass, textareaClass } from '../../pages/promos/components/PromoUI';
import { ASSET_TYPES, type Asset, type AssetType } from '../../types/hr';

// assignTo: from an employee's Assets tab, the new asset is handed to them at once.
export function AssetDialog({ companyId, asset, onClose, assignTo }: { companyId: string; asset: Asset | null; onClose: () => void; assignTo?: string }) {
  const { t } = useLocale();
  const save = useSaveAsset(companyId);
  const assign = useAssignAsset(companyId);
  const [f, setF] = useState({
    type: (asset?.type || 'laptop') as AssetType, name: asset?.name || '', serial: asset?.serial || '', notes: asset?.notes || '',
    status: asset?.status === 'assigned' ? 'assigned' : asset?.status || 'available',
    date: asset?.purchase.date?.slice(0, 10) || '', cost: asset?.purchase.cost != null ? String(asset.purchase.cost / 100) : '', vendor: asset?.purchase.vendor || '',
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));
  return (
    <Dialog open onClose={onClose} title={asset ? t('editAsset', 'hr') : t('addAsset', 'hr')}
      footer={<><Button onClick={onClose}>{t('cancel', 'hr')}</Button><Button variant="primary" disabled={!f.name.trim()} loading={save.isPending || assign.isPending} onClick={() => save.mutate({
        id: asset?._id,
        body: {
          type: f.type, name: f.name.trim(), serial: f.serial.trim(), notes: f.notes.trim(),
          ...(f.status !== 'assigned' ? { status: f.status as 'available' | 'repair' | 'retired' } : {}),
          purchase: { date: f.date || null, cost: f.cost === '' ? null : Number(f.cost), vendor: f.vendor.trim() },
        },
      }, {
        onSuccess: (res) => {
          const newId = (res as { data?: { _id?: string } })?.data?._id;
          if (assignTo && !asset && newId) assign.mutate({ assetId: newId, employeeId: assignTo }, { onSuccess: onClose });
          else onClose();
        },
      })}>{assignTo && !asset ? t('addAndHandOver', 'hr') : t('save', 'hr')}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        {(save.error || assign.error) && <p role="alert" className="text-sm text-rose-600 sm:col-span-2">{save.error?.message || assign.error?.message}</p>}
        <Field label={t('assetTypeLabel', 'hr')} htmlFor="as-type"><select id="as-type" className={selectClass} value={f.type} onChange={set('type')}>{ASSET_TYPES.map((x) => <option key={x} value={x}>{t(`assetType_${x}`, 'hr')}</option>)}</select></Field>
        <Field label={t('asset', 'hr')} htmlFor="as-name"><input id="as-name" className={inputClass} value={f.name} onChange={set('name')} placeholder={t('assetPlaceholder', 'hr')} /></Field>
        <Field label={t('serial', 'hr')} htmlFor="as-serial" optional><input id="as-serial" dir="ltr" className={inputClass} value={f.serial} onChange={set('serial')} /></Field>
        {f.status !== 'assigned' && (
          <Field label={t('status', 'hr')} htmlFor="as-status"><select id="as-status" className={selectClass} value={f.status} onChange={set('status')}>{(['available', 'repair', 'retired'] as const).map((x) => <option key={x} value={x}>{t(`asset_${x}`, 'hr')}</option>)}</select></Field>
        )}
        <Field label={t('purchaseDate', 'hr')} htmlFor="as-date" optional><input id="as-date" type="date" className={inputClass} value={f.date} onChange={set('date')} /></Field>
        <Field label={t('purchaseCost', 'hr')} htmlFor="as-cost" optional><input id="as-cost" type="number" min={0} step="0.01" dir="ltr" className={inputClass} value={f.cost} onChange={set('cost')} /></Field>
        <Field label={t('vendor', 'hr')} htmlFor="as-vendor" optional><input id="as-vendor" className={inputClass} value={f.vendor} onChange={set('vendor')} /></Field>
        <div className="sm:col-span-2"><Field label={t('note', 'hr')} htmlFor="as-notes" optional><textarea id="as-notes" className={textareaClass} value={f.notes} onChange={set('notes')} /></Field></div>
      </div>
    </Dialog>
  );
}

// Hand an asset over: pick the employee (from the register) or the asset (from the profile).
export function AssignDialog({ companyId, asset, employeeId, onClose }: { companyId: string; asset?: Asset; employeeId?: string; onClose: () => void }) {
  const { t, locale } = useLocale();
  const assign = useAssignAsset(companyId);
  const { data: people } = useEmployees(employeeId ? null : companyId, { limit: 200, status: 'active,on_leave' });
  const free = useAssets(asset ? null : companyId, 'available');
  const [emp, setEmp] = useState(employeeId || '');
  const [assetId, setAssetId] = useState(asset?._id || '');
  const [cond, setCond] = useState('');
  return (
    <Dialog open onClose={onClose} title={asset ? t('handOverName', 'hr', { name: asset.name }) : t('handOver', 'hr')}
      footer={<><Button onClick={onClose}>{t('cancel', 'hr')}</Button><Button variant="primary" disabled={!emp || !assetId} loading={assign.isPending} onClick={() => assign.mutate({ assetId, employeeId: emp, conditionOut: cond.trim() }, { onSuccess: onClose })}>{t('handOver', 'hr')}</Button></>}>
      <div className="space-y-4">
        {assign.error && <p role="alert" className="text-sm text-rose-600">{assign.error.message}</p>}
        {!employeeId && (
          <Field label={t('employee', 'hr')} htmlFor="ag-emp"><select id="ag-emp" className={selectClass} value={emp} onChange={(e) => setEmp(e.target.value)}><option value="">—</option>{(people?.data || []).map((p) => <option key={p._id} value={p._id}>{locale === 'ar' ? p.fullNameAr || p.fullName : p.fullName}</option>)}</select></Field>
        )}
        {!asset && (
          <Field label={t('asset', 'hr')} htmlFor="ag-asset" hint={!free.data?.length ? t('noFreeAssets', 'hr') : undefined}><select id="ag-asset" className={selectClass} value={assetId} onChange={(e) => setAssetId(e.target.value)}><option value="">—</option>{(free.data || []).map((a) => <option key={a._id} value={a._id}>{a.name}{a.serial ? ` · ${a.serial}` : ''}</option>)}</select></Field>
        )}
        <Field label={t('conditionOut', 'hr')} htmlFor="ag-cond" optional><input id="ag-cond" className={inputClass} value={cond} onChange={(e) => setCond(e.target.value)} placeholder={t('conditionPlaceholder', 'hr')} /></Field>
      </div>
    </Dialog>
  );
}

export function ReturnDialog({ companyId, asset, assignmentId, name, onClose }: { companyId: string; asset?: Asset; assignmentId?: string; name?: string; onClose: () => void }) {
  const { t } = useLocale();
  const ret = useReturnAsset(companyId);
  const [cond, setCond] = useState('');
  const [status, setStatus] = useState<'available' | 'repair'>('available');
  const id = assignmentId || asset?.holder?.assignmentId || '';
  return (
    <Dialog open onClose={onClose} size="sm" title={t('takeBackName', 'hr', { name: name || asset?.name || '' })}
      footer={<><Button onClick={onClose}>{t('cancel', 'hr')}</Button><Button variant="primary" disabled={!id} loading={ret.isPending} onClick={() => ret.mutate({ id, body: { conditionIn: cond.trim(), status } }, { onSuccess: onClose })}>{t('takeBack', 'hr')}</Button></>}>
      <div className="space-y-4">
        {ret.error && <p role="alert" className="text-sm text-rose-600">{ret.error.message}</p>}
        <Field label={t('conditionIn', 'hr')} htmlFor="rt-cond" optional><input id="rt-cond" className={inputClass} value={cond} onChange={(e) => setCond(e.target.value)} placeholder={t('conditionPlaceholder', 'hr')} /></Field>
        <Field label={t('afterReturn', 'hr')} htmlFor="rt-status"><select id="rt-status" className={selectClass} value={status} onChange={(e) => setStatus(e.target.value as 'available' | 'repair')}><option value="available">{t('asset_available', 'hr')}</option><option value="repair">{t('asset_repair', 'hr')}</option></select></Field>
      </div>
    </Dialog>
  );
}
