// Add an employee, convert a hired applicant (pre-filled), or edit personal
// details. Arabic-first, RTL-safe (logical properties only). National ID,
// bank account and salary fields show only to users who may set them.
import { useState, type ReactNode } from 'react';
import { useLocale } from '../../context/LocaleContext';
import { useAuth } from '../../context/AuthContext';
import { useDepartments } from '../../hooks/queries/useDepartments';
import { useEmployees } from '../../hooks/queries/useEmployees';
import { usePositions } from '../../hooks/queries/useOrgStructure';
import { NoPositionsHint } from './NoPositionsHint';
import { positionLabel } from '../../utils/hrFormat';
import { Button, Dialog, Field, inputClass, selectClass } from '../../pages/promos/components/PromoUI';
import { EMPLOYMENT_TYPES, type EmployeeInput, type EmploymentType, type JobInput } from '../../types/hr';

export type EmployeeFormMode = 'create' | 'convert' | 'edit';

type FormState = {
  fullName: string;
  fullNameAr: string;
  email: string;
  phone: string;
  gender: '' | 'male' | 'female';
  birthDate: string;
  nationality: string;
  address: string;
  nationalId: string;
  emergencyName: string;
  emergencyRelation: string;
  emergencyPhone: string;
  bankName: string;
  bankAccountName: string;
  bankAccount: string;
  hireDate: string;
  probationEndDate: string;
  jobTitle: string;
  departmentId: string;
  positionId: string;
  managerId: string;
  employmentType: string;
  salary: string;
  currency: string;
  workLocation: string;
};

export type EmployeeFormInitial = Partial<EmployeeInput> & { hireDate?: string; probationEndDate?: string | null; job?: JobInput };

const dayOnly = (v?: string | null) => (v ? String(v).slice(0, 10) : '');

const toState = (i: EmployeeFormInitial = {}): FormState => ({
  fullName: i.fullName || '',
  fullNameAr: i.fullNameAr || '',
  email: i.email || '',
  phone: i.phone || '',
  gender: (i.gender as FormState['gender']) || '',
  birthDate: dayOnly(i.birthDate),
  nationality: i.nationality || '',
  address: i.address || '',
  nationalId: '',
  emergencyName: i.emergencyContact?.name || '',
  emergencyRelation: i.emergencyContact?.relation || '',
  emergencyPhone: i.emergencyContact?.phone || '',
  bankName: i.bank?.bankName || '',
  bankAccountName: i.bank?.accountName || '',
  bankAccount: '',
  hireDate: dayOnly(i.hireDate) || new Date().toISOString().slice(0, 10),
  probationEndDate: dayOnly(i.probationEndDate),
  jobTitle: i.job?.jobTitle || '',
  departmentId: i.job?.departmentId || '',
  positionId: i.job?.positionId || '',
  managerId: i.job?.managerId || '',
  employmentType: i.job?.employmentType || 'full_time',
  salary: i.job?.salary != null ? String(i.job.salary) : '',
  currency: i.job?.currency || 'EGP',
  workLocation: i.job?.workLocation || '',
});

