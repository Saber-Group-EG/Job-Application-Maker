// One way to count jobs, used wherever a job count is shown, so the numbers
// on the Jobs page match the public careers page.
//   total  — every job that isn't deleted
//   active — switched on (isActive)
//   live   — what the careers page lists right now: active, and today is
//            inside the application window (same rule as the backend's
//            GET /public/jobs/company/:slug)
type JobLike = {
  isActive?: boolean;
  deleted?: boolean;
  registrationStart?: string | Date | null;
  registrationEnd?: string | Date | null;
};

const time = (v: string | Date | null | undefined): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const ms = new Date(v).getTime();
  return Number.isNaN(ms) ? null : ms;
};

export function isJobActive(job: JobLike): boolean {
  return job.isActive !== false && job.deleted !== true;
}

export function isJobLive(job: JobLike, now = Date.now()): boolean {
  if (!isJobActive(job)) return false;
  const start = time(job.registrationStart);
  const end = time(job.registrationEnd);
  return (start === null || start <= now) && (end === null || end >= now);
}

export type JobCounts = { total: number; active: number; live: number };

export function countJobs(jobs: readonly JobLike[], now = Date.now()): JobCounts {
  let total = 0;
  let active = 0;
  let live = 0;
  for (const job of jobs) {
    if (job.deleted === true) continue;
    total += 1;
    if (isJobActive(job)) active += 1;
    if (isJobLive(job, now)) live += 1;
  }
  return { total, active, live };
}
