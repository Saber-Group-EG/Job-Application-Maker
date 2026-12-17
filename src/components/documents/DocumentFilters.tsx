// Filter bar for the job offer and contract lists: job title, department,
// work/contract type, who wrote it, created dates, salary range and whether
// it has an applicant. The choices come from the API (filter-options), within
// what the user can see.
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { SlidersHorizontal, X } from 'lucide-react';
import axios from '../../config/axios';
import { useLocale } from '../../context/LocaleContext';
import { Button, inputClass, selectClass } from '../ui/kit';

export type DocumentFilterValues = {
  position?: string;
  departmentId?: string;
  type?: string;
  createdBy?: string;
  createdFrom?: string;
  createdTo?: string;
  salaryMin?: string;
  salaryMax?: string;
  linked?: '' | 'applicant' | 'none';
};

type Bilingual = { en?: string; ar?: string } | string | null | undefined;

type FilterOptions = {
  positions: { value: string; en: string; ar: string }[];
  departments: { _id: string; name: Bilingual; companyId: string }[];
  creators: { _id: string; fullName: string }[];
};

/** Only the filters that are set, ready to send as query parameters. */
export const activeDocumentFilters = (f: DocumentFilterValues): Record<string, string> =>
  Object.fromEntries(Object.entries(f).filter(([, v]) => typeof v === 'string' && v.trim() !== '')) as Record<
    string,
    string
  >;

