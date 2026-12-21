import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { hrService, type AssignBody } from '../../services/hrService';
import type { Shift, ShiftRotation, WorkLocation } from '../../types/hr';

export const attKeys = {
  all: ['hr', 'attendance'] as const,
  shifts: (c: string | null) => [...attKeys.all, 'shifts', c] as const,
  locations: (c: string | null) => [...attKeys.all, 'locations', c] as const,
  board: (c: string | null, date: string) => [...attKeys.all, 'board', c, date] as const,
  days: (c: string | null, e: string, from: string, to: string) => [...attKeys.all, 'days', c, e, from, to] as const,
  assignments: (c: string | null, e: string) => [...attKeys.all, 'assignments', c, e] as const,
  corrections: (c: string | null, s?: string, e?: string) => [...attKeys.all, 'corrections', c, s ?? null, e ?? null] as const,
  rotations: (c: string | null) => [...attKeys.all, 'rotations', c] as const,
  schedule: (c: string | null, e: string, from: string, to: string) => [...attKeys.all, 'schedule', c, e, from, to] as const,
};
export const useRotations = (c: string | null) => useQuery({ queryKey: attKeys.rotations(c), queryFn: () => hrService.rotations(c!), enabled: !!c });
export const useSchedule = (c: string | null, e: string, from: string, to: string) =>
  useQuery({ queryKey: attKeys.schedule(c, e, from, to), queryFn: () => hrService.schedule(c!, e, from, to), enabled: !!c && !!e });

export const useShifts = (c: string | null) => useQuery({ queryKey: attKeys.shifts(c), queryFn: () => hrService.shifts(c!), enabled: !!c });
export const useLocations = (c: string | null) => useQuery({ queryKey: attKeys.locations(c), queryFn: () => hrService.locations(c!), enabled: !!c });
export const useBoard = (c: string | null, date: string) =>
  useQuery({ queryKey: attKeys.board(c, date), queryFn: () => hrService.board(c!, date), enabled: !!c, placeholderData: keepPreviousData });
export const useAttendanceDays = (c: string | null, e: string, from: string, to: string) =>
  useQuery({ queryKey: attKeys.days(c, e, from, to), queryFn: () => hrService.attendanceDays(c!, e, from, to), enabled: !!c && !!e, refetchOnMount: 'always' });
export const useAssignments = (c: string | null, e: string) =>
  useQuery({ queryKey: attKeys.assignments(c, e), queryFn: () => hrService.assignments(c!, e), enabled: !!c && !!e });
export const useCorrections = (c: string | null, s?: string, employeeId?: string) =>
  useQuery({ queryKey: attKeys.corrections(c, s, employeeId), queryFn: () => hrService.corrections(c!, s, employeeId), enabled: !!c });

const useInvalidate = () => {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: attKeys.all });
};
const useM = <V, R>(fn: (v: V) => Promise<R>) => {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: fn, onSuccess: invalidate });
};

export const useSaveShift = (c: string | null) => useM(({ id, body }: { id?: string; body: Partial<Shift> }) => hrService.saveShift(c!, id, body));
export const useDeleteShift = (c: string | null) => useM((id: string) => hrService.deleteShift(c!, id));
export const useSaveLocation = (c: string | null) => useM(({ id, body }: { id?: string; body: Partial<WorkLocation> }) => hrService.saveLocation(c!, id, body));
export const useDeleteLocation = (c: string | null) => useM((id: string) => hrService.deleteLocation(c!, id));
export const useAssignShift = (c: string | null) => useM((body: AssignBody) => hrService.assignShift(c!, body));
export const useSaveRotation = (c: string | null) => useM(({ id, body }: { id?: string; body: Partial<ShiftRotation> }) => hrService.saveRotation(c!, id, body));
export const useDeleteRotation = (c: string | null) => useM((id: string) => hrService.deleteRotation(c!, id));
export const useSaveOverride = (c: string | null) => useM((body: { employeeId: string; date: string; shiftId: string | null; reason?: string }) => hrService.saveOverride(c!, body));
export const useDeleteOverride = (c: string | null) => useM((id: string) => hrService.deleteOverride(c!, id));
export const usePunchFor = (c: string | null) => useM((body: { employeeId: string; type: 'in' | 'out'; timestamp?: string }) => hrService.punchFor(c!, body));
// approveNow (attendance admins): the request is approved straight away, so
// the punch shows on the employee's page without a second step.
export const useCreateCorrection = (c: string | null) =>
  useM(async ({ approveNow, ...body }: { employeeId: string; kind: 'add' | 'void'; type?: 'in' | 'out'; timestamp?: string; punchId?: string; reason: string; approveNow?: boolean }) => {
    const created = await hrService.createCorrection(c!, body);
    if (approveNow && created?._id) await hrService.decideCorrection(c!, created._id, 'approve');
    return created;
  });
export const useDecideCorrection = (c: string | null) => useM(({ id, action }: { id: string; action: 'approve' | 'reject' }) => hrService.decideCorrection(c!, id, action));
export const useImportPunches = (c: string | null) => useM((csv: string) => hrService.importPunches(c!, csv));
export const useRecompute = (c: string | null) => useM(({ from, to }: { from: string; to: string }) => hrService.recompute(c!, from, to));
