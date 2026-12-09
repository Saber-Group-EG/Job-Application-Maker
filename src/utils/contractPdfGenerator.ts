// contractPdfGenerator.ts
import { JobContract, BilingualField } from '../services/contractsService';
import { downloadLetterPdf } from './letterPdf';
import { contractTypeLabel } from './documentLabels';
import {
  LETTER,
  type LetterKey,
  defaultContractAgreement,
  defaultContractIntro,
  fillLetter,
  letterParagraph,
  letterVars,
  formatLetterDate,
  formatLetterMoney,
  letterLogoUrl,
  letterLabel,
} from './offerLetter';

/** What the e-signature recorded; printed on the signed copy. */
export interface ContractSeal {
  signerName: string;
  signedAt: string;
  signatureType: 'drawn' | 'typed' | null;
  signatureImage?: string | null;
  email?: string;
  ip?: string;
  userAgent?: string;
  fingerprint?: string | null;
  seal?: string | null;
}

interface ContractPDFOptions {
  contract: JobContract;
  lang?: 'ar' | 'en';
  companyName?: string;
  seal?: ContractSeal | null;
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

const pick = (field: BilingualField | string | null | undefined, lang: 'ar' | 'en'): string => {
  if (!field) return '—';
  if (typeof field === 'string') return field;
  if (lang === 'ar') return field.ar || field.en || '—';
  return field.en || field.ar || '—';
};

export const generateContractPDF = async ({ contract, lang = 'en', companyName = '', seal = null }: ContractPDFOptions): Promise<string> => {
  const isRTL = lang === 'ar';
  // Headings and labels as retyped on the document, or the standard wording.
  const L = (key: LetterKey) => letterLabel(contract.labels, key, lang);
  const ink = LETTER.text;
  const accent = LETTER.accent;
  const muted = LETTER.muted;
  const has = (v: string) => Boolean(v) && v !== '—';

  const company = typeof contract.companyId === 'object' && contract.companyId !== null ? (contract.companyId as any) : null;
  const finalCompanyName = companyName || (company ? pick(company.name, lang) : '');
  const logo = letterLogoUrl(company?.logoPath);

  const applicant = typeof contract.applicantId === 'object' && contract.applicantId !== null ? contract.applicantId : null;
  const employeeName = applicant?.fullName || contract.employeeName?.trim() || '';
  const employee = employeeName || L('employeePlaceholder');

  const position = pick(contract.position, lang);
  const department = pick(contract.department, lang);
  const reportingTo = pick(contract.reportingTo, lang);
  const contractType = contractTypeLabel(contract.contractType, lang);
  const startDate = contract.startDate ? formatLetterDate(contract.startDate, lang) : '';
  const endDate = contract.endDate ? formatLetterDate(contract.endDate, lang) : '';
  const probation = contract.probationPeriod;
  const letterDate = formatLetterDate((contract as any).sentAt || (contract as any).createdAt || Date.now(), lang);

  // Opening and agreement: the text saved on the contract (or the default
  // wording), with {name}, {position} and {company} filled in.
  const vars = letterVars({ name: employee, position: has(position) ? position : '', company: finalCompanyName }, lang);
  const paragraph = (saved: { en?: string; ar?: string } | null | undefined, fallback: string) =>
    fillLetter(letterParagraph(saved, fallback, lang), vars);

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

  const detailsHTML = [
    has(position) ? row(L('jobTitle'), position) : '',
    has(department) ? row(L('department'), department) : '',
    has(reportingTo) ? row(L('reportingTo'), reportingTo) : '',
    has(contractType) ? row(L('contractType'), contractType) : '',
    startDate ? row(L('startDate'), startDate) : '',
    endDate ? row(L('endDate'), endDate) : '',
    probation != null && probation > 0 ? row(L('probation'), `${probation.toLocaleString(isRTL ? 'ar-EG' : 'en-US')} ${L('months')}`) : '',
  ].join('');

  const benefitLines = (contract.benefits || [])
    .map((b) => {
      const label = pick(b.label, lang);
      const value = pick(b.value, lang);
      if (!has(label) && !has(value)) return '';
      return has(value) ? `${has(label) ? `${label}: ` : ''}${value}` : label;
    })
    .filter(Boolean);
  const compensationHTML =
    (contract.salary && contract.salary.basic != null
      ? row(L('basicSalary'), formatLetterMoney(contract.salary.basic, contract.salary.currency, lang))
      : '') +
    (benefitLines.length
      ? `<div style="padding: 2px 0; color: ${muted};">${escapeHtml(L('benefits'))}:</div>${bullets(benefitLines)}`
      : '');

  // Compensation prints where it was placed among the sections in the editor.
  const sortedSections = [...(contract.sections || [])].sort((a, b) => (a.displayOrder || 0) - (b.displayOrder || 0));
  const blocks = sortedSections.map((s) => {
    const items = (s.items || []).map((i) => pick(i, lang)).filter(has);
    return items.length ? heading(pick(s.title, lang)) + bullets(items) : '';
  });
  const compensationAt = Math.min(Math.max(contract.compensationOrder ?? 0, 0), blocks.length);
  blocks.splice(compensationAt, 0, compensationHTML ? heading(L('compensationBenefits')) + compensationHTML : '');
  const bodyHTML = blocks.join('');

  const signLine = `<div style="border-bottom: 1px solid ${ink}; height: 34px; width: 62mm; margin-bottom: 6px;"></div>`;

  // Signed copy: the signature on the employee line, and a certificate of
  // who signed, when, from where, and the fingerprints to check it against.
  const C = isRTL
    ? { title: 'شهادة التوقيع الإلكتروني', signer: 'الموقّع', email: 'البريد الإلكتروني', when: 'وقت التوقيع (القاهرة)', how: 'طريقة التوقيع', drawn: 'توقيع مرسوم', typed: 'اسم مكتوب', confirm: 'التحقق', confirmText: 'رمز لمرة واحدة أُرسل إلى بريد الموقّع', ip: 'عنوان IP', device: 'الجهاز', fp: 'بصمة العقد (SHA-256)', seal: 'ختم السجل (SHA-256)', note: 'يثبت هذا السجل من وقّع ومتى. يمكن للشركة التحقق من أن العقد والتوقيع لم يتغيرا منذ التوقيع.' }
    : { title: 'E-signature certificate', signer: 'Signed by', email: 'Email', when: 'Signed at (Cairo time)', how: 'Signature', drawn: 'Drawn', typed: 'Typed name', confirm: 'Identity check', confirmText: "One-time code sent to the signer's email", ip: 'IP address', device: 'Device', fp: 'Contract fingerprint (SHA-256)', seal: 'Record seal (SHA-256)', note: 'This record shows who signed and when. The company can check that the contract and the signature have not changed since.' };
  const sealDate = seal
    ? new Date(seal.signedAt).toLocaleString(isRTL ? 'ar-EG' : 'en-GB', { timeZone: 'Africa/Cairo', dateStyle: 'medium', timeStyle: 'short' })
    : '';
  const employeeSignature = seal
    ? seal.signatureType === 'drawn' && seal.signatureImage
      ? `<div style="height: 44px; width: 62mm; border-bottom: 1px solid ${ink}; margin-bottom: 6px; display: flex; align-items: flex-end;"><img src="${escapeHtml(seal.signatureImage)}" alt="" style="max-height: 42px; max-width: 60mm; object-fit: contain;" /></div>`
      : `<div style="height: 44px; width: 62mm; border-bottom: 1px solid ${ink}; margin-bottom: 6px; display: flex; align-items: flex-end; font-family: 'Brush Script MT', 'Segoe Script', cursive; font-size: 20pt; color: #1e3a8a;" dir="auto">${escapeHtml(seal.signerName)}</div>`
    : '';
  const certRow = (label: string, value: string, mono = false) =>
    `<tr><td style="padding: 5px 0; color: ${muted}; width: 42%; vertical-align: top;">${escapeHtml(label)}</td><td style="padding: 5px 0; ${mono ? 'font-family: monospace; font-size: 8pt; word-break: break-all;' : ''}" ${mono ? 'dir="ltr"' : ''}>${escapeHtml(value)}</td></tr>`;
  const certificateHTML = seal
    ? `<div data-keep style="margin-top: 36px; border: 1px solid ${LETTER.rule ?? '#cbd5e1'}; border-radius: 6px; padding: 16px 18px; page-break-inside: avoid;">
        <div style="font-size: 11pt; font-weight: 700; color: ${accent}; margin-bottom: 8px;">${escapeHtml(C.title)}</div>
        <table style="width: 100%; border-collapse: collapse; font-size: 9pt;">
          ${certRow(C.signer, seal.signerName)}
          ${seal.email ? certRow(C.email, seal.email) : ''}
          ${certRow(C.when, sealDate)}
          ${certRow(C.how, seal.signatureType === 'drawn' ? C.drawn : C.typed)}
          ${certRow(C.confirm, C.confirmText)}
          ${seal.ip ? certRow(C.ip, seal.ip, true) : ''}
          ${seal.userAgent ? certRow(C.device, seal.userAgent, true) : ''}
          ${seal.fingerprint ? certRow(C.fp, seal.fingerprint, true) : ''}
          ${seal.seal ? certRow(C.seal, seal.seal, true) : ''}
        </table>
        <p style="margin-top: 8px; font-size: 8pt; color: ${muted};">${escapeHtml(C.note)}</p>
      </div>`
    : '';

  const htmlContent = `<!DOCTYPE html>
<html dir="${isRTL ? 'rtl' : 'ltr'}" lang="${lang}">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Employment Contract - ${escapeHtml(position)}</title>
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

        <div style="text-align: center; font-size: 18pt; font-weight: 800; letter-spacing: ${isRTL ? '0' : '2px'}; color: ${accent}; margin-bottom: 22px;">${escapeHtml(L('contractTitle'))}</div>

        <p style="text-align: justify; white-space: pre-wrap;">${escapeHtml(paragraph(contract.intro, defaultContractIntro(lang)))}</p>

        ${detailsHTML ? heading(L('employmentDetails')) + detailsHTML : ''}
        ${bodyHTML}

        ${heading(L('agreement'))}
        <p style="text-align: justify; white-space: pre-wrap;">${escapeHtml(paragraph(contract.agreement, defaultContractAgreement(lang)))}</p>

        <div data-keep style="display: flex; justify-content: space-between; gap: 24px; margin-top: 34px; page-break-inside: avoid;">
            <div>
                <div style="margin-bottom: 4px;">${escapeHtml(L('forCompany'))}</div>
                ${signLine}
                <div style="font-weight: 600;">${escapeHtml(finalCompanyName)}</div>
                <div style="color: ${muted}; font-size: 9pt;">${escapeHtml(L('date'))} ____________</div>
            </div>
            <div>
                <div style="margin-bottom: 4px;">${escapeHtml(L('employeeSignature'))}</div>
                ${seal ? employeeSignature : signLine}
                <div style="font-weight: 600;">${escapeHtml(seal?.signerName || employee)}</div>
                <div style="color: ${muted}; font-size: 9pt;">${escapeHtml(L('date'))} ${seal ? escapeHtml(sealDate) : '____________'}</div>
            </div>
        </div>
        ${seal ? certificateHTML : ''}
    </div>
</body>
</html>`;

  return htmlContent;
};

export const downloadContractPDF = (htmlContent: string, filename: string): Promise<void> =>
  downloadLetterPdf(htmlContent, filename);

export const downloadContractAsPdf = async (contract: JobContract, lang: 'ar' | 'en' = 'en', companyName?: string, seal?: ContractSeal | null): Promise<void> => {
  const htmlContent = await generateContractPDF({ contract, lang, companyName, seal });
  const safeName = pick(contract.position, lang).replace(/[^a-z0-9]/gi, '_').toLowerCase();
  const filename = `job_contract_${safeName}${seal ? '_signed' : ''}.pdf`;
  await downloadContractPDF(htmlContent, filename);
};