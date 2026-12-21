import { useMemo, useEffect } from 'react';
import { Mail, Paperclip } from 'lucide-react';
import { useLocale } from '../../../context/LocaleContext';
import {
  useSendEmail,
  useSendBatchEmail,
} from '../../../hooks/queries/useSendEmail';
import { useCompanies } from '../../../hooks/queries';
import { Company } from '../../../types';
import { FormState } from './JobOffersModal';
import type { JobDescription } from '../../../types/hr';
import { jdEmailHtml } from '../../../utils/jobDescriptionDoc';
import { formatLetterDate, letterText, type LetterKey } from '../../../utils/offerLetter';
import { useOfferJobDescription } from '../../../hooks/queries/useJobDescriptions';
import { getConnectedGmail } from '../../../hooks/useConnectedGmailSender';
import { jdPdfAttachment } from '../../../utils/jdPdf';

/**
 * How the offer's JD goes out: inside the email body (the default) or as a
 * PDF attached to it. Returns the JD to inline, if any, and the attachment.
 */
export async function offerJdForEmail(
  jd: JobDescription | null | undefined,
  asAttachment: boolean,
  lang: 'en' | 'ar',
  company: Company | null | undefined,
  labels?: FormState['labels'] | null
): Promise<{ inline: JobDescription | null; attachments: { filename: string; content: string }[] }> {
  if (!jd) return { inline: null, attachments: [] };
  if (!asAttachment) return { inline: jd, attachments: [] };
  return { inline: null, attachments: [await jdPdfAttachment(jd, lang, { company, labels })] };
}

// ─── Types ────────────────────────────────────────────────────────────────────

export type ApplicantObject = {
  _id: string;
  fullName: string;
  email: string;
  expectedSalary?: number;
  jobPositionId?: {
    _id: string;
    title?: { en?: string; ar?: string };
    companyId: { _id: string; name: { en: string; ar: string } };
    departmentId?: { _id?: string; name?: { en?: string; ar?: string } } | string | null;
  } | null;
  /** Rows from the applicants table carry the department name here. */
  departmentName?: { en?: string; ar?: string } | string | null;
};

/** The department of the applicant's job, from whichever shape the row has. */
export const applicantDepartment = (
  a: ApplicantObject
): { en: string; ar: string } | null => {
  const dep = a.jobPositionId?.departmentId;
  const name =
    (typeof dep === 'object' && dep?.name) || a.departmentName || null;
  if (!name) return null;
  if (typeof name === 'string') return { en: name, ar: name };
  return name.en || name.ar ? { en: name.en ?? '', ar: name.ar ?? '' } : null;
};

// ─── Sender resolution ────────────────────────────────────────────────────────

export function resolveSendersByCompany(
  companies: Company | Company[]
): Record<string, string[]> {
  const list = Array.isArray(companies) ? companies : [companies];

  return Object.fromEntries(
    list
      .filter((c) => c?._id)
      .map((c) => {
        // A connected Gmail is the only possible sender (the backend always
        // sends as it), so it replaces the custom-domain sender list.
        const gmail = getConnectedGmail(
          c.settings?.mailSettings as Parameters<typeof getConnectedGmail>[0]
        );
        if (gmail) return [c._id, [gmail]];

        const mails = c.settings?.mailSettings?.availableMails ?? [];
        const defaultMail = c.settings?.mailSettings?.defaultMail;
        const contactEmail = c.contactEmail;

        const emails = [...mails, defaultMail, contactEmail]
          .filter((e): e is string => !!e?.trim())
          .map((e) => e.trim());

        return [c._id, [...new Set(emails)]];
      })
  );
}

// ─── Group applicants by company ─────────────────────────────────────────────

export function groupApplicantsByCompany(
  applicantObjects: ApplicantObject[] | undefined
): Record<string, { name: string; applicants: ApplicantObject[] }> {
  const map: Record<string, { name: string; applicants: ApplicantObject[] }> =
    {};
  for (const a of applicantObjects ?? []) {
    const cid = a.jobPositionId?.companyId?._id;
    if (!cid) continue;
    const name = a.jobPositionId?.companyId?.name?.en ?? cid;
    if (!map[cid]) map[cid] = { name, applicants: [] };
    map[cid].applicants.push(a);
  }
  return map;
}

// ─── HTML builder ─────────────────────────────────────────────────────────────