export function DocumentFilters({
  kind,
  companyIds,
  value,
  onChange,
  typeOptions,
}: {
  kind: 'offers' | 'contracts';
  companyIds?: string[];
  value: DocumentFilterValues;
  onChange: (next: DocumentFilterValues) => void;
  typeOptions: { value: string; label: string }[];
}) {
  const { locale } = useLocale();
  const ar = locale === 'ar';
  const [more, setMore] = useState(false);
  const L = (en: string, arText: string) => (ar ? arText : en);
  const pick = (v: Bilingual) => (typeof v === 'string' ? v : (ar ? v?.ar || v?.en : v?.en || v?.ar) || '');

  const { data: options } = useQuery({
    queryKey: ['documentFilterOptions', kind, companyIds ?? null],
    queryFn: async () => {
      const res = await axios.get(`/job-${kind}/filter-options`, { params: { companyId: companyIds } });
      return res.data.data as FilterOptions;
    },
    staleTime: 5 * 60 * 1000,
  });

  const set = (key: keyof DocumentFilterValues, v: string) => onChange({ ...value, [key]: v });
  const activeCount = Object.keys(activeDocumentFilters(value)).length;
  const moreCount = ['createdBy', 'createdFrom', 'createdTo', 'salaryMin', 'salaryMax', 'linked'].filter(
    (k) => (value as Record<string, string | undefined>)[k]
  ).length;

  // Several companies can each have a "Sales" department: name the company only then.
  const departments = useMemo(() => {
    const list = options?.departments ?? [];
    const counts = new Map<string, number>();
    for (const d of list) counts.set(pick(d.name), (counts.get(pick(d.name)) ?? 0) + 1);
    return list.map((d) => ({ id: d._id, label: pick(d.name), dup: (counts.get(pick(d.name)) ?? 0) > 1 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options, locale]);

  const selectCls = `${selectClass} !py-1.5`;
  const inputCls = `${inputClass} !py-1.5`;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <select
          aria-label={L('Job title', 'المسمى الوظيفي')}
          className={selectCls}
          value={value.position ?? ''}
          onChange={(e) => set('position', e.target.value)}
        >
          <option value="">{L('All job titles', 'كل المسميات الوظيفية')}</option>
          {(options?.positions ?? []).map((p) => (
            <option key={p.value} value={p.value}>
              {(ar ? p.ar || p.en : p.en || p.ar) || p.value}
            </option>
          ))}
        </select>
        <select
          aria-label={L('Department', 'القسم')}
          className={selectCls}
          value={value.departmentId ?? ''}
          onChange={(e) => set('departmentId', e.target.value)}
        >
          <option value="">{L('All departments', 'كل الأقسام')}</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.label}
              {d.dup ? ` (${d.id.slice(-4)})` : ''}
            </option>
          ))}
        </select>
        <select
          aria-label={kind === 'offers' ? L('Work type', 'نوع العمل') : L('Contract type', 'نوع العقد')}
          className={selectCls}
          value={value.type ?? ''}
          onChange={(e) => set('type', e.target.value)}
        >
          <option value="">{kind === 'offers' ? L('All work types', 'كل أنواع العمل') : L('All contract types', 'كل أنواع العقود')}</option>
          {typeOptions.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            icon={<SlidersHorizontal className="size-4" />}
            aria-expanded={more}
            onClick={() => setMore((v) => !v)}
          >
            {L('More filters', 'فلاتر أخرى')}
            {moreCount > 0 && (
              <span className="ms-1 rounded-full bg-brand-50 px-1.5 text-xs tabular-nums text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
                {moreCount}
              </span>
            )}
          </Button>
          {activeCount > 0 && (
            <Button size="sm" icon={<X className="size-4" />} onClick={() => onChange({})}>
              {L('Clear', 'مسح')}
            </Button>
          )}
        </div>
      </div>

      {more && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <select
            aria-label={L('Created by', 'أنشأه')}
            className={selectCls}
            value={value.createdBy ?? ''}
            onChange={(e) => set('createdBy', e.target.value)}
          >
            <option value="">{L('Anyone', 'أي شخص')}</option>
            {(options?.creators ?? []).map((u) => (
              <option key={u._id} value={u._id}>
                {u.fullName}
              </option>
            ))}
          </select>
          <select
            aria-label={L('Applicant', 'المتقدم')}
            className={selectCls}
            value={value.linked ?? ''}
            onChange={(e) => set('linked', e.target.value)}
          >
            <option value="">{L('With or without an applicant', 'بمتقدم أو بدون')}</option>
            <option value="applicant">{L('Linked to an applicant', 'مرتبط بمتقدم')}</option>
            <option value="none">{L('Not an applicant (typed name)', 'ليس متقدمًا (اسم مكتوب)')}</option>
          </select>
          <div className="flex items-center gap-2">
            <label className="sr-only" htmlFor={`${kind}-from`}>{L('Created from', 'من تاريخ')}</label>
            <input
              id={`${kind}-from`}
              type="date"
              className={inputCls}
              value={value.createdFrom ?? ''}
              max={value.createdTo || undefined}
              onChange={(e) => set('createdFrom', e.target.value)}
              title={L('Created from', 'من تاريخ')}
            />
            <span className="text-xs text-slate-400">–</span>
            <label className="sr-only" htmlFor={`${kind}-to`}>{L('Created to', 'إلى تاريخ')}</label>
            <input
              id={`${kind}-to`}
              type="date"
              className={inputCls}
              value={value.createdTo ?? ''}
              min={value.createdFrom || undefined}
              onChange={(e) => set('createdTo', e.target.value)}
              title={L('Created to', 'إلى تاريخ')}
            />
          </div>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={0}
              inputMode="decimal"
              aria-label={L('Salary from', 'الراتب من')}
              placeholder={L('Salary from', 'الراتب من')}
              className={inputCls}
              value={value.salaryMin ?? ''}
              onChange={(e) => set('salaryMin', e.target.value)}
            />
            <span className="text-xs text-slate-400">–</span>
            <input
              type="number"
              min={0}
              inputMode="decimal"
              aria-label={L('Salary to', 'الراتب إلى')}
              placeholder={L('to', 'إلى')}
              className={inputCls}
              value={value.salaryMax ?? ''}
              onChange={(e) => set('salaryMax', e.target.value)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
