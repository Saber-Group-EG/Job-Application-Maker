// The job's own details: text, type, pay, application window, and which
// standard applicant fields the form asks for.
import { CalendarRange, FileText, Languages, ListChecks, Loader2, Wallet, ExternalLink } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useLocale } from '../../../../context/LocaleContext';
import { toPlainString } from '../../../../utils/strings';
import { CURRENCIES, companyCurrency } from '../../../../utils/money';
import { companiesKeys, useCompanies } from '../../../../hooks/queries';
import { Link } from 'react-router';
import { paths } from '../../../../router/Paths';
import type { JobFieldConfig } from '../../../../types/jobPositions';
import {
  Button,
  Card,
  CardToolbar,
  Field,
  SectionTitle,
  Switch,
  ToggleChip,
  inputClass,
  selectClass,
} from '../../../../components/ui/kit';
import BilingualField from './BilingualField';
import { arabicToPrimary, primaryToArabic, remapFormTexts } from './jobFormUtils';
import { SwitchRow } from './FormBits';
import type { CompanyStatusOption, JobForm, SetJobForm } from './types';

// Turning bilingual on/off or changing the single language moves Arabic text
// between the Arabic slots and the primary slots an Arabic-only job edits in.
const setBilingual = (setForm: SetJobForm, bilingual: boolean) =>
  setForm((prev) => {
    if (prev.bilingual === bilingual) return prev;
    if (prev.language !== 'ar') return { ...prev, bilingual };
    return { ...remapFormTexts(prev, bilingual ? primaryToArabic : arabicToPrimary), bilingual };
  });

const setLanguage = (setForm: SetJobForm, language: JobForm['language']) =>
  setForm((prev) => {
    if (prev.language === language) return prev;
    // Into Arabic: pick up any Arabic text already written. Out of Arabic:
    // keep what was typed as the Arabic side so switching back restores it.
    const next = language === 'ar' ? remapFormTexts(prev, arabicToPrimary) : remapFormTexts(prev, (en) => [en, en]);
    return { ...next, language };
  });

// Countries most companies on the platform hire in; the job's saved country
// is always listed even when it isn't one of these.
const COMMON_COUNTRIES = ['EG', 'SA', 'AE', 'QA', 'KW', 'BH', 'OM', 'JO', 'LB', 'IQ', 'MA', 'TN', 'DZ', 'LY', 'SD', 'PS', 'TR', 'GB', 'US', 'DE'];

const countryOptions = (locale: string, current: string) => {
  let names: Intl.DisplayNames | null = null;
  try {
    names = new Intl.DisplayNames([locale === 'ar' ? 'ar' : 'en'], { type: 'region' });
  } catch {
    names = null;
  }
  const codes = current && !COMMON_COUNTRIES.includes(current) ? [current, ...COMMON_COUNTRIES] : COMMON_COUNTRIES;
  return [
    { code: '', name: '—' },
    ...codes.map((code) => ({ code, name: names?.of(code) || code })),
  ];
};

const set = <K extends keyof JobForm>(setForm: SetJobForm, key: K, value: JobForm[K]) =>
  setForm((prev) => ({ ...prev, [key]: value }));

function Section({ icon, title, hint, actions, children }: { icon: ReactNode; title: ReactNode; hint?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <Card>
      <CardToolbar>
        <div>
          <SectionTitle icon={icon}>{title}</SectionTitle>
          {hint && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{hint}</p>}
        </div>
        {actions}
      </CardToolbar>
      {children}
    </Card>
  );
}

