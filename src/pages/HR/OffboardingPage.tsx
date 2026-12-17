// HR item 11: people leaving: last working day, checklist progress and
// assets still out. Each opens the employee's Offboarding tab.
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { DoorOpen, ListChecks, Plus, X } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { CompanyPickerState, useCompanyFromUrl } from '../../components/common/CompanyPicker';
import { useLeavingReasons, useOffboardings, useSaveLeavingReasons } from '../../hooks/queries/useAssetsOffboarding';
import { useAuth } from '../../context/AuthContext';
import { formatDay } from '../../utils/hrFormat';
import { Badge, Button, Card, Dialog, EmptyState, ErrorState, Field, IconButton, PageShell, SkeletonRows, Table, Td, Th, filterSelectClass, inputClass, rowClass } from '../promos/components/PromoUI';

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
      actions={canWrite ? <Button icon={<ListChecks className="size-4" />} onClick={() => setManaging(true)}>{t('leavingReasons', 'hr')}</Button> : undefined}
    >
      {managing && <LeavingReasonsDialog companyId={companyId} onClose={() => setManaging(false)} />}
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

// The company's list of leaving reasons (like rejection reasons): HR picks
// one when someone leaves. Removing one keeps it on the cases that have it.
function LeavingReasonsDialog({ companyId, onClose }: { companyId: string; onClose: () => void }) {
  const { t } = useLocale();
  const q = useLeavingReasons(companyId);
  const save = useSaveLeavingReasons(companyId);
  const [list, setList] = useState<string[] | null>(null);
  const [draft, setDraft] = useState('');
  const items = list ?? q.data ?? [];
  const add = () => {
    const v = draft.trim();
    if (!v || items.includes(v)) return;
    setList([...items, v]);
    setDraft('');
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title={t('leavingReasons', 'hr')}
      description={t('leavingReasonsHint', 'hr')}
      footer={<><Button onClick={onClose}>{t('cancel', 'hr')}</Button><Button variant="primary" disabled={!list} loading={save.isPending} onClick={() => save.mutate(items, { onSuccess: onClose })}>{t('save', 'hr')}</Button></>}
    >
      {save.error && <p role="alert" className="mb-3 text-sm text-rose-600">{save.error.message}</p>}
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : (
        <ul className="mb-4 divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
          {items.map((r) => (
            <li key={r} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
              <span>{r}</span>
              <IconButton label={t('delete', 'hr')} tone="danger" onClick={() => setList(items.filter((x) => x !== r))}><X className="size-4" /></IconButton>
            </li>
          ))}
          {!items.length && <li className="px-3 py-2 text-sm text-slate-500">{t('noLeavingReasons', 'hr')}</li>}
        </ul>
      )}
      <div className="flex items-end gap-2">
        <div className="flex-1">
          <Field label={t('addLeavingReason', 'hr')} htmlFor="lr-new">
            <input id="lr-new" className={inputClass} value={draft} maxLength={200} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
          </Field>
        </div>
        <Button icon={<Plus className="size-4" />} disabled={!draft.trim()} onClick={add}>{t('add', 'hr')}</Button>
      </div>
    </Dialog>
  );
}