export function buildOfferHtml(
  form: FormState,
  recipientName: string,
  lang: 'en' | 'ar' = 'en',
  /** The JD version that goes with the offer, added as an annex. */
  jobDescription: JobDescription | null = null
): string {
  const isAr = lang === 'ar';
  const dir = isAr ? 'rtl' : 'ltr';

  const positionLabel = isAr
    ? form.position.ar || form.position.en
    : form.position.en || form.position.ar;

  const labels = {
    greeting: isAr
      ? `عزيزي ${recipientName}،`
      : `Dear <strong>${recipientName}</strong>,`,
    intro: isAr
      ? 'يسعدنا تقديم عرض العمل التالي لك. يرجى مراجعة التفاصيل أدناه.'
      : 'We are pleased to extend the following job offer to you. Please review the details below.',
    position: isAr ? 'المسمى الوظيفي' : 'Position',
    workType: isAr ? 'نوع العمل' : 'Work Type',
    workHours: isAr ? 'ساعات العمل' : 'Work Hours',
    department: isAr ? 'القسم' : 'Department',
    reportingTo: isAr ? 'يتبع إلى' : 'Reporting To',
    basicSalary: isAr ? 'الراتب الأساسي' : 'Basic Salary',
    startDate: isAr ? 'تاريخ بدء العمل' : 'Start Date',
    probation: isAr ? 'فترة الاختبار' : 'Probation',
    months: isAr ? 'شهر' : 'month(s)',
    commission: isAr ? 'هيكل العمولات' : 'Commission Structure',
    closing: isAr
      ? 'يرجى المراجعة والرد في أقرب وقت ممكن.'
      : 'Please review and respond at your earliest convenience.',
    title: isAr ? `عرض عمل – ${positionLabel}` : `Job Offer – ${positionLabel}`,
  };

  const getTitle = (t: { en: string; ar: string }) =>
    isAr ? t.ar || t.en : t.en || t.ar;
  const getItem = (i: { en: string; ar: string }) =>
    isAr ? i.ar || i.en : i.en || i.ar;

  const workHoursValue = isAr
    ? form.workHours.ar || form.workHours.en
    : form.workHours.en || form.workHours.ar;

  const pickBi = (v: { en: string; ar: string }) =>
    (isAr ? v.ar || v.en : v.en || v.ar).trim();
  const extraRows = [
    [labels.department, pickBi(form.department)],
    [labels.reportingTo, pickBi(form.reportingTo)],
    [labels.startDate, form.startDate ? formatLetterDate(form.startDate, lang) : ''],
    [labels.probation, form.probationMonths ? `${form.probationMonths} ${labels.months}` : ''],
  ]
    .filter(([, value]) => value)
    .map(
      ([label, value]) => `
        <tr>
          <td style="padding:10px 12px;font-weight:600;background:#f8fafc;border:1px solid #e2e8f0">${label}</td>
          <td style="padding:10px 12px;border:1px solid #e2e8f0">${value}</td>
        </tr>`
    )
    .join('');


  return `
<!DOCTYPE html>
<html dir="${dir}" lang="${lang}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="font-family:Arial,sans-serif;padding:20px;margin:0;background:#f5f5f5;direction:${dir}">
  <div style="max-width:620px;margin:0 auto;background:#fff;border-radius:8px;overflow:hidden">

    <div style="background:#fff;border-bottom:1px solid #e5e7eb;padding:24px 30px">
      <h1 style="color:#111827;margin:0;font-size:22px;font-weight:700">${labels.title}</h1>
    </div>

    <div style="padding:30px">
      <p style="margin:0 0 20px;font-size:15px;color:#374151">${labels.greeting}</p>
      <p style="margin:0 0 24px;font-size:14px;color:#6b7280">${labels.intro}</p>

      <table style="width:100%;border-collapse:collapse;margin:0 0 24px;font-size:14px">
        <tr>
          <td style="padding:10px 12px;font-weight:600;background:#f8fafc;border:1px solid #e2e8f0;width:40%">${labels.position}</td>
          <td style="padding:10px 12px;border:1px solid #e2e8f0">${positionLabel}</td>
        </tr>
        ${extraRows}
        <tr>
          <td style="padding:10px 12px;font-weight:600;background:#f8fafc;border:1px solid #e2e8f0">${labels.workType}</td>
          <td style="padding:10px 12px;border:1px solid #e2e8f0">${form.workType}</td>
        </tr>
        ${
          workHoursValue
            ? `
        <tr>
          <td style="padding:10px 12px;font-weight:600;background:#f8fafc;border:1px solid #e2e8f0">${labels.workHours}</td>
          <td style="padding:10px 12px;border:1px solid #e2e8f0">${workHoursValue}</td>
        </tr>`
            : ''
        }
        ${
          form.salaryBasic !== '' && form.salaryBasic != null
            ? `
        <tr>
          <td style="padding:10px 12px;font-weight:600;background:#f8fafc;border:1px solid #e2e8f0">${labels.basicSalary}</td>
          <td style="padding:10px 12px;border:1px solid #e2e8f0">
            ${Number(form.salaryBasic).toLocaleString()} ${form.salaryCurrency}${form.salaryPeriod ? ` ${letterText(`per_${form.salaryPeriod}` as LetterKey, lang)}` : ''}
          </td>
        </tr>`
            : ''
        }
      </table>

      ${
        form.commissions.length > 0
          ? `
        <h3 style="font-size:16px;font-weight:700;margin:0 0 12px;color:#111827">${labels.commission}</h3>
        <ul style="margin:0 0 24px;padding-${isAr ? 'right' : 'left'}:20px;font-size:14px;line-height:1.8;color:#374151">
          ${form.commissions
            .map((c) => {
              const commLabel = isAr
                ? c.label.ar || c.label.en
                : c.label.en || c.label.ar;
              const commCondition = isAr
                ? c.condition?.ar || c.condition?.en
                : c.condition?.en || c.condition?.ar;
              return `
            <li>
              <strong>${commLabel}:</strong>
              ${c.value}${c.type === 'percentage' ? '%' : ` ${form.salaryCurrency}`}
              ${commCondition ? `<span style="color:#6b7280"> (${commCondition})</span>` : ''}
            </li>`;
            })
            .join('')}
        </ul>`
          : ''
      }

      ${form.sections
        .map(
          (s) => `
        <h3 style="font-size:16px;font-weight:700;margin:0 0 10px;color:#111827">${getTitle(s.title)}</h3>
        <ul style="margin:0 0 20px;padding-${isAr ? 'right' : 'left'}:20px;font-size:14px;line-height:1.8;color:#374151">
          ${s.items.map((i) => `<li>${getItem(i)}</li>`).join('')}
        </ul>`
        )
        .join('')}


      <p style="margin:32px 0 0;font-size:14px;color:#374151">${labels.closing}</p>
      ${jobDescription ? jdEmailHtml(jobDescription, lang, form.labels) : ''}
    </div>
  </div>
</body>
</html>`;
}

