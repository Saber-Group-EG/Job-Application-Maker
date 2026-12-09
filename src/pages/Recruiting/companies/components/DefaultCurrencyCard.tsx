// The company's default currency: new jobs, offers and contracts start in it.
import { useState } from 'react';
import { Banknote } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import Swal from '../../../../utils/swal';
import { useLocale } from '../../../../context/LocaleContext';
import { useCompanies } from '../../../../hooks/queries';
import { companiesService } from '../../../../services/companiesService';
import { CURRENCIES, companyCurrency } from '../../../../utils/money';
import { Card, CardToolbar, Field, SectionTitle, selectClass } from '../../../../components/ui/kit';

export default function DefaultCurrencyCard({ companyId, canEdit }: { companyId: string; canEdit: boolean }) {
  const { t } = useLocale();
  const queryClient = useQueryClient();
  const { data: companies = [] } = useCompanies();
  const company = companies.find((c) => c._id === companyId);
  const settingsId = company?.settings?._id;
  const saved = companyCurrency(company);
  const [saving, setSaving] = useState(false);
  const options = CURRENCIES.includes(saved as (typeof CURRENCIES)[number]) ? CURRENCIES : [saved, ...CURRENCIES];

  const change = async (next: string) => {
    if (!settingsId || next === saved) return;
    setSaving(true);
    try {
      await companiesService.updateCompanySettings(settingsId, { defaultCurrency: next });
      await queryClient.invalidateQueries({ queryKey: ['companies'] });
    } catch (err) {
      Swal.fire({ icon: 'error', title: t('updateFailedTitle', 'companies'), text: (err as Error)?.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardToolbar>
        <SectionTitle icon={<Banknote className="size-4" />}>{t('defaultCurrency', 'companies')}</SectionTitle>
      </CardToolbar>
      <div className="p-4">
        <Field label={t('defaultCurrency', 'companies')} htmlFor="pc-currency" hint={t('defaultCurrencyHint', 'companies')}>
          <select
            id="pc-currency"
            dir="ltr"
            value={saved}
            disabled={!canEdit || !settingsId || saving}
            onChange={(e) => change(e.target.value)}
            className={selectClass}
          >
            {options.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </Field>
      </div>
    </Card>
  );
}
