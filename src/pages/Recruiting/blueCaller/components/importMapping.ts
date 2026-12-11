// Bulk import helpers: match a company's own spreadsheet columns to applicant
// fields, clean Arabic digits and Egyptian phone numbers (stored as 01x...), and write the error
// report.
import * as XLSX from 'xlsx';

export const BASE_FIELDS = ['fullName', 'email', 'phone', 'address', 'birthDate', 'gender', 'expectedSalary', 'jobPosition'] as const;
export type BaseField = (typeof BASE_FIELDS)[number];
export type ColumnMap = Record<string, BaseField | ''>;

/**
 * A header compared without case, spaces, punctuation, a BOM or the invisible
 * direction marks Arabic spreadsheets carry; Arabic letter forms are unified
 * (أ/إ/آ -> ا, ة -> ه, ى -> ي). Also the saved-map key.
 */
export const headerKey = (h: string) =>
  String(h ?? '')
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff\u0640]/g, '')
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[\s_\-.:/\\()[\]$#*'"،,|]+/g, '');

// Common names for each field in English and Arabic (as headerKey writes them).
const SYNONYMS: Record<BaseField, string[]> = {
  fullName: ['fullname', 'name', 'applicantname', 'candidatename', 'employeename', 'الاسم', 'الاسمبالكامل', 'الاسمالكامل', 'اسمالمتقدم', 'الاسمرباعي', 'الاسمالرباعي', 'اسم'],
  email: ['email', 'emailaddress', 'mail', 'البريدالالكتروني', 'الايميل', 'البريد', 'ايميل'],
  phone: ['phone', 'phonenumber', 'mobile', 'mobilenumber', 'tel', 'telephone', 'whatsapp', 'الهاتف', 'رقمالهاتف', 'الموبايل', 'رقمالموبايل', 'الجوال', 'التليفون', 'واتساب', 'رقمالتليفون', 'موبايل'],
  address: ['address', 'location', 'city', 'area', 'العنوان', 'المدينه', 'المنطقه', 'السكن', 'محلالاقامه'],
  birthDate: ['birthdate', 'dateofbirth', 'dob', 'birthday', 'تاريخالميلاد'],
  gender: ['gender', 'sex', 'النوع', 'الجنس'],
  expectedSalary: ['expectedsalary', 'salary', 'expectedpay', 'الراتبالمتوقع', 'الراتب', 'المرتبالمتوقع'],
  jobPosition: [
    'jobposition', 'job', 'position', 'jobtitle', 'title', 'jobcode', 'jobname', 'jobrole', 'role', 'vacancy',
    'appliedposition', 'positionappliedfor', 'appliedfor', 'appliedjob', 'jobappliedfor', 'positiontitle',
    'الوظيفه', 'المسميالوظيفي', 'الوظيفهالمتقدمعليها', 'الوظيفهالمطلوبه', 'المسمي', 'وظيفه',
  ],
};

// A header that names the field in a longer way ("Job Title (EN)", "Applicant
// full name", "رقم موبايل المتقدم"), tried only when no header matches exactly.
const CONTAINS: Array<[BaseField, RegExp]> = [
  ['jobPosition', /job|position|vacanc|وظيف|مسمي/],
  ['email', /mail|بريد|ايميل/],
  ['phone', /phone|mobile|whatsapp|هاتف|موبايل|جوال|تليفون|واتس/],
  ['birthDate', /birth|ميلاد/],
  ['gender', /gender|جنس|النوع/],
  ['expectedSalary', /salary|راتب|مرتب/],
  ['address', /address|city|عنوان|مدينه|سكن/],
  ['fullName', /name|اسم/],
];

// Every row needs these, so a header that clearly names one is never left
// unmapped because of an earlier "don't import" choice.
const REQUIRED: ReadonlySet<BaseField> = new Set(['fullName', 'email', 'phone', 'address', 'birthDate', 'gender', 'jobPosition']);

/**
 * Each sheet column -> field: the template's own names, the company's saved
 * choice, a known name, then a header that contains a field's name; else ''.
 */
export function autoMap(headers: string[], saved: Record<string, string> = {}): ColumnMap {
  const out: ColumnMap = {};
  const used = new Set<string>();
  const exact = (key: string) => BASE_FIELDS.find((f) => SYNONYMS[f].includes(key));
  const pending: string[] = [];
  for (const h of headers) {
    const key = headerKey(h);
    if ((BASE_FIELDS as readonly string[]).includes(h)) {
      out[h] = h as BaseField; // the template's own column names
    } else if (key in saved && (saved[key] || !REQUIRED.has(exact(key) as BaseField))) {
      out[h] = (saved[key] || '') as BaseField | '';
    } else {
      const hit = exact(key);
      if (hit && !used.has(hit)) out[h] = hit;
      else {
        out[h] = '';
        if (!(key in saved)) pending.push(h);
      }
    }
    if (out[h]) used.add(out[h]);
  }
  for (const h of pending) {
    const key = headerKey(h);
    const hit = CONTAINS.find(([f, re]) => !used.has(f) && re.test(key));
    if (hit) {
      out[h] = hit[0];
      used.add(hit[0]);
    }
  }
  return out;
}

/** Rows with mapped columns renamed to their field; other columns kept as they are. */
export function applyMap(rows: Record<string, unknown>[], map: ColumnMap) {
  return rows.map((row) => {
    const next: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(row)) {
      const target = map[k];
      if (target && target !== k) {
        if (next[target] === undefined || next[target] === '') next[target] = v;
      } else if (next[k] === undefined) next[k] = v;
    }
    return next;
  });
}

const ARABIC_DIGITS = /[٠-٩۰-۹]/g;
export const westernDigits = (v: string) =>
  v.replace(ARABIC_DIGITS, (d) => String((d.charCodeAt(0) & 0xf) % 10));

/**
 * Egyptian mobiles in the system's stored form (local, like the careers form):
 * "+201012345678", "00201012345678", "201012345678", "٠١٠١٢٣٤٥٦٧٨" -> "01012345678".
 * Other numbers are only cleaned of spaces and dashes.
 */
export function normalizeEgyptPhone(value: unknown): string {
  const raw = westernDigits(String(value ?? '')).replace(/[\s\-().]/g, '').trim();
  if (!raw) return '';
  const m = raw.match(/^(?:\+20|0020|20)?0?(1[0125]\d{8})$/);
  return m ? `0${m[1]}` : raw;
}

export type ReportRow = { rowNumber: number; fullName?: string; email?: string; phone?: string; job?: string; reasons: string[] };

/** Downloads the rows that were not imported, each with its reasons. */
export function downloadErrorReport(rows: ReportRow[], labels: { row: string; name: string; email: string; phone: string; job: string; reason: string }, fileName = 'import-errors.xlsx') {
  const data = rows.map((r) => ({
    [labels.row]: r.rowNumber,
    [labels.name]: r.fullName || '',
    [labels.email]: r.email || '',
    [labels.phone]: r.phone || '',
    [labels.job]: r.job || '',
    [labels.reason]: r.reasons.join('; '),
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  ws['!cols'] = [{ wch: 6 }, { wch: 28 }, { wch: 30 }, { wch: 16 }, { wch: 24 }, { wch: 60 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Errors');
  XLSX.writeFile(wb, fileName);
}