export default function EmployeeFormDialog({
  open,
  onClose,
  mode,
  companyId,
  initial,
  salaryHidden,
  submitting,
  error,
  onSubmit,
  intro,
}: {
  open: boolean;
  onClose: () => void;
  mode: EmployeeFormMode;
  companyId: string;
  initial?: EmployeeFormInitial;
  /** Salary exists (e.g. on the contract) but this user can't see it. */
  salaryHidden?: boolean;
  submitting?: boolean;
  error?: string | null;
  onSubmit: (body: EmployeeInput) => void;
  intro?: ReactNode;
}) {
  const { t, locale } = useLocale();
  const { hasPermission } = useAuth();
  const canSensitive = hasPermission('Employee Sensitive Data', 'write');
  const [f, setF] = useState<FormState>(() => toState(initial));
  const [touched, setTouched] = useState(false);
  const { data: departments = [] } = useDepartments(companyId, { enabled: open && mode !== 'edit' });
  const { data: positions = [], isLoading: positionsLoading } = usePositions(companyId, open && mode !== 'edit');
  const { data: managers } = useEmployees(open && mode !== 'edit' ? companyId : null, { limit: 200, status: 'active,on_leave' });

  const set = (k: keyof FormState) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));
  const nameError = touched && f.fullName.trim().length < 2;

  const submit = () => {
    setTouched(true);
    if (f.fullName.trim().length < 2) return;
    const body: EmployeeInput = {
      fullName: f.fullName.trim(),
      fullNameAr: f.fullNameAr.trim(),
      email: f.email.trim(),
      phone: f.phone.trim(),
      gender: f.gender || null,
      birthDate: f.birthDate || null,
      nationality: f.nationality.trim(),
      address: f.address.trim(),
      emergencyContact: { name: f.emergencyName.trim(), relation: f.emergencyRelation.trim(), phone: f.emergencyPhone.trim() },
      bank: { bankName: f.bankName.trim(), accountName: f.bankAccountName.trim() },
    };
    if (canSensitive && f.nationalId.trim()) body.nationalId = f.nationalId.trim();
    if (canSensitive && f.bankAccount.trim()) body.bank = { ...body.bank, account: f.bankAccount.trim() };
    if (mode !== 'edit') {
      body.hireDate = f.hireDate;
      body.probationEndDate = f.probationEndDate || null;
      const job: JobInput = {
        jobTitle: f.jobTitle.trim(),
        departmentId: f.departmentId || null,
        positionId: f.positionId || null,
        managerId: f.managerId || null,
        employmentType: (f.employmentType || null) as EmploymentType | null,
        currency: f.currency.trim().toUpperCase() || 'EGP',
        workLocation: f.workLocation.trim(),
      };
      // An empty salary on conversion keeps the contract/offer salary.
      if (canSensitive && f.salary.trim() !== '') job.salary = Number(f.salary);
      body.job = job;
    }
    onSubmit(body);
  };

  const title = mode === 'create' ? t('addEmployee', 'hr') : mode === 'convert' ? t('convertTitle', 'hr') : t('editPersonal', 'hr');
  const depName = (d: { name?: { en?: string; ar?: string } }) => (locale === 'ar' ? d.name?.ar || d.name?.en : d.name?.en || d.name?.ar) || '';

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      title={title}
      description={intro}
      footer={
        <>
          <Button onClick={onClose}>{t('cancel', 'hr')}</Button>
          <Button variant="primary" loading={submitting} onClick={submit}>
            {mode === 'convert' ? t('convertConfirm', 'hr') : t('save', 'hr')}
          </Button>
        </>
      }
    >
      <div className="space-y-6">
        {error && (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            {error}
          </p>
        )}

        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">{t('personal', 'hr')}</legend>
          <Field label={t('fullName', 'hr')} htmlFor="emp-name">
            <input id="emp-name" className={inputClass} value={f.fullName} onChange={set('fullName')} aria-invalid={nameError || undefined} />
            {nameError && <p className="text-xs text-rose-600">{t('nameRequired', 'hr')}</p>}
          </Field>
          <Field label={t('fullNameAr', 'hr')} htmlFor="emp-name-ar" optional>
            <input id="emp-name-ar" dir="rtl" className={inputClass} value={f.fullNameAr} onChange={set('fullNameAr')} />
          </Field>
          <Field label={t('email', 'hr')} htmlFor="emp-email" optional>
            <input id="emp-email" type="email" dir="ltr" className={inputClass} value={f.email} onChange={set('email')} />
          </Field>
          <Field label={t('phone', 'hr')} htmlFor="emp-phone" optional>
            <input id="emp-phone" type="tel" dir="ltr" className={inputClass} value={f.phone} onChange={set('phone')} />
          </Field>
          <Field label={t('gender', 'hr')} htmlFor="emp-gender" optional>
            <select id="emp-gender" className={selectClass} value={f.gender} onChange={set('gender')}>
              <option value="">—</option>
              <option value="male">{t('male', 'hr')}</option>
              <option value="female">{t('female', 'hr')}</option>
            </select>
          </Field>
          <Field label={t('birthDate', 'hr')} htmlFor="emp-birth" optional>
            <input id="emp-birth" type="date" className={inputClass} value={f.birthDate} onChange={set('birthDate')} />
          </Field>
          <Field label={t('nationality', 'hr')} htmlFor="emp-nat" optional>
            <input id="emp-nat" className={inputClass} value={f.nationality} onChange={set('nationality')} />
          </Field>
          {canSensitive && (
            <Field label={t('nationalId', 'hr')} htmlFor="emp-nid" optional hint={mode === 'edit' ? t('leaveBlankKeep', 'hr') : undefined}>
              <input id="emp-nid" dir="ltr" inputMode="numeric" autoComplete="off" className={inputClass} value={f.nationalId} onChange={set('nationalId')} />
            </Field>
          )}
          <div className="sm:col-span-2">
            <Field label={t('address', 'hr')} htmlFor="emp-address" optional>
              <input id="emp-address" className={inputClass} value={f.address} onChange={set('address')} />
            </Field>
          </div>
        </fieldset>

        {mode !== 'edit' && (
          <fieldset className="grid gap-4 sm:grid-cols-2">
            <legend className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">{t('job', 'hr')}</legend>
            <Field label={t('hireDate', 'hr')} htmlFor="emp-hire">
              <input id="emp-hire" type="date" className={inputClass} value={f.hireDate} onChange={set('hireDate')} />
            </Field>
            <Field label={t('probationEndDate', 'hr')} htmlFor="emp-prob" hint={t('probationEndDateHint', 'hr')} optional>
              <input id="emp-prob" type="date" min={f.hireDate} className={inputClass} value={f.probationEndDate} onChange={set('probationEndDate')} />
            </Field>
            <Field label={t('jobTitle', 'hr')} htmlFor="emp-title" optional>
              <input id="emp-title" className={inputClass} value={f.jobTitle} onChange={set('jobTitle')} />
            </Field>
            <Field label={t('department', 'hr')} htmlFor="emp-dep" optional>
              <select id="emp-dep" className={selectClass} value={f.departmentId} onChange={set('departmentId')}>
                <option value="">—</option>
                {(departments as Array<{ _id: string; name?: { en?: string; ar?: string } }>).map((d) => (
                  <option key={d._id} value={d._id}>{depName(d)}</option>
                ))}
              </select>
            </Field>
            <Field label={t('position', 'hr')} htmlFor="emp-pos" optional>
              <select
                id="emp-pos"
                className={selectClass}
                value={f.positionId}
                onChange={(e) => {
                  const pos = positions.find((p) => p._id === e.target.value);
                  setF((s) => ({
                    ...s,
                    positionId: e.target.value,
                    departmentId: s.departmentId || pos?.departmentId || '',
                    jobTitle: s.jobTitle || (pos ? positionLabel(pos, locale) : ''),
                  }));
                }}
              >
                <option value="">—</option>
                {positions
                  .filter((p) => !f.departmentId || !p.departmentId || p.departmentId === f.departmentId)
                  .map((p) => (
                    <option key={p._id} value={p._id}>
                      {positionLabel(p, locale)}{p.vacancies > 0 ? ` · ${t('vacanciesCount', 'hr', { count: p.vacancies })}` : ''}
                    </option>
                  ))}
              </select>
              {!positionsLoading && positions.length === 0 && <NoPositionsHint companyId={companyId} />}
            </Field>
            <Field label={t('manager', 'hr')} htmlFor="emp-mgr" optional>
              <select id="emp-mgr" className={selectClass} value={f.managerId} onChange={set('managerId')}>
                <option value="">—</option>
                {(managers?.data || []).map((m) => (
                  <option key={m._id} value={m._id}>{locale === 'ar' ? m.fullNameAr || m.fullName : m.fullName}</option>
                ))}
              </select>
            </Field>
            <Field label={t('employmentType', 'hr')} htmlFor="emp-type">
              <select id="emp-type" className={selectClass} value={f.employmentType} onChange={set('employmentType')}>
                {EMPLOYMENT_TYPES.map((v) => (
                  <option key={v} value={v}>{t(`type_${v}`, 'hr')}</option>
                ))}
              </select>
            </Field>
            <Field label={t('workLocation', 'hr')} htmlFor="emp-loc" optional>
              <input id="emp-loc" className={inputClass} value={f.workLocation} onChange={set('workLocation')} />
            </Field>
            {canSensitive ? (
              <Field label={t('salaryMonthly', 'hr')} htmlFor="emp-salary" optional hint={mode === 'convert' ? t('salaryFromContract', 'hr') : undefined}>
                <div className="flex gap-2">
                  <input id="emp-salary" type="number" min={0} step="0.01" dir="ltr" className={inputClass} value={f.salary} onChange={set('salary')} />
                  <input aria-label={t('currency', 'hr')} dir="ltr" maxLength={3} className={`${inputClass} !w-24 uppercase`} value={f.currency} onChange={set('currency')} />
                </div>
              </Field>
            ) : (
              salaryHidden && <p className="text-xs text-slate-500 sm:col-span-2">{t('salaryCarriedHidden', 'hr')}</p>
            )}
          </fieldset>
        )}

        <fieldset className="grid gap-4 sm:grid-cols-3">
          <legend className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">{t('emergencyContact', 'hr')}</legend>
          <Field label={t('contactName', 'hr')} htmlFor="emp-em-name" optional>
            <input id="emp-em-name" className={inputClass} value={f.emergencyName} onChange={set('emergencyName')} />
          </Field>
          <Field label={t('relation', 'hr')} htmlFor="emp-em-rel" optional>
            <input id="emp-em-rel" className={inputClass} value={f.emergencyRelation} onChange={set('emergencyRelation')} />
          </Field>
          <Field label={t('phone', 'hr')} htmlFor="emp-em-phone" optional>
            <input id="emp-em-phone" type="tel" dir="ltr" className={inputClass} value={f.emergencyPhone} onChange={set('emergencyPhone')} />
          </Field>
        </fieldset>

        <fieldset className="grid gap-4 sm:grid-cols-3">
          <legend className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">{t('bank', 'hr')}</legend>
          <Field label={t('bankName', 'hr')} htmlFor="emp-bank" optional>
            <input id="emp-bank" className={inputClass} value={f.bankName} onChange={set('bankName')} />
          </Field>
          <Field label={t('accountName', 'hr')} htmlFor="emp-bank-name" optional>
            <input id="emp-bank-name" className={inputClass} value={f.bankAccountName} onChange={set('bankAccountName')} />
          </Field>
          {canSensitive && (
            <Field label={t('accountNumber', 'hr')} htmlFor="emp-bank-acct" optional hint={mode === 'edit' ? t('leaveBlankKeep', 'hr') : undefined}>
              <input id="emp-bank-acct" dir="ltr" autoComplete="off" className={inputClass} value={f.bankAccount} onChange={set('bankAccount')} />
            </Field>
          )}
        </fieldset>
      </div>
    </Dialog>
  );
}
