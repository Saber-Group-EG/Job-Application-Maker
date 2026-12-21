// Company settings > Blacklist: everyone the company won't hire again.
// New applications with the same email or phone get a "Blacklisted" flag.
import { useState } from 'react';
import { Ban, Plus, Trash2 } from 'lucide-react';
import { paths } from '../../router/Paths';
import { useLocale } from '../../context/LocaleContext';
import { useAuth } from '../../context/AuthContext';
import { useAddBlacklistEntry, useBlacklist, useDeleteBlacklistEntry } from '../../hooks/queries/useBlacklist';
import {
  Button, Card, Dialog, EmptyState, ErrorState, Field, IconButton, SkeletonRows, Table, Td, Th, inputClass, rowClass,
} from '../../pages/promos/components/PromoUI';

export default function BlacklistPanel({ companyId }: { companyId: string }) {
  const { t, locale } = useLocale();
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('Applicant Management', 'write');
  const list = useBlacklist(companyId);
  const add = useAddBlacklistEntry();
  const del = useDeleteBlacklistEntry();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', reason: '' });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));
  const fmt = (d: string) => new Date(d).toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <Card>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">{t('blPanelTitle', 'applicants')}</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t('blPanelHint', 'applicants')}</p>
        </div>
        {canWrite && (
          <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setOpen(true)}>
            {t('blAddPerson', 'applicants')}
          </Button>
        )}
      </div>
      {list.isLoading ? (
        <table className="w-full"><tbody><SkeletonRows rows={4} cols={4} /></tbody></table>
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : !list.data?.length ? (
        <EmptyState icon={<Ban className="size-5" />} title={t('blEmpty', 'applicants')} />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>{t('blName', 'applicants')}</Th>
              <Th>{t('blContact', 'applicants')}</Th>
              <Th>{t('blReason', 'applicants')}</Th>
              <Th>{t('blAddedBy', 'applicants')}</Th>
              {canWrite && <Th><span className="sr-only">{t('blRemove', 'applicants')}</span></Th>}
            </tr>
          </thead>
          <tbody>
            {list.data.map((e) => (
              <tr key={e._id} className={rowClass}>
                <Td>
                  {e.applicantId ? <a className="text-brand-600 hover:underline" href={paths.applicants.details(e.applicantId)}>{e.fullName || '—'}</a> : e.fullName || '—'}
                </Td>
                <Td><div dir="ltr" className="text-start">{e.email}</div><div dir="ltr" className="text-start text-slate-500">{e.phone}</div></Td>
                <Td className="max-w-xs whitespace-pre-wrap">{e.reason || '—'}</Td>
                <Td>{e.createdByName || '—'}<div className="text-xs text-slate-500">{fmt(e.createdAt)}</div></Td>
                {canWrite && (
                  <Td>
                    <IconButton label={t('blRemove', 'applicants')} onClick={() => del.mutate(e._id)} disabled={del.isPending}>
                      <Trash2 className="size-4" />
                    </IconButton>
                  </Td>
                )}
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={t('blAddPerson', 'applicants')}
        description={t('blAddPersonHint', 'applicants')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>{t('blCancel', 'applicants')}</Button>
            <Button
              variant="danger"
              loading={add.isPending}
              disabled={!form.email.trim() && !form.phone.trim()}
              onClick={() => add.mutate({ companyId, ...form }, { onSuccess: () => { setOpen(false); setForm({ fullName: '', email: '', phone: '', reason: '' }); } })}
            >
              {t('blAdd', 'applicants')}
            </Button>
          </>
        }
      >
        <div className="grid gap-3">
          <Field label={t('blName', 'applicants')}><input className={inputClass} value={form.fullName} onChange={set('fullName')} /></Field>
          <Field label={t('blEmail', 'applicants')}><input className={inputClass} type="email" dir="ltr" value={form.email} onChange={set('email')} /></Field>
          <Field label={t('blPhone', 'applicants')}><input className={inputClass} dir="ltr" value={form.phone} onChange={set('phone')} /></Field>
          <Field label={t('blReason', 'applicants')}><textarea className={inputClass} rows={3} maxLength={500} value={form.reason} onChange={set('reason')} /></Field>
          {add.isError && <p className="text-sm text-red-600">{(add.error as Error).message}</p>}
        </div>
      </Dialog>
    </Card>
  );
}
