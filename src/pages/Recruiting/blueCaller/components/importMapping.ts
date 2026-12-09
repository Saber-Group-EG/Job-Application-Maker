// Bulk import helpers: match a company's own spreadsheet columns to applicant
// fields, clean Arabic digits and Egyptian phone numbers (stored as 01x...), and write the error
// report.
import * as XLSX from 'xlsx';

export const BASE_FIELDS = ['fullName', 'email', 'phone', 'address', 'birthDate', 'gender', 'expectedSalary', 'jobPosition'] as const;
export type BaseField = (typeof BASE_FIELDS)[number];
export type ColumnMap = Record<string, BaseField | ''>;

/** A header compared without case, spaces, punctuation or a BOM. Also the saved-map key. */
export const headerKey = (h: string) =>
  String(h ?? '')
    .replace(/^﻿/, '')
    .toLowerCase()
    .replace(/[\s_\-.:/\\()[\]$#*'"]+/g, '');

// Common names for each field in English and Arabic.
const SYNONYMS: Record<BaseField, string[]> = {
  fullName: ['fullname', 'name', 'applicantname', 'candidatename', 'الاسم', 'الاسمبالكامل', 'الاسمالكامل', 'اسمالمتقدم'],
  email: ['email', 'emailaddress', 'mail', 'البريدالالكتروني', 'البريدالإلكتروني', 'الايميل', 'الإيميل', 'البريد'],
  phone: ['phone', 'phonenumber', 'mobile', 'mobilenumber', 'tel', 'telephone', 'whatsapp', 'الهاتف', 'رقمالهاتف', 'الموبايل', 'رقمالموبايل', 'الجوال', 'التليفون', 'واتساب'],
  address: ['address', 'location', 'city', 'area', 'العنوان', 'المدينة', 'المنطقة'],
  birthDate: ['birthdate', 'dateofbirth', 'dob', 'birthday', 'تاريخالميلاد'],
  gender: ['gender', 'sex', 'النوع', 'الجنس'],
  expectedSalary: ['expectedsalary', 'salary', 'expectedpay', 'الراتبالمتوقع', 'الراتب'],
  jobPosition: ['jobposition', 'job', 'position', 'jobtitle', 'title', 'jobcode', 'الوظيفة', 'المسمىالوظيفي'],
};

/** Each sheet column -> field: the company's saved choice, else a known name, else ''. */
export function autoMap(headers: string[], saved: Record<string, string> = {}): ColumnMap {
  const out: ColumnMap = {};
  const used = new Set<string>();
  for (const h of headers) {
    const key = headerKey(h);
    if ((BASE_FIELDS as readonly string[]).includes(h)) {
      out[h] = h as BaseField; // the template's own column names
    } else if (key in saved) {
      out[h] = (saved[key] || '') as BaseField | '';
    } else {
      const hit = BASE_FIELDS.find((f) => SYNONYMS[f].includes(key));
      out[h] = hit && !used.has(hit) ? hit : '';
    }
    if (out[h]) used.add(out[h]);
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
