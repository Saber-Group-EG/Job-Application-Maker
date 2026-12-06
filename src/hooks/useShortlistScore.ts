// Every applicant can carry two scores:
//   requirements — how much of the job's requirements they meet, from their
//                  answers to the job's spec questions (the "Score" column);
//   ai           — how well their CV and answers fit the job overall, judged
//                  by AI (the "AI Score" column; only when AI is on).
// Each user picks which one they shortlist by. When they pick AI and an
// applicant has no AI score, the requirements score stands in.
import { useCallback, useSyncExternalStore } from 'react';

export type ShortlistBasis = 'requirements' | 'ai';

const KEY = 'shortlist-score-basis';
const listeners = new Set<() => void>();

function read(): ShortlistBasis {
  try {
    return localStorage.getItem(KEY) === 'ai' ? 'ai' : 'requirements';
  } catch {
    return 'requirements';
  }
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => e.key === KEY && cb();
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener('storage', onStorage);
  };
}

export function useShortlistBasis(): [ShortlistBasis, (b: ShortlistBasis) => void] {
  const basis = useSyncExternalStore(subscribe, read, () => 'requirements' as ShortlistBasis);
  const setBasis = useCallback((b: ShortlistBasis) => {
    try {
      localStorage.setItem(KEY, b);
    } catch {
      // storage unavailable: the choice lasts for this page only
    }
    listeners.forEach((l) => l());
  }, []);
  return [basis, setBasis];
}

/** Which score shortlists this applicant, given the user's choice. */
export function effectiveShortlistBasis(basis: ShortlistBasis, aiScore: unknown): ShortlistBasis {
  return basis === 'ai' && typeof aiScore === 'number' ? 'ai' : 'requirements';
}
