// Scorecard header on an interview: the job stage it is for and the
// interviewer's overall recommendation (saved on the interview).
import { useEffect, useState } from 'react';
import { Layers } from 'lucide-react';
import { useLocale } from '../../../../../../context/LocaleContext';

export type Recommendation = 'strong_yes' | 'yes' | 'no' | 'strong_no';

export const RECOMMENDATIONS: { value: Recommendation; key: string; on: string }[] = [
  { value: 'strong_yes', key: 'recStrongYes', on: 'bg-emerald-600 text-white border-emerald-600' },
  { value: 'yes', key: 'recYes', on: 'bg-emerald-50 text-emerald-700 border-emerald-300' },
  { value: 'no', key: 'recNo', on: 'bg-rose-50 text-rose-700 border-rose-300' },
  { value: 'strong_no', key: 'recStrongNo', on: 'bg-rose-600 text-white border-rose-600' },
];

export function recommendationLabel(value: string | null | undefined, t: (k: string, ns?: string) => string) {
  const r = RECOMMENDATIONS.find((x) => x.value === value);
  return r ? t(r.key, 'interview') : '';
}

export function ScorecardBar({
  stageName,
  recommendation,
  disabled,
  onChange,
}: {
  stageName?: string | null;
  recommendation?: Recommendation | null;
  disabled?: boolean;
  onChange: (next: Recommendation | null) => void;
}) {
  const { t } = useLocale();
  const [value, setValue] = useState<Recommendation | null>(recommendation ?? null);
  useEffect(() => setValue(recommendation ?? null), [recommendation]);

  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
      {stageName && (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
          <Layers className="size-3.5" />
          {t('stage', 'interview')}: {stageName}
        </span>
      )}
      <span className="text-sm font-medium text-slate-700" title={t('recHint', 'interview')}>
        {t('recommendation', 'interview')}
      </span>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t('recommendation', 'interview')}>
        {RECOMMENDATIONS.map((r) => {
          const on = value === r.value;
          return (
            <button
              key={r.value}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={disabled}
              onClick={() => {
                const next = on ? null : r.value;
                setValue(next);
                onChange(next);
              }}
              className={`rounded-full border px-3 py-1 text-xs font-semibold transition disabled:opacity-50 ${
                on ? r.on : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {t(r.key, 'interview')}
            </button>
          );
        })}
      </div>
    </div>
  );
}
