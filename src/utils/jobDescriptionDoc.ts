// A Job Description version as printable blocks (heading + paragraph or
// bullets), shared by the on-screen view, the offer PDF annex and the offer
// email, so all three show the same JD.
import { JD_BUILT_IN_SECTIONS, type Bi, type JobDescription } from '../types/hr';
import type { DocLang } from './documentLabels';
import { letterLabel, type LetterKey, type LetterLabels } from './offerLetter';

export interface JdBlock {
  key: string;
  heading: string;
  paragraph?: string;
  bullets?: string[];
  level?: 2 | 3;
}

const pick = (v: Bi | null | undefined, lang: DocLang) => ((lang === 'ar' ? v?.ar || v?.en : v?.en || v?.ar) || '').trim();
const lines = (list: Bi[] | undefined, lang: DocLang) => (list ?? []).map((i) => pick(i, lang)).filter(Boolean);

/** Title + facts line ("Sales · Reports to Sales Manager · Grade 5") of a version. */
export const jdHeader = (jd: Pick<JobDescription, 'positionSnapshot' | 'version'>, lang: DocLang, labels?: LetterLabels | null) => {
  const L = (k: LetterKey) => letterLabel(labels, k, lang);
  const f = jd.positionSnapshot;
  const facts = [
    pick(f?.department, lang),
    pick(f?.reportsTo, lang) ? `${L('reportingTo')}: ${pick(f?.reportsTo, lang)}` : '',
    f?.grade ? `${L('jdGrade')}: ${f.grade}` : '',
    `${L('jdVersion')} ${jd.version}`,
  ].filter(Boolean);
  return { title: pick(f?.title, lang), facts };
};

export const jdBlocks = (jd: JobDescription, lang: DocLang, labels?: LetterLabels | null): JdBlock[] => {
  const L = (k: LetterKey) => letterLabel(labels, k, lang);
  const q = jd.qualifications;
  const blocks: JdBlock[] = [];
  const para = (key: string, heading: string, v: Bi) => {
    const text = pick(v, lang);
    if (text) blocks.push({ key, heading, paragraph: text });
  };
  const list = (key: string, heading: string, items: string[], level: 2 | 3 = 2) => {
    if (items.length) blocks.push({ key, heading, bullets: items, level });
  };
  const layout = jd.layout?.length ? jd.layout : JD_BUILT_IN_SECTIONS.map((key) => ({ key, title: { en: '', ar: '' } }));
  const heading = (s: { title: Bi }, fallback: string) => pick(s.title, lang) || fallback;
  for (const s of layout) {
    switch (s.key) {
      case 'summary': para('summary', heading(s, L('jdSummary')), jd.summary); break;
      case 'duties': dutiesBlock(heading(s, L('jdDuties'))); break;
      case 'qualifications': qualsBlock(heading(s, L('jdQualifications'))); break;
      case 'competencies': list('competencies', heading(s, L('jdCompetencies')), lines(jd.competencies, lang)); break;
      case 'supervisory': para('supervisory', heading(s, L('jdSupervisory')), jd.supervisory); break;
      case 'workingConditions': para('workingConditions', heading(s, L('jdWorkingConditions')), jd.workingConditions); break;
      case 'kpis': list('kpis', heading(s, L('jdKpis')), lines(jd.kpis, lang)); break;
      default: {
        const c = (jd.customSections || []).find((x) => x.key === s.key);
        if (!c) break;
        const h = heading(s, pick(c.title, lang));
        if (c.kind === 'list') list(c.key, h, lines(c.items, lang));
        else para(c.key, h, c.text);
      }
    }
  }
  return blocks;

  function dutiesBlock(h: string) {
  list(
    'duties',
    h,
    (jd.duties ?? [])
      .map((d) => {
        const text = pick(d, lang);
        if (!text) return '';
        const extra = [d.timeShare != null ? `${d.timeShare}%` : '', d.essential === false ? L('jdMarginal') : ''].filter(Boolean);
        return extra.length ? `${text} (${extra.join(', ')})` : text;
      })
      .filter(Boolean)
  );
  }

  function qualsBlock(h: string) {
  const quals: [string, LetterKey, Bi[]][] = [
    ['education', 'jdEducation', q?.education],
    ['experience', 'jdExperience', q?.experience],
    ['skills', 'jdSkills', q?.skills],
    ['certifications', 'jdCertifications', q?.certifications],
  ];
  const qualBlocks = quals.filter(([, , items]) => lines(items, lang).length);
  if (qualBlocks.length) {
    blocks.push({ key: 'qualifications', heading: h });
    for (const [key, label, items] of qualBlocks) list(key, L(label), lines(items, lang), 3);
  }
  }
};

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** The JD version as an email-safe HTML block (inline styles), for the offer email. */
export const jdEmailHtml = (jd: JobDescription, lang: DocLang, labels?: LetterLabels | null): string => {
  const isAr = lang === 'ar';
  const { title, facts } = jdHeader(jd, lang, labels);
  const pad = isAr ? 'right' : 'left';
  const body = jdBlocks(jd, lang, labels)
    .map((b) => {
      const h =
        b.level === 3
          ? `<div style="font-size:13px;font-weight:600;margin:8px 0 4px;color:#374151">${esc(b.heading)}</div>`
          : `<h4 style="font-size:14px;font-weight:700;margin:16px 0 6px;color:#111827">${esc(b.heading)}</h4>`;
      const p = b.paragraph ? `<p style="margin:0 0 8px;font-size:14px;line-height:1.7;color:#374151;white-space:pre-wrap">${esc(b.paragraph)}</p>` : '';
      const ul = b.bullets
        ? `<ul style="margin:0 0 8px;padding-${pad}:20px;font-size:14px;line-height:1.7;color:#374151">${b.bullets.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`
        : '';
      return h + p + ul;
    })
    .join('');
  return `
      <div style="margin:32px 0 0;padding-top:20px;border-top:2px solid #e5e7eb">
        <h3 style="font-size:16px;font-weight:700;margin:0 0 4px;color:#111827">${esc(letterLabel(labels, 'jdAnnex', lang))}</h3>
        ${title ? `<div style="font-size:15px;font-weight:600;color:#111827">${esc(title)}</div>` : ''}
        ${facts.length ? `<div style="font-size:12px;color:#6b7280;margin:0 0 8px">${esc(facts.join(' · '))}</div>` : ''}
        ${body}
      </div>`;
};

