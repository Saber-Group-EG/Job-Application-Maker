// A Job Description version on its own as an A4 PDF: downloaded from the
// JD screens, or attached to the offer email. Same look as the offer letter
// (company header, accent rule) and the same blocks as the offer's JD annex.
import type { JobDescription } from '../types/hr';
import type { DocLang } from './documentLabels';
import { jdAnnexPdfHtml, jdHeader } from './jobDescriptionDoc';
import { downloadLetterPdf, letterPdfAttachment } from './letterPdf';
import { LETTER, letterLogoUrl, type LetterLabels } from './offerLetter';

export interface JdPdfCompany {
  name?: string | { en?: string; ar?: string } | null;
  logoPath?: string | null;
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const companyName = (c: JdPdfCompany | null | undefined, lang: DocLang) => {
  const n = c?.name;
  if (!n) return '';
  if (typeof n === 'string') return n;
  return (lang === 'ar' ? n.ar || n.en : n.en || n.ar) || '';
};

export const jdPdfHtml = (
  jd: JobDescription,
  lang: DocLang,
  { company, labels }: { company?: JdPdfCompany | null; labels?: LetterLabels | null } = {}
): string => {
  const isRTL = lang === 'ar';
  const name = companyName(company, lang);
  const logo = letterLogoUrl(company?.logoPath ?? undefined);
  const { title } = jdHeader(jd, lang, labels);
  const header =
    name || logo
      ? `<div style="display: flex; align-items: center; gap: 12px;">
            ${logo ? `<img src="${esc(logo)}" crossorigin="anonymous" alt="" style="height: 44px; width: auto; object-fit: contain;" />` : ''}
            <div style="font-size: 13pt; font-weight: 700; color: ${LETTER.accent};">${esc(name)}</div>
        </div>
        <div style="border-bottom: 2px solid ${LETTER.accent}; margin: 14px 0 12px;"></div>`
      : '';
  return `<!DOCTYPE html>
<html dir="${isRTL ? 'rtl' : 'ltr'}" lang="${lang}">
<head>
    <meta charset="UTF-8">
    <title>${esc(title || 'Job Description')}</title>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { background: white; }
        .pdf-container {
            max-width: 210mm;
            margin: 0 auto;
            background: white;
            padding: ${LETTER.padding};
            direction: ${isRTL ? 'rtl' : 'ltr'};
            text-align: start;
            font-family: ${isRTL ? LETTER.fontAr : LETTER.font};
            font-size: 10pt;
            line-height: 1.6;
            color: ${LETTER.text};
        }
    </style>
</head>
<body>
    <div class="pdf-container">
        ${header}
        ${jdAnnexPdfHtml(jd, lang, labels, { accent: LETTER.accent, muted: LETTER.muted }, false)}
    </div>
</body>
</html>`;
};

/** "job_description_sales_manager_v3.pdf" (an Arabic title falls back to the English one). */
export const jdPdfFilename = (jd: JobDescription, lang: DocLang) => {
  const toSlug = (s: string) =>
    s
      .replace(/[^a-z0-9]+/gi, '_')
      .replace(/^_+|_+$/g, '')
      .toLowerCase();
  const slug = toSlug(jdHeader(jd, lang).title) || toSlug(jdHeader(jd, 'en').title);
  return `job_description${slug ? `_${slug}` : ''}_v${jd.version}.pdf`;
};

export const downloadJdPdf = (
  jd: JobDescription,
  lang: DocLang,
  opts: { company?: JdPdfCompany | null; labels?: LetterLabels | null } = {}
) => downloadLetterPdf(jdPdfHtml(jd, lang, opts), jdPdfFilename(jd, lang));

export const jdPdfAttachment = (
  jd: JobDescription,
  lang: DocLang,
  opts: { company?: JdPdfCompany | null; labels?: LetterLabels | null } = {}
) => letterPdfAttachment(jdPdfHtml(jd, lang, opts), jdPdfFilename(jd, lang));