// ─── Clean "from" address ─────────────────────────────────────────────────────

export const cleanFrom = (addr: string) =>
  String(addr || '')
    .replace(/.*<\s*([^>]+)\s*>.*/, '$1')
    .replace(/[<>]/g, '')
    .trim();

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useJobOfferEmail({
  propCompany,
  form,
  setForm,
  applicantObjects,
  jobPositionId,
}: {
  propCompany?: string;
  form: FormState;
  setForm: React.Dispatch<React.SetStateAction<FormState>>;
  applicantObjects?: ApplicantObject[];
  jobPositionId?: string | null;
}) {
  const { locale } = useLocale();
  const sendEmailMutation = useSendEmail();
  const sendBatchEmailMutation = useSendBatchEmail();
  // The JD version the offer points at goes in the email as an annex.
  const { data: offerJd } = useOfferJobDescription(form.jobDescriptionId);

  const { data: companies } = useCompanies(
    propCompany ? [propCompany] : undefined
  );

  const sendersByCompany = useMemo(
    () => resolveSendersByCompany(companies!),
    [companies]
  );
  const companyById = (cid: string) =>
    (Array.isArray(companies) ? companies : companies ? [companies] : []).find((c) => c?._id === cid) ?? null;

  const groupedByCompany = useMemo(
    () => groupApplicantsByCompany(applicantObjects),
    [applicantObjects]
  );

  // Seed first sender per company as soon as the list resolves
  useEffect(() => {
    if (!Object.keys(sendersByCompany).length) return;
    setForm((prev) => {
      const patched = { ...prev.senderByCompany };
      let changed = false;
      for (const [cid, senders] of Object.entries(sendersByCompany)) {
        if (!patched[cid] && senders.length > 0) {
          patched[cid] = senders[0];
          changed = true;
        }
      }
      return changed ? { ...prev, senderByCompany: patched } : prev;
    });
  }, [sendersByCompany, setForm]);

  const sendSingleOfferEmail = async () => {
    const recipient = form.selectedApplicantObject;
    if (!recipient?.email) return;
    const cid = recipient.jobPositionId?.companyId._id!;
    const rawSender =
      form.senderByCompany[cid] || sendersByCompany[cid]?.[0] || '';
    const positionLabel = locale === 'ar' ? (form.position.ar || form.position.en) : (form.position.en || form.position.ar);
    const jdOut = await offerJdForEmail(offerJd, form.jdAsAttachment, form.emailLang, companyById(cid), form.labels);
    await sendEmailMutation.mutateAsync({
      company: cid,
      applicant: recipient._id,
      to: recipient.email,
      from: cleanFrom(rawSender),
      subject: `Job Offer – ${positionLabel}`,
      html: buildOfferHtml(
        form,
        recipient.fullName ?? 'Applicant',
        form.emailLang,
        jdOut.inline
      ),
      attachments: jdOut.attachments,
      ...(recipient.jobPositionId
        ? { jobPosition: recipient.jobPositionId._id }
        : {}),
    });
  };

  const sendBulkOfferEmail = async () => {
    if (!applicantObjects?.length) return;
    const positionLabel = locale === 'ar' ? (form.position.ar || form.position.en) : (form.position.en || form.position.ar);
    await Promise.all(
      Object.entries(groupedByCompany).map(async ([cid, { applicants }]) => {
        const rawSender =
          form.senderByCompany[cid] || sendersByCompany[cid]?.[0] || '';
        const from = cleanFrom(rawSender);
        const jdOut = await offerJdForEmail(offerJd, form.jdAsAttachment, form.emailLang, companyById(cid), form.labels);
        const batch = applicants
          .filter((a) => !!a.email)
          .map((a) => ({
            to: a.email!,
            from,
            subject: `Job Offer – ${positionLabel}`,
            html: buildOfferHtml(form, a.fullName, form.emailLang, jdOut.inline),
            applicant: a._id,
            ...(a.jobPositionId
              ? { jobPosition: a.jobPositionId._id }
              : jobPositionId
                ? { jobPosition: jobPositionId }
                : {}),
          }));
        if (!batch.length) return;
        // The PDF goes once for the whole batch; the server adds it to each email.
        return sendBatchEmailMutation.mutateAsync({ company: cid, batch, attachments: jdOut.attachments });
      })
    );
  };

  const isPending =
    sendEmailMutation.isPending || sendBatchEmailMutation.isPending;

  return {
    sendersByCompany,
    groupedByCompany,
    sendSingleOfferEmail,
    sendBulkOfferEmail,
    isPending,
  };
}

