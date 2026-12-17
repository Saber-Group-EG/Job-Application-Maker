// jobOfferPdfGenerator.ts
import { JobOffer, jobOffersService, offerJdId } from '../services/jobOffersService';
import type { JobDescription } from '../types/hr';
import { jdAnnexPdfHtml } from './jobDescriptionDoc';
import { downloadLetterPdf } from './letterPdf';
import { workTypeLabel } from './documentLabels';
import { offerRecipientName } from './offerRecipient';
import {
  LETTER,
  type LetterKey,
  formatLetterDate,
  formatLetterMoney,
  defaultAcceptance,
  defaultGreeting,
  defaultIntro,
  fillLetter,
  letterParagraph,
  letterVars,
  letterLogoUrl,
  letterLabel,
} from './offerLetter';

interface JobOfferPDFOptions {
  offer: JobOffer;
  lang?: 'ar' | 'en';
  companyName?: string;
  /** The JD version that goes with the offer, printed as an annex. */
  jobDescription?: JobDescription | null;
}

const escapeHtml = (text: any) => {
  if (text === null || text === undefined) return '';
  const s = String(text);
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

const renderText = (text: string | { en?: string; ar?: string } | null | undefined, lang: 'ar' | 'en' = 'en'): string => {
  if (!text) return '—';
  if (typeof text === 'string') return text;
  if (lang === 'ar') return text.ar || text.en || '—';
  return text.en || text.ar || '—';
};

export const generateJobOfferPDF = async ({ offer, lang = 'en', companyName = '', jobDescription = null }: JobOfferPDFOptions): Promise<string> => {
  const isRTL = lang === 'ar';
  // Headings and labels as retyped on the document, or the standard wording.
  const L = (key: LetterKey) => letterLabel(offer.labels, key, lang);
  const ink = LETTER.text;
  const accent = LETTER.accent;
  const muted = LETTER.muted;

  const position = renderText(offer.position, lang);
  const workType = workTypeLabel(offer.workType, lang);
  const workHours = renderText(offer.workHours, lang);
  const department = renderText(offer.department, lang);
  const reportingTo = renderText(offer.reportingTo, lang);

  const company = typeof offer.companyId === 'object' && offer.companyId !== null ? (offer.companyId as any) : null;
  const finalCompanyName = companyName || (company ? renderText(company.name, lang) : '');
  const logo = letterLogoUrl(company?.logoPath);

  const applicant = typeof offer.applicantId === 'object' && offer.applicantId !== null ? offer.applicantId : null;
  const applicantName = applicant?.fullName || offerRecipientName(offer);
  const addressee = applicantName || L('candidatePlaceholder');

  const letterDate = formatLetterDate(offer.sentAt || offer.createdAt || Date.now(), lang);
  const validUntil = offer.expiresAt ? formatLetterDate(offer.expiresAt, lang) : '';

  // Greeting, opening and acceptance: the text saved on the offer (or the
  // default wording), with {name}, {position}, ... filled in.
  const vars = letterVars(
    { name: applicantName, position: position !== '—' ? position : '', company: finalCompanyName, validUntil },
    lang
  );
  const paragraph = (saved: { en?: string; ar?: string } | null | undefined, fallback: string) =>
    fillLetter(letterParagraph(saved, fallback, lang), vars);

  const sortedSections = [...offer.sections].sort((a, b) => a.displayOrder - b.displayOrder);

  const heading = (text: string) =>
    `<div data-keep-next style="font-size: 10.5pt; font-weight: 700; color: ${accent}; margin: 18px 0 6px;">${escapeHtml(text)}</div>`;
  const row = (label: string, value: string) =>
    `<div style="padding: 2px 0;"><span style="color: ${muted};">${escapeHtml(label)}:</span> <span style="font-weight: 600;">${escapeHtml(value)}</span></div>`;
  // Bullets are drawn as text, not list markers: html2canvas puts RTL list
  // markers at the far left, away from (and over) the Arabic text.
  const bullets = (items: string[]) =>
    `<div style="margin: 0; padding-${isRTL ? 'right' : 'left'}: 4px;">${items
      .map(
        (i) =>
          `<div style="display: flex; gap: 8px; padding: 2px 0;"><span style="flex: none;">•</span><span style="flex: 1; min-width: 0; overflow-wrap: anywhere;">${escapeHtml(i)}</span></div>`
      )
      .join('')}</div>`;
  const has = (v: string) => Boolean(v) && v !== '—';

  const detailsHTML = [
    has(position) ? row(L('jobTitle'), position) : '',
    has(department) ? row(L('department'), department) : '',
    has(reportingTo) ? row(L('reportingTo'), reportingTo) : '',
    has(workType) ? row(L('employmentType'), workType) : '',
    has(workHours) ? row(L('workingHours'), workHours) : '',
    offer.startDate ? row(L('startDate'), formatLetterDate(offer.startDate, lang)) : '',
    offer.probationMonths ? row(L('probation'), `${offer.probationMonths.toLocaleString(isRTL ? 'ar-EG' : 'en-US')} ${L('months')}`) : '',
  ].join('');
  const perPeriod = offer.salary.period ? ` ${L(`per_${offer.salary.period}` as LetterKey)}` : '';

  const commissionLines = offer.commissions.map((c) => {
    const label = renderText(c.label, lang);
    const condition = renderText(c.condition, lang);
    const value =
      c.type === 'percentage'
        ? `${c.value.toLocaleString(isRTL ? 'ar-EG' : 'en-US')}%`
        : formatLetterMoney(c.value, offer.salary.currency, lang);
    return `${has(label) ? `${label}: ` : ''}${value}${has(condition) ? ` (${condition})` : ''}`;
  });
  const compensationHTML =
    (offer.salary.basic != null
      ? row(L('basicSalary'), formatLetterMoney(offer.salary.basic, offer.salary.currency, lang) + perPeriod)
      : '') +
    (commissionLines.length
      ? `<div style="padding: 2px 0; color: ${muted};">${escapeHtml(L('commission'))}:</div>${bullets(commissionLines)}`
      : '');

  // Compensation prints where it was placed among the sections in the editor.
  const blocks = sortedSections.map((s) =>
    s.items.length > 0 ? heading(renderText(s.title, lang)) + bullets(s.items.map((i) => renderText(i, lang))) : ''
  );
  const compensationAt = Math.min(Math.max(offer.compensationOrder ?? 0, 0), blocks.length);
  blocks.splice(compensationAt, 0, compensationHTML ? heading(L('compensation')) + compensationHTML : '');
  const bodyHTML = blocks.join('');

  const signLine = `<div style="border-bottom: 1px solid ${ink}; height: 34px; width: 62mm; margin-bottom: 6px;"></div>`;

  const htmlContent = `<!DOCTYPE html>
<html dir="${isRTL ? 'rtl' : 'ltr'}" lang="${lang}">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Job Offer - ${escapeHtml(position)}</title>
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
            color: ${ink};
        }
    </style>
</head>
<body>
    <div class="pdf-container">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 16px;">
            <div style="display: flex; align-items: center; gap: 12px;">
                ${logo ? `<img src="${escapeHtml(logo)}" crossorigin="anonymous" alt="" style="height: 44px; width: auto; object-fit: contain;" />` : ''}
                <div style="font-size: 13pt; font-weight: 700; color: ${accent};">${escapeHtml(finalCompanyName)}</div>
            </div>
            <div style="font-size: 9pt; color: ${muted}; text-align: end;">${escapeHtml(letterDate)}</div>
        </div>
        <div style="border-bottom: 2px solid ${accent}; margin: 14px 0 22px;"></div>

        <div style="text-align: center; font-size: 18pt; font-weight: 800; letter-spacing: ${isRTL ? '0' : '2px'}; color: ${accent}; margin-bottom: 22px;">${escapeHtml(L('title'))}</div>

        <div>${escapeHtml(paragraph(offer.greeting, defaultGreeting(lang)))}</div>
        <p style="margin-top: 6px; text-align: justify;">${escapeHtml(paragraph(offer.intro, defaultIntro(lang)))}</p>

        ${detailsHTML ? heading(L('positionDetails')) + detailsHTML : ''}
        ${bodyHTML}

        ${heading(L('acceptance'))}
        <p style="text-align: justify; white-space: pre-wrap;">${escapeHtml(paragraph(offer.acceptance, defaultAcceptance(Boolean(validUntil), lang)))}</p>

        <div data-keep style="display: flex; justify-content: space-between; gap: 24px; margin-top: 34px; page-break-inside: avoid;">
            <div>
                <div style="margin-bottom: 4px;">${escapeHtml(L('sincerely'))}</div>
                ${signLine}
                <div style="font-weight: 600;">${escapeHtml(finalCompanyName)}</div>
                <div style="color: ${muted}; font-size: 9pt;">${escapeHtml(L('hr'))}</div>
            </div>
            <div>
                <div style="margin-bottom: 4px;">${escapeHtml(L('acceptedBy'))}</div>
                ${signLine}
                <div style="font-weight: 600;">${escapeHtml(addressee)}</div>
                <div style="color: ${muted}; font-size: 9pt;">${escapeHtml(L('date'))} ____________</div>
            </div>
        </div>
        ${jobDescription ? jdAnnexPdfHtml(jobDescription, lang, offer.labels, { accent, muted }) : ''}
    </div>
</body>
</html>`;

  return htmlContent;
};

export const downloadJobOfferPDF = (htmlContent: string, filename: string): Promise<void> =>
  downloadLetterPdf(htmlContent, filename);

/**
 * The offer as it should print: a sent offer with a frozen copy prints that
 * copy (its terms and the JD version it went out with, whatever changed
 * since); otherwise the offer and the JD version it points at.
 */
export const resolveOfferForPrint = async (offer: JobOffer): Promise<{ offer: JobOffer; jobDescription: JobDescription | null }> => {
  if (offer.sentSnapshotHash) {
    try {
      const copy = await jobOffersService.getSentCopy(offer._id);
      return {
        offer: { ...offer, ...(copy.snapshot.offer as Partial<JobOffer>), companyId: offer.companyId, applicantId: offer.applicantId },
        jobDescription: copy.snapshot.jobDescription,
      };
    } catch {
      /* fall back to the live record */
    }
  }
  const jdId = offerJdId(offer);
  return { offer, jobDescription: jdId ? await jobOffersService.getOfferJobDescription(jdId).catch(() => null) : null };
};

export const downloadJobOfferAsPdf = async (offer: JobOffer, lang: 'ar' | 'en' = 'en', companyName?: string): Promise<void> => {
  const printable = await resolveOfferForPrint(offer);
  const htmlContent = await generateJobOfferPDF({ offer: printable.offer, jobDescription: printable.jobDescription, lang, companyName });
  const safeName = renderText(offer.position, lang).replace(/[^a-z0-9]/gi, '_').toLowerCase();
  const filename = `job_offer_${safeName}.pdf`;
  await downloadJobOfferPDF(htmlContent, filename);
};