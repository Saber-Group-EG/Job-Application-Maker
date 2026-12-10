// Interview results against the job's pass mark. Only a suggestion: a person
// still moves the applicant on.

type Scored = { status?: string; totalScore?: number; achievedScore?: number };

/** The interview's score in %, or null when it has no scored questions. */
export const interviewPercent = (iv: Scored): number | null => {
  const total = Number(iv?.totalScore ?? 0);
  if (!(total > 0)) return null;
  return Math.round((Number(iv?.achievedScore ?? 0) / total) * 100);
};

export const passSuggestion = (percent: number | null, passMark?: number | null): 'pass' | 'fail' | null =>
  percent == null || passMark == null || !Number.isFinite(passMark) ? null : percent >= passMark ? 'pass' : 'fail';

/** Average of the completed, scored interviews (each interviewer counts once per interview). */
export const averagePercent = (interviews: Scored[]): { percent: number | null; count: number } => {
  const scores = interviews
    .filter((iv) => String(iv?.status || '').toLowerCase() === 'completed')
    .map(interviewPercent)
    .filter((p): p is number => p != null);
  if (!scores.length) return { percent: null, count: 0 };
  return { percent: Math.round(scores.reduce((a, b) => a + b, 0) / scores.length), count: scores.length };
};

/** Questions in a job's interview kit (all stages), and how many stages. */
export const kitSize = (job: { interviewKits?: { questions?: unknown[] }[] } | null | undefined) => {
  const kits = job?.interviewKits ?? [];
  return { questions: kits.reduce((n, k) => n + (k.questions?.length ?? 0), 0), stages: kits.length };
};