// ─── EmailSettingsPanel ───────────────────────────────────────────────────────

const selectCls =
  'w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100';

function ModalLabel({ children }: { children: React.ReactNode }) {
  return (
    <label className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.13em] text-slate-500 dark:text-slate-400">
      {children}
    </label>
  );
}

export function EmailSettingsPanel({
  form,
  isBulk,
  sendersByCompany,
  groupedByCompany,
  onSenderChange,
  onLangChange,
  onJdAsAttachmentChange,
}: {
  form: FormState;
  isBulk: boolean;
  sendersByCompany: Record<string, string[]>;
  groupedByCompany: Record<
    string,
    { name: string; applicants: ApplicantObject[] }
  >;
  onSenderChange: (senderByCompany: Record<string, string>) => void;
  onLangChange: (lang: 'en' | 'ar') => void;
  onJdAsAttachmentChange?: (on: boolean) => void;
}) {
  const { t } = useLocale();
  const setSender = (cid: string, value: string) =>
    onSenderChange({ ...form.senderByCompany, [cid]: value });

  return (
    <div className="rounded-xl border border-brand-200 bg-brand-50/50 p-4 dark:border-brand-800/40 dark:bg-brand-900/10">
      <div className="mb-3 flex items-center gap-2">
        <Mail className="size-4 text-brand-600 dark:text-brand-400" />
        <span className="text-sm font-semibold text-brand-700 dark:text-brand-300">
          {t('emailSettings', 'modals')}
        </span>
      </div>
      <div className="mb-4">
        <ModalLabel>{t('emailLanguage', 'modals')}</ModalLabel>
        <div className="flex gap-2">
          {(['en', 'ar'] as const).map((lang) => (
            <button
              key={lang}
              type="button"
              onClick={() => onLangChange(lang)}
              className={`flex-1 rounded-lg border py-2 text-sm font-semibold transition
                ${
                  form.emailLang === lang
                    ? 'border-brand-500 bg-brand-500 text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-brand-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
            >
              {t(lang === 'en' ? 'english' : 'arabic', 'modals')}
            </button>
          ))}
        </div>
      </div>
      {form.jobDescriptionId && onJdAsAttachmentChange && (
        <JdAttachToggle checked={form.jdAsAttachment} onChange={onJdAsAttachmentChange} />
      )}
      {isBulk ? (
        <div className="space-y-3">
          {Object.entries(groupedByCompany).map(
            ([cid, { name, applicants }]) => {
              const senders = sendersByCompany[cid] ?? [];
              const withEmail = applicants.filter((a) => !!a.email);
              return (
                <div
                  key={cid}
                  className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-800"
                >
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {name}
                    </p>
                    <span className="text-xs text-slate-500">
                      {t('haveEmail', 'modals', { count: withEmail.length, total: applicants.length })}
                    </span>
                  </div>

<ModalLabel>{t('sendFrom', 'modals')}</ModalLabel>
                  {senders.length > 0 ? (
                    <select
                      className={selectCls}
                      value={form.senderByCompany[cid] ?? ''}
                      onChange={(e) => setSender(cid, e.target.value)}
                    >
                      {senders.map((addr) => (
                        <option key={addr} value={addr}>
                          {addr}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-700 dark:border-amber-800/40 dark:bg-amber-900/10 dark:text-amber-400">
                      {t('noSenderConfigured', 'modals')}
                    </p>
                  )}

                  <ul className="mt-2 max-h-24 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-100 dark:divide-slate-700/60 dark:border-slate-700">
                    {applicants.map((a) => (
                      <li
                        key={a._id}
                        className="flex items-center gap-2 px-2 py-1.5"
                      >
                        <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-brand-500/10 text-[9px] font-bold text-brand-600 dark:text-brand-400">
                          {a.fullName?.[0]?.toUpperCase() ?? '?'}
                        </span>
                        <span className="text-xs text-slate-700 dark:text-slate-300">
                          {a.fullName}
                        </span>
                        {a.email ? (
                          <span className="ml-auto text-[11px] text-slate-400">
                            {a.email}
                          </span>
                        ) : (
                          <span className="ml-auto text-[11px] text-amber-500">
                            {t('noEmail', 'modals')}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            }
          )}
        </div>
      ) : (
        <>
          <ModalLabel>{t('sendFrom', 'modals')}</ModalLabel>
          {(() => {
            const cid =
              form.selectedApplicantObject?.jobPositionId?.companyId?._id!;
            const senders = sendersByCompany[cid] ?? [];
            return senders.length > 0 ? (
              <select
                className={selectCls}
                value={form.senderByCompany[cid] ?? ''}
                onChange={(e) => setSender(cid, e.target.value)}
              >
                {senders.map((addr) => (
                  <option key={addr} value={addr}>
                    {addr}
                  </option>
                ))}
              </select>
            ) : (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-700 dark:border-amber-800/40 dark:bg-amber-900/10 dark:text-amber-400">
                {t('noSenderFound', 'modals')}
              </p>
            );
          })()}
          <div className="mt-3">
            <ModalLabel>{t('recipient', 'modals')}</ModalLabel>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {t('sentToApplicantEmail', 'modals')}
            </p>
          </div>
        </>
      )}
    </div>
  );
}

// ─── JD attachment toggle ────────────────────────────────────────────────────

/** "Attach the job description as a PDF" (otherwise it is written into the email). */
export function JdAttachToggle({ checked, onChange }: { checked: boolean; onChange: (on: boolean) => void }) {
  const { t } = useLocale();
  return (
    <label className="mb-4 flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-800">
      <input
        type="checkbox"
        className="mt-0.5 size-4 accent-brand-600"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="min-w-0">
        <span className="flex items-center gap-1.5 text-sm font-medium text-slate-800 dark:text-slate-100">
          <Paperclip className="size-3.5 text-brand-500" /> {t('attachJdPdf', 'jd')}
        </span>
        <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">
          {t(checked ? 'attachJdPdfOn' : 'attachJdPdfOff', 'jd')}
        </span>
      </span>
    </label>
  );
}
