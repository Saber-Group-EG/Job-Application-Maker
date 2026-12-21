// A Job Description version, read-only: the position's facts and the JD
// blocks (same blocks the offer PDF annex prints).
import type { JobDescription } from '../../types/hr';
import { jdBlocks, jdHeader } from '../../utils/jobDescriptionDoc';

export default function JdView({ jd, lang, compact = false }: { jd: JobDescription; lang: 'en' | 'ar'; compact?: boolean }) {
  const { title, facts } = jdHeader(jd, lang);
  const blocks = jdBlocks(jd, lang);
  return (
    <div dir={lang === 'ar' ? 'rtl' : 'ltr'} className={`space-y-3 text-start ${compact ? 'text-xs' : 'text-sm'} text-slate-700 dark:text-slate-300`}>
      {(title || facts.length > 0) && (
        <div>
          {title && <div className={`${compact ? 'text-sm' : 'text-base'} font-semibold text-slate-900 dark:text-white`}>{title}</div>}
          {facts.length > 0 && <div className="text-xs text-slate-500 dark:text-slate-400">{facts.join(' · ')}</div>}
        </div>
      )}
      {blocks.map((b) => (
        <div key={b.key}>
          <div className={b.level === 3 ? 'text-xs font-medium text-slate-600 dark:text-slate-400' : 'font-semibold text-slate-800 dark:text-slate-200'}>{b.heading}</div>
          {b.paragraph && <p className="mt-0.5 whitespace-pre-wrap">{b.paragraph}</p>}
          {b.bullets && (
            <ul className="mt-0.5 list-disc space-y-0.5 ps-5">
              {b.bullets.map((line, i) => <li key={i}>{line}</li>)}
            </ul>
          )}
        </div>
      ))}
    </div>
  );
}
