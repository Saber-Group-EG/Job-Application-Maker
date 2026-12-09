// On a hired applicant: "Convert to employee" (pre-filled from the applicant,
// offer and contract), or a link to the employee once converted. Converting
// twice is safe: the backend returns the existing employee.
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { BadgeCheck, UserPlus } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { useAuth } from '../../context/AuthContext';
import { useConversionPrefill, useConvertApplicant, useEmployeeByApplicant } from '../../hooks/queries/useEmployees';
import EmployeeFormDialog from './EmployeeFormDialog';

export default function ConvertToEmployee({ applicantId, companyId, status }: { applicantId: string; companyId: string; status?: string }) {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const navigate = useNavigate();
  const canRead = hasPermission('Employee Management', 'read');
  const canCreate = hasPermission('Employee Management', 'create');
  const [open, setOpen] = useState(false);
  const { data: existing, isLoading } = useEmployeeByApplicant(companyId, applicantId, canRead);
  const prefill = useConversionPrefill(companyId, applicantId, open);
  const convert = useConvertApplicant(companyId);
  const hired = String(status || '').toLowerCase() === 'hired';

  if (!canRead || !companyId || isLoading) return null;

  const goTo = (id: string) => navigate(`/employees/${id}?company=${companyId}`);

  if (existing) {
    return (
      <button
        type="button"
        onClick={() => goTo(existing._id)}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 transition-colors hover:bg-emerald-100 dark:bg-emerald-500/10 dark:text-emerald-300"
      >
        <BadgeCheck className="size-4" aria-hidden="true" />
        {t('viewEmployee', 'hr')}
      </button>
    );
  }
  if (!canCreate || !hired) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-brand-500 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-brand-600"
      >
        <UserPlus className="size-4" aria-hidden="true" />
        {t('convertToEmployee', 'hr')}
      </button>
      {open && prefill.isError && (
        <p role="alert" className="mt-2 text-xs text-rose-600">{prefill.error?.message}</p>
      )}
      {open && prefill.data && (
        <EmployeeFormDialog
          open
          mode="convert"
          companyId={companyId}
          initial={{ ...prefill.data, birthDate: prefill.data.birthDate ?? undefined }}
          salaryHidden={!!prefill.data.job?.salaryHidden}
          intro={t('convertIntro', 'hr')}
          onClose={() => { setOpen(false); convert.reset(); }}
          submitting={convert.isPending}
          error={convert.error?.message}
          onSubmit={(body) => convert.mutate({ ...body, applicantId }, { onSuccess: (r) => { setOpen(false); goTo(r.data._id); } })}
        />
      )}
    </>
  );
}
