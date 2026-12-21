import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { hrService } from '../../services/hrService';
import type { Holiday, LeaveRequestInput, LeaveType } from '../../types/hr';

export const leaveKeys = {
  all: ['hr', 'leave'] as const,
  setup: (c: string | null) => [...leaveKeys.all, 'setup', c] as const,
  requests: (c: string | null, p: object) => [...leaveKeys.all, 'requests', c, p] as const,
  balances: (c: string | null, e: string) => [...leaveKeys.all, 'balances', c, e] as const,
  calendar: (c: string | null, from: string, to: string) => [...leaveKeys.all, 'calendar', c, from, to] as const,
};

export const useLeaveSetup = (c: string | null) =>
  useQuery({ queryKey: leaveKeys.setup(c), queryFn: () => hrService.leaveSetup(c!), enabled: !!c, staleTime: 60_000 });

export const useLeaveRequests = (c: string | null, params: { status?: string; employeeId?: string; inbox?: '1'; page?: number; limit?: number }) =>
  useQuery({ queryKey: leaveKeys.requests(c, params), queryFn: () => hrService.leaveRequests(c!, params), enabled: !!c, placeholderData: keepPreviousData });

export const useLeaveBalances = (c: string | null, employeeId: string, enabled = true) =>
  useQuery({ queryKey: leaveKeys.balances(c, employeeId), queryFn: () => hrService.leaveBalances(c!, employeeId), enabled: enabled && !!c && !!employeeId });

export const useTeamCalendar = (c: string | null, from: string, to: string) =>
  useQuery({ queryKey: leaveKeys.calendar(c, from, to), queryFn: () => hrService.teamCalendar(c!, from, to), enabled: !!c, placeholderData: keepPreviousData });

const useInvalidate = () => {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: leaveKeys.all });
};

export function useCreateLeaveRequest(c: string | null) {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (body: LeaveRequestInput) => hrService.createLeaveRequest(c!, body), onSuccess: invalidate });
}

export function useDecideLeave(c: string | null) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, action, note }: { id: string; action: 'approve' | 'reject' | 'cancel'; note?: string }) => hrService.decideLeave(c!, id, action, note),
    onSuccess: invalidate,
  });
}

export function useSaveLeaveType(c: string | null) {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: ({ id, body }: { id?: string; body: Partial<LeaveType> }) => hrService.saveLeaveType(c!, id, body), onSuccess: invalidate });
}

export function useDeleteLeaveType(c: string | null) {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (id: string) => hrService.deleteLeaveType(c!, id), onSuccess: invalidate });
}

export function useSaveCalendar(c: string | null) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (body: { weekendDays?: number[]; holidays?: Holiday[]; policyStart?: string | null }) => hrService.saveCalendar(c!, body),
    onSuccess: invalidate,
  });
}

export function useAdjustLeave(c: string | null, employeeId: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (body: { leaveTypeId: string; delta: number; note: string; effectiveDate?: string }) => hrService.adjustLeave(c!, employeeId, body),
    onSuccess: invalidate,
  });
}
