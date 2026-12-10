// Payslip as an A4 PDF, Arabic first (RTL) with English labels. Rendered by
// the browser (correct Arabic shaping), then captured by downloadLetterPdf.
import { downloadLetterPdf } from './letterPdf';
import { LETTER } from './offerLetter';
import type { Payslip } from '../types/hr';

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const money = (p: number) => new Intl.NumberFormat('ar-EG', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(p / 100);
const monthName = (m: string) => new Intl.DateTimeFormat('ar-EG', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${m}-01T00:00:00Z`));

export async function downloadPayslipPdf(slip: Payslip, companyName: string) {
  // Deductions sit under their own heading, so no minus sign (which flips
  // sides in right-to-left text); absence, inside the earnings, is in parentheses.
  const row = (ar: string, en: string, amount: number, paren = false) =>
    `<tr><td>${esc(ar)}${en ? ` <span class="en">${esc(en)}</span>` : ''}</td><td class="amt">${paren ? `(${money(amount)})` : money(amount)}</td></tr>`;
  const section = (title: string, titleEn: string, rows: string) =>
    rows ? `<h3>${title} <span class="en">${titleEn}</span></h3><table>${rows}</table>` : '';
  const by = (k: string) => slip.lines.filter((l) => l.kind === k);
  const earnings = by('earning').map((l) => row(l.name.ar || l.name.en || l.code, l.name.en || '', l.amount)).join('');
  const absence = by('absence').map((l) => row(`${l.name.ar || ''} (${l.note || ''})`, l.name.en || '', l.amount, true)).join('');
  const deductions = [...by('statutory'), ...by('deduction')].map((l) => row(l.name.ar || l.name.en || l.code, l.name.en || '', l.amount)).join('');
  const employer = by('employer').map((l) => row(l.name.ar || '', l.name.en || '', l.amount)).join('');
  const e = slip.employee;
  const html = `<!DOCTYPE html><html dir="rtl" lang="ar"><head><meta charset="UTF-8"><style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    .pdf-container { width: 210mm; padding: ${LETTER.padding}; direction: rtl; font-family: ${LETTER.fontAr}; font-size: 10pt; line-height: 1.6; color: ${LETTER.text}; background: #fff; }
    h1 { font-size: 16pt; color: ${LETTER.accent}; }
    h3 { font-size: 10.5pt; color: ${LETTER.accent}; margin: 14px 0 6px; border-bottom: 1px solid ${LETTER.rule}; padding-bottom: 3px; }
    .en { color: ${LETTER.muted}; font-size: 8pt; font-weight: normal; direction: ltr; unicode-bidi: isolate; }
    table { width: 100%; border-collapse: collapse; }
    td { padding: 4px 0; vertical-align: top; }
    td.amt { text-align: left; white-space: nowrap; font-variant-numeric: tabular-nums; }
    .meta td { padding: 2px 0; }
    .net { margin-top: 16px; padding: 10px 14px; background: #f3f4f6; border-radius: 8px; display: flex; justify-content: space-between; font-size: 13pt; font-weight: bold; }
    .foot { margin-top: 18px; color: ${LETTER.muted}; font-size: 8pt; }
  </style></head><body><div class="pdf-container">
    <h1>قسيمة مرتب <span class="en">Payslip</span></h1>
    <div>${esc(companyName)} · ${esc(monthName(slip.month))}</div>
    <h3>بيانات الموظف <span class="en">Employee</span></h3>
    <table class="meta">
      <tr><td>الاسم</td><td>${esc(e.fullNameAr || e.fullName)}${e.fullNameAr ? ` <span class="en">${esc(e.fullName)}</span>` : ''}</td></tr>
      ${e.employeeNo != null ? `<tr><td>رقم الموظف</td><td>${esc(e.employeeNo)}</td></tr>` : ''}
      ${e.jobTitle ? `<tr><td>الوظيفة</td><td>${esc(e.jobTitle)}</td></tr>` : ''}
      <tr><td>أيام العمل في الشهر</td><td>${slip.days.employed} / ${slip.days.inMonth}</td></tr>
      ${e.bankName ? `<tr><td>البنك</td><td>${esc(e.bankName)}${e.accountLast4 ? ` •••• ${esc(e.accountLast4)}` : ''}</td></tr>` : ''}
    </table>
    ${section('المستحقات', 'Earnings', earnings + absence)}
    <table><tr><td><b>إجمالي المستحق</b> <span class="en">Gross</span></td><td class="amt"><b>${money(slip.gross)}</b></td></tr></table>
    ${section('الاستقطاعات', 'Deductions', deductions)}
    <table><tr><td><b>إجمالي الاستقطاعات</b> <span class="en">Total deductions</span></td><td class="amt"><b>${money(slip.totalDeductions)}</b></td></tr></table>
    <div class="net"><span>صافي المرتب <span class="en">Net pay</span></span><span>${money(slip.net)} ج.م</span></div>
    ${section('على صاحب العمل (للعلم)', 'Employer cost (for information)', employer)}
    <p class="foot">المبالغ بالجنيه المصري.</p><p class="foot en" style="margin-top:2px">Amounts in Egyptian pounds (EGP).</p>
  </div></body></html>`;
  await downloadLetterPdf(html, `payslip-${slip.month}-${(e.fullName || 'employee').replace(/\s+/g, '-')}.pdf`);
}
