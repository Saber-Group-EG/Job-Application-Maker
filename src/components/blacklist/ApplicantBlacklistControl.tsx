// Applicant page: shows the blacklist flag, and lets users with write access
// add or remove this person (matched by email or phone on later applications).
import { useState } from 'react';
import { Ban } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { useAuth } from '../../context/AuthContext';
import { useApplicantBlacklist, useSetApplicantBlacklist } from '../../hooks/queries/useBlacklist';
import { Button, Dialog, Field, inputClass } from '../../pages/promos/components/PromoUI';

export default function ApplicantBlacklistControl({ applicantId }: { applicantId: string }) {
  const { t, locale } = useLocale();
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('Applicant Management', 'write');
  const { data } = useApplicantBlacklist(applicantId);
  const setBl = useSetApplicantBlacklist(applicantId);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const entry = data?.blacklisted;

  if (!applicantId) return null;
  if (entry) {
    const date = new Date(entry.at).toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    return (
      <div className="mt-3 w-full rounded-lg border border-slate-300 bg-slate-900 px-3 py-2 text-start text-xs text-white dark:bg-slate-100 dark:text-slate-900">
        <div className="flex items-center gap-1.5 font-semibold">
          <Ban className="size-4" aria-hidden="true" />
          {t('blOnBlacklist', 'applicants')}
        </div>
        <p className="mt-1 opacity-90">{entry.reason || t('blNoReason', 'applicants')}</p>
        <p className="mt-0.5 opacity-70">{t('blAddedOn', 'applicants', { date })}</p>
        {canWrite && (
          <button
            type="button"
            className="mt-1.5 underline underline-offset-2 disabled:opacity-60"
            disabled={setBl.isPending}
            onClick={() => setBl.mutate({ on: false })}
          >
            {setBl.isPending ? t('blSaving', 'applicants') : t('blRemove', 'applicants')}
          </button>
        )}
      </div>
    );
  }
  if (!canWrite) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-2 inline-flex items-center gap-1 text-xs text-slate-500 hover:text-red-600 dark:text-slate-400"
      >
        <Ban className="size-3.5" aria-hidden="true" />
        {t('blAdd', 'applicants')}
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={t('blAddTitle', 'applicants')}
        description={t('blAddHint', 'applicants')}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>{t('blCancel', 'applicants')}</Button>
            <Button
              variant="danger"
              loading={setBl.isPending}
              onClick={() => setBl.mutate({ on: true, reason }, { onSuccess: () => { setOpen(false); setReason(''); } })}
            >
              {t('blAdd', 'applicants')}
            </Button>
          </>
        }
      >
        <Field label={t('blReason', 'applicants')}>
          <textarea className={inputClass} rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        {setBl.isError && <p className="mt-2 text-sm text-red-600">{(setBl.error as Error).message}</p>}
      </Dialog>
    </>
  );
}
