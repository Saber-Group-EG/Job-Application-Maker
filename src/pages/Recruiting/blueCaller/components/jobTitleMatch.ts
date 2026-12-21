// Matches a job title typed in a sheet to one of the company's jobs.
// Exact (English, Arabic or job code, any case) first; then a close match
// on the words (see similarity), only when one job clearly wins. A close match is reported so the person can check it.

type Job = { _id: string; title?: unknown; jobCode?: string };

const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

const titlesOf = (job: Job): string[] => {
  const t = job.title as unknown;
  const list: string[] = [];
  if (typeof t === 'string') list.push(t);
  else if (t && typeof t === 'object') {
    for (const v of Object.values(t as Record<string, unknown>)) if (typeof v === 'string' && v.trim()) list.push(v);
  }
  if (job.jobCode) list.push(job.jobCode);
  // "Backend Engineer (Node.js)" also answers to "Backend Engineer".
  for (const v of [...list]) {
    const short = v.replace(/\s*[([（][^)\]）]*[)\]）]\s*/g, ' ').trim();
    if (short && short !== v.trim()) list.push(short);
  }
  return list;
};

// Arabic "ال" is dropped so "المبيعات" and "مبيعات" are the same word.
const words = (s: string) => new Set(normalize(s).split(' ').map((w) => w.replace(/^ال(?=\p{L}{2,})/u, '')).filter((w) => w.length > 1));

// How close a typed title is to one job title: 1 when every word of the
// job's title is in it with at most two extra words ("Senior Sales
// Associate" for "Sales Associate"), a little less per extra word; 0.7 when
// the typed words are all in the title with one word missing ("Sales" for
// "Sales Associate"); otherwise 0.
function similarity(typed: string, title: string): number {
  const A = words(typed);
  const B = words(title);
  if (!A.size || !B.size) return 0;
  const inA = [...B].every((w) => A.has(w));
  if (inA && A.size - B.size <= 2) return 1 - 0.1 * (A.size - B.size);
  const inB = [...A].every((w) => B.has(w));
  if (inB && B.size - A.size <= 1) return 0.7;
  return 0;
}

export function matchJobTitle<J extends Job>(input: string, jobs: J[]): { job: J | null; close: boolean } {
  const raw = String(input || '').trim();
  if (!raw) return { job: null, close: false };
  const n = normalize(raw);
  const exact = jobs.find((j) => titlesOf(j).some((t) => normalize(t) === n));
  if (exact) return { job: exact, close: false };
  const scored = jobs
    .map((j) => ({ j, s: Math.max(0, ...titlesOf(j).map((t) => similarity(raw, t))) }))
    .sort((x, y) => y.s - x.s);
  const [best, second] = scored;
  if (best && best.s > 0 && (!second || second.s < best.s)) return { job: best.j, close: true };
  return { job: null, close: false };
}

/** The job's title when it differs from what the sheet says (case, spelling or words), to show which job a row went to. */
export function matchedJobLabel(typed: string, job: Job | null): string | undefined {
  if (!job) return undefined;
  const title = titlesOf(job)[0] || '';
  return title && title.trim() !== String(typed || '').trim() ? title : undefined;
}
