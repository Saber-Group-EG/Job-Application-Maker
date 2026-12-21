// Side-panel card of the offer editor: which HR position the offer is for
// and which Job Description version goes with it. The JD is not copied into
// the offer; the offer keeps a link to the exact version.
import { useState } from 'react';
import { Briefcase, Eye, EyeOff } from 'lucide-react';
import { useLocale } from '../../../context/LocaleContext';
import { useOfferJobDescription, useOfferPositions } from '../../../hooks/queries/useJobDescriptions';
import type { OfferPosition } from '../../../services/jobOffersService';
import { formatDay } from '../../../utils/hrFormat';
import JdView from '../../jobDescriptions/JdView';
import JdPdfButton from '../../jobDescriptions/JdPdfButton';

const pick = (v: { en?: string; ar?: string } | undefined, lang: string) => (lang === 'ar' ? v?.ar || v?.en : v?.en || v?.ar) || '';

export default function OfferJdPicker({
  companyId, positionId, jobDescriptionId, locked, inputCls, docLang, onPickPosition, onUseVersion,
}: {
  companyId: string | undefined;
  positionId: string | null;
  jobDescriptionId: string | null;
  locked: boolean;
  inputCls: string;
  docLang: 'en' | 'ar';
  onPickPosition: (position: OfferPosition | null) => void;
  onUseVersion: (jdId: string) => void;
}) {
  const { t, locale } = useLocale();
  const { data: positions = [], isLoading } = useOfferPositions(companyId);
  const { data: jd } = useOfferJobDescription(jobDescriptionId);
  const [preview, setPreview] = useState(false);
  const position = positions.find((p) => p._id === positionId) ?? null;
  const current = position?.currentJd ?? null;
  const usingOlder = Boolean(jd && current && jd._id !== current._id);

  return (
    <div className="space-y-2.5" dir={locale === 'ar' ? 'rtl' : 'ltr'}>
      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400" htmlFor="offer-position">{t('offerPosition', 'jd')}</label>
      <select
        id="offer-position"
        className={inputCls}
        value={positionId ?? ''}
        disabled={locked || isLoading}
        onChange={(e) => onPickPosition(positions.find((p) => p._id === e.target.value) ?? null)}
      >
        <option value="">{t('noPositionPicked', 'jd')}</option>
        {positionId && !position && !isLoading && <option value={positionId}>{positionId}</option>}
        {positions.map((p) => (
          <option key={p._id} value={p._id}>
            {pick(p.title, locale)}{pick(p.department, locale) ? ` · ${pick(p.department, locale)}` : ''}
          </option>
        ))}
      </select>
      <p className="text-[11px] text-slate-500">{t('offerPositionHint', 'jd')}</p>
      <p className="text-[11px] text-slate-500">{t('offerPositionOptional', 'jd')}</p>

      {positionId && (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs dark:border-slate-700 dark:bg-slate-800/60">
          <div className="mb-1 flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
            <Briefcase className="size-3.5 text-brand-500" /> {t('offerJd', 'jd')}
          </div>
          {jd ? (
            <>
              <div className="text-slate-700 dark:text-slate-300">
                {t('offerJdVersion', 'jd', { n: jd.version, date: formatDay(jd.publishedAt, locale) })}
              </div>
              {usingOlder && current && (
                <div className="mt-1.5 text-amber-700 dark:text-amber-400">
                  {t('offerJdOlder', 'jd', { n: jd.version, current: current.version })}
                  {!locked && (
                    <button type="button" className="ms-1 font-semibold underline" onClick={() => onUseVersion(current._id)}>
                      {t('useCurrentVersion', 'jd', { n: current.version })}
                    </button>
                  )}
                </div>
              )}
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                <button type="button" onClick={() => setPreview((v) => !v)} className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:underline dark:text-brand-400">
                  {preview ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                  {preview ? t('hideJd', 'jd') : t('previewJd', 'jd')}
                </button>
                <JdPdfButton jd={jd} lang={docLang} variant="link" />
              </div>
              {preview && (
                <div className="mt-2 max-h-80 overflow-y-auto rounded-md border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-900">
                  <JdView jd={jd} lang={docLang} compact />
                </div>
              )}
            </>
          ) : current && !locked ? (
            <button type="button" className="font-semibold text-brand-600 underline" onClick={() => onUseVersion(current._id)}>
              {t('useCurrentVersion', 'jd', { n: current.version })}
            </button>
          ) : (
            <div className="text-slate-500">
              {t('offerJdNone', 'jd')} <span className="block">{t('manageJds', 'jd')}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
