// What a company's new jobs, offers and contracts start with: the currency
// and the interview pass mark. Each job can still change them.
import { useEffect, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { broadcastInvalidate } from '../../../../lib/tabSync';
import Swal from '../../../../utils/swal';
import { useLocale } from '../../../../context/LocaleContext';
import { useCompanies } from '../../../../hooks/queries';
import { companiesService } from '../../../../services/companiesService';
import { CURRENCIES, companyCurrency } from '../../../../utils/money';
import { Card, CardToolbar, Field, SectionTitle, inputClass, selectClass } from '../../../../components/ui/kit';

/** The pass mark (0–100) a company's new jobs start with, or null for none. */
export function companyPassMark(company: unknown): number | null {
  const v = (company as { settings?: { defaultInterviewPassMark?: number | null } } | null | undefined)?.settings
    ?.defaultInterviewPassMark;
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

export default function CompanyDefaultsCard({ companyId, canEdit }: { companyId: string; canEdit: boolean }) {
  const { t } = useLocale();
  const queryClient = useQueryClient();
  const { data: companies = [] } = useCompanies();
  const company = companies.find((c) => c._id === companyId);
  const settingsId = company?.settings?._id;
  const savedCurrency = companyCurrency(company);
  const savedPassMark = companyPassMark(company);
  const [passMark, setPassMark] = useState(savedPassMark === null ? '' : String(savedPassMark));
  const [saving, setSaving] = useState(false);
  const options = CURRENCIES.includes(savedCurrency as (typeof CURRENCIES)[number])
    ? CURRENCIES
    : [savedCurrency, ...CURRENCIES];

  useEffect(() => {
    setPassMark(savedPassMark === null ? '' : String(savedPassMark));
  }, [savedPassMark, companyId]);

  const save = async (patch: { defaultCurrency?: string; defaultInterviewPassMark?: number | null }) => {
    if (!settingsId) return;
    setSaving(true);
    try {
      await companiesService.updateCompanySettings(settingsId, patch);
      await queryClient.invalidateQueries({ queryKey: ['companies'] });
      // A job form open in another tab (the "change company default" link) picks it up.
      broadcastInvalidate([['companies']]);
    } catch (err) {
      Swal.fire({ icon: 'error', title: t('updateFailedTitle', 'companies'), text: (err as Error)?.message });
      setPassMark(savedPassMark === null ? '' : String(savedPassMark));
    } finally {
      setSaving(false);
    }
  };

  const savePassMark = () => {
    const raw = passMark.trim();
    const next = raw === '' ? null : Math.min(100, Math.max(0, Math.round(Number(raw))));
    if (next !== null && !Number.isFinite(next)) return setPassMark(savedPassMark === null ? '' : String(savedPassMark));
    setPassMark(next === null ? '' : String(next));
    if (next !== savedPassMark) save({ defaultInterviewPassMark: next });
  };

  const disabled = !canEdit || !settingsId || saving;

  return (
    <Card>
      <CardToolbar>
        <div className="min-w-0">
          <SectionTitle icon={<SlidersHorizontal className="size-4" />}>{t('defaultsTitle', 'companies')}</SectionTitle>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{t('defaultsDescription', 'companies')}</p>
        </div>
      </CardToolbar>
      <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-2">
        <Field label={t('defaultCurrency', 'companies')} htmlFor="cs-currency" hint={t('defaultCurrencyHint', 'companies')}>
          <select
            id="cs-currency"
            dir="ltr"
            value={savedCurrency}
            disabled={disabled}
            onChange={(e) => e.target.value !== savedCurrency && save({ defaultCurrency: e.target.value })}
            className={selectClass}
          >
            {options.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('defaultPassMark', 'companies')} htmlFor="cs-pass-mark" hint={t('defaultPassMarkHint', 'companies')} optional>
          <div className="relative" dir="ltr">
            <input
              id="cs-pass-mark"
              type="number"
              min="0"
              max="100"
              value={passMark}
              disabled={disabled}
              onChange={(e) => setPassMark(e.target.value)}
              onBlur={savePassMark}
              onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
              placeholder="70"
              className={`${inputClass} pe-8 tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`}
            />
            <span className="pointer-events-none absolute inset-y-0 end-3 flex items-center text-sm text-slate-400">%</span>
          </div>
        </Field>
      </div>
    </Card>
  );
}
