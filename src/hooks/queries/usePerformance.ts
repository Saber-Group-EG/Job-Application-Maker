import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { hrService } from '../../services/hrService';
import type { Goal, ReviewAnswer, ReviewTemplate } from '../../types/hr';

const k = (...p: unknown[]) => ['hr', 'performance', ...p] as const;
export const useReviewTemplates = (c: string | null) => useQuery({ queryKey: k('templates', c), queryFn: () => hrService.reviewTemplates(c!), enabled: !!c });
export const useCycles = (c: string | null, enabled = true) => useQuery({ queryKey: k('cycles', c), queryFn: () => hrService.cycles(c!), enabled: enabled && !!c });
export const useReviews = (c: string | null, params: { cycleId?: string; employeeId?: string; mine?: 'reviewer' }, enabled = true) =>
  useQuery({ queryKey: k('reviews', c, params), queryFn: () => hrService.reviews(c!, params), enabled: enabled && !!c });
export const useMyReviews = (c: string | null) => useQuery({ queryKey: k('my', c), queryFn: () => hrService.myReviews(c!), enabled: !!c });
export const useReview = (c: string | null, id: string | null) => useQuery({ queryKey: k('review', c, id), queryFn: () => hrService.review(c!, id!), enabled: !!c && !!id });
export const useGoals = (c: string | null, employeeId: string) => useQuery({ queryKey: k('goals', c, employeeId), queryFn: () => hrService.goals(c!, employeeId), enabled: !!c && !!employeeId });

const useM = <V, R>(fn: (v: V) => Promise<R>) => {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: ['hr', 'performance'] }) });
};
export const useSaveReviewTemplate = (c: string | null) => useM(({ id, body }: { id?: string; body: Omit<ReviewTemplate, '_id'> }) => hrService.saveReviewTemplate(c!, id, body));
export const useCreateCycle = (c: string | null) => useM((b: { name: string; periodStart: string; periodEnd: string; templateId: string }) => hrService.createCycle(c!, b));
export const useLaunchCycle = (c: string | null) => useM(({ id, employeeIds }: { id: string; employeeIds: string[] }) => hrService.launchCycle(c!, id, employeeIds));
export const useSetCycleStatus = (c: string | null) => useM(({ id, status }: { id: string; status: string }) => hrService.setCycleStatus(c!, id, status));
export const useSaveAnswers = (c: string | null) => useM(({ id, answers, submit }: { id: string; answers: ReviewAnswer[]; submit: boolean }) => hrService.saveAnswers(c!, id, answers, submit));
export const useSetPeers = (c: string | null) => useM(({ id, peerEmployeeIds }: { id: string; peerEmployeeIds: string[] }) => hrService.setPeers(c!, id, peerEmployeeIds));
export const usePeerRequests = (c: string | null) => useQuery({ queryKey: k('peerRequests', c), queryFn: () => hrService.peerRequests(c!), enabled: !!c });
export const useSavePeerFeedback = (c: string | null) => useM(({ id, answers, submit }: { id: string; answers: ReviewAnswer[]; submit: boolean }) => hrService.savePeerFeedback(c!, id, answers, submit));
export const useCalibrate = (c: string | null) => useM(({ id, score, note }: { id: string; score: number | null; note: string }) => hrService.calibrate(c!, id, score, note));
export const useCreateGoal = (c: string | null) => useM((b: Partial<Goal> & { employeeId: string }) => hrService.createGoal(c!, b));
type GoalPatch = { id: string; body: Partial<Goal> & { deleted?: boolean } };
// With employeeId the goal list changes at once (optimistic) and rolls back
// if the save fails.
export const useUpdateGoal = (c: string | null, employeeId?: string) => {
  const qc = useQueryClient();
  const key = k('goals', c, employeeId);
  return useMutation({
    mutationFn: ({ id, body }: GoalPatch) => hrService.updateGoal(c!, id, body),
    onMutate: async ({ id, body }: GoalPatch) => {
      if (!employeeId) return undefined;
      await qc.cancelQueries({ queryKey: key });
      const before = qc.getQueryData<Goal[]>(key);
      if (before) {
        qc.setQueryData<Goal[]>(key, body.deleted ? before.filter((g) => g._id !== id) : before.map((g) => (g._id === id ? { ...g, ...body } : g)));
      }
      return { before };
    },
    onError: (_e, _v, ctx) => { if (ctx?.before) qc.setQueryData(key, ctx.before); },
    onSettled: () => qc.invalidateQueries({ queryKey: ['hr', 'performance'] }),
  });
};
