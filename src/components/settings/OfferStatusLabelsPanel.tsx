// Company settings: rename how each offer status is shown. The five statuses
// themselves (and what they do) are fixed; only the label changes.
import { useEffect, useState } from 'react';
import { Tags } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { useUpdateOfferStatusLabels } from '../../hooks/queries/useCompanies';
import type { OfferStatus } from '../../services/jobOffersService';
import { OFFER_STATUSES, OFFER_STATUS_TONE, offerStatusKey } from '../../pages/Recruiting/jobOffers/offerMeta';
import { Badge, Button } from '../ui/kit';
import { inputClass } from '../../pages/promos/components/PromoUI';

type Labels = Record<string, { en: string; ar: string }>;

export default function OfferStatusLabelsPanel({
  settingsId, labels, canEdit,
}: { settingsId: string; labels?: Partial<Record<string, { en?: string; ar?: string }>> | null; canEdit: boolean }) {
  const { t } = useLocale();
  const save = useUpdateOfferStatusLabels();
  const fromProps = (): Labels =>
    Object.fromEntries(OFFER_STATUSES.map((s) => [s, { en: labels?.[s]?.en ?? '', ar: labels?.[s]?.ar ?? '' }]));
  const [value, setValue] = useState<Labels>(fromProps);
  useEffect(() => setValue(fromProps()), [labels]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (s: OfferStatus, lang: 'en' | 'ar', v: string) => setValue((p) => ({ ...p, [s]: { ...p[s], [lang]: v } }));

  return (
    <section className="mt-6 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
      <div className="mb-1 flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
        <Tags className="size-4 text-brand-500" /> {t('statusLabels', 'jd')}
      </div>
      <p className="mb-3 text-xs text-slate-500">{t('statusLabelsHint', 'jd')}</p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-sm">
          <thead>
            <tr className="text-start text-xs text-slate-500">
              <th className="py-1 text-start font-medium">{t('standardName', 'jd')}</th>
              <th className="py-1 text-start font-medium">{t('yourName', 'jd')} ({t('english', 'jd')})</th>
              <th className="py-1 text-start font-medium">{t('yourName', 'jd')} ({t('arabic', 'jd')})</th>
            </tr>
          </thead>
          <tbody>
            {OFFER_STATUSES.map((s) => (
              <tr key={s}>
                <td className="py-1 pe-3"><Badge tone={OFFER_STATUS_TONE[s]}>{t(offerStatusKey(s), 'jobOffers')}</Badge></td>
                <td className="py-1 pe-2">
                  <input aria-label={`${s} (${t('english', 'jd')})`} dir="ltr" maxLength={40} disabled={!canEdit} className={inputClass} value={value[s]?.en ?? ''} onChange={(e) => set(s, 'en', e.target.value)} />
                </td>
                <td className="py-1">
                  <input aria-label={`${s} (${t('arabic', 'jd')})`} dir="rtl" maxLength={40} disabled={!canEdit} className={inputClass} value={value[s]?.ar ?? ''} onChange={(e) => set(s, 'ar', e.target.value)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {canEdit && (
        <div className="mt-3 flex justify-end">
          <Button variant="primary" loading={save.isPending} disabled={!settingsId}
            onClick={() => save.mutate({ settingsId, labels: Object.fromEntries(Object.entries(value).map(([k, v]) => [k, { en: v.en.trim(), ar: v.ar.trim() }])) })}>
            {t('save', 'jd')}
          </Button>
        </div>
      )}
    </section>
  );
}
