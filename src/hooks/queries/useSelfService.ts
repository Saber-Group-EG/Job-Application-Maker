import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../context/AuthContext';
import { hrService } from '../../services/hrService';

export const selfKeys = {
  all: ['hr', 'self'] as const,
  me: (c: string | null) => ['hr', 'self', 'me', c] as const,
  leave: (c: string | null) => ['hr', 'self', 'leave', c] as const,
  requests: (c: string | null) => ['hr', 'self', 'requests', c] as const,
  today: (c: string | null) => ['hr', 'self', 'today', c] as const,
  payslips: (c: string | null) => ['hr', 'self', 'payslips', c] as const,
  onboarding: (c: string | null) => ['hr', 'self', 'onboarding', c] as const,
  hrRequests: (c: string | null, s?: string) => ['hr', 'requests', c, s ?? null] as const,
};

/** The signed-in user's companies from their own profile (employees can't list companies). */
export function useMyCompanyIds() {
  const { user } = useAuth();
  return useMemo(
    () =>
      ((user?.companies ?? []) as Array<{ companyId?: string | { _id?: string; name?: { en?: string; ar?: string } } }>)
        .map((c) => (typeof c.companyId === 'string' ? { id: c.companyId, name: undefined } : { id: c.companyId?._id || '', name: c.companyId?.name }))
        .filter((c) => c.id),
    [user]
  );
}

export const useMe = (c: string | null) => useQuery({ queryKey: selfKeys.me(c), queryFn: () => hrService.me(c!), enabled: !!c });
export const useMySelfLeave = (c: string | null) => useQuery({ queryKey: selfKeys.leave(c), queryFn: () => hrService.myLeave(c!), enabled: !!c });
export const useMySelfRequests = (c: string | null) => useQuery({ queryKey: selfKeys.requests(c), queryFn: () => hrService.myRequests(c!), enabled: !!c });
export const useMyToday = (c: string | null) => useQuery({ queryKey: selfKeys.today(c), queryFn: () => hrService.myToday(c!), enabled: !!c });
export const useMyPayslips = (c: string | null) => useQuery({ queryKey: selfKeys.payslips(c), queryFn: () => hrService.myPayslips(c!), enabled: !!c });
export const useMyOnboardingTasks = (c: string | null) => useQuery({ queryKey: selfKeys.onboarding(c), queryFn: () => hrService.myOnboarding(c!), enabled: !!c });
export const useHrRequests = (c: string | null, s?: string) => useQuery({ queryKey: selfKeys.hrRequests(c, s), queryFn: () => hrService.hrRequests(c!, s), enabled: !!c });

const useM = <V, R>(fn: (v: V) => Promise<R>) => {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: ['hr'] }) });
};
export const useUpdateMe = (c: string | null) => useM((b: Parameters<typeof hrService.updateMe>[1]) => hrService.updateMe(c!, b));
export const useRequestMyLeave = (c: string | null) => useM((b: Parameters<typeof hrService.requestMyLeave>[1]) => hrService.requestMyLeave(c!, b));
export const useCancelMyLeave = (c: string | null) => useM((id: string) => hrService.cancelMyLeave(c!, id));
export const useCreateMyRequest = (c: string | null) => useM((b: Parameters<typeof hrService.createMyRequest>[1]) => hrService.createMyRequest(c!, b));
export const usePunchMe = (c: string | null) => useM((type: 'in' | 'out') => hrService.punchMe(c!, type));
export const useInviteEmployee = (c: string | null) => useM((id: string) => hrService.inviteEmployee(c!, id));
export const useDecideRequest = (c: string | null) =>
  useM(({ id, action, note }: { id: string; action: 'approve' | 'reject' | 'done'; note?: string }) => hrService.decideRequest(c!, id, action, note));