export function JobDetailsCard({
  form,
  setForm,
  isEditMode,
  onTranslateAll,
  translatingAll,
}: {
  form: JobForm;
  setForm: SetJobForm;
  isEditMode: boolean;
  onTranslateAll: () => void;
  translatingAll: boolean;
}) {
  const { t, locale } = useLocale();
  return (
    <Section
      icon={<FileText className="size-4" />}
      title={t('createBasicInfo', 'jobs')}
      hint={t('createBasicInfoDesc', 'jobs')}
      actions={
        <div className="flex flex-wrap items-center gap-3">
          {form.bilingual && (
            <Button
              size="sm"
              onClick={onTranslateAll}
              loading={translatingAll}
              icon={translatingAll ? <Loader2 className="size-4 animate-spin" /> : <Languages className="size-4" />}
            >
              {t('createTranslateAll', 'jobs')}
            </Button>
          )}
          {!form.bilingual && (
            <label className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-300">
              {t('createLanguage', 'jobs')}
              <select
                value={form.language}
                onChange={(e) => setLanguage(setForm, e.target.value as JobForm['language'])}
                className={`${selectClass} !w-auto !py-1.5 text-sm`}
              >
                <option value="en">{t('createLangEnglish', 'jobs')}</option>
                <option value="ar">{t('createLangArabic', 'jobs')}</option>
              </select>
            </label>
          )}
          <label className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-300">
            <Switch checked={form.bilingual} onChange={(v) => setBilingual(setForm, v)} label={t('createBilingual', 'jobs')} />
            {t('createBilingual', 'jobs')}
          </label>
        </div>
      }
    >
      <div className="space-y-4 p-4">
        {!isEditMode && (
          <div className="max-w-sm">
            <Field label={t('createPositionCode', 'jobs')} htmlFor="cj-code" hint={t('createPositionCodeHelp', 'jobs')}>
              <input
                id="cj-code"
                required
                dir="ltr"
                value={form.jobCode}
                onChange={(e) => set(setForm, 'jobCode', e.target.value)}
                placeholder={t('createPositionCodePlaceholder', 'jobs')}
                className={`${inputClass} font-mono`}
              />
            </Field>
          </div>
        )}
        <BilingualField
          label={t('createJobTitle', 'jobs')}
          en={form.title}
          ar={form.titleAr}
          onEn={(v) => set(setForm, 'title', v)}
          onAr={(v) => set(setForm, 'titleAr', v)}
          bilingual={form.bilingual}
          required
          placeholder={t('createJobTitlePlaceholder', 'jobs')}
          placeholderAr="مثال: مطور واجهة أمامية أول"
        />
        <BilingualField
          label={t('createJobDescLabel', 'jobs')}
          en={form.description}
          ar={form.descriptionAr}
          onEn={(v) => set(setForm, 'description', v)}
          onAr={(v) => set(setForm, 'descriptionAr', v)}
          bilingual={form.bilingual}
          multiline
          rows={6}
          placeholder={t('createJobDescPlaceholder', 'jobs')}
          placeholderAr="حدد المسؤوليات والأهداف الأساسية..."
        />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label={t('createEmploymentType', 'jobs')} htmlFor="cj-employment">
            <select
              id="cj-employment"
              required
              value={form.employmentType}
              onChange={(e) => set(setForm, 'employmentType', e.target.value as JobForm['employmentType'])}
              className={selectClass}
            >
              <option value="full-time">{t('createFullTime', 'jobs')}</option>
              <option value="part-time">{t('createPartTime', 'jobs')}</option>
              <option value="contract">{t('createContract', 'jobs')}</option>
              <option value="internship">{t('createInternship', 'jobs')}</option>
            </select>
          </Field>
          <Field label={t('createWorkspacePolicy', 'jobs')} htmlFor="cj-arrangement">
            <select
              id="cj-arrangement"
              required
              value={form.workArrangement}
              onChange={(e) => set(setForm, 'workArrangement', e.target.value as JobForm['workArrangement'])}
              className={selectClass}
            >
              <option value="on-site">{t('createOnSite', 'jobs')}</option>
              <option value="remote">{t('createRemote', 'jobs')}</option>
              <option value="hybrid">{t('createHybrid', 'jobs')}</option>
            </select>
          </Field>
          <Field label={t('createLocationCity', 'jobs')} htmlFor="cj-city" hint={t('createLocationHint', 'jobs')}>
            <input
              id="cj-city"
              value={form.locationCity}
              maxLength={120}
              onChange={(e) => set(setForm, 'locationCity', e.target.value)}
              placeholder={t('createLocationCityPlaceholder', 'jobs')}
              className={inputClass}
            />
          </Field>
          <Field label={t('createLocationCountry', 'jobs')} htmlFor="cj-country">
            <select
              id="cj-country"
              value={form.locationCountry}
              onChange={(e) => set(setForm, 'locationCountry', e.target.value)}
              className={selectClass}
            >
              {countryOptions(locale, form.locationCountry).map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </div>
    </Section>
  );
}

// Opens Company settings (in a new tab, so the job form stays as it is) where
// the currency and pass mark new jobs start with are set. A save there is
// announced to this tab (lib/tabSync); coming back also reloads the companies,
// so the new default shows without a refresh.
function DefaultsLink({ companyId }: { companyId?: string }) {
  const { t } = useLocale();
  const queryClient = useQueryClient();
  const opened = useRef(false);
  useEffect(() => {
    const onReturn = () => {
      if (!opened.current || document.visibilityState !== 'visible') return;
      queryClient.invalidateQueries({ queryKey: companiesKeys.all });
    };
    window.addEventListener('focus', onReturn);
    document.addEventListener('visibilitychange', onReturn);
    return () => {
      window.removeEventListener('focus', onReturn);
      document.removeEventListener('visibilitychange', onReturn);
    };
  }, [queryClient]);
  if (!companyId) return null;
  return (
    <Link
      to={`${paths.companySettings.tab('general')}?company=${companyId}`}
      target="_blank"
      rel="noopener"
      onClick={() => (opened.current = true)}
      className="inline-flex items-center gap-1 font-medium text-brand-600 hover:text-brand-700 dark:text-brand-400"
    >
      {t('changeCompanyDefault', 'jobs')}
      <ExternalLink className="size-3" />
    </Link>
  );
}

export function CompensationCard({ form, setForm }: { form: JobForm; setForm: SetJobForm }) {
  const { t } = useLocale();
  const { data: companies = [] } = useCompanies();
  // Unpicked: the company's default currency (Company settings), else EGP.
  const currency =
    form.salaryCurrency || companyCurrency(companies.find((c) => c._id === form.companyId));
  const options = CURRENCIES.includes(currency as (typeof CURRENCIES)[number])
    ? CURRENCIES
    : [currency, ...CURRENCIES];
  return (
    <Section icon={<Wallet className="size-4" />} title={t('createCompensation', 'jobs')}>
      <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-2">
        <Field label={t('createSalaryBase', 'jobs')} htmlFor="cj-salary" hint={<DefaultsLink companyId={form.companyId} />}>
          <div className="flex gap-2" dir="ltr">
            <select
              aria-label={t('createSalaryCurrency', 'jobs')}
              value={currency}
              onChange={(e) => set(setForm, 'salaryCurrency', e.target.value)}
              className={`${selectClass} !w-24 shrink-0`}
            >
              {options.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              id="cj-salary"
              type="number"
              min="0"
              value={form.salary}
              onChange={(e) => set(setForm, 'salary', Number(e.target.value))}
              placeholder={t('createSalaryPlaceholder', 'jobs')}
              className={`${inputClass} min-w-0 flex-1 tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`}
            />
          </div>
        </Field>
        <Field label={t('createTotalVacancies', 'jobs')} htmlFor="cj-openings">
          <input
            id="cj-openings"
            type="number"
            min="1"
            dir="ltr"
            value={form.openPositions}
            onChange={(e) => set(setForm, 'openPositions', Number(e.target.value))}
            className={`${inputClass} tabular-nums`}
          />
        </Field>
        <Field
          label={t('createPassMark', 'jobs')}
          htmlFor="cj-pass-mark"
          hint={
            <>
              {t('createPassMarkHint', 'jobs')} <DefaultsLink companyId={form.companyId} />
            </>
          }
          optional
        >
          <div className="relative" dir="ltr">
            <input
              id="cj-pass-mark"
              type="number"
              min="0"
              max="100"
              value={form.interviewPassMark}
              onChange={(e) => set(setForm, 'interviewPassMark', e.target.value)}
              placeholder="70"
              className={`${inputClass} pe-8 tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`}
            />
            <span className="pointer-events-none absolute inset-y-0 end-3 flex items-center text-sm text-slate-400">%</span>
          </div>
        </Field>
        <div className="md:col-span-2">
          <SwitchRow
            label={t('createSalaryVisible', 'jobs')}
            hint={t('createSalaryVisibleHelp', 'jobs')}
            checked={form.salaryVisible}
            onChange={(v) => set(setForm, 'salaryVisible', v)}
          />
        </div>
      </div>
    </Section>
  );
}

export function ApplicationWindowCard({
  form,
  setForm,
  statuses,
}: {
  form: JobForm;
  setForm: SetJobForm;
  statuses: CompanyStatusOption[];
}) {
  const { t } = useLocale();
  const options = statuses
    .map((s) => ({ value: String(s?._id || s?.id || '').trim(), label: toPlainString(s?.name), color: s.color }))
    .filter((o) => o.value);
  const toggleStatus = (id: string) =>
    setForm((prev) => ({
      ...prev,
      allowedStatuses: prev.allowedStatuses.includes(id)
        ? prev.allowedStatuses.filter((s) => s !== id)
        : [...prev.allowedStatuses, id],
    }));
  // Opens the native date picker on click, not only on the calendar icon.
  const openPicker = (e: React.MouseEvent<HTMLInputElement>) => e.currentTarget.showPicker?.();

  return (
    <Section icon={<CalendarRange className="size-4" />} title={t('cjApplicationWindow', 'jobs')} hint={t('cjApplicationWindowHint', 'jobs')}>
      <div className="space-y-4 p-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label={t('createRegOpen', 'jobs')} htmlFor="cj-start">
            <input
              id="cj-start"
              type="date"
              required
              value={form.registrationStart}
              onChange={(e) => set(setForm, 'registrationStart', e.target.value)}
              onClick={openPicker}
              className={inputClass}
            />
          </Field>
          <Field label={t('createRegDeadline', 'jobs')} htmlFor="cj-end">
            <input
              id="cj-end"
              type="date"
              required
              value={form.registrationEnd}
              onChange={(e) => set(setForm, 'registrationEnd', e.target.value)}
              onClick={openPicker}
              className={inputClass}
            />
          </Field>
        </div>
        <SwitchRow
          label={t('createHideAfterEnd', 'jobs')}
          hint={t('createHideAfterEndHelp', 'jobs')}
          checked={form.hideAfterRegistrationEnd}
          onChange={(v) => set(setForm, 'hideAfterRegistrationEnd', v)}
        />
        <div className="space-y-2 border-t border-slate-100 pt-4 dark:border-slate-800">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">{t('createAllowedStatuses', 'jobs')}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('cjAllowedStatusesHint', 'jobs')}</p>
          {!form.companyId ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">{t('createSelectCompanyForStatuses', 'jobs')}</p>
          ) : options.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">{t('createNoStatuses', 'jobs')}</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {options.map((o) => (
                <ToggleChip key={o.value} selected={form.allowedStatuses.includes(o.value)} onClick={() => toggleStatus(o.value)}>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full" style={{ backgroundColor: o.color || '#94a3b8' }} aria-hidden="true" />
                    {o.label || o.value}
                  </span>
                </ToggleChip>
              ))}
            </div>
          )}
        </div>
      </div>
    </Section>
  );
}