/** The JD version as an annex page for the offer PDF (html2canvas-friendly: bullets drawn as text). */
export const jdAnnexPdfHtml = (
  jd: JobDescription,
  lang: DocLang,
  labels: LetterLabels | null | undefined,
  style: { accent: string; muted: string },
  /** false when the JD is the whole document, not an annex after a letter. */
  annex = true
): string => {
  const isRTL = lang === 'ar';
  const { title, facts } = jdHeader(jd, lang, labels);
  const bullets = (items: string[]) =>
    `<div style="padding-${isRTL ? 'right' : 'left'}: 4px;">${items
      .map(
        (i) =>
          `<div style="display: flex; gap: 8px; padding: 2px 0;"><span style="flex: none;">•</span><span style="flex: 1; min-width: 0; overflow-wrap: anywhere;">${esc(i)}</span></div>`
      )
      .join('')}</div>`;
  const body = jdBlocks(jd, lang, labels)
    .map((b) => {
      const h =
        b.level === 3
          ? `<div data-keep-next style="font-weight: 600; margin: 6px 0 2px;">${esc(b.heading)}</div>`
          : `<div data-keep-next style="font-size: 10.5pt; font-weight: 700; color: ${style.accent}; margin: 14px 0 4px;">${esc(b.heading)}</div>`;
      return h + (b.paragraph ? `<p style="text-align: justify; white-space: pre-wrap;">${esc(b.paragraph)}</p>` : '') + (b.bullets ? bullets(b.bullets) : '');
    })
    .join('');
  return `
        <div ${annex ? 'data-page-break style="page-break-before: always; break-before: page; padding-top: 8px;"' : ''}>
            <div style="text-align: center; font-size: 15pt; font-weight: 800; color: ${style.accent}; margin: 10px 0 6px;">${esc(annex ? letterLabel(labels, 'jdAnnex', lang) : letterLabel(labels, 'jdTitle', lang))}</div>
            ${title ? `<div style="text-align: center; font-size: 12pt; font-weight: 700;">${esc(title)}</div>` : ''}
            ${facts.length ? `<div style="text-align: center; font-size: 9pt; color: ${style.muted}; margin-bottom: 10px;">${esc(facts.join(' · '))}</div>` : ''}
            ${body}
        </div>`;
};