const FIELD_KEYS: Array<{ key: keyof JobFieldConfig; label: string }> = [
  { key: 'fullName', label: 'createFieldFullName' },
  { key: 'email', label: 'createFieldEmail' },
  { key: 'phone', label: 'createFieldPhone' },
  { key: 'gender', label: 'createFieldGender' },
  { key: 'birthDate', label: 'createFieldBirthDate' },
  { key: 'address', label: 'createFieldAddress' },
  { key: 'profilePhoto', label: 'createFieldPhoto' },
  { key: 'cvFilePath', label: 'createFieldCv' },
  { key: 'expectedSalary', label: 'createFieldSalary' },
];

export function ApplicantFieldsCard({ form, setForm }: { form: JobForm; setForm: SetJobForm }) {
  const { t } = useLocale();
  // Hiding a field also makes it optional.
  const change = (field: keyof JobFieldConfig, prop: 'visible' | 'required', value: boolean) =>
    setForm((prev) => {
      const currentRule = prev.fieldConfig[field] ?? { visible: false, required: false };
      const nextRule = { ...currentRule, [prop]: value };
      if (prop === 'visible' && !value) nextRule.required = false;
      return { ...prev, fieldConfig: { ...prev.fieldConfig, [field]: nextRule } };
    });

  return (
    <Section icon={<ListChecks className="size-4" />} title={t('createFieldConfig', 'jobs')} hint={t('createFieldConfigDesc', 'jobs')}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[420px] text-sm">
          <thead>
            <tr className="bg-slate-50 text-xs text-slate-500 dark:bg-slate-800/50 dark:text-slate-400">
              <th scope="col" className="px-4 py-2.5 text-start font-medium">{t('cjFieldColumn', 'jobs')}</th>
              <th scope="col" className="px-4 py-2.5 text-center font-medium">{t('createVisible', 'jobs')}</th>
              <th scope="col" className="px-4 py-2.5 text-center font-medium">{t('createRequired', 'jobs')}</th>
            </tr>
          </thead>
          <tbody>
            {FIELD_KEYS.map(({ key, label }) => {
              const rule = form.fieldConfig[key];
              const name = t(label, 'jobs');
              return (
                <tr key={key} className="border-t border-slate-100 dark:border-slate-800">
                  <td className="px-4 py-2.5 text-slate-800 dark:text-slate-200">{name}</td>
                  <td className="px-4 py-2.5 text-center">
                    <span className="inline-flex">
                      <Switch checked={rule.visible} onChange={(v) => change(key, 'visible', v)} label={`${name}: ${t('createVisible', 'jobs')}`} />
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-center">
                    <span className={`inline-flex ${rule.visible ? '' : 'pointer-events-none opacity-40'}`}>
                      <Switch checked={rule.required} onChange={(v) => change(key, 'required', v)} label={`${name}: ${t('createRequired', 'jobs')}`} />
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

